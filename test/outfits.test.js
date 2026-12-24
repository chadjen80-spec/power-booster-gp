// Racer outfits on the server: buying, wearing, taking off and carrying them over (economy.js), against a save kept in memory.
const test = require('node:test');
const assert = require('node:assert');
const { Readable } = require('node:stream');
const sb = require('../supabase');
const R = require('../js/rules');
const economy = require('../economy');

function fakeDb(row, gems = []) {
  const real = { rows: sb.rows, db: sb.db, userFromToken: sb.userFromToken, enabled: sb.enabled };
  const st = { row: Object.assign({ user_id: 'u', coins: 1200, owned: [], skin: 'default', granted: [], daily: {}, imported: false, version: 0 }, row) };
  sb.enabled = true;
  sb.userFromToken = async () => ({ id: 'u' });
  sb.rows = async q => (q.startsWith('player_saves') ? [JSON.parse(JSON.stringify(st.row))] : q.startsWith('gem_ledger') ? gems.map(g => ({ reason: 'buy:' + g })) : []);
  sb.db = async (q, o) => { if (o && o.method === 'PATCH') Object.assign(st.row, JSON.parse(o.body)); return { ok: true, json: async () => [st.row], text: async () => '' }; };
  st.restore = () => Object.assign(sb, real);
  return st;
}
const post = (url, body) => new Promise(resolve => {
  const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), { method: 'POST', headers: { authorization: 'Bearer t' } });
  let status; const res = { headersSent: false, writeHead(s) { status = s; }, end(b) { resolve(Object.assign({ status }, JSON.parse(b))); } };
  economy.handle(req, res, url);
});

test('an outfit is paid for once, worn by its own character, and leaves the board skin alone', async () => {
  const db = fakeDb({ skin: 'neon', owned: ['neon'] });
  try {
    let r = await post('/api/shop/buy', { id: 'o_nova_idol' });
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual([r.save.coins, r.save.skin, r.save.pass.wear], [700, 'neon', { nova: 'o_nova_idol' }]);
    assert.strictEqual((await post('/api/shop/buy', { id: 'o_nova_idol' })).status, 409);
    assert.strictEqual((await post('/api/shop/buy', { id: 'o_frost_ski' })).save.coins, 200);
    assert.strictEqual((await post('/api/shop/buy', { id: 'o_leaf_orchard' })).status, 402);
    r = await post('/api/shop/equip', { char: 'nova' });
    assert.deepStrictEqual(r.save.pass.wear, { frost: 'o_frost_ski' });
    r = await post('/api/shop/equip', { id: 'o_nova_idol' });
    assert.deepStrictEqual(r.save.pass.wear, { frost: 'o_frost_ski', nova: 'o_nova_idol' });
    r = await post('/api/shop/equip', { id: 'default' });
    assert.deepStrictEqual([r.save.skin, r.save.pass.wear.nova], ['default', 'o_nova_idol']);
  } finally { db.restore(); }
});

test('gem outfits cannot be bought with coins or worn without owning them', async () => {
  let db = fakeDb({ coins: 99999 });
  try {
    assert.strictEqual((await post('/api/shop/buy', { id: 'o_ruby_witch' })).status, 400);
    assert.strictEqual((await post('/api/shop/equip', { id: 'o_ruby_witch' })).status, 403);
    assert.strictEqual((await economy.ownedSkins('u')).has('o_ruby_witch'), false);
  } finally { db.restore(); }
  db = fakeDb({}, ['o_ruby_witch']);
  try {
    assert.deepStrictEqual((await post('/api/shop/equip', { id: 'o_ruby_witch' })).save.pass.wear, { ruby: 'o_ruby_witch' });
    assert.ok((await economy.ownedSkins('u')).has('o_ruby_witch'));
  } finally { db.restore(); }
});

test("a guest's coin outfits come along at sign-in, gem outfits do not", async () => {
  const db = fakeDb({});
  try {
    const r = await post('/api/save/import', { coins: 0, owned: ['o_nova_idol', 'o_ruby_witch'], wear: { nova: 'o_nova_idol', ruby: 'o_ruby_witch' }, pass: {} });
    assert.ok(r.save.owned.includes('o_nova_idol') && !r.save.owned.includes('o_ruby_witch'));
    assert.deepStrictEqual(r.save.pass.wear, { nova: 'o_nova_idol' });
  } finally { db.restore(); }
});

test('what is worn outlives the season, and only real outfits on their own character count', () => {
  const s2 = R.SEASONS[0].end + 1000, old = Object.assign(R.passFresh(R.SEASONS[0].end - 1000), { wear: { nova: 'o_nova_idol', blaze: 'o_nova_idol', ruby: 'neon', x: 1 } });
  assert.deepStrictEqual(R.passClean(old, s2).wear, { nova: 'o_nova_idol' });
  assert.deepStrictEqual(R.wearClean({ __proto__: { nova: 5 }, frost: {} }), {});
});
