// AI-designed tracks: weather and hazards the server lets through (trackai.js, js/hazards.js)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { check } = require('../trackai');
const { KINDS } = require('../js/hazards');
const { TRACKS } = require('../js/tracks');
const AVOID = [0.1, 0.27, 0.35, 0.52, 0.6, 0.76, 0.85];
const base = TRACKS.find(t => t.id === 'cove');
const design = o => Object.assign({ name: 'Test', th: 'ทดสอบ', desc: 'ทดสอบ', theme: 'cove', width: 20,
  points: base.pts.map(([x, y, z]) => ({ x, y, z })), jumps: [], sky: 'theme', weather: 'clear', hazards: [] }, o);
const track = o => { const r = check(design(o)); assert.ok(r.track, String(r.problems)); return r.track; };
const hz = (type, at, o) => Object.assign({ type, at, len: 0.1, lat: 0.3, n: 1 }, o);

test('sky, weather and hazards reach the track', () => {
  const t = track({ sky: 'night', weather: 'rain', hazards: [hz('meteor', 0.4), hz('boulder', 0.2, { n: 2 })] });
  assert.equal(t.sky, 'night'); assert.equal(t.weather, 'rain');
  assert.deepEqual(t.hazards.map(h => h.type), ['meteor', 'boulder']);
  assert.equal(t.hazards[0].len, 0.1); assert.equal(t.hazards[1].n, 2);
});

test('hazards keep clear of jumps, item boxes, boost pads, the line and each other', () => {
  const jumps = [{ at: 0.19, gap: 20 }, { at: 0.44, gap: 10 }, { at: 0.68, gap: 0 }];
  for (const type of Object.keys(KINDS).filter(k => !KINDS[k].zone)) for (let a = 0; a <= 1; a += 0.05) {
    const t = track({ jumps, hazards: [hz(type, a, { n: 4 }), hz('mud', a), hz('ice', a, { n: 3 })] });
    const all = t.hazards.concat(t.featureList.filter(f => f.type === 'hole'));
    assert.ok(all.length, `${type} at ${a} found no place`);
    const spans = all.map(h => [h.at, h.at + ((h.n || 1) - 1) * 14 / t.samples]).sort((p, q) => p[0] - q[0]);
    for (const [s, e] of spans) {
      assert.ok(s >= 0.049 && e <= 0.951, `${type}: ${s}-${e}`);
      for (const f of AVOID) assert.ok(f < s - 0.018 || f > e + 0.018, `${type} at ${s}-${e} sits on ${f}`);
      for (const j of t.featureList.filter(f => f.type === 'jump')) assert.ok(s > j.at + 0.048 || e < j.at - 0.023, `${type} at ${s}-${e} is too near the jump at ${j.at}`);
    }
    for (let i = 1; i < spans.length; i++) assert.ok(spans[i][0] > spans[i - 1][1] + 0.038);
  }
});

test('nonsense from the model is cleaned up', () => {
  const t = track({ sky: 'purple', weather: 'frogs', hazards: [null, hz('constructor', 0.3), hz('dragon', 0.3), hz('boulder', NaN, { lat: 99, n: -5 }), hz('meteor', 'x', { len: 50 })] });
  assert.equal(t.sky, 'theme'); assert.equal(t.weather, 'clear');
  assert.deepEqual(t.hazards.map(h => h.type), ['boulder', 'meteor']);
  assert.equal(t.hazards[0].lat, 0.7); assert.equal(t.hazards[0].n, 1); assert.equal(t.hazards[1].len, 0.2);
  assert.ok(track({ hazards: Array.from({ length: 30 }, (_, i) => hz('mud', i / 30)) }).hazards.length <= 7);
});

test('no rain under the sea; pits become holes in the road', () => {
  const t = track({ theme: 'abyss', sky: 'night', weather: 'rain', hazards: [hz('pit', 0.42)] });
  assert.equal(t.sky, 'theme'); assert.equal(t.weather, 'clear');
  assert.equal(t.hazards.length, 0);
  assert.equal(t.featureList.filter(f => f.type === 'hole').length, 1);
});

test('the built-in tracks carry no weather or hazards (online and Ranked stay as they were)', () => {
  for (const t of TRACKS) for (const k of ['sky', 'weather', 'hazards', 'featureList']) assert.ok(!(k in t), `${t.id}.${k}`);
});

test('js/hazards.js is loaded before the track builder and cached for offline play', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), html = read('index.html');
  assert.ok(html.indexOf('js/hazards.js') > 0 && html.indexOf('js/hazards.js') < html.indexOf('js/track.js'));
  assert.match(read('sw.js'), /'js\/hazards\.js'/);
});
