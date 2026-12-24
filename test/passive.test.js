const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const THREE = require('three');
const RULES = require('../js/rules');
const { RaceGuard } = require('../raceguard');

// Run the Racer physics from the browser file without WebGL, on a flat endless road.
const source = fs.readFileSync(require.resolve('../js/game.js'), 'utf8');
function section(start, end) {
  const from = source.indexOf(start), to = source.indexOf(end);
  assert.ok(from >= 0 && to > from, 'Missing game.js section: ' + start);
  return source.slice(from, to);
}
const script = new vm.Script([
  section('const PB = window.PB', 'function tntIcon('),
  section('class Racer {', 'function near('),
  '({ Racer, PASSIVES, BOOST_MUL })',
].join('\n'));
const IDS = [...fs.readFileSync(require.resolve('../js/chibi.js'), 'utf8').matchAll(/\{ id: '(\w+)',.*? ult: '/g)].map(m => m[1]);

function setup() {
  const noop = () => {};
  const race = { racers: [], track: { N: 1000 }, time: 0, laps: 3, shake: 0, stats: {}, particles: { emit: noop } };
  const el = { offsetWidth: 0, classList: { add: noop, remove: noop, toggle: noop } };
  const window = { PB: { RULES, audio: { sfx: noop }, buildRacerModel: () => ({ root: new THREE.Group(), body: new THREE.Group() }) } };
  const env = script.runInNewContext({
    window, document: { getElementById: () => el }, THREE, race, state: { diff: 1 }, bigMsg: noop, near: () => false,
    stat: noop, spawnBurst: noop, netEvent: noop, rollItem: () => 'shield', BOT_ROLL_TIME: 1, down: () => false, hit: () => false, vin: { steer: 0 },
    Trail: class { mesh = new THREE.Group(); },
  });
  const track = { N: 1000, W: 12, theme: {}, nearest: () => 500, lateral: () => 0, groundAt: () => ({ y: 0 }), samples: [] };
  for (let i = 0; i < 1000; i++) track.samples.push({ p: new THREE.Vector3(), n: new THREE.Vector3(1, 0, 0), flat: new THREE.Vector3(0, 0, 1), t: new THREE.Vector3(0, 0, 1) });
  const make = id => {
    const r = new env.Racer({ id, ult: 'flame', stats: { speed: 3, accel: 3, handling: 3 } }, true, track, 500, 0, new THREE.Scene(), 1);
    r.updateModel = noop; r.place = 1; r.gauge = 0; r.ult = 0;
    race.racers.push(r);
    return r;
  };
  const run = (r, secs) => { for (let i = 0; i < Math.round(secs * 60); i++) r.update(1 / 60, track, true); };
  return { ...env, race, make, run };
}
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.06 * Math.max(1, Math.abs(b)), `${msg || ''} ${a} is not about ${b}`);

test('every character has exactly one passive with a name and a description', () => {
  const { PASSIVES } = setup();
  assert.equal(IDS.length, 8);
  assert.deepEqual(Object.keys(PASSIVES).sort(), [...IDS].sort());
  for (const p of Object.values(PASSIVES)) {
    assert.ok(p.icon && p.name && p.desc);
    assert.equal(Object.keys(p).length, 4, p.name + ': one effect each');
  }
  assert.equal(new Set(Object.values(PASSIVES).map(p => Object.keys(p)[3])).size, 8, 'all different');
});

test('Nova charges the Booster gauge faster', () => {
  const { make, run } = setup();
  const nova = make('nova'), plain = make('none');
  nova.pos.x = 500; run(nova, 5); run(plain, 5);
  near(plain.gauge, 35); near(nova.gauge, 35 * 1.12);
});

test('Neon charges faster only right behind another racer', () => {
  const { make, run } = setup();
  const neon = make('dusk'), other = make('none');
  const gain = (x, z) => { neon.pos.set(0, 0, 0); neon.speed = 0; neon.gauge = 0; other.pos.set(x, 0, z); run(neon, 1); return neon.gauge; };
  near(gain(0, 10), 9.8, 'behind'); near(gain(0, 40), 7, 'too far'); near(gain(0, -10), 7, 'in front'); near(gain(10, 0), 7, 'alongside');
});

const driftFor = (r, secs) => { r.turbo = 0; r.drifting = true; r.driftDir = 1; r.driftTime = secs; r.speed = 50; };
test('Blaze gets a longer drift turbo, Mira earns it sooner', () => {
  const { make, run } = setup();
  const turbo = (id, secs) => { const r = make(id); driftFor(r, secs); run(r, 1 / 60); return r.turbo; };
  assert.equal(turbo('none', 1), 0.7); assert.equal(turbo('blaze', 1), 1); assert.equal(turbo('blaze', 2.1), 1.5);
  assert.equal(turbo('blaze', 0.8), 0, 'no turbo for a drift that is too short');
  assert.equal(turbo('none', 0.8), 0); assert.equal(turbo('sky', 0.8), 0.7); assert.equal(turbo('sky', 0.7), 0);
  assert.equal(turbo('none', 1.7), 0.7); assert.equal(turbo('sky', 1.7), 1.2);
});

test('Frost recovers from hits in 75% of the time', () => {
  const { make, run } = setup();
  const secs = (id, k) => { const r = make(id); r[k] = 1.2; let t = 0; while (r[k] > 0 && t < 5) { run(r, 1 / 60); t += 1 / 60; } return t; };
  for (const k of ['spin', 'shock', 'burn', 'icy']) { near(secs('none', k), 1.2, k); near(secs('frost', k), 0.9, k); }
});

test('Leaf lands with a longer boost, but only after a real jump', () => {
  const { make } = setup();
  const land = (id, air) => { const r = make(id); r.air = true; r.airTime = air; r.landed(0); return r.turbo; };
  near(land('none', 1), 1); near(land('leaf', 1), 1.4); assert.equal(land('leaf', 0.5), 0);
});

test('Ruby fills the ultimate meter faster and Sunny gets more gauge from boxes', () => {
  const { make } = setup();
  const ruby = make('ruby'), sunny = make('sunny'), plain = make('none');
  ruby.chargeUlt(10); plain.chargeUlt(10);
  assert.equal(plain.ult, 10); assert.equal(ruby.ult, 12);
  sunny.giveItemBox(); plain.giveItemBox();
  assert.equal(plain.gauge, 12); assert.equal(sunny.gauge, 18);
  sunny.gauge = 95; sunny.giveItemBox(); assert.equal(sunny.gauge, 100, 'never above full');
});

test('no passive raises top speed above what the server accepts', () => {
  const { make, run, BOOST_MUL } = setup();
  for (const id of IDS) {
    const r = make(id), plain = make('none');
    assert.equal(r.maxSpeed, plain.maxSpeed);
    r.stage = 3; r.boostMax = 3; r.stageTimer = 9; r.turbo = 9; r.speed = 60; run(r, 3);
    const cap = new RaceGuard(0, [{ id, stats: { speed: 3 } }], 0).r[id].vcap;
    assert.ok(r.speed <= cap && r.speed <= r.maxSpeed * BOOST_MUL[3] * 1.3 + 1e-6, `${id}: ${r.speed}`);
  }
});
