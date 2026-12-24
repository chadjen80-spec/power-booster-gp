// Bug reports players send from the game and errors caught by themselves (docs/REPORTS.md): from the game
// (js/report.js, POST /api/report) and from this server. Read on /metrics, with METRICS_KEY.
// Kept in the `events` table with src 'report', which leaves them out of the playtest numbers; without Supabase, or
// without that table, they stay in memory until the server stops.
const sb = require('./supabase');

const KINDS = ['error', 'bug', 'server'];
const TOPICS = ['play', 'slow', 'look', 'account', 'other'];
const VERSION = (process.env.RENDER_GIT_COMMIT || 'dev').slice(0, 7);
const SAME_PER_DAY = 100, ALL_PER_DAY = 3000;   // rows saved a day: one broken frame must not fill the database
const DAY = 86400e3;

// error texts can carry an email, a user id or a sign-in link: none of that is kept
const scrub = (s, max) => String(s == null ? '' : s)
  .replace(/(\bhttps?:\/\/[^\s?#)"']*)[?#][^\s)"']*/g, '$1')
  .replace(/[^\s@<>"'(]+@[^\s@<>"')]+\.[a-z]{2,}/gi, '[email]')
  .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[id]')
  .replace(/[A-Za-z0-9_\-.+/=]{40,}/g, m => (/[/.]/.test(m) && !/[A-Za-z0-9_\-]{40,}/.test(m) ? m : '[secret]'))
  .replace(/\b(sk|rk|pk|whsec|cs|pi)_[A-Za-z0-9_]{8,}/g, '[secret]')
  .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
const word = (v, max = 40) => scrub(v, max).replace(/\n/g, ' ');
const int = v => (Number.isFinite(+v) ? Math.max(0, Math.min(99999, Math.round(+v))) : 0);

// what the game says about where it happened: known fields only
function cleanWhere(w) {
  w = w && typeof w === 'object' ? w : {};
  const o = {};
  for (const k of ['screen', 'mode', 'track', 'char', 'quality']) if (w[k]) o[k] = word(w[k], 24);
  for (const k of ['w', 'h', 'lap', 'fps']) if (w[k] !== undefined && w[k] !== null) o[k] = int(w[k]);
  for (const k of ['touch', 'app']) if (w[k]) o[k] = true;
  return o;
}
function clean(b) {
  if (!b || typeof b !== 'object' || (b.kind !== 'error' && b.kind !== 'bug')) return null;
  const session = /^[\w-]{6,40}$/.test(b.s || '') ? b.s : 'unknown';
  const data = { v: VERSION, where: cleanWhere(b.where), ua: word(b.ua, 200) };
  if (b.kind === 'bug') {
    data.text = scrub(b.text, 1000);
    if (data.text.length < 5) return null;
    data.topic = TOPICS.includes(b.topic) ? b.topic : 'other';
    data.errors = (Array.isArray(b.errors) ? b.errors : []).slice(-3).map(e => word(e, 200));
  } else {
    data.msg = word(b.msg, 300);
    if (!data.msg) return null;
    data.at = word(b.at, 160); data.stack = scrub(b.stack, 1200);
  }
  return { ts: new Date().toISOString(), device: session, type: b.kind, src: 'report', data };
}

// ---------- storage ----------
const memory = [];
let useMemory = !sb.enabled;
let count = { day: '', all: 0, same: new Map() };
function room(row) {
  const day = row.ts.slice(0, 10);
  if (count.day !== day) count = { day, all: 0, same: new Map() };
  const key = row.type + (row.data.msg || ''), n = count.same.get(key) || 0;
  if (count.all >= ALL_PER_DAY || (row.type !== 'bug' && n >= SAME_PER_DAY)) return false;
  count.all++; count.same.set(key, n + 1);
  return true;
}
const keep = row => { memory.push(row); if (memory.length > 500) memory.shift(); };
async function save(row) {
  if (!room(row)) return true;   // enough of these today
  if (useMemory) { keep(row); return true; }
  try {
    const r = await sb.db('events', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) });
    if (r.ok) return true;
    if (r.status === 404) { useMemory = true; console.warn('[reports] no `events` table: keeping reports in memory'); keep(row); return true; }
    console.warn('[reports] not saved', r.status);
  } catch (e) { console.warn('[reports] not saved', e.message); }
  return false;
}
async function load(days) {
  const from = new Date(Date.now() - days * DAY).toISOString();
  const rows = type => sb.rows(`events?select=ts,device,type,data&src=eq.report&type=${type}&ts=gte.${encodeURIComponent(from)}&order=ts.desc&limit=1000`);
  const saved = useMemory ? [] : (await Promise.all([rows('eq.bug'), rows('in.(error,server)')])).flat();
  return saved.concat(memory.filter(r => r.ts >= from)).sort((a, b) => (a.ts < b.ts ? 1 : -1));
}
// newest bug reports, and errors put together by message and place, most players first
function summary(rows) {
  const groups = new Map();
  for (const r of rows) {
    if (r.type === 'bug') continue;
    const d = r.data || {}, key = [r.type, d.msg, d.at].join('|');
    let g = groups.get(key);
    if (!g) groups.set(key, g = { kind: r.type, msg: d.msg, at: d.at, stack: d.stack, last: r.ts, first: r.ts, n: 0, who: new Set(), where: d.where, ua: d.ua, v: d.v });
    g.n++; g.who.add(r.device); if (r.ts < g.first) g.first = r.ts;
  }
  return {
    bugs: rows.filter(r => r.type === 'bug').slice(0, 200).map(r => Object.assign({ ts: r.ts }, r.data)),
    errors: [...groups.values()].map(g => Object.assign(g, { who: g.who.size })).sort((a, b) => b.who - a.who || b.n - a.n).slice(0, 100),
  };
}

// ---------- errors on this server ----------
const errorText = args => args.map(a => (a instanceof Error ? a.message : typeof a === 'string' ? a : '')).filter(Boolean).join(' ');
function serverError(args) {
  const err = args.find(a => a instanceof Error), msg = word(errorText(args), 300);
  if (!msg) return Promise.resolve();
  return save({ ts: new Date().toISOString(), device: 'server', type: 'server', src: 'report',
    data: { v: VERSION, msg, at: '', stack: scrub(err && err.stack, 1200) } });
}
// everything the server logs as an error is kept too; an error nobody caught still stops it, once it is saved
function watchServer() {
  const log = console.error;
  console.error = (...args) => { log(...args); serverError(args).catch(() => {}); };
  const fatal = kind => e => {
    log(`[server] ${kind}:`, e);
    const done = () => process.exit(1);
    setTimeout(done, 2000);
    serverError([kind, e instanceof Error ? e : new Error(String(e))]).then(done, done);
  };
  process.on('uncaughtException', fatal('uncaught exception'));
  process.on('unhandledRejection', fatal('unhandled rejection'));
}

// ---------- HTTP ----------
const LIMIT = { error: [30, 60e3], bug: [5, 600e3] };   // per address: how many in how long
const hits = new Map();
function limited(ip, kind) {
  const [max, ms] = LIMIT[kind], key = kind + ip, now = Date.now(), h = hits.get(key);
  if (h && now - h[0] < ms) return ++h[1] > max;
  if (hits.size > 5000) hits.clear();
  hits.set(key, [now, 1]);
  return false;
}
function send(res, code, obj) {
  // the Android app sends from its own origin; the reply holds nothing private
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(obj));
}
function readBody(req, max) {
  return new Promise((ok, no) => {
    const parts = []; let size = 0;
    req.on('data', c => { size += c.length; if (size <= max) parts.push(c); });
    req.on('end', () => (size > max ? no(new Error('too big')) : ok(Buffer.concat(parts).toString('utf8'))));
    req.on('error', no);
  });
}
async function handle(req, res) {
  if (req.method !== 'POST') return send(res, 404, { error: 'not found' });
  let row = null;
  try { row = clean(JSON.parse(await readBody(req, 16000))); } catch (e) { /* bad request */ }
  if (!row) return send(res, 400, { error: 'bad report' });
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if (limited(ip, row.type)) return send(res, 429, { error: 'ส่งรายงานถี่เกินไป รอสัก 10 นาทีแล้วลองใหม่' });
  if (!(await save(row))) return send(res, 503, { error: 'บันทึกรายงานไม่สำเร็จ ลองใหม่อีกครั้ง' });
  send(res, 200, { ok: true });
}

module.exports = { handle, watchServer, read: async days => summary(await load(days)), clean, scrub, summary };
