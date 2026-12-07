// Playtest metrics (docs/METRICS.md): the game sends small anonymous events to POST /api/event (js/ev.js);
// GET /api/metrics turns them into the numbers shown on /metrics. That page needs METRICS_KEY.
// Events go to the Supabase table `events` (supabase/schema.sql); without Supabase they go to events.local.jsonl.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const supabase = require('./supabase');

const env = process.env;
const LOCAL_FILE = path.join(__dirname, 'events.local.jsonl');
const PAGE = path.join(__dirname, 'metrics.html');
// every event the game may send; anything else is dropped
const TYPES = new Set(['open', 'ping', 'tut_start', 'tut_done', 'race_start', 'race_finish', 'ai_open', 'ai_made', 'ai_fail', 'screen', 'buy_click']);
const MAX_BATCH = 20, MAX_DATA = 300;
const SESSION_GAP = 30 * 60e3;   // no event for 30 minutes ends a session
const DAY = 86400e3, TZ = 7 * 3600e3;   // days are counted in Thai time
const dayOf = ts => new Date(ts + TZ).toISOString().slice(0, 10);

// ---------- storage ----------
let dbBroken = false;   // the events table is missing (schema not run yet): keep events in memory instead
const memory = [];
async function store(rows) {
  if (supabase.enabled && !dbBroken) {
    try {
      const r = await supabase.db('events', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(rows) });
      if (r.ok) return;
      const text = await r.text();
      if (r.status === 404 || /relation .*events.* does not exist|PGRST205/.test(text)) {
        dbBroken = true;
        console.warn('[metrics] no `events` table in Supabase yet: run supabase/schema.sql. Keeping events in memory until then.');
      } else console.warn('[metrics] insert failed', r.status, text.slice(0, 200));
    } catch (e) { console.warn('[metrics] insert failed', e.message); }
  }
  if (!supabase.enabled) { fs.appendFile(LOCAL_FILE, rows.map(r => JSON.stringify(r)).join('\n') + '\n', () => {}); return; }
  memory.push(...rows); if (memory.length > 50000) memory.splice(0, memory.length - 50000);
}
async function load(fromIso) {
  let rows = [];
  if (supabase.enabled && !dbBroken) {
    for (let off = 0; ; off += 1000) {
      const page = await supabase.rows(`events?select=ts,device,type,data,src&ts=gte.${encodeURIComponent(fromIso)}&order=ts.asc`,
        { headers: { Range: `${off}-${off + 999}`, 'Range-Unit': 'items' } });
      rows.push(...page);
      if (page.length < 1000 || off > 400000) break;
    }
  } else if (!supabase.enabled) {
    try { rows = fs.readFileSync(LOCAL_FILE, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)); } catch (e) { rows = []; }
  }
  rows.push(...memory);
  const from = Date.parse(fromIso);
  return rows.map(r => Object.assign({}, r, { t: Date.parse(r.ts) })).filter(r => r.t >= from).sort((a, b) => a.t - b.t);
}

// ---------- the numbers ----------
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
const avg = a => (a.length ? Math.round((a.reduce((s, x) => s + x, 0) / a.length) * 10) / 10 : null);
const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return Math.round((s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) * 10) / 10; };

function compute(events, now) {
  const byDevice = new Map();
  for (const e of events) { if (!byDevice.has(e.device)) byDevice.set(e.device, []); byDevice.get(e.device).push(e); }
  const devices = [...byDevice.keys()];
  const has = (list, type, test) => list.some(e => e.type === type && (!test || test(e.data || {})));
  const playersWith = (type, test) => devices.filter(d => has(byDevice.get(d), type, test)).length;
  const count = (type, test) => events.filter(e => e.type === type && (!test || test(e.data || {}))).length;

  // sessions: a device's events with no gap over 30 minutes; a fresh page load also starts one
  const sessionMins = [];
  let sessions = 0;
  for (const list of byDevice.values()) {
    let start = null, last = null;
    for (const e of list) {
      if (start === null || e.t - last > SESSION_GAP || (e.type === 'open' && e.t - last > 60e3)) {
        if (start !== null) sessionMins.push((last - start) / 60e3);
        start = e.t; sessions++;
      }
      last = e.t;
    }
    if (start !== null) sessionMins.push((last - start) / 60e3);
  }

  // retention: of the players whose first day is at least N days ago, how many played again exactly N days later
  const today = dayOf(now);
  const firstDay = new Map(), playDays = new Map();
  for (const [d, list] of byDevice) { firstDay.set(d, dayOf(list[0].t)); playDays.set(d, new Set(list.map(e => dayOf(e.t)))); }
  const plusDays = (day, n) => dayOf(Date.parse(day + 'T00:00:00Z') - TZ + n * DAY);
  const retention = n => {
    const cohort = devices.filter(d => plusDays(firstDay.get(d), n) <= today);
    const back = cohort.filter(d => playDays.get(d).has(plusDays(firstDay.get(d), n)));
    return { cohort: cohort.length, back: back.length, pct: pct(back.length, cohort.length) };
  };
  const returned = devices.filter(d => playDays.get(d).size >= 2).length;

  const racesStarted = count('race_start', k => k.mode !== 'tutorial');
  const finishes = events.filter(e => e.type === 'race_finish');
  const byMode = {};
  for (const e of events) if (e.type === 'race_start') { const m = (e.data && e.data.mode) || 'solo'; byMode[m] = (byMode[m] || 0) + 1; }
  const aiSecs = events.filter(e => e.type === 'ai_made' && e.data && e.data.secs > 0).map(e => e.data.secs);
  const aiMade = count('ai_made'), aiFail = count('ai_fail');
  const tutStarted = playersWith('tut_start'), tutDone = playersWith('tut_done');

  const days = new Map();
  for (const e of events) {
    const day = dayOf(e.t);
    if (!days.has(day)) days.set(day, { day, players: new Set(), newPlayers: 0, races: 0, aiTracks: 0 });
    const r = days.get(day);
    r.players.add(e.device);
    if (e.type === 'race_start' && (!e.data || e.data.mode !== 'tutorial')) r.races++;
    if (e.type === 'ai_made') r.aiTracks++;
  }
  for (const d of devices) { const r = days.get(firstDay.get(d)); if (r) r.newPlayers++; }

  return {
    players: devices.length,
    touchPlayers: devices.filter(d => byDevice.get(d).some(e => e.type === 'open' && e.data && e.data.touch)).length,
    sessions,
    sessionsPerPlayer: devices.length ? Math.round((sessions / devices.length) * 10) / 10 : null,
    sessionMinutes: { avg: avg(sessionMins), median: median(sessionMins) },
    returnedPlayers: { n: returned, pct: pct(returned, devices.length) },
    retention: { d1: retention(1), d7: retention(7) },
    tutorial: { started: tutStarted, done: tutDone, pctOfStarted: pct(tutDone, tutStarted), pctOfPlayers: pct(tutStarted, devices.length) },
    races: {
      started: racesStarted, finished: finishes.length, perPlayer: devices.length ? Math.round((racesStarted / devices.length) * 10) / 10 : null,
      finishPct: pct(finishes.length, racesStarted), wins: finishes.filter(e => e.data && e.data.place === 1).length,
      avgSecs: avg(finishes.map(e => e.data && e.data.secs).filter(s => s > 0)), byMode,
    },
    ai: {
      openedPlayers: playersWith('ai_open'), openedPct: pct(playersWith('ai_open'), devices.length),
      madePlayers: playersWith('ai_made'), madePct: pct(playersWith('ai_made'), devices.length),
      made: aiMade, failed: aiFail, successPct: pct(aiMade, aiMade + aiFail), avgSecs: avg(aiSecs),
      races: count('race_start', k => k.ai), racesPct: pct(count('race_start', k => k.ai), racesStarted),
    },
    shop: {
      shopPlayers: playersWith('screen', k => k.s === 'shop'), passPlayers: playersWith('screen', k => k.s === 'pass'),
      offerPlayers: playersWith('screen', k => k.s === 'offer'), buyClickPlayers: playersWith('buy_click'),
      buyClickPct: pct(playersWith('buy_click'), devices.length), buyClicks: count('buy_click'),
    },
    daily: [...days.values()].map(r => ({ day: r.day, players: r.players.size, newPlayers: r.newPlayers, races: r.races, aiTracks: r.aiTracks })),
  };
}

// ---------- HTTP ----------
const hits = new Map();   // ip -> [window start, count]
function limited(ip) {
  const now = Date.now(), h = hits.get(ip);
  if (!h || now - h[0] > 60e3) { hits.set(ip, [now, 1]); if (hits.size > 5000) hits.clear(); return false; }
  return ++h[1] > 60;
}
function readBody(req, max) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', c => { body += c; if (body.length > max) { reject(new Error('too big')); req.destroy(); } });
    req.on('end', () => resolve(body)); req.on('error', reject);
  });
}
const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
function keyOk(given) {
  const want = env.METRICS_KEY || '';
  if (!want || !given) return false;
  const a = crypto.createHash('sha256').update(String(given)).digest(), b = crypto.createHash('sha256').update(want).digest();
  return crypto.timingSafeEqual(a, b);
}

exports.handle = async (req, res, url) => {
  if (url === '/metrics') {
    fs.readFile(PAGE, (err, data) => {
      if (err) { res.writeHead(404); res.end('Not found'); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
      res.end(data);
    });
    return;
  }
  if (url === '/api/event' && req.method === 'POST') {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    if (limited(ip)) { send(res, 429, { ok: false }); return; }
    let body;
    try { body = JSON.parse(await readBody(req, 16000)); } catch (e) { send(res, 400, { ok: false }); return; }
    const device = String(body && body.d || '');
    if (!/^[\w-]{6,64}$/.test(device) || !Array.isArray(body.e)) { send(res, 400, { ok: false }); return; }
    // events made on this computer while developing are marked, and left out of the numbers unless asked for
    const host = String(req.headers.host || '');
    const src = /^(localhost|127\.|\[::1\]|192\.168\.|10\.)/.test(host) ? 'local' : 'web';
    const now = Date.now(), sentAt = Number(body.now) || now;
    const rows = [];
    for (const e of body.e.slice(0, MAX_BATCH)) {
      if (!e || !TYPES.has(e.t)) continue;
      let data = e.k && typeof e.k === 'object' ? e.k : null;
      if (data && JSON.stringify(data).length > MAX_DATA) data = null;
      const ago = Math.min(Math.max(sentAt - (Number(e.at) || sentAt), 0), 10 * 60e3);   // when it happened, by the server's clock
      rows.push({ ts: new Date(now - ago).toISOString(), device, type: e.t, data, src });
    }
    if (rows.length) await store(rows);
    send(res, 200, { ok: true });
    return;
  }
  if (url === '/api/metrics' && req.method === 'GET') {
    if (!env.METRICS_KEY) { send(res, 503, { error: 'ยังไม่ได้ตั้ง METRICS_KEY บนเซิร์ฟเวอร์' }); return; }
    if (!keyOk(req.headers['x-metrics-key'])) { send(res, 401, { error: 'รหัสไม่ถูกต้อง' }); return; }
    const q = new URL(req.url, 'http://x').searchParams;
    const fromDay = /^\d{4}-\d{2}-\d{2}$/.test(q.get('from') || '') ? q.get('from') : dayOf(Date.now() - 30 * DAY);
    const fromIso = new Date(Date.parse(fromDay + 'T00:00:00Z') - TZ).toISOString();
    try {
      let events = await load(fromIso);
      if (q.get('local') !== '1') events = events.filter(e => e.src !== 'local');
      send(res, 200, { from: fromDay, generated: new Date().toISOString(), storage: supabase.enabled ? (dbBroken ? 'memory (ยังไม่มีตาราง events)' : 'supabase') : 'file', events: events.length, m: compute(events, Date.now()) });
    } catch (e) {
      console.warn('[metrics]', e.message);
      send(res, 500, { error: 'อ่านข้อมูลไม่สำเร็จ: ' + e.message.slice(0, 160) });
    }
    return;
  }
  send(res, 404, { error: 'not found' });
};
exports.compute = compute;
