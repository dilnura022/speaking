'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { api } from '@/lib/api';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import AuthAudio from '@/components/AuthAudio';

function shortName(value: string) {
  const raw = String(value || 'O‘quvchi').split('@')[0].trim();
  if (!raw || raw.toLowerCase().includes('o‘quvchi')) return 'O‘quvchi';
  return raw.length > 18 ? raw.slice(0, 16) + '…' : raw;
}

export default function CommunityPage() {
  const { t, me, booting, lang } = useApp();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const opened = items.find((a) => a.id === openId) || null;
  const tx = {
    comments: lang === 'ru' ? 'Комментарии' : 'Izohlar',
    none: lang === 'ru' ? 'Пока нет комментариев. Будь первым!' : 'Hozircha izoh yo‘q. Birinchi bo‘l!',
    close: lang === 'ru' ? 'Закрыть' : 'Yopish',
  };
  const fmt = (c: any) => c.created
    ? new Date(c.created).toLocaleString(lang === 'uz' ? 'uz-UZ' : lang === 'ru' ? 'ru-RU' : 'en-US', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : (lang === 'ru' ? 'Только что' : 'Hozirgina');

  // Modal ochiq: Escape bilan yopish va orqa sahifa scrollini bloklash
  useEffect(() => {
    if (!openId) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpenId(null); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    setTimeout(() => inputRef.current?.focus(), 50);
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [openId]);

  const load = useCallback(() => {
    setLoading(true);
    api<any[]>('/api/audios')
      .then(setItems)
      .catch(() => setMessage('er.x'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!me) { setItems([]); return; }
    load();
  }, [me?.email, load]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { document.title = 'SpeakUp — ' + t('audio.community'); }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const postComment = async (id: string) => {
    const text = (drafts[id] || '').trim();
    if (!text) return;
    try {
      await api('/api/audios/' + id + '/comments', { method: 'POST', body: { text } });
      setDrafts((d) => ({ ...d, [id]: '' }));
      setMessage('');
      load();
    } catch { setMessage('audio.commentError'); }
  };

  const remove = async (id: string) => {
    if (!window.confirm(t('audio.deleteConfirm'))) return;
    try {
      await api('/api/audios/' + id, { method: 'DELETE' });
      setItems((old) => old.filter((a) => a.id !== id));
      setOpenId((cur) => (cur === id ? null : cur));
      setMessage('audio.deleted');
    } catch { setMessage('audio.deleteError'); }
  };

  return (
    <>
      <Header />
      <main id="top">
        <section id="community" style={{ paddingTop: 20 }}>
          <div className="wrap">
            <div className="card">
              <h2>{t('audio.community')}</h2>
              <p className="lead" style={{ fontSize: 16 }}>{t('community.sub')}</p>

              {!me && !booting && (
                <div className="row" style={{ justifyContent: 'space-between', background: 'var(--soft)', borderRadius: 16, padding: '12px 16px' }}>
                  <span className="lab">{t('community.login')}</span>
                  <a className="btn" href="/#login" style={{ padding: '9px 16px', fontSize: 14 }}>{t('au.login')}</a>
                </div>
              )}

              {me && (
                <section className="public-audio-wall" style={{ marginTop: 8 }}>
                  {!loading && items.length === 0 && <p className="priv">{t('community.empty')}</p>}
                  <div className="audio-cards-grid">
                    {items.map((item) => (
                      <article className="audio-community-item audio-mini-card" key={item.id}>
                        <div className="community-audio-heading">
                          <div><span className="community-eyebrow">O‘QUVCHI AUDIOSI</span><h3>{item.title}</h3></div>
                          <span className="community-author">{shortName(item.author)}</span>
                        </div>
                        <AuthAudio id={item.id} />
                        <div className="mini-card-actions">
                          <button className="mini-comments-btn" type="button" onClick={() => setOpenId(item.id)}>
                            💬 {tx.comments} <span className="mini-count">{(item.comments || []).length}</span>
                          </button>
                          {item.canDelete && <button className="btn ghost danger" type="button" onClick={() => void remove(item.id)}>{t('audio.delete')}</button>}
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              )}
              {message && <p className="priv" role="status">{t(message)}</p>}
            </div>
          </div>
        </section>
      </main>

      {opened && (
        <div className="comment-modal-overlay" onClick={() => setOpenId(null)}>
          <div className="comment-modal" role="dialog" aria-modal="true" aria-label={tx.comments} onClick={(e) => e.stopPropagation()}>
            <div className="comment-modal-head">
              <div>
                <span className="community-eyebrow">{tx.comments.toUpperCase()}</span>
                <h3>{opened.title}</h3>
              </div>
              <button className="comment-modal-close" type="button" onClick={() => setOpenId(null)} aria-label={tx.close}>✕</button>
            </div>
            <div className="comment-modal-body">
              {(opened.comments || []).length === 0 && <p className="priv">{tx.none}</p>}
              {(opened.comments || []).map((c: any, i: number) => {
                const name = shortName(c.author);
                return <div className="audio-comment" key={c.created || i}>
                  <span className="comment-avatar" aria-hidden="true">{name.slice(0, 2).toUpperCase()}</span>
                  <div className="comment-content"><div className="comment-meta"><b>{name}</b><time>{fmt(c)}</time></div><p>{c.text}</p></div>
                </div>;
              })}
            </div>
            <div className="community-comment-form comment-modal-form">
              <input
                ref={inputRef}
                aria-label={t('audio.writeComment')}
                maxLength={500}
                value={drafts[opened.id] || ''}
                onChange={(e) => setDrafts((d) => ({ ...d, [opened.id]: e.target.value }))}
                onKeyDown={(e) => e.key === 'Enter' && void postComment(opened.id)}
                placeholder={t('audio.writeComment')}
              />
              <button className="community-submit" type="button" onClick={() => void postComment(opened.id)}>{t('audio.comment')} <span aria-hidden="true">→</span></button>
            </div>
          </div>
        </div>
      )}
      <Footer />
    </>
  );
}
