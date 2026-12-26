const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const RULES = require('../js/rules');
const { RaceGuard, LAPS } = require('../raceguard');
const gridAt = 10000, goAt = gridAt + 3200;

// Run the room clock against a synthetic grid without starting the HTTP server or a database.
const source = fs.readFileSync(require.resolve('../server.js'), 'utf8');
function section(start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, 'Missing server.js section: ' + start);
  assert.equal(source.lastIndexOf(start), from, 'Ambiguous server.js marker: ' + start);
  return source.slice(from, to);
}
const clock = new vm.Script([
  section('const LAPS =', 'const queue ='),
  section('const members =', 'const watching ='),
  section('function startRace(', 'function mayReport('),
  section('function startRanked(', 'setInterval(() =>'),
  '({ startRace, startRanked, watchRanked, checkRanked })',
].join('\n'));

function startRoom(ranked) {
  let now = gridAt;
  const { startRace, startRanked, watchRanked, checkRanked } = clock.runInNewContext({
    RULES, RaceGuard, Date: { now: () => now++ }, MAX_PLAYERS: 1,
    rooms: new Map(), makeCode: () => 'test', MAX_TRACK: 0, send() {},
    CHAR_IDS: ['nova'], CHAR_STATS: { nova: { speed: 3 } },
    crypto: require('node:crypto'), broadcast() {}, roomInfo() {}, ranked: { saveRace: async () => ({}) }, console: { warn() {} },
  });
  const ws = { id: 'local' };
  if (ranked) startRanked([{ ws, char: 'nova', user: { id: 'test' } }]);
  else {
    ws.room = { track: 0, players: [{ id: ws.id, ws, char: 'nova' }] };
    startRace(ws.room);
  }
  const room = ws.room;
  return {
    room, driver: room.ranked?.players[ws.id],
    checkAt(at) { now = at; checkRanked(room); },
    report(lap, at) {
      now = at;
      watchRanked(room, ws, { r: [{ id: ws.id, l: lap }] });
    },
  };
}

test('regular and ranked race clocks start at GO, 3.2 seconds after the grid', () => {
  for (const ranked of [false, true]) {
    const { room } = startRoom(ranked);
    assert.equal(room.guard.startAt, goAt);
    if (ranked) assert.equal(room.ranked.start, room.guard.startAt);
  }
});

test('ranked accepts the starting line at GO and requires 15 seconds per completed lap', () => {
  // Racers leave the grid on lap 0. Crossing the line starts lap 1.
  const early = startRoom(true);
  early.report(1, goAt - 1);
  assert.equal(early.driver.out, 'invalid');
  const shortLap = startRoom(true);
  shortLap.report(1, goAt);
  shortLap.report(2, goAt + 14999);
  assert.equal(shortLap.driver.out, 'invalid');
  const valid = startRoom(true);
  valid.report(1, goAt);
  assert.equal(valid.driver.lap, 1);
  valid.report(2, goAt + 15000);
  assert.equal(valid.driver.lap, 2);
  valid.report(3, goAt + 30000);
  assert.equal(valid.driver.lap, 3);
  valid.report(4, goAt + 44999);
  assert.equal(valid.driver.out, 'invalid');
});

test('ranked timeout is measured from GO, excluding the countdown', () => {
  const { driver, checkAt } = startRoom(true);
  const deadline = goAt + 8 * 60000;
  checkAt(deadline);
  assert.equal(driver.out, null);
  checkAt(deadline + 1);
  assert.equal(driver.out, 'timeout');
});

test('RaceGuard measures average speed over the full time since GO', () => {
  const { guard } = startRoom(false).room;
  const { N, xs, zs } = guard.g;
  // One 2.5 m sample per 50 ms gives a steady 50 m/s for all three laps.
  let result;
  for (let i = 0; i <= LAPS * N; i++) {
    result = guard.check({
      id: 'local', x: xs[i % N], z: zs[i % N], s: 50,
      l: Math.floor(i / N) + 1, f: i === LAPS * N,
    }, goAt + i * 50);
  }
  assert.equal(result.finished, true);
  assert.ok(Math.abs(result.ratio * guard.r.local.top - 50) < 1e-9);
});
