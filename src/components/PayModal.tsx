'use client';

import { useEffect, useRef, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { api } from '@/lib/api';
import { CARD } from '@/lib/analyze';
import type { ApiError, Me } from '@/lib/types';

export default function PayModal() {
  const { t, lang, payPlan, closePay, setMe } = useApp();
  const [rc, setRc] = useState<string | null>(null);
  const [fname, setFname] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [burst, setBurst] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (payPlan) {
      setRc(null);
      setFname('');
      setErr('');
      if (fileInput.current) fileInput.current.value = '';
    }
  }, [payPlan]);

  const onFile = (f: File | undefined) => {
    setErr('');
    if (!f) return;
    if (f.size > 10 * 1048576) {
      setErr('pay.big');
      return;
    }
    const img = new Image();
    const u = URL.createObjectURL(f);
    img.onload = () => {
      const k = Math.min(1, 1400 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
      setRc(c.toDataURL('image/jpeg', 0.8));
      setFname(f.name);
      URL.revokeObjectURL(u);
    };
    img.onerror = () => setErr('er.receipt');
    img.src = u;
  };

  const copy = () => {
    try {
      navigator.clipboard.writeText(CARD.no.replace(/\s/g, ''));
    } catch {}
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const submit = () => {
    if (!rc) {
      setErr('pay.need');
      return;
    }
    setBusy(true);
    api<Me>('/api/pay', { method: 'POST', body: { plan: payPlan, receipt: rc } })
      .then((u) => {
        setMe(u);
        closePay();
        setBurst(true);
        setTimeout(() => setBurst(false), 2500);
        setTimeout(() => document.getElementById('ai')?.scrollIntoView({ behavior: 'smooth' }), 80);
      })
      .catch((j: ApiError) => setErr('er.' + ((j && j.error) || 'x')))
      .finally(() => setBusy(false));
  };

  const year = payPlan === 'year';

  return (
    <>
      <div className={'mod' + (payPlan ? ' show' : '')} id="pm" role="dialog" aria-modal="true">
        <div className="card pop" style={{ maxWidth: 440, width: '100%', maxHeight: '92vh', overflow: 'auto' }}>
          <h2>{t('pay.h')}</h2>
          <p className="lead" id="pmp" style={{ fontSize: 18, marginBottom: 12 }}>
            {payPlan ? t(year ? 'py.t' : 'pm.t') + ' — ' + (year ? '490 000' : '49 000') + ' ' + t('som') : ''}
          </p>
          <p className="priv" style={{ margin: '0 0 8px' }}>{t('pay.s1')}</p>
          <div className="bank">
            <div className="bank-chip" />
            <div className="bank-no" id="cno">{CARD.no}</div>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span id="cnm">{CARD.name}</span>
              <button className="ico" id="ccp" type="button" onClick={copy}>
                {t(copied ? 'pay.copied' : 'pay.copy')}
              </button>
            </div>
          </div>
          <p className="priv" style={{ margin: '14px 0 8px' }}>{t('pay.s2')}</p>
          <label className="drop" id="drop">
            <input
              id="rcf"
              ref={fileInput}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => onFile(e.target.files?.[0])}
            />
            {rc && (
              // eslint-disable-next-line @next/next/no-img-element
              <img id="rcp" src={rc} alt="" />
            )}
            <span id="rct">{fname || t('pay.pick')}</span>
          </label>
          <div className="priv" id="pme" style={{ color: 'var(--bad)' }} role="alert">
            {err ? t(err) : ''}
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn" id="pmgo" type="button" disabled={busy} onClick={submit}>{t('pay.go')}</button>
            <button className="btn ghost" id="pmx" type="button" onClick={closePay}>{t('cancel')}</button>
          </div>
        </div>
      </div>
      {burst && <div className="ok-burst">{lang === 'ru' ? 'Чек отправлен на проверку' : 'Chek tekshiruvga yuborildi'}</div>}
    </>
  );
}
