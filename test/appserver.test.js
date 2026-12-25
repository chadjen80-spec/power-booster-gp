// The installed Android app has no server behind its own files: js/config.js must name one, or nobody can join a room.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = f => fs.readFileSync(require.resolve('../js/' + f), 'utf8');

test('the app has a server to join rooms on, and it is the one bug reports go to', () => {
  const window = { Capacitor: { isNativePlatform: () => true } };
  vm.runInNewContext(read('config.js'), { window });
  assert.equal(window.PB.isApp, true);
  assert.match(window.PB.CONFIG.server, /^[\w-]+(\.[\w-]+)+$/, 'a bare host name');
  assert.equal(new URL(window.PB.CONFIG.reports).host, window.PB.CONFIG.server);
});

test('every connection falls back to that server when the address box is empty', () => {
  const game = read('game.js');
  assert.match(game, /const serverAddr = \(\) => \$\('on-server'\)\.value\.trim\(\) \|\| defaultServer;/);
  const calls = [...game.matchAll(/PB\.net\.connect\(([^,]+),/g)].map(m => m[1]);
  assert.ok(calls.length >= 3);
  assert.deepEqual([...new Set(calls)].sort(), ['server', 'serverAddr()']);
  assert.equal(game.match(/\bserver = \$\('on-server'\)/), null);
});
