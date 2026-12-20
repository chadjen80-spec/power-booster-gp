// Lobby bots (lobbybots.js): they fill players' rooms one at a time, never take a real player's place,
// and never come into Ranked. Run: npm test
const test = require('node:test');
const assert = require('node:assert');
const bots = require('../lobbybots');

const CHARS = ['nova', 'blaze', 'frost', 'leaf', 'ruby', 'dusk', 'sky', 'sunny'];
const human = (id, name, char = 'nova') => ({ id, name, char, skin: 'default' });
// a repeatable "random" for the tests
function seeded(seed = 1) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }
function newRoom(mode, players = [human('p1', 'Me')]) {
  const room = { code: 'TEST', host: players[0].id, players, racing: false };
  bots.init(room, mode, 0, seeded());
  return room;
}
function runFor(room, ms, rand = seeded(7)) { for (let t = 0; t <= ms; t += 250) bots.tick(room, t, CHARS, rand); }

test('a "bots" room gets 4-5 bots within a few seconds', () => {
  const room = newRoom('bots');
  runFor(room, 6000);
  assert.ok(room.fakes.length >= 4 && room.fakes.length <= 5, `got ${room.fakes.length}`);
});

test('a "friends" room fills slowly: nobody in the first second, still 4-5 at most later', () => {
  const room = newRoom('friends');
  runFor(room, 1000);
  assert.strictEqual(room.fakes.length, 0);
  runFor(room, 120000);
  assert.ok(room.fakes.length >= 4 && room.fakes.length <= 5);
});

test('bot names are unique in the room and never a real player\'s name, ids look like host-driven bots', () => {
  for (let s = 1; s < 40; s++) {
    const room = newRoom('bots', [human('p1', 'Ploy_Racer'), human('p2', 'mintty')]);
    runFor(room, 10000, seeded(s));
    const names = room.players.map(p => p.name.toLowerCase()).concat(room.fakes.map(f => f.name.toLowerCase()));
    assert.strictEqual(new Set(names).size, names.length, names.join(','));
    for (const f of room.fakes) {
      assert.match(f.id, /^bot\d+$/);   // server.js mayReport: only the host drives these
      assert.ok(f.name.length <= 14);
    }
  }
});

test('a real player joining a full room takes a bot\'s place', () => {
  const players = [human('p1', 'A'), human('p2', 'B'), human('p3', 'C')];
  const room = newRoom('bots', players);
  room.botTarget = 5;
  runFor(room, 10000);
  assert.strictEqual(players.length + room.fakes.length, 8);
  assert.strictEqual(bots.makeSpace(room), true);
  players.push(human('p4', 'D'));
  assert.ok(players.length + room.fakes.length <= 8);
  runFor(room, 20000);
  assert.ok(players.length + room.fakes.length <= 8);
});

test('no bots come or go during a race, or in a Ranked room', () => {
  const room = newRoom('bots');
  room.racing = true;
  runFor(room, 10000);
  assert.strictEqual(room.fakes.length, 0);
  const ranked = newRoom('bots');
  ranked.ranked = { humans: 1 };
  runFor(ranked, 10000);
  assert.strictEqual(ranked.fakes.length, 0);
});

test('the race grid: lobby bots plus named bots up to 8, all unique ids and names', () => {
  const room = newRoom('friends', [human('p1', 'Me'), human('p2', 'Friend')]);
  runFor(room, 9000);
  const lobby = room.fakes.length;
  const g = bots.grid(room, room.players, CHARS, seeded(3));
  assert.strictEqual(room.players.length + g.length, 8);
  assert.deepStrictEqual(g.slice(0, lobby).map(b => b.id), room.fakes.map(f => f.id));
  assert.ok(g.every(b => b.bot && b.name && /^bot\d+$/.test(b.id)));
  assert.strictEqual(new Set(g.map(b => b.id)).size, g.length);
  assert.strictEqual(new Set(g.map(b => b.name).concat('Me', 'Friend')).size, 8);
});
