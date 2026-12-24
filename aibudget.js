// A daily ceiling, in baht, on what the AI Track Designer may cost for all players together (docs/AI.md).
// Every Claude call sets its worst possible cost aside before it starts and is settled at what it really used, so
// many players asking at once can't run past the ceiling. The day's spending is kept in the `events` table
// (type 'ai_cost', src 'server': left out of the playtest numbers), so a restart doesn't start the day over.
const sb = require('./supabase');

const num = (v, d) => (v !== undefined && v !== '' && Number.isFinite(+v) && +v >= 0 ? +v : d);
const CAP = num(process.env.AI_DAILY_BAHT, 100);      // 0 = no AI tracks at all
const THB_PER_USD = num(process.env.AI_THB_PER_USD, 36);
// US dollars per million tokens. Another model may answer when the first declines: counted at the dearer price.
const PRICE = { 'claude-opus-5-5': { in: 4, out: 20 } }, DEAREST = { in: 5, out: 25 };
const TZ = 7 * 3600e3, dayOf = t => new Date(t + TZ).toISOString().slice(0, 10);   // days in Thai time

const priceOf = m => PRICE[m] || DEAREST;
const baht = (p, input, output) => (input * p.in + output * p.out) / 1e6 * THB_PER_USD;
// what a reply cost: each model that worked on it (usage.iterations) when listed, else the totals
function costOf(model, usage) {
  const one = (u, m) => baht(priceOf(m), (u.input_tokens || 0) + 1.25 * (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0), u.output_tokens || 0);
  const parts = (usage && usage.iterations) || [];
  const total = one(usage || {}, model);
  return Math.max(total, parts.reduce((s, u) => s + one(u, u.model || model), 0));
}
// the most a call can cost: at least one token for every two characters sent, and every output token allowed
const worstOf = (chars, maxOutput) => baht(DEAREST, chars / 2 + 1000, maxOutput);

let day = '', spent = 0, held = 0, loading = null;
async function today() {
  const d = dayOf(Date.now());
  if (d === day) return;
  if (!loading) loading = (async () => {
    let sum = 0;
    if (sb.enabled) {
      const from = new Date(Date.parse(d + 'T00:00:00Z') - TZ).toISOString();
      try {
        for (let off = 0; ; off += 1000) {
          const rows = await sb.rows(`events?select=data&type=eq.ai_cost&src=eq.server&ts=gte.${encodeURIComponent(from)}&order=id&limit=1000&offset=${off}`);
          for (const r of rows) sum += num(r.data && r.data.baht, 0);
          if (rows.length < 1000) break;
        }
      } catch (e) {
        // no `events` table: count in memory. Any other failure: the spending is unknown, so nothing may be spent.
        if (!/supabase 404|PGRST205|does not exist/.test(e.message)) throw e;
        console.warn('[ai budget] no `events` table: the day starts over when the server restarts');
      }
    }
    day = d; spent = sum;
  })().finally(() => { loading = null; });
  await loading;
}

const refuse = (msg, why) => Object.assign(new Error(why), { status: 429, say: msg });
// set `worst` baht aside for one call, or throw; returns settle(realCost), to be called exactly once
async function reserve(worst) {
  try { await today(); } catch (e) {
    console.warn('[ai budget] cannot read the spending:', e.message);
    throw refuse('ระบบ AI ยังไม่พร้อม ลองใหม่อีกครั้งในอีกสักครู่', 'spending unknown');
  }
  if (spent + worst > CAP) throw refuse('วันนี้ AI สร้างด่านครบโควตาของทั้งเกมแล้ว กลับมาใหม่พรุ่งนี้นะ', 'daily budget used up');
  if (spent + held + worst > CAP) throw refuse('มีคนใช้ AI สร้างด่านพร้อมกันหลายคน ลองใหม่ในอีกสักครู่', 'budget held by running designs');
  held += worst;
  return async cost => {
    held = Math.max(0, held - worst); spent += cost;
    if (!cost || !sb.enabled) return;
    try {
      const r = await sb.db('events', { method: 'POST', headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ device: 'server', type: 'ai_cost', src: 'server', data: { baht: Math.round(cost * 1000) / 1000 } }) });
      if (!r.ok) console.warn('[ai budget] spending not saved', r.status);
    } catch (e) { console.warn('[ai budget] spending not saved', e.message); }
  };
}

module.exports = { reserve, costOf, worstOf, CAP, status: () => `${spent.toFixed(2)} of ${CAP} baht today` };
