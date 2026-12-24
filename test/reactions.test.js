// How riders react to the race (rideReactions in js/chibi.js) and the race sounds (js/audio.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const THREE = require('three');
const load = f => fs.readFileSync(require.resolve('../js/' + f), 'utf8');

const window = {};
vm.runInNewContext(load('chibi.js'), { window, THREE });
const joint = () => new THREE.Group();
function rider(fps = 60) {
  const pelvis = joint();
  const legs = [-1, 1].map(s => {
    const thigh = joint(), shin = joint(), foot = joint();
    pelvis.add(thigh); thigh.add(shin); shin.add(foot);
    thigh.position.x = s * 0.13; shin.position.y = foot.position.y = -0.33;
    return { s, thigh, shin, foot, a: 0.33, b: 0.33 };
  });
  const m = { root: joint(), upper: joint(), head: joint(), board: joint(), arms: [joint(), joint()], hair: [],
    rig: { legs, pelvis, hip: 0.78, fores: [joint(), joint()] }, hipY: 0.85, idle: { gesture: 'wave', pace: 1, side: 1 },
    anim: { lean: 0, leanV: 0, crouch: 0, sway: 0, swayV: 0, blink: 3 } };
  let frame = 0;
  const feet = () => legs.map(l => l.foot.getWorldPosition(new THREE.Vector3()));
  let first = null;
  function run(secs, opts) {
    for (let i = 0; i < Math.round(secs * fps); i++) {
      const o = typeof opts === 'function' ? opts(i / fps, i) : opts;
      window.PB.animateRider(m, { time: frame++ / fps, dt: 1 / fps, mode: 'ride', speed: 70, steer: 0, drift: 0, stage: 0, ...o });
      first = first || feet();
      feet().forEach((v, k) => assert.ok(v.distanceTo(first[k]) < 1e-6, 'feet stay on the board'));
      for (const j of [m.upper, m.head, ...m.arms, ...m.rig.fores]) assert.ok(Number.isFinite(j.rotation.x + j.rotation.y + j.rotation.z));
    }
  }
  return { m, run, chest: () => m.upper.rotation.x };
}

test('braking leans the rider back at any frame rate; easing off the throttle does not', () => {
  for (const fps of [30, 60, 144]) {
    const b = rider(fps), c = rider(fps);
    b.run(1, {}); c.run(1, {});
    const cruise = b.chest(), hips = b.m.rig.pelvis.position.z;
    b.run(0.7, t => ({ speed: 70 - 75 * t }));
    c.run(0.7, t => ({ speed: 70 - 14 * t }));
    assert.ok(b.chest() < cruise - 0.15 && b.m.rig.pelvis.position.z < hips - 0.03, fps + ' fps brake');
    assert.ok(Math.abs(c.chest() - cruise) < 0.05, fps + ' fps coast');
  }
});

test('braking shows for a remote racer whose speed arrives 15 times a second, without being taken for a crash', () => {
  const r = rider(60);
  r.run(1, {});
  const cruise = r.chest();
  let most = -9;
  r.run(0.7, t => { most = Math.max(most, r.chest()); return { speed: 70 - 5 * Math.floor(t * 15) }; });
  assert.ok(r.chest() < cruise - 0.15 && most < cruise + 0.03);
});

test('a wall throws the rider forward and toward it, then the body settles', () => {
  for (const side of [-1, 1]) {
    const r = rider();
    r.run(1, {});
    const cruise = r.chest();
    r.run(0.12, (t, i) => ({ speed: 50, jolt: i === 0 ? { power: 0.9, side } : null }));
    assert.ok(r.chest() > cruise + 0.12, 'forward');
    assert.ok(r.m.upper.rotation.z * side < -0.1, 'toward the wall');
    r.run(1.5, { speed: 50 });
    assert.ok(Math.abs(r.m.upper.rotation.z) < 0.03);
  }
  const respawn = rider();
  respawn.run(0.5, { falling: true, air: true, hit: true });
  respawn.run(0.02, { speed: 0 });
  assert.ok(Math.abs(respawn.m.anim.jolt) < 1e-9, 'put back on the road at a standstill: not a crash');
});

test('items move the right arm: thrown forward, dropped behind, called from above; then back to riding', () => {
  const after = it => { const r = rider(); r.run(1, {}); const rest = r.m.arms[0].rotation.toArray(); r.run(0.25, t => ({ act: { it, t } }));
    const pose = r.m.arms[0].rotation.clone(); r.run(1.2, {}); assert.ok(Math.abs(r.m.arms[0].rotation.x - rest[0]) < 0.15, it + ' recovers'); return { pose, rest }; };
  let x = after('missile'); assert.ok(x.pose.x < x.rest[0] - 1);
  x = after('mine'); assert.ok(x.pose.x > x.rest[0] + 0.5);
  x = after('emp'); assert.ok(x.pose.z < x.rest[2] - 0.5);
});

test('uphill leans in, downhill leans back, reversing looks behind, the countdown coils up', () => {
  const at = o => { const r = rider(); r.run(1.2, o); return r.m; };
  const flat = at({});
  assert.ok(at({ slope: 0.3 }).upper.rotation.x > flat.upper.rotation.x + 0.1);
  assert.ok(at({ slope: -0.3 }).upper.rotation.x < flat.upper.rotation.x - 0.1);
  const still = at({ speed: 0 });
  assert.ok(at({ speed: -15 }).head.rotation.y < still.head.rotation.y - 0.5);
  assert.ok(at({ speed: 0, ready: 1 }).rig.pelvis.position.y < still.rig.pelvis.position.y - 0.05);
});

test('the winner raises both arms, third place one, and the rest neither', () => {
  const at = place => { const r = rider(); r.run(1.5, t => ({ cheer: { place, t } })); return r.m.arms.map(a => a); };
  const [r1, l1] = at(1), [r3, l3] = at(3), [r8] = at(8);
  assert.ok(r1.rotation.z < -1.6 && l1.rotation.z > 1.6);
  assert.ok(r3.rotation.x < -0.6 && Math.abs(l3.rotation.x) < 0.6);
  assert.ok(r8.rotation.x > -0.2 && r8.rotation.z > -0.9);
});

// ---------- sound: record what the graph is told, without a sound card ----------
function sound(store = {}) {
  const made = [];
  const param = () => ({ value: 0, now: 0, setValueAtTime(v) { this.now = v; }, linearRampToValueAtTime(v) { this.now = v; },
    exponentialRampToValueAtTime(v) { assert.ok(v > 0, 'an exponential ramp cannot reach 0'); this.now = v; }, setTargetAtTime(v) { assert.ok(Number.isFinite(v)); this.now = v; } });
  const node = type => { const n = { type, connect() {}, disconnect() {}, start(t, off) { n.on = true; }, stop() { n.on = false; } };
    for (const k of ['gain', 'frequency', 'Q', 'pan', 'threshold', 'knee', 'ratio', 'attack', 'release']) n[k] = param(); made.push(n); return n; };
  class Ctx { constructor() { this.time = 1; this.sampleRate = 100; this.state = 'running'; this.destination = {}; } get currentTime() { return this.time += 0.05; } resume() {} createBuffer() { return { getChannelData: () => [] }; } }
  for (const k of ['Gain', 'Oscillator', 'BiquadFilter', 'BufferSource', 'DynamicsCompressor', 'StereoPanner']) Ctx.prototype['create' + k] = () => node(k);
  const w = { AudioContext: Ctx, localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }, setTimeout };
  w.window = w;
  vm.runInNewContext(load('audio.js'), w);
  return { A: w.PB.audio, made, store };
}

test('every sound the game asks for exists', () => {
  const names = new Set();
  for (const f of ['game.js', 'hazards.js']) for (const m of load(f).matchAll(/audio\.sfx\(([^;]*)/g)) for (const n of m[1].split(',')[0].matchAll(/'(\w+)'/g)) names.add(n[1]);
  names.delete('boost'); ['boost1', 'boost2', 'boost3'].forEach(n => names.add(n));
  const { A, made } = sound();
  A.init();
  for (const n of names) for (const where of [undefined, { vol: 0.4, pan: -0.7 }]) { const before = made.length; A.sfx(n, where); assert.ok(made.length > before, n); }
});

test('the jet keeps its original pitch and level; spray, scraping and rivals come and go around it', () => {
  const { A } = sound();
  A.init(); A.startEngine();
  const e = A.engine;
  const at = (now, stage = 0) => { A.setEngine(65, stage, now); return { roar: e.roar.gain.now, laser: e.lz.frequency.now, whine: e.w1.frequency.now, spray: e.spray.g.gain.now, scrape: e.scrape.g.gain.now, rival: e.rivals[0].roar.gain.now }; };
  const run = at({});
  assert.equal(run.laser, 150 + 0.5 * 380); assert.equal(run.whine, 700 + 0.5 * 2400);
  assert.ok(Math.abs(run.roar - 0.0625) < 1e-9 && at({}, 3).laser === run.laser + 420);
  for (const now of [{ air: true }, { drift: true }, { scrape: true }]) assert.equal(at(now).laser, run.laser);
  assert.ok(run.spray === 0 && at({ drift: true }).spray > 0 && at({ brake: 1 }).spray > 0 && at({ drift: true, air: true }).spray === 0);
  assert.ok(run.scrape === 0 && at({ scrape: true }).scrape > 0);
  const rival = d => at({ rivals: [{ d, pan: 0.5, speed: 65, stage: 0 }] }).rival;
  assert.ok(rival(1) < run.roar && rival(5) > rival(30) && rival(30) > 0 && at({}).rival === 0);
  A.stopEngine();
  assert.ok(e.started.every(s => s.on === false), 'nothing left running after the race');
});

test('the volume choice is remembered and a broken one is ignored', () => {
  const { A, store } = sound();
  A.init(); A.setVolume(0);
  assert.equal(A.master.gain.now, 0);
  assert.equal(sound(store).A.volume, 0);
  assert.equal(sound({ 'pb-vol': 'x' }).A.volume, 1);
});
