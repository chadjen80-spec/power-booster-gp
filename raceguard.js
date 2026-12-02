// Checks online races as they happen. Every browser simulates its own racer and reports it ~15 times a second;
// the server rebuilds each track's road from js/tracks.js (same curve as js/track.js) and checks every report:
// no faster than the racer can go (top speed x Booster x turbo), no jumping ahead along the road, laps only
// after really driving them, and a finish only after three full laps. A racer caught cheating is "flagged":
// their reports are no longer passed on, they get no rewards, and Ranked counts them last.
const THREE = require('three');
const { TRACKS } = require('./js/tracks');

const LAPS = 3;              // as in js/game.js
const SPACING = 2.5;         // road sample spacing in js/track.js
const BOOST_TOP = 1.8;       // highest Booster top-speed multiplier (BOOST_MUL in js/game.js)
const TURBO_TOP = 1.3;       // drift / jump turbo
const SPEED_SLACK = 1.05;    // room for rounding and frame timing
// average speed over a whole race, as a share of the racer's top speed (no booster). Measured with bots on the
// hardest setting: 1.10x-1.27x on Coral Cove, 1.30x-1.43x on Neon Highway (long straights, boost pads, Booster).
// 1.85x leaves room for players who beat the bots and still catches a racer sped up as a whole (x2 and the like).
const AVG_MAX = 1.85;
const WINDOW_MS = 2000;      // movement is checked over windows this long (packets arrive in bursts)
const JITTER = 1.15;         // a window's packets can carry a little more than its length in travel (network jitter)
const STRIKES = 3;           // small breaks of the rules allowed before a racer is flagged

// each track's road centre, sampled every 2.5 units like the game does
const GEO = TRACKS.map(def => {
  const pts = def.pts.map(p => new THREE.Vector3(p[0] * def.scale, p[1], p[2] * def.scale));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const N = Math.floor(curve.getLength() / SPACING);
  const xs = new Float64Array(N), zs = new Float64Array(N);
  for (let i = 0; i < N; i++) { const p = curve.getPointAt(i / N); xs[i] = p.x; zs[i] = p.z; }
  return { N, xs, zs, W: def.width };
});

const topSpeed = stats => 70 + (stats.speed - 3) * 2.6;   // Racer.maxSpeed in js/game.js
const fin = v => typeof v === 'number' && Number.isFinite(v);

class RaceGuard {
  // grid: [{ id, stats }] for every racer; startAt: when the countdown ends (ms)
  constructor(trackIdx, grid, startAt) {
    this.g = GEO[trackIdx] || GEO[0];
    this.startAt = startAt;
    this.order = [];   // ids in the order the server accepted their finish
    this.r = {};
    for (const e of grid) {
      const top = topSpeed(e.stats);
      this.r[e.id] = { top, vcap: top * BOOST_TOP * TURBO_TOP * SPEED_SLACK, i: -1, p: 0, t: 0, anchor: null,
        loose: false, strikes: 0, flagged: null, finished: false };
    }
  }

  // nearest road sample to (x, z) from sample `from` - back to `from` + fwd; returns [index offset, distance]
  near(x, z, from, back, fwd) {
    const { N, xs, zs } = this.g;
    let best = Infinity, off = 0;
    for (let k = -back; k <= fwd; k++) {
      const i = (((from + k) % N) + N) % N, dx = xs[i] - x, dz = zs[i] - z, d = dx * dx + dz * dz;
      if (d < best) { best = d; off = k; }
    }
    return [off, Math.sqrt(best)];
  }

  flag(st, why) { if (!st.flagged) st.flagged = why; return why; }
  strike(st, why, severe) {
    st.strikes += severe ? STRIKES : 1;
    st.lastStrike = why;
    if (st.strikes >= STRIKES) return this.flag(st, why);
    return null;
  }

  // one reported racer state; returns { drop, flagged (new reason or null), finished (newly accepted) }
  check(pk, now) {
    const st = this.r[pk.id];
    if (!st) return { drop: true };
    if (st.flagged) return { drop: true };
    if (!fin(pk.x) || !fin(pk.z) || !fin(pk.s)) return { drop: true, flagged: this.flag(st, 'bad data') };
    const { N, W } = this.g;
    const out = { drop: false, flagged: null, finished: false };
    const loose = pk.a === 2 || (fin(pk.rt) && pk.rt > 0);   // falling or just respawned: may move back to the road
    if (loose) st.loose = true;

    if (st.i < 0) {   // first report: where on the grid (just behind the line) the racer starts
      const [i, d] = this.near(pk.x, pk.z, 0, 0, N - 1);
      st.i = i; st.p = i > N / 2 ? i - N : i; st.t = now;
      st.anchor = { x: pk.x, z: pk.z, t: now, p: st.p };
      if (d > W + 30) out.flagged = this.flag(st, 'off the road at the start');
      return out;
    }

    // reported speed above what this racer can reach
    if (pk.s > st.vcap * 2) out.flagged = this.strike(st, 'speed ' + Math.round(pk.s), true);
    else if (pk.s > st.vcap) out.flagged = this.strike(st, 'speed ' + Math.round(pk.s));

    // where along the road: search a little back and as far ahead as the racer could have gone since last time
    const el = Math.max(0.25, (now - st.t) / 1000);
    const fwd = Math.ceil((st.vcap * el + 40) / SPACING);
    let [off, d] = this.near(pk.x, pk.z, st.i, 60, fwd);
    if (d > W + 40 && pk.a !== 1 && pk.a !== 2) {
      // not near the road where it should be: respawned further back, or jumped somewhere it can't have reached
      const [goff, gd] = this.near(pk.x, pk.z, st.i, N >> 1, N - (N >> 1) - 1);
      if (gd < W + 20 && goff > fwd) out.flagged = out.flagged || this.strike(st, 'jumped ahead', true);
      else if (gd < d) { off = goff; d = gd; }
    }
    st.i = (((st.i + off) % N) + N) % N; st.p += off; st.t = now;

    // movement over the last two seconds, against the top speed (packets arrive in bursts, so not packet by packet)
    const a = st.anchor;
    if (now - a.t >= WINDOW_MS) {
      const secs = (now - a.t) / 1000, allowed = st.vcap * secs * JITTER + 20;
      if (!st.loose) {
        const moved = Math.hypot(pk.x - a.x, pk.z - a.z), along = (st.p - a.p) * SPACING;
        if (moved > allowed * 3 || along > allowed * 3) out.flagged = out.flagged || this.strike(st, 'teleport', true);
        else if (moved > allowed || along > allowed) out.flagged = out.flagged || this.strike(st, 'too fast ' + Math.round(Math.max(moved, along) / secs));
      }
      st.anchor = { x: pk.x, z: pk.z, t: now, p: st.p }; st.loose = loose;
    }

    // laps: the browser's lap count can't run ahead of the laps the server saw driven
    const lap = pk.l | 0, driven = Math.floor(st.p / N) + 1;
    if (lap > driven + 1) out.flagged = out.flagged || this.flag(st, `lap ${lap} after ${driven}`);

    if (pk.f && lap > LAPS && !st.finished && !st.flagged) {
      const secs = (now - this.startAt) / 1000, avg = (LAPS * N * SPACING) / Math.max(1, secs);
      if (st.p < LAPS * N - 40) out.flagged = this.flag(st, 'finished without driving 3 laps');
      else if (avg > st.top * AVG_MAX) out.flagged = this.flag(st, `average speed ${Math.round(avg)} (top ${Math.round(st.top)})`);
      else { st.finished = true; this.order.push(pk.id); out.finished = true; out.ratio = avg / st.top; }
    }
    if (st.flagged) out.drop = true;
    return out;
  }
  flagged(id) { return this.r[id] ? this.r[id].flagged : null; }
  place(id) { const i = this.order.indexOf(id); return i < 0 ? 0 : i + 1; }
}

module.exports = { RaceGuard, GEO, LAPS, AVG_MAX };
