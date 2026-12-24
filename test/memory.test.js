// Graphics memory given back at the end of a race (PB.freeTextures in js/chibi.js, called by endRace in js/game.js).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');

const node = o => Object.assign({ children: [], traverse(f) { f(this); this.children.forEach(c => c.traverse(f)); } }, o);
const texture = () => ({ isTexture: true, freed: 0, dispose() { this.freed++; } });

test('a finished race frees its own textures, bone tables and shadow map, but not the shared models', () => {
  const src = read('js/chibi.js'), a = src.indexOf('  PB.freeTextures = '), b = src.indexOf('  PB.disposeTree = ');
  assert.ok(a > 0 && b > a);
  const shared = texture(), face = texture(), shut = texture(), sky = texture(), deck = texture(), glow = texture();
  const PB = { CHARACTERS: [{ _gltf: node({ material: { map: shared } }) }, {}] };
  new Function('PB', src.slice(a, b))(PB);
  let bones = 0, shadows = 0, materials = 0;
  const dispose = () => materials++;
  PB.freeTextures(node({ background: null, children: [
    node({ material: { map: shared, dispose } }),
    node({ material: { map: face, userData: { maps: [face, shut] }, dispose }, skeleton: { dispose() { bones++; } } }),
    node({ material: [{ map: deck, emissiveMap: glow, dispose }, { uniforms: { sky: { value: sky }, t: { value: 1 } }, dispose }] }),
    node({ isLight: true, shadow: {}, dispose() { shadows++; } }), node({ isLight: true, dispose() { shadows++; } }),
  ] }));
  assert.deepStrictEqual([shared, face, shut, sky, deck, glow].map(t => t.freed), [0, 1, 1, 1, 1, 1]);
  assert.deepStrictEqual([bones, shadows, materials], [1, 1, 0]);
});

test('ending a race calls it', () => {
  const src = read('js/game.js'), end = src.slice(src.indexOf('  function endRace() {'));
  assert.ok(end.slice(0, end.indexOf('\n  }\n')).includes('PB.freeTextures(race.scene);'));
});
