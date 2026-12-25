// Tiny WebAudio synth: the player's jet board, the water, nearby rivals and all sound effects (no asset files needed)
(function () {
  const PB = window.PB = window.PB || {};
  const A = PB.audio = { ctx: null, master: null, engine: null };

  // ---------- volume (settings and pause menu), remembered in this browser ----------
  const LEVELS = [0, 0.4, 1], KEY = 'pb-vol';
  A.volume = 1;
  try { const v = localStorage.getItem(KEY); if (v !== null && LEVELS.includes(+v)) A.volume = +v; } catch (e) { /* storage off */ }
  A.setVolume = function (v) {
    A.volume = v;
    try { localStorage.setItem(KEY, String(v)); } catch (e) { /* storage off: until the page closes */ }
    if (A.ctx) A.master.gain.setTargetAtTime(0.5 * v, A.ctx.currentTime, 0.03);
  };

  A.init = function () {
    if (A.ctx) { if (A.ctx.state !== 'running') A.ctx.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const c = A.ctx = new Ctx();
    A.master = c.createGain();
    A.master.gain.value = 0.5 * A.volume;
    // several blasts at once are squeezed together instead of crackling
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -14; lim.knee.value = 10; lim.ratio.value = 8; lim.attack.value = 0.004; lim.release.value = 0.2;
    A.master.connect(lim); lim.connect(c.destination);
    const n = c.sampleRate * 2;
    A.noiseBuf = c.createBuffer(1, n, c.sampleRate);
    const d = A.noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  };

  // a short swell in, then a fade: starting at full level would click
  function envelope(t, dur, vol, attack, tail) {
    const g = A.ctx.createGain(), up = Math.min(attack || 0.006, dur * 0.5);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + up);
    g.gain.exponentialRampToValueAtTime(tail || 0.0001, t + dur);
    return g;
  }
  // more: { to: node to play into (the master by default), at: seconds from now, attack, tail: level it fades to }
  A.beep = function (freq, dur, type, vol, slideTo, more) {
    if (!A.ctx) return;
    const m = more || {}, t = A.ctx.currentTime + (m.at || 0), o = A.ctx.createOscillator(), g = envelope(t, dur, vol || 0.15, m.attack, m.tail);
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    o.connect(g); g.connect(m.to || A.master);
    o.start(t); o.stop(t + dur + 0.02);
  };
  // more: also { type: filter, end: where the filter slides to, q }
  A.noise = function (dur, vol, freq, more) {
    if (!A.ctx) return;
    const m = more || {}, t = A.ctx.currentTime + (m.at || 0), s = A.ctx.createBufferSource(), f = A.ctx.createBiquadFilter();
    s.buffer = A.noiseBuf; s.loop = true;
    f.type = m.type || 'lowpass'; f.Q.value = m.q || 0.7;
    f.frequency.setValueAtTime(freq || 1200, t);
    f.frequency.exponentialRampToValueAtTime(m.end || 80, t + dur);
    const g = envelope(t, dur, vol || 0.4, m.attack, m.tail);
    s.connect(f); f.connect(g); g.connect(m.to || A.master);
    s.start(t, Math.random()); s.stop(t + dur + 0.02);
  };

  // weather heard all race long: rain, wind or a low rumble; null stops it
  const AMBIENCE = { rain: ['highpass', 1800, 0.05], storm: ['highpass', 1100, 0.085], blizzard: ['bandpass', 520, 0.16], sandstorm: ['bandpass', 420, 0.15], snow: ['bandpass', 380, 0.05], ash: ['lowpass', 160, 0.14] };
  A.ambience = function (kind) {
    if (A.amb) { try { A.amb.s.stop(); } catch (e) { /* already stopped */ } A.amb.g.disconnect(); A.amb = null; }
    const a = AMBIENCE[kind];
    if (!a || !A.ctx) return;
    const s = A.ctx.createBufferSource(), f = A.ctx.createBiquadFilter(), g = A.ctx.createGain();
    s.buffer = A.noiseBuf; s.loop = true;
    f.type = a[0]; f.frequency.value = a[1];
    g.gain.setValueAtTime(0, A.ctx.currentTime); g.gain.linearRampToValueAtTime(a[2], A.ctx.currentTime + 1.5);
    s.connect(f); f.connect(g); g.connect(A.master); s.start();
    A.amb = { s, g };
  };

  // where: { vol, pan (-1 left .. 1 right) } for something happening elsewhere on the track
  A.sfx = function (name, where) {
    const c = A.ctx;
    if (!c) return;
    let to = A.master;
    if (where) {
      to = c.createGain(); to.gain.value = where.vol === undefined ? 1 : where.vol;
      const p = where.pan && c.createStereoPanner ? c.createStereoPanner() : null;
      if (p) { p.pan.value = Math.max(-1, Math.min(1, where.pan)); to.connect(p); p.connect(A.master); } else to.connect(A.master);
    }
    const beep = (f, dur, type, vol, slide, at, attack) => A.beep(f, dur, type, vol, slide, { to, at, attack });
    const noise = (dur, vol, f, end, at, more) => A.noise(dur, vol, f, Object.assign({ to, at, end }, more));
    const splash = (vol, at) => { noise(0.34, vol, 2600, 700, at, { type: 'bandpass', q: 0.6 }); noise(0.55, vol * 0.45, 5200, 2200, at, { type: 'highpass', attack: 0.05 }); };
    // a rush of air and water that opens up: every kind of extra thrust
    const surge = (dur, vol, top) => { noise(dur, vol, 350, top, 0, { type: 'bandpass', q: 0.8, attack: dur * 0.3 }); beep(62, dur * 0.8, 'sine', vol * 0.9, 118, 0, 0.05); };
    // sounds players asked to keep as they were: their original numbers, less what the limiter adds
    const original = play => {
      const g = c.createGain(); g.gain.value = JET / 1.6; g.connect(to);
      play({ to: g, attack: 0.001, tail: 0.001 });
    };
    switch (name) {
      case 'count': beep(440, 0.28, 'triangle', 0.34); beep(880, 0.16, 'sine', 0.1); break;
      case 'go': beep(880, 0.7, 'triangle', 0.26); beep(1320, 0.5, 'sine', 0.1); surge(0.7, 0.2, 2200); break;
      case 'pickup': beep(620, 0.12, 'triangle', 0.26, 930); beep(1240, 0.2, 'sine', 0.18, 0, 0.08); break;
      case 'item': beep(1100, 0.05, 'triangle', 0.14); break;
      case 'got': beep(784, 0.12, 'triangle', 0.15); beep(1175, 0.24, 'triangle', 0.13, 0, 0.09); break;
      case 'fire': noise(0.5, 0.34, 3200, 500, 0, { type: 'bandpass', q: 0.6 }); beep(150, 0.25, 'sine', 0.22, 60); break;
      case 'throw': noise(0.3, 0.7, 700, 2400, 0, { type: 'bandpass', q: 1.4, attack: 0.08 }); break;
      case 'drop': beep(230, 0.14, 'sine', 0.36, 110); splash(0.12, 0.05); break;
      case 'boom': noise(1.1, 0.62, 1500, 60); noise(0.09, 0.4, 5000, 1500); beep(105, 0.7, 'sine', 0.5, 32); break;
      case 'hit': noise(0.2, 0.42, 1100, 160); beep(170, 0.28, 'sine', 0.36, 55); beep(520, 0.45, 'triangle', 0.1, 130); break;
      case 'shield': beep(392, 0.45, 'sine', 0.14, 784); beep(588, 0.5, 'sine', 0.08, 1176, 0.04); break;
      case 'bump': beep(135, 0.15, 'sine', 0.42, 52); noise(0.1, 0.3, 900, 200); noise(0.22, 0.07, 2600, 1400, 0.02, { type: 'bandpass', q: 1.2 }); break;
      case 'boost1': surge(0.6, 0.24, 1700); break;
      case 'boost2': surge(0.7, 0.3, 2500); beep(330, 0.5, 'triangle', 0.07, 660); break;
      case 'boost3': surge(0.95, 0.36, 3800); beep(440, 0.7, 'triangle', 0.09, 1320); noise(0.12, 0.2, 2200, 300); break;
      case 'tick': beep(1000, 0.06, 'triangle', 0.16); break;
      // boss stage: two-tone siren when an electric fish is about to charge, and a crackling zap when it goes
      case 'alarm': [0, 1, 2, 3].forEach(i => beep(i % 2 ? 660 : 990, 0.17, 'square', 0.16, 0, i * 0.19)); break;
      case 'zap': noise(0.35, 0.3, 6000, 900, 0, { type: 'highpass' }); beep(1700, 0.4, 'sawtooth', 0.09, 180); noise(0.15, 0.25, 8000, 2000, 0.09, { type: 'highpass' }); break;
      case 'turbo': surge(0.55, 0.26, 2100); break;
      case 'lap': beep(660, 0.16, 'triangle', 0.18); beep(990, 0.32, 'triangle', 0.18, 0, 0.13); break;
      case 'finish': [523, 659, 784, 1046].forEach((f, i) => { beep(f, i === 3 ? 0.8 : 0.32, 'triangle', 0.2, 0, i * 0.14); beep(f * 2, 0.25, 'sine', 0.05, 0, i * 0.14); }); break;
      case 'select': beep(760, 0.07, 'triangle', 0.2, 900); break;
      case 'jump': original(o => A.beep(300, 0.35, 'triangle', 0.14, 900, o)); break;
      case 'land': original(o => { A.noise(0.18, 0.3, 900, o); A.beep(140, 0.12, 'sine', 0.2, 70, o); }); break;
      case 'fall': beep(620, 0.9, 'sine', 0.16, 110); noise(0.9, 0.14, 900, 260, 0, { type: 'bandpass', attack: 0.3 }); break;
    }
  };

  // ---------- continuous sound of the race ----------
  // The player's board is a jet, not a car (players asked to keep this sound, so its numbers are the original ones):
  //  - roar: rushing noise through a band-pass that opens up with speed (afterburner when boosting)
  //  - whine: a turbine's high pitch climbing with speed
  //  - laser: a sci-fi buzz with a fast wobble, rising with speed and each Booster stage
  // Around it: spray (drifts and braking), scrape (along a barrier) and quieter jets for the two nearest rivals, panned
  // to their side.
  const JET = 0.88;   // the original level (1.6), less what the limiter adds
  A.startEngine = function () {
    if (!A.ctx || A.engine) return;
    const c = A.ctx, out = c.createGain(); out.connect(A.master);
    const started = [];
    const source = s => { started.push(s); s.start(); return s; };
    const noise = c.createBufferSource(); noise.buffer = A.noiseBuf; noise.loop = true; source(noise);
    const level = to => { const g = c.createGain(); g.gain.value = 0; g.connect(to); return g; };
    const filter = (type, freq, q, to) => { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; f.connect(to); return f; };
    const osc = (type, freq, to) => { const o = c.createOscillator(); o.type = type; o.frequency.value = freq; o.connect(to); return source(o); };
    const hiss = (type, freq, q) => { const g = level(out), f = filter(type, freq, q, g); noise.connect(f); return { g, f }; };
    const jet = to => {
      const roar = level(to), lp = filter('lowpass', 3000, 1, roar), bp = filter('bandpass', 400, 0.7, lp); noise.connect(bp);
      const laser = level(to), lzf = filter('bandpass', 450, 6, laser), lz = osc('sawtooth', 150, lzf);
      return { roar, lp, bp, laser, lzf, lz };
    };
    const side = () => { const p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); p.connect(out); return p; };
    const main = c.createGain(); main.gain.value = JET; main.connect(out);
    const e = jet(main);
    // two slightly detuned sines shimmer against each other
    e.whine = level(main);
    const hp = filter('highpass', 600, 1, e.whine);
    e.w1 = osc('sine', 700, hp); e.w2 = osc('sine', 706, hp);
    e.lfoDepth = level(e.lz.frequency); e.lfo = osc('sine', 9, e.lfoDepth);
    A.engine = Object.assign(e, { out, started, next: 0, spray: hiss('highpass', 3000, 0.5), scrape: hiss('bandpass', 1900, 3),
      rivals: [0, 1].map(() => { const pan = side(); return Object.assign(jet(pan), { pan }); }) });
  };
  // now: { air, drift, brake 0..1, scrape, rivals: [{ d, pan, speed, stage }] }
  A.setEngine = function (speed, stage, now) {
    const e = A.engine; if (!e) return;
    now = now || {};
    const t = A.ctx.currentTime;
    if (t < e.next) return;   // 30 changes a second sound smooth; more only costs time on a phone
    e.next = t + 0.033;
    const set = (param, v, k) => param.setTargetAtTime(v, t, k || 0.06);
    const pace = s => Math.min(Math.abs(s) / 130, 1.25);   // 0 at rest, ~1 at top speed, more when boosting
    const drive = (j, v, st, vol) => {
      set(j.bp.frequency, 280 + v * 1500 + st * 260);
      set(j.lp.frequency, 1800 + v * 3500 + st * 800);
      set(j.roar.gain, vol * (0.025 + v * 0.075 + st * 0.02), 0.1);
      const lf = 150 + v * 380 + st * 140;
      set(j.lz.frequency, lf); set(j.lzf.frequency, lf * 3);
      set(j.laser.gain, vol * (0.008 + v * 0.016 + st * 0.012), 0.1);
      return lf;
    };
    const v = pace(speed), lf = drive(e, v, stage, 1), wf = 700 + v * 2400 + stage * 420;
    set(e.w1.frequency, wf); set(e.w2.frequency, wf * 1.008);
    set(e.whine.gain, 0.004 + v * 0.012 + stage * 0.003, 0.1);
    set(e.lfo.frequency, 9 + v * 14 + stage * 5); set(e.lfoDepth.gain, lf * 0.05);

    set(e.spray.f.frequency, 2300 + v * 900);
    set(e.spray.g.gain, now.air ? 0 : Math.min(1, v * 1.6) * Math.max(now.drift ? 0.02 : 0, (now.brake || 0) * 0.018));
    set(e.scrape.g.gain, now.scrape ? 0.025 + Math.min(1, v) * 0.03 : 0, 0.03);
    e.rivals.forEach((r, i) => {
      const x = now.rivals && now.rivals[i];
      if (!x) { set(r.roar.gain, 0, 0.1); set(r.laser.gain, 0, 0.1); return; }
      drive(r, pace(x.speed), x.stage, 0.45 * Math.pow(Math.max(0, 1 - x.d / 45), 1.6));
      if (r.pan.pan) set(r.pan.pan, x.pan, 0.1);
    });
  };
  A.stopEngine = function () {
    const e = A.engine; if (!e) return;
    for (const s of e.started) try { s.stop(); } catch (err) { /* already stopped */ }
    e.out.disconnect();
    A.engine = null;
  };
})();
