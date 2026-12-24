// The daily ceiling on AI spending (aibudget.js): never passed, kept over a restart, closed when the spending is unknown
const test = require('node:test');
const assert = require('node:assert/strict');
const sb = require('../supabase');
const { Readable } = require('node:stream');

// a fresh copy, as after a server restart; `rows` is what the events table holds
function boot({ cap = '100', rows = [], fail = null } = {}) {
  process.env.AI_DAILY_BAHT = cap;
  sb.enabled = true;
  sb.rows = async q => { if (fail) throw new Error(fail); assert.match(q, /type=eq\.ai_cost&src=eq\.server/); return rows.map(data => ({ data })); };
  sb.db = async (q, o) => { rows.push(JSON.parse(o.body).data); return { ok: true }; };
  delete require.cache[require.resolve('../aibudget')];
  return require('../aibudget');
}

test('cost follows the tokens used, the dearer price for another model, and declined models too', () => {
  const b = boot();
  const u = { input_tokens: 1e6, output_tokens: 1e6 };
  assert.equal(b.costOf('claude-opus-5-5', u), 24 * 36);
  assert.equal(b.costOf('claude-other', u), 30 * 36);
  assert.equal(b.costOf('claude-other', Object.assign({}, u, { iterations: [Object.assign({ model: 'claude-opus-5-5' }, u), Object.assign({ model: 'claude-other' }, u)] })), 54 * 36);
});

test('many requests at once never pass the ceiling', async () => {
  const b = boot(), got = [];
  const all = await Promise.allSettled(Array.from({ length: 50 }, () => b.reserve(16)));
  for (const r of all) if (r.status === 'fulfilled') got.push(r.value); else assert.match(r.reason.say, /หลายคน/);
  assert.equal(got.length, 6);
  for (const settle of got) await settle(16);
  await assert.rejects(b.reserve(16), e => e.status === 429 && /พรุ่งนี้/.test(e.say));
});

test('a restart keeps the day\'s spending, and 0 turns AI tracks off', async () => {
  const rows = [];
  await (await boot({ rows }).reserve(16))(90);
  await assert.rejects(boot({ rows }).reserve(16), /used up/);
  await assert.rejects(boot({ cap: '0' }).reserve(1), /used up/);
});

test('a new Thai day starts from zero', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-24T16:59:00Z') });
  const rows = [], b = boot({ rows });
  await (await b.reserve(16))(95);
  await assert.rejects(b.reserve(16), /used up/);
  rows.length = 0;   // the query only returns today's rows
  t.mock.timers.setTime(Date.parse('2026-12-24T17:01:00Z'));
  await b.reserve(16);
});

test('spending unknown: refuse; no events table: count in memory', async () => {
  await assert.rejects(boot({ fail: 'supabase 500 down' }).reserve(1), /unknown/);
  await boot({ fail: 'supabase 404 PGRST205' }).reserve(1);
});

test('the design request itself: spending is recorded, a failed call is not, and players get the message', async () => {
  const rows = [], A = require('@anthropic-ai/sdk'), Real = A.default || A;
  process.env.ANTHROPIC_API_KEY = 'test';
  boot({ cap: '40', rows });
  delete require.cache[require.resolve('../trackai')];
  const ai = require('../trackai');
  let calls = 0, reply;
  const create = Object.getPrototypeOf(new Real({ apiKey: 'test' }).beta.messages);
  const old = create.create;
  create.create = async () => { calls++; return reply(); };
  const ask = ip => new Promise(done => {
    const req = Readable.from([Buffer.from(JSON.stringify({ prompt: 'a test track' }))]);
    Object.assign(req, { method: 'POST', headers: { 'x-forwarded-for': ip }, socket: {} });
    const res = { headersSent: false, writeHead(c) { this.code = c; }, end(b) { done({ code: this.code, body: JSON.parse(b) }); } };
    ai.handle(req, res, '/api/track/design');
  });
  try {
    reply = () => { throw Object.assign(new Error('overloaded'), { status: 529 }); };
    assert.equal((await ask('1')).code, 502);
    assert.equal(rows.length, 0);
    reply = () => ({ model: 'claude-opus-5-5', stop_reason: 'refusal', content: [], usage: { input_tokens: 0, output_tokens: 40000 } });   // 28.8 baht
    assert.equal((await ask('2')).code, 422);
    assert.deepEqual(rows, [{ baht: 28.8 }]);
    const r = await ask('3');
    assert.equal(r.code, 429); assert.match(r.body.error, /พรุ่งนี้/);
    assert.equal(calls, 2, 'Claude is not called once the budget is used up');
  } finally { create.create = old; delete process.env.ANTHROPIC_API_KEY; }
});
