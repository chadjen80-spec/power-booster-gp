// Seasons and character mastery (js/rules.js, economy.js): season 2 opens by itself, nothing earned or paid for in the old
// season is lost, and mastery lasts across seasons. Run: npm test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const R = require('../js/rules');
const sb = require('../supabase');
const economy = require('../economy');
const { PRODUCTS } = require('../payments');

const S1 = Date.UTC(2026, 11, 24, 5), S2 = Date.UTC(2026, 11, 31, 17, 0, 0);   // 24 Dec 2026; midnight in Thailand, 1 Jan 2027
async function at(time, fn) {
  const real = Date.now;
  Date.now = () => time;
  try { return await fn(); } finally { Date.now = real; }
}
// one player's rows in memory instead of Supabase
function fakeDb(row, purchases = []) {
  const { rows, db } = sb;
  const st = { row: Object.assign({ user_id: 'u', coins: 200, owned: [], skin: 'default', granted: [], daily: {}, imported: false, version: 0 }, row), purchases };
  sb.rows = async q => (q.startsWith('player_saves') ? [JSON.parse(JSON.stringify(st.row))] : q.startsWith('purchases') ? st.purchases : []);
  sb.db = async (q, o) => {
    if (o && o.method === 'PATCH') Object.assign(st.row, JSON.parse(o.body));
    return { ok: true, json: async () => [st.row], text: async () => '' };
  };
  st.restore = () => Object.assign(sb, { rows, db });
  return st;
}
const race = (over = {}) => economy.grantOnline('u', Object.assign({ place: 1, diff: 1, stats: {}, char: 'nova' }, over));

test('season 2 starts the moment season 1 ends, at midnight Thailand time', () => {
  assert.strictEqual(R.seasonAt(S1).id, 1);
  assert.strictEqual(R.seasonAt(Date.UTC(2026, 11, 31, 16, 59, 59)).id, 1);
  assert.strictEqual(R.seasonAt(S2).id, 2);
  R.SEASONS.forEach((s, i) => { assert.strictEqual(s.id, i + 1); if (i) assert.ok(s.end > R.SEASONS[i - 1].end); });
});

test('every season has its Pass on sale list, five known Pass skins of its own, and a shop label', () => {
  const shop = fs.readFileSync(require.resolve('../js/shop.js'), 'utf8'), seen = new Set();
  for (const s of R.SEASONS) {
    const id = R.premiumProduct(s.id);
    assert.ok(PRODUCTS[id] && PRODUCTS[id].once, id);
    assert.deepStrictEqual(R.PRODUCT_ITEMS[id], { passSeason: s.id });
    assert.ok(shop.includes(id + ':'), id + ' in js/shop.js');
    for (const k of [s.skins.free, ...s.skins.prem]) { assert.ok(R.skin(k) && R.skin(k).pass, k); assert.ok(!seen.has(k), k); seen.add(k); }
  }
});

test('a new season pays out what was reached but not claimed, once, premium only for buyers', async () => {
  const pass = { season: 1, xp: R.TIER_START[10], free: [2], prem: [], premium: true, day: '', missions: [], bonus: false, mastery: { nova: 650 } };
  for (const bought of [false, true]) {
    let coins = 0; const skins = [];
    for (let t = 1; t <= 10; t++) for (const pr of [false, true]) {
      const rw = R.tierReward(t, pr, 1);
      if (!rw || (pr && !bought) || (!pr && t === 2)) continue;
      if (rw.coins) coins += rw.coins; else skins.push(rw.skin);
    }
    const st = fakeDb({ pass, granted: [7] }, bought ? [{ id: 7, product: 'pass_s1' }] : []);
    try {
      await at(S2, async () => {
        const save = (await race()).save, won = R.raceCoins(1, 1, true);
        assert.deepStrictEqual([save.ended.season, save.ended.coins, save.ended.skins], [1, coins, skins]);
        assert.strictEqual(save.pass.season, 2);
        assert.strictEqual(save.pass.premium, false, 'season 2 premium is bought separately');
        assert.deepStrictEqual(save.pass.free, []);
        assert.ok(skins.every(k => save.owned.includes(k)));
        assert.ok(save.pass.mastery.nova > 650, 'mastery stays');
        const before = st.row.coins;
        assert.ok(before >= 200 + coins + won);
        const again = (await race({ char: null })).save;
        assert.strictEqual(again.ended, null);
        assert.ok(again.coins - before <= won + 400, 'not paid twice');
      });
    } finally { st.restore(); }
  }
});

test('a season 1 Pass whose payment arrives in season 2 still gives its premium rewards, once', async () => {
  const st = fakeDb({ pass: { season: 1, xp: R.TIER_START[3], free: [], prem: [] } });
  try {
    await at(S2, async () => {
      await economy.ownedSkins('u');
      assert.ok(!st.row.owned.includes('s1_aurora'));
      const before = st.row.coins;
      st.purchases = [{ id: 9, product: 'pass_s1' }];
      await economy.ownedSkins('u');
      assert.ok(st.row.owned.includes('s1_aurora'));
      assert.strictEqual(st.row.coins - before, 200);   // tiers 2 and 3
      await economy.ownedSkins('u');
      assert.strictEqual(st.row.coins - before, 200);
    });
  } finally { st.restore(); }
});

test('a save during season 1 is left alone', async () => {
  const st = fakeDb({ pass: { season: 1, xp: 700, free: [1], prem: [] } });
  try { await at(S1, async () => { const { save } = await race(); assert.strictEqual(save.ended, null); assert.strictEqual(save.pass.season, 1); assert.ok(save.pass.xp > 700); assert.deepStrictEqual(save.pass.free, [1]); }); }
  finally { st.restore(); }
});

test('mastery: XP goes to the character raced, levels pay their coins once, and it stops at the top', () => {
  const p = R.passFresh(S1);
  const a = R.passRecordRace(p, { place: 1, online: false, stats: {}, char: 'ruby' }, S1);
  assert.deepStrictEqual(a.mastery, { char: 'ruby', xp: 100, before: 1, after: 2, coins: 50 });
  assert.deepStrictEqual(p.mastery, { ruby: 100 });
  const b = R.passRecordRace(p, { place: 8, online: false, stats: {}, char: 'ruby' }, S1);
  assert.deepStrictEqual([b.mastery.xp, b.mastery.after, b.mastery.coins], [50, 2, 0]);
  for (const bad of ['hacker', '__proto__', 'toString', undefined, 5]) assert.strictEqual(R.passRecordRace(p, { place: 1, stats: {}, char: bad }, S1).mastery, null);
  p.mastery.ruby = R.MASTERY_START[9] - 10;
  const top = R.passRecordRace(p, { place: 1, stats: {}, char: 'ruby' }, S1);
  assert.deepStrictEqual([top.mastery.xp, top.mastery.after], [10, 10]);
  assert.strictEqual(R.passRecordRace(p, { place: 1, stats: {}, char: 'ruby' }, S1).mastery.xp, 0);
});

test('mastery covers every character and unlocks only looks and coins', () => {
  const ids = [...fs.readFileSync(require.resolve('../js/chibi.js'), 'utf8').matchAll(/\{ id: '(\w+)',.*? ult: '/g)].map(m => m[1]);
  assert.deepStrictEqual(Object.keys(R.MASTERY).sort(), ids.sort());
  for (const id of ids) for (let l = 2; l <= R.MASTERY_MAX; l++) {
    const rw = R.masteryReward(id, l);
    assert.ok(rw, `${id} level ${l} has a reward`);
    for (const k of Object.keys(rw)) assert.ok(['coins', 'title', 'flame', 'frame'].includes(k), k);
  }
  assert.deepStrictEqual(R.masteryLook('nova', 2), { title: null, flame: null, frame: false });
  assert.strictEqual(R.masteryLook('nova', 10).flame, R.MASTERY.nova.flames[1]);
  assert.deepStrictEqual(R.masteryClean({ nova: 'x', blaze: -5, leaf: 1e9, evil: 50 }), { leaf: R.MASTERY_START[9] });
});

// the guest save in the browser (js/pass.js)
function guestPass(saved, now) {
  const store = { 'pb-pass': JSON.stringify(saved) }, paid = [];
  class FakeDate extends Date { static now() { return now; } }
  const ctx = { Date: FakeDate, console, localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } } };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(require.resolve('../js/rules.js'), 'utf8'), ctx);
  ctx.PB.shop = { guestAdd: rw => paid.push(rw) };
  const load = () => vm.runInContext(fs.readFileSync(require.resolve('../js/pass.js'), 'utf8'), ctx);
  load();
  return { PB: ctx.PB, paid, store, load, setNow: t => { now = t; } };
}
test('a guest moves to season 2 on the next visit, or with the game left open, and is paid once', () => {
  const save = { season: 1, xp: R.TIER_START[5], free: [2], prem: [], day: '', missions: [], mastery: { leaf: 320 } };
  const want = R.tierReward(4, false, 1).coins + R.tierReward(5, false, 1).coins;
  const a = guestPass(save, S2);
  assert.strictEqual(a.PB.pass.takeEnded().coins, want);
  assert.strictEqual(a.PB.pass.takeEnded(), null);
  assert.strictEqual(a.PB.pass.SEASON.id, 2);
  assert.strictEqual(a.PB.pass.mastery('leaf').level, 3);
  a.load();   // reload the page
  assert.strictEqual(a.PB.pass.takeEnded(), null);
  assert.strictEqual(a.paid.reduce((n, r) => n + r.coins, 0), want);

  const b = guestPass(save, S1);
  assert.strictEqual(b.PB.pass.SEASON.id, 1);
  b.setNow(S2);
  assert.strictEqual(b.PB.pass.stale, true);
  assert.strictEqual(b.PB.pass.takeEnded().coins, want);
  assert.strictEqual(b.PB.pass.SEASON.id, 2);
});
