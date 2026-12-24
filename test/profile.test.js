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

test('a profile from the browser is checked before it is saved (no gender needed)', () => {
  assert.deepStrictEqual(profile.clean({ name: 'Beam', country: 'TH', char: 'nova' }), { name: 'Beam', country: 'TH', char: 'nova' });
  assert.ok(profile.clean({ name: 'B', country: 'TH' }).error);
  assert.ok(profile.clean({ name: 'Beam', country: 'XX' }).error);
  assert.strictEqual(profile.clean({ name: 'Beam', country: 'TH', char: 'hacker' }).char, null);
  // an older cached game still sends a gender: kept when it is a known one, ignored otherwise (never refused)
  assert.strictEqual(profile.clean({ name: 'Beam', gender: 'f', country: 'TH' }).gender, 'f');
  assert.strictEqual(profile.clean({ name: 'Beam', gender: 'x', country: 'TH' }).error, undefined);
  assert.strictEqual(profile.clean({ name: 'Beam', gender: 'x', country: 'TH' }).gender, undefined);
});

test('saving keeps an existing gender, and a new profile works whether or not the database still needs one', async () => {
  const rows = sb.rows;
  const sent = [];
  const fake = (existing, notNull) => async (query, opts) => {
    if (!opts) return existing ? [existing] : [];   // the GET of the current row
    const body = JSON.parse(opts.body);
    sent.push(body.gender);
    if (notNull && body.gender == null) throw new Error('23502 null value in column "gender" violates not-null constraint');
    return [Object.assign({ tutorial_rewarded: false }, body)];
  };
  try {
    sb.rows = fake({ name: 'Old', gender: 'f', country: 'TH' }, true);
    assert.strictEqual((await profile.save('u1', { name: 'New', country: 'JP', char: 'ruby' })).gender, 'f');
    sent.length = 0; sb.rows = fake(null, false);
    assert.strictEqual((await profile.save('u2', { name: 'Neu', country: 'TH', char: 'nova' })).gender, null);
    assert.deepStrictEqual(sent, [null]);
    sent.length = 0; sb.rows = fake(null, true);
    assert.strictEqual((await profile.save('u3', { name: 'Neu', country: 'TH', char: 'nova' })).gender, 'm');
    assert.deepStrictEqual(sent, [null, 'm']);
  } finally { sb.rows = rows; }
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
