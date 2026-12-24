// Player profiles: the racer name, starting racer and country a new player sets up (js/game.js
// onboarding), kept in Supabase table `profiles`. The Ranked leaderboard shows this name with the country's flag
// (ranked.js), and the profile row also remembers that the tutorial reward was paid (once per account).
// A database set up before the table existed answers 503 here, and the game keeps the profile in the browser instead
// until supabase/schema.sql is run again.
const sb = require('./supabase');
const R = require('./js/rules');
const economy = require('./economy');
const { json, userFrom, readBody } = require('./payments');

const CHAR_IDS = ['nova', 'blaze', 'frost', 'leaf', 'ruby', 'dusk', 'sky', 'sunny'];
const COLS = 'name,gender,country,char,tutorial_rewarded';
const uidq = id => encodeURIComponent(id);

class MissingTable extends Error {}
// is this database error "there is no profiles table"? (PostgREST answers 404 PGRST205 / 42P01)
const missing = e => /profiles/.test(e.message) && /(PGRST205|42P01|does not exist|schema cache)/.test(e.message);
async function rows(query, opts) {
  try { return await sb.rows(query, opts); }
  catch (e) { if (missing(e)) throw new MissingTable(e.message); throw e; }
}

// a profile as the browser sends it, cleaned; { error } if it can't be saved
function clean(b) {
  const name = R.cleanProfileName(b && b.name);
  if (!name) return { error: 'ชื่อต้องยาว 2-14 ตัวอักษร' };
  const country = R.country(b.country);
  if (!country) return { error: 'เลือกประเทศก่อน' };
  // gender is no longer asked (every racer is in one list); an older cached game may still send one
  const p = { name, country, char: CHAR_IDS.includes(b.char) ? b.char : null };
  if (R.GENDERS.includes(b.gender)) p.gender = b.gender;
  return p;
}

const view = p => (p ? { name: p.name, country: p.country, char: p.char, tutorialRewarded: !!p.tutorial_rewarded } : null);

async function get(userId) {
  return (await rows(`profiles?user_id=eq.${uidq(userId)}&select=${COLS}`))[0] || null;
}
// name and country of several players at once, for the leaderboard: { userId: { name, country } }; {} without the table
async function lookup(userIds) {
  const ids = [...new Set(userIds)].filter(Boolean);
  if (!sb.enabled || !ids.length) return {};
  try {
    const list = await rows(`profiles?user_id=in.(${ids.map(uidq).join(',')})&select=user_id,name,country`);
    return Object.fromEntries(list.map(p => [p.user_id, { name: p.name, country: p.country }]));
  } catch (e) {
    if (!(e instanceof MissingTable)) console.warn('[profile] lookup', e.message);
    return {};
  }
}

// The gender column is unused now. A profile that has one keeps it. A new profile is saved without one; a database
// whose gender column still says "not null" (supabase/schema.sql not run again since then) gets 'm' instead.
async function save(userId, p) {
  const upsert = gender => rows('profiles?on_conflict=user_id', { method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify({ user_id: userId, name: p.name, gender, country: p.country, char: p.char, updated_at: new Date().toISOString() }) });
  const old = await get(userId);
  const gender = p.gender || (old && old.gender) || null;
  try { return (await upsert(gender))[0]; }
  catch (e) {
    if (gender || !/23502|not-null|null value/i.test(e.message)) throw e;
    return (await upsert('m'))[0];
  }
}

// pays the tutorial reward if this account hasn't had it: the row is flipped first, so two requests can't both pay
// again: the game asks once more because it got no answer, so say what was paid
async function claimTutorial(userId, again) {
  const done = await rows(`profiles?user_id=eq.${uidq(userId)}&tutorial_rewarded=eq.false`, { method: 'PATCH',
    headers: { Prefer: 'return=representation' }, body: JSON.stringify({ tutorial_rewarded: true }) });
  if (!done.length) return again ? economy.paid(userId, 'tutorial') : null;
  try { return await economy.grantTutorial(userId); }
  catch (e) {   // the coins didn't arrive: let them try again
    await rows(`profiles?user_id=eq.${uidq(userId)}`, { method: 'PATCH', body: JSON.stringify({ tutorial_rewarded: false }) }).catch(() => {});
    throw e;
  }
}

async function route(req, res, url) {
  if (!sb.enabled) return json(res, 503, { error: 'accounts are not set up on this server' });
  const user = await userFrom(req);
  if (!user) return json(res, 401, { error: 'not signed in' });
  if (url === '/api/profile' && req.method === 'GET') return json(res, 200, { profile: view(await get(user.id)) });
  if (url === '/api/profile' && req.method === 'POST') {
    let b = {};
    try { b = JSON.parse(await readBody(req) || '{}') || {}; } catch (e) { /* refused below */ }
    const p = clean(b);
    if (p.error) return json(res, 400, { error: p.error });
    return json(res, 200, { profile: view(await save(user.id, p)) });
  }
  if (url === '/api/profile/tutorial' && req.method === 'POST') {
    if (!economy.enabled) return json(res, 503, { error: 'saves are not set up on this server' });
    if (!(await get(user.id))) return json(res, 409, { error: 'no profile yet' });
    let b = {};
    try { b = JSON.parse(await readBody(req) || '{}') || {}; } catch (e) { /* a first claim */ }
    const r = await claimTutorial(user.id, b.again === true);
    if (!r) return json(res, 409, { error: 'already rewarded' });
    return json(res, 200, r);
  }
  return json(res, 404, { error: 'not found' });
}

exports.handle = (req, res, url) => {
  route(req, res, url).catch(e => {
    if (e instanceof MissingTable) return json(res, 503, { error: 'profiles table missing: run supabase/schema.sql' });
    console.error('[profile]', e);
    if (!res.headersSent) json(res, 500, { error: 'server error' });
  });
};
// for the Ranked queue: the profile name, or null (no profile, no table, database down)
exports.nameOf = async userId => {
  try { const p = await get(userId); return p ? { name: p.name, country: p.country } : null; } catch (e) { return null; }
};
Object.assign(exports, { clean, save, lookup, claimTutorial, MissingTable });
