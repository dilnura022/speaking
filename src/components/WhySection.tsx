'use client';

import { useApp } from '@/context/AppContext';

const ICONS = [
  <svg key="g" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c2.6 2.6 4 5.7 4 9s-1.4 6.4-4 9c-2.6-2.6-4-5.7-4-9s1.4-6.4 4-9z" />
  </svg>,
  <svg key="s" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M2 9l10-5 10 5-10 5z" />
    <path d="M6 11.5V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.5" />
  </svg>,
  <svg key="c" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M14.5 9.2c-.5-.8-1.4-1.2-2.5-1.2-1.4 0-2.5.7-2.5 1.8 0 2.5 5 1.2 5 3.7 0 1.1-1.1 1.8-2.5 1.8-1.1 0-2-.4-2.5-1.2M12 6.5V8m0 8v1.5" />
  </svg>
];

export default function WhySection() {
  const { t } = useApp();
  return (
    <section id="why">
      <div className="wrap">
        <h2>{t('why.h')}</h2>
        <p className="lead">{t('why.sub')}</p>
        <div className="wcards">
          {[1, 2, 3].map((n) => (
            <div className="wc" key={n}>
              {ICONS[n - 1]}
              <h3>{t(`why.c${n}h`)}</h3>
              <p>{t(`why.c${n}p`)}</p>
            </div>
          ))}
        </div>
        <p className="priv">{t('why.note')}</p>
      </div>
    </section>
  );
}
