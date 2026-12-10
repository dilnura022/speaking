'use client';

import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { api } from '@/lib/api';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import AuthAudio from '@/components/AuthAudio';

export default function CommunityPage() {
  const { t, me, booting, lang } = useApp();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');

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
                  {items.map((item) => (
                    <article className="audio-community-item" key={item.id}>
                      <b>{item.title}</b><small>{item.author}</small>
                      <AuthAudio id={item.id} />
                      <div className="audio-comment-list">
                        {(item.comments || []).map((c: any, i: number) => <p key={i}><b>{c.author}:</b> {c.text}</p>)}
                      </div>
                      <div className="row">
                        <input
                          aria-label={t('audio.writeComment')}
                          maxLength={500}
                          value={drafts[item.id] || ''}
                          onChange={(e) => setDrafts((d) => ({ ...d, [item.id]: e.target.value }))}
                          onKeyDown={(e) => e.key === 'Enter' && void postComment(item.id)}
                          placeholder={t('audio.writeComment')}
                        />
                        <button className="btn ghost" type="button" onClick={() => void postComment(item.id)}>{t('audio.comment')}</button>
                        {item.canDelete && <button className="btn ghost danger" type="button" onClick={() => void remove(item.id)}>{t('audio.delete')}</button>}
                      </div>
                    </article>
                  ))}
                </section>
              )}
              {message && <p className="priv" role="status">{t(message)}</p>}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
