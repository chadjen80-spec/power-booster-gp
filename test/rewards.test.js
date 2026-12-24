// Rewards survive a lost connection: the game keeps a result until the server answers (js/econ.js) and the server
// pays each result once (economy.js, profile.js), however often it is sent.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const http = require('node:http');
const sb = require('../supabase');
const economy = require('../economy');
const profile = require('../profile');
const ranked = require('../ranked');

// one player's save in a stand-in database; fail: how many writes to break, 'lost': written but the answer is lost
function database() {
  const d = { row: null, fail: 0, lost: 0, log: [] };
  sb.enabled = economy.enabled = true;
  sb.userFromToken = async t => (t ? { id: 'u1' } : null);
  sb.rows = async q => (/^player_saves/.test(q) ? (d.row ? [structuredClone(d.row)] : []) : []);
  sb.db = async (q, o) => {
    const ok = v => ({ ok: true, json: async () => v, text: async () => '' });
    if (/^econ_log/.test(q)) { d.log.push(JSON.parse(o.body)); return ok([]); }
    if (o.method === 'POST') { d.row = d.row || JSON.parse(o.body); return ok([]); }
    if (d.fail) { d.fail--; throw new Error('database down'); }
    if (!q.includes('version=eq.' + d.row.version)) return ok([]);
    Object.assign(d.row, JSON.parse(o.body));
    if (d.lost) { d.lost--; throw new Error('answer lost'); }
    return ok([d.row]);
  };
  return d;
}
async function api() {
  const srv = http.createServer((q, s) => (q.url.startsWith('/api/profile') ? profile : economy).handle(q, s, q.url));
  await new Promise(ok => srv.listen(0, ok));
  const post = async (body, url = '/api/race/solo') => { const r = await fetch(`http://localhost:${srv.address().port}${url}`, { method: 'POST', headers: { Authorization: 'Bearer x' }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  return { post, stop: () => { srv.closeAllConnections && srv.closeAllConnections(); srv.close(); } };
}
const race = (id, more) => Object.assign({ id, place: 1, diff: 1, char: 'nova', stats: {} }, more);

test('a result sent again gets the same answer and is paid once; another one waits its turn', async () => {
  const d = database(), a = await api();
  try {
    const one = await a.post(race('race-aaaa')), coins = d.row.coins;
    assert.equal(one.status, 200); assert.ok(one.body.reward.coins > 0);
    const two = await a.post(race('race-aaaa'));
    assert.deepEqual(two.body.reward, one.body.reward); assert.equal(d.row.coins, coins); assert.equal(d.log.length, 1);
    const next = await a.post(race('race-bbbb'));
    assert.equal(next.status, 429); assert.ok(next.body.wait > 30000 && next.body.wait <= 40000);
    d.row.daily.soloAt -= 41000;
    assert.equal((await a.post(race('race-bbbb'))).status, 200); assert.ok(d.row.coins > coins);
    d.row.daily.day = '2020-01-01';   // sent again the next day
    const c = d.row.coins; await a.post(race('race-aaaa')); assert.equal(d.row.coins, c);
    d.row.daily.soloAt = 0;
    const boss = await a.post(race('boss-cccc', { boss: true })), c2 = d.row.coins;
    assert.deepEqual((await a.post(race('boss-cccc', { boss: true }))).body.reward, boss.body.reward); assert.equal(d.row.coins, c2);
    d.row.daily.soloAt = 0;   // an older cached game sends no id
    assert.equal((await a.post(race(undefined))).status, 200);
    assert.ok(d.row.coins > c2);
  } finally { a.stop(); }
});

test('saved, but the answer from the database was lost: sending again does not pay twice', async () => {
  const d = database(), a = await api(), err = console.error;
  console.error = () => {};
  try {
    d.lost = 1;
    assert.equal((await a.post(race('race-dddd'))).status, 500);
    const coins = d.row.coins;
    assert.equal((await a.post(race('race-dddd'))).status, 200); assert.equal(d.row.coins, coins);
  } finally { a.stop(); console.error = err; }
});

test('an online reward is tried again when the database fails, and claiming the same race after a disconnect adds nothing', async () => {
  const d = database(), a = await api();
  try {
    d.fail = 1;
    const p = economy.grantOnline('u1', { id: 'online-eeee', place: 2, diff: 1, stats: {}, char: 'nova' });
    let settled = false; const wait = economy.settled().then(() => { settled = true; });
    assert.equal(settled, false);
    const r = await p; await wait;
    const coins = d.row.coins;
    const again = await a.post(race('online-eeee', { place: 1 }));
    assert.deepEqual(again.body.reward, r.reward); assert.equal(d.row.coins, coins);
  } finally { a.stop(); }
});

test('the tutorial reward: asked again after a lost answer it says what was paid, without paying twice', async () => {
  const d = database(), rows = sb.rows; let done = false;
  sb.rows = async (q, o) => (/^profiles/.test(q) ? (o && o.method === 'PATCH' ? (done ? [] : (done = true, [{}])) : [{ name: 'A' }]) : rows(q, o));
  const a = await api();
  try {
    const first = await a.post({}, '/api/profile/tutorial'), coins = d.row.coins;
    assert.equal(first.body.reward.coins, 300);
    assert.equal((await a.post({}, '/api/profile/tutorial')).status, 409);
    assert.deepEqual((await a.post({ again: true }, '/api/profile/tutorial')).body.reward, first.body.reward);
    assert.equal(d.row.coins, coins);
  } finally { a.stop(); }
});

test('Ranked: a database hiccup does not lose RP, and one player failing does not stop the rest', async () => {
  const rows = sb.rows, err = console.error, warn = console.warn; console.error = console.warn = () => {};
  const saved = {}; let hiccup = 1;
  sb.rows = async (q, o) => {
    if (!o) return [];
    const b = JSON.parse(o.body);
    if (/^ranked\?/.test(q)) { if (b.user_id === 'bad') throw new Error('refused'); if (hiccup) { hiccup--; throw new Error('blip'); } saved[b.user_id] = b.rp; }
    return [];
  };
  try {
    const x = (userId, place) => ({ userId, name: userId, place, humans: 3 });
    const out = await ranked.saveRace([x('a', 1), x('bad', 2), x('c', 3)]);
    assert.ok(out.a.delta > 0); assert.equal(saved.a, out.a.rp); assert.deepEqual(out.bad, { error: true }); assert.ok('c' in saved);
  } finally { sb.rows = rows; console.error = err; console.warn = warn; }
});

// js/econ.js in a pretend browser; time is moved by hand
function browser(api, store = {}, user = { id: 'u1' }) {
  let now = 1e12; const timers = new Set(), on = {}, toasts = [];
  const win = { addEventListener: (t, f) => { on[t] = f; }, setTimeout: (f, ms) => { const t = { f, at: now + ms }; timers.add(t); return t; }, clearTimeout: t => timers.delete(t), console,
    document: { addEventListener() {}, hidden: false }, Date: { now: () => now }, Math, JSON, Map, Object, Array, Error, Promise,
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } } };
  win.window = win;
  const acc = { enabled: true, user, ready: Promise.resolve(), onChange: f => { acc.changed = f; }, token: async () => 'x', api };
  win.PB = { account: acc, net: { connected: () => false }, shop: { setAccount() {}, guestSave: () => ({ coins: 200, owned: [] }) }, pass: { setAccount() {}, guestSave: () => ({ xp: 0, mastery: {} }) },
    RULES: { START_COINS: 200 }, PRODUCTS: {}, toast: t => toasts.push(t) };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/econ.js'), 'utf8'), win);
  const idle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); await new Promise(ok => setImmediate(ok)); };
  const pass = async ms => { const end = now + ms; for (;;) { await idle(); const t = [...timers].filter(x => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!t) break; now = Math.max(now, t.at); timers.delete(t); t.f(); } now = end; };
  return { econ: win.PB.econ, acc, store, toasts, pass, idle, on };
}
const http_ = status => Object.assign(new Error('HTTP ' + status), { status });

test('offline: results are kept in order, survive closing the game, and are paid once back online', async () => {
  let online = false; const got = [];
  const api = async (p, o) => { if (!online) throw new TypeError('Failed to fetch'); if (!o) return { save: { imported: true } }; const b = JSON.parse(o.body); got.push([b.id, b.again]); return { save: {}, reward: { coins: 50, xp: 5 } }; };
  const a = browser(api); await a.idle();
  let kept = 0;
  a.econ.soloRace({ id: 'race-1111', place: 1, diff: 1, kept: () => kept++ }); a.econ.soloRace({ id: 'race-2222', place: 2, diff: 1, kept: () => kept++ });
  await a.pass(20000);
  assert.ok(kept >= 2); assert.equal(JSON.parse(a.store['pb-claims']).length, 2);
  online = true;
  const b = browser(api, a.store); await b.idle(); await b.pass(1000);
  assert.deepEqual(got, [['race-1111', true], ['race-2222', false]]);
  assert.equal(b.toasts.length, 2); assert.equal(b.store['pb-claims'], undefined);
});

test('another account signed in on this device does not get the reward; too old ones are dropped', async () => {
  const got = [], api = async (p, o) => { if (o) got.push(JSON.parse(o.body).id); return { save: { imported: true }, reward: { coins: 1 } }; };
  const at = 1e12 - 1000, store = { 'pb-claims': JSON.stringify([{ id: 'mine-old1', uid: 'u1', path: '/x', at: at - 8 * 86400000, from: 0, tries: 1 }, { id: 'others-11', uid: 'u2', path: '/x', at, from: 0, tries: 1 }]) };
  const a = browser(api, store); await a.pass(5000);
  assert.deepEqual(got, []); assert.deepEqual(JSON.parse(store['pb-claims']).map(x => x.id), ['others-11']);
  a.acc.user = { id: 'u2' }; a.acc.changed(); await a.pass(5000);
  assert.deepEqual(got, ['others-11']);
});

test('refused for good is not sent again; "too soon" and an expired sign-in are', async () => {
  const answers = [http_(401), Object.assign(http_(429), { wait: 20000 }), null]; let n = 0;
  const a = browser(async (p, o) => { if (!o) return { save: { imported: true } }; if (JSON.parse(o.body).id === 'race-bad1') throw http_(400); const e = answers[n++]; if (e) throw e; return { save: {}, reward: { coins: 9 } }; });
  await a.idle();
  await assert.rejects(a.econ.soloRace({ id: 'race-bad1', place: 1, diff: 1 }));
  const queued = [], p = a.econ.soloRace({ id: 'race-good', place: 1, diff: 1, kept: q => queued.push(q) });
  await a.pass(15000); assert.equal(n, 2); assert.ok(queued.includes(true));
  await a.pass(20000); assert.equal((await p).coins, 9);
});

test('online: the server\'s own message settles the reward, so it is not asked for again', async () => {
  let asked = 0; const a = browser(async (p, o) => { if (o) asked++; return { save: { imported: true }, reward: { coins: 1 } }; });
  await a.idle();
  const p = a.econ.soloRace({ id: 'online-99', place: 1, diff: 1, delay: 12000 });
  await a.pass(5000); a.econ.settle('online-99', { coins: 70 });
  assert.equal((await p).coins, 70); await a.pass(60000); assert.equal(asked, 0); assert.equal(a.toasts.length, 0);
  const q = a.econ.soloRace({ id: 'online-98', place: 1, diff: 1, delay: 12000 });   // no message: ask after 12 s
  await a.pass(11000); assert.equal(asked, 0); await a.pass(2000); assert.equal(asked, 1); await q;
});
