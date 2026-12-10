'use client';

import { useApp } from '@/context/AppContext';

export default function PricingSection() {
  const { t, me, buy, dateLocale } = useApp();
  const pr = !!(me && me.premium);
  const buyLabel = pr && me?.until ? t('p.on') + ' ' + new Date(me.until).toLocaleDateString(dateLocale) : t('buy');
  return (
    <section id="price" className="band">
      <div className="wrap">
        <h2>{t('pc.h')}</h2>
        <p className="lead">{t('pc.sub')}</p>
        <div className="plans">
          <div className="plan">
            <h3>Start</h3>
            <div className="price">0 <small>{t('som')}</small></div>
            <ul>
              <li>{t('p1a')}</li>
              <li>{t('p1b')}</li>
              <li>{t('p1c')}</li>
            </ul>
            <a className="btn ghost" id="b0" href={me ? '#train' : '#auth'}>
              {t(me ? 'p.go' : 'p.start')}
            </a>
          </div>
          <div className="plan top2">
            <h3>{t('pm.t')}</h3>
            <div className="price">49 000 <small>{t('mo')}</small></div>
            <ul>
              <li>{t('p2a')}</li>
              <li>{t('p2b')}</li>
              <li>{t('p2c')}</li>
            </ul>
            <button className="btn" id="bm" type="button" disabled={pr} onClick={() => buy('month')}>
              {buyLabel}
            </button>
          </div>
          <div className="plan">
            <h3>{t('py.t')}</h3>
            <div className="price">490 000 <small>{t('yr')}</small></div>
            <ul>
              <li>{t('p3a')}</li>
              <li>{t('p3b')}</li>
              <li>{t('p3c')}</li>
            </ul>
            <button className="btn" id="by" type="button" disabled={pr} onClick={() => buy('year')}>
              {buyLabel}
            </button>
          </div>
        </div>
        <p className="priv">{t('sc')}</p>
      </div>
    </section>
  );
}
