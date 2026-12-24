// Everything sold for real money (Starter Pack, Season Pass, 💎 Gems) and everything coins buy must be cosmetic:
// board colours, plus coins that only buy more colours. Nothing may change speed, acceleration, handling,
// items or the Booster. These tests fail if a product, skin or Pass reward ever carries anything else.
// Run: npm test
const test = require('node:test');
const assert = require('node:assert');
const R = require('../js/rules');
const { PRODUCTS, GEM_ITEMS } = require('../payments');

// what a skin may hold: its name and shop tags, and colours (js/shop.js dress() copies only the colour fields)
const SKIN_KEYS = new Set(['id', 'name', 'rarity', 'price', 'pass', 'pack', 'gem', 'board', 'boardAccent', 'boardAccent2', 'flame', 'rainbow', 'deck', 'trim']);
// an outfit: whose it is, colours, the shirt's pattern and something worn on the head
const OUTFIT_KEYS = new Set(['id', 'char', 'name', 'rarity', 'price', 'gem', 'shirt', 'pants', 'shoes', 'accent', 'accent2', 'hair', 'cloth', 'clothColors', 'acc', 'accColor', 'accColor2']);
const subset = (obj, allowed) => Object.keys(obj).filter(k => !allowed.has(k));

test('skins only hold colours and shop tags', () => {
  for (const k of R.SKINS) assert.deepStrictEqual(subset(k, SKIN_KEYS), [], `skin ${k.id}`);
});

test('outfits only hold colours, a pattern and an accessory, and are for sale one way', () => {
  const ids = new Set(R.SKINS.map(k => k.id));
  for (const o of R.OUTFITS) {
    assert.deepStrictEqual(subset(o, OUTFIT_KEYS), [], o.id);
    assert.ok(!ids.has(o.id), `${o.id} used twice`); ids.add(o.id);
    assert.ok(R.MASTERY[o.char] && R.RARITY[o.rarity], o.id);
    assert.ok(o.gem ? !o.price && GEM_ITEMS[o.id] > 0 : o.price > 0 && !GEM_ITEMS[o.id], `${o.id}: coins or gems, not both or neither`);
  }
  for (const c in R.MASTERY) assert.ok(R.OUTFITS.some(o => o.char === c), `${c} has no outfit`);
  for (const k of R.SKINS) if (k.gem) assert.ok(GEM_ITEMS[k.id] > 0, `${k.id} has no price in gems`);
});

test('real-money products give only coins, a skin or the Pass premium row', () => {
  const allowed = new Set(['coins', 'skin', 'passSeason']);
  for (const [id, items] of Object.entries(R.PRODUCT_ITEMS)) {
    assert.deepStrictEqual(subset(items, allowed), [], `product ${id}`);
    if (items.skin) assert.ok(R.skin(items.skin), `product ${id}: unknown skin ${items.skin}`);
  }
  // every product on sale is either listed above or a Gems top-up
  for (const [id, p] of Object.entries(PRODUCTS)) {
    assert.ok(R.PRODUCT_ITEMS[id] || p.gems > 0, `product ${id} gives nothing listed`);
    assert.deepStrictEqual(subset(p, new Set(['name', 'amount', 'currency', 'once', 'gems'])), [], `product ${id}`);
  }
});

test('Gems buy only gem skins', () => {
  for (const id of Object.keys(GEM_ITEMS)) {
    const k = R.cosmetic(id);
    assert.ok(k && k.gem, `gem item ${id} is not a gem skin`);
  }
});

test('Season Pass rewards are coins or skins', () => {
  for (const s of R.SEASONS) for (let t = 1; t <= R.TIERS; t++) {
    for (const premium of [false, true]) {
      const rw = R.tierReward(t, premium, s.id);
      if (!rw) continue;
      assert.deepStrictEqual(subset(rw, new Set(['coins', 'skin'])), [], `tier ${t} ${premium ? 'premium' : 'free'}`);
      if (rw.skin) assert.ok(R.skin(rw.skin), `tier ${t}: unknown skin ${rw.skin}`);
    }
  }
});
