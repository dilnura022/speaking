// Ovoz sintezi: Aisha (AISHA_API_KEY bo'lsa) -> Microsoft Edge TTS (kalitsiz, o'zbekcha uz-UZ ovozlari bor).
// Ikkalasi ham ishlamasa mijoz brauzer ovoziga o'tadi.
import edge from 'node-edge-tts';

const { EdgeTTS } = edge;
const EDGE_VOICES = {
  uz: { voice: process.env.EDGE_VOICE_UZ || 'uz-UZ-MadinaNeural', lang: 'uz-UZ' },
  ru: { voice: process.env.EDGE_VOICE_RU || 'ru-RU-SvetlanaNeural', lang: 'ru-RU' },
  en: { voice: process.env.EDGE_VOICE_EN || 'en-US-JennyNeural', lang: 'en-US' }
};

async function aisha(text, lang) {
  const form = new FormData();
  form.append('transcript', text);
  form.append('language', lang);
  form.append('model', 'Gulnoza');
  form.append('mood', 'Neutral');
  form.append('speed', '1.0');
  const response = await fetch('https://back.aisha.group/api/v1/tts/post/', {
    method: 'POST',
    headers: { 'X-Api-Key': process.env.AISHA_API_KEY, 'Accept-Language': lang },
    body: form,
    signal: AbortSignal.timeout(15000)
  });
  const data = await response.json().catch(() => null);
  const url = data && (data.audio_path || data.audio_url || data.url);
  if (!response.ok || !url) throw new Error(`Aisha HTTP ${response.status} ${JSON.stringify(data)?.slice(0, 200)}`);
  const audio = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!audio.ok) throw new Error('Aisha audio HTTP ' + audio.status);
  return { buffer: Buffer.from(await audio.arrayBuffer()), contentType: audio.headers.get('content-type') || 'audio/wav' };
}

async function edgeTts(text, lang) {
  const cfg = EDGE_VOICES[lang] || EDGE_VOICES.uz;
  const tts = new EdgeTTS({ voice: cfg.voice, lang: cfg.lang, outputFormat: 'audio-24khz-48kbitrate-mono-mp3', timeout: 12000 });
  const chunks = [];
  for await (const chunk of tts.streamAudio(text)) if (Buffer.isBuffer(chunk)) chunks.push(chunk);
  const buffer = Buffer.concat(chunks);
  if (buffer.length < 500) throw new Error('Edge TTS returned empty audio');
  return { buffer, contentType: 'audio/mpeg' };
}

const cache = new Map();
const CACHE_MAX = 60;

export async function synthesize(text, lang) {
  const key = lang + '|' + text;
  const hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
  const order = [];
  if (process.env.AISHA_API_KEY && process.env.TTS_PROVIDER !== 'edge') order.push(['Aisha', aisha]);
  if (process.env.TTS_PROVIDER !== 'aisha' || !process.env.AISHA_API_KEY) order.push(['Edge', edgeTts]);
  let lastError;
  for (const [name, run] of order) {
    try {
      const out = await run(text, lang);
      const result = { audio: out.buffer.toString('base64'), contentType: out.contentType, engine: name };
      if (text.length <= 400) {
        cache.set(key, result);
        if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
      }
      return result;
    } catch (e) {
      lastError = e;
      console.error(`[TTS] ${name} failed:`, e.message);
    }
  }
  throw lastError || new Error('no_tts_provider');
}
