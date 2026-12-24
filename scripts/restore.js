// Puts player data back from a file made by scripts/backup.js (docs/BACKUP.md). Changes nothing without --yes.
//   npm run restore -- FILE                          what differs between the backup and the database now
//   npm run restore -- FILE --missing                add accounts and rows that are gone; existing ones stay as they are
//   npm run restore -- FILE --player EMAIL-OR-ID     one player back to how they were (coins, skins, Pass, profile, Ranked)
//   npm run restore -- FILE --everyone               every player back to how they were
// Purchases and gems are only ever added when missing, never changed or removed: they follow real payments.
// Before writing, the database as it is now is backed up too. --env FILE: another project's keys (for a drill).
const B = require('./backup');

const keyOf = (t, r) => t.key.map(k => r[k]).join('|');
const T = Object.fromEntries(B.TABLES.map(t => [t.name, t]));
const OWN = ['player_saves', 'profiles', 'ranked'];          // a player's state: may be put back
const FACTS = ['purchases', 'gem_ledger'];                   // what happened: only added
const LOGS = ['ranked_results', 'econ_log', 'race_flags'];
const IGNORE = ['version', 'updated_at'];
const same = (a, b) => { const c = r => JSON.stringify(Object.keys(r).filter(k => !IGNORE.includes(k)).sort().map(k => [k, sorted(r[k])])); return c(a) === c(b); };
const sorted = v => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v);

// what to write; mode: 'missing' | 'player' | 'everyone'
function plan(old, now, mode, who) {
  const only = mode === 'player' ? old.users.filter(u => u.id === who || (u.email && who && u.email.toLowerCase() === who.toLowerCase())).map(u => u.id) : null;
  if (only && !only.length) throw new Error('that player is not in this backup');
  const mine = r => !only || only.includes(r.user_id);
  const have = new Set(now.users.map(u => u.id));
  const p = { users: old.users.filter(u => !have.has(u.id) && (!only || only.includes(u.id))), add: {}, change: {}, only };
  const known = new Set([...have, ...old.users.map(u => u.id)]);
  // purchases may have other row numbers in this database (a new project): compare what was paid out, not the numbers
  const paid = data => { const m = new Map((data.tables.purchases || []).map(r => [Number(r.id), r.stripe_session])); return r => (r.granted ? Object.assign({}, r, { granted: r.granted.map(id => m.get(Number(id)) || id).sort() }) : r); };
  const oldPaid = paid(old), nowPaid = paid(now);
  for (const name of [...FACTS, ...OWN]) {
    const cur = new Map((now.tables[name] || []).map(r => [keyOf(T[name], r), r]));
    const rows = (old.tables[name] || []).filter(r => mine(r) && known.has(r.user_id));
    p.add[name] = rows.filter(r => !cur.has(keyOf(T[name], r)));
    p.change[name] = OWN.includes(name) ? rows.filter(r => cur.has(keyOf(T[name], r)) && !same(oldPaid(r), nowPaid(cur.get(keyOf(T[name], r))))) : [];
  }
  for (const name of LOGS) p.add[name] = !only && now.tables[name] && !now.tables[name].length ? old.tables[name] || [] : [];
  for (const name of Object.keys(p.add)) if (p.add[name].length && !now.tables[name]) throw new Error(`the database has no table ${name}: run supabase/schema.sql first`);
  return p;
}

async function apply(db, old, p, change) {
  for (const u of p.users) {
    const made = await db.call('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ id: u.id, email: u.email || undefined, email_confirm: true, user_metadata: u.user_metadata }) });
    if (made.id !== u.id) throw new Error('Supabase gave a restored account a new id, so its data cannot be attached. Stopped; delete that account in the dashboard.');
  }
  const insert = async (name, rows, merge) => {
    for (let i = 0; i < rows.length; i += 200) {
      const t = T[name], part = rows.slice(i, i + 200).map(r => { const c = Object.assign({}, r); if (t.id) delete c.id; return c; });   // the database numbers rows itself
      await db.call(`/rest/v1/${name}${t.key ? '?on_conflict=' + t.key.join(',') : ''}`, { method: 'POST',
        headers: { Prefer: `return=minimal${t.key ? `,resolution=${merge ? 'merge' : 'ignore'}-duplicates` : ''}` }, body: JSON.stringify(part) });
    }
  };
  for (const name of FACTS) await insert(name, p.add[name]);
  // a save lists the purchases already paid out by row number; those rows may have new numbers now
  const session = new Map((old.tables.purchases || []).map(r => [Number(r.id), r.stripe_session]));
  const number = new Map((await B.readAll({ call: q => (q.startsWith('/rest/v1/purchases') ? db.call(q) : q.startsWith('/auth') ? { users: [] } : []) })).tables.purchases.map(r => [r.stripe_session, r.id]));
  const save = r => Object.assign({}, r, { granted: (r.granted || []).map(id => number.get(session.get(Number(id)))).filter(id => id !== undefined) });
  await insert('player_saves', p.add.player_saves.map(save));
  await insert('profiles', p.add.profiles);
  await insert('ranked', p.add.ranked);
  for (const name of LOGS) await insert(name, p.add[name]);
  if (!change) return;
  for (const r of p.change.player_saves) {
    // the game may be writing this save right now: replace only the version just read, and count on from it
    let done = false;
    for (let i = 0; i < 5 && !done; i++) {
      const q = `/rest/v1/player_saves?user_id=eq.${encodeURIComponent(r.user_id)}`;
      const [cur] = await db.call(q + '&select=version');
      const body = Object.assign(save(r), { version: cur.version + 1, updated_at: new Date().toISOString() });
      done = (await db.call(`${q}&version=eq.${cur.version}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(body) })).length > 0;
    }
    if (!done) throw new Error('a save kept changing while it was restored: ask the player to stop playing, then run this again');
  }
  await insert('profiles', p.change.profiles, true);
  await insert('ranked', p.change.ranked, true);
}

module.exports = { plan, apply };

if (require.main === module) (async () => {
  const file = process.argv[2], has = f => process.argv.includes(f), yes = has('--yes');
  if (!file || file.startsWith('--')) throw new Error('which file? npm run restore -- FILE');
  const modes = ['--missing', '--player', '--everyone'].filter(has);
  if (modes.length > 1) throw new Error('choose one of --missing, --player, --everyone');
  const mode = modes.length ? modes[0].slice(2) : null, who = B.arg('--player');
  if (mode === 'player' && (!who || who.startsWith('--'))) throw new Error('--player needs an email or account id');
  const b = B.read(file), db = B.connect(B.arg('--env')), now = await B.readAll(db);
  console.log(`Backup of ${b.host} from ${b.at}\nDatabase now: ${db.host}${db.host === b.host ? '' : '  <-- a different project'}`);
  const p = plan(b.data, now, mode || 'everyone', who), change = mode === 'player' || mode === 'everyone';
  console.log(`  accounts gone since the backup: ${p.users.length}`);
  for (const name of Object.keys(p.add)) console.log(`  ${name}: ${p.add[name].length} missing${OWN.includes(name) ? `, ${p.change[name].length} different` : ''}`);
  if (!mode) { console.log('Nothing changed. Choose --missing, --player or --everyone to restore (docs/BACKUP.md).'); return; }
  if (!yes) { console.log(`Nothing changed. Add --yes to ${change ? 'add what is missing and put the different ones back as they were' : 'add what is missing'}.`); return; }
  console.log('Database as it was saved first: ' + B.write(B.backupDir(), db.host, now, 'before-restore'));
  await apply(db, b.data, p, change);
  const left = plan(b.data, await B.readAll(db), mode, who);
  const n = left.users.length + Object.values(left.add).reduce((s, r) => s + r.length, 0);
  if (n) throw new Error(`${n} rows are still missing after the restore`);
  console.log('Restored and checked.');
})().catch(e => { console.error('Restore stopped: ' + e.message); process.exitCode = 1; });
