import { synthesize } from "./routes/tts.js";
import { mailOn, sendMail, codeMail } from "./mail.js";
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoClient } from 'mongodb';




const dir = path.dirname(fileURLToPath(import.meta.url));

// .env ni qo'lda o'qish (qo'shimcha paket kerak emas)
try {
  for (const l of fs.readFileSync(path.join(dir, '.env'), 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && m[2] && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch {}

const production = process.env.NODE_ENV === 'production';

const PORT = process.env.PORT || 4000;
const DATA_FILE = path.join(dir, 'db.json');
const FALLBACK_FILE = path.join(os.tmpdir(), 'speakup-db.json');

const PRICES = {
  month: { sum: 49000, days: 30 },
  year: { sum: 490000, days: 365 }
};

const FREE_DAILY = 3;
const AI_DAILY = 60;
// Premium bo'lmaganlar uchun kunlik AI suhbatdosh javoblari soni (0 = faqat Premium). .env: AI_FREE_DAILY=10
const FREE_AI = Math.max(0, Math.min(AI_DAILY, parseInt(process.env.AI_FREE_DAILY || '0', 10) || 0));
const aiCap = (u) => (u.until > Date.now() ? AI_DAILY : FREE_AI);
const CODE_TTL = 10 * 60e3;
const RESEND_GAP = 60e3;
const MAX_TRIES = 5;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;

const defaultDb = () => {
  if (fs.existsSync(DATA_FILE)) {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  }
  return {
    secret: crypto.randomBytes(32).toString('hex'),
    users: {},
    pays: [],
    audios: [],
    feedback: []
  };
};

let db = defaultDb();
db.audios ||= [];
db.feedback ||= [];
let stateCol = null;
let audiosCol = null;
let revision = 0;

async function initDb() {
  if (!process.env.MONGODB_URI) {
    if (production || process.env.VERCEL) throw new Error("Set MONGODB_URI");
    console.warn('Diqqat: MONGODB_URI topilmadi. Vaqtinchalik lokal fayl ishlatilmoqda:', FALLBACK_FILE);
    if (fs.existsSync(FALLBACK_FILE)) {
      db = JSON.parse(fs.readFileSync(FALLBACK_FILE, 'utf8'));
    }
    await save();
    return;
  }

  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const database = client.db(process.env.MONGODB_DB || 'speakup');
  stateCol = database.collection('state');

  audiosCol = database.collection('audios');
  await audiosCol.createIndex({ id: 1 }, { unique: true }).catch(() => {});
  await audiosCol.createIndex({ owner: 1, created: -1 }).catch(() => {});

  await stateCol.updateOne({_id:'speakup_main'}, {$setOnInsert:{...defaultDb(), revision:0}}, {upsert:true});
  await refresh();
  db.feedback ||= [];

  // Eski versiyada audiolar asosiy state hujjatida saqlangan edi: alohida kolleksiyaga ko'chiramiz.
  if (Array.isArray(db.audios) && db.audios.length) {
    for (const a of db.audios) await audiosCol.replaceOne({ _id: a.id }, { ...a, _id: a.id }, { upsert: true });
    db.audios = [];
    await save();
  }
  console.log('MongoDB ulandi.');
}

async function refresh() {
  if (!stateCol) return;
  const { _id, revision: rev, ...rest } = await stateCol.findOne({_id:'speakup_main'});
  revision = rev ?? 0;
  db = rest;
}
// Bir jarayon ichidagi saqlashlar ketma-ket bajariladi (revision to'qnashuvi bo'lmasligi uchun).
let saveChain = Promise.resolve();
async function doSave() {
  const snapshot = structuredClone({secret:db.secret, users:db.users, pays:db.pays, audios:db.audios || [], feedback:db.feedback || []});
  if (!stateCol) { fs.writeFileSync(FALLBACK_FILE, JSON.stringify(snapshot)); return; }
  const filter = {_id:'speakup_main', ...(revision === 0 ? {$or:[{revision:0},{revision:{$exists:false}}]} : {revision})};
  const result = await stateCol.updateOne(filter, {$set:snapshot,$inc:{revision:1}});
  if (!result.matchedCount) {
    lastCheck = 0; // boshqa nusxa yozgan: keyingi so'rovda holatni qayta o'qiymiz
    throw Object.assign(new Error('Concurrent update; retry'),{status:503});
  }
  revision++;
}
const save = () => {
  const run = saveChain.then(doSave);
  saveChain = run.catch(() => {});
  return run;
};

// Faqat revision o'zgargan bo'lsa to'liq hujjat o'qiladi (har so'rovda butun bazani o'qish sekin edi).
const REFRESH_MS = Math.max(0, parseInt(process.env.REFRESH_MS || '1500', 10) || 0);
let lastCheck = 0;
async function refreshIfChanged() {
  if (!stateCol) return false;
  const now = Date.now();
  if (now - lastCheck < REFRESH_MS) return false;
  lastCheck = now;
  const head = await stateCol.findOne({ _id: 'speakup_main' }, { projection: { revision: 1 } });
  if ((head?.revision ?? 0) === revision) return false;
  await refresh();
  return true;
}

// ---- Audio yozuvlar ombori ----
// MongoDB bo'lsa: alohida `audios` kolleksiyasi (har bir yozuv o'z hujjati). Bo'lmasa: lokal fayl (faqat ishlab chiqish uchun).
const AUDIO_MAX_BYTES = 2 * 1024 * 1024;
const AUDIO_PER_USER = 30;
const LOCAL_AUDIO_TOTAL = 8 * 1024 * 1024;
const audioDb = {
  async publicList() {
    if (audiosCol) return audiosCol.find({ visibility: 'public' }, { projection: { audio: 0, transcript: 0 } }).sort({ created: -1 }).limit(40).toArray();
    return (db.audios || []).filter(a => a.visibility === 'public').sort((a, b) => b.created - a.created).slice(0, 40);
  },
  async mine(email) {
    if (audiosCol) return audiosCol.find({ owner: email }, { projection: { audio: 0 } }).sort({ created: -1 }).limit(100).toArray();
    return (db.audios || []).filter(a => a.owner === email).sort((a, b) => b.created - a.created);
  },
  async get(id, withAudio = false) {
    id = String(id);
    if (audiosCol) return audiosCol.findOne({ id }, withAudio ? undefined : { projection: { audio: 0 } });
    return (db.audios || []).find(a => a.id === id) || null;
  },
  async count(email) {
    if (audiosCol) return audiosCol.countDocuments({ owner: email });
    return (db.audios || []).filter(a => a.owner === email).length;
  },
  async insert(item) {
    if (audiosCol) { await audiosCol.insertOne({ ...item, _id: item.id }); return; }
    db.audios ||= [];
    const used = db.audios.reduce((n, a) => n + Buffer.byteLength(a.audio || '', 'utf8'), 0);
    if (used + Buffer.byteLength(item.audio, 'utf8') > LOCAL_AUDIO_TOTAL) throw Object.assign(new Error('full'), { status: 413 });
    db.audios.push(item);
    await save();
  },
  async setVisibility(id, visibility) {
    if (audiosCol) { await audiosCol.updateOne({ id }, { $set: { visibility } }); return; }
    const a = (db.audios || []).find(x => x.id === id);
    if (a) { a.visibility = visibility; await save(); }
  },
  async addComment(id, comment) {
    if (audiosCol) { await audiosCol.updateOne({ id, visibility: 'public' }, { $push: { comments: { $each: [comment], $slice: -50 } } }); return; }
    const a = (db.audios || []).find(x => x.id === id && x.visibility === 'public');
    if (a) { a.comments = [...(a.comments || []), comment].slice(-50); await save(); }
  },
  async remove(id) {
    if (audiosCol) { await audiosCol.deleteOne({ id }); return; }
    db.audios = (db.audios || []).filter(a => a.id !== id);
    await save();
  },
  async removeByOwner(email) {
    if (audiosCol) { await audiosCol.deleteMany({ owner: email }); return; }
    db.audios = (db.audios || []).filter(a => a.owner !== email);
  }
};

const today = () => new Date().toISOString().slice(0, 10);
const sign = (d) => crypto.createHmac('sha256', process.env.AUTH_SECRET || db.secret).update(d).digest('base64url');
const makeToken = (u) => {
  const p = Buffer.from(JSON.stringify({ e: u.email, x: Date.now() + 30 * 864e5 })).toString('base64url');
  return p + '.' + sign(p);
};
const userFromToken = (t) => {
  try {
    const [p, s] = String(t).split('.');
    const a = Buffer.from(sign(p || '')), b = Buffer.from(s || '');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const d = JSON.parse(Buffer.from(p, 'base64url').toString());
    const u = d.x > Date.now() ? db.users[d.e] || null : null;
    return u && isVerified(u) ? u : null;
  } catch { return null; }
};
const isVerified = (u) => u.verified !== false;
const codeHash = (email, code) => sign('vc:' + email + ':' + code);
const hits = new Map();
setInterval(() => { const now = Date.now(); for (const [k, a] of hits) if (!a.length || now - a[a.length - 1] > 3600e3) hits.delete(k); }, 600e3).unref();
const limited = (req, max = 10, win = 3600e3) => {
  const k = req.path + ":" + req.ip, now = Date.now();
  const a = (hits.get(k) || []).filter((t) => now - t < win);
  a.push(now); hits.set(k, a);
  return a.length > max;
};
const hash = (pw, salt) => new Promise((resolve, reject) => crypto.scrypt(pw, salt, 32, (e, k) => (e ? reject(e) : resolve(k.toString('hex')))));
const me = (u) => {
  const premium = u.until > Date.now();
  return {
    email: u.email, premium,
    plan: premium ? u.plan : null, until: premium ? u.until : null,
    today: u.cnt.day === today() ? u.cnt.n : 0, limit: FREE_DAILY,
    ai: u.ai.day === today() ? u.ai.n : 0, aiLimit: AI_DAILY, aiOpen: premium || FREE_AI > 0,
  };
};
const auth = (req, res, next) => {
  const u = userFromToken((req.headers.authorization || '').slice(7));
  if (!u) return res.status(401).json({ error: 'auth' });
  req.u = u; next();
};
const num = (v, max) => (Number.isFinite(+v) ? Math.max(0, Math.min(max, Math.round(+v))) : null);

const app = express();
app.disable('x-powered-by');
// Express 4 does not forward rejected async handlers automatically.
for (const method of ['get', 'post', 'delete']) {
  const original = app[method].bind(app);
  app[method] = (route, ...handlers) => handlers.length ? original(route, ...handlers.map(fn => (req,res,next) => Promise.resolve().then(() => fn(req,res,next)).catch(next))) : original(route);
}
app.get('/api/health', (req,res) => res.json({ok:true}));
app.use('/api/pay', express.json({ limit: '8mb' }));
app.use(express.json({ limit: '10mb' }));

// Next.js rewrites orqali ishlaganda req.ip to'g'ri chiqishi uchun (TRUST_PROXY=1)
const TRUST = process.env.TRUST_PROXY || (process.env.RENDER ? '1' : '');
if (TRUST) app.set('trust proxy', /^\d+$/.test(TRUST) ? +TRUST : TRUST);

// Frontend boshqa domenda bo'lsa: CORS_ORIGIN=https://speakup.uz (vergul bilan bir nechta)
const ORIGINS = (process.env.CORS_ORIGIN || '').split(',').map((x) => x.trim()).filter(Boolean);
if (ORIGINS.length) {
  app.use((req, res, next) => {
    const o = req.headers.origin;
    if (o && (ORIGINS.includes('*') || ORIGINS.includes(o))) {
      res.setHeader('Access-Control-Allow-Origin', o);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
}


const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
if ((ADMIN_EMAIL || ADMIN_PASSWORD) && (!EMAIL.test(ADMIN_EMAIL) || ADMIN_PASSWORD.length < 8)) {
  console.error('ADMIN_EMAIL va ADMIN_PASSWORD (kamida 8 belgi) env da bo\'lishi shart');
  throw new Error("Invalid admin settings");
}
async function ensureAdmin() {
  if (!ADMIN_EMAIL) return;
  const existing = db.users[ADMIN_EMAIL];
  if (existing?.admin && existing.hash === await hash(ADMIN_PASSWORD, existing.salt)) return;
  const salt = crypto.randomBytes(16).toString('hex');
  const base = db.users[ADMIN_EMAIL] || { email: ADMIN_EMAIL, cnt: { day: '', n: 0 }, ai: { day: '', n: 0 }, sessions: [], created: Date.now() };
  db.users[ADMIN_EMAIL] = { ...base, salt, hash: await hash(ADMIN_PASSWORD, salt), verified: true, admin: true, plan: 'year', until: Math.max(base.until || 0, Date.now() + 3650 * 864e5) };
  await save();
}
app.get('/api/check', (req, res) => {
  const email = String(req.query.email || '').trim().toLowerCase();
  const u = Object.prototype.hasOwnProperty.call(db.users, email) ? db.users[email] : null;
  res.json({ exists: !!u && isVerified(u) });
});

// Email tasdiqlash (ixtiyoriy): EMAIL_VERIFY=1 va Brevo sozlangan bo'lsa, ro'yxatdan o'tishda 6 xonali kod yuboriladi.
const VERIFY_ON = () => process.env.EMAIL_VERIFY === '1' && mailOn();
const newCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
const langOf = (v) => (v === 'ru' ? 'ru' : 'uz');
const sameHash = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const userOf = (email) => (Object.prototype.hasOwnProperty.call(db.users, email) ? db.users[email] : null);

// Kodni yozib, emailga yuboradi. Yuborilmasa xato tashlaydi.
async function issueCode(u, kind, lang) {
  const code = newCode();
  const slot = kind === 'verify' ? 'vc' : 'rc';
  u[slot] = { h: codeHash(u.email, code), exp: Date.now() + CODE_TTL, tries: 0, sent: Date.now() };
  const m = codeMail(lang, kind, code);
  await sendMail({ to: u.email, ...m });
  await save();
}

function checkCode(u, slot, code) {
  const c = u[slot];
  if (!c) return 'code';
  if (c.exp < Date.now()) return 'expired';
  if (c.tries >= MAX_TRIES) return 'tries';
  c.tries++;
  return sameHash(c.h, codeHash(u.email, String(code || '').replace(/\D/g, ''))) ? null : 'code';
}

app.post('/api/register', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const pw = String(req.body.password || '');
  const lang = langOf(req.body.lang);
  if (!EMAIL.test(email) || email.length > 120) return res.status(400).json({ error: 'email' });
  if (pw.length < 6 || pw.length > 100) return res.status(400).json({ error: 'short' });
  const old = userOf(email);
  if (email === ADMIN_EMAIL || (old && isVerified(old))) return res.status(409).json({ error: 'exists' });
  if (limited(req)) return res.status(429).json({ error: 'rate' });
  const salt = crypto.randomBytes(16).toString('hex');
  const verify = VERIFY_ON();
  const u = (db.users[email] = {
    email, salt, hash: await hash(pw, salt), plan: null, until: 0,
    cnt: { day: '', n: 0 }, ai: { day: '', n: 0 }, sessions: [], created: old?.created || Date.now(),
    verified: !verify,
  });
  if (verify) {
    try { await issueCode(u, 'verify', lang); }
    catch (e) {
      console.error('verify mail:', e.message);
      delete db.users[email];
      return res.status(502).json({ error: 'mail' });
    }
    return res.json({ verify: true, email });
  }
  await save();
  res.json({token:makeToken(u),user:{...me(u),admin:false}});
});

app.post('/api/verify', async (req, res) => {
  if (limited(req, 30, 15 * 60e3)) return res.status(429).json({ error: 'rate' });
  const email = String(req.body.email || '').trim().toLowerCase();
  const u = userOf(email);
  if (!u || isVerified(u)) return res.status(400).json({ error: 'code' });
  const bad = checkCode(u, 'vc', req.body.code);
  if (bad) { await save().catch(() => {}); return res.status(400).json({ error: bad }); }
  u.verified = true; delete u.vc;
  await save();
  res.json({ token: makeToken(u), user: { ...me(u), admin: false } });
});

app.post('/api/resend', async (req, res) => {
  if (limited(req, 10, 3600e3)) return res.status(429).json({ error: 'rate' });
  const email = String(req.body.email || '').trim().toLowerCase();
  const u = userOf(email);
  if (!u || isVerified(u) || !VERIFY_ON()) return res.json({ ok: true });
  if (u.vc && Date.now() - u.vc.sent < RESEND_GAP) return res.status(429).json({ error: 'wait' });
  try { await issueCode(u, 'verify', langOf(req.body.lang)); }
  catch (e) { console.error('verify mail:', e.message); return res.status(502).json({ error: 'mail' }); }
  res.json({ ok: true });
});

// Parolni unutdim: emailga 6 xonali kod (Brevo) yuboriladi.
app.post('/api/forgot', async (req, res) => {
  if (limited(req, 8, 3600e3)) return res.status(429).json({ error: 'rate' });
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 120) return res.status(400).json({ error: 'email' });
  if (!mailOn()) return res.status(503).json({ error: 'mail' });
  const u = userOf(email);
  // Email ro'yxatdan o'tgan-o'tmaganini oshkor qilmaymiz: har doim ok.
  if (!u || u.email === ADMIN_EMAIL || !isVerified(u)) return res.json({ ok: true });
  if (u.rc && Date.now() - u.rc.sent < RESEND_GAP) return res.json({ ok: true });
  try { await issueCode(u, 'reset', langOf(req.body.lang)); }
  catch (e) { console.error('reset mail:', e.message); delete u.rc; return res.status(502).json({ error: 'mail' }); }
  res.json({ ok: true });
});

app.post('/api/reset', async (req, res) => {
  if (limited(req, 20, 15 * 60e3)) return res.status(429).json({ error: 'rate' });
  const email = String(req.body.email || '').trim().toLowerCase();
  const pw = String(req.body.password || '');
  if (pw.length < 6 || pw.length > 100) return res.status(400).json({ error: 'short' });
  const u = userOf(email);
  if (!u || u.email === ADMIN_EMAIL) return res.status(400).json({ error: 'code' });
  const bad = checkCode(u, 'rc', req.body.code);
  if (bad) { await save().catch(() => {}); return res.status(400).json({ error: bad }); }
  u.salt = crypto.randomBytes(16).toString('hex');
  u.hash = await hash(pw, u.salt);
  u.verified = true; delete u.rc; delete u.vc;
  await save();
  res.json({ token: makeToken(u), user: { ...me(u), admin: false } });
});

app.post('/api/login', async (req, res) => {
  if (limited(req, 20, 15*60e3)) return res.status(429).json({error:'rate'});
  const email = String(req.body.email || '').trim().toLowerCase();
  const u = userOf(email);
  const pw = String(req.body.password || '');
  const ok = pw.length <= 100 && u && sameHash(await hash(pw, u.salt), u.hash);
  if (!ok) return res.status(401).json({ error: 'wrong' });
  if (!isVerified(u)) {
    if (VERIFY_ON()) {
      if (!u.vc || Date.now() - u.vc.sent >= RESEND_GAP) {
        try { await issueCode(u, 'verify', langOf(req.body.lang)); } catch (e) { console.error('verify mail:', e.message); return res.status(502).json({ error: 'mail' }); }
      }
      return res.status(403).json({ error: 'unverified', email });
    }
    u.verified = true; delete u.vc; await save();
  }
  res.json({ token: makeToken(u), user: {...me(u), admin: u.email === ADMIN_EMAIL} });
});

app.post('/api/admin/login', (req,res)=>{
 const email=String(req.body.email||'').trim().toLowerCase(), pw=String(req.body.password||'');
 if(limited(req, 10, 15*60e3)) return res.status(429).json({error:'rate'});
 if(!ADMIN_EMAIL || email!==ADMIN_EMAIL || pw!==ADMIN_PASSWORD) return res.status(401).json({error:'wrong'});
 const u=db.users[ADMIN_EMAIL]; res.json({token:makeToken(u), user:{...me(u),admin:true}});
});
const adminAuth=(req,res,next)=>{auth(req,res,()=>{if(req.u.email!==ADMIN_EMAIL)return res.status(403).json({error:'admin'});next();});};
app.get('/api/admin/payments',adminAuth,(req,res)=>res.json(db.pays.filter(x=>x.status==='pending').map(x=>({...x}))));
app.post('/api/admin/payments/:id',adminAuth,async(req,res)=>{const p=db.pays.find(x=>x.id===req.params.id && x.status==='pending'); if(!p)return res.status(404).json({error:'x'}); const u=db.users[p.email]; if(!u)return res.status(404).json({error:'user'}); if(req.body.approve===true){u.until=Math.max(Date.now(),u.until)+PRICES[p.plan].days*864e5;u.plan=p.plan;} p.status=req.body.approve===true?'approved':'rejected';delete p.receiptBase64;await save();res.json({ok:true});});
app.get('/api/admin/users',adminAuth,(req,res)=>res.json(Object.values(db.users).map(u=>({email:u.email,verified:isVerified(u),admin:!!u.admin,premium:u.until>Date.now(),plan:u.plan||null,until:u.until||0,created:u.created||0,ai:u.ai?.day===today()?(u.ai?.n||0):0,sessions:u.sessions?.length||0}))));
app.post('/api/admin/user/:email/premium',adminAuth,async(req,res)=>{const u=db.users[String(req.params.email).toLowerCase()];if(!u)return res.status(404).json({error:'user'});u.until=Date.now()+Math.max(1,Math.min(3650,Number(req.body.days)||30))*864e5;u.plan='admin';await save();res.json({ok:true});});
app.delete('/api/admin/user/:email',adminAuth,async(req,res)=>{const e=String(req.params.email).toLowerCase();if(e===ADMIN_EMAIL)return res.status(400).json({error:'admin'});await audioDb.removeByOwner(e);delete db.users[e];await save();res.json({ok:true});});

// Admin Panel 2.0: statistics are derived from the existing source-of-truth state.
app.get('/api/admin/overview',adminAuth,(req,res)=>{
 const users=Object.values(db.users); const now=Date.now(); const day=864e5;
 const active=users.filter(u=>(u.sessions||[]).some(x=>now-(x.d||0)<30*day)).length;
 const premium=users.filter(u=>(u.until||0)>now).length;
 const approved=(db.pays||[]).filter(p=>p.status==='approved');
 const revenue=approved.reduce((n,p)=>n+(Number(p.sum)||0),0);
 const sessions=users.reduce((n,u)=>n+(u.sessions||[]).length,0);
 const aiToday=users.reduce((n,u)=>n+(u.ai?.day===today()?(u.ai?.n||0):0),0);
 res.json({totalUsers:users.length,activeUsers:active,premiumUsers:premium,freeUsers:users.length-premium,revenue,totalSessions:sessions,aiRequestsToday:aiToday,newUsersToday:users.filter(u=>u.created>=new Date().setHours(0,0,0,0)).length,pendingPayments:(db.pays||[]).filter(p=>p.status==='pending').length,feedbackOpen:(db.feedback||[]).filter(f=>f.status!=='resolved').length});
});
app.get('/api/admin/subscriptions',adminAuth,(req,res)=>{
 const now=Date.now(); res.json(Object.values(db.users).filter(u=>(u.until||0)>0).map(u=>({email:u.email,plan:u.plan||'unknown',status:u.until>now?'active':'expired',until:u.until||0,created:u.created||0,premium:u.until>now})).sort((a,b)=>b.until-a.until));
});
app.get('/api/admin/ai-usage',adminAuth,(req,res)=>{
 const users=Object.values(db.users); const todayKey=today();
 res.json({today:users.reduce((n,u)=>n+(u.ai?.day===todayKey?(u.ai?.n||0):0),0),users:users.map(u=>({email:u.email,today:u.ai?.day===todayKey?(u.ai?.n||0):0,total:u.ai?.n||0,premium:(u.until||0)>Date.now()})).sort((a,b)=>b.today-a.today),note:'Current backend stores daily AI counters, not a complete historical event ledger. Historical trends require event-level tracking.'});
});
app.get('/api/admin/analytics',adminAuth,(req,res)=>{
 const users=Object.values(db.users); const now=new Date(); const days=[];
 for(let i=13;i>=0;i--){const d=new Date(now);d.setHours(0,0,0,0);d.setDate(d.getDate()-i);const start=d.getTime(),end=start+864e5;days.push({date:d.toISOString().slice(0,10),registrations:users.filter(u=>u.created>=start&&u.created<end).length,sessions:users.reduce((n,u)=>n+(u.sessions||[]).filter(x=>x.d>=start&&x.d<end).length,0)});}
 const approved=(db.pays||[]).filter(p=>p.status==='approved');
 res.json({days,conversion:users.length?Math.round(users.filter(u=>(u.until||0)>Date.now()).length/users.length*100):0,revenue:approved.reduce((n,p)=>n+(Number(p.sum)||0),0),totalSessions:users.reduce((n,u)=>n+(u.sessions||[]).length,0)});
});
app.post('/api/feedback',auth,async(req,res)=>{
 const subject=String(req.body.subject||'Feedback').trim().slice(0,120); const message=String(req.body.message||'').trim();
 if(!message||message.length>3000)return res.status(400).json({error:'invalid_feedback'});
 const item={id:crypto.randomUUID(),email:req.u.email,subject:subject||'Feedback',message,status:'open',created:Date.now(),replies:[]};
 db.feedback ||= []; db.feedback.push(item); await save(); res.status(201).json({ok:true,id:item.id});
});
app.get('/api/admin/feedback',adminAuth,(req,res)=>res.json((db.feedback||[]).slice().sort((a,b)=>b.created-a.created)));
app.post('/api/admin/feedback',adminAuth,async(req,res)=>{
 const email=String(req.body.email||'').trim().toLowerCase(); const message=String(req.body.message||'').trim();
 if(!message||message.length>3000)return res.status(400).json({error:'invalid_feedback'});
 const item={id:crypto.randomUUID(),email:email.slice(0,254),subject:String(req.body.subject||'Feedback').slice(0,120),message,status:'open',created:Date.now(),replies:[]};
 db.feedback ||= []; db.feedback.push(item); await save(); res.status(201).json(item);
});
app.post('/api/admin/feedback/:id',adminAuth,async(req,res)=>{
 const item=(db.feedback||[]).find(x=>x.id===req.params.id); if(!item)return res.status(404).json({error:'feedback_not_found'});
 const status=['open','in_progress','resolved'].includes(req.body.status)?req.body.status:null;
 if(status)item.status=status;
 if(typeof req.body.reply==='string'&&req.body.reply.trim()) { item.replies ||= []; item.replies.push({message:req.body.reply.trim().slice(0,3000),created:Date.now(),by:'admin'}); }
 await save(); res.json(item);
});


app.get('/api/me', auth, (req, res) => res.json({...me(req.u),admin:req.u.email===ADMIN_EMAIL}));

app.get('/api/sessions', auth, (req, res) => res.json(req.u.sessions));
app.post('/api/sessions', auth, async (req, res) => {
  const u = req.u, premium = u.until > Date.now();
  if (u.cnt.day !== today()) u.cnt = { day: today(), n: 0 };
  if (!premium && u.cnt.n >= FREE_DAILY) return res.status(402).json({ error: 'limit' });
  const b = req.body || {};
  u.sessions.push({
    d: Date.now(), s: num(b.s, 100) ?? 0, w: num(b.w, 400), f: num(b.f, 999) ?? 0, p: num(b.p, 99),
    topic: typeof b.topic === 'string' ? b.topic.slice(0, 120) : undefined,
    words: num(b.words, 5000), dur: num(b.dur, 3600),
    clarity: num(b.clarity, 100), structure: num(b.structure, 100),
    vocabulary: num(b.vocabulary, 100), completeness: num(b.completeness, 100),
    grammar: num(b.grammar, 100), argumentation: num(b.argumentation, 100)
  });
  u.sessions = u.sessions.slice(-60);
  u.cnt.n++;
  await save();
  res.json({ me: me(u) });
});
app.delete('/api/sessions', auth, async (req, res) => { req.u.sessions = []; await save(); res.json({ ok: true }); });

const audioOut = (a, u, withTranscript = false) => ({
  id: a.id, title: a.title, author: a.author, created: a.created,
  visibility: a.visibility, language: a.language,
  mine: a.owner === u.email,
  canDelete: a.owner === u.email || (u.email === ADMIN_EMAIL && a.visibility === 'public'),
  comments: (a.comments || []).slice(-30),
  ...(withTranscript ? { transcript: a.transcript || '' } : {})
});

// Hamjamiyat: faqat public audiolar
app.get('/api/audios', auth, async (req, res) => {
  const rows = await audioDb.publicList();
  res.json(rows.map(a => audioOut(a, req.u)));
});

// Mening audiolarim: private + public, matni bilan. Faqat egasiga ko'rinadi.
app.get('/api/audios/mine', auth, async (req, res) => {
  const rows = await audioDb.mine(req.u.email);
  res.json(rows.map(a => audioOut(a, req.u, true)));
});

app.post('/api/audios', auth, async (req, res) => {
  if (limited(req, 20, 60 * 60e3)) return res.status(429).json({error:'rate'});
  const data = String(req.body?.audio || '');
  const match = data.match(/^data:(audio\/(?:webm|ogg|mp4|mpeg|wav|x-m4a|aac))(?:;[^;,]*)*;base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return res.status(400).json({error:'audio'});
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || bytes.length > AUDIO_MAX_BYTES) return res.status(413).json({error:'size'});
  if (await audioDb.count(req.u.email) >= AUDIO_PER_USER) return res.status(409).json({error:'quota'});
  // Standart: private (faqat egasi). Public faqat egasi aniq tanlasa.
  const visibility = req.body.visibility === 'public' ? 'public' : 'private';
  const item = {
    id: crypto.randomUUID(), owner:req.u.email, author:'SpeakUp o‘quvchisi',
    title:String(req.body.title || 'SpeakUp audio').slice(0,80),
    visibility, mime:match[1].toLowerCase(), audio:match[2],
    transcript:String(req.body.transcript || '').slice(0,2000),
    language:['uz','ru','en'].includes(req.body.language) ? req.body.language : 'uz',
    created:Date.now(), comments:[]
  };
  try { await audioDb.insert(item); }
  catch (e) { if (e.status === 413) return res.status(413).json({error:'size'}); throw e; }
  res.json({ok:true,id:item.id,visibility});
});

app.get('/api/audios/:id', auth, async (req,res) => {
  const item = await audioDb.get(req.params.id, true);
  if (!item || (item.visibility !== 'public' && item.owner !== req.u.email)) return res.status(404).json({error:'not_found'});
  const bytes = Buffer.from(item.audio, 'base64');
  res.setHeader('Content-Type', item.mime);
  res.setHeader('Content-Length', bytes.length);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(bytes);
});

// Egasi private <-> public ni almashtiradi
app.post('/api/audios/:id/visibility', auth, async (req,res) => {
  const v = req.body?.visibility;
  if (v !== 'public' && v !== 'private') return res.status(400).json({error:'visibility'});
  const item = await audioDb.get(req.params.id);
  if (!item || item.owner !== req.u.email) return res.status(404).json({error:'not_found'});
  await audioDb.setVisibility(item.id, v);
  res.json({ok:true,visibility:v});
});

// O'chirish: egasi (private ham, public ham). Admin faqat public audioni moderatsiya qila oladi.
app.delete('/api/audios/:id', auth, async (req,res) => {
  const item = await audioDb.get(req.params.id);
  if (!item) return res.status(404).json({error:'not_found'});
  const owner = item.owner === req.u.email;
  const moderator = req.u.email === ADMIN_EMAIL && item.visibility === 'public';
  if (!owner && !moderator) return res.status(404).json({error:'not_found'});
  await audioDb.remove(item.id);
  res.json({ok:true});
});

app.post('/api/audios/:id/comments', auth, async (req,res) => {
  if (limited(req, 30, 60 * 60e3)) return res.status(429).json({error:'rate'});
  const item = await audioDb.get(req.params.id);
  if (!item || item.visibility !== 'public') return res.status(404).json({error:'not_found'});
  const comment = String(req.body?.text || '').trim();
  if (!comment || comment.length > 500) return res.status(400).json({error:'comment'});
  const displayName = String(req.u.email || 'oquvchi').split('@')[0].slice(0, 18) || 'oquvchi';
  await audioDb.addComment(item.id, {author:displayName,text:comment,created:Date.now()});
  res.json({ok:true});
});


app.post('/api/pay', auth, async (req, res) => {
  const plan = req.body.plan, p = PRICES[plan];
  if (!Object.hasOwn(PRICES, plan)) return res.status(400).json({ error: 'x' });
  const m = String(req.body.receipt || '').match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return res.status(400).json({ error: 'receipt' });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length < 2000 || buf.length > 1 * 1048576) return res.status(400).json({ error: 'receipt' });
  const u = req.u;
  if (db.pays.filter(x=>x.status==='pending').length >= 8) return res.status(429).json({error:'rate'});
  if (db.pays.some(x => x.email === u.email && x.status === "pending")) return res.status(409).json({error:"pending"});
  db.pays.push({
    email: u.email,
    plan,
    sum: p.sum,
    mime: `image/${m[1]}`,
    receiptBase64: m[2],
    status: "pending",
    id: crypto.randomUUID(),
    at: Date.now()
  });
  await save();
  res.json(me(u));
});

const LANG = { uz: "Uzbek (Latin script)", ru: 'Russian', en: 'English' };
const ROLES = [
  'You play a friendly classmate of the same age chatting about school life, hobbies and plans.',
  'You play a kind but attentive teacher who asks the student to explain a school topic or defend an idea, like an oral exam.',
  'You play a friendly interviewer running a mock interview for a school club, scholarship or first job.',
];


// AI provayder: Gemini (GEMINI_API_KEY). Kalit yo'q yoki xato bo'lsa zaxira rejim ishlaydi.
async function postJson(url, headers, body, label) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || `${label} HTTP ${response.status}`);
  return data;
}

const AI_PROVIDERS = [
  {
    name: 'Gemini',
    on: () => !!process.env.GEMINI_API_KEY,
    async run(system, messages, maxTokens) {
      const model = String(process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite')
        .trim()
        .replace(/^["']|["']$/g, '')
        .replace(/^GEMINI_MODEL\s*=\s*/, '')
        .replace(/^models\//, '');
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const headers = { 'x-goog-api-key': process.env.GEMINI_API_KEY };
      const contents = messages.map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }));
      const read = d => d.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();

      let data;
      try {
        data = await postJson(url, headers, {
          systemInstruction: { parts: [{ text: system }] },
          contents,
          generationConfig: { maxOutputTokens: Math.max(maxTokens, 800) }
        }, 'Gemini');
      } catch (e) {
        console.error('[AI] 1-urinish xato, soddalashtirilgan so\'rov:', e.message);
        const simple = contents.map(c => ({ ...c, parts: [{ text: c.parts[0].text }] }));
        simple[0].parts[0].text = system + '\n\n' + simple[0].parts[0].text;
        data = await postJson(url, headers, { contents: simple }, 'Gemini');
      }
      const out = read(data);
      if (!out) throw new Error('Gemini returned empty response');
      return out;
    }
  }
];
async function llm(system, messages, maxTokens = 700) {
  const active = AI_PROVIDERS.filter(p => p.on());
  if (!active.length) throw new Error('nokey');
  const errors = [];
  for (const p of active) {
    try { return await p.run(system, messages, maxTokens); }
    catch (e) {
      console.error(`[AI] ${p.name} failed:`, e.message);
      errors.push(`${p.name}: ${e.message}`);
    }
  }
  throw new Error('All AI providers failed: ' + errors.join(' | '));
}

// AI provayder bo'lmasa yoki xato bersa suhbat to'xtab qolmasligi uchun oddiy zaxira suhbatdosh.
const LOCAL_CHAT = {
  uz: {
    q: ['Qiziq! Buni batafsilroq tushuntirib bera olasanmi?', 'Nima uchun shunday deb o‘ylaysan?', 'Buning bitta aniq misolini keltira olasanmi?', 'Bu kelajakda sening hayotingga qanday ta’sir qilishi mumkin?', 'Eng qiyin tomoni nima edi?', 'Yana qaysi mavzular sening qiziqishingni uyg‘otadi?'],
    tip: 'Kichik maslahat: fikringni “birinchidan, ikkinchidan” deb tartib bilan aytsang, tinglovchiga tushunarli bo‘ladi.'
  },
  ru: {
    q: ['Интересно! Можешь объяснить это подробнее?', 'Почему ты так думаешь?', 'Можешь привести один конкретный пример?', 'Как это может повлиять на твою жизнь в будущем?', 'Что было самым сложным?', 'Какие ещё темы тебе интересны?'],
    tip: 'Небольшой совет: говори по порядку — «во-первых, во-вторых», так слушателю легче тебя понять.'
  },
  en: {
    q: ['Interesting! Can you explain that in more detail?', 'Why do you think so?', 'Can you give one specific example?', 'How could this affect your life in the future?', 'What was the hardest part?', 'What other topics interest you?'],
    tip: 'Small tip: say your ideas in order — “first, second” — so listeners can follow you easily.'
  }
};
function localReply(lang, msgs) {
  const L = LOCAL_CHAT[lang] || LOCAL_CHAT.uz;
  const turns = Math.max(1, msgs.filter(m => m.role === 'user').length);
  const q = L.q[(turns - 1) % L.q.length];
  return turns > 1 && turns % 3 === 0 ? L.tip + ' ' + q : q;
}

app.post('/api/speech/coach', auth, async (req, res) => {
  if (limited(req, 12, 60 * 60e3)) return res.status(429).json({ error: 'rate' });
  const u = req.u;
  if (u.ai.day !== today()) u.ai = { day: today(), n: 0 };
  if (u.ai.n >= AI_DAILY) return res.status(429).json({ error: 'aicap' });
  const text = String(req.body?.text || '').trim().slice(0, 4000);
  if (text.split(/\s+/).filter(Boolean).length < 5) return res.status(400).json({ error: 'short' });
  const lang = LANG[req.body?.lang] ? req.body.lang : 'uz';
  const vp = req.body?.voiceProfile || {};
  const voiceProfile = {
    averageVolume: Number.isFinite(Number(vp.averageVolume)) ? Math.max(0, Math.min(1, Number(vp.averageVolume))) : null,
    volumeVariation: Number.isFinite(Number(vp.volumeVariation)) ? Math.max(0, Math.min(1, Number(vp.volumeVariation))) : null,
    longPauseCount: Number.isFinite(Number(vp.longPauseCount)) ? Math.max(0, Math.min(100, Number(vp.longPauseCount))) : 0,
    durationSeconds: Number.isFinite(Number(vp.durationSeconds)) ? Math.max(0, Math.min(3600, Number(vp.durationSeconds))) : 0
  };
  const system = `You are SpeakUp's supportive public-speaking coach for students aged 13-17. Analyze the supplied speech transcript and the optional microphone dynamics summary. Reply in ${LANG[lang]}. Do not infer personality, diagnose anxiety, or judge the speaker. Return ONLY valid JSON with keys: clarity, structure, vocabulary, completeness, grammar, argumentation, intonation, voiceDelivery (all integer 0-100); strengths (array of 1-3 short strings); improvements (array of 1-3 short strings); summary (one short sentence); audience (exactly 3 objects with name, role, reaction, mood). Use audience roles peer, analyst, listener. mood must be engaged, thinking, or distracted. Evaluate intonation and voice delivery only cautiously from the provided volume variation and pause data; do not claim to hear pitch, pronunciation or sound quality because no raw audio is supplied. If no voice profile exists, set intonation and voiceDelivery to 0 and explain the limitation. Give specific, kind, age-appropriate feedback. Do not request personal information.`;
  try {
    const raw = await llm(system, [{ role: 'user', content: JSON.stringify({ transcript: text, voiceProfile }) }], 1200);
    const clean = String(raw || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    const parsed = JSON.parse(clean);
    const score = (v) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
    const feedback = {
      clarity: score(parsed.clarity), structure: score(parsed.structure),
      vocabulary: score(parsed.vocabulary), completeness: score(parsed.completeness),
      grammar: score(parsed.grammar), argumentation: score(parsed.argumentation),
      intonation: score(parsed.intonation), voiceDelivery: score(parsed.voiceDelivery),
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 3).map(x => String(x).slice(0, 180)) : [],
      improvements: Array.isArray(parsed.improvements) ? parsed.improvements.slice(0, 3).map(x => String(x).slice(0, 180)) : [],
      summary: String(parsed.summary || '').slice(0, 300), source: 'ai'
    };
    const allowedMood = ['engaged', 'thinking', 'distracted'];
    const audience = Array.isArray(parsed.audience) ? parsed.audience.slice(0, 3).map((x, i) => ({
      name: String(x.name || ['Maya', 'Aziz', 'Sam'][i]).slice(0, 24),
      role: ['audience.peer', 'audience.analyst', 'audience.listener'][i],
      reaction: String(x.reaction || '').slice(0, 220),
      mood: allowedMood.includes(x.mood) ? x.mood : 'thinking'
    })) : [];
    if (audience.length !== 3 || audience.some(x => !x.reaction)) throw new Error('invalid coach response');
    u.ai.n++;
    save().catch((e) => console.error('save ai counter:', e.message));
    res.json({ feedback, audience, me: me(u) });
  } catch (e) {
    console.error('speech coach:', e.message);
    res.status(502).json({ error: e.message === 'nokey' ? 'nokey' : 'coach' });
  }
});


app.post('/api/chat', auth, async (req, res) => {
  const u = req.u;
  const cap = aiCap(u);

  if (!cap) {
    return res.status(402).json({ error: 'premium' });
  }

  if (u.ai.day !== today()) {
    u.ai = { day: today(), n: 0 };
  }

  if (u.ai.n >= cap) {
    return res.status(429).json({ error: 'aicap' });
  }

  const lang = LANG[req.body.lang] ? req.body.lang : 'uz';
  const role = ROLES[req.body.role] || ROLES[0];

  const msgs = (Array.isArray(req.body.messages) ? req.body.messages : [])
  .slice(-12)
  .filter(m =>
    m &&
    (m.role === 'user' || m.role === 'assistant') &&
    typeof m.content === 'string'
  )
  .map(m => ({ role: m.role, content: m.content.slice(0, 2000) }));

if (!msgs.length || msgs[0].role !== 'user') {
  msgs.unshift({ role: 'user', content: '(start the conversation)' });
}
  const system = `
You are SpeakUp AI, an intelligent conversational speaking partner.

ROLE:
${role}

LANGUAGE:
Always answer in ${LANG[lang]}.
Use natural, fluent and grammatically correct language.

IMPORTANT RULES:
1. Understand the user's exact question.
2. Answer the question directly and accurately.
3. Never respond with unrelated generic questions.
4. Do not avoid answering by simply asking another question.
5. Give explanations and examples when useful.
6. If the user asks a factual question, provide a factual answer.
7. If the user asks for a calculation, calculate it correctly.
8. If the user asks for advice, provide practical advice.
9. Never invent facts. If you are uncertain, say so.
10. Remember previous messages and maintain conversation context.
11. Ask for clarification only when the question is genuinely unclear.
12. Keep answers concise but informative.
13. Use age-appropriate language for students aged 13-17.
14. Never request sensitive personal information.

CONVERSATION STYLE:
- Friendly, intelligent and supportive.
- Natural conversational language.
- Avoid unnecessary repetition.
- Do not force every answer to end with a question.
- Stay appropriate for a school environment.

SPEAKING PRACTICE:
When the user wants speaking practice, help them improve their communication.
Give useful corrections and suggestions when appropriate.
Do not turn every conversation into an interview.
`;

  try {
    const reply = await llm(system, msgs, 1000);

    if (!reply || !reply.trim()) {
      throw new Error('Empty AI response');
    }

    u.ai.n++;

    save().catch(e =>
      console.error('save ai counter:', e.message)
    );

    return res.json({
      reply: reply.trim(),
      source: 'ai',
      me: me(u)
    });

  } catch (e) {
    console.error('[SpeakUp AI ERROR]:', e.message);

    const fbLang = LANG[req.body?.lang] ? req.body.lang : 'uz';
    return res.json({
      reply: localReply(fbLang, msgs),
      source: 'local',
      me: me(req.u)
    });
  }
});




app.post('/api/chat/voice', auth, async (req, res) => {
  if (!aiCap(req.u)) return res.status(402).json({ error: 'premium' });
  if (limited(req, 240, 3600e3)) return res.status(429).json({ error: 'rate' });
  const text = String(req.body.text || '').trim();
  const lang = ['uz', 'ru', 'en'].includes(req.body.lang) ? req.body.lang : 'uz';
  if (!text || text.length > 1000) return res.status(400).json({ error: 'invalid_text' });
  try {
    const out = await synthesize(text, lang);
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ audio: out.audio, contentType: out.contentType, engine: out.engine });
  } catch (e) {
    console.error('voice:', e.message);
    res.status(502).json({ error: 'voice_generation_failed' }); // mijoz brauzer ovoziga o'tadi
  }
});

app.use((err, req, res, next) => { console.error(err.message); if (!res.headersSent) res.status(err.status || 500).json({error:"x"}); });
let ready;
const boot = () => {
  if (!ready) ready = initDb().then(() => ensureAdmin()).catch(e => { ready = null; throw e; });
  return ready;
};
export default async function handler(req,res) {
  try {
    // Uyg'otish/ping uchun: bazani kutmasdan darhol javob (Render bepul rejasi uxlab qolganda ham foydali)
    if (req.url && req.url.split('?')[0] === '/api/health') {
      boot().catch(() => {});
      res.statusCode = 200; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
      return res.end(JSON.stringify({ ok: true }));
    }
    await boot();
    if (await refreshIfChanged()) await ensureAdmin();
    app(req,res);
  } catch(e) {
    console.error(e.message);
    if (!res.headersSent) { res.statusCode = 503; res.setHeader('Content-Type','application/json'); res.end(JSON.stringify({error:'x'})); }
  }
}
