// A merge once dropped the whole 💎 block from style.css and the top-up screen went live unstyled.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('the gems badge and the top-up screen have styles', () => {
  const css = read('css/style.css'), used = read('index.html') + read('js/game.js');
  for (const c of ['badges', 'gem-badge', 'topup-panel', 'topup-sub', 'tu-packs', 'tu-pack', 'tu-history', 'tu-note']) {
    assert.ok(used.includes(c), `${c} is no longer used: drop it from this list`);
    assert.match(css, new RegExp(`\\.${c}\\s*\\{`), `.${c} has no rule in style.css`);
  }
});

// "+360" in the gems history once took the size of the race position (.pos) and ran off the panel
test('amounts in the gems history use class names of their own', () => {
  const css = read('css/style.css'), m = /x\.delta < 0 \? '(\w+)' : '(\w+)'/.exec(read('js/game.js'));
  assert.ok(m);
  for (const c of m.slice(1)) {
    assert.match(css, new RegExp(`\\.tu-history li b\\.${c}\\s*\\{`));
    assert.doesNotMatch(css, new RegExp(`(^|[\\s,}])\\.${c}[\\s,{]`, 'm'), `.${c} is also a general rule`);
  }
});
