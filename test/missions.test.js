// Daily missions (js/rules.js): the Boss Stage mission is one of every day's three, and only a Boss win counts for it.
// Run: npm test
const test = require('node:test');
const assert = require('node:assert');
const R = require('../js/rules');

const DAY = Date.UTC(2026, 11, 20, 5);   // 20 Dec 2026, noon in Thailand

test('every day has the Boss mission plus two different others', () => {
  for (let d = 0; d < 60; d++) {
    const ids = R.pickMissions(R.dayKey(DAY + d * 86400e3)).map(m => m.id);
    assert.strictEqual(ids.length, 3);
    assert.strictEqual(ids.filter(id => id === 'boss').length, 1, ids.join());
    assert.strictEqual(new Set(ids).size, 3);
  }
});

test('a Boss win completes the Boss mission once; races never do', () => {
  const p = R.passFresh();
  R.passRecordRace(p, { place: 1, online: true, stats: {} }, DAY);
  assert.strictEqual(p.missions.find(m => m.id === 'boss').done, false);
  const xp0 = p.xp, def = R.MISSIONS.find(m => m.id === 'boss');
  const first = R.passRecordBoss(p, DAY);
  assert.deepStrictEqual([first.xp, first.coins], [def.xp, def.coins]);
  assert.ok(first.completed.includes(def.text));
  assert.strictEqual(p.xp, xp0 + def.xp);
  const again = R.passRecordBoss(p, DAY);
  assert.deepStrictEqual([again.xp, again.coins, again.completed.length], [0, 0, 0]);
});

test('a save with today\'s Boss mission survives being cleaned', () => {
  const p = R.passFresh();
  R.passRefreshDay(p, DAY);
  assert.deepStrictEqual(R.passClean(JSON.parse(JSON.stringify(p))).missions.map(m => m.id), p.missions.map(m => m.id));
});
