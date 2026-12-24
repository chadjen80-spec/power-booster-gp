const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const THREE = require('three');
const RULES = require('../js/rules');

// game.js is a browser IIFE. Run its input, race loop and physics without WebGL or a room.
const source = fs.readFileSync(require.resolve('../js/game.js'), 'utf8');
function section(start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end);
  assert.ok(from >= 0 && to > from, 'Missing game.js section: ' + start);
  assert.equal(source.lastIndexOf(start), from, 'Ambiguous game.js marker: ' + start);
  assert.equal(source.lastIndexOf(end), to, 'Ambiguous game.js marker: ' + end);
  return source.slice(from, to);
}
const simulation = new vm.Script([
  section('const PB = window.PB', 'function tntIcon('),
  'function tntIcon() {}',
  section('const ITEMS =', 'const renderer ='),
  section('const keys =', 'const menu ='),
  section("net.on('state',", 'let portraits ='),
  section('class Racer {', 'function near('),
  section('function applyItem(', 'function makeNameTag('),
  section('function spawnProjectile(', 'const BOLT_GEO ='),
  section('const BOLT_GEO =', 'function drawEmpTag('),
  section('function clearEmp(', 'let radiantTex ='),
  section('function spawnFire(', 'function mesh0('),
  section('function detonate(', 'function explode('),
  section('function spawnBurst(', 'function updateWorldObjects('),
  section('function updateWorldObjects(', 'function startRace('),
  section('function togglePause(', 'function onPlayerFinish('),
  section('function sortedRacers()', 'const TUT_KEY ='),
  section('function frame(dt)', 'PB.getRace ='),
  '({ Racer, frame, togglePause, GRID_CD })',
].join('\n'));

function makeRace({ online = true, sfx, bigMsg } = {}) {
  const noop = () => {};
  let now = 1000;
  const race = {
    online, paused: false, phase: 'race', time: 0, netT: 0, pidSeq: 0, shake: 0, flash: 0, stats: {},
    start: { state: 'done' }, particles: { update: noop }, scene: new THREE.Scene(),
    boxes: [], projectiles: [], fires: [], bolts: [], mines: [], effects: [],
  };
  const window = new EventTarget();
  const sent = [];
  const handlers = {};
  const net = {
    handlers,
    send: packet => sent.push(packet), isHost: () => false,
    on(type, handler) { handlers[type] = handler; },
  };
  const receive = (...r) => handlers.state({ r });
  window.PB = {
    RULES, net, disposeTree: noop, toon: noop, glow: noop,
    audio: { sfx: sfx ?? noop, setEngine: noop }, fx: { time: { value: 0 } },
    buildRacerModel: () => ({ root: new THREE.Group(), body: new THREE.Group() }),
  };
  const document = Object.assign(new EventTarget(), {
    hidden: false,
    getElementById: () => ({ classList: { toggle: noop, add: noop, remove: noop } }),
    createElement: () => ({}), // canvas for the EMP tag, without drawing its pixels
  });
  const { Racer, frame, togglePause, GRID_CD } = simulation.runInNewContext({
    window, document, net, race, state: { diff: 1 }, rk: {}, THREE, bigMsg: bigMsg ?? noop, near: () => false,
    Trail: class { mesh = new THREE.Group(); update() {} },
    camera: { position: new THREE.Vector3(0, 0, 500) },
    makeOrbitRing: () => Object.assign(new THREE.Group(), { userData: { items: [], fade: 0 } }),
    performance: { now: () => now }, makeNameTag: () => new THREE.Group(), explode: noop,
    drawEmpTag: noop, updateCamera: noop, updatePostFX: noop, updateHUD: noop, renderScene: noop,
  });
  const track = {
    N: 1, W: 12, theme: {}, group: new THREE.Group(), pads: [],
    nearest: () => 0, lateral: () => 0, groundAt: () => ({ y: 0 }),
    samples: [{ p: new THREE.Vector3(), n: new THREE.Vector3(1, 0, 0), flat: new THREE.Vector3(0, 0, 1) }],
  };
  const def = { stats: { speed: 3, accel: 3, handling: 3 } };
  const player = new Racer(def, true, track, 0, 0, new THREE.Scene(), 1);
  Object.assign(race, { track, player, racers: [player], cd: GRID_CD });
  player.updateModel = noop;
  player.speed = 55;
  function step(dt = 1 / 60) {
    now += dt * 1000;
    frame(dt);
    return { ...player.input };
  }
  const key = (code, down, repeat = false) =>
    window.dispatchEvent(Object.assign(new Event(down ? 'keydown' : 'keyup'), { code, repeat }));
  return { race, player, net, sent, receive, step, key, togglePause, input: window.PB.input, window, document };
}

const neutral = { throttle: 0, brake: 0, steer: 0, drift: false };

for (const event of ['blur', 'pagehide', 'visibilitychange']) {
  test(event + ' releases held controls and discards unprocessed race actions', () => {
    const { window, document, race, player, step, key, input, sent } = makeRace();
    key('KeyW', true);
    key('ArrowLeft', true);
    document.dispatchEvent(new Event('visibilitychange')); // still visible
    assert.deepEqual(step(), { ...neutral, throttle: 1, steer: 1 });
    player.item = 'shield';
    key('ShiftLeft', true);
    input.tap('KeyJ');
    input.setSteer(-0.7);
    if (event === 'visibilitychange') {
      document.hidden = true;
      document.dispatchEvent(new Event(event));
      key('KeyW', true); // a key event delivered while hidden must not rearm the throttle
      document.hidden = false;
      document.dispatchEvent(new Event(event));
    } else window.dispatchEvent(new Event(event));
    if (event === 'pagehide') window.dispatchEvent(new Event('pageshow'));
    race.netT = 0;
    assert.deepEqual(step(), neutral);
    const state = sent.at(-1).r[0];
    assert.equal(state.th, 0);
    assert.equal(state.str, 0);
    assert.equal(player.item, 'shield');
    assert.equal(player.stage, 0);
    key('KeyW', true);
    key('ArrowRight', true);
    assert.deepEqual(step(), { ...neutral, throttle: 1, steer: -1 }, 'fresh keys work after a lost keyup');
  });
}

test('keyboard repeat after focus loss cannot resume throttle or consume an item', () => {
  const { window, player, step, key } = makeRace({ online: false });
  player.item = 'shield';
  key('ArrowUp', true);
  assert.equal(step().throttle, 1);
  key('ArrowUp', true, true);
  assert.equal(step().throttle, 1, 'repeat does not interrupt a normal hold');
  window.dispatchEvent(new Event('blur'));
  window.dispatchEvent(new Event('focus'));
  key('ArrowUp', true, true);
  key('KeyE', true, true);
  assert.deepEqual(step(), neutral);
  assert.equal(player.item, 'shield');
  for (const code of ['ArrowUp', 'KeyE']) {
    key(code, false);
    key(code, true);
  }
  assert.equal(step().throttle, 1);
  assert.ok(player.shield > 0);
});

test('a throttle press interrupted by blur cannot trigger a perfect start', () => {
  const { window, race, key, step } = makeRace();
  race.start.state = 'wait';
  key('KeyW', true);
  window.dispatchEvent(new Event('blur'));
  assert.equal(step().throttle, 0);
  assert.equal(race.start.state, 'wait');
  key('KeyW', true);
  step();
  assert.equal(race.stats.perfectstart, 1);
});

for (const fps of [30, 60, 120]) {
  test('holding brake through a short jump coasts until landing at ' + fps + ' fps', () => {
    const { player, key, step } = makeRace();
    const coast = makeRace();
    for (const rider of [player, coast.player]) {
      rider.speed = 16;
      rider.launch();
    }
    key('ArrowDown', true);
    for (let i = 0; i < fps && player.air; i++) {
      step(1 / fps);
      coast.step(1 / fps);
    }
    assert.equal(player.air, false);
    assert.ok(player.speed > 0, 'a slow jump must not turn into reverse in midair');
    assert.equal(player.turbo, 0);
    assert.equal(coast.player.turbo, 0);
    assert.ok(Math.abs(player.speed - coast.player.speed) < 1e-9);
    assert.ok(Math.abs(player.pos.z - coast.player.pos.z) < 1e-9);
    assert.equal(step(1 / fps).brake, 1);
    coast.step(1 / fps);
    assert.ok(player.speed < coast.player.speed, 'held brake takes effect on the ground');
  });
}

test('releasing the touch brake in flight leaves only throttle active on landing', () => {
  const { player, input, step } = makeRace();
  player.speed = 16;
  player.launch();
  input.setTouchMode(true);
  input.hold('KeyW', true);
  input.hold('KeyS', true);
  for (let i = 0; i < 18; i++) step();
  assert.ok(player.air && player.speed > 0);
  input.hold('KeyS', false);
  for (let i = 0; i < 60 && player.air; i++) step();
  assert.equal(player.air, false);
  assert.equal(player.turbo, 0);
  const landedSpeed = player.speed;
  assert.deepEqual(step(), { ...neutral, throttle: 1 });
  assert.ok(player.speed > landedSpeed);
});

test('airborne turbo keeps pushing through a brake press until touchdown', () => {
  const { player, input, step } = makeRace();
  player.speed = 16;
  player.launch();
  player.turbo = 1;
  input.setTouchMode(true);
  input.hold('KeyS', true);
  step();
  assert.ok(player.air && player.speed > 16);
  for (let i = 0; i < 60 && player.air; i++) step();
  assert.ok(!player.air && player.turbo > 0);
  const landedSpeed = player.speed;
  step();
  assert.ok(player.speed < landedSpeed, 'ground braking still takes priority over drift turbo');
});

for (const fps of [30, 60, 120]) {
  test('a 600 ms jump earns no turbo or bonus charge at ' + fps + ' fps', () => {
    const { player, race, step } = makeRace({ online: false });
    const ground = makeRace({ online: false });
    for (const rider of [player, ground.player]) {
      rider.def.ult = 'glide'; // Enable the meter without activating Wind Glide.
      rider.ult = 0;
      rider.speed = 21;
    }
    player.launch();
    for (let i = 0; i < fps && player.air; i++) {
      step(1 / fps);
      ground.step(1 / fps);
    }
    assert.ok(!player.air && Math.abs(player.airTime - 0.6) < 1e-9);
    assert.equal(race.stats.air ?? 0, 0);
    assert.equal(player.turbo, 0);
    assert.equal(player.ult, ground.player.ult, 'only passive charge');
  });

  test('landing turbo announces AIR BOOST only beyond one second at ' + fps + ' fps', () => {
    for (const speed of [55, 60]) {
      const messages = [];
      const { player, race, step } = makeRace({ online: false, bigMsg: text => messages.push(text) });
      player.speed = speed;
      player.launch();
      for (let i = 0; i < 2 * fps && player.air; i++) step(1 / fps);
      assert.ok(!player.air && player.turbo > 0);
      assert.equal(race.stats.air, 1);
      if (speed === 55) assert.ok(Math.abs(player.airTime - 1) < 1e-9);
      else assert.ok(player.airTime > 1);
      assert.equal(messages.includes('AIR BOOST!'), speed > 55);
    }
  });
}

for (const fps of [30, 60, 120, 144, 'variable']) {
  test('jump rewards count only the airborne part of the landing frame at ' + fps + ' fps', () => {
    const intervals = fps === 'variable' ? [1 / 60, 1 / 95, 1 / 30, 1 / 144] : [1 / fps];
    for (const speed of [20.99, 21, 22]) {
      const { player, race, step } = makeRace({ online: false });
      player.speed = speed;
      player.launch();
      const duration = 2 * player.vy / 34; // return to the launch height under constant gravity
      for (let i = 0; i < 150 && player.air; i++) step(intervals[i % intervals.length]);
      assert.equal(player.air, false);
      assert.ok(Math.abs(player.airTime - duration) < 1e-9, 'duration at speed ' + speed);
      const earns = speed > 21;
      assert.equal(race.stats.air ?? 0, earns ? 1 : 0);
      assert.ok(Math.abs(player.turbo - (earns ? 0.5 + duration * 0.5 : 0)) < 1e-9);
    }
  });
}

test('touchdown at the start of a frame cannot extend a jump above 600 ms', () => {
  const { player, step } = makeRace();
  Object.assign(player, { air: true, airTime: 0.6, vy: -6 });
  player.pos.y = 0;
  step(0.05);
  assert.ok(!player.air && player.airTime === 0.6);
  assert.equal(player.turbo, 0);
});

test('a board already below the road gains no extra flight time', () => {
  const { player, race, step } = makeRace();
  Object.assign(player, { air: true, airTime: 0.59, vy: -0.1 });
  race.track.groundAt = () => ({ y: 0.1 });
  step(0.02);
  assert.ok(!player.air && player.airTime === 0.59);
  assert.equal(player.pos.y, 0.1);
  assert.equal(player.turbo, 0);
});

test('a rising road meets the board partway through the landing frame', () => {
  const { player, race, step } = makeRace();
  Object.assign(player, { air: true, airTime: 0.59, speed: 10.06, vy: 0 });
  player.pos.y = 0.05;
  race.track.groundAt = pos => ({ y: pos.z * 0.5 });
  step(0.02);
  assert.ok(!player.air && player.airTime > 0.59 && player.airTime < 0.6);
  assert.equal(player.turbo, 0);
});

test('a zero-time frame cannot land a board moving up from the ramp', () => {
  const { player, step } = makeRace();
  player.launch();
  step(0);
  assert.ok(player.air && player.vy > 0);
  assert.equal(player.airTime, 0);
});

test('a long jump awards turbo even with brake held and uses it on release', () => {
  const { player, race, key, step } = makeRace();
  player.launch();
  key('KeyS', true);
  for (let i = 0; i < 90 && player.air; i++) step();
  assert.ok(!player.air && player.airTime > 0.6);
  assert.equal(race.stats.air, 1);
  assert.ok(player.turbo > 0);
  const landedSpeed = player.speed;
  step();
  assert.ok(player.speed < landedSpeed);
  const brakingSpeed = player.speed;
  key('KeyS', false);
  step();
  assert.ok(player.turbo > 0 && player.speed > brakingSpeed);
});

for (const fps of [20, 30, 60, 120]) {
  test('a boosted ramp exit launches once across a gap at ' + fps + ' fps', () => {
    let jumps = 0;
    const { race, player, step } = makeRace({ online: false, sfx: name => {
      if (name === 'jump') jumps++;
    } });
    const ramp = { lipY: 2 };
    race.track.groundAt = ({ z }) => z <= 0
      ? { y: 2 + z * 0.2, ramp }
      : { y: 0, hole: z >= 6.25 && z < 28.75 ? 'gap' : false };
    player.pos.z = -1.3;
    player.speed = 140;
    player.startBoost();
    player.turbo = 1;
    step(1 / 120);
    assert.equal(player.onRamp, ramp);
    assert.ok(player.pos.y < ramp.lipY);
    step(1 / fps);
    assert.equal(player.pos.z >= 6.25, fps === 20, 'only the longest frame reaches the gap directly');
    assert.ok(player.air && player.vy > 0 && !player.onRamp);
    assert.equal(player.pos.y, ramp.lipY, 'takeoff starts at the lip even between frames');
    for (let i = 0; i < 3 * fps && player.air && !player.falling; i++) step(1 / fps);
    assert.ok(!player.air && !player.falling && player.pos.z > 28.75);
    step(1 / fps);
    assert.equal(jumps, 1);
    assert.equal(race.stats.air, 1);
  });
}

test('a grounded pit entry still causes a fall even when leaving a ramp at speed', () => {
  const { player, race, step } = makeRace();
  player.onRamp = {};
  race.track.groundAt = () => ({ y: 0, hole: 'pit' });
  step();
  assert.ok(player.falling && !player.air);
  assert.equal(race.stats.air, undefined);
  race.track.safeIdx = () => 0;
  race.track.groundAt = () => ({ y: 0 });
  for (let i = 0; i < 90 && player.falling; i++) step();
  player.speed = 30;
  step();
  assert.ok(!player.falling && !player.air && !player.onRamp);
});

test('a slow exit into a gap clears the ramp without launching', () => {
  const { player, race, step } = makeRace();
  player.onRamp = { lipY: 2 };
  player.speed = 12;
  race.track.groundAt = () => ({ y: 0, hole: 'gap' });
  step();
  assert.ok(player.air && player.vy === 0 && !player.onRamp);
});

test('leaving through the base of a ramp does not launch a wrong-way rider', () => {
  const { player, step } = makeRace();
  player.onRamp = { lipY: 2 };
  player.heading = player.moveHeading = Math.PI;
  step();
  assert.ok(player.pos.z < 0 && !player.air && !player.onRamp);
});

test('rolling off a gap without a ramp gives no launch or landing reward', () => {
  const { player, race, step } = makeRace();
  race.track.groundAt = () => ({ y: 0, hole: 'gap' });
  step();
  assert.ok(player.air && player.vy === 0);
  for (let i = 0; i < 30 && !player.falling; i++) step();
  assert.ok(player.falling);
  assert.equal(race.stats.air, undefined);
});

test('a normal jump after a failed glide earns its own landing boost and uses normal steering', () => {
  const { race, player, key, step } = makeRace({ online: false });
  player.def.ult = 'glide';
  race.track.safeIdx = () => 0;
  race.track.groundAt = () => ({ y: 0, hole: 'gap' });
  player.launch();
  for (let i = 0; i < 12; i++) step();
  assert.ok(player.air && player.airTime > 0);
  player.startUltimate();
  assert.equal(player.glided, true);
  for (let i = 0; i < 240 && !player.falling; i++) step();
  assert.equal(player.falling, true, 'the glide should descend into the gap');
  assert.equal(player.serialize().gl, undefined);
  race.track.groundAt = () => ({ y: 0 });
  for (let i = 0; i < 100 && player.falling; i++) step();
  assert.equal(player.falling, false, 'the fall should end in a respawn');
  assert.ok(player.respawnT > 0);
  assert.equal(player.air, false);
  assert.equal(player.glided, false);
  assert.equal(player.airTime, 0);
  assert.equal(player.stage, 0);
  assert.equal(player.turbo, 0);
  assert.equal(race.stats.air, undefined);

  player.speed = 55;
  player.launch();
  assert.equal(player.serialize().gl, undefined);
  const heading = player.heading;
  key('KeyA', true);
  step();
  const turn = player.heading - heading;
  key('KeyA', false);
  for (let i = 0; i < 120 && player.air; i++) step();
  assert.equal(player.air, false, 'the next normal jump should land');
  assert.ok(player.airTime > 0.6);
  assert.equal(race.stats.air, 1);
  assert.ok(player.turbo > 0);
  assert.ok(Math.abs(turn - player.turnRate * 0.45 / 60) < 1e-9);
});

test('a successful glide still lands without a jump reward', () => {
  const { race, player, step } = makeRace({ online: false });
  player.def.ult = 'glide';
  player.startUltimate();
  for (let i = 0; i < 240 && player.air; i++) step();
  assert.equal(player.air, false, 'the glide should land on the flat track');
  assert.ok(player.airTime > 0.6);
  assert.equal(player.ult, 0);
  assert.equal(player.turbo, 0);
  assert.equal(race.stats.air, undefined);
});

test('falling discards boost and item presses through respawn but preserves held throttle', () => {
  const { race, player, sent, key, input, step } = makeRace();
  race.track.safeIdx = () => 0;
  player.gauge = 50;
  player.item = 'shield';
  key('KeyW', true);
  player.startFall();
  key('ShiftLeft', true);
  key('KeyE', true);
  for (let i = 0; i < 90 && player.falling; i++) {
    if (i > 0) { input.tap('KeyK'); input.tap('KeyJ'); }
    step();
  }
  assert.equal(player.falling, false);
  assert.equal(player.gauge, 50);
  assert.deepEqual({ ...player.input }, neutral);
  assert.equal(step().throttle, 1);
  assert.equal(player.stage, 0);
  assert.equal(player.item, 'shield');
  assert.equal(sent.some(m => m.e === 'item'), false);
  input.tap('KeyK');
  input.tap('KeyJ');
  step();
  assert.equal(player.stage, 1);
  assert.equal(player.item, null);
  assert.ok(player.shield > 0);
  assert.equal(sent.filter(m => m.e === 'item').length, 1);
});

for (const mode of ['bot', 'autopilot']) {
  test(mode + ' resumes after a fall while item roulette and status timers continue', () => {
    const { race, player, step } = makeRace({ online: false });
    race.track.safeIdx = () => 0;
    race.track.holes = [];
    if (mode === 'bot') { player.isPlayer = false; player.ctrl = 'bot'; }
    else race.autopilot = true;
    player.laneTimer = 5;
    player.pendingItem = 'turbo';
    player.rolling = 0.01;
    player.shield = 3;
    player.startFall();
    for (let i = 0; i < 90 && player.falling; i++) step();
    assert.equal(player.falling, false);
    assert.equal(player.item, 'turbo');
    assert.ok(player.shield > 0 && player.shield < 2);
    assert.equal(player.laneTimer, 5);
    assert.equal(step().throttle, 1);
    assert.ok(player.laneTimer < 5);
  });
}

function addBox(race, pos) {
  const box = { active: true, mesh: new THREE.Group(), baseY: 1, phase: 0 };
  box.mesh.position.copy(pos);
  race.boxes.push(box);
  return box;
}

test('a falling racer leaves the item box above them available until back on the road', () => {
  const { race, player, step } = makeRace();
  const boxIdx = player.idx;
  const box = addBox(race, race.track.samples[boxIdx].p);
  race.track.safeIdx = () => boxIdx;
  player.gauge = 50;
  player.speed = 0;
  player.launch();
  player.vy = -10;
  player.pos.y = -6;
  player.startFall();
  step();
  assert.ok(player.air && player.falling);
  assert.equal(box.active, true);
  assert.equal(box.mesh.visible, true);
  assert.equal(player.gauge, 50);
  assert.equal(player.rolling, 0);
  assert.equal(race.stats.boxes, undefined);
  for (let i = 0; i < 90 && player.falling; i++) step();
  assert.equal(player.falling, false);
  assert.equal(player.idx, boxIdx);
  assert.equal(box.active, false);
  assert.equal(box.mesh.visible, false);
  assert.equal(player.gauge, 62);
  assert.ok(player.rolling > 0);
  assert.equal(race.stats.boxes, 1);
});

test('a falling remote racer cannot hide a box from a jumper in the same frame', () => {
  const { race, player, remote, step, receive } = onlineGrid();
  step(0.05); // GO
  race.racers = [remote, player];
  player.pos.copy(remote.pos);
  player.launch();
  const box = addBox(race, remote.pos);
  receive({ ...remote.serialize(), a: 2, y: -8 });
  step();
  assert.equal(remote.falling, true);
  assert.equal(remote.rolling, 0);
  assert.ok(player.air && !player.falling);
  assert.equal(box.active, false);
  assert.equal(race.stats.boxes, 1);
});

test('a remote racer can hide a box again once the network reports a return to the road', () => {
  const { race, remote, step, receive } = onlineGrid();
  step(0.05);
  const box = addBox(race, remote.pos);
  const packet = remote.serialize();
  receive({ ...packet, a: 2, y: -8 });
  step();
  assert.equal(box.active, true);
  receive({ ...packet, a: 0, y: 0 });
  step();
  assert.equal(remote.falling, false);
  assert.equal(box.active, false);
  assert.equal(race.stats.boxes, undefined);
});

for (const ctrl of ['local', 'bot']) {
  test('a boost pad at the same track index only boosts a ' + ctrl + ' racer after respawn', () => {
    const { race, player, step } = makeRace({ online: false });
    if (ctrl === 'bot') { player.ctrl = 'bot'; player.isPlayer = false; race.track.holes = []; }
    const pad = { idx: player.idx, lat: 0, half: 2 };
    race.track.pads.push(pad);
    race.track.safeIdx = () => pad.idx;
    player.startFall();
    step();
    assert.equal(player.stage, 0);
    assert.equal(player.turbo, 0);
    player.respawn(race.track);
    assert.equal(player.idx, pad.idx);
    step();
    assert.equal(player.stage, 3);
    assert.equal(player.turbo, 1);
  });
}

function recordActions(player) {
  const actions = [];
  player.startBoost = () => actions.push('perfect start');
  player.activateBooster = () => { actions.push('boost'); return true; };
  player.useItem = () => actions.push('item');
  return actions;
}

test('online pause ends a held drift once and sends neutral controls until resume', () => {
  const { race, player, sent, key, step } = makeRace();
  key('KeyW', true);
  key('KeyA', true);
  key('Space', true);
  for (let i = 0; i < 60; i++) step();
  assert.equal(player.drifting, true);
  key('Escape', true);
  key('KeyS', true);
  race.netT = 0; // force a state packet on the first paused frame
  const count = sent.length;
  assert.deepEqual(step(), neutral);
  assert.equal(race.paused, true);
  assert.equal(player.drifting, false);
  assert.equal(sent.length, count + 1);
  const { th, str, dr } = sent.at(-1).r[0];
  assert.deepEqual([th, str, dr], [0, 0, 0]);
  const turbo = player.turbo;
  assert.ok(turbo > 0);
  for (let i = 0; i < 4; i++) assert.deepEqual(step(), neutral);
  assert.ok(player.turbo < turbo, 'online physics must continue');
  assert.equal(race.stats.drift, 1);
  for (const code of ['Escape', 'KeyA', 'Space', 'KeyS']) key(code, false);
  key('KeyP', true);
  assert.deepEqual(step(), { ...neutral, throttle: 1 });
  assert.equal(race.paused, false);
});

test('an item pressed alongside Escape is ignored both on pause and resume', () => {
  const { race, player, key, step, togglePause } = makeRace();
  const actions = recordActions(player);
  key('KeyE', true);
  key('Escape', true);
  step();
  assert.equal(race.paused, true);
  togglePause(false);
  step();
  assert.deepEqual(actions, []);
});

test('boost and item presses during online pause do not fire on resume', () => {
  const { player, key, input, step, togglePause } = makeRace();
  const actions = recordActions(player);
  togglePause(true);
  key('KeyE', true);
  input.tap('KeyK');
  step();
  key('KeyE', false);
  togglePause(false);
  step();
  assert.deepEqual(actions, []);
  key('KeyE', true);
  input.tap('KeyK');
  step();
  assert.deepEqual(actions, ['boost', 'item']);
});

test('keyboard resume discards actions from the same paused frame but keeps held throttle', () => {
  const { race, player, key, input, step, togglePause } = makeRace();
  race.start.state = 'wait';
  const actions = recordActions(player);
  togglePause(true);
  step();
  key('KeyW', true);
  key('KeyE', true);
  input.tap('KeyK');
  key('Escape', true);
  assert.deepEqual(step(), { ...neutral, throttle: 1 });
  assert.equal(race.paused, false);
  assert.deepEqual(actions, []);
  assert.equal(race.start.state, 'wait', 'held throttle should not earn a perfect start');
  key('KeyW', false);
  key('KeyW', true);
  step();
  assert.deepEqual(actions, ['perfect start']);
});

test('offline resume button accepts only actions pressed after the click, even before the next frame', () => {
  const { race, player, key, input, step, togglePause } = makeRace({ online: false });
  const actions = recordActions(player);
  togglePause(true);
  step();
  assert.equal(race.time, 0);
  key('KeyE', true);
  key('KeyE', false);
  key('Escape', true);
  togglePause(false);
  input.tap('KeyK');
  step();
  assert.equal(race.paused, false);
  assert.deepEqual(actions, ['boost']);
});

for (const [code, action] of [['Space', 'drift'], ['KeyW', 'throttle'], ['KeyS', 'brake']]) {
  test('overlapping touch and keyboard holds keep ' + action + ' until both are released', () => {
    for (const keyboardFirst of [true, false]) {
      const { input, key, step } = makeRace();
      key(code, true);
      input.setTouchMode(true);
      input.hold(code, true);
      assert.ok(step()[action]);
      if (keyboardFirst) key(code, false);
      else input.hold(code, false);
      const remaining = step();
      assert.ok(remaining[action], 'the remaining control is still held');
      if (code === 'Space') assert.equal(remaining.throttle, keyboardFirst ? 1 : 0);
      if (keyboardFirst) input.hold(code, false);
      else key(code, false);
      assert.deepEqual(step(), neutral);
    }
  });
}

test('switching to touch steering during keyboard drift does not trigger a perfect start', () => {
  const { input, key, player, race, step } = makeRace();
  race.start.state = 'wait';
  key('Space', true);
  input.setTouchMode(true);
  input.setSteer(0.8);
  assert.deepEqual(step(), { ...neutral, steer: 0.8, drift: true });
  assert.equal(race.start.state, 'wait');
  assert.equal(player.stage, 0);
  input.hold('Space', true);
  key('Space', false);
  assert.deepEqual(step(), { ...neutral, steer: 0.8, drift: true, throttle: 1 });
  assert.equal(race.stats.perfectstart, 1);
});

test('touch drift remains continuous when a late Space keyup arrives', () => {
  const { input, key, player, step, window } = makeRace();
  key('Space', true);
  key('KeyA', true);
  step();
  assert.ok(player.drifting);
  input.setTouchMode(true);
  input.setSteer(1);
  input.hold('Space', true);
  key('Space', false);
  key('KeyA', false);
  step();
  assert.ok(player.drifting && player.driftTime > 1 / 60);
  window.dispatchEvent(new Event('blur'));
  assert.deepEqual(step(), neutral);
});

test('online pause ignores touch steering and releases made in the menu persist on resume', () => {
  const { input, step, togglePause } = makeRace();
  input.setTouchMode(true);
  input.setSteer(-0.75);
  input.hold('Space', true);
  assert.deepEqual(step(), { ...neutral, throttle: 1, steer: -0.75, drift: true });
  togglePause(true);
  assert.deepEqual(step(), neutral);
  input.setSteer(1);
  input.hold('KeyW', true);
  assert.deepEqual(step(), neutral);
  input.setSteer(null);
  input.hold('Space', false);
  input.hold('KeyW', false);
  togglePause(false);
  assert.deepEqual(step(), neutral);
  input.setSteer(0.5);
  input.hold('KeyW', true);
  assert.deepEqual(step(), { ...neutral, throttle: 1, steer: 0.5 });
});

// The 4.2 s clock shows GO at 1.0. Let the game accumulate real frame deltas
// across an offline pause instead of setting the clock directly at the boundary.
function countdown(fps) {
  let frame = 0;
  const cues = [];
  const { race, player, step, togglePause, key, input, receive, net } = makeRace({
    online: false,
    sfx(name) { if (name === 'count' || name === 'go') cues.push([name, frame]); },
  });
  race.phase = 'countdown';
  race.start.state = 'wait';
  player.speed = 0;
  const light = new THREE.Color();
  race.track.startLights = [{ material: { color: light } }];
  function advanceTo(target) {
    while (frame < target) {
      frame++;
      step(1 / fps);
    }
  }
  advanceTo(fps);
  togglePause(true);
  const before = race.cd;
  step(1 / fps);
  assert.equal(race.cd, before);
  togglePause(false);
  return { race, player, key, input, light, cues, step, receive, net, advanceTo, go: Math.round(3.2 * fps) };
}

for (const device of ['keyboard', 'touch']) {
  test(device + ' throttle and brake keep a false start stationary until one is released', () => {
    for (const release of ['KeyS', 'KeyW']) {
      const { race, player, input, key, advanceTo, go } = countdown(60);
      const hold = device === 'keyboard' ? key : input.hold;
      input.setTouchMode(device === 'touch');
      hold('KeyW', true);
      hold('KeyS', true);
      const start = player.pos.clone();
      advanceTo(go + 6);
      assert.equal(race.start.state, 'early');
      assert.equal(player.speed, 0);
      assert.ok(player.pos.equals(start));
      hold(release, false);
      advanceTo(go + 7);
      assert.ok(release === 'KeyS' ? player.speed > 0 : player.speed < 0);
      assert.equal(race.stats.perfectstart, undefined);
    }
  });
}

test('braking with throttle held stops in either direction without crossing zero', () => {
  for (const fps of [30, 60, 120]) {
    for (const speed of [4, -4]) {
      const { player, key, step } = makeRace();
      player.speed = speed;
      key('ArrowUp', true);
      key('ArrowDown', true);
      step(1 / fps);
      assert.ok(Math.abs(player.speed) < 4 && player.speed * speed > 0);
      for (let i = 1; i < fps / 10; i++) {
        step(1 / fps);
        assert.ok(player.speed * speed >= 0);
      }
      assert.equal(player.speed, 0);
    }
  }
});

test('touch drift with brake stops even during a drift turbo, then brake alone reverses', () => {
  for (const turbo of [0, 0.5]) {
    const { player, input, step } = makeRace();
    player.speed = 2;
    player.turbo = turbo;
    input.setTouchMode(true);
    input.hold('Space', true);
    input.hold('KeyS', true);
    step();
    assert.ok(player.speed > 0 && player.speed < 2);
    step();
    assert.equal(player.speed, 0);
    input.hold('Space', false);
    step();
    assert.ok(player.speed < 0);
  }
});

test('perfect start still pushes forward with the touch brake held', () => {
  const { race, player, input, advanceTo, go } = countdown(120);
  input.setTouchMode(true);
  input.hold('KeyS', true);
  advanceTo(go - 1);
  assert.equal(player.speed, 0);
  input.hold('Space', true);
  advanceTo(go + 1);
  assert.equal(race.stats.perfectstart, 1);
  assert.equal(player.stage, 3);
  assert.ok(player.speed > 0);
});

test('a frame spanning GO only spends the post-start time on acceleration and boost', () => {
  const { race, player, key, step, advanceTo, go } = countdown(60);
  advanceTo(go - 1);
  key('KeyW', true);
  step(1 / 60 + 0.02);
  assert.equal(race.phase, 'race');
  assert.equal(player.stage, 3);
  assert.ok(Math.abs(race.time - 0.02) < 1e-9);
  assert.ok(Math.abs(player.stageDur - player.stageTimer - race.time) < 1e-9);
  assert.ok(player.speed > 0);
});

test('a long frame crossing GO does not extend the 350 ms perfect start window', () => {
  for (const ms of [350, 351]) {
    const { race, input, step, advanceTo, go } = countdown(60);
    advanceTo(go - 1);
    step(1 / 60 + 0.02); // 20 ms into the race
    for (let i = 0; i < 6; i++) step(0.05);
    assert.ok(Math.abs(race.time - 0.32) < 1e-9);
    input.setTouchMode(true);
    input.hold('Space', true);
    step((ms - 320) / 1000);
    assert.equal(race.stats.perfectstart ?? 0, ms === 350 ? 1 : 0, 'press at ' + ms + ' ms');
  }
});

function onlineGrid(ctrl = 'remote') {
  const { race, player, step, receive, net, advanceTo, go } = countdown(60);
  advanceTo(go - 3);
  race.online = true;
  const track = race.track;
  // The local racer is four samples behind the line, the remote one is nine back.
  track.N = 20;
  track.samples = Array.from({ length: track.N }, (_, i) => ({
    ...track.samples[0], p: new THREE.Vector3(0, 0, (i - track.N) * 2.5),
  }));
  track.nearest = (_pos, idx) => idx;
  track.heightAt = () => 0;
  player.netId = 'local';
  player.idx = track.N - 4;
  player.pos.copy(track.samples[player.idx].p);
  const remote = new player.constructor(player.def, false, track, track.N - 9, 0,
    new THREE.Scene(), 1, { ctrl, netId: 'remote' });
  remote.updateModel = () => {};
  race.racers.push(remote);
  return { race, player, remote, step, receive, net };
}

for (const handoff of ['player leaves', 'host migration', 'disconnect']) {
  test('a bot keeps the last visible heading during a jump when control changes (' + handoff + ')', () => {
    const { race, remote, net, step, receive } = onlineGrid(handoff === 'host migration' ? 'bot' : 'remote');
    race.track.holes = [];
    step(0.05); // GO
    receive({ ...remote.serialize(), h: Math.PI / 2, s: 40, a: 1, y: 5, vy: 2 });
    for (let i = 0; i < 8; i++) step();
    const from = remote.pos.clone(), heading = remote.heading;
    assert.ok(remote.air && !remote.auth && heading > 1);
    if (handoff === 'disconnect') net.handlers.disconnect();
    else {
      net.isHost = () => true;
      net.handlers.left({ id: handoff === 'player leaves' ? remote.netId : 'previous-host' });
    }
    assert.ok(remote.auth && remote.ctrl === 'bot');
    assert.ok(remote.pos.equals(from), 'do not rewind a packet that was already displayed');
    step();
    assert.ok(remote.air && remote.speed > 0);
    const travel = Math.atan2(remote.pos.x - from.x, remote.pos.z - from.z);
    assert.ok(Math.cos(travel - heading) > 1 - 1e-9, 'takeover must not redirect the jump along the starting grid');
    for (let i = 0; i < 90 && remote.air; i++) step();
    assert.ok(!remote.air && !remote.falling);
    assert.ok(Math.cos(remote.moveHeading - heading) > 1 - 1e-9, 'carry the jump direction through landing');
  });
}

for (const handoff of ['player leaves', 'host migration', 'disconnect']) {
  test('the last landing before a frame is applied once on bot takeover (' + handoff + ')', () => {
    const { race, remote, net, step, receive } = onlineGrid(handoff === 'host migration' ? 'bot' : 'remote');
    race.track.holes = [];
    step(0.05);
    remote.def.ult = 'glide';
    const packet = remote.serialize();
    receive({ ...packet, a: 1, airT: 0.84, y: 0.01, vy: -5 });
    step();
    assert.ok(remote.air && !remote.auth);
    let poses = 0;
    remote.updateModel = () => { poses++; };
    receive({ ...packet, a: 1, airT: 0.85, y: 0.005, vy: -6 });
    const landing = { ...packet, l: 1, i: 0, z: race.track.samples[0].p.z, h: 0.5, s: 30, tu: 0.93, u: 42 };
    receive(landing);
    if (handoff === 'disconnect') net.handlers.disconnect();
    else {
      net.isHost = () => true;
      net.handlers.left({ id: handoff === 'player leaves' ? remote.netId : 'previous-host' });
    }
    assert.ok(remote.auth && !remote.air);
    assert.equal(remote.net, null);
    assert.equal(remote.idx, 0);
    assert.equal(remote.pos.z, landing.z);
    assert.equal(remote.heading, landing.h);
    assert.equal(remote.ult, 42);
    assert.equal(poses, 0);
    receive({ ...packet, a: 1, airT: 0.8 }); // an old source cannot replace the new authority
    step();
    assert.equal(poses, 1);
    assert.equal(remote.lap, 1);
    assert.ok(Math.abs(remote.turbo - (0.93 - 1 / 60)) < 1e-9);
    assert.ok(remote.ult >= 42 && remote.ult < 43, 'no duplicate landing charge');
  });
}

function gridAtLapLine(ctrl) {
  const grid = onlineGrid(ctrl);
  const { race, remote, step } = grid;
  const track = race.track;
  race.laps = 3;
  track.holes = [];
  // Straight section wrapping from negative z to zero at the lap line.
  for (let i = 0; i < track.N / 2; i++) track.samples[i].p.z = i * 2.5;
  track.nearest = pos => (Math.round(pos.z / 2.5) + track.N) % track.N;
  step(0.05);
  remote.idx = track.N - 2;
  remote.pos.copy(track.samples[remote.idx].p);
  return grid;
}

for (const inventory of ['held', 'rolling']) {
  test('a finishing bot discards its ' + inventory + ' item while continuing to drive', () => {
    const { race, remote, net, step } = gridAtLapLine('bot');
    const sent = [];
    net.send = m => sent.push(m);
    net.isHost = () => true;
    race.items = true;
    race.netT = 1 / 15;
    Object.assign(remote, { lap: race.laps, idx: race.track.N - 1, speed: 30, turbo: 1 });
    remote.pos.z = -1.5;
    if (inventory === 'held') Object.assign(remote, { item: 'shield', aiItemTimer: 0.04 });
    else Object.assign(remote, { pendingItem: 'shield', rolling: 0.04 });
    step();
    assert.ok(remote.finished);
    assert.ok(sent.some(m => m.t === 'state' && m.r.some(p =>
      p.id === remote.netId && p.f === 1 && !p.botItem && !p.botRoll)), 'share the finish on this frame');
    const finishTime = remote.finishTime, z = remote.pos.z;
    for (let i = 0; i < 5; i++) step();
    assert.ok(remote.pos.z > z);
    assert.equal(remote.finishTime, finishTime);
    assert.equal(remote.shield, 0);
    assert.ok(remote.turbo > 0 && remote.turbo < 1, 'an earlier boost should keep counting down');
    assert.equal(remote.item, null);
    assert.equal(remote.pendingItem, null);
    assert.equal(remote.rolling, 0);
    assert.equal(sent.some(m => m.e === 'item'), false);
  });
}

test('a finished bot leaves the box for the next racer, even on the crossing frame', () => {
  const { race, player, remote, net, step } = gridAtLapLine('bot');
  net.isHost = () => true;
  race.racers = [remote, player];
  Object.assign(remote, { lap: race.laps, idx: race.track.N - 1, speed: 30 });
  remote.pos.z = -1.5;
  const box = addBox(race, race.track.samples[0].p);
  step();
  assert.ok(remote.finished && box.active && box.mesh.visible);
  assert.equal(remote.rolling, 0);
  player.pos.copy(remote.pos);
  step();
  assert.equal(box.active, false);
  assert.ok(player.rolling > 0);
  assert.equal(race.stats.boxes, 1);
});

function addMine(race, owner, pos) {
  const mine = {
    id: 'tnt', owner, pos: pos.clone(), idx: race.track.nearest(pos, owner.idx), lat: 0,
    immune: 0, life: 30, t: 0, mesh: new THREE.Group(), beacon: {}, crateMat: {},
    ring: { scale: new THREE.Vector3(), material: {} },
  };
  race.scene.add(mine.mesh);
  race.mines.push(mine);
  return mine;
}

test('a bot crossing the finish leaves live TNT for a trailing racer', () => {
  const { race, player, remote, net, step } = gridAtLapLine('bot');
  net.isHost = () => true;
  const events = [];
  net.send = m => { if (m.e === 'mine') events.push(m.pid); };
  Object.assign(remote, { lap: race.laps, idx: race.track.N - 1, speed: 30 });
  remote.pos.z = -1.5;
  const mine = addMine(race, remote, race.track.samples[0].p);
  step();
  assert.ok(remote.finished);
  assert.equal(race.mines.length, 1);
  assert.deepEqual(events, []);
  player.pos.copy(mine.pos);
  player.idx = 0;
  step();
  assert.ok(player.spin > 0);
  assert.equal(race.mines.length, 0);
  assert.deepEqual(events, [mine.id]);
});

test('during the finish screen delay only the racer still competing triggers TNT', () => {
  const { race, player, remote, net, step } = gridAtLapLine('bot');
  net.isHost = () => true;
  race.phase = 'finished';
  race.finishT = 3;
  player.finished = true;
  player.pos.copy(remote.pos);
  player.idx = remote.idx;
  addMine(race, player, player.pos);
  step();
  assert.equal(player.spin, 0);
  assert.ok(remote.spin > 0);
  assert.equal(race.mines.length, 0);
});

test('TNT detonated by a peer cannot hit again before the next cleanup', () => {
  const { race, player, remote, net, step } = gridAtLapLine('remote');
  const mine = addMine(race, remote, player.pos);
  const events = [];
  net.send = m => { if (m.e === 'mine') events.push(m.pid); };
  net.handlers.event({ e: 'mine', pid: mine.id });
  assert.equal(mine.dead, true);
  step();
  assert.equal(player.spin, 0);
  assert.deepEqual(events, []);
  assert.equal(race.mines.length, 0);
  assert.equal(mine.mesh.parent, null);
});

test('a newly hosted bot applies a queued finish before its first TNT collision check', () => {
  const { race, player, remote, net, receive, step } = gridAtLapLine('remote');
  const mine = addMine(race, player, race.track.samples[0].p);
  receive({ ...remote.serialize(), f: 1, ft: 71, l: 4, i: 0, z: 0 });
  net.isHost = () => true;
  net.handlers.left({ id: remote.netId });
  assert.ok(remote.auth && remote.finished);
  step();
  assert.ok(remote.pos.distanceTo(mine.pos) < 1);
  assert.equal(race.mines[0], mine);
});

test('a bot stops bumping the trailing racer on the final crossing', () => {
  for (const finalLap of [true, false]) {
    const { race, player, remote, net, step } = gridAtLapLine('bot');
    net.isHost = () => true;
    race.time = 70;
    player.idx = remote.idx = race.track.N - 1;
    player.pos.z = -2.5;
    remote.pos.z = -1.5;
    remote.speed = 30;
    remote.lap = finalLap ? race.laps : race.laps - 1;
    step();
    assert.equal(remote.finished, finalLap);
    if (finalLap) assert.equal(player.pos.z, -2.5);
    else assert.ok(player.pos.z < -2.5);
    assert.equal(race.lastBump === race.time, !finalLap);
  }
});

test('a queued finish prevents bumps and Storm Wind pushes through host takeover', () => {
  const { race, player, remote, receive, net, step } = gridAtLapLine('remote');
  player.pos.copy(remote.pos);
  player.pos.x += 1;
  race.racers = [remote, player];
  remote.def = { ...remote.def, ult: 'storm' };
  receive({ ...remote.serialize(), f: 1, ft: 71, l: 4, st: 4, stt: 2 });
  net.handlers.left({ id: remote.netId });
  step();
  assert.ok(!remote.auth && !remote.finished && remote.handoffState.f);
  assert.equal(player.pos.x, 1);
  net.isHost = () => true;
  net.handlers.left({ id: 'previous-host' });
  assert.ok(remote.auth && remote.finished && !remote.net && !remote.handoffState);
  step();
  assert.equal(remote.stage, 4);
  assert.equal(player.knockT, 0);
  assert.equal(player.pos.x, 1);
});

for (const ult of ['storm', 'thruster']) {
  test(ult + ' contact only pushes racers when both are still competing', () => {
    for (const finished of ['source', 'target', 'neither']) {
      const { race, player, remote, net, step } = gridAtLapLine('bot');
      net.isHost = () => true;
      remote.def = { ...remote.def, ult };
      remote.stage = 4;
      remote.stageTimer = 2;
      remote.finished = finished === 'source';
      if (finished === 'target') {
        player.finished = true;
        race.phase = 'finished';
        race.finishT = 3;
      }
      player.pos.copy(remote.pos);
      player.pos.x += 3; // outside ordinary bump range, inside both abilities
      step();
      assert.equal(player.knockT > 0, finished === 'neither', finished);
      assert.equal(player.pos.x > 4, finished === 'neither', finished);
      assert.equal(remote.stage, 4, 'the boost itself is still active');
    }
  });
}

test('EMP skips racers with a queued finish before the next frame or host takeover', () => {
  for (const handoff of [false, true]) {
    const { player, remote, net, receive } = gridAtLapLine('remote');
    receive({ ...remote.serialize(), f: 1, l: 4, ft: 72 });
    if (handoff) net.handlers.left({ id: remote.netId });
    assert.ok(!remote.finished && remote.finishReported);
    player.item = 'emp';
    player.useItem();
    assert.ok(!remote.emp && !player.emp);
  }
});

test('a finish pending host takeover cancels an expiring EMP and disposes the tag once', () => {
  const { race, player, remote, net, receive, step } = gridAtLapLine('remote');
  player.item = 'emp';
  player.useItem();
  const countdown = remote.emp;
  let materials = 0, textures = 0;
  countdown.tag.material.addEventListener('dispose', () => materials++);
  countdown.tex.addEventListener('dispose', () => textures++);
  countdown.t = 0.01;
  receive({ ...remote.serialize(), f: 1, l: 4, ft: 72 });
  net.handlers.left({ id: remote.netId });
  step();
  assert.ok(remote.handoffState.f && !remote.finished);
  assert.equal(remote.emp, null);
  assert.equal(countdown.tag.parent, null);
  assert.equal(race.bolts.length, 0);
  assert.equal(race.effects.length, 0);
  net.isHost = () => true;
  net.handlers.left({ id: 'previous-host' });
  step();
  assert.ok(remote.auth && remote.finished);
  assert.deepEqual([materials, textures], [1, 1]);
});

test('EMP expiring on the lap line hits only racers with laps remaining', () => {
  for (const finalLap of [true, false]) {
    const { race, player, remote, net, step } = gridAtLapLine('bot');
    net.isHost = () => true;
    Object.assign(remote, { lap: finalLap ? race.laps : race.laps - 1, idx: race.track.N - 1, speed: 30 });
    remote.pos.z = -1.5;
    player.item = 'emp';
    player.useItem();
    remote.emp.t = 0.01;
    step();
    assert.equal(remote.finished, finalLap);
    assert.equal(remote.emp, null);
    assert.equal(remote.shock > 0, !finalLap);
    assert.equal(race.bolts.length > 0, !finalLap);
  }
});

test('an active racer keeps the earlier EMP countdown through host takeover', () => {
  const { player, remote, net, receive, step } = gridAtLapLine('remote');
  player.item = 'emp';
  player.useItem();
  const countdown = remote.emp;
  assert.equal(countdown.t, 10);
  countdown.t = 0.04;
  receive(remote.serialize());
  net.handlers.left({ id: remote.netId });
  step();
  player.item = 'emp';
  player.useItem();
  assert.ok(remote.emp === countdown && countdown.t < 0.04);
  net.isHost = () => true;
  net.handlers.left({ id: 'previous-host' });
  step();
  assert.ok(remote.auth && remote.emp === countdown);
  step();
  assert.ok(!remote.emp && remote.shock > 0);
});

test('a disconnect preserves EMP only for unfinished racers when play continues offline', () => {
  for (const finished of [true, false]) {
    const { race, player, remote, net, receive, step } = gridAtLapLine('remote');
    player.item = 'emp';
    player.useItem();
    const countdown = remote.emp;
    countdown.t = 0.01;
    receive({ ...remote.serialize(), f: finished ? 1 : 0, l: finished ? 4 : 3, ft: finished ? 72 : 0 });
    net.handlers.disconnect();
    assert.ok(!race.online && remote.auth && race.racers.includes(remote));
    step();
    assert.equal(remote.finished, finished);
    assert.equal(remote.shock > 0, !finished);
    assert.equal(remote.emp, null);
    assert.equal(countdown.tag.parent, null);
  }
});

test('a fully charged boost can trigger lightning after an ordinary lap but ends after the finish', () => {
  for (const finalLap of [true, false]) {
    const { race, player, remote, net, step } = gridAtLapLine('bot');
    const strikes = [];
    net.isHost = () => true;
    net.send = m => { if (m.e === 'ult') strikes.push(m.tg); };
    remote.def = { ...remote.def, ult: 'lightning' };
    Object.assign(remote, {
      lap: finalLap ? race.laps : race.laps - 1, idx: race.track.N - 1, speed: 30,
      stage: 3, stageTimer: 0.03, ult: 100, freeBoost: false,
    });
    remote.pos.z = -1.5;
    step();
    assert.equal(remote.finished, finalLap);
    assert.equal(remote.stage, 3);
    step();
    assert.equal(remote.stage, finalLap ? 0 : 4);
    assert.deepEqual(strikes, finalLap ? [] : [player.netId]);
    assert.equal(player.shock > 0, !finalLap);
    assert.equal(race.bolts.length, finalLap ? 0 : 1);
  }
});

test('late lightning goes skyward and leaves a finished player and their shield untouched', () => {
  for (const shield of [0, 2]) {
    const { race, player, remote, net } = gridAtLapLine('remote');
    remote.def = { ...remote.def, ult: 'lightning' };
    race.phase = 'finished';
    Object.assign(player, { finished: true, shield, speed: 40 });
    net.handlers.event({ e: 'ult', r: remote.netId, tg: player.netId });
    assert.equal(player.shock, 0);
    assert.equal(player.speed, 40);
    assert.equal(player.shield, shield);
    assert.equal(race.bolts.length, 1);
    assert.equal(race.effects.length, 0, 'no impact burst');
  }
});

test('untargeted lightning cannot hit a racer missing a network ID', () => {
  for (const tg of [null, undefined]) {
    const { race, player, remote, net } = gridAtLapLine('remote');
    remote.def = { ...remote.def, ult: 'lightning' };
    player.netId = tg;
    net.handlers.event({ e: 'ult', r: remote.netId, tg });
    assert.equal(player.shock, 0);
    assert.equal(race.bolts.length, 1);
    assert.equal(race.effects.length, 0);
  }
});

test('a queued finish blocks incoming lightning from that racer through host handoff', () => {
  const { race, remote, player, net, receive } = gridAtLapLine('remote');
  remote.def = { ...remote.def, ult: 'lightning' };
  receive({ ...remote.serialize(), f: 1, ft: 71, l: 4 });
  const strike = { e: 'ult', r: remote.netId, tg: player.netId };
  net.handlers.event(strike);
  net.handlers.left({ id: remote.netId });
  assert.ok(!remote.finished && remote.handoffState.f && !remote.net);
  net.handlers.event(strike);
  assert.equal(player.shock, 0);
  assert.equal(race.bolts.length, 0);
});

test('lightning skips a closer rival with a pending finish and targets the next active racer', () => {
  const { race, remote, player, net, receive } = gridAtLapLine('remote');
  const other = new player.constructor(player.def, false, race.track, 10, 0,
    race.scene, 1, { ctrl: 'remote', netId: 'active' });
  race.racers.push(other);
  player.def = { ...player.def, ult: 'lightning' };
  player.place = 3;
  other.place = 2;
  remote.place = 1;
  receive({ ...remote.serialize(), f: 1, ft: 71, l: 4 });
  const targets = [];
  net.send = m => { if (m.e === 'ult') targets.push(m.tg); };
  player.startUltimate();
  assert.deepEqual(targets, [other.netId]);
  assert.equal(race.bolts.length, 1);
  assert.equal(other.shock, 0, 'the other browser owns this racer');
});

function roadTrailGrid(ult) {
  const grid = gridAtLapLine('bot');
  const { remote, player, net } = grid;
  net.isHost = () => true;
  player.pos.z = -15;
  remote.def = { ...remote.def, ult };
  Object.assign(remote, { stage: 4, stageTimer: 2, fireAcc: 0.115 });
  remote.updateModel = dt => {
    remote.model.root.position.copy(remote.pos);
    remote.ultimateEffects(dt);
  };
  return grid;
}

for (const [ult, status] of [['flame', 'burn'], ['ice', 'icy']]) {
  test(ult + ' stops leaving patches on the finish frame and earlier patches still work', () => {
    const { race, remote, player, step } = roadTrailGrid(ult);
    step();
    const patch = race.fires[0];
    assert.ok(patch && patch.owner === remote);
    assert.ok(Math.abs(patch.pos.z - (remote.pos.z - 2.8)) < 1e-6, 'use the current board position');
    player.pos.copy(patch.pos);
    Object.assign(remote, { lap: race.laps, idx: race.track.N - 1, speed: 30, fireAcc: 0.115 });
    remote.pos.z = -1.5;
    step();
    assert.ok(remote.finished && remote.stage === 4);
    assert.equal(race.fires.length, 1);
    assert.ok(race.fires[0] === patch && player[status] > 0);
  });

  test(ult + ' cannot affect a finished player while other racers still lay patches', () => {
    const { race, player, remote, step } = roadTrailGrid(ult);
    race.phase = 'finished';
    race.finishT = 3;
    player.finished = true;
    player.pos.copy(remote.pos);
    player.pos.z -= 2.8;
    step();
    assert.ok(race.fires[0].pos.distanceTo(player.pos) < 1);
    assert.equal(player[status], 0);
  });

  test(ult + ' stops affecting the track as soon as the patch expires', () => {
    const { race, player, step } = roadTrailGrid(ult);
    step();
    const patch = race.fires[0];
    patch.life = 0.005;
    player.pos.copy(patch.pos);
    step();
    assert.equal(race.fires.length, 0);
    assert.equal(patch.mesh.parent, null);
    assert.equal(player[status], 0);
  });
}

test('a queued finish prevents new road patches while waiting for a replacement host', () => {
  const { race, remote, net, step } = roadTrailGrid('ice');
  net.isHost = () => false;
  net.handlers.state({ from: 'old-host', r: [{ ...remote.serialize(), f: 1, ft: 71, l: 4 }] });
  net.handlers.left({ id: 'old-host' });
  step();
  assert.ok(!remote.finished && remote.handoffState.f && remote.stage === 4);
  assert.equal(race.fires.length, 0);
  net.isHost = () => true;
  net.handlers.left({ id: 'next-host' });
  step();
  assert.ok(remote.auth && remote.finished && !remote.net && !remote.handoffState);
  assert.equal(race.fires.length, 0);
});

test('a predicted crossing pauses road patches only on the final lap until the next report', () => {
  for (const lastLap of [true, false]) {
    const { race, remote, net, receive, step } = roadTrailGrid('flame');
    net.isHost = () => false;
    remote.pos.z = -2.5;
    const packet = { ...remote.serialize(), l: lastLap ? race.laps : race.laps - 1, i: race.track.N - 1, s: 45 };
    receive({ ...packet });
    remote.net.at -= 180;
    step();
    assert.ok(remote.idx < race.track.N * 0.2 && !remote.finished);
    assert.equal(race.fires.length, lastLap ? 0 : 1);
    if (lastLap) {
      // A correction behind the line must let the racer lay patches again.
      receive({ ...packet, s: 0 });
      for (let i = 0; i < 8; i++) step();
      assert.ok(remote.idx > race.track.N * 0.8 && !remote.finished);
      assert.equal(race.fires.length, 1);
    }
  }
});

test('a long update creates at most one road patch at the current position', () => {
  const { remote, race } = roadTrailGrid('ice');
  remote.updateModel(0.4);
  assert.equal(race.fires.length, 1);
  assert.ok(remote.fireAcc >= 0 && remote.fireAcc < 0.12);
});

for (const it of ['missile', 'bomb']) {
  test('a ' + it + ' passes through a bot on its finish frame', () => {
    const { race, player, remote, net, step } = gridAtLapLine('bot');
    net.isHost = () => true;
    Object.assign(remote, { lap: race.laps, idx: race.track.N - 1, speed: 30, place: 1 });
    remote.pos.z = -1.5;
    player.pos.z = -6;
    player.place = 2;
    player.item = it;
    player.useItem();
    const shot = race.projectiles[0];
    if (it === 'missile') assert.equal(shot.target, remote);
    step();
    assert.ok(remote.finished && shot.pos.distanceTo(remote.pos) < 3);
    assert.ok(race.projectiles[0] === shot);
    assert.equal(shot.target, null);
  });
}

test('a queued finish breaks missile lock and prevents reacquisition during handoff', () => {
  const { race, player, remote, net, receive, step } = gridAtLapLine('remote');
  const targets = [];
  net.send = m => { if (m.it === 'missile') targets.push(m.tg); };
  receive({ ...remote.serialize(), l: race.laps });
  step();
  player.item = 'missile';
  player.useItem();
  assert.equal(race.projectiles[0].target, remote);
  receive({ ...remote.serialize(), f: 1, ft: 71, l: 4 });
  net.handlers.left({ id: remote.netId });
  step();
  assert.ok(!remote.finished && remote.handoffState.f);
  assert.equal(remote.net, null);
  assert.equal(race.projectiles[0].target, null);
  assert.ok(remote.place < player.place);
  player.item = 'missile';
  player.useItem();
  assert.equal(race.projectiles[1].target, null);
  assert.deepEqual(targets, [remote.netId, null]);
});

test('a bomb fired before the shooter finishes only damages racers still competing', () => {
  for (const finished of [false, true]) {
    const { player, remote, net, receive, step } = gridAtLapLine('remote');
    net.handlers.event({ e: 'item', r: remote.netId, it: 'bomb', pid: 'shot', x: 0, y: 0, z: -5, h: 0, s: 0 });
    receive({ ...remote.serialize(), f: 1, ft: 71, l: 4 });
    step();
    assert.ok(remote.finished);
    player.finished = finished;
    net.handlers.event({ e: 'boom', pid: 'shot', x: 0, y: 1, z: player.pos.z });
    assert.equal(player.spin > 0, !finished);
  }
});

test('a missile resolved by a peer cannot hit a local racer again before cleanup', () => {
  const { race, player, remote, net, step } = gridAtLapLine('remote');
  const events = [];
  net.send = m => { if (m.e === 'boom') events.push(m.pid); };
  net.handlers.event({ e: 'item', r: remote.netId, it: 'missile', pid: 'shot', x: 0, y: 0, z: -5, h: 0, s: 0 });
  const shot = race.projectiles[0];
  net.handlers.event({ e: 'boom', pid: shot.id, x: 0, y: 1, z: player.pos.z });
  assert.ok(shot.dead);
  step();
  assert.equal(player.spin, 0);
  assert.deepEqual(events, []);
  assert.equal(race.projectiles.length, 0);
  assert.equal(shot.mesh.parent, null);
});

test('TNT intercepts a projectile before it can hit a nearby racer in the same frame', () => {
  for (const it of ['missile', 'bomb']) {
    const { race, player, remote, net, step } = gridAtLapLine('bot');
    net.isHost = () => true;
    const impacts = [];
    net.send = m => { if (m.e === 'boom') impacts.push(m.ab); };
    addMine(race, remote, remote.pos);
    player.item = it;
    player.useItem();
    step();
    assert.deepEqual(impacts, [1]);
    assert.equal(remote.spin, 0);
    assert.equal(race.projectiles.length, 0);
    assert.equal(race.mines.length, 0);
  }
});

test('a peer bomb impact spares the thrower and leaves remote damage to the peer', () => {
  const { race, player, remote, net } = gridAtLapLine('remote');
  player.item = 'bomb';
  player.useItem();
  const shot = race.projectiles[0];
  assert.ok(shot.owner === player && !remote.auth && player.pos.distanceTo(remote.pos) < 9);
  net.handlers.event({ e: 'boom', pid: shot.id, x: 0, y: 0, z: remote.pos.z });
  assert.ok(shot.dead);
  assert.equal(player.spin, 0);
  assert.equal(remote.spin, 0);
});

test('a finish report stops new item events and pickups before the next frame or host takeover', () => {
  for (const handoff of [false, true]) {
    const { race, remote, net, receive, step } = gridAtLapLine('remote');
    const use = it => net.handlers.event({ e: 'item', r: remote.netId, it });
    use('shield');
    assert.equal(remote.shield, 10);
    receive({ ...remote.serialize(), f: 1, ft: 71, l: 4 });
    if (handoff) net.handlers.left({ id: remote.netId });
    const box = addBox(race, remote.pos);
    use('turbo');
    assert.equal(remote.turbo, 0);
    step();
    use('turbo');
    assert.equal(remote.turbo, 0);
    assert.ok(remote.shield > 0 && box.active);
  }
});

for (const handoff of ['player leaves', 'host migration', 'disconnect']) {
  test('bot takeover counts a crossing once when the displayed position lags or leads (' + handoff + ')', () => {
    for (const ahead of [false, true]) {
      const { race, remote, net, step, receive } = gridAtLapLine(handoff === 'host migration' ? 'bot' : 'remote');
      const { N, samples } = race.track;
      const i = ahead ? N - 1 : 0;
      if (ahead) remote.pos.copy(samples[i].p);
      receive({ ...remote.serialize(), l: race.laps, i, z: samples[i].p.z, s: 45, h: 0 });
      if (ahead) remote.net.at -= 180; // extrapolation passes the line before the next report
      step();
      assert.ok(Math.abs(remote.idx - i) > N / 2, 'display and packet must straddle the line');
      if (handoff === 'disconnect') net.handlers.disconnect();
      else {
        net.isHost = () => true;
        net.handlers.left({ id: handoff === 'player leaves' ? remote.netId : 'previous-host' });
      }
      assert.ok(remote.auth && !remote.finished);
      assert.equal(remote.lap, race.laps);
      assert.equal(remote.speed, 45);
      for (let frame = 0; frame < 10; frame++) step();
      assert.equal(remote.finished, ahead, 'only a racer still approaching the line should finish');
      assert.equal(remote.lap, ahead ? race.laps + 1 : race.laps);
    }
  });
}

test('a finish already displayed in midair survives host migration and immediate disconnect', () => {
  const { race, remote, net, step, receive } = gridAtLapLine('bot');
  receive({ ...remote.serialize(), i: 0, l: race.laps + 1, z: 0, y: 2, a: 1, s: 45, h: 0.3, f: 1, ft: 72.34 });
  step();
  const heading = remote.heading;
  assert.ok(remote.finished && remote.idx > race.track.N / 2);
  net.isHost = () => true;
  net.handlers.left({ id: 'previous-host' });
  net.handlers.disconnect();
  assert.equal(remote.idx, 0);
  assert.equal(remote.pos.y, 2);
  assert.equal(remote.heading, heading);
  step();
  assert.equal(remote.lap, race.laps + 1);
  assert.equal(remote.finishTime, 72.34);
  assert.equal(remote.place, 1);
});

test('a bot respawning behind the lap line counts the return crossing without finishing early', () => {
  const { race, remote, net, step, receive } = gridAtLapLine('bot');
  race.track.safeIdx = () => race.track.N - 2;
  receive({ ...remote.serialize(), l: race.laps, i: 1, z: 3, a: 2, fallT: 1.299 });
  step();
  net.isHost = () => true;
  net.handlers.left({ id: 'previous-host' });
  step();
  assert.ok(remote.auth && !remote.falling);
  assert.equal(remote.lap, race.laps - 1);
  assert.equal(remote.progress, (race.laps - 1) * race.track.N - 2);
  remote.speed = 45;
  for (let frame = 0; frame < 10; frame++) step();
  assert.equal(remote.lap, race.laps);
  assert.equal(remote.finished, false);
});

test('a queued finish keeps its time when a player leaves before the next frame', () => {
  const { race, remote, net, step, receive } = onlineGrid();
  const peer = onlineGrid();
  race.track.holes = [];
  peer.race.track.holes = [];
  step(0.05);
  peer.step(0.05);
  const finish = { ...remote.serialize(), f: 1, ft: 72.34, l: 4, i: 0, z: race.track.samples[0].p.z };
  receive(finish);
  peer.receive({ ...finish });
  net.isHost = () => true;
  net.handlers.left({ id: remote.netId });
  peer.net.handlers.left({ id: remote.netId });
  step();
  assert.ok(remote.finished);
  assert.equal(remote.finishTime, 72.34);
  peer.receive(remote.serialize());
  peer.step();
  assert.ok(peer.remote.finished);
  assert.equal(peer.remote.finishTime, remote.finishTime);
});

for (const next of ['host leaves', 'disconnect']) {
  test('consecutive departures preserve both finish times and rank by time (' + next + ')', () => {
    const { race, player, remote, net, step, receive } = gridAtLapLine('remote');
    const host = new player.constructor(player.def, false, race.track, 5, 0,
      new THREE.Scene(), 1, { ctrl: 'remote', netId: 'host' });
    host.updateModel = () => {};
    race.racers.push(host);
    receive({ ...remote.serialize(), f: 1, ft: 81.45, l: 4, i: 0, z: 0 });
    net.handlers.left({ id: remote.netId });
    if (next === 'disconnect') step();
    assert.ok(!remote.auth && !remote.finished, 'wait for the host while it is still here');
    receive({ ...host.serialize(), f: 1, ft: 81.21, l: 4, i: 2, z: 5 });
    if (next === 'disconnect') net.handlers.disconnect();
    else {
      net.isHost = () => true;
      net.handlers.left({ id: host.netId });
    }
    step();
    assert.ok(remote.auth && host.auth && remote.finished && host.finished);
    assert.deepEqual([host.finishTime, remote.finishTime], [81.21, 81.45]);
    assert.deepEqual([host.place, remote.place], [1, 2]);
  });
}

test('a replacement host update supersedes the departing racer before another takeover', () => {
  const { race, remote, net, step, receive } = onlineGrid();
  race.track.holes = [];
  step(0.05);
  const packet = remote.serialize();
  receive({ ...packet, a: 1, airT: 0.85, y: 0.1 });
  net.handlers.left({ id: remote.netId });
  receive({ ...packet, tu: 0.68, s: 33 });
  net.handlers.disconnect();
  assert.ok(remote.auth && !remote.air);
  assert.equal(remote.speed, 33);
  step();
  assert.ok(Math.abs(remote.turbo - (0.68 - 1 / 60)) < 1e-9);
});

test('an airborne bot waits for its next controller without sinking or rewinding', () => {
  const { remote, net, step, receive } = onlineGrid();
  step(0.05);
  receive({ ...remote.serialize(), a: 1, y: 6, vy: 2, s: 30, airT: 0.4 });
  step();
  const visible = remote.pos.clone();
  net.handlers.left({ id: remote.netId });
  step();
  net.handlers.disconnect();
  assert.ok(remote.auth && remote.air);
  assert.ok(remote.pos.equals(visible));
  assert.equal(remote.airTime, 0.4);
});

test('an existing bot stops predicting only when its own host leaves during successive migrations', () => {
  const { race, remote, net, step } = onlineGrid('bot');
  race.track.holes = [];
  step(0.05);
  net.handlers.state({ from: 'host-a', r: [{ ...remote.serialize(), a: 1, y: 6, s: 40, airT: 0.6 }] });
  step();
  const first = remote.pos.clone();
  net.handlers.left({ id: 'unrelated' });
  step();
  assert.ok(remote.pos.z > first.z);
  const visible = remote.pos.clone();
  net.handlers.left({ id: 'host-a' });
  step(0.05);
  assert.ok(!remote.auth && remote.pos.equals(visible));
  net.isHost = () => true;
  net.handlers.left({ id: 'host-b' });
  assert.ok(remote.auth && remote.pos.equals(visible));
  step();
  assert.ok(remote.pos.z > visible.z);
});

test('a departure during countdown cannot pass an early start to a later host', () => {
  const { race, remote, net, step, receive } = onlineGrid();
  race.track.holes = [];
  const grid = remote.pos.clone();
  receive({ ...remote.serialize(), s: 50, tu: 1, z: 10, l: 1 });
  net.handlers.left({ id: remote.netId });
  step(0.05);
  assert.equal(race.phase, 'race');
  net.isHost = () => true;
  net.handlers.left({ id: 'previous-host' });
  assert.ok(remote.auth && remote.pos.equals(grid));
  assert.equal(remote.lap, 0);
  assert.equal(remote.turbo, 0);
  step();
  assert.ok(remote.pos.z > grid.z);
});

for (const handoff of ['host migration', 'disconnect', 'consecutive departures']) {
  test('a ready bot item keeps its remaining decision time on ' + handoff, () => {
    const driver = onlineGrid('bot');
    driver.race.items = true;
    driver.net.isHost = () => true;
    driver.remote.item = 'shield';
    driver.remote.aiItemTimer = 0.0201;
    const packet = JSON.parse(JSON.stringify(driver.remote.serialize()));
    const { race, remote, net, step } = onlineGrid('bot');
    race.items = true;
    race.track.holes = [];
    const events = [];
    net.send = msg => { if (msg.e === 'item') events.push(msg.it); };
    step(0.05);
    net.handlers.state({ from: 'host', r: [packet] });
    if (handoff !== 'host migration') step();
    assert.equal(remote.item, null, 'only the controller can hold an item');
    if (handoff === 'disconnect') net.handlers.disconnect();
    else {
      if (handoff === 'consecutive departures') net.handlers.left({ id: 'host' });
      net.isHost = () => true;
      net.handlers.left({ id: handoff === 'host migration' ? 'host' : 'next-host' });
    }
    assert.equal(remote.item, 'shield');
    assert.equal(remote.aiItemTimer, 0.0201);
    step(0.01);
    step(0.01);
    assert.equal(remote.shield, 0, 'rounding the delay must not fire the item early');
    step(0.01);
    assert.ok(remote.shield > 9);
    assert.equal(remote.item, null);
    step(0.01);
    assert.deepEqual(events, race.online ? ['shield'] : []);
  });
}

test('a bot pickup is reported in the same frame even between regular state updates', () => {
  const { race, remote, net, step } = onlineGrid('bot');
  race.items = true;
  race.track.holes = [];
  step(0.05);
  net.isHost = () => true;
  const reports = [];
  net.send = msg => { if (msg.t === 'state') reports.push(JSON.parse(JSON.stringify(msg))); };
  race.netT = 0.06;
  remote.gauge = 37;
  addBox(race, remote.pos);
  step(0.01);
  assert.equal(remote.rolling, 0.5);
  assert.equal(reports.length, 1);
  const packet = reports[0].r.find(r => r.id === remote.netId);
  assert.deepEqual(packet.botRoll, { it: remote.pendingItem, left: 0.5 });
  assert.equal(packet.g, remote.gauge);
  assert.equal(packet.botItem, undefined);
  step(0.01);
  assert.equal(reports.length, 1, 'resume the ordinary send interval');
});

test('a bot finishes the original item roulette once after host changes or disconnect', () => {
  const driver = onlineGrid('bot');
  driver.race.items = true;
  driver.net.isHost = () => true;
  Object.assign(driver.remote, { pendingItem: 'shield', rolling: 0.0201, gauge: 49 });
  for (const mode of ['pending', 'displayed', 'consecutive']) {
    const { race, remote, net, step } = onlineGrid('bot');
    race.items = true;
    race.track.holes = [];
    step(0.05);
    const packet = JSON.parse(JSON.stringify(driver.remote.serialize()));
    net.handlers.state({ from: 'host', r: [packet] });
    if (mode !== 'pending') step();
    assert.equal(remote.pendingItem, null);
    if (mode === 'displayed') net.handlers.disconnect();
    else {
      if (mode === 'consecutive') net.handlers.left({ id: 'host' });
      net.isHost = () => true;
      net.handlers.left({ id: mode === 'pending' ? 'host' : 'next-host' });
    }
    assert.equal(remote.gauge, 49, 'the pickup must not charge the gauge again');
    assert.equal(remote.pendingItem, 'shield');
    assert.equal(remote.rolling, 0.0201);
    step(0.01);
    step(0.01);
    assert.equal(remote.item, null);
    step(0.01);
    assert.equal(remote.item, 'shield');
    assert.equal(remote.pendingItem, null);
    assert.ok(remote.aiItemTimer > 0 && remote.shield === 0);
    assert.equal(remote.serialize().botRoll, undefined);
  }
});

test('a use event or newer empty slot prevents a second activation at takeover', () => {
  for (const [supersededBy, slot] of [
    ['event', { botItem: 'turbo', botWait: 0 }], ['state', { botItem: 'turbo', botWait: 0 }],
    ['event', { botRoll: { it: 'turbo', left: 0.1 } }], ['next host', { botRoll: { it: 'turbo', left: 0.1 } }],
  ]) {
    const { race, remote, net, step } = onlineGrid('bot');
    race.items = true;
    step(0.05);
    const packet = remote.serialize();
    net.handlers.state({ from: 'host', r: [{ ...packet, ...slot }] });
    if (supersededBy !== 'state') net.handlers.left({ id: 'host' });
    if (supersededBy === 'event') {
      net.handlers.event({ e: 'item', from: 'next-host', r: remote.netId, it: 'turbo' });
    } else {
      net.handlers.state({ from: supersededBy === 'state' ? 'host' : 'next-host', r: [packet] });
      assert.equal(remote.handoffState, null);
    }
    net.handlers.disconnect();
    assert.equal(remote.item, null);
    assert.equal(remote.pendingItem, null);
    assert.equal(remote.turbo, supersededBy === 'event' ? 1.8 : 0);
  }
});

test('a bot roll cannot replace a ready item or bypass item and timer checks', () => {
  for (const [it, left, mode] of [
    ['shield', 0.5, 'ready'], ['emp', 0.1], ['unknown', 0.1], ['constructor', 0.1],
    ['mine', 0], ['mine', -1], ['mine', 0.5001], ['mine', NaN], ['mine', Infinity], ['mine', '0.3'],
    ['mine', 0.1, 'human'], ['mine', 0.1, 'disabled'], ['mine', 0.1, 'finished'], ['mine', 0.1, 'countdown'],
  ]) {
    const { race, remote, net, step } = onlineGrid(mode === 'human' ? 'remote' : 'bot');
    race.items = mode !== 'disabled';
    if (mode !== 'countdown') step(0.05);
    const from = mode === 'human' ? remote.netId : 'host';
    const packet = { ...remote.serialize(), f: mode === 'finished' ? 1 : 0, botRoll: { it, left } };
    if (mode === 'ready') Object.assign(packet, { botItem: 'turbo', botWait: 2 });
    net.handlers.state({ from, r: [packet] });
    net.handlers.disconnect();
    assert.equal(remote.pendingItem, null);
    assert.equal(remote.rolling, 0);
    assert.equal(remote.item, mode === 'ready' ? 'turbo' : null);
  }
});

test('only valid, ready bot items can transfer during an item race', () => {
  for (const [botItem, botWait, mode] of [
    ['shield', 0, 'ready'], ['emp', 1], ['constructor', 1], ['unknown', 1],
    ['turbo', undefined], ['turbo', '1'], ['turbo', NaN], ['turbo', Infinity],
    ['turbo', -1], ['turbo', 4.01], ['turbo', 1, 'disabled'], ['turbo', 1, 'human'],
    ['turbo', 1, 'countdown'], ['shield', 1, 'finished'],
  ]) {
    const { race, remote, net, step } = onlineGrid(mode === 'human' ? 'remote' : 'bot');
    race.items = mode !== 'disabled';
    race.track.holes = [];
    if (mode !== 'countdown') step(0.05);
    const from = mode === 'human' ? remote.netId : 'host';
    net.handlers.state({ from, r: [{ ...remote.serialize(), f: mode === 'finished' ? 1 : 0, botItem, botWait }] });
    net.handlers.disconnect();
    if (mode === 'ready') {
      assert.equal(remote.item, 'shield');
      step();
      assert.ok(remote.shield > 9);
    } else assert.equal(remote.item, null, String(mode || botItem));
  }
});

test('human items and EMP stay private and a bot roll is separate from ready inventory', () => {
  const { race, player, remote, net } = onlineGrid('bot');
  race.items = true;
  net.isHost = () => true;
  player.item = 'bomb';
  remote.pendingItem = 'mine';
  remote.rolling = 0.25;
  const wire = racer => JSON.parse(JSON.stringify(racer.serialize()));
  assert.equal(wire(player).botItem, undefined);
  assert.equal(wire(player).botWait, undefined);
  Object.assign(player, { item: null, pendingItem: 'shield', rolling: 0.25 });
  assert.equal(wire(player).botRoll, undefined);
  assert.equal(wire(remote).botItem, undefined);
  assert.deepEqual(wire(remote).botRoll, { it: 'mine', left: 0.25 });
  remote.pendingItem = 'emp';
  assert.equal(wire(remote).botRoll, undefined);
  Object.assign(remote, { item: 'emp', pendingItem: null, rolling: 0 });
  assert.equal(wire(remote).botItem, undefined);
  Object.assign(remote, { item: 'shield', finished: true });
  assert.equal(wire(remote).botItem, undefined);
});

for (const [it, duration] of [['shield', 10], ['turbo', 1.8]]) {
  test('a newer ' + it + ' activation survives a pending state at host migration', () => {
    const { race, remote, net, step, receive } = onlineGrid('bot');
    race.track.holes = [];
    step(0.05);
    receive({ ...remote.serialize(), sh: 0.5, tu: 0.4, s: 32 });
    net.handlers.event({ e: 'item', r: remote.netId, it });
    net.isHost = () => true;
    net.handlers.left({ id: 'previous-host' });
    assert.ok(remote.auth);
    assert.equal(remote[it], duration);
    assert.equal(it === 'shield' ? remote.turbo : remote.shield, it === 'shield' ? 0.4 : 0.5);
    assert.equal(remote.speed, 32);
    step();
    assert.equal(remote[it], duration - 1 / 60);
  });

  test('a displayed state cannot cancel or renew ' + it + ' before a disconnect', () => {
    const { race, remote, net, step, receive } = onlineGrid();
    race.track.holes = [];
    step(0.05);
    receive(remote.serialize());
    step();
    const event = { e: 'item', r: remote.netId, it };
    net.handlers.event(event);
    for (let i = 0; i < 3; i++) step(0.05);
    assert.ok(Math.abs(remote[it] - (duration - 0.15)) < 1e-9);
    net.handlers.disconnect();
    net.handlers.event(event);
    step(0.05);
    assert.ok(Math.abs(remote[it] - (duration - 0.2)) < 1e-9);
  });
}

test('a host item event replaces only the stale timer kept between consecutive departures', () => {
  const { remote, net, step, receive } = onlineGrid();
  step(0.05);
  receive({ ...remote.serialize(), sh: 0, tu: 0.9 });
  net.handlers.left({ id: remote.netId });
  net.handlers.event({ e: 'item', r: remote.netId, it: 'shield', from: 'host' });
  step(0.05);
  net.isHost = () => true;
  net.handlers.left({ id: 'host' });
  assert.ok(Math.abs(remote.shield - 9.95) < 1e-9);
  assert.equal(remote.turbo, 0.9);
});

test('an item before the first report counts down until a fresh state arrives', () => {
  const { remote, net, step, receive } = onlineGrid();
  step(0.05);
  const event = { e: 'item', r: remote.netId, it: 'turbo' };
  net.handlers.event(event);
  step(0.05);
  assert.ok(Math.abs(remote.turbo - 1.75) < 1e-9);
  receive({ ...remote.serialize(), tu: 0.25 });
  step();
  assert.equal(remote.turbo, 0.25);
  net.handlers.event(event);
  for (let i = 0; i < 40; i++) step(0.05);
  assert.equal(remote.turbo, 0, 'the older report cannot revive an expired turbo');
  net.handlers.event(event);
  step(0.05);
  assert.ok(Math.abs(remote.turbo - 1.75) < 1e-9);
});

test('a newer state can consume a remote shield and replace the remaining turbo time', () => {
  const { remote, net, step, receive } = onlineGrid();
  step(0.05);
  const packet = remote.serialize();
  receive({ ...packet });
  for (const it of ['shield', 'turbo']) net.handlers.event({ e: 'item', r: remote.netId, it });
  step(0.05);
  assert.ok(Math.abs(remote.shield - 9.95) < 1e-9);
  assert.ok(Math.abs(remote.turbo - 1.75) < 1e-9);
  receive({ ...packet, sh: 0, tu: 0.3 });
  step();
  assert.equal(remote.shield, 0);
  assert.equal(remote.turbo, 0.3);
});

for (const [handoff, initial, expectedStage] of [
  ['host migration', 89.6801, 4], ['disconnect', 89.6799, 0], ['consecutive departures', 41.12345, 0],
]) {
  test('the bot inherits the exact item charge despite different standings (' + handoff + ')', () => {
    const { race, remote, net, step, receive } = onlineGrid(handoff === 'host migration' ? 'bot' : 'remote');
    race.track.holes = [];
    step(0.05);
    remote.def.ult = 'veil';
    const { player, sent, net: sender } = makeRace();
    sender.id = handoff === 'disconnect' ? remote.netId : 'previous-host';
    player.def.ult = 'veil';
    Object.assign(player, { netId: remote.netId, place: 7, stage: 3, stageTimer: 0.01, ult: initial, item: 'shield' });
    receive({ ...player.serialize(), i: remote.idx, z: remote.pos.z });
    if (handoff === 'disconnect') step();
    if (handoff === 'consecutive departures') {
      // The first host uses the item for the departed racer, then leaves before its next state update.
      net.handlers.left({ id: remote.netId });
      assert.ok(remote.handoffState && !remote.net);
    }
    player.useItem();
    const event = JSON.parse(JSON.stringify(sent.find(m => m.e === 'item')));
    assert.equal(event.u, player.ult);
    net.handlers.event({ ...event, from: sender.id });
    assert.equal(remote.ult, player.ult);
    if (handoff === 'disconnect') {
      step();
      net.handlers.disconnect();
    } else {
      net.isHost = () => true;
      net.handlers.left({ id: 'previous-host' });
    }
    assert.ok(remote.auth && remote.place !== player.place);
    assert.equal(remote.ult, player.ult);
    assert.equal(remote.stage, 3, 'only the next physics step can spend the meter');
    step();
    assert.equal(remote.stage, expectedStage);
    if (expectedStage === 4) assert.equal(remote.ult, 0);
  });
}

test('a full meter from an item waits for the driver to start the ultimate', () => {
  const { remote, net, step, receive } = onlineGrid();
  step(0.05);
  remote.def.ult = 'veil';
  const packet = { ...remote.serialize(), st: 3, stt: 0.01, u: 95 };
  receive({ ...packet });
  net.handlers.event({ e: 'item', r: remote.netId, it: 'shield', u: 100 });
  for (let i = 0; i < 5; i++) step();
  assert.equal(remote.ult, 100);
  assert.equal(remote.stage, 3);
  receive({ ...packet, st: 4, stt: 6, u: 0 });
  step();
  assert.equal(remote.stage, 4);
  assert.equal(remote.ult, 0);
});

test('duplicate items do not add charge twice and newer reports override them', () => {
  const { remote, net, step, receive } = onlineGrid();
  step(0.05);
  remote.def.ult = 'veil';
  const packet = { ...remote.serialize(), u: 42 };
  receive({ ...packet });
  const driver = makeRace();
  driver.net.id = remote.netId;
  driver.player.def.ult = 'veil';
  Object.assign(driver.player, { netId: remote.netId, item: 'turbo', place: 2, ult: 42 });
  driver.player.useItem();
  const event = JSON.parse(JSON.stringify(driver.sent.find(m => m.e === 'item')));
  net.handlers.event(event);
  net.handlers.event(event);
  step();
  assert.equal(remote.ult, driver.player.ult);
  assert.equal(remote.turbo, 1.8 - 1 / 60);
  receive({ ...packet, u: 52 });
  step();
  for (const u of [undefined, -1, 101, '100', null, NaN, Infinity]) net.handlers.event({ ...event, u });
  net.handlers.event({ ...event, it: 'unknown', u: 100 });
  step();
  assert.equal(remote.ult, 52);
  receive({ ...packet, st: 4, u: 0 });
  step();
  net.handlers.event({ ...event, u: 100 });
  net.handlers.disconnect();
  assert.equal(remote.ult, 0);
});

test('a bot taking over a fall uses a valid track position and respawns just once', () => {
  for (const i of [undefined, -1, 20, 1.5]) {
    const { race, remote, net, step, receive } = onlineGrid();
    race.track.holes = [];
    let returns = 0;
    race.track.safeIdx = () => { returns++; return 9; };
    step(0.05);
    const previous = remote.idx, idx = previous + 1;
    race.track.nearest = (_pos, hint) => hint === previous ? idx : hint;
    receive({ ...remote.serialize(), i, l: 1, a: 2, y: -3, vy: -4 });
    net.isHost = () => true;
    net.handlers.left({ id: remote.netId });
    assert.ok(remote.falling);
    assert.equal(remote.idx, idx);
    assert.equal(remote.progress, idx);
    step();
    const y = remote.pos.y;
    net.handlers.disconnect();
    assert.equal(remote.pos.y, y);
    for (let frame = 0; frame < 90; frame++) step();
    assert.equal(returns, 1);
    assert.ok(!remote.falling && remote.respawnT > 0);
    assert.equal(remote.turbo, 0);
  }
});

for (const [handoff, lastDt] of [['player leaves', 0.0399], ['host migration', 0.0401], ['disconnect', 0.04]]) {
  test('a bot respawns on the same frame as an uninterrupted fall (' + handoff + ')', () => {
    const driver = onlineGrid();
    driver.race.racers = [driver.player]; // keep the reference return point clear of bumps
    const { race, remote, net, step, receive } = onlineGrid(handoff === 'host migration' ? 'bot' : 'remote');
    for (const track of [race.track, driver.race.track]) {
      track.holes = [];
      track.safeIdx = i => (i + track.N - 6) % track.N;
    }
    // The falling racer travels past the point used to choose a safe return.
    race.track.nearest = pos => (Math.round(pos.z / 2.5) + race.track.N) % race.track.N;
    driver.step(0.05);
    step(0.05);
    driver.player.speed = 8;
    driver.player.startFall();
    for (let i = 0; i < 25; i++) driver.step(0.05);
    driver.step(lastDt); // near the respawn threshold after the next 10 ms
    const packet = JSON.parse(JSON.stringify(driver.player.serialize()));
    receive({ ...packet, id: remote.netId });
    if (handoff === 'host migration') { step(); step(); } // already displayed, no newer packet
    if (handoff === 'disconnect') net.handlers.disconnect();
    else {
      net.isHost = () => true;
      net.handlers.left({ id: handoff === 'player leaves' ? remote.netId : 'previous-host' });
    }
    assert.ok(remote.auth && remote.falling);
    assert.equal(remote.idx, driver.player.idx, 'retain the point where the fall began');
    for (let frame = 0; frame < 2 && driver.player.falling; frame++) {
      driver.step(0.01);
      step(0.01);
      assert.equal(remote.falling, driver.player.falling, 'respawn frame');
    }
    assert.ok(!remote.falling && remote.respawnT === driver.player.respawnT);
    assert.ok(remote.pos.distanceTo(driver.player.pos) < 1e-9);
    assert.equal(remote.vy, 0);
    assert.equal(remote.fallT, 0);
    assert.equal('fallT' in JSON.parse(JSON.stringify(remote.serialize())), false);
  });
}

test('fall time is accepted only for a current fall with a valid elapsed time', () => {
  const { remote, step, receive } = onlineGrid();
  step(0.05);
  const fall = { ...remote.serialize(), a: 2, fallT: 1.3 };
  for (const override of [{ a: 0 }, { a: 1 }, { fallT: undefined }, { fallT: null }, { fallT: '1' },
    { fallT: -1 }, { fallT: 1.3001 }, { fallT: Infinity }]) {
    receive({ ...fall });
    step();
    assert.equal(remote.fallT, 1.3);
    receive({ ...fall, ...override });
    step();
    assert.equal(remote.fallT, 0);
  }
});

test('a late bot takeover earns the same landing turbo and ultimate charge as an uninterrupted jump', () => {
  const driver = makeRace({ online: false });
  driver.player.def.ult = 'glide';
  driver.player.ult = 0;
  driver.player.speed = 52;
  driver.player.launch();
  for (let i = 0; i < 45; i++) driver.step();
  assert.ok(driver.player.air && driver.player.airTime > 0.6);
  const packet = JSON.parse(JSON.stringify(driver.player.serialize()));
  const { race, remote, net, step, receive } = onlineGrid();
  race.track.holes = [];
  remote.def.ult = 'glide';
  step(0.05);
  receive({ ...packet, id: remote.netId, i: remote.idx, l: 1 });
  step();
  assert.equal(remote.place, driver.player.place);
  net.isHost = () => true;
  net.handlers.left({ id: remote.netId });
  for (let i = 0; i < 60 && driver.player.air; i++) driver.step();
  for (let i = 0; i < 60 && remote.air; i++) step();
  assert.ok(remote.auth && !remote.air && !driver.player.air);
  assert.ok(driver.player.turbo > 0);
  assert.equal(remote.turbo, driver.player.turbo);
  assert.equal(remote.ult, driver.player.ult);
});

test('remote jump time comes from the latest valid airborne state only', () => {
  const { remote, step, receive } = onlineGrid();
  step(0.05);
  remote.def.ult = 'glide';
  const jump = { ...remote.serialize(), a: 1, y: 5, airT: 0.75 };
  for (const override of [{ a: 0 }, { a: 2 }, { gl: 1 }, { airT: undefined }, { airT: -1 }, { airT: '1' }, { airT: Infinity }]) {
    receive({ ...jump });
    step();
    step();
    assert.equal(remote.airTime, 0.75, 'rendering the same packet twice must not add time');
    receive({ ...jump, ...override });
    step();
    assert.equal(remote.airTime, 0);
  }
});

test('a delayed handoff does not count network waiting time toward a short jump', () => {
  const { race, remote, net, step, receive } = onlineGrid();
  race.track.holes = [];
  step(0.05);
  receive({ ...remote.serialize(), a: 1, y: 0.01, vy: -5, airT: 0.52 });
  for (let i = 0; i < 4; i++) step(0.05);
  assert.ok(remote.air && !remote.auth);
  net.isHost = () => true;
  net.handlers.left({ id: remote.netId });
  step(0.01);
  assert.equal(remote.air, false);
  // From 0.01 above the road at -5, the board lands about 2 ms into the 10 ms frame.
  const contact = (Math.sqrt(5 * 5 + 2 * 34 * 0.01) - 5) / 34;
  assert.ok(Math.abs(remote.airTime - (0.52 + contact)) < 1e-9);
  assert.equal(remote.turbo, 0);
});

test('a landing already reported by the owner cannot pay out again after disconnect', () => {
  const { race, remote, net, step, receive } = onlineGrid();
  race.track.holes = [];
  step(0.05);
  const packet = remote.serialize();
  receive({ ...packet, a: 1, y: 0.01, vy: -5, airT: 0.8 });
  step();
  assert.ok(remote.air && remote.turbo === 0);
  receive({ ...packet, a: 0, tu: 0.91 });
  step();
  net.handlers.disconnect();
  step(0.01);
  assert.equal(remote.airTime, 0);
  assert.equal(remote.turbo, 0.9);
  assert.equal('airT' in JSON.parse(JSON.stringify(remote.serialize())), false);
});

test('a host change just before landing preserves the jump threshold and spin exclusion', () => {
  for (const [elapsed, spin, earns] of [[0.5899, 0, false], [0.5901, 0, true], [0.75, 0.5, false]]) {
    const { race, player, remote, net, step, receive } = onlineGrid('bot');
    race.track.holes = [];
    step(0.05);
    // This descent takes exactly 10 ms, halfway through the frame.
    Object.assign(player, { air: true, airTime: elapsed, vy: -4.83, spin });
    player.pos.y = 0.05;
    const packet = JSON.parse(JSON.stringify(player.serialize()));
    receive({ ...packet, id: remote.netId, i: remote.idx, z: remote.pos.z });
    step(0.02);
    assert.ok(Math.abs(player.airTime - (elapsed + 0.01)) < 1e-9);
    assert.equal(player.turbo > 0, earns);
    net.isHost = () => true;
    net.handlers.left({ id: 'previous-host' });
    step(0.02);
    assert.ok(!remote.air && remote.auth);
    assert.equal(remote.airTime, player.airTime);
    assert.equal(remote.turbo > 0, earns, 'air time before transfer: ' + elapsed);
  }
});

for (const ctrl of ['remote', 'bot']) {
  test('Leaf keeps Wind Glide gravity and lands without jump turbo after takeover from ' + ctrl, () => {
    const { race, player, remote, net, step, receive } = onlineGrid(ctrl);
    race.track.holes = [];
    step(0.05);
    player.def.ult = remote.def.ult = 'glide';
    player.speed = 45;
    player.startUltimate();
    for (let i = 0; i < 15; i++) step();
    const packet = JSON.parse(JSON.stringify(player.serialize()));
    receive({ ...packet, id: remote.netId, i: remote.idx, z: remote.pos.z });
    step();
    assert.ok(remote.air && !remote.auth);
    net.isHost = () => true;
    net.handlers.left({ id: ctrl === 'remote' ? remote.netId : 'previous-host' });
    const before = player.vy;
    step();
    assert.ok(remote.auth && remote.air && remote.glided);
    assert.ok(Math.abs((packet.vy - remote.vy) - (before - player.vy)) < 1e-9, 'match the ongoing local glide');
    for (let i = 0; i < 210 && remote.air; i++) step();
    assert.ok(!remote.air && !remote.falling && remote.airTime > 0.6);
    assert.equal(remote.glided, false);
    assert.equal(remote.turbo, 0);
  });
}

test('a later ramp jump during the same Leaf ultimate uses normal gravity and earns turbo', () => {
  const { race, player, remote, net, step, receive } = onlineGrid();
  race.track.holes = [];
  step(0.05);
  player.def.ult = remote.def.ult = 'glide';
  player.speed = 50;
  player.startUltimate();
  const sync = () => {
    const packet = JSON.parse(JSON.stringify(player.serialize()));
    receive({ ...packet, id: remote.netId, i: remote.idx, z: remote.pos.z });
    step();
  };
  sync();
  assert.ok(remote.glided);
  player.landed(0);
  player.launch();
  sync();
  assert.ok(remote.stage === 4 && remote.air && !remote.glided);
  const vy = remote.vy, before = player.vy;
  net.handlers.disconnect();
  step();
  assert.ok(Math.abs((vy - remote.vy) - (before - player.vy)) < 1e-9, 'match the local ramp jump');
  for (let i = 0; i < 120 && remote.air; i++) step();
  assert.ok(!remote.air && remote.turbo > 0);
});

test('Wind Glide requires an airborne Leaf and an explicit glide flag', () => {
  const { remote, step, receive } = onlineGrid();
  step(0.05);
  remote.def.ult = 'glide';
  const packet = { ...remote.serialize(), y: 4, a: 1, st: 4, stt: 3 };
  receive({ ...packet, gl: 1 });
  step();
  assert.ok(remote.glided);
  for (const override of [{}, { gl: '1' }, { a: 2, gl: 1 }, { a: 0, gl: 1 }]) {
    receive({ ...packet, ...override });
    step();
    assert.equal(remote.glided, false);
  }
  remote.def.ult = 'veil';
  receive({ ...packet, gl: 1 });
  step();
  assert.equal(remote.glided, false);
});

test('a drift on ice keeps its direction during network prediction and bot takeover', () => {
  const driver = makeRace({ online: false });
  driver.race.track.theme.grip = 2.5;
  for (const key of ['KeyW', 'KeyA', 'Space']) driver.key(key, true);
  for (let i = 0; i < 24; i++) driver.step();
  const { heading, moveHeading, drifting } = driver.player;
  assert.ok(drifting && Math.cos(heading - moveHeading) < Math.cos(0.5));
  const packet = JSON.parse(JSON.stringify(driver.player.serialize()));

  const { race, remote, net, step, receive } = onlineGrid();
  step(0.05);
  race.track.holes = [];
  race.track.theme.grip = 2.5;
  for (const sample of race.track.samples) sample.curv = 0.5;
  remote.heading = packet.h;
  const start = remote.pos.clone();
  receive({ ...packet, id: remote.netId, x: start.x, z: start.z, i: remote.idx });
  step(0.05);
  const predicted = Math.atan2(remote.pos.x - start.x, remote.pos.z - start.z);
  assert.ok(Math.cos(predicted - (packet.h + packet.sl)) > 1 - 1e-9, 'follow the transmitted slide direction');
  assert.ok(Math.cos(predicted - moveHeading) > Math.cos(0.02), 'stay close to the original motion');
  const from = remote.pos.clone();
  net.isHost = () => true;
  net.handlers.left({ id: remote.netId });
  step();
  assert.ok(remote.auth && remote.drifting);
  const travel = Math.atan2(remote.pos.x - from.x, remote.pos.z - from.z);
  assert.ok(Math.cos(travel - moveHeading) > Math.cos(0.05), 'preserve momentum through the handoff');
});

test('bot takeover preserves drift turbo and ultimate charge on both sides of each reward threshold', () => {
  for (const [seconds, turbo, charge] of [
    [0.899, 0, 0], [0.9, 0, 0], [0.901, 0.7, 10],
    [1.999, 0.7, 10], [2, 0.7, 10], [2.001, 1.2, 18],
  ]) {
    const { race, player, remote, net, step, receive } = onlineGrid();
    step(0.05);
    race.track.holes = [];
    Object.assign(player, { speed: 50, drifting: true, driftDir: 1, driftTime: seconds });
    const packet = JSON.parse(JSON.stringify(player.serialize()));
    receive({ ...packet, id: remote.netId, i: remote.idx, z: remote.pos.z });
    step(); // local release, peer still displaying the drift
    assert.equal(player.turbo, turbo);
    assert.ok(remote.drifting);
    remote.def.ult = 'glide';
    remote.ult = 0;
    const multiplier = 1 + (remote.place - 1) * 0.12;
    net.isHost = () => true;
    net.handlers.left({ id: remote.netId });
    step();
    assert.ok(remote.auth && !remote.drifting);
    assert.equal(remote.turbo, turbo, 'handoff after ' + seconds + ' s');
    const earned = remote.ult / multiplier - 0.6 / 60; // remove passive charge
    assert.ok(Math.abs(earned - charge) < 1e-9, 'charge after ' + seconds + ' s');
    step();
    assert.equal(remote.turbo, Math.max(0, turbo - 1 / 60), 'no repeat reward');
  }
});

test('continuing a drift for one frame after takeover cannot earn a boost early', () => {
  const { race, player, remote, net, step, receive } = onlineGrid();
  step(0.05);
  race.track.holes = [];
  Object.assign(player, { speed: 50, drifting: true, driftDir: 1, driftTime: 0.887 });
  const packet = JSON.parse(JSON.stringify(player.serialize()));
  receive({ ...packet, id: remote.netId, i: remote.idx, z: remote.pos.z });
  step();
  net.isHost = () => true;
  net.handlers.left({ id: remote.netId });
  remote.aiDrift = 0.02;
  step(1 / 90); // still under 0.9 s, but rounding to 0.89 would cross the threshold
  assert.ok(remote.drifting);
  step();
  assert.equal(remote.drifting, false);
  assert.equal(remote.turbo, 0);
});

test('host migration respects low-speed drift release, spin and already released boosts', () => {
  for (const [state, expected] of [
    [{ dr: -1, dt: 2.001, s: 15 }, 1.2],
    [{ dr: 1, dt: 2.001, s: 50, sp: 0.5 }, 0],
    [{ dr: 0, dt: 2.001, s: 50, tu: 0.6 }, 0.6 - 1 / 60],
  ]) {
    const { race, remote, net, step, receive } = onlineGrid('bot');
    step(0.05);
    race.track.holes = [];
    receive({ ...remote.serialize(), ...state });
    step();
    net.isHost = () => true;
    net.handlers.left({ id: 'previous-host' });
    step();
    assert.ok(remote.auth && !remote.drifting);
    assert.equal(remote.turbo, expected);
  }
});

test('invalid drift data cannot grant a reward on takeover', () => {
  const { race, remote, net, step, receive } = onlineGrid();
  step(0.05);
  race.track.holes = [];
  for (const state of [{ dt: undefined }, { dt: -1 }, { dt: Infinity }, { dt: '2.1' }, { dr: 0, dt: 3 }, { dr: 2, dt: 3 }]) {
    receive({ ...remote.serialize(), s: 50, dr: 1, ...state });
    step();
    assert.equal(remote.driftTime, 0);
  }
  net.handlers.disconnect();
  step();
  assert.equal(remote.turbo, 0);
});

test('bot takeover only spends a full ultimate after a full-gauge boost', () => {
  for (const [kind, charge, nextStage] of [
    ['full', 100, 4], ['full', 99.999, 0], ['pad', 100, 0],
    ['start', 100, 0], ['short', 100, 0], ['short then pad', 100, 0],
  ]) {
    const { race, player, remote, net, receive, step } = onlineGrid();
    race.track.holes = [];
    step(0.05);
    player.def.ult = 'glide';
    player.ult = charge;
    player.gauge = kind === 'full' ? 100 : 50;
    if (kind === 'start') player.startBoost();
    else {
      if (kind !== 'pad') player.activateBooster();
      if (kind !== 'short') player.padBoost();
    }
    player.stageTimer = 0.01;
    const packet = JSON.parse(JSON.stringify(player.serialize()));
    receive({ ...packet, id: remote.netId, i: remote.idx, z: remote.pos.z });
    step();
    assert.equal(remote.ult, charge, kind);
    assert.equal(remote.stage, packet.st);
    const gaugeAfterRelease = player.gauge;
    net.isHost = () => true;
    net.handlers.left({ id: remote.netId });
    step();
    assert.equal(remote.stage, nextStage, kind);
    if (nextStage === 4) assert.equal(remote.ult, 0, kind);
    else assert.ok(remote.ult >= charge && remote.ult <= 100, kind);
    assert.equal(remote.gauge, gaugeAfterRelease, kind);
  }
});

test('a bot can finish a full boost from level 1 or 2 and spend the ultimate once', () => {
  for (const level of [1, 2]) {
    const { race, player, remote, net, receive, step } = onlineGrid();
    race.track.holes = [];
    step(0.05);
    player.def.ult = 'veil';
    player.gauge = player.ult = 100;
    player.activateBooster();
    if (level === 2) { player.stageTimer = 0.01; step(); }
    const packet = JSON.parse(JSON.stringify(player.serialize()));
    receive({ ...packet, id: remote.netId, i: remote.idx, z: remote.pos.z });
    step();
    assert.equal(remote.stage, level);
    net.handlers.disconnect();
    for (let i = 0; i < 200 && remote.stage !== 4; i++) step(0.05);
    assert.equal(remote.stage, 4);
    assert.equal(remote.ult, 0);
    for (let i = 0; i < 130 && remote.stage === 4; i++) step(0.05);
    assert.equal(remote.stage, 0);
    assert.ok(remote.ult < 1);
  }
});

test('a new host keeps the exact earned charge and does not round a partial gauge into a full boost', () => {
  const { race, player, remote, net, receive, step } = onlineGrid('bot');
  race.track.holes = [];
  step(0.05);
  player.def.ult = 'glide';
  player.ult = 64.12345;
  player.gauge = 99.5;
  receive({ ...JSON.parse(JSON.stringify(player.serialize())), id: remote.netId, i: remote.idx, z: remote.pos.z });
  step();
  net.isHost = () => true;
  net.handlers.left({ id: 'old-host' });
  assert.equal(remote.ult, 64.12345);
  assert.equal(remote.activateBooster(), true);
  assert.equal(remote.boostMax, 1);
  step();
  assert.ok(Math.abs(remote.ult - (64.12345 + 0.6 / 60 * 1.12)) < 1e-9);
});

test('missing or invalid meter data preserves the last charges until they are spent', () => {
  const { race, remote, net, step, receive } = onlineGrid();
  race.track.holes = [];
  step(0.05);
  remote.def.ult = 'veil';
  const packet = remote.serialize();
  receive({ ...packet, u: 72.25, g: 34.5, st: 3, bk: 'free' });
  step();
  assert.ok(remote.freeBoost);
  for (const u of [undefined, null, '100', NaN, -1, 101]) {
    receive({ ...packet, u, g: u });
    step();
    assert.equal(remote.ult, 72.25);
    assert.equal(remote.gauge, 34.5);
    assert.equal(remote.freeBoost, false);
  }
  receive({ ...packet, st: 4, stt: 0.01, u: 100 });
  step();
  assert.equal(remote.ult, 0);
  net.handlers.disconnect();
  step();
  assert.equal(remote.stage, 0);
  assert.ok(remote.ult < 1);
});

test('a slide survives drift release and angle wrap, then clears on respawn', () => {
  const { race, player } = makeRace();
  player.heading = Math.PI - 0.1;
  player.moveHeading = -Math.PI + 0.2;
  assert.equal(player.drifting, false);
  assert.equal(player.serialize().sl, 0.3);
  race.track.safeIdx = () => 0;
  player.respawn(race.track);
  assert.equal('sl' in JSON.parse(JSON.stringify(player.serialize())), false);
});

test('missing or invalid slide angles fall back to facing without retaining an old slide', () => {
  const { remote, step, receive } = onlineGrid();
  step(0.05);
  const packet = remote.serialize();
  receive({ ...packet, sl: -0.4 });
  step();
  assert.equal(remote.moveHeading, remote.heading - 0.4);
  for (const sl of [undefined, null, '0.7', 4, -4, NaN]) {
    receive({ ...packet, sl });
    step();
    assert.equal(remote.moveHeading, remote.heading);
  }
});

for (const speed of [40, -14]) {
  test('low-grip bot takeover near the angle wrap keeps ' + (speed > 0 ? 'forward' : 'reverse') + ' motion', () => {
    const { race, remote, net, step, receive } = onlineGrid();
    race.track.holes = [];
    race.track.theme.grip = 2.5;
    step(0.05);
    remote.moveHeading = remote.heading = Math.PI - 0.01;
    receive({ ...remote.serialize(), h: -Math.PI + 0.1, s: speed, dr: speed > 0 ? 1 : 0 });
    step();
    const from = remote.pos.clone(), heading = remote.heading;
    assert.ok(heading > Math.PI);
    net.handlers.disconnect();
    step();
    const travel = Math.atan2(remote.pos.x - from.x, remote.pos.z - from.z);
    assert.ok(Math.sign(speed) * Math.cos(travel - heading) > 0.999);
  });
}

test('leaving during countdown keeps the bot on the grid until GO', () => {
  const { race, remote, net, step, receive } = onlineGrid();
  race.track.holes = [];
  const grid = remote.pos.clone(), heading = remote.heading;
  receive({ ...remote.serialize(), h: 2, s: 40 });
  step();
  net.isHost = () => true;
  net.handlers.left({ id: remote.netId });
  step();
  assert.equal(race.phase, 'countdown');
  assert.equal(remote.net, null);
  assert.ok(remote.auth && remote.pos.equals(grid));
  assert.equal(remote.moveHeading, heading);
  step();
  step();
  assert.ok(remote.pos.z > grid.z);
});

test('a delayed first network update keeps remote racers ranked in their grid slots', () => {
  const { race, player, remote, step, receive } = onlineGrid();
  for (let i = 0; i < 4; i++) {
    step();
    assert.equal(remote.progressTotal(), -9);
    assert.equal(player.place, 1);
    assert.equal(remote.place, 2);
  }
  assert.equal(race.phase, 'race');
  receive({ ...remote.serialize(), l: 1, i: 0, z: 0, s: 25 });
  step();
  assert.equal(remote.place, 1);
});

for (const ctrl of ['remote', 'bot']) {
  test('only the latest ' + ctrl + ' update takes effect at local GO on a non-host', () => {
    const { race, player, remote, step, receive } = onlineGrid(ctrl);
    const grid = remote.pos.clone();
    const packet = remote.serialize();
    receive({ ...packet, s: 10, z: -20, i: 12, l: 4, f: 1 }, player.serialize());
    step();
    assert.equal(player.net, null);
    assert.equal(remote.lap, 0);
    assert.equal(remote.finished, false);
    receive({ ...packet, s: 15, z: -17.5, i: 13 });
    step();
    assert.equal(race.phase, 'countdown');
    assert.ok(remote.pos.equals(grid));
    assert.equal(remote.speed, 0);
    assert.equal(remote.progressTotal(), -9);
    step();
    assert.equal(race.phase, 'race');
    assert.equal(remote.speed, 15);
    assert.equal(remote.progressTotal(), -7);
    // 20% of the 5 m gap plus two frames of travel at 15 m/s.
    assert.ok(Math.abs(remote.pos.z - grid.z - 1.1) < 1e-9);
  });
}

test('remote interpolation uses the whole frame even when GO splits the local physics step', () => {
  const { race, player, step, advanceTo, go } = countdown(60);
  advanceTo(go - 1);
  race.online = true;
  let remoteDt;
  race.racers.push(Object.assign(Object.create(player), {
    ctrl: 'remote', isPlayer: false, updateRemote(dt) { remoteDt = dt; },
  }));
  step(0.04);
  assert.equal(remoteDt, 0.04);
  assert.ok(Math.abs(race.time - (0.04 - 1 / 60)) < 1e-9);
});

test('remote corrections after a packet gap cover the same distance in 50 ms at different frame rates', () => {
  for (const frames of [[0.05], [0.01, 0.025, 0.015], Array(3).fill(1 / 60), Array(6).fill(1 / 120)]) {
    const { remote, step, receive } = onlineGrid();
    step(0.05); // GO
    remote.pos.y = 1.5;
    const start = remote.pos.clone();
    remote.moveHeading = remote.heading = Math.PI * 2 - 0.5;
    receive({ ...remote.serialize(), x: start.x + 6, y: start.y + 3, z: start.z + 2, s: 20, h: 0 });
    remote.net.at -= 500; // prediction stops at 300 ms, adding 6 m along +Z
    for (const dt of frames) step(dt);
    // Match three 60 Hz steps, including the shortest turn through the angle wrap.
    const blend = 1 - 0.8 ** 3;
    assert.ok(Math.abs(remote.pos.x - start.x - 6 * blend) < 1e-9);
    assert.ok(Math.abs(remote.pos.z - start.z - 8 * blend) < 1e-9);
    assert.ok(Math.abs(remote.pos.y - start.y - 3 * (1 - (1 - 14 / 60) ** 3)) < 1e-9);
    assert.ok(Math.abs(remote.heading - (2 * Math.PI - 0.5 * (1 - blend))) < 1e-9);
  }
});

test('prediction follows a moving racer for at most 300 ms, then accepts fresh updates', () => {
  for (const fps of [20, 60, 120]) {
    const { remote, step, receive } = onlineGrid();
    step(0.05);
    const start = remote.pos.z;
    receive({ ...remote.serialize(), s: 20, h: 0 });
    for (let i = 1; i <= fps / 2; i++) {
      const prev = remote.pos.z;
      step(1 / fps);
      assert.ok(remote.pos.z > prev);
      assert.ok(remote.pos.z <= start + 20 * Math.min(i / fps, 0.3));
    }
    const prev = remote.pos.z;
    receive({ ...remote.serialize(), z: start + 10, s: 0 });
    step(1 / 60);
    assert.ok(Math.abs(remote.pos.z - (prev + (start + 10 - prev) * 0.2)) < 1e-9);
  }
});

test('a delayed return from a fall skips boxes between the pit and the respawn point', () => {
  const { race, remote, step, receive } = onlineGrid();
  step(0.05); // GO
  const packet = remote.serialize();
  const road = race.track.samples[packet.i - 6].p; // 15 m back, below the usual 20 m snap distance
  const box = addBox(race, remote.pos.clone().lerp(road, 0.5));
  receive({ ...packet, a: 2, y: -30 });
  for (let i = 0; i < 32; i++) step(0.05);
  assert.ok(remote.falling && remote.pos.y < -20);
  // The first packet we see on the road arrives after respawn protection has expired.
  receive({ ...packet, i: packet.i - 6, z: road.z, h: 0.6, a: 0, rt: 0 });
  step(0.05);
  assert.equal(box.active, true);
  assert.ok(remote.pos.equals(road));
  assert.equal(remote.falling, false);
  assert.equal(remote.model.body.rotation.x, 0);
  assert.ok(Math.abs(remote.heading - 0.6) < 1e-9);
});

test('a remote bot snaps once when the respawn packet replaces the fall before rendering', () => {
  const { race, remote, step, receive } = onlineGrid('bot');
  step(0.05);
  const packet = remote.serialize();
  const road = race.track.samples[packet.i - 6].p;
  receive({ ...packet, a: 2, y: -30 });
  receive({ ...packet, i: packet.i - 6, z: road.z, a: 0, rt: 1.5 });
  step(1 / 120);
  assert.ok(remote.pos.equals(road));
  receive({ ...packet, i: packet.i - 4, z: road.z + 5, rt: 1.4 });
  step(1 / 60);
  assert.ok(Math.abs(remote.pos.z - (road.z + 1)) < 1e-9, 'ordinary smoothing resumes immediately');
  step(1 / 60);
  assert.ok(Math.abs(remote.pos.z - (road.z + 1.8)) < 1e-9, 'the same packet must not snap twice');
});

for (const signal of ['fall', 'timer']) {
  test('a queued ' + signal + ' still restores the latest road position after protection expires between frames', () => {
    const { race, remote, step, receive } = onlineGrid();
    step(0.05);
    const packet = remote.serialize();
    const road = race.track.samples[packet.i - 6].p;
    const box = addBox(race, remote.pos.clone().lerp(road, 0.5));
    // A stalled tab receives several updates before it draws another frame.
    if (signal === 'fall') receive({ ...packet, a: 2, y: -30 });
    else receive({ ...packet, rt: 1.5, z: road.z - 2 });
    receive({ ...packet, i: packet.i - 6, z: road.z - 1, rt: 0 });
    receive({ ...packet, i: packet.i - 6, z: road.z, rt: 0, h: 0.5, sl: -0.25 });
    step(0.05);
    assert.equal(box.active, true);
    assert.ok(remote.pos.equals(road));
    assert.equal(remote.heading, 0.5);
    assert.equal(remote.moveHeading, 0.25, 'the latest packet is already sliding again');
    assert.equal(remote.respawnT, 0);
    assert.equal(remote.falling, false);

    receive({ ...packet, i: packet.i - 4, z: road.z + 5 });
    step(1 / 60);
    assert.ok(Math.abs(remote.pos.z - (road.z + 1)) < 1e-9, 'the return must be consumed once');
  });
}

test('a queued return across the lap line waits for local GO and uses the last lap and position', () => {
  const { race, remote, step, receive } = onlineGrid();
  const grid = remote.pos.clone();
  const packet = remote.serialize();
  const road = race.track.samples[13].p.clone();
  road.x = 9;
  const box = addBox(race, grid.clone().lerp(road, 0.5));
  receive({ ...packet, a: 2, y: -20, l: 1, i: 0 });
  receive({ ...packet, rt: 1.5, l: 0, i: 12, x: 8, z: -20 });
  step();
  receive({ ...packet, rt: 0, l: 0, i: 13, x: road.x, z: road.z });
  step();
  assert.equal(race.phase, 'countdown');
  assert.ok(remote.pos.equals(grid));
  step();
  assert.equal(race.phase, 'race');
  assert.ok(remote.pos.equals(road));
  assert.equal(remote.lap, 0);
  assert.equal(remote.progressTotal(), -7);
  assert.equal(box.active, true);
});

test('a second fall supersedes a queued return until the racer is back on the road', () => {
  const { remote, net, step, receive } = onlineGrid();
  step(0.05);
  const packet = remote.serialize();
  receive({ ...packet, a: 2, y: -10 });
  receive({ ...packet, rt: 1.5 });
  receive({ ...packet, a: 2, y: -12, x: 5 });
  step(1 / 60);
  assert.equal(remote.falling, true);
  assert.ok(Math.abs(remote.pos.x - 1) < 1e-9, 'do not snap to a falling packet');
  receive({ ...packet, x: 4 });
  net.handlers.left({ id: remote.netId });
  assert.ok(remote.ctrl === 'bot' && !remote.auth);
  assert.equal(remote.net, null);
  assert.ok(remote.falling, 'a non-host waits for the new bot controller');
  receive({ ...packet, x: 6 });
  step();
  assert.equal(remote.falling, false);
  assert.equal(remote.pos.x, 6);
});

test('a fresh respawn timer restores the reported position before predicting forward again', () => {
  const { race, remote, step, receive } = onlineGrid();
  step(0.05);
  const packet = remote.serialize();
  receive({ ...packet, rt: 0.4 });
  step();
  const road = race.track.samples[packet.i - 6].p;
  const box = addBox(race, road.clone().add(new THREE.Vector3(0, 0, 6)));
  receive({ ...packet, i: packet.i - 6, z: road.z, rt: 0.9, s: 20, h: 0 });
  remote.net.at -= 500; // stalled rendering would otherwise predict 6 m ahead
  step();
  assert.ok(remote.pos.equals(road));
  assert.equal(box.active, true);
  step();
  assert.ok(Math.abs(remote.pos.z - (road.z + 1.2)) < 1e-9);
  assert.equal(box.active, true);
});

test('a normal remote landing still smooths the position and heading', () => {
  const { remote, step, receive } = onlineGrid();
  step(0.05);
  const packet = remote.serialize();
  receive({ ...packet, a: 1, y: 3 });
  step();
  const height = remote.pos.y;
  assert.ok(remote.air && height > 0);
  receive({ ...packet, a: 0, z: packet.z + 5, h: 1 });
  step(1 / 60);
  assert.ok(!remote.air && remote.pos.y > 0 && remote.pos.y < height);
  assert.ok(Math.abs(remote.pos.z - (packet.z + 1)) < 1e-9);
  assert.ok(Math.abs(remote.heading - 0.2) < 1e-9);
});

test('a large correction still places the remote racer at the new position immediately', () => {
  const { remote, step, receive } = onlineGrid();
  step(0.05);
  const target = remote.pos.clone().add(new THREE.Vector3(21, 2, 0));
  receive({ ...remote.serialize(), x: target.x, y: target.y, z: target.z });
  step(1 / 120);
  assert.ok(remote.pos.equals(target));
});

test('a manual step past the whole start window cannot award a late boost', () => {
  const { race, key, step, advanceTo, go } = countdown(60);
  advanceTo(go - 1);
  key('ArrowUp', true);
  step(0.4); // PB.step can exceed the animation loop's 50 ms cap
  assert.ok(race.time > 0.35);
  assert.equal(race.stats.perfectstart, undefined);
});

test('a countdown already past GO cannot advance physics by more than one frame', () => {
  const { race, step } = countdown(60);
  race.cd = 0.9;
  step(0.01);
  assert.equal(race.time, 0.01);
});

for (const fps of [60, 120]) {
  test('perfect start includes 300 ms before GO at ' + fps + ' fps after resume', () => {
    const { race, player, key, light, cues, advanceTo, go } = countdown(fps);
    advanceTo(go - Math.round(0.3 * fps) - 1);
    key('KeyW', true);
    advanceTo(go - 1);
    assert.equal(race.start.state, 'hit');
    assert.equal(player.speed, 0);
    assert.equal(race.phase, 'countdown');
    assert.notEqual(light.getHex(), 0x30ff50);
    advanceTo(go);
    assert.equal(race.phase, 'race');
    assert.equal(race.time, 0);
    assert.equal(player.speed, 0, 'no free acceleration before the clock starts');
    assert.equal(light.getHex(), 0x30ff50);
    assert.deepEqual(cues, [
      ['count', go - 3 * fps], ['count', go - 2 * fps], ['count', go - fps], ['go', go],
    ]);
    assert.equal(player.stage, 3);
    assert.equal(race.stats.perfectstart, 1);
  });

  test('touch throttle earns a perfect start exactly 350 ms after GO at ' + fps + ' fps', () => {
    const { race, input, advanceTo, go } = countdown(fps);
    const last = go + Math.round(0.35 * fps);
    advanceTo(last - 1);
    input.setTouchMode(true);
    input.hold('Space', true);
    advanceTo(last);
    assert.equal(race.stats.perfectstart, 1);
  });

  test('one frame outside the perfect start window stays ineligible at ' + fps + ' fps', () => {
    const first = -Math.round(0.3 * fps), last = Math.round(0.35 * fps);
    for (const offset of [first - 1, last + 1]) {
      const { race, player, key, advanceTo, go } = countdown(fps);
      advanceTo(go + offset - 1);
      key('KeyW', true);
      advanceTo(go + last + 2);
      assert.equal(race.stats.perfectstart, undefined);
      assert.equal(player.stage, 0);
      assert.ok(player.speed > 0);
    }
  });
}
