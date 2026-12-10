'use client';

import { useApp } from '@/context/AppContext';

export default function HowSection() {
  const { t } = useApp();
  return (
    <section id="how">
      <div className="wrap">
        <h2>{t('how.h')}</h2>
        <div className="steps">
          {[1, 2, 3].map((n) => (
            <div className="step" key={n}>
              <h3>{t(`h${n}t`)}</h3>
              <p>{t(`h${n}p`)}</p>
              <span className={'tag' + (n < 3 ? ' ok' : '')}>{t(n < 3 ? 'now' : 'soon')}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
