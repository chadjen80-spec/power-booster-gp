// Observe (server.js room.watchers): people who watch a race instead of racing in it, against a real server process.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { spawn } = require('node:child_process');
const WebSocket = require('ws');

const port = 3900 + process.pid % 700;
let child;
test.before(async () => {
  child = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'ignore'],
    env: Object.assign({}, process.env, { PORT: port, SUPABASE_URL: '', STRIPE_SECRET_KEY: '', ANTHROPIC_API_KEY: '', WORKFORCE_URL: '' }) });
  await new Promise((ok, no) => { child.stdout.once('data', ok); child.once('exit', () => no(new Error('did not start'))); });
});
test.after(() => child.kill());

// one browser: send(), and next(type, check) waits for a message (already received ones count, each once)
function client() {
  return new Promise((ok, no) => {
    const ws = new WebSocket(`ws://localhost:${port}`), log = [], waits = [];
    const c = {
      log, send: m => ws.send(JSON.stringify(m)), close: () => ws.close(),
      next: (t, check = () => true) => new Promise((res, rej) => {
        const i = log.findIndex(m => m.t === t && check(m));
        if (i >= 0) return res(log.splice(i, 1)[0]);
        const w = { t, check, res }; waits.push(w);
        setTimeout(() => rej(new Error('no "' + t + '" message came')), 4000).unref();
      }),
    };
    ws.on('message', d => {
      const m = JSON.parse(d), i = waits.findIndex(w => w.t === m.t && w.check(m));
      if (i >= 0) waits.splice(i, 1)[0].res(m); else log.push(m);
    });
    ws.on('open', () => ok(c)); ws.on('error', no);
  });
}
async function enter(m) {
  const c = await client();
  c.send(Object.assign({ name: 'P', char: 'nova' }, m));
  c.id = (await c.next('welcome')).you;
  c.room = await c.next('room', r => r.players.concat(r.watchers).some(p => p.id === c.id));
  return c;
}
const host = () => enter({ t: 'create', name: 'Host' });
const settle = () => new Promise(ok => setTimeout(ok, 150));

test('a watcher is in the room but not on the grid, and sees the race', async () => {
  const a = await host(), w = await enter({ t: 'join', code: a.room.code, watch: true, name: 'Seer' });
  assert.deepStrictEqual(w.room.watchers, [{ id: w.id, name: 'Seer' }]);
  assert.deepStrictEqual(w.room.players.map(p => p.id), [a.id]);
  a.send({ t: 'start' });
  const s = await w.next('start');
  assert.strictEqual(s.grid.length, 8);
  assert.ok(!s.grid.some(g => g.id === w.id));
  a.send({ t: 'state', r: [{ id: a.id, x: 0, y: 0, z: 0, h: 0, s: 0, i: 0, l: 0 }] });
  await w.next('state');
  a.close(); w.close();
});

test('a watcher can come in during the race and gets the start with the time raced; a racer is offered a seat', async () => {
  const a = await host();
  a.send({ t: 'start' });
  await a.next('start');
  const late = await client();
  late.send({ t: 'join', code: a.room.code, name: 'Late', char: 'nova' });
  assert.strictEqual((await late.next('error')).watch, a.room.code);
  const w = await enter({ t: 'join', code: a.room.code, watch: true });
  const s = await w.next('start');
  assert.ok(Number.isFinite(s.elapsed) && s.elapsed < 0, 'still counting down: ' + s.elapsed);
  await settle();
  // back in the lobby, then back to the race
  w.send({ t: 'watch', on: true });
  assert.ok((await w.next('start')).elapsed > s.elapsed);
  a.close(); late.close(); w.close();
});

test('a watcher cannot move a racer or use items', async () => {
  const a = await host(), w = await enter({ t: 'join', code: a.room.code, watch: true });
  a.send({ t: 'start' });
  await a.next('start');
  a.log.length = 0;
  w.send({ t: 'state', r: [{ id: w.id, x: 0, y: 0, z: 0, h: 0, s: 0, i: 0, l: 0 }, { id: a.id, x: 9, y: 0, z: 9, h: 0, s: 0, i: 0, l: 0 }] });
  w.send({ t: 'event', e: 'item', id: a.id });
  w.send({ t: 'end' });
  await settle();
  assert.deepStrictEqual(a.log.filter(m => m.t === 'event' || m.t === 'lobby' || (m.t === 'state' && m.r.length)), []);
  a.close(); w.close();
});

test('switching between racing and watching, and the host may only watch', async () => {
  const a = await host(), b = await enter({ t: 'join', code: a.room.code });
  a.send({ t: 'watch', on: true });
  let r = await b.next('room', m => m.watchers.length === 1);
  assert.deepStrictEqual([r.host, r.watchers[0].id, r.players.map(p => p.id)], [a.id, a.id, [b.id]]);
  a.send({ t: 'watch', on: false });
  r = await b.next('room', m => m.players.length === 2);
  assert.strictEqual(r.watchers.length, 0);
  // the host leaves while someone only watches: a racer takes over before a watcher
  const w = await enter({ t: 'join', code: a.room.code, watch: true });
  a.close();
  r = await w.next('room', m => m.host !== a.id);
  assert.strictEqual(r.host, b.id);
  // the last racer leaves: the watcher keeps the room
  b.close();
  r = await w.next('room', m => m.host === w.id);
  assert.strictEqual(r.players.length, 0);
  w.close();
});

test('at most 8 watchers', async () => {
  const a = await host(), seats = [];
  for (let i = 0; i < 8; i++) seats.push(await enter({ t: 'join', code: a.room.code, watch: true }));
  const c = await client();
  c.send({ t: 'join', code: a.room.code, watch: true, name: 'X', char: 'nova' });
  assert.match((await c.next('error')).msg, /ผู้ชมเต็ม/);
  for (const s of [a, c, ...seats]) s.close();
});
