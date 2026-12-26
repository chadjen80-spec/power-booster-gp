// Power Booster GP — game server: serves the static files and runs multiplayer rooms over WebSocket.
// Clients simulate their own racer and relay state; the room host also simulates the AI bots.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { WebSocketServer } = require('ws');

// local secrets for development: KEY=value lines in .env (never committed). Render sets them in its dashboard instead.
try {
  for (const line of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch (e) { /* no .env file */ }
const payments = require('./payments');
const supabase = require('./supabase');
const ranked = require('./ranked');
const crypto = require('crypto');
const economy = require('./economy');
const { RaceGuard } = require('./raceguard');
const RULES = require('./js/rules');
const trackai = require('./trackai');
const metrics = require('./metrics');
const workforce = require('./workforce');
const lobbyBots = require('./lobbybots');
const profile = require('./profile');
const reports = require('./reports');
reports.watchServer();   // server errors are kept with the players' bug reports (docs/REPORTS.md)

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const MAX_PLAYERS = 8;
const MAX_TRACK = 5;   // highest index in PB.TRACKS (js/track.js)
const CHAR_IDS = ['nova', 'blaze', 'frost', 'leaf', 'ruby', 'dusk', 'sky', 'sunny'];
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json; charset=utf-8', '.glb': 'model/gltf-binary' };
const PUBLIC = new Set(['index.html', 'css', 'js', 'icons', 'models', 'manifest.webmanifest', 'sw.js']);

// ---------- static files ----------
const server = http.createServer((req, res) => {
  let url;
  try { url = decodeURIComponent(req.url.split('?')[0]); }
  catch (e) { res.writeHead(400); res.end('Bad request'); return; }   // e.g. "/%": must not take the server down
  if (url.startsWith('/api/ranked/')) { ranked.handle(req, res, url); return; }
  if (url === '/api/profile' || url.startsWith('/api/profile/')) { profile.handle(req, res, url); return; }   // racer name, country (profile.js)
  if (/^\/api\/(save|shop|pass|race)(\/|$)/.test(url)) { economy.handle(req, res, url); return; }   // coins, skins, Pass
  if (url.startsWith('/api/track/')) { trackai.handle(req, res, url); return; }   // AI Track Designer (trackai.js)
  if (url === '/api/report') { reports.handle(req, res); return; }   // bug reports and errors from the game (reports.js)
  if (url === '/metrics' || url === '/api/event' || url === '/api/metrics' || url === '/api/reports') { metrics.handle(req, res, url); return; }   // playtest numbers (docs/METRICS.md)
  if (url.startsWith('/api/workforce/')) { workforce.handle(req, res, url); return; }   // docs/WORKFORCE.md
  if (url.startsWith('/api/')) { payments.handle(req, res, url); return; }
  const rel = path.normalize(url === '/' ? 'index.html' : url.replace(/^\/+/, ''));
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT) || !PUBLIC.has(rel.split(path.sep)[0])) { res.writeHead(404); res.end('Not found'); return; }
  // list of Blender character models, so the game only requests files that exist
  if (rel === path.join('models', 'index.json')) {
    fs.readdir(path.join(ROOT, 'models'), (err, names) => {
      res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-cache' });
      res.end(JSON.stringify((names || []).filter(n => n.endsWith('.glb') || n.endsWith('-blink.png'))));   // + hand-drawn closed eyes
    });
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

// ---------- rooms ----------
const rooms = new Map();   // code -> room
let nextId = 1;

function makeCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c;
  do { c = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join(''); } while (rooms.has(c));
  return c;
}
const send = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };
// everyone in a room: the racers (room.players) and those who only watch (room.watchers, "Observe").
// A watcher takes no place on the grid; the room's host may be one, and still drives the bots.
const MAX_WATCHERS = 8;
const members = room => room.players.concat(room.watchers || []);
const watching = (room, ws) => (room.watchers || []).some(p => p.ws === ws);
function broadcast(room, msg, except) {
  const s = JSON.stringify(msg);
  for (const p of members(room)) if (p.ws !== except && p.ws.readyState === 1) p.ws.send(s);
}
// addresses friends on the same Wi-Fi/LAN can open
const LAN = Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => `${a.address}:${PORT}`);

function roomInfo(room) {
  return { t: 'room', code: room.code, host: room.host, racing: room.racing, track: room.track, diff: room.diff, items: room.items !== false, lan: LAN,
    mode: room.mode || null, watchers: (room.watchers || []).map(p => ({ id: p.id, name: p.name })),
    players: room.players.map(p => ({ id: p.id, name: p.name, char: p.char, skin: p.skin, outfit: p.outfit || '', ml: p.ml || 0, tune: room.ranked ? null : p.tune || null }))
      .concat((room.fakes || []).map(f => ({ id: f.id, name: f.name, char: f.char, skin: f.skin, outfit: f.outfit || '', tune: null }))) };
}
// the rooms anyone may join from the room list: waiting for friends, not private, not Ranked
function roomList() {
  // a full room stays listed: it can still be watched
  return [...rooms.values()].filter(r => r.public && !r.ranked).slice(0, 30).map(r => {
    const host = members(r).find(p => p.id === r.host), w = (r.watchers || []).length;
    return { code: r.code, name: host ? host.name : '', n: r.players.length + (r.fakes ? r.fakes.length : 0), track: r.track, racing: r.racing,
      w, watch: w < MAX_WATCHERS };
  });
}
function cleanName(n) { return String(n || '').replace(/[<>&"]/g, '').trim().slice(0, 14) || 'Player'; }
function cleanChar(c) { return CHAR_IDS.includes(c) ? c : CHAR_IDS[0]; }
// ---------- stat tuning ----------
// Each racer has a fixed budget: the sum of their own stats. A player may move points between speed / accel / handling,
// each staying 1..5 and at most TUNE_SPAN from the racer's own value (the same rules as js/game.js). The racers' own stats
// are read from js/chibi.js, so there is one list to keep up to date.
const TUNE_SPAN = 2, STAT_KEYS = ['speed', 'accel', 'handling'];
const CHAR_STATS = {};
try {
  const src = fs.readFileSync(path.join(ROOT, 'js', 'chibi.js'), 'utf8');
  for (const m of src.matchAll(/\{ id: '(\w+)'[^\n]*\n(?:[^\n]*\n)*?[^\n]*stats: \{ speed: (\d), accel: (\d), handling: (\d) \}/g))
    CHAR_STATS[m[1]] = { speed: +m[2], accel: +m[3], handling: +m[4] };
} catch (e) { console.error('[tune] could not read js/chibi.js', e); }
if (CHAR_IDS.some(id => !CHAR_STATS[id])) console.warn('[tune] stats missing for', CHAR_IDS.filter(id => !CHAR_STATS[id]).join(', '), '- their tuning is refused');
// the tuning a player may race with, or null (the racer's own stats) when there is none or it breaks the rules
function cleanTune(char, t) {
  const base = CHAR_STATS[char];
  if (!base || !t || typeof t !== 'object') return null;
  const s = {}; let sum = 0, baseSum = 0;
  for (const k of STAT_KEYS) {
    const v = t[k];
    if (!Number.isInteger(v) || v < Math.max(1, base[k] - TUNE_SPAN) || v > Math.min(5, base[k] + TUNE_SPAN)) return null;
    s[k] = v; sum += v; baseSum += base[k];
  }
  if (sum > baseSum || STAT_KEYS.every(k => s[k] === base[k])) return null;
  return s;
}
// the skin others see: a signed-in player only shows skins their account owns (server save, economy.js).
// Guests keep their coins in the browser, so they may show coin-shop skins but not Pass, Pack or 💎 skins.
async function mayWear(ws, k) {
  if (!ws.user) return RULES.coinSkin(k.id);
  if (!ws.owned || !ws.owned.has(k.id)) {   // bought since we last looked?
    try { ws.owned = await economy.ownedSkins(ws.user.id); } catch (e) { console.warn('[skin]', e.message); }
  }
  if (!ws.owned) return RULES.coinSkin(k.id);   // account saves unreachable: as for a guest
  return ws.owned.has(k.id);
}
async function cleanSkin(ws, s) {
  const k = RULES.skin(s);
  return k && k.id !== 'default' && await mayWear(ws, k) ? k.id : 'default';
}
// the outfit of a player's character, by the same rules; '' = the character's own clothes
async function cleanOutfit(ws, char, id) {
  const o = RULES.outfit(id);
  return o && o.char === char && await mayWear(ws, o) ? o.id : '';
}

// the mastery level others see with a player's character: from their account, so guests (saved in the browser) show none
async function masteryOf(ws, char) {
  if (!ws.user || !economy.enabled) return 0;
  try { return await economy.masteryLevel(ws.user.id, char); } catch (e) { console.warn('[mastery]', e.message); return 0; }
}

// a player joining or creating a room; a tuning that breaks the rules is dropped and the player told
async function newPlayer(ws, m) {
  const char = cleanChar(m.char), tune = cleanTune(char, m.tune);
  if (m.tune && !tune) send(ws, { t: 'tuneRefused' });
  return { id: ws.id, ws, name: cleanName(m.name), char, skin: await cleanSkin(ws, m.skin), outfit: await cleanOutfit(ws, char, m.outfit), tune, ml: await masteryOf(ws, char), mf: m.mf === true };
}

function leave(ws) {
  const room = ws.room;
  if (!room) return;
  ws.room = null;
  room.players = room.players.filter(p => p.ws !== ws);
  if (room.watchers) room.watchers = room.watchers.filter(p => p.ws !== ws);
  if (room.ranked && room.ranked.players[ws.id]) {   // leaving a ranked race counts as not finishing
    const p = room.ranked.players[ws.id];
    if (!p.finished && !p.out) p.out = 'left';
    checkRanked(room);
  }
  const left = members(room);
  if (!left.length) { rooms.delete(room.code); return; }
  if (room.host === ws.id) room.host = left[0].id;   // host migration: a racer if there is one, else a watcher
  broadcast(room, { t: 'left', id: ws.id, host: room.host });
  broadcast(room, roomInfo(room));
}

// humans + bots up to 8, shuffled starting grid; bots take characters nobody picked first
function startRace(room) {
  room.racing = true;
  room.raceId = crypto.randomUUID();   // this race's rewards are paid once per player under this id (economy.js)
  // Ranked races use every racer's own stats; other rooms race with the tuning each player sent (already checked)
  const grid = room.players.map(p => ({ id: p.id, name: p.name, char: p.char, skin: p.skin, outfit: p.outfit || '', ml: p.ml || 0, mf: !!p.mf, tier: p.tier, bot: false, tune: room.ranked ? null : p.tune || null }));
  // a room's lobby bots race under their own names, and more like them fill the grid (lobbybots.js); Ranked bots stay plain
  if (room.fakes) grid.push(...lobbyBots.grid(room, room.players, CHAR_IDS));
  const free = CHAR_IDS.filter(c => !grid.some(g => g.char === c));
  let b = 0;
  while (grid.length < MAX_PLAYERS) {
    const c = free.length ? free.splice(Math.floor(Math.random() * free.length), 1)[0] : CHAR_IDS[Math.floor(Math.random() * CHAR_IDS.length)];
    grid.push({ id: 'bot' + b++, name: null, char: c, bot: true });
  }
  for (let i = grid.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [grid[i], grid[j]] = [grid[j], grid[i]]; }
  // the server checks every racer's reports against the road and their own top speed (raceguard.js)
  const startAt = Date.now() + RULES.COUNTDOWN_MS;
  room.guard = new RaceGuard(room.track, grid.map(g => ({ id: g.id, stats: g.tune || CHAR_STATS[g.char] || { speed: 5 } })), startAt);
  if (room.ranked) room.ranked.start = startAt;
  for (const p of members(room)) { p.raceChar = p.char; p.ws.raceStats = null; p.ws.events = {}; }
  room.startAt = startAt;
  room.startMsg = { t: 'start', race: room.raceId, track: room.track, diff: room.diff, items: room.items !== false, grid, host: room.host, ranked: !!room.ranked };
  broadcast(room, room.startMsg);
  broadcast(room, roomInfo(room));
}
// a watcher who comes in while the race is on gets its start with the time already raced (negative: still counting down).
// Racers whose player has left since are bots by now.
function sendRace(room, ws) {
  if (!room.racing || !room.startMsg) return;
  const grid = room.startMsg.grid.map(e => (e.bot || room.players.some(p => p.id === e.id) ? e : Object.assign({}, e, { bot: true })));
  send(ws, Object.assign({}, room.startMsg, { grid, host: room.host, elapsed: (Date.now() - room.startAt) / 1000 }));
}

// the racers a socket may report: its own, and the host also the bots and players who left mid-race (the host drives them)
function mayReport(room, ws, id) {
  if (id === ws.id) return !watching(room, ws);
  return room.host === ws.id && (/^bot\d+$/.test(id) || (!room.ranked && !room.players.some(p => p.id === id)));
}

// a racer the server caught breaking the rules: no rewards, their reports aren't passed on, Ranked counts them last
function onFlagged(room, id, why) {
  const p = room.players.find(q => q.id === id), user = p && p.ws.user;
  console.warn(`[guard] ${room.code} ${p ? p.name : id}: ${why}`);
  if (p) send(p.ws, { t: 'flagged', why });
  if (supabase.enabled && p) {
    supabase.db('race_flags', { method: 'POST', body: JSON.stringify({ user_id: user ? user.id : null, name: p.name, track: room.track, ranked: !!room.ranked, why }) })
      .catch(e => console.warn('[guard] log', e.message));
  }
  if (room.ranked && room.ranked.players[id]) {
    const rp = room.ranked.players[id];
    if (!rp.finished && !rp.out) { rp.out = 'invalid'; checkRanked(room); }
  }
}
// a signed-in player the server watched finish properly earns coins and Pass XP on their account (economy.js)
function onFinished(room, id) {
  const p = room.players.find(q => q.id === id);
  if (!p || !p.ws.user || !economy.enabled) return;
  const ws = p.ws, place = room.guard.place(id), race = room.raceId;
  economy.grantOnline(ws.user.id, { id: race, place, diff: room.diff, stats: ws.raceStats, char: p.raceChar })
    .then(r => {
      const got = r.reward && r.reward.mastery;
      if (got && got.after > got.before && p.char === got.char && ws.room === room) { p.ml = got.after; broadcast(room, roomInfo(room)); }
      send(ws, Object.assign({ t: 'reward', race, place }, r));
    })
    .catch(e => { console.error('[economy] online reward', e); send(ws, { t: 'reward', race, error: true }); });
}

// ---------- ranked ----------
// Signed-in players queue; once two or more have waited QUEUE_WAIT_MS (or the grid is full) they race, bots fill
// the rest. The server watches each player's own laps and decides the finishing order; ranked.js turns it into RP.
const LAPS = 3;                  // as in js/game.js
const MIN_LAP_MS = 15000;        // no real lap is faster than this
const QUEUE_WAIT_MS = 20000;
const FINISH_GRACE_MS = 90000;   // after the first player finishes, the rest have this long
const RACE_MAX_MS = 8 * 60000;
const queue = [];                // { ws, user, icon, name, share, char, skin, since }

function sendQueue() {
  const wait = queue.length ? Math.max(0, Math.ceil((queue[0].since + QUEUE_WAIT_MS - Date.now()) / 1000)) : 0;
  for (const q of queue) send(q.ws, { t: 'queue', n: queue.length, wait });
}
function unqueue(ws) {
  const i = queue.findIndex(q => q.ws === ws);
  if (i >= 0) { queue.splice(i, 1); sendQueue(); }
}
const inRankedRace = userId => [...rooms.values()].some(r => r.ranked && !r.ranked.done &&
  Object.values(r.ranked.players).some(p => p.userId === userId && !p.finished && !p.out));

function startRanked(entries) {
  const room = { code: makeCode(), host: entries[0].ws.id, players: [], racing: false, diff: 1,
    track: Math.floor(Math.random() * (MAX_TRACK + 1)), ranked: null };
  rooms.set(room.code, room);
  for (const q of entries) {
    room.players.push({ id: q.ws.id, ws: q.ws, name: q.name, char: q.char, skin: q.skin, outfit: q.outfit, ml: q.ml, mf: q.mf, tier: q.icon });
    q.ws.room = room;
    send(q.ws, { t: 'welcome', you: q.ws.id });
  }
  room.ranked = { firstFinish: 0, done: false, humans: entries.length, season: RULES.SEASON.id,
    players: Object.fromEntries(entries.map(q => [q.ws.id, { ws: q.ws, userId: q.user.id, name: q.name, share: q.share, lap: 0, lapAt: 0, finished: false, out: null }])) };
  for (const q of entries) q.ws.user = q.user;   // signed in: rewards go to this account
  broadcast(room, roomInfo(room));
  startRace(room);
}

// a player's own racer state (relayed ~15x a second): laps must come one at a time and take a believable time
function watchRanked(room, ws, m) {
  const rk = room.ranked, p = rk.players[ws.id];
  if (rk.done || !p || p.finished || p.out) return;
  const me = (m.r || []).find(r => r && r.id === ws.id);
  if (!me) return;
  const now = Date.now(), lap = me.l | 0;
  if (lap > p.lap) {
    const tooSoon = p.lap >= 1 ? now - p.lapAt < MIN_LAP_MS : now < rk.start;
    if (lap !== p.lap + 1 || tooSoon) {
      p.out = 'invalid';
      console.warn(`[ranked] ${room.code}: ${p.name} reported lap ${lap} after lap ${p.lap} (${now - p.lapAt} ms): not counted`);
      checkRanked(room);
      return;
    }
    p.lap = lap; p.lapAt = now;
  }
  if (me.f && p.lap > LAPS && !room.guard.flagged(ws.id)) {
    p.finished = true; p.at = now;
    if (!rk.firstFinish) rk.firstFinish = now;
    checkRanked(room);
  }
}

// once nobody is still racing: finishers in finishing order, then the rest by laps done; save RP and tell everyone
function checkRanked(room) {
  const rk = room.ranked;
  if (!rk || rk.done) return;
  const now = Date.now(), ps = Object.values(rk.players);
  if ((rk.firstFinish && now - rk.firstFinish > FINISH_GRACE_MS) || now - rk.start > RACE_MAX_MS) {
    ps.forEach(p => { if (!p.finished && !p.out) p.out = 'timeout'; });
  }
  if (ps.some(p => !p.finished && !p.out)) return;
  rk.done = true;
  const order = ps.filter(p => p.finished).sort((a, b) => a.at - b.at)
    .concat(ps.filter(p => !p.finished).sort((a, b) => b.lap - a.lap || a.lapAt - b.lapAt));
  const results = order.map((p, i) => ({ userId: p.userId, name: p.name, share: p.share, place: i + 1, humans: rk.humans, reason: p.out }));
  ranked.saveRace(results, rk.season).then(out => {
    order.forEach((p, i) => { if (p.ws.room === room) send(p.ws, Object.assign({ t: 'rankedResult', place: i + 1, humans: rk.humans, out: p.out }, out[p.userId])); });
  }).catch(e => {
    console.error('[ranked] save', e);
    for (const p of ps) if (p.ws.room === room) send(p.ws, { t: 'rankedResult', error: true });
  });
}

setInterval(() => {
  for (const room of rooms.values()) if (room.ranked) checkRanked(room);
  if (queue.length >= 2 && (queue.length >= MAX_PLAYERS || Date.now() - queue[0].since >= QUEUE_WAIT_MS)) startRanked(queue.splice(0, MAX_PLAYERS));
  sendQueue();
}, 1000);

const wss = new WebSocketServer({ server, maxPayload: 64 * 1024 });
wss.on('connection', ws => {
  ws.id = 'p' + nextId++;
  ws.room = null;
  // one message at a time per socket, in order: some need a database lookup first (sign-in, owned skins)
  ws.chain = Promise.resolve();
  ws.on('message', raw => {
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    ws.chain = ws.chain.then(() => onMessage(ws, m)).catch(e => console.error('[ws]', m.t, e));
  });
  ws.on('close', () => { unqueue(ws); leave(ws); });
  // a broken or oversized message: ws closes that socket itself; without a listener the error would end the process
  ws.on('error', e => console.warn('[ws] socket error', e.message));
});

// how often a racer may use an item / an ultimate (ms); faster than this is not something the game can do
const EVENT_GAP = { item: 500, ult: 5000 };
const GUARD_LOG = !!process.env.GUARD_LOG;   // GUARD_LOG=1: also log every finish the race checker accepts

async function onMessage(ws, m) {
  const room = ws.room;
  switch (m.t) {
    // the signed-in player behind this socket (rewards for online races, owned skins); token null = signed out
    case 'hello': {
      const user = m.token && supabase.enabled ? await supabase.userFromToken(String(m.token)) : null;
      if (!(ws.user && user && ws.user.id === user.id)) ws.owned = null;
      ws.user = user;
      if (user && economy.enabled) ws.owned = await economy.ownedSkins(user.id).catch(() => null);
      send(ws, { t: 'hello', signedIn: !!user });
      break;
    }
    case 'create': {
      const player = await newPlayer(ws, m);
      unqueue(ws);
      leave(ws);
      // mode 'bots': a private room that bots fill at once; 'friends': listed in the room list, bots come in slowly
      const r = { code: makeCode(), host: ws.id, players: [], racing: false, track: 0, diff: 1 };
      if (m.mode === 'bots' || m.mode === 'friends') {
        lobbyBots.init(r, m.mode, Date.now());
        r.public = r.mode === 'friends' && m.public !== false;
      }
      rooms.set(r.code, r);
      r.players.push(player);
      ws.room = r;
      send(ws, { t: 'welcome', you: ws.id });
      send(ws, roomInfo(r));
      break;
    }
    case 'join': {
      const code = String(m.code || '').toUpperCase();
      const player = await newPlayer(ws, m);
      const r = rooms.get(code);
      if (!r || r.ranked) { send(ws, { t: 'error', msg: 'ไม่พบห้องนี้' }); return; }
      const watch = m.watch === true, seats = (r.watchers || []).length < MAX_WATCHERS;
      if (watch && !seats) { send(ws, { t: 'error', msg: `ที่นั่งผู้ชมเต็มแล้ว (${MAX_WATCHERS} คน)` }); return; }
      // no place in the race: the player is offered a seat to watch instead (watch: the room's code)
      if (!watch && r.players.length >= MAX_PLAYERS) { send(ws, { t: 'error', msg: 'ห้องเต็มแล้ว (8 คน)', watch: seats ? r.code : undefined }); return; }
      if (!watch && r.racing) { send(ws, { t: 'error', msg: 'ห้องนี้กำลังแข่งอยู่ รอจบรอบก่อน', watch: seats ? r.code : undefined }); return; }
      unqueue(ws);
      leave(ws);
      if (!rooms.has(r.code)) { send(ws, { t: 'error', msg: 'ไม่พบห้องนี้' }); return; }   // it closed while we waited
      if (watch) (r.watchers || (r.watchers = [])).push(player);
      else {
        lobbyBots.makeSpace(r);   // a lobby bot gives up its place to a real player
        r.players.push(player);
      }
      ws.room = r;
      send(ws, { t: 'welcome', you: ws.id });
      broadcast(r, roomInfo(r));
      if (watch) sendRace(r, ws);
      break;
    }
    // Observe: between races a member of the room may stop racing and only watch, or take a place again.
    // While a race is on, a watcher back in the lobby asks for it again this way.
    case 'watch': {
      if (!room || room.ranked) return;
      const isWatching = watching(room, ws);
      if (room.racing) { if (isWatching && m.on === true) sendRace(room, ws); return; }
      if ((m.on === true) === isWatching) return;
      const from = isWatching ? room.watchers : room.players, me = from.find(p => p.ws === ws);
      if (!me) return;
      if (isWatching && room.players.length >= MAX_PLAYERS) { send(ws, { t: 'error', msg: 'ห้องเต็มแล้ว (8 คน)' }); return; }
      if (!isWatching && (room.watchers || []).length >= MAX_WATCHERS) { send(ws, { t: 'error', msg: `ที่นั่งผู้ชมเต็มแล้ว (${MAX_WATCHERS} คน)` }); return; }
      if (isWatching) { room.watchers = from.filter(p => p !== me); lobbyBots.makeSpace(room); room.players.push(me); }
      else { room.players = from.filter(p => p !== me); (room.watchers || (room.watchers = [])).push(me); }
      broadcast(room, roomInfo(room));
      break;
    }
    case 'setChar': {
      if (!room || room.ranked) return;
      const char = cleanChar(m.char);
      const [skin, ml, outfit] = await Promise.all([cleanSkin(ws, m.skin), masteryOf(ws, char), cleanOutfit(ws, char, m.outfit)]);
      const p = members(room).find(q => q.ws === ws);
      if (!p || ws.room !== room) return;
      p.char = char; p.ml = ml; p.mf = m.mf === true;
      p.skin = skin; p.outfit = outfit;
      p.tune = cleanTune(p.char, m.tune);
      if (m.tune && !p.tune) send(ws, { t: 'tuneRefused' });
      broadcast(room, roomInfo(room));
      break;
    }
    case 'settings': {
      if (!room || room.ranked || room.host !== ws.id) return;
      room.track = Math.max(0, Math.min(MAX_TRACK, m.track | 0));
      room.diff = Math.max(0, Math.min(2, m.diff | 0));
      if (m.items !== undefined) room.items = !!m.items;   // ranked rooms never get here: items stay on
      broadcast(room, roomInfo(room));
      break;
    }
    case 'start': {
      if (!room || room.ranked || room.host !== ws.id || room.racing) return;
      startRace(room);
      break;
    }
    case 'end': {   // host returns everyone to the lobby
      if (!room || room.ranked || room.host !== ws.id) return;
      room.racing = false;
      lobbyBots.afterRace(room, Date.now());
      broadcast(room, { t: 'lobby' });
      broadcast(room, roomInfo(room));
      break;
    }
    case 'state': {
      if (!room || !room.racing || !room.guard) return;
      // only racers this socket drives, each checked against the road and its top speed; flagged racers are dropped
      const now = Date.now(), list = [];
      for (const r of Array.isArray(m.r) ? m.r : []) {
        if (!r || typeof r.id !== 'string' || !mayReport(room, ws, r.id)) continue;
        const v = room.guard.check(r, now);
        if (v.flagged) onFlagged(room, r.id, v.flagged);
        if (v.drop) continue;
        list.push(r);
        if (v.finished) {
          if (GUARD_LOG) console.log(`[guard] ${room.code} ${r.id} finished, place ${room.guard.place(r.id)}, average ${v.ratio.toFixed(2)}x top speed`);
          onFinished(room, r.id);
        }
      }
      if (room.ranked) watchRanked(room, ws, { r: list });
      if (list.length) broadcast(room, { t: 'state', r: list, from: ws.id }, ws);
      break;
    }
    // this player's race stats (boosts, drifts, items...) for daily missions, sent when they cross the finish line
    case 'stats':
      if (room && room.racing) ws.raceStats = RULES.cleanStats(m.stats);
      break;
    case 'event': {
      if (!room || !room.racing || !room.guard) return;
      if (watching(room, ws) && room.host !== ws.id) return;   // a watcher changes nothing in the race, unless driving the bots
      // items and ultimates only for racers this socket drives, not flagged, and no faster than the game allows
      if (m.r !== undefined) {
        if (typeof m.r !== 'string' || !mayReport(room, ws, m.r) || room.guard.flagged(m.r)) return;
        const gap = EVENT_GAP[m.e];
        if (gap) {
          const ev = ws.events || (ws.events = {}), key = m.e + ':' + m.r, now = Date.now();
          if (ev[key] && now - ev[key] < gap) return;
          ev[key] = now;
        }
      }
      m.from = ws.id; broadcast(room, m, ws);
      break;
    }
    case 'rankedQueue': {
      if (!ranked.enabled) { send(ws, { t: 'error', msg: 'Ranked ยังไม่เปิดบนเซิร์ฟเวอร์นี้' }); return; }
      if (ranked.seasonOver()) { send(ws, { t: 'error', msg: `Ranked ซีซัน ${RULES.SEASON.id} จบแล้ว รอซีซันใหม่` }); return; }
      const req = ws.queueReq = (ws.queueReq || 0) + 1;   // a later leaveQueue cancels this request
      // not awaited: a leaveQueue sent meanwhile must still be handled
      supabase.userFromToken(String(m.token || '')).then(async user => {
        if (req !== ws.queueReq || ws.readyState !== 1) return;
        if (!user) { send(ws, { t: 'error', msg: 'กรุณาเข้าสู่ระบบใหม่อีกครั้ง' }); return; }
        if (inRankedRace(user.id)) { send(ws, { t: 'error', msg: 'บัญชีนี้กำลังแข่ง Ranked อยู่ในอีกหน้าจอ' }); return; }
        if (!(ws.user && ws.user.id === user.id)) ws.owned = null;
        ws.user = user;
        // the leaderboard name is the player's profile name when they have one (profile.js)
        const char = cleanChar(m.char);
        const [icon, skin, prof, ml, outfit] = await Promise.all([ranked.iconOf(user.id), cleanSkin(ws, m.skin), profile.nameOf(user.id), masteryOf(ws, char), cleanOutfit(ws, char, m.outfit)]);
        if (req !== ws.queueReq || ws.readyState !== 1) return;
        leave(ws);
        // one queue spot per account: a second tab takes over from the first
        for (const q of queue.filter(q => q.user.id === user.id && q.ws !== ws)) { unqueue(q.ws); send(q.ws, { t: 'queue', n: 0, replaced: true }); }
        unqueue(ws);
        // share: the player ticked "show my name in the game's posts" (off unless they said yes)
        queue.push({ ws, user, icon, name: cleanName(prof ? prof.name : m.name), share: m.share === true, char, ml, mf: m.mf === true, skin, outfit, since: Date.now() });
        sendQueue();
      }).catch(e => { console.error('[ranked] queue', e); send(ws, { t: 'error', msg: 'เข้าคิวไม่สำเร็จ ลองใหม่อีกครั้ง' }); });
      break;
    }
    case 'leaveQueue':
      ws.queueReq = (ws.queueReq || 0) + 1;
      unqueue(ws);
      break;
    case 'leave':
      leave(ws);
      break;
    case 'list':   // the room list (lobby screen)
      send(ws, { t: 'rooms', rooms: roomList() });
      break;
  }
}

// lobby bots come in and leave (lobbybots.js)
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) if (lobbyBots.tick(room, now, CHAR_IDS)) broadcast(room, roomInfo(room));
}, 250);

// Render stops the server with SIGTERM on every deploy and when the free plan puts it to sleep. Rooms, the Ranked
// queue and races in progress live only in this process, so they end here: tell every player before closing.
// A Ranked race that has not finished saves no RP (results are only saved once everyone is done).
let stopping = false;
function shutdown(sig) {
  if (stopping) return;
  stopping = true;
  const live = [...rooms.values()].filter(r => r.ranked && !r.ranked.done).length;
  console.log(`[server] ${sig}: closing ${rooms.size} rooms (${live} unfinished Ranked races, no RP saved), ${queue.length} in the Ranked queue`);
  for (const ws of wss.clients) send(ws, { t: 'serverRestart' });
  setTimeout(() => {
    for (const ws of wss.clients) ws.close(1012, 'server restart');
    // rewards and RP of races that did finish are still written, for up to 8 s
    const closed = new Promise(ok => { server.close(ok); setTimeout(ok, 3000); });
    Promise.all([closed, economy.settled(), ranked.settled()]).then(() => process.exit(0));
    setTimeout(() => process.exit(0), 8000).unref();
  }, 500);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

server.listen(PORT, () => {
  console.log(`Power Booster GP server running (accounts/Ranked ${supabase.enabled ? 'on' : 'off'}, payments ${payments.enabled ? 'on' : 'off'}: see docs/PAYMENTS.md)`);
  console.log(`  This computer:  http://localhost:${PORT}`);
  for (const a of LAN) console.log(`  Same Wi-Fi/LAN: http://${a}`);
});
