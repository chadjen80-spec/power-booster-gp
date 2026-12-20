const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const THREE = require('three');

// Drive the production pose solver with a minimal joint hierarchy, without a GPU.
const window = {};
vm.runInNewContext(fs.readFileSync(require.resolve('../js/chibi.js'), 'utf8'), { window, THREE });
const joint = () => new THREE.Group();
function rider(gesture, side) {
  const pelvis = joint();
  const legs = [-1, 1].map(s => {
    const thigh = joint(), shin = joint(), foot = joint();
    pelvis.add(thigh); thigh.add(shin); shin.add(foot);
    thigh.position.x = s * 0.13;
    shin.position.y = foot.position.y = -0.33;
    return { s, thigh, shin, foot, a: 0.33, b: 0.33 };
  });
  return {
    root: joint(), upper: joint(), head: joint(), board: joint(), arms: [joint(), joint()], hair: [],
    rig: { legs, pelvis, hip: 0.78, fores: [joint(), joint()] }, hipY: 0.85,
    idle: { gesture, pace: 1, side, wink: gesture === 'wave' },
    anim: { lean: 0, leanV: 0, crouch: 0, sway: 0, swayV: 0, blink: 3 },
  };
}
const step = (m, time, opts) => window.PB.animateRider(m, {
  time, dt: 1 / 30, mode: 'stand', speed: 0, steer: 0, drift: 0, stage: 0, ...opts,
});

test('showroom gestures shift weight without sliding or lifting either foot', () => {
  for (const [i, gesture] of ['wave', 'bow', 'pump', 'beat', 'glide'].entries()) {
    const m = rider(gesture, i % 2 ? -1 : 1);
    step(m, 0);
    const start = m.rig.legs.map(l => l.foot.getWorldPosition(new THREE.Vector3()));
    const hip = m.rig.pelvis.position.x;
    for (let frame = 1; frame <= 25 * 30; frame++) {
      step(m, frame / 30);
      if (frame === 5 * 30) assert.ok(hip * m.rig.pelvis.position.x < 0);
      m.rig.legs.forEach(({ foot }, k) => {
        assert.ok(foot.getWorldPosition(new THREE.Vector3()).distanceTo(start[k]) < 1e-6, gesture);
      });
      for (const part of [m.head, m.upper, ...m.arms, ...m.rig.fores]) {
        assert.ok(Number.isFinite(part.quaternion.lengthSq()));
      }
    }
  }
});

test('Nova reuses her wink texture and returns to the normal expression in shop and race', () => {
  const m = rider('wave', 1);
  const face = m.face = { mat: { userData: { maps: [] } }, open: {}, shut: {}, makeWink: () => ({}) };
  step(m, 1, { greet: false });
  assert.equal(face.mat.map, face.open);
  assert.ok(Math.abs(m.arms[0].rotation.z) < 0.5);
  for (const t of [1, 25]) {
    step(m, t);
    assert.equal(face.mat.map, face.wink);
  }
  assert.equal(face.mat.userData.maps.length, 1);
  step(m, 1, { mode: 'ride' });
  assert.equal(face.mat.map, face.open);
});

// Advance the same number of seconds at different render rates. A remote
// rider can receive the same speed several frames in a row.
function raceDriver(fps = 60) {
  const m = rider('wave', 1);
  let frame = 0;
  function run(seconds, options) {
    for (let i = 0; i < Math.round(seconds * fps); i++) {
      const time = frame++ / fps;
      step(m, time, { mode: 'ride', dt: 1 / fps, speed: 70,
        ...(typeof options === 'function' ? options(time) : options) });
    }
  }
  return { m, run };
}

test('acceleration sweeps the arms back, settles at cruise and returns on turbo', () => {
  for (const fps of [30, 60, 120]) {
    const { m, run } = raceDriver(fps);
    run(2, t => ({ speed: 35 * Math.floor(t * 15) / 15 }));
    const fast = m.upper.rotation.x, arm = m.arms[0].rotation.x;
    run(1, {});
    const cruise = m.upper.rotation.x;
    assert.ok(fast > cruise + 0.1 && arm > m.arms[0].rotation.x + 0.2);
    run(0.6, { turbo: true });
    assert.ok(m.upper.rotation.x > cruise + 0.15);
  }
});

test('turns mirror the balance arms and countersteering keeps the drift edge', () => {
  for (const s of [-1, 1]) {
    const { m, run } = raceDriver();
    run(1, { steer: s });
    const height = m.rig.pelvis.position.y;
    const [outer, inner] = s > 0 ? m.arms : [...m.arms].reverse();
    assert.ok(Math.abs(outer.rotation.z) > Math.abs(inner.rotation.z) + 0.5);
    assert.ok(m.upper.rotation.z * s < 0 && m.head.rotation.y * s > 0);
    run(1, { steer: -s, drift: s });
    assert.ok(m.rig.pelvis.position.x * s > 0 && m.rig.pelvis.position.y < height);
    run(1, {});
    assert.ok(Math.abs(m.upper.rotation.z) < 0.01);
  }
});

test('jump folds at the apex, extends for landing and recovers with fixed feet', () => {
  const { m, run } = raceDriver();
  const hip = () => m.rig.pelvis.position.y;
  const feet = () => m.rig.legs.map(l => l.foot.getWorldPosition(new THREE.Vector3()));
  run(0.5, {});
  const start = feet(), cruise = hip();
  run(0.3, { ramp: true });
  assert.ok(hip() < cruise);
  run(0.3, { air: true, vy: 18 });
  const launch = hip();
  run(0.3, { air: true, vy: 0 });
  const apex = hip();
  run(0.3, { air: true, vy: -18 });
  assert.ok(apex + 0.1 < Math.min(launch, hip()));
  const forearm = m.rig.fores[0].rotation.x;
  run(1 / 60, {});
  assert.ok(Math.abs(m.rig.fores[0].rotation.x - forearm) < 0.04, 'touchdown should not replay the apex pose');
  run(8 / 60, {});
  assert.ok(hip() < cruise - 0.07);
  feet().forEach((v, i) => assert.ok(v.distanceTo(start[i]) < 1e-6));
  run(0.85, {});
  assert.ok(Math.abs(hip() - cruise) < 0.02);
});

test('a normal jump keeps eyes open and a hit still makes the rider flinch', () => {
  const { m, run } = raceDriver();
  const face = m.face = { mat: {}, open: {}, shut: {} };
  run(0.4, { air: true, vy: 0 });
  assert.equal(face.mat.map, face.open);
  const tucked = m.arms[1].rotation.z;
  run(0.4, { air: true, hit: true });
  assert.equal(face.mat.map, face.shut);
  assert.ok(m.arms[1].rotation.z > tucked + 0.3);
  run(0.4, {});
  assert.equal(face.mat.map, face.open);
});
