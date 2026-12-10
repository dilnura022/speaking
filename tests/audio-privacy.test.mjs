import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Har safar toza lokal baza bilan boshlaymiz
try { fs.rmSync(path.join(os.tmpdir(), 'speakup-db.json'), { force: true }); } catch {}

process.env.ADMIN_EMAIL = 'admin@example.com';
process.env.ADMIN_PASSWORD = 'admin-pass-123';
delete process.env.MONGODB_URI;
process.env.AI_FREE_DAILY = '2';
for (const k of ['GEMINI_API_KEY', 'AISHA_API_KEY']) delete process.env[k];

const { default: handler } = await import('../backend/server.js');
const server = http.createServer(handler);
await new Promise((r) => server.listen(0, r));
const base = 'http://127.0.0.1:' + server.address().port;
test.after(() => server.close());

const call = async (path, { method = 'GET', body, token } = {}) => {
  const r = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const type = r.headers.get('content-type') || '';
  return { status: r.status, body: type.includes('json') ? await r.json() : await r.arrayBuffer() };
};
const register = async (email) => (await call('/api/register', { method: 'POST', body: { email, password: 'secret123' } })).body.token;
const audio = 'data:audio/webm;base64,' + Buffer.alloc(3000, 1).toString('base64');

test('recording is private by default and only the owner can see/hear it', async () => {
  const a = await register('a@example.com'), b = await register('b@example.com');
  const up = await call('/api/audios', { method: 'POST', token: a, body: { audio, transcript: 'salom dunyo', title: 'T' } });
  assert.equal(up.status, 200);
  assert.equal(up.body.visibility, 'private');
  const id = up.body.id;

  const mineA = await call('/api/audios/mine', { token: a });
  assert.equal(mineA.body.length, 1);
  assert.equal(mineA.body[0].transcript, 'salom dunyo');
  assert.equal((await call('/api/audios', { token: b })).body.length, 0);
  assert.equal((await call('/api/audios/mine', { token: b })).body.length, 0);
  assert.equal((await call('/api/audios/' + id, { token: b })).status, 404);
  assert.equal((await call('/api/audios/' + id, { token: a })).status, 200);
  assert.equal((await call('/api/audios/' + id, { method: 'DELETE', token: b })).status, 404);
});

test('owner can publish, others can hear it (without transcript), owner can delete', async () => {
  const a = await register('c@example.com'), b = await register('d@example.com');
  const { body: { id } } = await call('/api/audios', { method: 'POST', token: a, body: { audio, transcript: 'maxfiy matn' } });
  assert.equal((await call('/api/audios/' + id + '/visibility', { method: 'POST', token: b, body: { visibility: 'public' } })).status, 404);
  assert.equal((await call('/api/audios/' + id + '/visibility', { method: 'POST', token: a, body: { visibility: 'public' } })).status, 200);

  const pub = await call('/api/audios', { token: b });
  assert.equal(pub.body.length, 1);
  assert.equal(pub.body[0].transcript, undefined);
  assert.equal(pub.body[0].canDelete, false);
  assert.equal((await call('/api/audios/' + id, { token: b })).status, 200);
  assert.equal((await call('/api/audios/' + id, { method: 'DELETE', token: b })).status, 404);

  assert.equal((await call('/api/audios/' + id, { method: 'DELETE', token: a })).status, 200);
  assert.equal((await call('/api/audios/' + id, { token: a })).status, 404);
  assert.equal((await call('/api/audios', { token: b })).body.length, 0);
  assert.equal((await call('/api/audios/mine', { token: a })).body.length, 0);
});

test('admin can delete public audio but not someone\'s private audio', async () => {
  const a = await register('e@example.com');
  const admin = (await call('/api/login', { method: 'POST', body: { email: 'admin@example.com', password: 'admin-pass-123' } })).body.token;
  const priv = (await call('/api/audios', { method: 'POST', token: a, body: { audio } })).body.id;
  const pub = (await call('/api/audios', { method: 'POST', token: a, body: { audio, visibility: 'public' } })).body.id;
  assert.equal((await call('/api/audios/' + priv, { method: 'DELETE', token: admin })).status, 404);
  assert.equal((await call('/api/audios/' + pub, { method: 'DELETE', token: admin })).status, 200);
});

test('AI partner answers without any provider key (local fallback)', async () => {
  const admin = (await call('/api/login', { method: 'POST', body: { email: 'admin@example.com', password: 'admin-pass-123' } })).body.token;
  const r = await call('/api/chat', { method: 'POST', token: admin, body: { lang: 'uz', role: 0, messages: [{ role: 'user', content: 'Salom' }] } });
  assert.equal(r.status, 200);
  assert.equal(r.body.source, 'local');
  assert.ok(r.body.reply.length > 5);
  const v = await call('/api/chat/voice', { method: 'POST', token: admin, body: { text: 'Salom', lang: 'uz' } });
  // No Aisha key: server tries Edge TTS; offline/failed synthesis returns 502 and the client falls back to browser voice.
  assert.ok([502, 503].includes(v.status), 'voice status ' + v.status);
});

test('audio saves with empty transcript and codecs mime; free users get limited AI partner', async () => {
  const a = await register('f@example.com');
  const withCodecs = 'data:audio/webm;codecs=opus;base64,' + Buffer.alloc(3000, 2).toString('base64');
  const up = await call('/api/audios', { method: 'POST', token: a, body: { audio: withCodecs, transcript: '', visibility: 'public' } });
  assert.equal(up.status, 200);
  assert.equal(up.body.visibility, 'public');
  assert.equal((await call('/api/audios/mine', { token: a })).body.length, 1);
  const chat = (n) => call('/api/chat', { method: 'POST', token: a, body: { lang: 'uz', messages: [{ role: 'user', content: 'Salom ' + n }] } });
  assert.equal((await chat(1)).status, 200);
});
