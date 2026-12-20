// Player profiles (profile.js, js/rules.js): names, countries and flags, and the tutorial reward paid only once.
// Run: npm test
const test = require('node:test');
const assert = require('node:assert');
const R = require('../js/rules');
const sb = require('../supabase');
const economy = require('../economy');
const profile = require('../profile');

test('racer names: 2-14 characters, markup and invisible characters removed', () => {
  assert.strictEqual(R.cleanProfileName('  น้องบีม  '), 'น้องบีม');
  assert.strictEqual(R.cleanProfileName('A'), null);
  assert.strictEqual(R.cleanProfileName('x'.repeat(15)), null);
  assert.strictEqual(R.cleanProfileName('<b>Max</b>'), 'bMax/b');
  assert.strictEqual(R.cleanProfileName('Ma\u200bx'), 'Max');
  assert.strictEqual(R.cleanProfileName(null), null);
});

test('flags: country codes become flag emoji, unknown codes a white flag', () => {
  assert.strictEqual(R.flag('TH'), '🇹🇭');
  assert.strictEqual(R.flag('JP'), '🇯🇵');
  assert.strictEqual(R.flag('OTHER'), '🏳️');
  assert.strictEqual(R.flag('ZZ'), '🏳️');
  for (const [c] of R.COUNTRIES) assert.strictEqual(R.country(c), c);
});

test('a profile from the browser is checked before it is saved', () => {
  assert.deepStrictEqual(profile.clean({ name: 'Beam', gender: 'f', country: 'TH', char: 'nova' }),
    { name: 'Beam', gender: 'f', country: 'TH', char: 'nova' });
  assert.ok(profile.clean({ name: 'B', gender: 'f', country: 'TH' }).error);
  assert.ok(profile.clean({ name: 'Beam', gender: 'x', country: 'TH' }).error);
  assert.ok(profile.clean({ name: 'Beam', gender: 'm', country: 'XX' }).error);
  assert.strictEqual(profile.clean({ name: 'Beam', gender: 'm', country: 'TH', char: 'hacker' }).char, null);
});

test('the tutorial reward is paid once per account, even when asked twice at the same time', async () => {
  const rows = sb.rows, grant = economy.grantTutorial;
  let rewarded = false, paid = 0;
  // a stand-in for the profiles table: the PATCH only matches while tutorial_rewarded is false
  sb.rows = async (query, opts) => {
    if (opts && opts.method === 'PATCH' && /tutorial_rewarded=eq\.false/.test(query)) {
      if (rewarded) return [];
      rewarded = true; return [{ tutorial_rewarded: true }];
    }
    return [];
  };
  economy.grantTutorial = async () => { paid++; return { reward: R.TUTORIAL_REWARD, save: {} }; };
  try {
    const [a, b] = await Promise.all([profile.claimTutorial('u1'), profile.claimTutorial('u1')]);
    assert.strictEqual(paid, 1);
    assert.strictEqual([a, b].filter(Boolean).length, 1);
    assert.strictEqual(await profile.claimTutorial('u1'), null);
  } finally { sb.rows = rows; economy.grantTutorial = grant; }
});
