// Skies, weather and road hazards of AI-designed tracks (trackai.js picks them, js/track.js and js/game.js use them).
// The lists at the top are pure data shared with the server; the rest runs in the browser only.
// Built-in tracks carry none of these fields, so online rooms and Ranked race exactly as before.
(function (root) {
  // mood of the sky; 'theme' keeps the theme's own sky
  const SKIES = {
    theme: { icon: '', th: '' },
    dawn: { icon: '🌅', th: 'รุ่งเช้า' },
    sunset: { icon: '🌇', th: 'พระอาทิตย์ตก' },
    night: { icon: '🌙', th: 'กลางคืน' },
    overcast: { icon: '☁️', th: 'ฟ้าครึ้ม' },
  };
  // grip: how fast the board's travel direction follows its nose (dry road 30, Frost Peak's ice 7)
  const WEATHERS = {
    clear: { icon: '', th: '' },
    rain: { icon: '🌧️', th: 'ฝนตก', grip: 13 },
    storm: { icon: '⛈️', th: 'พายุฝน', grip: 11 },
    snow: { icon: '🌨️', th: 'หิมะตก', grip: 11 },
    blizzard: { icon: '❄️', th: 'พายุหิมะ', grip: 9 },
    sandstorm: { icon: '🏜️', th: 'พายุทราย', grip: 16 },
    ash: { icon: '🌋', th: 'เถ้าภูเขาไฟ' },
    petals: { icon: '🌸', th: 'กลีบดอกไม้ปลิว' },
    fireflies: { icon: '✨', th: 'หิ่งห้อย' },
  };
  // zone: covers a stretch of road (len, a lap fraction); the others stand at one place, `n` of them in a row
  const KINDS = {
    meteor: { icon: '☄️', th: 'อุกกาบาตตก', zone: true },
    icefall: { icon: '🧊', th: 'แท่งน้ำแข็งหล่น', zone: true },
    lightning: { icon: '⚡', th: 'ฟ้าผ่า', zone: true },
    wind: { icon: '💨', th: 'ลมแรง', zone: true },
    boulder: { icon: '🪨', th: 'หินกลิ้ง', max: 3 },
    barrier: { icon: '🚧', th: 'แผงกั้นเลื่อน', max: 3 },
    laser: { icon: '🔴', th: 'ประตูเลเซอร์', max: 3 },
    geyser: { icon: '⛲', th: 'น้ำพุร้อน', max: 3 },
    tornado: { icon: '🌪️', th: 'ทอร์นาโด', max: 1 },
    ice: { icon: '🧊', th: 'พื้นน้ำแข็ง', max: 4 },
    mud: { icon: '🟤', th: 'แอ่งโคลน', max: 4 },
    pit: { icon: '🕳️', th: 'หลุม', max: 1 },   // built into the road by js/track.js (its 'hole' feature)
  };
  const STEP = 14;   // road samples (2.5 m each) between the pieces of a hazard with n > 1
  const DATA = { SKIES, WEATHERS, KINDS, STEP };
  if (typeof module !== 'undefined' && module.exports) { module.exports = DATA; return; }

  const PB = root.PB = root.PB || {};
  const HZ = PB.hazards = DATA;
  const V3 = THREE.Vector3;
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // icons for a track card
  HZ.tags = function (def) {
    const out = [];
    const add = o => { if (o && o.icon && !out.some(x => x.th === o.th)) out.push({ icon: o.icon, th: o.th }); };
    add(SKIES[def.sky]); add(WEATHERS[def.weather]);
    for (const h of def.hazards || []) add(KINDS[h.type]);
    if ((def.featureList || []).some(f => f.type === 'hole')) add(KINDS.pit);
    return out;
  };

  // ---------------- sky and light ----------------
  const MOODS = {
    dawn: { fog: 0xffd9c0, hemi: [0xffe4d8, 0x9a8aa0, 0.72], sun: [0xffd0a0, 0.8], dome: { top: 0x5a7ad0, horizon: 0xffc9a8, sunDir: [0.4, 0.14, -0.9], sunColor: 0xffc080, sunSize: 400, cloud: 0.7, cloudColor: 0xffe0d8 } },
    sunset: { fog: 0xe8845a, hemi: [0xffc09a, 0x604060, 0.68], sun: [0xffa060, 0.9], dome: { top: 0x3a2a70, horizon: 0xff8a4a, sunDir: [-0.4, 0.09, -0.9], sunColor: 0xffb050, sunSize: 260, cloud: 0.8, cloudColor: 0xc05a6a } },
    night: { fog: 0x101a38, hemi: [0x9ab0ff, 0x202848, 0.62], sun: [0xb0c4ff, 0.45], glow: 0.7, dome: { top: 0x030818, horizon: 0x1c2c58, sunDir: [0.3, 0.5, -0.8], sunColor: 0xe0ecff, sunSize: 1500, stars: 1, cloud: 0, retro: 0 } },
    overcast: { fog: 0xaab4c0, hemi: [0xdfe6ee, 0x808890, 0.8], sun: [0xe8eef4, 0.35], dome: { top: 0x76828e, horizon: 0xb8c2cc, sunDir: [0.3, 0.6, -0.7], sunColor: 0x9aa4ae, cloud: 1, cloudColor: 0xd8dee4, stars: 0, aurora: 0, retro: 0 } },
  };
  // how weather greys the sky (tint, amount), closes the view in (far) and dims the sun
  const AIR = {
    rain: { tint: 0x8090a0, k: 0.5, far: 0.7, sun: 0.55 },
    storm: { tint: 0x46506a, k: 0.72, far: 0.6, sun: 0.4 },
    snow: { tint: 0xc8d8e8, k: 0.4, far: 0.65, sun: 0.8 },
    blizzard: { tint: 0xdce8f4, k: 0.7, far: 0.4, sun: 0.6 },
    sandstorm: { tint: 0xd8a45c, k: 0.75, far: 0.4, sun: 0.7 },
    ash: { tint: 0x5c4a4a, k: 0.55, far: 0.6, sun: 0.65 },
  };
  // a track's theme with its sky and weather applied; the theme itself when it asks for neither
  HZ.themed = function (th, def) {
    const mood = MOODS[def.sky], air = AIR[def.weather], wx = WEATHERS[def.weather];
    if (!mood && !air && !(wx && wx.grip)) return th;
    const out = Object.assign({}, th, { dome: Object.assign({}, th.dome), road: Object.assign({}, th.road) });
    if (mood) {
      out.fog = mood.fog; out.hemi = mood.hemi; out.sun = mood.sun;
      Object.assign(out.dome, mood.dome);
      // no road lamps shine on the road, so its lines glow at night
      if (mood.glow) out.road.glow = Math.max(out.road.glow, mood.glow);
      // the sea, clouds or ground haze below the horizon takes the light of the sky
      out.dome.bottom = new THREE.Color(th.dome.bottom).lerp(new THREE.Color(mood.dome.horizon), 0.55).getHex();
    }
    if (air) {
      const tint = hex => {
        const c = new THREE.Color(hex), lum = clamp(Math.max(c.r, c.g, c.b) * 1.1, 0.22, 1);   // a night sky stays dark
        return c.lerp(new THREE.Color(air.tint).multiplyScalar(lum), air.k).getHex();
      };
      out.fog = tint(out.fog);
      for (const k of ['top', 'horizon', 'bottom']) out.dome[k] = tint(out.dome[k]);
      out.dome.stars = (out.dome.stars || 0) * (1 - air.k);
      out.fogNear = th.fogNear * air.far * 0.7; out.fogFar = th.fogFar * air.far;
      out.sun = [out.sun[0], out.sun[1] * air.sun];
      if (out.dome.cloud || !out.dome.stars) { out.dome.cloud = 1; out.dome.cloudColor = tint(out.dome.cloudColor || 0xffffff); }
    }
    if (wx && wx.grip) out.grip = Math.min(th.grip || 30, wx.grip);
    out.wet = def.weather === 'rain' || def.weather === 'storm';
    return out;
  };

  // ---------------- falling rain, snow, sand... ----------------
  // Drops live in a box that wraps round the camera. The graphics card moves them, so they cost the processor nothing.
  const FALL = {
    rain: { n: 1500, line: 2.2, vel: [4, -62, 2], color: 0xc4dcf0, op: 0.5 },
    storm: { n: 2200, line: 2.8, vel: [16, -70, 6], color: 0xc4dcf0, op: 0.55 },
    snow: { n: 1500, size: 0.55, vel: [2, -8, 1], sway: 1.6, color: 0xffffff, op: 0.95 },
    blizzard: { n: 2600, size: 0.5, vel: [34, -14, 12], sway: 1, color: 0xffffff, op: 0.9 },
    sandstorm: { n: 1900, size: 0.4, vel: [46, -3, 14], sway: 1.2, color: 0xf0c880, op: 0.7 },
    ash: { n: 1300, size: 0.5, vel: [3, -5, 1], sway: 2, color: 0x9a8a88, op: 0.85, spark: 0xff7a20 },
    petals: { n: 700, size: 0.75, vel: [6, -4.5, 3], sway: 3, color: 0xffb0d0, op: 0.95, spark: 0xffffff },
    fireflies: { n: 320, size: 0.8, vel: [0.6, 0.4, 0.3], sway: 4, color: 0xd8ff70, op: 1, blink: 1 },
  };
  function makeFall(kind) {
    const f = FALL[kind]; if (!f) return null;
    const n = Math.max(1, Math.round(f.n * PB.quality.density)), per = f.line ? 2 : 1;
    const pos = new Float32Array(n * per * 3), end = new Float32Array(n * per), seed = new Float32Array(n * per);
    for (let i = 0; i < n; i++) {
      const p = [Math.random(), Math.random(), Math.random()], s = Math.random();
      for (let k = 0; k < per; k++) { pos.set(p, (i * per + k) * 3); end[i * per + k] = k; seed[i * per + k] = s; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('end', new THREE.BufferAttribute(end, 1));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const vel = new V3(...f.vel);
    const mat = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, center: { value: new V3() }, box: { value: new V3(110, 60, 110) }, vel: { value: vel },
        tail: { value: vel.clone().normalize().multiplyScalar(-(f.line || 0)) }, sway: { value: f.sway || 0 }, size: { value: f.size || 1 },
        scale: { value: root.innerHeight / 2 }, color: { value: new THREE.Color(f.color) }, spark: { value: new THREE.Color(f.spark || f.color) },
        opacity: { value: f.op }, blink: { value: f.blink || 0 } },
      vertexShader: `attribute float end; attribute float seed; uniform float time, sway, size, scale, blink; uniform vec3 center, box, vel, tail;
        varying float vA; varying float vS;
        void main(){
          vec3 p = position * box + vel * time * (0.8 + seed * 0.4);
          p.x += sin(time * (0.7 + seed) + seed * 40.0) * sway; p.z += cos(time * (0.6 + seed) + seed * 70.0) * sway;
          p = mod(p - center + box * 0.5, box) - box * 0.5 + center + tail * end;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); float d = -mv.z;
          vA = smoothstep(1.0, 7.0, d) * smoothstep(58.0, 40.0, d) * mix(1.0, 0.5 + 0.5 * sin(time * 3.0 + seed * 90.0), blink) * (1.0 - end * 0.8);
          vS = step(0.86, seed);
          gl_PointSize = clamp(size * scale / max(d, 0.1), 1.5, 26.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: (f.line ? '' : '#define DOT\n') + `uniform vec3 color, spark; uniform float opacity; varying float vA; varying float vS;
        void main(){ float a = vA * opacity;
          #ifdef DOT
            a *= smoothstep(0.5, 0.25, length(gl_PointCoord - 0.5));
          #endif
          if (a < 0.01) discard; gl_FragColor = vec4(mix(color, spark, vS), a); }`,
      transparent: true, depthWrite: false, blending: f.blink ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const o = f.line ? new THREE.LineSegments(g, mat) : new THREE.Points(g, mat);
    o.frustumCulled = false; o.renderOrder = 5;
    return { o, mat, op: f.op };
  }

  // ---------------- one race's weather and hazards ----------------
  // c: { race, track, scene, camera, audio, diff, spawnFire, explode, spawnBurst, makeBolt, bigMsg }
  HZ.create = function (def, c) {
    const { race, track, scene, camera, audio } = c, N = track.N, W = track.W, diff = clamp(c.diff | 0, 0, 2);
    const own = new THREE.Group(); scene.add(own);
    const mats = [];
    const keep = m => { mats.push(m); return m; };
    const fall = makeFall(def.weather);
    if (fall) own.add(fall.o);
    const parts = [], obs = [];   // parts: updated every frame; obs: what bots steer round
    let t = 0, flashT = rand(3, 7), flash = 0, dtNow = 0;
    const hemi0 = track.hemi.intensity, storm = def.weather === 'storm';
    const wrap = i => ((Math.round(i) % N) + N) % N;
    const ahead = (from, to) => ((to - from) % N + N) % N;                       // samples from `from` forward to `to`
    const signed = (from, to) => { const d = ahead(from, to); return d > N / 2 ? d - N : d; };
    const at = (i, lat, up) => { const s = track.samples[wrap(i)]; const p = s.p.clone().addScaledVector(s.n, lat); p.y += up || 0; return p; };
    // lay a flat piece on the road, following its slope
    const lay = (m, i, lat, up) => {
      const s = track.samples[wrap(i)];
      m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2 + Math.asin(s.t.y), Math.atan2(s.flat.x, s.flat.z), 0);
      m.position.copy(at(i, lat, up == null ? 0.12 : up)); own.add(m); return m;
    };
    const seen = p => p.distanceTo(camera.position) < 170;
    const heard = p => race.player && race.player.pos.distanceTo(p) < 110;
    const racing = r => r.auth && !r.finished && !r.finishReported && !r.falling && r.respawnT <= 0;
    // one hit, then a moment to get going again before the next one counts
    const strike = (r, kind) => { if (r.hzT > t) return false; r.hzT = t + 2.6; r.takeHit(kind); return true; };
    // is r inside a piece `half` wide and `deep` long at sample i? Covers the whole distance moved this frame.
    const touches = (r, i, lat, half, deep, high) => {
      if (Math.abs(signed(r.idx, i)) > 8) return false;
      const s = track.samples[wrap(i)], dx = r.pos.x - s.p.x, dz = r.pos.z - s.p.z;
      const along = dx * s.flat.x + dz * s.flat.z, back = along - r.speed * dtNow;
      return Math.max(along, back) > -deep && Math.min(along, back) < deep && Math.abs(dx * s.n.x + dz * s.n.z - lat) < half && r.pos.y - s.p.y < high;
    };

    const rockCol = { cove: 0x8a7a62, neon: 0x4a4468, volcano: 0x3a2a26, sky: 0xd8d0c4, snow: 0xeaf4ff, abyss: 0x3a5a5c }[def.theme] || 0x7a7068;
    const rockMat = keep(new THREE.MeshStandardMaterial({ color: rockCol, roughness: 0.9, flatShading: true,
      emissive: def.theme === 'volcano' ? 0x8a2000 : 0x000000, emissiveIntensity: 0.6 }));
    const glow = (col, op) => keep(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide }));

    // --- things that fall from the sky: a circle on the road marks the spot, then it lands there ---
    const FALLING = {
      meteor: { r: 4.8, warn: 1.35, every: [1.5, 1.1, 0.85], col: 0xff5a20 },
      icefall: { r: 3.4, warn: 1.15, every: [1.3, 1.0, 0.75], col: 0x60d8ff },
      lightning: { r: 4, warn: 1.2, every: [1.9, 1.4, 1.1], col: 0xfff060 },
    };
    function strikes(h, i0, i1) {
      const F = FALLING[h.type], live = [], span = i1 - i0;
      const ringG = new THREE.RingGeometry(F.r - 0.45, F.r, 40), discG = new THREE.CircleGeometry(F.r, 32);
      const bodyG = h.type === 'meteor' ? new THREE.DodecahedronGeometry(2.1) : h.type === 'icefall' ? new THREE.ConeGeometry(1.3, 6.5, 7) : null;
      const bodyM = h.type === 'meteor' ? keep(new THREE.MeshStandardMaterial({ color: 0x4a2a20, emissive: 0xff4a10, emissiveIntensity: 1.1, roughness: 0.9, flatShading: true }))
        : h.type === 'icefall' ? keep(new THREE.MeshStandardMaterial({ color: 0xbff0ff, emissive: 0x2a8ad0, emissiveIntensity: 0.5, roughness: 0.15, transparent: true, opacity: 0.92 })) : null;
      const ringM = glow(F.col, 0.95), discM = glow(F.col, 0.3);
      let next = 0.6;
      const drop = () => {
        const inside = race.racers.filter(r => racing(r) && ahead(i0 - 24, r.idx) < span + 24);
        if (!inside.length) return;
        const me = inside.find(r => r.isPlayer), r = me && Math.random() < 0.65 ? me : inside[Math.floor(Math.random() * inside.length)];
        // land about where the racer will be; often beside them, so it can be dodged
        const off = ahead(i0, r.idx) > N / 2 ? ahead(i0, r.idx) - N : ahead(i0, r.idx);
        const i = i0 + clamp(off + Math.max(20, r.speed) * F.warn / 2.5 * rand(0.8, 1.3) + rand(-3, 6), 0, span);
        if (track.inTunnel(wrap(i)) || track.groundAt(at(i, 0), wrap(i)).hole) return;
        const lat = clamp(Math.random() < 0.5 ? track.lateral(r.pos, r.idx) + rand(-3, 3) : rand(-W, W), -W + 3, W - 3);
        const ring = lay(new THREE.Mesh(ringG, ringM), i, lat, 0.16), disc = lay(new THREE.Mesh(discG, discM), i, lat, 0.14);
        const s = track.samples[wrap(i)], from = new V3().addScaledVector(s.flat, h.type === 'meteor' ? rand(25, 45) : 0).addScaledVector(s.n, h.type === 'meteor' ? rand(-30, 30) : 0);
        from.y = 85;
        const body = bodyG ? new THREE.Mesh(bodyG, bodyM) : null;
        if (body) { if (h.type === 'icefall') body.rotation.x = Math.PI; own.add(body); }
        const o = { idx: wrap(i), r: F.r, latAt: () => lat };
        obs.push(o);
        live.push({ i, lat, t: F.warn, ring, disc, body, from, o, p: at(i, lat, 0) });
      };
      parts.push(dt => {
        next -= dt;
        if (next <= 0 && race.phase !== 'countdown') { next = F.every[diff] * rand(0.7, 1.3); drop(); }
        for (let k = live.length - 1; k >= 0; k--) {
          const m = live[k]; m.t -= dt;
          const f = clamp(m.t / F.warn, 0, 1);
          m.disc.scale.setScalar(1 - f * 0.85);
          m.ring.visible = f > 0.5 || Math.floor(m.t * 12) % 2 === 0;
          if (m.body) {
            m.body.position.copy(m.p).addScaledVector(m.from, f); m.body.position.y += h.type === 'icefall' ? 3 : 1;
            if (h.type === 'meteor') {
              m.body.rotation.x += dt * 7; m.body.rotation.z += dt * 5;
              if (seen(m.p)) race.particles.emit(3, { pos: m.body.position, spread: 2, color: cc => cc.setHSL(0.03 + Math.random() * 0.08, 1, 0.55), life: 0.55, size: [2.6, 0.4], drag: 1, jitter: 1.6 });
            }
          }
          if (m.t > 0) continue;
          for (const r of race.racers) {
            if (!racing(r) || Math.hypot(r.pos.x - m.p.x, r.pos.z - m.p.z) > F.r + 0.4 || Math.abs(r.pos.y - m.p.y) > 5) continue;
            strike(r, h.type === 'lightning' ? 'shock' : 'spin');
          }
          if (h.type === 'meteor') { c.explode(m.p.clone().setY(m.p.y + 1), 5.5, 0xff7020); c.spawnFire({ idx: m.o.idx }, m.p.clone(), 'fire'); }
          else if (h.type === 'icefall') {
            c.spawnBurst(m.p.clone(), 0xbff0ff, 4); c.spawnFire({ idx: m.o.idx }, m.p.clone(), 'ice');
            race.particles.emit(26, { pos: m.p, spread: 12, vel: new V3(0, 9, 0), color: 0xdff8ff, life: 0.7, size: [0.8, 0.1], grav: -28 });
            if (heard(m.p)) audio.noise(0.3, 0.3, 5000);
          } else {
            c.makeBolt(m.p.clone().add(new V3(rand(-12, 12), 80, rand(-12, 12))), m.p.clone(), { core: 0.4, glow: 1.5, jitter: 4, life: 0.45 });
            c.spawnBurst(m.p.clone(), 0xfff6a0, 3.5);
            if (heard(m.p)) { audio.sfx('zap'); race.shake = Math.max(race.shake, 0.25); }
          }
          own.remove(m.ring, m.disc); if (m.body) own.remove(m.body);
          obs.splice(obs.indexOf(m.o), 1); live.splice(k, 1);
        }
      });
    }

    // --- gusts that push every board sideways ---
    function wind(h, i0, i1) {
      const dir = h.lat < 0 ? -1 : 1, span = i1 - i0;
      parts.push(dt => {
        const g = Math.pow(Math.max(0, Math.sin(t * 1.5)), 0.6), push = dir * g * (5 + diff * 1.5);
        for (const r of race.racers) {
          if (!racing(r) || ahead(i0, r.idx) > span || track.inTunnel(r.idx) || race.phase === 'countdown') continue;
          const s = track.samples[r.idx];
          r.pos.x += s.n.x * push * dt; r.pos.z += s.n.z * push * dt;
          if (r.isPlayer && g > 0.1) race.particles.emit(3, { pos: at(r.idx + 14, -dir * W * rand(0, 1), rand(0.6, 5)), vel: new V3(s.n.x * dir * 42, 0, s.n.z * dir * 42),
            spread: 1, color: 0xf0faff, life: 0.55, size: [0.8, 0.2], jitter: 9 });
        }
      });
    }

    // --- pieces that stand or move on the road ---
    const BUILD = {
      boulder(i, lat, k) {
        const R = 2.5, m = new THREE.Mesh(new THREE.DodecahedronGeometry(R, 1), rockMat); m.castShadow = true; own.add(m);
        const w = 0.8 + diff * 0.15, A = W - R - 0.5, latAt = q => Math.sin(q * w + k * 2.1 + i) * A;
        obs.push({ idx: i, r: R + 0.6, latAt });
        const s = track.samples[i], axis = s.flat.clone(); let was = latAt(0);
        parts.push(() => {
          const l = latAt(t); m.position.copy(at(i, l, R * 0.95));
          m.rotateOnWorldAxis(axis, -(l - was) / R); was = l;
          for (const r of race.racers) if (racing(r) && touches(r, i, l, R + 0.9, R + 0.4, R * 1.8) && strike(r, 'spin')) { if (seen(m.position)) c.spawnBurst(m.position.clone(), rockCol, 3); }
        });
      },
      barrier(i, lat, k) {
        const half = W * 0.3, g = new THREE.Group(), s = track.samples[i];
        const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
        const x = cv.getContext('2d'); x.fillStyle = '#ffd23a'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#1a1420';
        for (let q = -64; q < 256; q += 64) { x.beginPath(); x.moveTo(q, 64); x.lineTo(q + 32, 64); x.lineTo(q + 64, 0); x.lineTo(q + 32, 0); x.fill(); }
        const tex = new THREE.CanvasTexture(cv);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(half * 2, 1.5, 1), keep(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25 })));
        bar.position.y = 1.5; bar.castShadow = true; g.add(bar);
        const legM = keep(new THREE.MeshLambertMaterial({ color: 0x3a3448 })), lampM = keep(new THREE.MeshBasicMaterial({ color: 0xff4020 }));
        for (const e of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.2, 1.4), legM); leg.position.set(e * (half - 0.6), 1.1, 0); g.add(leg);
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), lampM); lamp.position.set(e * (half - 0.6), 2.6, 0); g.add(lamp);
        }
        g.rotation.y = Math.atan2(s.flat.x, s.flat.z); own.add(g);
        const w = 0.7 + diff * 0.12, latAt = q => Math.sin(q * w + k * 1.7 + i) * (W - half - 0.5);
        obs.push({ idx: i, r: half + 0.4, latAt });
        parts.push(() => {
          const l = latAt(t); g.position.copy(at(i, l, 0)); lampM.color.setHex(t % 0.6 < 0.3 ? 0xff4020 : 0x501008);
          for (const r of race.racers) if (racing(r) && touches(r, i, l, half + 0.9, 1.4, 2.6)) strike(r, 'spin');
        });
      },
      laser(i, lat, k) {
        // two beams that take turns: one half of the road is always open
        const s = track.samples[i], g = new THREE.Group(); g.position.copy(s.p); g.rotation.y = Math.atan2(s.flat.x, s.flat.z); own.add(g);
        const postM = keep(new THREE.MeshLambertMaterial({ color: 0x2a2440 }));
        for (const e of [-1, 0, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, e ? 4 : 3.2, 8), postM); p.position.set(e * (W + 0.6), e ? 2 : 1.6, 0); if (e) g.add(p); }
        const geo = new THREE.BoxGeometry(W + 0.6, 0.22, 0.22), sides = [];
        for (const e of [-1, 1]) {
          const m = keep(new THREE.MeshBasicMaterial({ color: 0xff2040, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
          const lane = lay(new THREE.Mesh(new THREE.PlaneGeometry(W, 5), glow(0xff2040, 0.25)), i, e * W / 2, 0.13);
          for (const y of [0.7, 1.5, 2.3]) { const b = new THREE.Mesh(geo, m); b.position.set(e * (W + 0.6) / 2, y, 0); g.add(b); }
          sides.push({ e, m, lane });
        }
        const cyc = 3.4 - diff * 0.4, on = (q, e) => { const f = ((q + k * 0.9) / cyc % 1 + 1) % 1; return e < 0 ? f < 0.42 : f >= 0.5 && f < 0.92; };
        for (const sd of sides) {
          const l = sd.e * W / 2;
          obs.push({ idx: i, r: W / 2 - 0.8, latAt: q => (on(q, sd.e) || on(q + 0.25, sd.e) || on(q - 0.25, sd.e) ? l : null) });
          parts.push(() => {
            const hot = on(t, sd.e), soon = on(t + 0.45, sd.e);
            sd.m.opacity = hot ? 0.85 + Math.sin(t * 40) * 0.15 : soon ? (t % 0.12 < 0.06 ? 0.4 : 0.1) : 0.06;
            sd.lane.material.opacity = hot ? 0.4 : soon ? 0.22 : 0.05;
            if (hot) for (const r of race.racers) if (racing(r) && touches(r, i, l, W / 2, 0.7, 2.6)) strike(r, 'shock');
          });
        }
      },
      geyser(i, lat, k) {
        const R = 3.2, hot = def.theme === 'volcano', col = hot ? 0xff7a20 : 0xbfeaff;
        lay(new THREE.Mesh(new THREE.CircleGeometry(R, 28), glow(hot ? 0x5a1000 : 0x1a4a6a, 0.85)), i, lat, 0.12);
        const rimM = glow(col, 0.9); lay(new THREE.Mesh(new THREE.RingGeometry(R - 0.3, R + 0.15, 32), rimM), i, lat, 0.15);
        const p = at(i, lat, 0.3), cyc = 3.6, ph = k * 1.2 + i, phase = q => ((q + ph) % cyc + cyc) % cyc;
        obs.push({ idx: i, r: R - 0.4, latAt: q => (phase(q) > cyc - 1.4 ? lat : null) });
        let blew = false;
        parts.push(() => {
          const f = phase(t), up = f > cyc - 1, soon = !up && f > cyc - 1.8, vis = seen(p);
          rimM.opacity = up ? 1 : soon ? (t % 0.2 < 0.1 ? 1 : 0.3) : 0.5;
          if (up && !blew && heard(p)) audio.noise(0.7, 0.25, hot ? 1200 : 3200);
          blew = up;
          if (vis) race.particles.emit(up ? 7 : soon ? 2 : Math.random() < 0.2 ? 1 : 0, { pos: p, vel: new V3(0, up ? 30 : 4, 0), spread: up ? 4 : 1.5, color: col, life: up ? 0.8 : 0.4,
            size: up ? [2.2, 0.8] : [0.7, 0.2], grav: -26, jitter: 2.5 });
          if (up) for (const r of race.racers) if (racing(r) && !r.air && !(r.hzT > t) && touches(r, i, lat, R, R, 2)) { r.hzT = t + 1.5; r.launch(); r.vy = 15; }   // thrown up in the air
        });
      },
      tornado(i, lat, k) {
        const g = new THREE.Group(), swirl = [], m = glow(def.weather === 'sandstorm' || def.theme === 'cove' ? 0xe8d0a0 : 0xd0dcec, 0.32);
        for (let q = 0; q < 9; q++) { const r = 1 + q * q * 0.075, ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.35 + q * 0.09, 6, 18, Math.PI * 1.6), m); ring.rotation.order = 'YXZ'; ring.rotation.x = Math.PI / 2; ring.position.y = 0.6 + q * 1.5; g.add(ring); swirl.push(ring); }
        own.add(g);
        const latAt = q => Math.sin(q * 0.55 + i) * (W - 4), o = { idx: i, r: 3.4, latAt }; obs.push(o);
        parts.push(dt => {
          const idx = i + Math.sin(t * 0.37) * 14; o.idx = wrap(idx);
          const p = at(idx, latAt(t), 0); g.position.lerp(p, g.position.lengthSq() ? Math.min(1, dt * 8) : 1);
          swirl.forEach((r, q) => { r.rotation.y += dt * (11 - q * 0.7); r.position.x = Math.sin(t * 3 + q * 0.5) * q * 0.09; });
          if (seen(p)) race.particles.emit(2, { pos: g.position, spread: 9, vel: new V3(0, 9, 0), color: 0xd8ccb8, life: 0.6, size: [1, 0.2], jitter: 4 });
          for (const r of race.racers) if (racing(r) && Math.abs(r.pos.y - p.y) < 8 && Math.hypot(r.pos.x - g.position.x, r.pos.z - g.position.z) < 4) r.knock({ pos: g.position }, 4.5);
        });
      },
      ice(i, lat) { patch(i, lat, 0xbff2ff, 0.75, 4.2, r => r.applyIce()); },
      mud(i, lat) {
        patch(i, lat, def.theme === 'volcano' ? 0x2a1410 : 0x5a3c20, 0.92, 4.2, (r, dt, p) => {
          if (r.stage === 4) return;
          if (r.speed > 24) r.speed = Math.max(24, r.speed * Math.exp(-2.2 * dt));
          if (seen(p)) race.particles.emit(2, { pos: r.pos, spread: 5, vel: new V3(0, 5, 0), color: 0x6a4a2a, life: 0.4, size: [0.7, 0.2], grav: -25 });
        });
      },
    };
    function patch(i, lat, col, op, R, touch) {
      const sh = new THREE.Shape(), a0 = Math.random() * 6;   // a blob with a wavy edge
      for (let q = 0; q <= 28; q++) { const a = q / 28 * Math.PI * 2, r = R * (0.9 + Math.sin(a * 3 + a0) * 0.1 + Math.sin(a * 5) * 0.05); q ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r * 1.4) : sh.moveTo(r, 0); }
      lay(new THREE.Mesh(new THREE.ShapeGeometry(sh), glow(col, op)), i, lat, 0.12);
      const p = at(i, lat, 0);
      obs.push({ idx: i, r: R - 0.6, latAt: () => lat });
      parts.push(dt => { for (const r of race.racers) if (racing(r) && !r.air && touches(r, i, lat, R, R * 1.3, 2)) touch(r, dt, p); });
    }

    // a sign on both sides of the road tells what is coming
    function sign(kind, i) {
      while (track.inTunnel(wrap(i)) || track.groundAt(at(i, 0), wrap(i)).hole) i -= 6;
      const cv = document.createElement('canvas'); cv.width = cv.height = 128;
      const x = cv.getContext('2d');
      x.translate(64, 64); x.rotate(Math.PI / 4); x.fillStyle = '#1a1420'; x.fillRect(-45, -45, 90, 90); x.fillStyle = '#ffd23a'; x.fillRect(-40, -40, 80, 80); x.rotate(-Math.PI / 4);
      x.font = '58px "Segoe UI Emoji", "Noto Color Emoji", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(KINDS[kind].icon, 0, 5);
      const m = keep(new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }));
      const s = track.samples[wrap(i)];
      for (const e of [-1, 1]) {
        const b = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), m); b.position.copy(at(i, e * (W + 2.3), 5.4));
        b.rotation.y = Math.atan2(-s.flat.x, -s.flat.z); own.add(b);
      }
    }

    const told = new Set(), calls = [];
    for (const h of def.hazards || []) {
      const K = KINDS[h.type]; if (!K) continue;
      const i0 = Math.floor(h.at * N);
      if (K.zone) {
        const i1 = i0 + Math.max(12, Math.round((h.len || 0.08) * N));
        if (h.type === 'wind') wind(h, i0, i1); else strikes(h, i0, i1);
      } else {
        const n = clamp(h.n | 0 || 1, 1, K.max), lim = W - 4;
        for (let k = 0; k < n; k++) {
          const i = wrap(i0 + k * STEP);
          if (track.groundAt(at(i, 0), i).hole) continue;
          BUILD[h.type](i, clamp((h.lat || 0) * W * (k % 2 ? -1 : 1), -lim, lim), k);
        }
      }
      sign(h.type, i0 - 26);
      calls.push({ type: h.type, i: i0 - 34 });
    }
    obs.forEach((o, k) => { o.key = k + 1; });
    if (audio.ambience) audio.ambience(def.weather);

    return {
      obs,
      update(dt) {
        t += dt; dtNow = dt;
        const p = race.player;
        if (fall) {
          const u = fall.mat.uniforms, inside = track.inTunnel(p.idx);
          u.time.value = t; u.center.value.copy(camera.position);
          u.opacity.value += ((inside ? 0 : fall.op) - u.opacity.value) * Math.min(1, 6 * dt);
          if (track.theme.wet && !inside) race.particles.emit(2, { pos: at(p.idx + 5 + Math.random() * 22, rand(-W, W), 0.25), vel: new V3(0, 5, 0), spread: 1.5, color: 0xaac4d8, life: 0.25, size: [0.55, 0.15], grav: -25 });
        }
        if (storm) {   // a soft flicker of far lightning, thunder a moment later
          flashT -= dt; flash = Math.max(0, flash - dt * 2.2);
          if (flashT <= 0) {
            flashT = rand(6, 12); flash = 1;
            const a = rand(0, Math.PI * 2), q = camera.position.clone().add(new V3(Math.cos(a) * 260, 0, Math.sin(a) * 260));
            c.makeBolt(q.clone().setY(q.y + 170), q.setY(q.y - 10), { core: 1, glow: 3.5, jitter: 14, life: 0.5 });
            setTimeout(() => { if (race.hz && !race.paused) audio.noise(1.8, 0.3, 420); }, 700);
          }
          track.hemi.intensity = hemi0 * (1 + flash * 0.6);
        }
        for (const f of parts) f(dt);
        // first time round, call out each kind as the player gets near
        for (const q of calls) if (!told.has(q.type) && race.phase === 'race' && Math.abs(signed(q.i, p.idx)) < 6) { told.add(q.type); c.bigMsg(`${KINDS[q.type].icon} ระวัง${KINDS[q.type].th}!`, true); }
      },
      // the lane a computer racer should take to pass what is ahead; it misjudges some of it, more often on easy
      avoid(r, lane) {
        const lim = W - 1.8, who = race.racers.indexOf(r);
        for (const o of obs) {
          const d = ahead(r.idx, o.idx);
          if (d < 1 || d > 50) continue;
          if (((o.key || 5) * 7 + who * 5 + r.lap * 3) % 10 < 2 - diff) continue;
          const l = o.latAt(t + d * 2.5 / Math.max(25, r.speed));
          if (l === null) continue;
          const need = o.r + 2.4;
          if (Math.abs(lane - l) >= need) continue;
          const a = l - need, b = l + need, okA = a >= -lim, okB = b <= lim;
          lane = okA && (!okB || Math.abs(a - lane) <= Math.abs(b - lane)) ? a : okB ? b : l > 0 ? -lim : lim;
        }
        return lane;
      },
      dispose() {
        if (audio.ambience) audio.ambience(null);
        scene.remove(own);
        own.traverse(o => { if (o.geometry) o.geometry.dispose(); });
        for (const m of mats) { if (m.map) m.map.dispose(); m.dispose(); }
        if (fall) fall.mat.dispose();
      },
    };
  };
})(typeof window !== 'undefined' ? window : this);
