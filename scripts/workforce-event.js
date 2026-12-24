#!/usr/bin/env node
// Send a Power Booster GP event to MCR AI Workforce from your own PC (where Workforce runs on localhost).
// See docs/WORKFORCE.md. Reads WORKFORCE_URL / WORKFORCE_API_KEY from the environment or the project's .env.
//
//   node scripts/workforce-event.js season-start --season 2 --name "OCEAN STORM" --dates "1 ม.ค. – 31 มี.ค. 2570"
//   node scripts/workforce-event.js skin-release --char blaze --skin "Inferno Rider" --how "ใน Season Pass พรีเมียม"
//   node scripts/workforce-event.js ranked-weekly            (reads the live leaderboard)
//   node scripts/workforce-event.js ranked-season-end        (reads the live leaderboard)
// Add --dry-run to print the jobs without sending them. --site overrides the game address for leaderboard reads.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
try {   // same .env loader as server.js
  for (const line of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch (e) { /* no .env file */ }
const wf = require(path.join(ROOT, 'workforce'));

const USAGE = `usage: node scripts/workforce-event.js <season-start|skin-release|ranked-weekly|ranked-season-end> [options] [--dry-run]
  season-start       --season N --name "NAME" [--dates "..."] [--price "149 บาท"] [--art "..."]
  skin-release       --char ${wf.CHAR_IDS.join('|')} --skin "NAME" [--how "ในร้านค้าในเกม"] [--art "..."]
  ranked-weekly      [--week 2026-W48] [--site URL]
  ranked-season-end  --season N [--site URL] [--art "..."]`;

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { out._.push(a); continue; }
    const k = a.slice(2);
    if (k === 'dry-run' || k === 'help') { out[k] = true; continue; }
    if (i + 1 >= argv.length) throw new Error(`--${k} needs a value`);
    out[k] = argv[++i];
  }
  return out;
}

// ISO week, e.g. 2026-W48 (Thailand time)
function isoWeek(d = new Date(Date.now() + 7 * 3600000)) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const week = Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

async function leaderboard(site, season) {
  const base = (site || process.env.PUBLIC_URL || 'https://power-booster-gp.onrender.com').replace(/\/+$/, '');
  const r = await fetch(`${base}/api/ranked/leaderboard${season ? '?season=' + encodeURIComponent(season) : ''}`, { signal: AbortSignal.timeout(60000) });   // Render free plan may be asleep
  if (!r.ok) throw new Error(`leaderboard ${r.status} from ${base}`);
  return r.json();
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0];
  if (!cmd || args.help) { console.log(USAGE); return cmd ? 0 : 2; }

  let event, data;
  if (cmd === 'season-start') {
    event = 'season_start';
    data = { season: args.season, name: args.name, dates: args.dates, price: args.price, art: args.art };
  } else if (cmd === 'skin-release') {
    event = 'skin_release';
    data = { char: args.char, skin: args.skin, how: args.how, art: args.art };
  } else if (cmd === 'ranked-weekly' || cmd === 'ranked-season-end') {
    const lb = await leaderboard(args.site, args.season);
    event = cmd === 'ranked-weekly' ? 'ranked_weekly' : 'ranked_season_end';
    data = { season: lb.season, top: lb.top, week: args.week || isoWeek(), art: args.art };
    console.log(`leaderboard: season ${lb.season}, ${lb.top.length} ranked players`);
  } else {
    console.error(`unknown command "${cmd}"\n${USAGE}`);
    return 2;
  }

  if (args['dry-run']) {
    console.log(JSON.stringify(wf.build(event, data), null, 2));
    return 0;
  }
  const jobs = await wf.send(event, data);
  const web = (process.env.WORKFORCE_WEB_URL || 'http://localhost:3000').replace(/\/+$/, '');
  for (const j of jobs) console.log(`${j.created ? 'created' : 'already existed'}: job ${j.id} (${j.status}) → ${web}/jobs/${j.id}`);
  console.log('Approve the results in the Workforce dashboard before posting them.');
  return 0;
}

main().then(code => { process.exitCode = code; }, e => {
  console.error(e instanceof wf.EventError ? `error: ${e.message}\n${USAGE}` : `error: ${e.message}`);
  process.exitCode = 1;
});
