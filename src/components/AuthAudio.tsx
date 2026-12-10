'use client';
import { useEffect, useRef, useState } from 'react';
import { apiBlob } from '@/lib/api';

/** Himoyalangan audio faylni yuklaydi va SpeakUp uchun maxsus boshqaruvlarni beradi. */
export default function AuthAudio({ id }: { id: string }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    let alive = true;
    let objectUrl = '';
    apiBlob('/api/audios/' + id)
      .then((blob) => { if (!alive) return; objectUrl = URL.createObjectURL(blob); setUrl(objectUrl); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [id]);

  useEffect(() => { if (audioRef.current) audioRef.current.playbackRate = speed; }, [speed, url]);
  const seek = (amount: number) => {
    const audio = audioRef.current;
    if (audio) audio.currentTime = Math.max(0, Math.min(duration || audio.duration || 0, audio.currentTime + amount));
  };
  const toggle = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) { try { await audio.play(); } catch { setFailed(true); } }
    else audio.pause();
  };
  const time = (value: number) => {
    if (!Number.isFinite(value)) return '0:00';
    return `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`;
  };
  if (failed) return <p className="audio-load-error" role="status">Audio yuklanmadi. Sahifani yangilab ko‘ring.</p>;

  return <div className="speak-audio-player">
    <audio ref={audioRef} src={url || undefined} preload="metadata"
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
      onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
      onDurationChange={(e) => setDuration(e.currentTarget.duration)}
      onEnded={() => setPlaying(false)} />
    <div className="speak-player-main">
      <button className="speak-play-button" type="button" onClick={() => void toggle()} disabled={!url} aria-label={playing ? 'Pauza' : 'Ijro et'}>
        {playing ? 'Ⅱ' : '▶'}
      </button>
      <div className="speak-track-area">
        <input className="speak-progress" type="range" min={0} max={duration || 0} step="0.1" value={Math.min(current, duration || 0)}
          onChange={(e) => { const v = Number(e.target.value); if (audioRef.current) audioRef.current.currentTime = v; setCurrent(v); }}
          aria-label="Audio vaqt chizig‘i" disabled={!url || !duration} />
        <div className="speak-time-row"><span>{time(current)}</span><span>{time(duration)}</span></div>
      </div>
    </div>
    <div className="speak-player-tools">
      <button type="button" onClick={() => seek(-10)} disabled={!url} aria-label="10 soniya orqaga">↶ 10s</button>
      <button type="button" onClick={() => seek(10)} disabled={!url} aria-label="10 soniya oldinga">10s ↷</button>
      <label>Tezlik <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
        {[0.75, 1, 1.25, 1.5, 1.75, 2].map((v) => <option key={v} value={v}>{v}x</option>)}
      </select></label>
    </div>
  </div>;
}
