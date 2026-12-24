// Ranked: rank points (RP) per player and season, saved in Supabase. The game server (server.js) runs the queue,
// watches each race and decides the finishing order; this file turns that order into RP and serves the leaderboard.
const sb = require('./supabase');
const { json, userFrom } = require('./payments');
const profile = require('./profile');
const R = require('./js/rules');

// Ranked seasons are the Season Pass seasons (R.SEASONS in js/rules.js): the next one opens by itself with everyone at 0 RP.
// After the last season in that list the queue is closed until another is added; races already started still count.
const seasonOver = (now = Date.now()) => now > R.seasonAt(now).end;
const TIERS = [
  { id: 'bronze', name: 'บรอนซ์', icon: '🥉', min: 0 },
  { id: 'silver', name: 'ซิลเวอร์', icon: '🥈', min: 300 },
  { id: 'gold', name: 'โกลด์', icon: '🥇', min: 700 },
  { id: 'platinum', name: 'แพลทินัม', icon: '💠', min: 1200 },
  { id: 'diamond', name: 'ไดมอนด์', icon: '💎', min: 1800 },
  { id: 'champion', name: 'แชมป์', icon: '👑', min: 2600 },
];
const tierOf = rp => TIERS.filter(t => rp >= t.min).pop();

// RP for finishing `place` (1 = best) among `humans` real players; bots don't count.
// The winner gets +30 and last place -15, scaled up a little with more players. Bronze never loses RP.
function rpDelta(place, humans, rp) {
  const score = (humans - place) / (humans - 1);
  let d = Math.round((-15 + 45 * score) * Math.min(1.5, 0.7 + 0.1 * humans));
  if (d < 0 && rp < TIERS[1].min) d = 0;
  return d;
}

// RP won by 1st and lost by last place for each number of real players, for the rules shown in the game
const RP_TABLE = [2, 3, 4, 5, 6, 7, 8].map(n => ({ humans: n, first: rpDelta(1, n, 9999), last: rpDelta(n, n, 9999) }));

// share_post: the player agreed that the game may show their leaderboard name in its social media posts
// (scripts/workforce-event.js). Databases set up before the column existed are read without it (nobody agreed).
const COLS = 'name,rp,wins,races';
let shareCol = true;
async function select(query) {
  if (shareCol) {
    try { return await sb.rows(query.replace('select=' + COLS, 'select=' + COLS + ',share_post')); }
    catch (e) {
      if (!/share_post/.test(e.message)) throw e;
      shareCol = false;
      console.warn('[ranked] column ranked.share_post is missing: run supabase/schema.sql again. Names stay out of posts until then.');
    }
  }
  return sb.rows(query);
}
async function rowOf(userId, season = R.SEASON.id) {
  return (await select(`ranked?user_id=eq.${encodeURIComponent(userId)}&season=eq.${season}&select=${COLS}`))[0] || null;
}
// prof: the player's profile ({ name, country }, profile.js); its name wins over the one saved with the last race
const publicRow = (r, prof) => ({ name: (prof && prof.name) || r.name, country: (prof && prof.country) || null,
  rp: r.rp, wins: r.wins, races: r.races, tier: tierOf(r.rp).id, share: r.share_post === true });

// results: [{ userId, name, share, place, humans, reason }] for one race; returns { [userId]: { delta, rp, tier } }
// season: the one the race started in, which may have ended meanwhile
// a player whose row can't be saved, even after trying again, gets { error: true }; the others still get theirs
const writing = new Set();   // races being saved: the server waits for them before it stops
function saveRace(results, season) {
  const p = saveAll(results, season), q = p.catch(() => {}).then(() => writing.delete(q));
  writing.add(q);
  return p;
}
const settled = () => Promise.all([...writing]);
async function again(fn) {
  for (const wait of [500, 2000]) { try { return await fn(); } catch (e) { console.warn('[ranked] trying again:', e.message); await new Promise(ok => setTimeout(ok, wait)); } }
  return fn();
}
async function saveAll(results, season = R.SEASON.id) {
  const out = {};
  for (const x of results) {
    try { out[x.userId] = await saveOne(x, season); }
    catch (e) { console.error('[ranked] save', e); out[x.userId] = { error: true }; }
  }
  return out;
}
async function saveOne(x, season) {
    const row = (await again(() => rowOf(x.userId, season))) || { rp: 0, wins: 0, races: 0 };
    const delta = rpDelta(x.place, x.humans, row.rp);
    const rp = Math.max(0, row.rp + delta);
    const body = { user_id: x.userId, season, name: x.name, rp, wins: row.wins + (x.place === 1 ? 1 : 0),
      races: row.races + 1, updated_at: new Date().toISOString() };
    if (shareCol) body.share_post = x.share === true;
    // the new totals, not an addition, so writing them twice is harmless
    await again(() => sb.rows('ranked?on_conflict=user_id,season', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify(body) }));
    await sb.rows('ranked_results', { method: 'POST',
      body: JSON.stringify({ user_id: x.userId, season, place: x.place, humans: x.humans, rp_delta: delta, reason: x.reason || null }) })
      .catch(e => console.warn('[ranked] log', e.message));   // the RP is saved already
    return { delta, rp, tier: tierOf(rp).id };
}

// the tier icon shown next to a player's name in ranked races
async function iconOf(userId) {
  const row = await rowOf(userId);
  return tierOf(row ? row.rp : 0).icon;
}

async function route(req, res, url) {
  if (!sb.enabled) return json(res, 503, { error: 'accounts are not set up on this server' });
  if (url === '/api/ranked/leaderboard' && req.method === 'GET') {
    // ?season=1: a season that has ended (scripts/workforce-event.js ranked-season-end)
    const asked = R.seasonById(Number(new URL(req.url, 'http://x').searchParams.get('season')));
    const season = asked && asked.id <= R.SEASON.id ? asked : R.SEASON;
    const top = await select(`ranked?season=eq.${season.id}&races=gt.0&select=${COLS},user_id&order=rp.desc,wins.desc&limit=50`);
    const profs = await profile.lookup(top.map(r => r.user_id));   // user ids stay on the server
    return json(res, 200, { season: season.id, seasonName: season.name, seasonEnd: season.end, tiers: TIERS, rpTable: RP_TABLE, top: top.map(r => publicRow(r, profs[r.user_id])) });
  }
  if (url === '/api/ranked/me' && req.method === 'GET') {
    const user = await userFrom(req);
    if (!user) return json(res, 401, { error: 'not signed in' });
    const [row, profs] = await Promise.all([rowOf(user.id), profile.lookup([user.id])]);
    const prof = profs[user.id];
    return json(res, 200, { season: R.SEASON.id, me: row ? publicRow(row, prof)
      : { name: prof ? prof.name : null, country: prof ? prof.country : null, rp: 0, wins: 0, races: 0, tier: 'bronze', share: false } });
  }
  return json(res, 404, { error: 'not found' });
}

exports.handle = (req, res, url) => {
  route(req, res, url).catch(e => {
    console.error('[ranked]', e);
    if (!res.headersSent) json(res, 500, { error: 'server error' });
  });
};
Object.assign(exports, { enabled: sb.enabled, seasonOver, TIERS, RP_TABLE, tierOf, rpDelta, saveRace, iconOf });
