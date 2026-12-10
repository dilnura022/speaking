'use client';

import { useApp } from '@/context/AppContext';

export default function Hero() {
  const { t, me } = useApp();
  return (
    <div className="wrap hero">
      <h1>{t('h1')}</h1>
      <p className="lead">{t('lead')}</p>
      <a className="btn" id="cta" href={me ? '#train' : '#auth'}>{t('cta')}</a>
      <p className="priv">{t('priv')}</p>
    </div>
  );
}
