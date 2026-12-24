// One bad request must never take the game server down: every room and race lives in that single process.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');
const WebSocket = require('ws');

test('a malformed address or an oversized message does not stop the server', async () => {
  const port = 3190 + process.pid % 700;
  const child = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'ignore'],
    env: Object.assign({}, process.env, { PORT: port, SUPABASE_URL: '', STRIPE_SECRET_KEY: '', ANTHROPIC_API_KEY: '', WORKFORCE_URL: '' }) });
  const get = p => new Promise((ok, no) => http.get({ port, path: p, agent: false }, r => { r.resume(); ok(r.statusCode); }).on('error', no));
  try {
    await new Promise((ok, no) => { child.stdout.once('data', ok); child.once('exit', () => no(new Error('did not start'))); });
    assert.strictEqual(await get('/%'), 400);
    const code = await new Promise(ok => {
      const ws = new WebSocket(`ws://localhost:${port}`);
      ws.on('open', () => ws.send('x'.repeat(70000)));
      ws.on('close', ok); ws.on('error', () => {});
    });
    assert.strictEqual(code, 1009);
    assert.strictEqual(await get('/index.html'), 200);
    assert.strictEqual(child.exitCode, null);
  } finally { child.kill(); }
});
