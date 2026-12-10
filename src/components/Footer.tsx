'use client';

import { useApp } from '@/context/AppContext';

export default function Footer() {
  const { t } = useApp();
  return (
    <footer>
      <div className="wrap">{t('foot')}</div>
    </footer>
  );
}
