// The play-test frame-rate meter (js/fps.js): off unless asked for, and only racing time counts.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const src = fs.readFileSync(require.resolve('../js/fps.js'), 'utf8');

function open(search, store = {}) {
  let now = 0, next = null;
  const on = {}, boxes = [];
  const w = { PB: { race: null, quality: { level: 'low' }, getRace: () => w.PB.race }, location: { search }, performance: { now: () => now },
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } },
    requestAnimationFrame: f => { next = f; },
    document: { hidden: false, body: { appendChild: b => boxes.push(b) }, createElement: () => ({ style: {}, textContent: '' }), addEventListener: (t, f) => { on[t] = f; } } };
  w.window = w;
  vm.runInNewContext(src, w);
  const run = (secs, fps) => { for (let i = 0; i < secs * fps; i++) { now += 1000 / fps; const f = next; f(); } };
  return { w, store, boxes, run, on, text: () => boxes[0].textContent, skip: ms => { now += ms; } };
}

test('off for players; ?fps turns it on and stays on; ?fps=off turns it off', () => {
  assert.equal(open('').boxes.length, 0);
  assert.equal(open('?fpsx=1').boxes.length, 0);
  const a = open('?room=ABCD&fps');
  assert.equal(a.boxes.length, 1);
  assert.equal(open('', a.store).boxes.length, 1, 'remembered');
  assert.equal(open('?fps=off', a.store).boxes.length, 0);
  assert.equal(open('', a.store).boxes.length, 0, 'forgotten');
});

test('counts racing only: not the countdown, a pause, another app or the results screen', () => {
  const g = open('?fps'), r = { phase: 'countdown', paused: false };
  g.w.PB.race = r; g.run(5, 10);
  r.phase = 'race'; g.run(40.2, 50);
  r.paused = true; g.run(10, 5);
  r.paused = false;
  g.w.document.hidden = true; g.on.visibilitychange(); g.skip(60e3); g.w.document.hidden = false; g.on.visibilitychange();
  g.run(20.2, 50);
  r.phase = 'finished'; g.run(3, 5);
  assert.match(g.text(), /เฉลี่ย 50\.0 • ต่ำสุด 50\.0 • ต่ำกว่า 30 อยู่ 0 จาก (59|60) วิ • กราฟิก ต่ำ • ✅ ผ่าน/);
  g.w.PB.race = null; g.run(2, 60);
  assert.match(g.text(), /✅ ผ่าน/, 'still there on the results screen and in the menu');
});

test('a slow stretch or a freeze fails the race; a new race starts from zero', () => {
  const g = open('?fps');
  g.w.PB.race = { phase: 'race' }; g.run(50, 60); g.skip(6000); g.run(10, 60);   // a 6 s freeze
  g.w.PB.race = null; g.run(1, 60);
  assert.match(g.text(), /ไม่ผ่าน/);
  g.w.PB.race = { phase: 'race' }; g.run(30.5, 45);
  g.w.PB.race.phase = 'finished'; g.run(1, 45);
  assert.match(g.text(), /เฉลี่ย 45\.0 .*✅ ผ่าน/);
  g.w.PB.race = { phase: 'race' }; g.run(5, 60);
  g.w.PB.race = null; g.run(1, 60);
  assert.match(g.text(), /วัดสั้นเกินไป/);
});
