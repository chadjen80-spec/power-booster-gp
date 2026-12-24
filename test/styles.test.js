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
