'use client';

import Link from 'next/link';
import { useApp } from '@/context/AppContext';

export default function Header() {
  const { t, me, lang, setLang, leave, toggleTheme } = useApp();
  return (
    <header>
      <div className="wrap nav">
        <a className="logo" href="/#top">
          <i />
          SpeakUp
        </a>
        <nav className="links">
          <a className="need" href="/#train">{t('nav.train')}</a>
          <Link className="need" href="/community">{t('audio.community')}</Link>
          <a className="need" href="/#progress">{t('nav.prog')}</a>
          <a className="need" href="/#ai">{t('nav.ai')}</a>
          <a className="pub" href="/#why">{t('nav.why')}</a>
          <a className="pub" href="/#how">{t('nav.how')}</a>
          <a className="pub" href="/#price">{t('nav.price')}</a>
        </nav>
        <div className="right">
          <span className="lab" id="who">{me?.email}</span>
          <button className="ico" id="lo" type="button" hidden={!me} onClick={leave}>
            {t('out')}
          </button>
          <a className="btn ghost" id="lg" href="/#login" style={{ padding: '8px 14px', fontSize: 14 }}>
            {t('au.login')}
          </a>
          <a className="btn" id="rg" href="/#auth" style={{ padding: '8px 14px', fontSize: 14 }}>
            {t('nav.reg')}
          </a>
          <div className="seg" role="group" aria-label="Til / Язык">
            <button type="button" aria-pressed={lang === 'uz'} onClick={() => setLang('uz')}>UZ</button>
            <button type="button" aria-pressed={lang === 'ru'} onClick={() => setLang('ru')}>RU</button>
          </div>
          <button className="ico" id="th" type="button" aria-label="Theme" onClick={toggleTheme}>◐</button>
        </div>
      </div>
    </header>
  );
}
