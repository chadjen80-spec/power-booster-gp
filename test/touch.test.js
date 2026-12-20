const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function element() {
  const listeners = {};
  return {
    style: {}, classList: { add() {}, remove() {} },
    setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }),
    addEventListener(type, fn, capture) {
      const handlers = listeners[type] ??= [];
      if (capture === true) handlers.unshift(fn);
      else handlers.push(fn);
    },
    emit(type, pointerId, clientX = 100) {
      for (const fn of listeners[type] || []) fn({ pointerId, clientX, clientY: 20, code: 'KeyW', preventDefault() {} });
    },
  };
}

function controls() {
  const zone = element(), gas = element(), window = element();
  gas.dataset = { hold: 'KeyW' };
  const document = {
    ...element(), body: element(),
    documentElement: {}, getElementById: id => id === 't-stick-zone' ? zone : element(),
    querySelectorAll: () => [gas],
  };
  const held = [], steering = [];
  window.matchMedia = () => ({ matches: false });
  window.PB = { input: {
    hold: (code, down) => held.push([code, down]),
    setSteer: value => steering.push(value),
    setTouchMode() {},
  } };
  // game.js registers its keyboard handler before touch.js loads.
  window.addEventListener('keydown', e => window.PB.input.hold(e.code, true));
  vm.runInNewContext(fs.readFileSync(require.resolve('../js/touch.js'), 'utf8'), { window, document });
  return { zone, gas, window, document, held, steering };
}

test('losing pointer capture releases only the affected finger and allows steering again', () => {
  const { zone, gas, window, held, steering } = controls();
  zone.emit('pointerdown', 1);
  zone.emit('pointermove', 1, 40);
  gas.emit('pointerdown', 2);
  gas.emit('pointerdown', 3);
  window.emit('pointerup', 2);
  gas.emit('lostpointercapture', 2);
  zone.emit('lostpointercapture', 1);
  assert.deepEqual(held, [['KeyW', true]]);
  assert.deepEqual(steering, [1, null]);
  gas.emit('lostpointercapture', 3);
  assert.deepEqual(held, [['KeyW', true], ['KeyW', false]]);
  zone.emit('pointerdown', 4);
  zone.emit('pointermove', 4, 130);
  assert.equal(steering.at(-1), -0.5);
});

test('a release outside the control works even when pointer capture fails', () => {
  const { zone, gas, window, held, steering } = controls();
  zone.setPointerCapture = gas.setPointerCapture = () => { throw new Error('capture refused'); };
  zone.emit('pointerdown', 1);
  zone.emit('pointermove', 1, 200);
  gas.emit('pointerdown', 2);
  window.emit('pointercancel', 1);
  window.emit('pointerup', 2);
  assert.deepEqual(steering, [-1, null]);
  assert.deepEqual(held, [['KeyW', true], ['KeyW', false]]);
});

for (const event of ['blur', 'pagehide', 'visibilitychange']) {
  test(event + ' releases all controls exactly once when leaving the game', () => {
    const { zone, gas, window, document, held, steering } = controls();
    zone.emit('pointerdown', 1);
    zone.emit('pointermove', 1, 200);
    gas.emit('pointerdown', 2);
    gas.emit('pointerdown', 3);
    document.hidden = false;
    document.emit('visibilitychange');
    assert.equal(held.length, 1);
    assert.equal(steering.length, 1);
    document.hidden = true;
    (event === 'visibilitychange' ? document : window).emit(event);
    assert.deepEqual(steering, [-1, null]);
    assert.deepEqual(held, [['KeyW', true], ['KeyW', false]]);
    window.emit('pointercancel', 1);
    window.emit('pointerup', 2);
    gas.emit('lostpointercapture', 3);
    assert.equal(steering.length, 2);
    assert.equal(held.length, 2);
  });
}

test('keyboard handoff clears steering without releasing the new physical key', () => {
  const { zone, gas, window, held, steering } = controls();
  window.emit('touchstart');
  zone.emit('pointerdown', 1);
  zone.emit('pointermove', 1, 70);
  gas.emit('pointerdown', 2);
  window.emit('keydown');
  window.emit('pointerup', 2);
  assert.deepEqual(steering, [0.5, null]);
  assert.deepEqual(held, [['KeyW', true], ['KeyW', false], ['KeyW', true]]);
  assert.equal(window.PB.touchState.active, false);
});

test('reusing an ID after a missed release clears the previous press', () => {
  const { gas, window, held } = controls();
  gas.emit('pointerdown', 2);
  window.emit('pointerdown', 2);
  gas.emit('pointerdown', 2);
  window.emit('pointerup', 2);
  assert.deepEqual(held, [['KeyW', true], ['KeyW', false], ['KeyW', true], ['KeyW', false]]);
});
