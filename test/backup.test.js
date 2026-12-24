// Backup, restore and rollback, rehearsed against a stand-in Supabase and a throwaway git repository
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn, execFileSync } = require('node:child_process');
const B = require('../scripts/backup');
const ROOT = path.join(__dirname, '..');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pb-'));
const copy = x => JSON.parse(JSON.stringify(x));

// enough of Supabase's REST and admin API for the scripts: numbered rows, unique keys, foreign keys, paging
async function supabase(nextId = 1) {
  const db = { users: [], next: nextId, writes: 0, t: Object.fromEntries(B.TABLES.map(t => [t.name, []])) };
  const srv = http.createServer(async (req, res) => {
    let body = ''; for await (const c of req) body += c;
    const u = new URL(req.url, 'http://x'), q = u.searchParams, name = u.pathname.split('/').pop();
    const reply = (code, o) => { res.writeHead(code); res.end(JSON.stringify(o)); };
    if (req.method !== 'GET') db.writes++;
    if (u.pathname.startsWith('/auth')) {
      if (req.method === 'POST') { const n = JSON.parse(body); db.users.push(n); return reply(200, n); }
      const s = (q.get('page') - 1) * q.get('per_page'); return reply(200, { users: db.users.slice(s, s + +q.get('per_page')) });
    }
    const t = B.TABLES.find(x => x.name === name), rows = db.t[name];
    const match = r => ['user_id', 'version'].every(k => !q.get(k) || 'eq.' + r[k] === q.get(k));
    if (req.method === 'GET') return reply(200, rows.filter(match).slice(+q.get('offset') || 0, (+q.get('offset') || 0) + (+q.get('limit') || 1000)));
    if (req.method === 'PATCH') { const hit = rows.filter(match); hit.forEach(r => Object.assign(r, JSON.parse(body))); return reply(200, hit); }
    for (const r of JSON.parse(body)) {
      if (t.id && 'id' in r) return reply(400, { message: 'cannot insert a non-DEFAULT value into column "id"' });
      if (!db.users.some(x => x.id === r.user_id)) return reply(409, { message: 'foreign key' });
      const old = t.key && rows.find(x => t.key.every(k => x[k] === r[k]));
      if (!old) rows.push(Object.assign(t.id ? { id: db.next++ } : {}, r));
      else if (/merge/.test(req.headers.prefer)) Object.assign(old, r);
      else if (!/ignore/.test(req.headers.prefer)) return reply(409, { message: 'duplicate' });
    }
    reply(201, null);
  });
  await new Promise(ok => srv.listen(0, ok));
  const dir = tmp(), env = path.join(dir, 'env');
  fs.writeFileSync(env, `SUPABASE_URL=http://localhost:${srv.address().port}\nSUPABASE_SERVICE_ROLE_KEY=test\n`);
  return Object.assign(db, { env, stop: () => { srv.closeAllConnections && srv.closeAllConnections(); srv.close(); } });
}
const run = (script, args) => new Promise(ok => {
  const c = spawn(process.execPath, [path.join(ROOT, 'scripts', script), ...args]); let out = '';
  c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; }); c.on('close', code => ok({ code, out }));
});
function fill(db) {
  for (const id of ['u1', 'u2']) {
    db.users.push({ id, email: id + '@test.invalid' });
    db.t.purchases.push({ id: db.next++, user_id: id, product: 'starter', stripe_session: 'cs_' + id });
    db.t.gem_ledger.push({ id: db.next++, user_id: id, delta: 60, reason: 'topup', ref: 'stripe:' + id });
    db.t.player_saves.push({ user_id: id, coins: 1200, owned: ['ace'], pass: { xp: 5, wear: { nova: 'x' } }, granted: [db.t.purchases.at(-1).id], version: 4 });
    db.t.profiles.push({ user_id: id, name: 'P' + id });
    db.t.ranked.push({ user_id: id, season: 1, rp: 500 });
    db.t.econ_log.push({ id: db.next++, user_id: id, reason: 'solo', coins: 5 });
  }
}
const backup = async (db, dir) => { const r = await run('backup.js', ['--env', db.env, '--dir', dir]); assert.equal(r.code, 0, r.out); return path.join(dir, fs.readdirSync(dir).find(f => f.startsWith('players-'))); };

test('a lost project: everything comes back in an empty one, and paid items are not paid out twice', async () => {
  const a = await supabase(), b = await supabase(900), dir = tmp();
  try {
    fill(a); const before = copy(a.t), file = await backup(a, dir);
    assert.equal(a.writes, 0, 'a backup only reads');
    let r = await run('restore.js', [file, '--missing', '--env', b.env, '--dir', dir]);
    assert.equal(r.code, 0, r.out); assert.equal(b.writes, 0, 'nothing is written without --yes'); assert.match(r.out, /different project/);
    r = await run('restore.js', [file, '--missing', '--yes', '--env', b.env, '--dir', dir]);
    assert.equal(r.code, 0, r.out);
    assert.equal(b.users.length, 2);
    for (const s of b.t.player_saves) {
      assert.deepEqual(s.granted, [b.t.purchases.find(p => p.user_id === s.user_id).id]);
      assert.equal(s.coins, 1200);
    }
    for (const n of ['profiles', 'ranked']) assert.deepEqual(b.t[n], before[n]);
    const sizes = Object.values(b.t).map(x => x.length);
    await run('restore.js', [file, '--missing', '--yes', '--env', b.env, '--dir', dir]);
    assert.deepEqual(Object.values(b.t).map(x => x.length), sizes, 'a second run adds nothing');
    r = await run('restore.js', [file, '--env', b.env]);
    assert.match(r.out, /player_saves: 0 missing, 0 different/, 'new purchase numbers are not a difference');
  } finally { a.stop(); b.stop(); }
});

test('one player put back: others and everyone\'s payments are left alone', async () => {
  const a = await supabase(), dir = tmp();
  try {
    fill(a); const file = await backup(a, dir);
    for (const s of a.t.player_saves) { s.coins = 0; s.pass = {}; s.version = 9; }
    a.t.ranked[0].rp = 0;
    a.t.gem_ledger.push({ id: a.next++, user_id: 'u1', delta: -50, reason: 'buy:g', ref: 'buy:u1' });
    const r = await run('restore.js', [file, '--player', 'U1@test.invalid', '--yes', '--env', a.env, '--dir', dir]);
    assert.equal(r.code, 0, r.out);
    const [one, two] = a.t.player_saves;
    assert.equal(one.coins, 1200); assert.equal(one.pass.wear.nova, 'x'); assert.equal(one.version, 10); assert.equal(a.t.ranked[0].rp, 500);
    assert.equal(two.coins, 0); assert.equal(a.t.gem_ledger.length, 3);
    assert.ok(fs.readdirSync(dir).some(f => f.startsWith('before-restore-')));
    assert.ok(!/@test\.invalid/.test(r.out), 'emails are not printed');
  } finally { a.stop(); }
});

test('a damaged backup is refused', () => {
  const dir = tmp(), file = B.write(dir, 'x', { users: [], tables: {} }), z = require('node:zlib');
  const b = JSON.parse(z.gunzipSync(fs.readFileSync(file))); b.data.users.push({ id: 'x' });
  fs.writeFileSync(file, z.gzipSync(JSON.stringify(b)));
  assert.throws(() => B.read(file), /damaged/);
});

test('rollback puts the old files on main as a new commit, and refuses versions too old for the saves', () => {
  const dir = tmp(), origin = path.join(dir, 'o.git'), work = path.join(dir, 'w');
  const git = (...a) => execFileSync('git', a, { cwd: fs.existsSync(work) ? work : dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  git('init', '-q', '--bare', '-b', 'main', origin); git('clone', '-q', origin, work); git('checkout', '-q', '-B', 'main');
  git('config', 'user.name', 'T'); git('config', 'user.email', 't@test.invalid');
  const v = ['old', 'good', 'bad'].map(x => { fs.writeFileSync(path.join(work, 'f.txt'), x); if (x === 'bad') fs.writeFileSync(path.join(work, 'new.txt'), x); git('add', '.'); git('commit', '-qm', x); return git('rev-parse', 'HEAD'); });
  git('push', '-q', 'origin', 'main'); fs.writeFileSync(path.join(work, 'f.txt'), 'unfinished work');
  const roll = (...a) => { try { return execFileSync(process.execPath, [path.join(ROOT, 'scripts/rollback.js'), ...a], { cwd: work, encoding: 'utf8', stdio: 'pipe', env: Object.assign({}, process.env, { ROLLBACK_OLDEST: v[1] }) }); } catch (e) { return e.stderr; } };
  assert.match(roll(v[0], '--yes'), /too old/);
  assert.match(roll(v[1]), /Nothing changed/); assert.equal(git('ls-remote', 'origin', 'main').slice(0, 40), v[2]);
  assert.match(roll(v[1], '--yes'), /Pushed/);
  git('fetch', '-q');
  assert.equal(git('rev-parse', 'origin/main^{tree}'), git('rev-parse', v[1] + '^{tree}')); assert.equal(git('rev-parse', 'origin/main^'), v[2]);
  assert.equal(fs.readFileSync(path.join(work, 'f.txt'), 'utf8'), 'unfinished work'); assert.equal(git('rev-parse', 'HEAD'), v[2]);
});

test('a new Supabase project: schema.sql lets the server into every table, and /rest/v1/ on the project URL is fine', () => {
  const sql = fs.readFileSync(path.join(ROOT, 'supabase/schema.sql'), 'utf8');
  const made = [...sql.matchAll(/create table if not exists (public\.\w+)/g)].map(m => m[1]);
  const granted = /grant select, insert, update, delete on ([^;]+) to service_role;/.exec(sql)[1].split(/,\s*/);
  assert.deepEqual(granted.sort(), made.sort());
  for (const t of B.TABLES) assert.ok(made.includes('public.' + t.name));
  const env = path.join(tmp(), 'env');
  fs.writeFileSync(env, 'SUPABASE_URL=https://abc.supabase.co/rest/v1/\nSUPABASE_SERVICE_ROLE_KEY=k\n');
  assert.equal(B.connect(env).host, 'abc.supabase.co');
});
