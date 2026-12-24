// Bug reports and error logs (reports.js): private details removed, floods bounded, errors grouped, shown only with the key
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const reports = require('../reports');

test('emails, ids, sign-in links and keys are removed; ordinary error text stays', () => {
  const s = reports.scrub('fail for som.chai@example.com 123e4567-e89b-12d3-a456-426614174000 at https://x.com/js/game.js#access_token=abc sk_live_abcdefgh12345 ' + 'A1b2'.repeat(12), 500);
  assert.equal(s, 'fail for [email] [id] at https://x.com/js/game.js [secret] [secret]');
  const ok = "Cannot read properties of null (reading 'speed') at frame (https://power-booster-gp.onrender.com/js/game.js:4061:12)";
  assert.equal(reports.scrub(ok, 500), ok);
  assert.equal(reports.scrub('แข่งแล้วค้าง\nกดไม่ได้', 500), 'แข่งแล้วค้าง\nกดไม่ได้');
});

test('only known fields are kept', () => {
  const r = reports.clean({ kind: 'bug', s: 'abcdef12', text: 'it froze here', topic: 'hack', email: 'a@b.co', where: { screen: 'race', w: '844', evil: 'x', fps: null } });
  assert.deepEqual(r.data.where, { screen: 'race', w: 844 });
  assert.equal(r.data.topic, 'other'); assert.ok(!('email' in r.data));
  for (const bad of [null, 'x', {}, { kind: 'server', msg: 'x' }, { kind: 'bug', text: 'hi' }, { kind: 'error' }]) assert.equal(reports.clean(bad), null);
});

test('the same error from several players is one line, most players first', () => {
  const row = (device, msg) => ({ ts: '2026-12-24T00:00:00Z', device, type: 'error', data: { msg, at: 'js/a.js:1:1' } });
  const { errors } = reports.summary([row('a', 'one'), row('a', 'one'), row('a', 'one'), row('a', 'two'), row('b', 'two')]);
  assert.deepEqual(errors.map(e => [e.msg, e.who, e.n]), [['two', 2, 2], ['one', 1, 3]]);
});

test('over HTTP: send, limits, and reading only with the key', async () => {
  const port = 3900 + process.pid % 90, base = `http://localhost:${port}`;
  const child = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'ignore'],
    env: Object.assign({}, process.env, { PORT: port, METRICS_KEY: 'k', SUPABASE_URL: '', STRIPE_SECRET_KEY: '', ANTHROPIC_API_KEY: '', WORKFORCE_URL: '' }) });
  const post = body => fetch(base + '/api/report', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
  try {
    await new Promise((ok, no) => { child.stdout.once('data', ok); child.once('exit', () => no(new Error('did not start'))); });
    const bug = { kind: 'bug', s: 'session1', text: 'ค้างตอนเข้าเส้นชัย' };
    const first = await post(bug);
    assert.equal(first.status, 200); assert.equal(first.headers.get('access-control-allow-origin'), '*');
    assert.equal((await post('{')).status, 400);
    assert.equal((await post('x'.repeat(20000))).status, 400);
    const codes = []; for (let i = 0; i < 5; i++) codes.push((await post(bug)).status);
    assert.deepEqual(codes, [200, 200, 200, 200, 429]);
    assert.equal((await post({ kind: 'error', s: 'session1', msg: 'boom' })).status, 200);
    assert.equal((await fetch(base + '/api/reports')).status, 401);
    const read = await (await fetch(base + '/api/reports', { headers: { 'x-metrics-key': 'k' } })).json();
    assert.equal(read.bugs.length, 5); assert.equal(read.bugs[0].text, bug.text); assert.equal(read.errors[0].msg, 'boom');
  } finally { child.kill(); }
});

test('an error nobody caught is saved before the server stops', async () => {
  const code = `const sb = require('./supabase'); sb.enabled = true;
    sb.db = async (q, o) => { await new Promise(r => setTimeout(r, 50)); console.log('SAVED ' + JSON.parse(o.body).data.msg); return { ok: true }; };
    require('./reports').watchServer(); setInterval(() => {}, 1000); setTimeout(() => { throw new Error('kaboom'); }, 10);`;
  const child = spawn(process.execPath, ['-e', code], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'ignore'] });
  let out = ''; child.stdout.on('data', d => { out += d; });
  const exit = await new Promise(ok => child.on('close', ok));
  assert.equal(exit, 1); assert.match(out, /SAVED .*kaboom/);
});
