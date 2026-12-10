'use client';

import { useMemo } from 'react';
import { useApp } from '@/context/AppContext';
import type { Session } from '@/lib/types';

function average(values: number[]) {
  return values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;
}

export default function AdvancedAnalytics() {
  const { t, sessions } = useApp();
  const data = useMemo(() => {
    const recent = sessions.slice(-10);
    const scores = recent.map(x => x.s).filter(Number.isFinite);
    const speeds = recent.map(x => x.w).filter((x): x is number => x != null && Number.isFinite(x));
    const minutes = recent.reduce((sum, x) => sum + (x.dur || 0), 0) / 60;
    const quality = [
      { key: 'feedback.clarity', value: average(recent.map(x => x.clarity).filter((x): x is number => x != null)) },
      { key: 'feedback.structure', value: average(recent.map(x => x.structure).filter((x): x is number => x != null)) },
      { key: 'feedback.vocabulary', value: average(recent.map(x => x.vocabulary).filter((x): x is number => x != null)) },
      { key: 'feedback.completeness', value: average(recent.map(x => x.completeness).filter((x): x is number => x != null)) },
      { key: 'feedback.grammar', value: average(recent.map(x => x.grammar).filter((x): x is number => x != null)) },
      { key: 'feedback.argumentation', value: average(recent.map(x => x.argumentation).filter((x): x is number => x != null)) }
    ];
    const first = scores.length ? scores[0] : null;
    const last = scores.length ? scores[scores.length - 1] : null;
    return {
      count: sessions.length,
      average: average(scores),
      pace: average(speeds),
      minutes: Math.round(minutes * 10) / 10,
      change: first != null && last != null ? last - first : null,
      bars: recent.slice(-7), quality
    };
  }, [sessions]);

  return (
    <section className="feature-panel analytics-panel" aria-labelledby="analytics-title">
      <div className="feature-heading">
        <div>
          <span className="eyebrow">YOUR SPEAKING JOURNEY</span>
          <h3 id="analytics-title">{t('analytics.title')}</h3>
          <p className="muted-copy">{t('analytics.subtitle')}</p>
        </div>
        <span className="source-pill">{t('analytics.last10')}</span>
      </div>
      <div className="analytics-grid">
        <div className="analytics-stat"><span>{t('analytics.average')}</span><strong>{data.average ?? '–'}<small>/100</small></strong></div>
        <div className="analytics-stat"><span>{t('analytics.pace')}</span><strong>{data.pace ?? '–'}<small> {t('wpm')}</small></strong></div>
        <div className="analytics-stat"><span>{t('analytics.minutes')}</span><strong>{data.minutes}<small> {t('analytics.min')}</small></strong></div>
        <div className="analytics-stat"><span>{t('analytics.change')}</span><strong className={data.change == null ? '' : data.change >= 0 ? 'metric-positive' : 'metric-negative'}>{data.change == null ? '–' : (data.change > 0 ? '+' : '') + data.change}</strong></div>
      </div>
      <div className="analytics-quality">
        <strong>{t('analytics.quality')}</strong>
        {data.quality.map(item => <div className="quality-row" key={item.key}>
          <span>{t(item.key)}</span><div className="metric-track"><i style={{ width: (item.value ?? 0) + '%' }} /></div><b>{item.value == null ? '–' : item.value + '%'}</b>
        </div>)}
      </div>
      <div className="analytics-chart-wrap">
        <div className="analytics-chart-title"><strong>{t('analytics.trend')}</strong><span>{data.count} {t('analytics.sessions')}</span></div>
        {data.bars.length ? (
          <div className="analytics-bars" role="img" aria-label={t('analytics.trend')}>
            {data.bars.map((session: Session, index: number) => (
              <div className="analytics-bar-column" key={session.d + '-' + index}>
                <span>{session.s}</span>
                <div className="analytics-bar-track"><i style={{ height: Math.max(4, session.s) + '%' }} /></div>
                <small>{new Date(session.d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</small>
              </div>
            ))}
          </div>
        ) : <p className="muted-copy">{t('analytics.empty')}</p>}
      </div>
      <p className="feature-footnote">{t('analytics.note')}</p>
    </section>
  );
}
