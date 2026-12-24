// The game opens with the racer picked last time (js/profile.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const src = fs.readFileSync(require.resolve('../js/profile.js'), 'utf8');

async function open(saved, account) {
  const m = new Map(Object.entries(saved));
  const localStorage = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
  const PB = { RULES: {}, CHARACTERS: ['nova', 'blaze', 'leaf'].map(id => ({ id })),
    account: { user: account ? { id: 'u' } : null, ready: Promise.resolve(), onChange() {}, api: async () => ({ profile: account }) } };
  vm.runInNewContext(src, { window: { PB }, localStorage, console });
  await PB.profile.ready;
  return PB.profile;
}

test('the last racer picked in this browser comes first', async () => {
  const p = await open({ 'pb-char': 'blaze', 'pb-profile': '{"name":"A","char":"leaf"}' });
  assert.equal(p.charIndex(), 1);
  p.keepChar('leaf');
  assert.equal(p.charIndex(), 2);
});

test('without one, the racer of the profile, also from an account on a new device', async () => {
  assert.equal((await open({ 'pb-profile': '{"name":"A","char":"leaf"}' })).charIndex(), 2);
  assert.equal((await open({}, { name: 'A', char: 'blaze' })).charIndex(), 1);
});

test('nothing picked yet, or a racer that no longer exists', async () => {
  assert.equal((await open({})).charIndex(), -1);
  assert.equal((await open({ 'pb-char': 'gone' })).charIndex(), -1);
});
