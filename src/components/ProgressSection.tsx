'use client';

import { useEffect, useRef, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { dayKey } from '@/lib/analyze';
import AdvancedAnalytics from '@/components/AdvancedAnalytics';

export default function ProgressSection() {
  const { t, sessions, resetSessions, dateLocale } = useApp();
  const [sure, setSure] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const n = sessions.length;
  const best = n ? Math.max(...sessions.map((x) => x.s)) : null;

  const days = new Set(sessions.map((x) => dayKey(x.d)));
  let streak = 0;
  const d = new Date();
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  while (days.has(dayKey(d))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }

  const ok = [n > 0, streak >= 3, best != null && best >= 80, n >= 5];

  const L = sessions.slice(-12);
  const W = 600;
  const H = 140;
  const px = (i: number) => (L.length < 2 ? W / 2 : 20 + (i * (W - 40)) / (L.length - 1));
  const py = (s: number) => H - 16 - (s * (H - 32)) / 100;

  const onReset = () => {
    if (!sure) {
      setSure(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setSure(false), 3000);
      return;
    }
    clearTimeout(timer.current);
    setSure(false);
    resetSessions();
  };

  return (
    <section id="progress" className="band">
      <div className="wrap">
        <h2>{t('pr.h')}</h2>
        <div className="stats">
          <div><strong id="s1">{n}</strong><span>{t('pr.n')}</span></div>
          <div><strong id="s2">{best == null ? '–' : best}</strong><span>{t('pr.best')}</span></div>
          <div><strong id="s3">{streak}</strong><span>{t('pr.streak')}</span></div>
        </div>
        <div id="chart">
          {!n ? (
            <p className="priv">{t('pr.empty')}</p>
          ) : (
            <svg className="ch" viewBox="0 0 600 140" role="img" aria-label="Score chart">
              <polyline
                points={L.map((x, i) => px(i) + ',' + py(x.s)).join(' ')}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              {L.map((x, i) => (
                <g key={i}>
                  <circle cx={px(i)} cy={py(x.s)} r="5" fill="var(--accent)" />
                  <text
                    x={px(i)}
                    y={py(x.s) - 10}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="700"
                    fill="var(--muted)"
                  >
                    {x.s}
                  </text>
                </g>
              ))}
            </svg>
          )}
        </div>
        <div className="bd" id="bd">
          {ok.map((o, i) => (
            <span key={i} className={o ? 'ok' : ''}>
              {(o ? '✓ ' : '') + t('b' + i)}
            </span>
          ))}
        </div>
        <h3>{t('pr.hist')}</h3>
        <ul className="hist" id="hs">
          {sessions
            .slice(-5)
            .reverse()
            .map((x) => {
              const dt = new Date(x.d);
              return (
                <li key={x.d}>
                  <span>
                    {dt.toLocaleDateString(dateLocale, { day: 'numeric', month: 'short' })} ·{' '}
                    {dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  <span>
                    {x.w != null ? x.w + ' ' + t('wpm') + ' · ' : ''}
                    {x.f} ✕ · <b>{x.s}</b>
                  </span>
                </li>
              );
            })}
        </ul>
        <AdvancedAnalytics />
        <div className="row" style={{ marginTop: 16 }}>
          <button className="btn ghost" id="rs" type="button" onClick={onReset}>
            {t(sure ? 'pr.sure' : 'pr.reset')}
          </button>
        </div>
      </div>
    </section>
  );
}
