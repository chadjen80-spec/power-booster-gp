// Backs up the player data in Supabase to one file on this computer: npm run backup  (docs/BACKUP.md)
// Holds emails and purchases: kept outside the project folder, so it can never be committed. Reads only.
//   --env FILE   use another project's SUPABASE_* keys       --dir FOLDER   where to put the file
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const PAGE = 1000;
// in this order: a save is read before the purchases it mentions, and accounts last, so nothing read earlier
// can point at something this backup lacks, even while people are playing. key: what makes a row the same row.
const TABLES = [
  { name: 'player_saves', key: ['user_id'] },
  { name: 'profiles', key: ['user_id'] },
  { name: 'ranked', key: ['user_id', 'season'] },
  { name: 'gem_ledger', key: ['ref'], id: true },
  { name: 'purchases', key: ['stripe_session'], id: true },
  { name: 'ranked_results', key: null, id: true },   // logs: no key of their own, restored only into an empty table
  { name: 'econ_log', key: null, id: true },
  { name: 'race_flags', key: null, id: true },
];

const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
function connect(envFile = path.join(ROOT, '.env')) {
  const env = {};
  try {
    for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
      const m = /^\s*(SUPABASE_[A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (m) env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  } catch (e) { throw new Error('cannot read ' + envFile); }
  const url = env.SUPABASE_URL ? new URL(env.SUPABASE_URL).origin : '',   // the dashboard also shows it with /rest/v1/ on the end
    key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error(`SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are needed in ${envFile}`);
  const call = async (p, opts = {}) => {
    const r = await fetch(url + p, Object.assign({}, opts, { headers: Object.assign({ apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, opts.headers) }));
    const text = await r.text();
    if (!r.ok) throw Object.assign(new Error(`${p.split('?')[0]}: ${r.status} ${text.slice(0, 200)}`), { status: r.status });
    return text ? JSON.parse(text) : null;
  };
  return { host: new URL(url).host, call };
}

async function readTable(db, t) {
  const order = (t.id ? ['id'] : t.key).join(','), rows = [];
  for (;;) {
    let page;
    try { page = await db.call(`/rest/v1/${t.name}?select=*&order=${order}&limit=${PAGE}&offset=${rows.length}`); }
    catch (e) { if (e.status === 404) return null; throw e; }   // a table this database doesn't have yet
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}
async function readUsers(db) {
  const users = [];
  for (let page = 1; ; page++) {
    const got = (await db.call(`/auth/v1/admin/users?page=${page}&per_page=${PAGE}`)).users;
    for (const u of got) users.push({ id: u.id, email: u.email || null, created_at: u.created_at, user_metadata: u.user_metadata || {} });
    if (got.length < PAGE) return users;
  }
}
async function readAll(db) {
  const tables = {};
  for (const t of TABLES) tables[t.name] = await readTable(db, t);
  return { users: await readUsers(db), tables };
}

const sum = data => crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex');
function write(dir, host, data, label = 'players') {
  const at = new Date().toISOString();
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${label}-${at.slice(0, 19).replace(/:/g, '')}Z.json.gz`);
  fs.writeFileSync(file + '.part', zlib.gzipSync(JSON.stringify({ format: 1, at, host, sha256: sum(data), data })));
  read(file + '.part');   // it opens and is whole, or this throws
  fs.renameSync(file + '.part', file);
  return file;
}
function read(file) {
  let b;
  try { b = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8')); } catch (e) { throw new Error(`${file} cannot be opened or is damaged`); }
  if (b.format !== 1 || sum(b.data) !== b.sha256) throw new Error(`${file} is damaged`);
  return b;
}
const backupDir = () => arg('--dir') || path.join(require('os').homedir(), 'PowerBooster-backups')   /* other accounts on this computer can't open it there */;
const counts = data => ['users ' + data.users.length].concat(TABLES.map(t => `${t.name} ${data.tables[t.name] ? data.tables[t.name].length : '(no table)'}`)).join(', ');

module.exports = { TABLES, connect, readAll, write, read, backupDir, counts, arg };

if (require.main === module) (async () => {
  const db = connect(arg('--env')), data = await readAll(db);
  const file = write(backupDir(), db.host, data);
  console.log(`Backed up ${db.host}\n  ${counts(data)}\n  ${path.resolve(file)} (${Math.ceil(fs.statSync(file).size / 1024)} KB, checked)`);
})().catch(e => { console.error('Backup failed: ' + e.message); process.exitCode = 1; });
