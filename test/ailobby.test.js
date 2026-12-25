// The AI Track Designer sits on the track screen: the lobby, the only way in from the title, must lead there.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('the lobby has a button that opens the AI Track Designer', () => {
  const lobby = read('index.html').match(/<section id="scr-online"[\s\S]*?<\/section>/)[0];
  assert.match(lobby, /id="btn-ai-map"/);
  const click = read('js/game.js').match(/\$\('btn-ai-map'\)\.addEventListener\('click', \(\) => \{([\s\S]*?)\n {2}\}\);/)[1];
  assert.match(click, /state\.mode = 'solo'/);
  assert.match(click, /goScreen\('track'\)/);
  assert.match(click, /openAiDesigner\(\)/);
});

test('it shows only where the server has the AI, and Back returns to the lobby', () => {
  const game = read('js/game.js');
  assert.match(game, /\$\('btn-ai-map'\)\.classList\.toggle\('hidden', !aiAvailable\)/);
  assert.match(game, /if \(to === 'online'\) state\.mode = 'online';/);
});

test('lobby order: AI map, open rooms, then bots / wait for friends, and the room code on a line of its own', () => {
  const lobby = read('index.html').match(/<section id="scr-online"[\s\S]*?<\/section>/)[0];
  const at = ['btn-ai-map', 'room-list', 'btn-create-bots', 'on-code'].map(id => lobby.indexOf(`id="${id}"`));
  assert.ok(at.every(i => i > 0));
  assert.deepEqual([...at].sort((a, b) => a - b), at);
  // the code row holds only the box and its button (the AI button once landed in it)
  const row = lobby.match(/<div class="join-row">([\s\S]*?)<\/div>/)[1];
  assert.deepEqual([...row.matchAll(/id="([\w-]+)"/g)].map(m => m[1]), ['on-code', 'btn-join']);
});

test('AI tracks are listed before the built-in ones', () => {
  assert.match(read('js/game.js'), /\[\.\.\.order\.slice\(BUILTIN_TRACKS\), \.\.\.order\.slice\(0, BUILTIN_TRACKS\)\]\.forEach/);
});
