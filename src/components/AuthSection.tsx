"use client";
import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { api, setToken } from '../lib/api';
import type { ApiError, Me } from '../lib/types';

type View = 'main' | 'forgot' | 'reset' | 'verify';
type AuthReply = { token?: string; user?: Me; verify?: boolean };

export default function AuthSection() {
  const { t, lang, mode, setMode, enter } = useApp();
  const [view, setView] = useState<View>('main');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [cool, setCool] = useState(0);
  const [showPw, setShowPw] = useState(false);
  const L = mode === 'login';

  // "Kodni qayta yuborish" uchun 60 soniyalik kutish
  useEffect(() => {
    if (cool <= 0) return;
    const id = setTimeout(() => setCool((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cool]);

  const show = (v: View) => { setShowPw(false); setView(v); setErr(''); setInfo(''); setCode(''); setPw(''); };
  const fail = (e: unknown) => setErr('er.' + ((e as ApiError)?.error || 'x'));
  const finish = (j: AuthReply) => {
    if (!j.token || !j.user) return;
    setToken(j.token);
    setPw(''); setCode('');
    enter(j.user, !j.user.admin);
  };

  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setErr(''); setInfo(''); setBusy(true);
    try { await fn(); } catch (e) { fail(e); } finally { setBusy(false); }
  }

  const go = () => run(async () => {
    try {
      const j = await api<AuthReply>(L ? '/api/login' : '/api/register', { method: 'POST', body: { email, password: pw, lang } });
      if (j.verify) { show('verify'); setInfo(t('vf.sub').replace('{e}', email)); setCool(60); return; }
      finish(j);
    } catch (e) {
      if ((e as ApiError)?.error === 'unverified') { show('verify'); setInfo(t('vf.sub').replace('{e}', email)); setCool(60); return; }
      throw e;
    }
  });

  const sendReset = () => run(async () => {
    await api('/api/forgot', { method: 'POST', body: { email, lang } });
    setView('reset'); setCode(''); setPw(''); setInfo(t('fp.sent')); setCool(60);
  });

  const doReset = () => run(async () => finish(await api<AuthReply>('/api/reset', { method: 'POST', body: { email, code, password: pw, lang } })));
  const doVerify = () => run(async () => finish(await api<AuthReply>('/api/verify', { method: 'POST', body: { email, code } })));
  const resend = () => run(async () => {
    await api(view === 'verify' ? '/api/resend' : '/api/forgot', { method: 'POST', body: { email, lang } });
    setInfo(t(view === 'verify' ? 'vf.sent' : 'fp.sent')); setCool(60);
  });

  // Parol 6 belgidan kam bo'lsa "(kamida 6 belgi)" yozuvi chiqadi, 6 va undan ko'p bo'lsa yo'qoladi (faqat ro'yxatdan o'tish / yangi parol).
  const pwLabel = (needsRule: boolean) => (needsRule && pw.length < 6 ? t('au.pw') : t('au.pw0'));
  const hintClass = (needsRule: boolean) => (needsRule && pw.length < 6 ? 'lab pwhint' : 'lab');

  const msg = <>
    <div className="priv" role="alert" style={{ color: 'var(--bad)' }}>{err ? t(err) : ''}</div>
    {info && <div className="okmsg" role="status">{info}</div>}
  </>;
  const back = (to: View) => <button type="button" className="linkbtn" onClick={() => show(to)}>{t('vf.back')}</button>;
  const resendBtn = <button type="button" className="linkbtn" disabled={busy || cool > 0} onClick={() => void resend()} style={{ marginLeft: 16 }}>
    {t('vf.resend')}{cool > 0 ? ` (${cool})` : ''}
  </button>;
  const codeInput = <>
    <label className="lab" htmlFor="cd">{t('vf.code')}</label>
    <input id="cd" inputMode="numeric" pattern="[0-9]*" required maxLength={6} autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
  </>;

  const eyeBtn = <button type="button" className="pw-eye" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Parolni yashirish' : 'Parolni ko‘rsatish'} aria-pressed={showPw} tabIndex={-1}>
    {showPw
      ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
      : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>}
  </button>;

  return <section id="auth" style={{ paddingTop: 20 }}><div className="wrap"><div className="card" style={{ maxWidth: 480 }}>
    {view === 'main' && <>
      <div className="row" role="tablist">
        <button className="chip" aria-pressed={L} onClick={() => { setMode('login'); setErr(''); }}>{t('au.login')}</button>
        <button className="chip" aria-pressed={!L} onClick={() => { setMode('reg'); setErr(''); }}>{t('au.reg')}</button>
      </div>
      <h2 style={{ marginTop: 14 }}>{t(L ? 'au.lh' : 'au.rh')}</h2>
      <p className="lead">{t(L ? 'au.lsub' : 'au.sub')}</p>
      <form onSubmit={(e) => { e.preventDefault(); void go(); }}>
        <label className="lab" htmlFor="em">{t('au.em')}</label>
        <input id="em" type="email" required maxLength={120} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label className={hintClass(!L)} htmlFor="pw">{pwLabel(!L)}</label>
        <div className="pw-wrap"><input id="pw" type={showPw ? 'text' : 'password'} required minLength={L ? undefined : 6} maxLength={100} autoComplete={L ? 'current-password' : 'new-password'} value={pw} onChange={(e) => setPw(e.target.value)} />{eyeBtn}</div>
        {L && <div><button type="button" className="linkbtn" onClick={() => show('forgot')}>{t('fp.link')}</button></div>}
        {msg}
        <button className="btn" disabled={busy} style={{ marginTop: 14 }}>{busy ? '…' : t(L ? 'au.login' : 'au.reg')}</button>
      </form>
    </>}

    {view === 'forgot' && <>
      <h2>{t('fp.h')}</h2>
      <p className="lead">{t('fp.sub')}</p>
      <form onSubmit={(e) => { e.preventDefault(); void sendReset(); }}>
        <label className="lab" htmlFor="fe">{t('au.em')}</label>
        <input id="fe" type="email" required maxLength={120} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        {msg}
        <button className="btn" disabled={busy} style={{ marginTop: 14 }}>{busy ? '…' : t('fp.send')}</button>
      </form>
      {back('main')}
    </>}

    {view === 'reset' && <>
      <h2>{t('fp.h')}</h2>
      <form onSubmit={(e) => { e.preventDefault(); void doReset(); }}>
        {codeInput}
        <label className={hintClass(true)} htmlFor="np">{pw.length < 6 ? t('au.pw') : t('fp.newpw')}</label>
        <div className="pw-wrap"><input id="np" type={showPw ? 'text' : 'password'} required minLength={6} maxLength={100} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />{eyeBtn}</div>
        {msg}
        <button className="btn" disabled={busy} style={{ marginTop: 14 }}>{busy ? '…' : t('fp.go')}</button>
      </form>
      {back('forgot')}{resendBtn}
    </>}

    {view === 'verify' && <>
      <h2>{t('vf.h')}</h2>
      <form onSubmit={(e) => { e.preventDefault(); void doVerify(); }}>
        {codeInput}
        {msg}
        <button className="btn" disabled={busy} style={{ marginTop: 14 }}>{busy ? '…' : t('vf.go')}</button>
      </form>
      {back('main')}{resendBtn}
    </>}
  </div></div></section>;
}
