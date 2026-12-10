'use client';
import { useEffect, useState } from 'react';
import { apiBlob } from '@/lib/api';

/** Audio faylni token bilan yuklab, <audio> da ijro etadi (audio endpoint himoyalangan). */
export default function AuthAudio({ id }: { id: string }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    let objectUrl = '';
    apiBlob('/api/audios/' + id)
      .then((blob) => { if (!alive) return; objectUrl = URL.createObjectURL(blob); setUrl(objectUrl); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [id]);
  if (failed) return <small>Audio yuklanmadi</small>;
  return <audio controls preload="none" src={url || undefined} />;
}
