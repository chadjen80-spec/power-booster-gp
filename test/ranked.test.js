// Ranked points: the numbers in docs/RANKED.md and on the in-game rules panel come from these functions.
// Run: npm test
const test = require('node:test');
const assert = require('node:assert');
const ranked = require('../ranked');
const R = require('../js/rules');

test('RP for first and last place, 2 to 8 real players', () => {
  const want = { 2: [27, -13], 3: [30, -15], 4: [33, -16], 5: [36, -18], 6: [39, -19], 7: [42, -21], 8: [45, -22] };
  for (const r of ranked.RP_TABLE) assert.deepStrictEqual([r.first, r.last], want[r.humans], `${r.humans} players`);
});

test('Bronze (under 300 RP) never loses RP', () => {
  assert.strictEqual(ranked.rpDelta(8, 8, 0), 0);
  assert.strictEqual(ranked.rpDelta(8, 8, 299), 0);
  assert.strictEqual(ranked.rpDelta(8, 8, 300), -22);
  assert.ok(ranked.rpDelta(1, 8, 0) > 0);
});

test('six tiers, in order', () => {
  assert.deepStrictEqual(ranked.TIERS.map(t => t.min), [0, 300, 700, 1200, 1800, 2600]);
  assert.strictEqual(ranked.tierOf(0).id, 'bronze');
  assert.strictEqual(ranked.tierOf(2599).id, 'diamond');
  assert.strictEqual(ranked.tierOf(2600).id, 'champion');
});

test('season 2 follows season 1 with no gap in the Ranked queue; it closes after the last season', () => {
  const last = R.SEASONS[R.SEASONS.length - 1];
  assert.strictEqual(ranked.seasonOver(Date.UTC(2026, 11, 31, 16, 59, 59)), false);
  assert.strictEqual(ranked.seasonOver(Date.UTC(2026, 11, 31, 17, 0, 0)), false);
  assert.strictEqual(ranked.seasonOver(last.end), false);
  assert.strictEqual(ranked.seasonOver(last.end + 1000), true);
});
