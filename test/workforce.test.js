// Leaderboard names go into the game's public posts only for players who agreed (share: true).
// build() only prepares the job bodies: nothing is sent and nothing is posted.
// Run: npm test
const test = require('node:test');
const assert = require('node:assert');
const wf = require('../workforce');

const top = [
  { name: 'Speedy', rp: 900, wins: 12, share: true },
  { name: 'SecretOne', rp: 800, wins: 9, share: false },
  { name: 'NoFlag', rp: 700, wins: 7 },   // a row from a server without the flag
  { name: 'Fourth', rp: 600, wins: 5, share: true },
];
const text = built => JSON.stringify(built.jobs);

test('ranked_weekly hides the names of players who did not agree', () => {
  const t = text(wf.build('ranked_weekly', { season: 1, week: '2026-W49', top }));
  assert.match(t, /Speedy/);
  assert.match(t, /Fourth/);
  assert.doesNotMatch(t, /SecretOne/);
  assert.doesNotMatch(t, /NoFlag/);
  assert.match(t, /ผู้เล่นอันดับ 2/);
  assert.match(t, /ผู้เล่นอันดับ 3/);
});

test('ranked_season_end keeps an anonymous champion off the poster', () => {
  const b = wf.build('ranked_season_end', { season: 1, top: [top[1], top[0], top[2]] });
  const t = text(b);
  assert.doesNotMatch(t, /SecretOne|NoFlag/);
  assert.strictEqual(b.jobs[0].poster.title, 'SEASON CHAMPION');
  assert.match(t, /Speedy/);
});
