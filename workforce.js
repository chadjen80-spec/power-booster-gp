// MCR AI Workforce integration: game events (new season, new skin, weekly top 10, ranked season end) become
// content jobs in MCR AI Workforce — a 9:16 poster plus Thai Facebook captions — held there for human approval.
// Nothing is posted anywhere automatically; a person approves every deliverable in the Workforce dashboard.
//
// Used two ways (see docs/WORKFORCE.md):
//   1. server.js: POST /api/workforce/event   (needs WORKFORCE_URL reachable from the game server)
//   2. scripts/workforce-event.js on your own PC, which reaches a local Workforce (http://localhost:8000)
// Off until WORKFORCE_URL and WORKFORCE_API_KEY are set.

const crypto = require('crypto');
const env = process.env;
const GAME = 'Power Booster GP';
const CHAR_IDS = ['nova', 'blaze', 'frost', 'leaf', 'ruby', 'dusk', 'sky', 'sunny'];
const CHAR_NAME = id => id.charAt(0).toUpperCase() + id.slice(1);
const DEFAULT_ART = 'an original chibi jet-surfboard racer speeding over a glowing neon water race track, ' +
  'spray and booster flames behind the board, dynamic low camera angle, vivid arcade racing key art';

function config() {
  return {
    url: (env.WORKFORCE_URL || '').replace(/\/+$/, ''),
    key: env.WORKFORCE_API_KEY || '',
    budget: Number(env.WORKFORCE_BUDGET_USD) > 0 ? Number(env.WORKFORCE_BUDGET_USD) : 2,
    secret: env.WORKFORCE_EVENT_SECRET || '',
    // Workforce project that holds the game's brand and verified facts; without it Workforce uses its
    // default project, whose facts describe a different product and end up in the captions
    project: (env.WORKFORCE_PROJECT_ID || '').trim(),
  };
}
const enabled = () => { const c = config(); return !!(c.url && c.key); };

// ---------- input cleaning: event data may come from an HTTP request ----------
const str = (v, max) => String(v == null ? '' : v).replace(/[<>\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const int = (v, min, max) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= min && n <= max ? n : null; };
class EventError extends Error {}
const need = (cond, msg) => { if (!cond) throw new EventError(msg); };
// A leaderboard name goes into a public post only if that player agreed (share === true: the box on the Ranked
// screen). Everyone else, including rows without the flag, is "ผู้เล่นอันดับ N".
const shared = r => !!(r && r.share === true && str(r.name, 14));
const postName = (r, place) => (shared(r) ? str(r.name, 14) : `ผู้เล่นอันดับ ${place}`);
const ANON_NOTE = '(ชื่อแบบ "ผู้เล่นอันดับ N" คือผู้เล่นที่ไม่ประสงค์ให้แสดงชื่อ ใช้ตามนั้น ห้ามเดาหรือแต่งชื่อให้)';

function captionsJob(command) {
  return { command, agents: ['content'] };
}
function posterJob(poster) {
  poster.headline = (poster.headline || []).filter(Boolean).map(h => h.slice(0, 48)).slice(0, 3);   // Workforce limits
  return { command: `Poster for ${GAME}: ${poster.title} ${poster.edition}`.trim(), poster: Object.assign({ theme: 'neon', tag: GAME, variants: 1 }, poster) };
}

// ---------- events → Workforce jobs ----------
// Each builder returns { key, jobs }: key makes the request idempotent (sending the same event twice
// returns the jobs already created instead of making new ones), jobs are POST /v1/jobs bodies.
const EVENTS = {
  // a new Season Pass season opens
  season_start(d) {
    const season = int(d.season, 1, 999); need(season, 'season (number) is required');
    const name = str(d.name, 28); need(name, 'name (season name) is required');
    const price = str(d.price || '149 บาท', 20);
    const dates = str(d.dates, 60);
    const art = str(d.art, 400) || DEFAULT_ART;
    return {
      key: `season_start:${season}`,
      jobs: [
        posterJob({ title: name, edition: `SEASON ${season}`, date_text: dates,
          headline: ['ซีซันใหม่มาแล้ว! รางวัลใหม่ทั้งแถวฟรีและพรีเมียม', `Season Pass พรีเมียม ${price}`], art }),
        captionsJob(`เขียนแคปชัน Facebook ภาษาไทย 5 แบบ ประกาศเปิดซีซัน ${season} "${name}" ของเกม ${GAME} ` +
          `เกมแข่งเจ็ตเซิร์ฟเล่นฟรีบนเว็บ${dates ? ` ซีซันนี้เปิดให้เล่น ${dates}` : ''} ` +
          `ชวนให้เข้ามาเล่นและสะสมรางวัล Season Pass (แถวพรีเมียม ${price}) น้ำเสียงสนุก กระชับ มีอีโมจิพอประมาณ ` +
          `และแฮชแท็ก #PowerBoosterGP ห้ามสัญญารางวัลหรือส่วนลดที่ไม่ได้ระบุไว้ในคำสั่งนี้`),
      ],
    };
  },

  // a new skin goes on sale or into the Season Pass
  skin_release(d) {
    const char = str(d.char, 12).toLowerCase(); need(CHAR_IDS.includes(char), `char must be one of: ${CHAR_IDS.join(', ')}`);
    const skin = str(d.skin, 28); need(skin, 'skin (skin name) is required');
    const how = str(d.how || 'ในร้านค้าในเกม', 38);   // fits the 48-character poster line
    const art = str(d.art, 400) || `${DEFAULT_ART}, the racer named ${CHAR_NAME(char)} wearing a brand-new outfit called "${skin}"`;
    return {
      key: `skin_release:${char}:${skin.toLowerCase()}`,
      jobs: [
        posterJob({ title: skin, edition: 'NEW SKIN', headline: [`สกินใหม่ของ ${CHAR_NAME(char)}`, `รับได้แล้ว${how}`], art }),
        captionsJob(`เขียนแคปชัน Facebook ภาษาไทย 5 แบบ เปิดตัวสกินใหม่ "${skin}" ของตัวละคร ${CHAR_NAME(char)} ` +
          `ในเกม ${GAME} รับได้${how} น้ำเสียงสนุก ชวนให้อยากลองแต่งตัวละคร มีแฮชแท็ก #PowerBoosterGP ` +
          `ห้ามระบุราคา ส่วนลด หรือเวลาจำกัดที่ไม่ได้อยู่ในคำสั่งนี้`),
      ],
    };
  },

  // weekly Ranked top 10, from GET /api/ranked/leaderboard
  ranked_weekly(d) {
    const season = int(d.season, 1, 999); need(season, 'season (number) is required');
    const week = str(d.week, 20); need(/^\d{4}-W\d{2}$/.test(week), 'week must look like 2026-W48');
    const top = (Array.isArray(d.top) ? d.top : []).slice(0, 10)
      .map((r, i) => ({ place: i + 1, name: postName(r, i + 1), rp: int(r && r.rp, 0, 1e6) || 0, wins: int(r && r.wins, 0, 1e6) || 0 }));
    need(top.length >= 3, 'top needs at least 3 players');
    const table = top.map(r => `${r.place}. ${r.name} — ${r.rp} RP (ชนะ ${r.wins})`).join('\n');
    return {
      key: `ranked_weekly:${season}:${week}`,
      jobs: [captionsJob(`เขียนแคปชัน Facebook ภาษาไทย 3 แบบ ประกาศ Top 10 Ranked ประจำสัปดาห์ ${week} ซีซัน ${season} ` +
        `ของเกม ${GAME} ใช้ชื่อและคะแนนตามรายการนี้เท่านั้น ห้ามแต่งชื่อหรือตัวเลขเพิ่ม ${ANON_NOTE}:\n${table}\n` +
        `แสดงความยินดีกับอันดับ 1–3 ชวนคนอื่นมาท้าชิง มีแฮชแท็ก #PowerBoosterGP`)],
    };
  },

  // a Ranked season ends: champion poster + recap captions
  ranked_season_end(d) {
    const season = int(d.season, 1, 999); need(season, 'season (number) is required');
    const top = (Array.isArray(d.top) ? d.top : []).slice(0, 3).map((r, i) => ({ name: postName(r, i + 1), shared: shared(r), rp: int(r && r.rp, 0, 1e6) || 0 }));
    need(top.length >= 1, 'top needs at least 1 player');
    const art = str(d.art, 400) || `${DEFAULT_ART}, victory pose on a podium with confetti and a golden trophy`;
    return {
      key: `ranked_season_end:${season}`,
      jobs: [
        posterJob({ theme: 'gold', title: top[0].shared ? `CHAMPION ${top[0].name}`.slice(0, 40) : 'SEASON CHAMPION', edition: `SEASON ${season}`,
          headline: top.map((r, i) => `อันดับ ${i + 1}${r.shared ? ' ' + r.name : ''} · ${r.rp} RP`).slice(0, 3), art }),
        captionsJob(`เขียนแคปชัน Facebook ภาษาไทย 3 แบบ ปิดซีซัน Ranked ${season} ของเกม ${GAME} ` +
          `แสดงความยินดีกับผู้ชนะตามรายการนี้เท่านั้น ${ANON_NOTE}: ${top.map((r, i) => `อันดับ ${i + 1} ${r.name} (${r.rp} RP)`).join(', ')} ` +
          `ขอบคุณผู้เล่นทุกคนและบอกว่าซีซันใหม่กำลังจะมา มีแฮชแท็ก #PowerBoosterGP`),
      ],
    };
  },
};

// Turns an event into the job bodies without sending anything (also used for --dry-run).
function build(event, data) {
  const fn = Object.prototype.hasOwnProperty.call(EVENTS, event) ? EVENTS[event] : null;
  need(fn, `unknown event "${event}". Known: ${Object.keys(EVENTS).join(', ')}`);
  const { key, jobs } = fn(data || {});
  const c = config();
  return {
    key,
    jobs: jobs.map(j => Object.assign({
      language: 'th', aspect_ratio: '9:16', require_approval: true,
      // game promotion is public information, so Workforce may use a cloud image provider if ComfyUI is off
      data_classification: 'public', budget_limit_usd: c.budget,
    }, c.project ? { project_id: c.project } : {}, j)),
  };
}

// header-safe (ASCII) and stable: skin names may be Thai. The project is part of the key, so moving to a
// different Workforce project makes new jobs there instead of returning the ones made in the old project.
const idemKey = (key, i, project) =>
  `pbgp:${crypto.createHash('sha256').update(project ? `${project}|${key}` : key).digest('hex').slice(0, 40)}:${i}`;

// Sends the event's jobs to Workforce. Returns [{ id, status, created }] or throws.
async function send(event, data) {
  const c = config();
  need(c.url && c.key, 'WORKFORCE_URL and WORKFORCE_API_KEY are not set');
  const { key, jobs } = build(event, data);
  const out = [];
  for (let i = 0; i < jobs.length; i++) {
    const r = await fetch(`${c.url}/v1/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': c.key, 'Idempotency-Key': idemKey(key, i, c.project) },
      body: JSON.stringify(jobs[i]),
      signal: AbortSignal.timeout(15000),
    });
    const text = await r.text();
    let body = null; try { body = JSON.parse(text); } catch (e) { /* not JSON */ }
    if (!r.ok) {
      const msg = body && body.error ? (body.error.message || body.error.code || JSON.stringify(body.error)) : text.slice(0, 300);
      throw new Error(`Workforce ${r.status}: ${msg}`);
    }
    out.push({ id: body.id, status: body.status, created: r.status === 202 });
  }
  return out;
}

// ---------- HTTP: POST /api/workforce/event (server.js) ----------
// Body: { "event": "season_start", "data": { ... } }   Header: Authorization: Bearer <WORKFORCE_EVENT_SECRET>
function authorized(req) {
  const secret = config().secret;
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  if (!secret || secret.length < 16 || !m) return false;
  const a = crypto.createHash('sha256').update(m[1]).digest(), b = crypto.createHash('sha256').update(secret).digest();
  return crypto.timingSafeEqual(a, b);
}
function reply(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}
function readJson(req, limit = 32 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', ch => { size += ch.length; if (size > limit) { reject(new EventError('body too large')); req.destroy(); } else chunks.push(ch); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(new EventError('body is not JSON')); } });
    req.on('error', reject);
  });
}

async function route(req, res, url) {
  if (url !== '/api/workforce/event') return reply(res, 404, { error: 'not found' });
  if (req.method !== 'POST') return reply(res, 405, { error: 'POST only' });
  if (!authorized(req)) return reply(res, 401, { error: 'unauthorized' });   // also when the secret isn't configured
  if (!enabled()) return reply(res, 503, { error: 'Workforce is not set up on this server' });
  const body = await readJson(req);
  const jobs = await send(str(body.event, 40), body.data);
  console.log(`[workforce] ${body.event}: ${jobs.map(j => `${j.id} (${j.created ? 'new' : 'existing'})`).join(', ')}`);
  return reply(res, 200, { jobs });
}

exports.handle = (req, res, url) => {
  route(req, res, url).catch(e => {
    if (e instanceof EventError) return reply(res, 400, { error: e.message });
    console.error('[workforce]', e.message);
    if (!res.headersSent) reply(res, 502, { error: 'could not reach Workforce' });
  });
};
Object.assign(exports, { EVENTS, CHAR_IDS, EventError, build, send, enabled });
