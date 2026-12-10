'use client';

import { useEffect, useRef, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { api } from '@/lib/api';
import type { ApiError, Me } from '@/lib/types';
import LangSelect from './LangSelect';

interface Msg {
  role: 'user' | 'assistant';
  content: string;
}

interface AiState {
  r: number;
  h: Msg[];
  on: boolean;
  sr: any;
  busy: boolean;
  mt: number;
  n: number;
}

export default function AiSection() {
  const { t, tr, lang, ready, me, setMe, buy } = useApp();
  const premium = !!(me && (me.premium || me.aiOpen));

  const [on, setOn] = useState(false);
  const [role, setRole] = useState(0);
  const [face, setFace] = useState('');
  const [sub, setSub] = useState('');
  const [said, setSaid] = useState('');
  const [status, setStatus] = useState('');
  const [al, setAl] = useState('uz-UZ');
  const [typed, setTyped] = useState('');
  const [localMode, setLocalMode] = useState(false);

  const A = useRef<AiState>({ r: 0, h: [], on: false, sr: null, busy: false, mt: 0, n: 0 });
  const alRef = useRef(al);
  alRef.current = al;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  // Bitta <audio> element tugma bosilganda "ochib" qo'yiladi: shunda server javobi kechikib kelsa ham (Safari/iOS) ovoz bloklanmaydi.
  const playerRef = useRef<HTMLAudioElement | null>(null);
  const unlockAudio = () => {
    try {
      if (!playerRef.current) playerRef.current = new Audio();
      const p = playerRef.current;
      p.onended = null;
      p.onerror = null;
      p.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=';
      void p.play().catch(() => {});
    } catch { }
  };

  useEffect(() => {
    if (ready) setAl(lang === 'ru' ? 'ru-RU' : 'uz-UZ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const offUI = () => {
    setOn(false);
    setFace('');
  };

  const stopAI = () => {
    const a = A.current;
    a.on = false;
    a.busy = false;
    a.n++;
    try { a.sr && a.sr.abort(); } catch { }
    try { window.speechSynthesis && speechSynthesis.cancel(); } catch { }
    try {
      audioRef.current?.pause();
      audioRef.current = null;
      playerRef.current?.pause();

      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
    } catch { }
    offUI();
    setStatus('');
  };

  useEffect(() => {
    if (!premium) stopAI();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [premium]);

  useEffect(
    () => () => {
      const a = A.current;
      a.on = false;
      a.n++;
      try { a.sr && a.sr.abort(); } catch { }
      try { window.speechSynthesis && speechSynthesis.cancel(); } catch { }
    },
    []
  );


  // Brauzer ovozi (kalitsiz). Mos ovoz topilmasa matn ekranda qoladi va suhbat davom etadi.
  const speakLocal = (txt: string, end: () => void, retry = true) => {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
    const langCode = alRef.current;
    const prefix = langCode.slice(0, 2).toLowerCase();
    // Chrome'da ovozlar ro'yxati kech yuklanadi: bir marta kutib qayta urinamiz
    if (synth && retry && synth.getVoices().length === 0) {
      setTimeout(() => speakLocal(txt, end, false), 700);
      return;
    }
    const voice = synth?.getVoices().find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (!synth || !voice) {
      setStatus(tr('ai.novoice'));
      setTimeout(end, Math.min(8000, Math.max(1500, txt.length * 55)));
      return;
    }
    try {
      synth.cancel();
      const u = new SpeechSynthesisUtterance(txt);
      u.lang = voice.lang;
      u.voice = voice;
      u.rate = 0.95;
      u.onend = end;
      u.onerror = end;
      synth.speak(u);
    } catch {
      setTimeout(end, 1500);
    }
  };

  const say = async (txt: string, done: () => void) => {
    const requestId = A.current.n;
    let finished = false;

    const end = () => {
      if (finished) return;
      finished = true;
      setFace('');
      done();
    };

    setFace('talk');
    setStatus('');

    try {
      const result = await api<{
        audio: string;
        contentType: string;
      }>('/api/chat/voice', {
        method: 'POST',
        body: {
          text: txt,
          lang: alRef.current.slice(0, 2)
        }
      });

      // Agar suhbat to'xtatilgan bo'lsa, eski ovozni ijro etmaymiz.
      if (requestId !== A.current.n || !A.current.on) return;

      const binary = atob(result.audio);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

      const blob = new Blob([bytes], { type: result.contentType || 'audio/mpeg' });
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      const url = URL.createObjectURL(blob);
      audioUrlRef.current = url;

      const audio = playerRef.current || new Audio();
      playerRef.current = audio;
      audioRef.current = audio;
      audio.onended = end;
      audio.onerror = () => speakLocal(txt, end);
      audio.src = url;
      await audio.play();
    } catch {
      if (requestId !== A.current.n || !A.current.on) return;
      // Server ovozi sozlanmagan yoki ishlamadi: brauzer ovoziga o'tamiz
      speakLocal(txt, end);
    }
  };

  const ask = (tx?: string) => {
    const a = A.current;
    if (a.busy) return;
    a.busy = true;
    const n = ++a.n;
    if (tx) a.h.push({ role: 'user', content: tx });
    setSub(tr('ai.think'));
    setStatus('');
    api<{ reply: string; me?: Me; source?: 'ai' | 'local' }>('/api/chat', {
      method: 'POST',
      body: { role: a.r, lang: alRef.current.slice(0, 2), messages: a.h.slice(-12) }
    })
      .then((j) => {
        if (n !== a.n) return;
        a.h.push({ role: 'assistant', content: j.reply });
        if (j.me) setMe(j.me);
        setLocalMode(j.source === 'local');
        setSub(j.reply);
        say(j.reply, () => {
          if (n !== a.n) return;
          a.busy = false;
          if (a.on) setTimeout(hear, 300);
        });
      })
      .catch((j: ApiError) => {
        if (n !== a.n) return;
        a.busy = false;
        if (tx) a.h.pop();
        setSub(tr('er.' + ((j && j.error) || 'x')));
        if (a.on) {
          a.on = false;
          offUI();
          setStatus('');
        }
        if (j && j.error === 'premium') {
          api<Me>('/api/me').then((u) => setMe(u)).catch(() => { });
        }
      });
  };

  const hear = () => {
    const a = A.current;
    if (!a.on || a.busy) return;
    const w = window as any;
    const C = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!C) {
      a.on = false;
      offUI();
      setStatus(tr('ai.nosr'));
      return;
    }
    const sr = new C();
    let fin = '';
    sr.lang = alRef.current;
    sr.interimResults = true;
    sr.continuous = false;
    sr.maxAlternatives = 1;
    a.sr = sr;
    setSaid('');
    setFace('listen');
    setStatus(tr('ai.listen'));
    sr.onresult = (e: any) => {
      let s = '';
      for (let i = 0; i < e.results.length; i++) s += e.results[i][0].transcript;
      fin = s;
      setSaid(s);
    };
    sr.onerror = (e: any) => {
      const er = e && e.error;
      const k =
        er === 'not-allowed' || er === 'service-not-allowed'
          ? 'deny'
          : er === 'network'
            ? 'ai.net'
            : er === 'audio-capture'
              ? 'ai.nomic'
              : er === 'language-not-supported'
                ? 'ai.nolang'
                : '';
      if (k && a.sr === sr) {
        a.on = false;
        offUI();
        setStatus(tr(k));
      }
    };
    sr.onend = () => {
      setFace('');
      if (!a.on || a.sr !== sr) return;
      const x = fin.trim();
      if (x.length > 1) {
        a.mt = 0;
        ask(x);
      } else if (++a.mt < 4) setTimeout(hear, 400);
      else {
        a.on = false;
        offUI();
        setStatus(tr('ai.nohear'));
      }
    };
    try { sr.start(); } catch { }
  };

  const toggle = () => {
    const a = A.current;
    if (a.on) {
      stopAI();
      return;
    }
    a.on = true;
    unlockAudio();
    setLocalMode(false);
    a.h = [];
    a.mt = 0;
    a.busy = false;
    setOn(true);
    setStatus('');
    setSaid('');
    const g = alRef.current.startsWith('en') ? 'Hi! I am your SpeakUp conversation partner. What would you like to talk about?' : alRef.current.startsWith('ru') ? 'Привет! Я твой собеседник SpeakUp. О чём хочешь поговорить?' : 'Salom! Men SpeakUp suhbatdoshingman. Nima haqida gaplashamiz?';
    a.h.push({ role: 'assistant', content: g });
    setSub(g);
    a.busy = true;
    const n = a.n;
    say(g, () => {
      if (n !== a.n) return;
      a.busy = false;
      if (a.on) setTimeout(hear, 300);
    });
  };

  const send = () => {
    const v = typed.trim();
    if (!v || A.current.busy) return;
    setTyped('');
    setSaid(v);
    try { A.current.sr && A.current.sr.abort(); } catch { }
    ask(v);
  };

  return (
    <section id="ai">
      <div className="wrap">
        <div className="card">
          <h2>{t('ai.h')}</h2>
          <div
            id="ailock"
            className="row"
            hidden={premium}
            style={{
              justifyContent: 'space-between',
              background: 'var(--soft)',
              borderRadius: 16,
              padding: '12px 16px',
              margin: '8px 0 4px'
            }}
          >
            <span className="lab" id="aifree">{t('ai.lock')}</span>
            <button
              className="btn"
              id="aibuy"
              type="button"
              style={{ padding: '9px 16px', fontSize: 14 }}
              onClick={() => buy('month')}
            >
              {t('ai.buy')}
            </button>
          </div>

          <div id="aiapp" hidden={!premium}>
            <p className="lead" style={{ fontSize: 16 }}>{t('ai.sub')}</p>
            <div className="row">
              <span className="lab">{t('ai.role')}</span>
              <span className="row" id="ach">
                {[0, 1, 2].map((i) => (
                  <button
                    key={i}
                    type="button"
                    className="chip"
                    aria-pressed={i === role}
                    onClick={() => {
                      if (A.current.on) return;
                      A.current.r = i;
                      setRole(i);
                    }}
                  >
                    {t('ar' + i)}
                  </button>
                ))}
              </span>
              <label className="lab" htmlFor="al">{t('tr.lang')}</label>
              <LangSelect id="al" value={al} onChange={setAl} />
            </div>
            <div className={'face' + (face ? ' ' + face : '')} id="face">
              <svg viewBox="0 0 120 120" aria-hidden="true">
                <circle cx="60" cy="60" r="54" fill="var(--soft)" stroke="var(--accent)" strokeWidth="4" />
                <g className="eyes">
                  <circle cx="42" cy="50" r="6" fill="var(--ink)" />
                  <circle cx="78" cy="50" r="6" fill="var(--ink)" />
                </g>
                <ellipse className="mouth" cx="60" cy="82" rx="14" ry="3" fill="var(--ink)" />
              </svg>
            </div>
            <div className="bub" id="asub" aria-live="polite">{sub}</div>
            {localMode && <p className="priv">{t('ai.localNote')}</p>}
            <div className="bub u" id="ame">{said}</div>
            <div className="row">
              <button className="btn" id="ago" type="button" onClick={toggle}>
                {t(on ? 'ai.stop' : 'ai.start')}
              </button>
              <span className="lab" id="ast" role="status">{status}</span>
            </div>
            <div className="row" style={{ marginTop: 12 }}>
              <input
                id="ati"
                type="text"
                maxLength={500}
                placeholder={t('ai.ph')}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && send()}
                style={{ flex: 1, minWidth: 180 }}
              />
              <button className="btn ghost" id="asd" type="button" onClick={send}>{t('ai.send')}</button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
