'use client';

import { useEffect, useRef, useState } from 'react';

const OPTIONS = [
  { value: 'uz-UZ', label: 'Oʻzbekcha', code: 'UZ' },
  { value: 'ru-RU', label: 'Русский', code: 'RU' },
  { value: 'en-US', label: 'English', code: 'EN' }
];

export default function LangSelect({
  id,
  value,
  onChange
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const idx = Math.max(0, OPTIONS.findIndex((o) => o.value === value));
  const [active, setActive] = useState(idx);
  const box = useRef<HTMLDivElement>(null);

  // Tashqariga bosilganda yopish
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') return setOpen(false);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) { setActive(idx); return setOpen(true); }
      const d = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i + d + OPTIONS.length) % OPTIONS.length);
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (open) pick(OPTIONS[active].value);
      else { setActive(idx); setOpen(true); }
    }
  };

  return (
    <div className={'dd' + (open ? ' open' : '')} ref={box}>
      <button
        id={id}
        type="button"
        className="dd-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => { setActive(idx); setOpen(!open); }}
        onKeyDown={onKey}
      >
        <span>{OPTIONS[idx].label}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <ul className="dd-list" role="listbox">
          {OPTIONS.map((o, i) => (
            <li
              key={o.value}
              role="option"
              aria-selected={o.value === value}
              className={i === active ? 'act' : ''}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(o.value)}
            >
              <span>{o.label}</span>
              <span className="dd-code">{o.code}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}