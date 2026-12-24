// Coins, skins and the Season Pass of signed-in players, kept on the server (Supabase table player_saves).
// The browser only shows this save and asks for changes; every change is checked here with the shared rules
// (js/rules.js), so editing the game in the browser can't add coins, skins or XP. Guests (not signed in) keep
// their save in the browser as before. Off until the Supabase keys are set (see docs/PAYMENTS.md).
const sb = require('./supabase');
const R = require('./js/rules');
const { json, userFrom, readBody } = require('./payments');

// a guest's progress may be brought into an account once, up to these amounts (a browser save can't be trusted further)
const IMPORT_MAX_COINS = 3000, IMPORT_MAX_XP = 3000, IMPORT_MAX_MASTERY = 600;   // mastery: up to level 4 per character
// races against bots happen in the browser, so the server can only rate-limit them
const SOLO_MIN_GAP_MS = 40000;          // no 3-lap race (or boss run) is shorter than this
const SOLO_DAY_COINS = 2000;            // coins from solo races per day (Thailand day)
const SOLO_DAY_RACES = 40;              // solo races per day that count for the Pass
const ONLINE_DAY_COINS = 4000;          // online races are checked by the server, but still capped

// Results already paid, newest last, kept in the save next to the day's counters: [[result id, reward], ...]. The game
// sends a result again when it got no answer (js/econ.js), and the same id is answered from here instead of paid twice.
const PAID_KEEP = 24;                   // more than the game ever keeps waiting (js/econ.js MAX)
const RETRY_MS = [1000, 4000, 15000, 30000];   // an online reward the database refused is tried again after these

const uidq = id => encodeURIComponent(id);
const today = () => R.dayKey();

// ---------- one player's save ----------
function freshRow(userId) {
  return { user_id: userId, coins: R.START_COINS, owned: [], skin: 'default', pass: R.passFresh(), granted: [], daily: {}, imported: false, version: 0 };
}
async function readRow(userId) {
  const [row] = await sb.rows(`player_saves?user_id=eq.${uidq(userId)}&select=*`);
  if (row) return row;
  const r = await sb.db('player_saves?on_conflict=user_id', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' },
    body: JSON.stringify(freshRow(userId)) });
  if (!r.ok) throw new Error(`supabase ${r.status} ${await r.text()}`);
  return (await sb.rows(`player_saves?user_id=eq.${uidq(userId)}&select=*`))[0];
}
// what the player owns outside player_saves: skins bought with gems (gem_ledger) and the real-money purchases
async function extrasOf(userId) {
  const [gems, purchases] = await Promise.all([
    sb.rows(`gem_ledger?user_id=eq.${uidq(userId)}&reason=like.buy:*&select=reason`),
    sb.rows(`purchases?user_id=eq.${uidq(userId)}&select=id,product&order=id`),
  ]);
  return { gemOwned: gems.map(g => g.reason.slice(4)), purchases };
}

// the working copy handed to a change: plain values, cleaned up
function stateOf(row, extras) {
  const has = season => extras.purchases.some(p => p.product === R.premiumProduct(season));
  const old = row.pass || {}, ended = R.passEnded(old, has(old.season));   // a new season began since the last visit
  const pass = R.passClean(old);
  if (ended) pass.last.prem = ended.premium;
  pass.premium = has(pass.season);
  const s = { coins: Math.max(0, row.coins | 0), owned: (row.owned || []).filter(id => R.cosmetic(id)), skin: row.skin || 'default',
    pass, granted: (row.granted || []).map(Number), daily: row.daily && row.daily.day === today() ? row.daily : Object.assign({ day: today() }, row.daily && row.daily.paid ? { paid: row.daily.paid } : {}),
    imported: !!row.imported, gemOwned: extras.gemOwned, newly: [], ended };
  if (ended) for (const rw of ended.rewards) grantTier(s, rw);   // rewards reached but not claimed aren't lost
  // real-money purchases not paid out yet: Starter Pack coins and skin (the Pass premium is read from the purchases above)
  for (const p of extras.purchases) {
    if (s.granted.includes(Number(p.id))) continue;
    s.granted.push(Number(p.id));
    const it = R.PRODUCT_ITEMS[p.product];
    if (!it) continue;
    if (it.passSeason) for (const rw of R.passLatePremium(s.pass, it.passSeason)) grantTier(s, rw);
    if (it.coins) s.coins += it.coins;
    if (it.skin && !s.owned.includes(it.skin)) { s.owned.push(it.skin); s.skin = it.skin; }
    s.newly.push(p.product);
  }
  return s;
}
const owns = (s, id) => id === 'default' || s.owned.includes(id) || s.gemOwned.includes(id);
// what the browser gets back
function snapshot(s) {
  return { coins: s.coins, owned: [...new Set(s.owned.concat(s.gemOwned))], skin: owns(s, s.skin) ? s.skin : 'default',
    pass: Object.assign({}, s.pass, { wear: Object.fromEntries(Object.entries(s.pass.wear).filter(e => owns(s, e[1]))) }), imported: s.imported, granted: s.newly,
    ended: s.ended ? { season: s.ended.season, tier: s.ended.tier, coins: s.ended.rewards.reduce((n, r) => n + (r.coins || 0), 0),
      skins: s.ended.rewards.filter(r => r.skin).map(r => r.skin) } : null };
}

// changes to one player's save run one at a time (one game server); the version column also refuses a write
// made from an older copy, should two servers ever share the database
const locks = new Map();
function withLock(userId, fn) {
  const prev = locks.get(userId) || Promise.resolve();
  const run = prev.then(fn, fn);
  const tail = run.catch(() => {});
  locks.set(userId, tail);
  tail.then(() => { if (locks.get(userId) === tail) locks.delete(userId); });
  return run;
}
// read the save, let `change` alter it (it may return extra data, or throw an ApiError), write it back if it changed
function update(userId, change, why) {
  return withLock(userId, async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const row = await readRow(userId);
      const s = stateOf(row, await extrasOf(userId));
      // purchases just paid out, or a new day's missions, are worth saving even when nothing else changes
      const dirty = !!s.ended | s.newly.length > 0 | R.passRefreshDay(s.pass) | (!!row.pass && row.pass.premium !== s.pass.premium);
      const canon = () => JSON.stringify([s.coins, s.owned, s.skin, s.pass, s.granted, s.daily, s.imported]);
      const before = canon(), coins0 = s.coins, xp0 = s.pass.xp;
      const extra = change ? await change(s) : undefined;
      if (!dirty && canon() === before) return { s, extra };
      const r = await sb.db(`player_saves?user_id=eq.${uidq(userId)}&version=eq.${row.version}`, { method: 'PATCH', headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ coins: s.coins, owned: s.owned, skin: s.skin, pass: s.pass, granted: s.granted, daily: s.daily,
          imported: s.imported, version: row.version + 1, updated_at: new Date().toISOString() }) });
      if (!r.ok) throw new Error(`supabase ${r.status} ${await r.text()}`);
      if (!(await r.json()).length) continue;   // someone else wrote first: start over from their copy
      if (why && (s.coins !== coins0 || s.pass.xp !== xp0)) {
        // a trail of where coins and XP came from, for checking reports of cheating (best effort)
        sb.db('econ_log', { method: 'POST', body: JSON.stringify({ user_id: userId, reason: why, coins: s.coins - coins0, xp: s.pass.xp - xp0 }) })
          .catch(e => console.warn('[economy] log', e.message));
      }
      return { s, extra };
    }
    throw new Error('save busy');
  });
}
class ApiError extends Error { constructor(status, msg, more) { super(msg); this.status = status; this.more = more; } }

// ---------- what changes a save ----------
function grantTier(s, rw) {
  if (rw.coins) s.coins += rw.coins;
  if (rw.skin && !s.owned.includes(rw.skin)) s.owned.push(rw.skin);
}
const resultId = v => (typeof v === 'string' && /^[\w-]{8,40}$/.test(v) ? v : null);
const paidReward = (s, id) => { const p = id && (s.daily.paid || []).find(x => x[0] === id); return p ? p[1] : null; };
// pays a result once: `pay` runs only the first time this id is seen (no id: an older cached game, paid as before)
function payOnce(s, id, pay) {
  const old = paidReward(s, id);
  if (old) return old;
  const reward = pay();
  if (id) s.daily.paid = (s.daily.paid || []).concat([[id, reward]]).slice(-PAID_KEEP);
  return reward;
}
// a finished race: coins for the place, Pass XP and missions. `online` races are the ones this server watched.
function raceReward(s, { place, diff, online, stats, char }) {
  const d = s.daily;
  const key = online ? 'onlineCoins' : 'soloCoins';
  const cap = online ? ONLINE_DAY_COINS : SOLO_DAY_COINS;
  let coins = Math.min(R.raceCoins(place, diff, online), Math.max(0, cap - (d[key] || 0)));
  let pass = { xp: 0, coins: 0, completed: [], tierBefore: R.tierOf(s.pass.xp), tierAfter: R.tierOf(s.pass.xp) };
  if (online || (d.soloRaces || 0) < SOLO_DAY_RACES) {
    pass = R.passRecordRace(s.pass, { place, online, stats, char });
    if (!online) d.soloRaces = (d.soloRaces || 0) + 1;
  }
  d[key] = (d[key] || 0) + coins;
  s.coins += coins + pass.coins;
  return { coins, xp: pass.xp, passCoins: pass.coins, completed: pass.completed, tierBefore: pass.tierBefore, tierAfter: pass.tierAfter,
    mastery: pass.mastery || null, capped: coins < R.raceCoins(place, diff, online) };
}

// called by server.js when it has watched a signed-in player finish an online race properly
// (nobody else will ask for this reward, so a database hiccup is retried here; `id`: the race, paid once per player)
exports.grantOnline = (userId, { id, place, diff, stats, char }) => track(retry(() =>
  update(userId, s => payOnce(s, resultId(id), () => raceReward(s, { place, diff, online: true, stats, char })), 'online')
    .then(({ s, extra }) => ({ reward: extra, save: snapshot(s) }))));
async function retry(fn) {
  for (let i = 0; ; i++) {
    try { return await fn(); }
    catch (e) {
      if (i >= RETRY_MS.length) throw e;
      console.warn('[economy] online reward, trying again:', e.message);
      await new Promise(ok => setTimeout(ok, RETRY_MS[i]));
    }
  }
}
// rewards still being written: the server waits for them before it stops (server.js shutdown)
const writing = new Set();
function track(p) { const q = p.catch(() => {}).then(() => writing.delete(q)); writing.add(q); return p; }
exports.settled = () => Promise.all([...writing]);
// the tutorial finished without skipping (profile.js has already made sure this account is paid only once)
exports.grantTutorial = userId =>
  update(userId, s => {
    const { coins, xp } = R.TUTORIAL_REWARD, tierBefore = R.tierOf(s.pass.xp);
    s.coins += coins;
    s.pass.xp = Math.min(R.MAX_XP, s.pass.xp + xp);
    return payOnce(s, 'tutorial', () => ({ coins, xp, tierBefore, tierAfter: R.tierOf(s.pass.xp) }));
  }, 'tutorial').then(({ s, extra }) => ({ reward: extra, save: snapshot(s) }));
// what a result already paid ({ reward, save }), or null
exports.paid = async (userId, id) => {
  const { s } = await update(userId, null), reward = paidReward(s, id);
  return reward && { reward, save: snapshot(s) };
};
// the skins a signed-in player may show to others online
exports.ownedSkins = async userId => {
  const { s } = await update(userId, null);
  return new Set(snapshot(s).owned.concat('default'));
};

// the player's mastery level with a character, for the title, frame and jet colour others see online
exports.masteryLevel = async (userId, char) => {
  const { s } = await update(userId, null);
  return R.masteryLevel(s.pass.mastery[char] || 0);
};

async function bodyOf(req) {
  try { return JSON.parse(await readBody(req) || '{}') || {}; } catch (e) { return {}; }
}
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);

async function route(req, res, url) {
  if (!sb.enabled) return json(res, 503, { error: 'accounts are not set up on this server' });
  const user = await userFrom(req);
  if (!user) return json(res, 401, { error: 'not signed in' });
  const id = user.id;
  const reply = ({ s, extra }) => json(res, 200, Object.assign({ save: snapshot(s) }, extra));

  if (url === '/api/save' && req.method === 'GET') return reply(await update(id, null));
  if (req.method !== 'POST') return json(res, 404, { error: 'not found' });
  const b = await bodyOf(req);

  // a guest's browser save, once per account, within limits
  if (url === '/api/save/import') {
    return reply(await update(id, s => {
      if (s.imported) throw new ApiError(409, 'already imported');
      s.imported = true;
      const coins = Number.isFinite(b.coins) ? Math.max(0, Math.min(IMPORT_MAX_COINS, Math.floor(b.coins))) : 0;
      s.coins = Math.max(s.coins, coins);
      for (const k of Array.isArray(b.owned) ? b.owned.slice(0, 40) : []) if (R.coinSkin(k) && !s.owned.includes(k)) s.owned.push(k);
      const p = R.passClean(b.pass);
      const xp = Math.min(IMPORT_MAX_XP, p.xp), tier = R.tierOf(xp);
      if (xp > s.pass.xp) {
        s.pass.xp = xp;
        // tiers already claimed in the browser stay claimed, so their rewards aren't paid twice
        for (const t of p.free) if (t <= tier && !s.pass.free.includes(t)) s.pass.free.push(t);
      }
      const w = R.wearClean(b.wear);
      for (const c in w) if (!s.pass.wear[c] && owns(s, w[c])) s.pass.wear[c] = w[c];
      const m = R.masteryClean(b.pass && b.pass.mastery, IMPORT_MAX_MASTERY);
      for (const c in m) s.pass.mastery[c] = Math.max(s.pass.mastery[c] || 0, m[c]);
      return { imported: true };
    }, 'import'));
  }

  if (url === '/api/shop/buy') {
    return reply(await update(id, s => {
      const k = R.cosmetic(b.id);
      if (!k || !R.coinSkin(k.id)) throw new ApiError(400, 'not for sale');
      if (owns(s, k.id)) throw new ApiError(409, 'already owned');
      if (s.coins < k.price) throw new ApiError(402, 'not enough coins');
      s.coins -= k.price; s.owned.push(k.id);
      if (k.char) s.pass.wear[k.char] = k.id; else s.skin = k.id;   // an outfit is worn by its own character
    }, 'buy:' + b.id));
  }
  if (url === '/api/shop/equip') {
    return reply(await update(id, s => {
      if (b.id === undefined && typeof b.char === 'string') { if (Object.prototype.hasOwnProperty.call(s.pass.wear, b.char)) delete s.pass.wear[b.char]; return; }   // back to its own clothes
      if (typeof b.id !== 'string' || !owns(s, b.id)) throw new ApiError(403, 'not owned');
      const o = R.outfit(b.id);
      if (o) s.pass.wear[o.char] = o.id; else s.skin = b.id;
    }));
  }

  // Season Pass tier rewards: one tier ({ tier, premium }) or everything claimable ({ all: true })
  if (url === '/api/pass/claim') {
    return reply(await update(id, s => {
      const got = [];
      const one = (t, pr) => { const rw = R.passClaim(s.pass, t, pr); if (rw) { grantTier(s, rw); got.push(rw); } };
      if (b.all) { for (let t = 1; t <= R.TIERS; t++) for (const pr of [false, true]) one(t, pr); }
      else { const t = int(b.tier, 1, R.TIERS); if (t) one(t, !!b.premium); }
      return { rewards: got };
    }, 'pass'));
  }

  // a race against bots (or a Boss Stage run) finished in the browser: rate-limited, and capped per day
  if (url === '/api/race/solo') {
    const place = int(b.place, 1, 8), diff = int(b.diff, 0, 2), rid = resultId(b.id);
    if (!place || diff === null) return json(res, 400, { error: 'bad result' });
    return reply(await update(id, s => {
      const d = s.daily, now = Date.now(), old = paidReward(s, rid);
      if (old) return { reward: old };   // sent again: the first answer got lost
      // results that waited in the game come in one after another, so it is told how long to wait
      if (d.soloAt && now - d.soloAt < SOLO_MIN_GAP_MS) throw new ApiError(429, 'too soon', { wait: SOLO_MIN_GAP_MS - (now - d.soloAt) });
      d.soloAt = now;
      if (b.boss) {   // the Boss Stage pays the winner's coins, no race XP, and counts for the daily Boss mission
        const coins = Math.min(R.raceCoins(1, diff, false), Math.max(0, SOLO_DAY_COINS - (d.soloCoins || 0)));
        const pass = R.passRecordBoss(s.pass);
        d.soloCoins = (d.soloCoins || 0) + coins; s.coins += coins + pass.coins;
        return { reward: payOnce(s, rid, () => ({ coins, xp: pass.xp, passCoins: pass.coins, completed: pass.completed, tierBefore: pass.tierBefore, tierAfter: pass.tierAfter,
          capped: coins < R.raceCoins(1, diff, false) })) };
      }
      return { reward: payOnce(s, rid, () => raceReward(s, { place, diff, online: false, stats: b.stats, char: b.char })) };
    }, b.boss ? 'boss' : 'solo'));
  }
  return json(res, 404, { error: 'not found' });
}

exports.handle = (req, res, url) => {
  route(req, res, url).catch(e => {
    if (e instanceof ApiError) return json(res, e.status, Object.assign({ error: e.message }, e.more));
    console.error('[economy]', e);
    if (!res.headersSent) json(res, 500, { error: 'server error' });
  });
};
exports.enabled = sb.enabled;
