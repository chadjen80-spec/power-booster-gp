// How skins look: patterned decks and trim for boards, cloth patterns, hair colours and accessories for racer outfits.
// What each skin holds (colours and the names used here) is data in js/rules.js; this file only draws it. Looks only:
// nothing here changes a racer's size on the track, speed or items.
(function () {
  const PB = window.PB = window.PB || {};
  const L = PB.looks = {};
  const V3 = THREE.Vector3;
  const css = n => '#' + n.toString(16).padStart(6, '0');
  const mix = (a, b, t) => { const p = new THREE.Color(a).lerp(new THREE.Color(b), t); return p.getHex(); };
  // the same speckles every time, so a skin never changes between races
  function rng(seed) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  const solid = (color, rough) => new THREE.MeshStandardMaterial({ color, roughness: rough == null ? 0.55 : rough, metalness: 0,
    emissive: new THREE.Color(color).multiplyScalar(0.09), side: THREE.DoubleSide });
  const neon = color => new THREE.MeshBasicMaterial({ color });

  function flower(x, cx, cy, r, petal, heart) {
    x.fillStyle = petal;
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; x.beginPath(); x.ellipse(cx + Math.cos(a) * r * 0.6, cy + Math.sin(a) * r * 0.6, r * 0.55, r * 0.38, a, 0, 7); x.fill(); }
    x.fillStyle = heart; x.beginPath(); x.arc(cx, cy, r * 0.28, 0, 7); x.fill();
  }

  // ---------- cloth (a square tile that repeats): x, size, colours [base, second, third] ----------
  const CLOTH = {
    floral(x, S, c) {
      for (const [u, v, r, k] of [[0.25, 0.25, 0.2, 1], [0.75, 0.7, 0.22, 1], [0.74, 0.2, 0.1, 2], [0.22, 0.75, 0.11, 2]]) flower(x, u * S, v * S, r * S, c[k], k === 1 ? c[2] : c[1]);
    },
    check(x, S, c) {   // ผ้าขาวม้า
      x.globalAlpha = 0.6; x.fillStyle = c[1]; x.fillRect(0, 0, S / 2, S); x.fillRect(0, 0, S, S / 2);
      x.globalAlpha = 1; x.fillStyle = c[2]; for (const p of [0.22, 0.72]) { x.fillRect(p * S, 0, S * 0.05, S); x.fillRect(0, p * S, S, S * 0.05); }
    },
    stripe(x, S, c) { x.fillStyle = c[1]; x.fillRect(0, 0, S, S * 0.5); x.fillStyle = c[2]; x.fillRect(0, S * 0.5, S, S * 0.07); },
    star(x, S, c) {
      const st = (cx, cy, r) => { x.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, q = i % 2 ? r * 0.42 : r; x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.fill(); };
      x.fillStyle = c[1]; st(S * 0.28, S * 0.3, S * 0.18); st(S * 0.78, S * 0.78, S * 0.14); x.fillStyle = c[2]; st(S * 0.76, S * 0.24, S * 0.08); st(S * 0.24, S * 0.78, S * 0.08);
    },
    circuit(x, S, c) {
      x.lineWidth = S * 0.035; x.strokeStyle = c[1]; x.beginPath(); x.moveTo(0, S * 0.25); x.lineTo(S * 0.35, S * 0.25); x.lineTo(S * 0.55, S * 0.5); x.lineTo(S, S * 0.5); x.stroke();
      x.strokeStyle = c[2]; x.beginPath(); x.moveTo(S * 0.75, 0); x.lineTo(S * 0.75, S * 0.2); x.moveTo(S * 0.2, S); x.lineTo(S * 0.2, S * 0.7); x.lineTo(S * 0.75, S * 0.7); x.lineTo(S * 0.75, S); x.stroke();
      x.fillStyle = c[1]; x.beginPath(); x.arc(S * 0.35, S * 0.25, S * 0.06, 0, 7); x.arc(S * 0.2, S * 0.7, S * 0.06, 0, 7); x.fill();
    },
  };

  // ---------- board decks: the nose is at the top of the picture ----------
  const DW = 256, DH = 688;
  const DECK = {
    check(x, c) {
      x.fillStyle = c[1]; x.globalAlpha = 0.55; for (let i = 0; i < DW; i += 64) x.fillRect(i, 0, 32, DH); for (let j = 0; j < DH; j += 64) x.fillRect(0, j, DW, 32);
      x.globalAlpha = 1; x.fillStyle = c[2]; for (let i = 14; i < DW; i += 64) x.fillRect(i, 0, 4, DH); for (let j = 14; j < DH; j += 64) x.fillRect(0, j, DW, 4);
    },
    tea(x, c) {   // milk swirling into Thai tea, with pearls at the tail
      const g = x.createLinearGradient(0, 0, 0, DH); g.addColorStop(0, c[1]); g.addColorStop(0.3, css(0xffb066)); g.addColorStop(0.6, c[0]); g.addColorStop(1, css(0x9a3a08)); x.fillStyle = g; x.fillRect(0, 0, DW, DH);
      x.strokeStyle = c[1]; x.lineCap = 'round';
      for (let k = 0; k < 5; k++) { x.globalAlpha = 0.75 - k * 0.1; x.lineWidth = 20 - k * 3; x.beginPath(); for (let j = 0; j <= 40; j++) x.lineTo(DW * (0.15 + k * 0.18) + Math.sin(j * 0.32 + k * 1.7) * 30, 60 + j * 10 + k * 14); x.stroke(); }
      x.globalAlpha = 1; const r = rng(7); for (let i = 0; i < 26; i++) { const px = 30 + r() * 196, py = 520 + r() * 150; x.fillStyle = '#2a1208'; x.beginPath(); x.arc(px, py, 13, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.arc(px - 4, py - 5, 3.5, 0, 7); x.fill(); }
    },
    durian(x, c) {
      const s = 32; for (let j = 0; j < DH / s + 1; j++) for (let i = -1; i < DW / s + 1; i++) {
        const cx = (i + (j % 2 ? 0.5 : 0)) * s + s / 2, cy = j * s; x.fillStyle = c[1]; x.beginPath(); x.moveTo(cx, cy - 15); x.lineTo(cx + 15, cy + 12); x.lineTo(cx - 15, cy + 12); x.fill();
        x.fillStyle = css(0x3a4a10); x.beginPath(); x.moveTo(cx, cy - 15); x.lineTo(cx + 15, cy + 12); x.lineTo(cx + 3, cy + 12); x.fill();
      }
      x.fillStyle = c[2]; x.strokeStyle = '#fff6c8'; x.lineWidth = 8; for (const [px, py] of [[128, 190], [128, 330], [128, 470]]) { x.beginPath(); x.ellipse(px, py, 46, 62, 0.12, 0, 7); x.fill(); x.stroke(); }
    },
    tuktuk(x, c) {
      x.fillStyle = c[1]; x.fillRect(0, 250, DW, 46); x.fillStyle = c[2]; x.fillRect(0, 302, DW, 20);
      x.fillStyle = c[1]; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(128, 40); x.lineTo(128 + s * 120, 240); x.lineTo(128 + s * 76, 240); x.lineTo(128, 104); x.fill(); }
      for (let i = 0; i < 9; i++) { x.fillStyle = i % 2 ? c[2] : c[1]; x.fillRect(i * 30 - 7, 350, 30, 24); }
      x.font = '900 74px Kanit, sans-serif'; x.textAlign = 'center'; x.fillStyle = '#ffffff'; x.strokeStyle = '#101820'; x.lineWidth = 12; x.lineJoin = 'round';
      x.strokeText('ตุ๊กๆ', 128, 480); x.fillText('ตุ๊กๆ', 128, 480);
      x.fillStyle = c[2]; x.fillRect(0, 560, DW, 16); x.fillStyle = c[1]; x.fillRect(0, 582, DW, 34);
    },
    wood(x, c) {
      const r = rng(11); for (let i = 0; i < 6; i++) { x.fillStyle = css(mix(parseInt(c[0].slice(1), 16), 0x2a1206, r() * 0.35)); x.fillRect(i * 43, 0, 41, DH); x.strokeStyle = 'rgba(40,16,4,.35)'; x.lineWidth = 2; for (let k = 0; k < 4; k++) { x.beginPath(); for (let j = 0; j <= 20; j++) x.lineTo(i * 43 + 6 + k * 9 + Math.sin(j * 0.6 + k + i) * 3, j * 35); x.stroke(); } }
      ['#ff4a7a', '#ffffff', '#ffd23a', '#3ac06a'].forEach((k, i) => { x.fillStyle = k; x.fillRect(0, 150 + i * 20, DW, 18); });
      const g = x.createLinearGradient(0, 520, 0, 600); g.addColorStop(0, c[1]); g.addColorStop(1, c[2]); x.fillStyle = g; x.fillRect(0, 540, DW, 40);
    },
    betta(x, c) {
      for (let j = DH / 22; j >= 0; j--) for (let i = -1; i < 9; i++) {
        const cx = (i + (j % 2 ? 0.5 : 0)) * 32, cy = j * 22, t = j / 31; x.fillStyle = css(mix(parseInt(c[1].slice(1), 16), parseInt(c[2].slice(1), 16), t)); x.beginPath(); x.arc(cx, cy, 18, 0, Math.PI); x.fill(); x.strokeStyle = c[0]; x.lineWidth = 4; x.beginPath(); x.arc(cx, cy, 18, 0, Math.PI); x.stroke();
      }
    },
    shark(x, c) {
      const g = x.createLinearGradient(0, 0, 0, DH); g.addColorStop(0, css(0x9fb4c8)); g.addColorStop(1, c[0]); x.fillStyle = g; x.fillRect(0, 0, DW, DH);
      x.fillStyle = '#8a1024'; x.beginPath(); x.moveTo(36, 176); x.quadraticCurveTo(128, 40, 220, 176); x.quadraticCurveTo(128, 236, 36, 176); x.fill();
      x.fillStyle = '#ffffff'; for (let i = 0; i < 7; i++) { const u = (i + 0.5) / 7, px = 50 + u * 156, top = 166 - Math.sin(u * Math.PI) * 58, bot = 182 + Math.sin(u * Math.PI) * 22; x.beginPath(); x.moveTo(px - 12, top); x.lineTo(px + 12, top); x.lineTo(px, top + 24); x.fill(); x.beginPath(); x.moveTo(px - 12, bot); x.lineTo(px + 12, bot); x.lineTo(px, bot - 22); x.fill(); }
      for (const s of [-1, 1]) { x.fillStyle = c[1]; x.beginPath(); x.ellipse(128 + s * 72, 262, 20, 12, s * 0.5, 0, 7); x.fill(); x.strokeStyle = c[1]; x.lineWidth = 7; for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(128 + s * 100, 330 + k * 26); x.quadraticCurveTo(128 + s * 74, 342 + k * 26, 128 + s * 70, 362 + k * 26); x.stroke(); } }
      x.strokeStyle = c[2]; x.lineWidth = 5; x.beginPath(); x.moveTo(128, 300); x.lineTo(128, 460); x.lineTo(80, 520); x.lineTo(80, 688); x.moveTo(128, 460); x.lineTo(176, 520); x.lineTo(176, 688); x.stroke();
    },
    naga(x, c) {
      for (let j = DH / 26; j >= 0; j--) for (let i = -1; i < 9; i++) { const cx = (i + (j % 2 ? 0.5 : 0)) * 32, cy = j * 26; x.fillStyle = i % 3 === 0 ? c[2] : css(mix(parseInt(c[0].slice(1), 16), parseInt(c[2].slice(1), 16), 0.35)); x.beginPath(); x.moveTo(cx, cy + 24); x.lineTo(cx + 15, cy); x.lineTo(cx, cy - 10); x.lineTo(cx - 15, cy); x.fill(); }
      x.strokeStyle = c[1]; x.lineWidth = 16; x.beginPath(); for (let j = 0; j <= 60; j++) x.lineTo(128 + Math.sin(j * 0.2) * 52, 40 + j * 11); x.stroke(); x.strokeStyle = css(0xfff2b0); x.lineWidth = 5; x.stroke();
    },
    kanok(x, c) {   // gold flame scrolls, mirrored about the centre
      x.lineCap = 'round';
      for (const s of [-1, 1]) for (let j = 0; j < 7; j++) {
        const y = 110 + j * 84, w = j < 1 ? 0.55 : 1; x.save(); x.translate(128, y); x.scale(s * w, w); x.fillStyle = c[1];
        x.beginPath(); x.moveTo(6, 30); x.bezierCurveTo(60, 34, 98, 4, 88, -46); x.bezierCurveTo(80, -14, 52, 2, 34, -6); x.bezierCurveTo(48, -22, 40, -40, 22, -38); x.bezierCurveTo(30, -22, 16, -8, 6, -4); x.fill();
        x.strokeStyle = c[2]; x.lineWidth = 4; x.beginPath(); x.moveTo(12, 20); x.bezierCurveTo(50, 22, 76, 4, 80, -24); x.stroke(); x.restore();
      }
      x.fillStyle = c[2]; for (let j = 0; j < 8; j++) { x.save(); x.translate(128, 72 + j * 84); x.rotate(Math.PI / 4); x.fillRect(-9, -9, 18, 18); x.restore(); }
    },
  };
  function drawDeck(def, w, h) {
    const c = canvas(DW, DH), x = c.getContext('2d'), col = [css(def.board), css(def.boardAccent), css(def.boardAccent2 || def.boardAccent)];
    x.fillStyle = col[0]; x.fillRect(0, 0, DW, DH);
    DECK[def.deck](x, col);
    if (!w) return c;
    const o = canvas(w, h); o.getContext('2d').drawImage(c, 0, 60, DW, DW * h / w, 0, 0, w, h); return o;
  }
  // a data URL for the shop card of a patterned board
  const chips = {};
  L.deckChip = k => (k.deck && DECK[k.deck] ? chips[k.id] || (chips[k.id] = drawDeck(k, 96, 96).toDataURL()) : null);

  const BLOOMS = [0xff4a8a, 0xffffff, 0xffd23a];
  const TRIM = {
    garland(g) {   // พวงมาลัย round the nose, with ribbons
      const geo = new THREE.IcosahedronGeometry(0.085, 0), mats = BLOOMS.map(c => solid(c, 0.8));
      for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, m = new THREE.Mesh(geo, mats[i % 3]); m.position.set(Math.cos(a) * 0.5, 0.07 + Math.sin(a) * 0.17, 1.62); g.add(m); }
      [0xff3a5a, 0x3ac06a, 0xffd23a].forEach((c, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.7), solid(c)); m.position.set((i - 1) * 0.13, 0.17, 1.24); m.rotation.y = (i - 1) * 0.16; g.add(m); });
    },
    fins(g, def) {   // a betta's flowing fins, either side of the engines
      const s = new THREE.Shape(); s.moveTo(0, 0.7); s.bezierCurveTo(0.5, 0.75, 0.95, 0.25, 1.0, -0.55); s.bezierCurveTo(0.8, -0.35, 0.72, -0.75, 0.55, -1.0); s.bezierCurveTo(0.45, -0.65, 0.3, -0.8, 0.12, -0.9); s.lineTo(0, -0.4);
      const geo = new THREE.ShapeGeometry(s, 10);
      for (const k of [-1, 1]) for (const [c, sc, z] of [[def.boardAccent, 1, 0], [def.boardAccent2 || def.flame, 0.7, 0.02]]) {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }));
        m.rotation.set(Math.PI / 2, 0, 0); m.scale.set(k * 0.72 * sc, sc, 1); m.position.set(k * 0.66, 0.12 + z, -0.95); g.add(m);
      }
    },
    sharkfin(g, def) {
      const s = new THREE.Shape(); s.moveTo(-0.38, 0); s.quadraticCurveTo(0.02, 0.32, 0.42, 0.62); s.quadraticCurveTo(0.24, 0.24, 0.36, 0); s.lineTo(-0.38, 0);
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }), solid(def.board));
      m.rotation.y = Math.PI / 2; m.position.set(-0.025, 0.13, -1.25); g.add(m);
    },
    spikes(g, def) {   // durian thorns along the rails
      const geo = new THREE.ConeGeometry(0.07, 0.2, 5), mat = solid(def.boardAccent);
      for (const k of [-1, 1]) for (let i = 0; i < 9; i++) { const z = 1.45 - i * 0.34, w = z > 0.6 ? 0.8 - (z - 0.6) * 0.34 : 0.8; const m = new THREE.Mesh(geo, mat); m.position.set(k * (w + 0.06), 0.02, z); m.rotation.z = -k * Math.PI / 2; g.add(m); }
    },
    lamps(g) {   // tuk-tuk headlamp, tail lamps and chrome rails
      const chrome = new THREE.MeshStandardMaterial({ color: 0xdfe8f0, roughness: 0.25, metalness: 0.4, emissive: 0x1a1e24 });
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.14, 18), chrome); rim.rotation.x = Math.PI / 2; rim.position.set(0, 0.24, 1.85); g.add(rim);
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 8), neon(0xfff2b8)); lens.scale.z = 0.4; lens.position.set(0, 0.24, 1.93); g.add(lens);
      for (const k of [-1, 1]) {
        const t = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.05), neon(k < 0 ? 0xff3a3a : 0xffa020)); t.position.set(k * 0.62, 0.22, -1.62); g.add(t);
        const r = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.5, 8), chrome); r.rotation.x = Math.PI / 2; r.position.set(k * 0.68, 0.24, -0.8); g.add(r);
      }
    },
    naga(g, def) {   // a crested serpent's head rising from the nose
      const gold = solid(def.boardAccent, 0.3), green = solid(def.boardAccent2 || def.board, 0.4);
      const neck = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(0, 0.1, 1.55), new V3(0, 0.2, 1.95), new V3(0, 0.5, 2.2), new V3(0, 0.78, 2.22)]), 14, 0.12, 9), green); g.add(neck);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 10), green); head.scale.set(0.85, 0.75, 1.35); head.position.set(0, 0.84, 2.36); g.add(head);
      for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.38 - i * 0.05, 6), gold); m.position.set(0, 1.08 - i * 0.12, 2.24 - i * 0.12); m.rotation.x = -0.45 - i * 0.25; g.add(m); }
      for (const k of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), neon(0xff4a3a)); e.position.set(k * 0.13, 0.9, 2.45); g.add(e); }
    },
  };

  // the picture on top of a board and what is fixed to it; `shape` is the board's outline (js/chibi.js buildBoard)
  L.deck = function (g, def, shape, toon) {
    if (def.deck && DECK[def.deck]) {
      const geo = new THREE.ShapeGeometry(shape, 20), p = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) uv.setXY(i, (0.8 - p.getX(i)) / 1.6, (p.getY(i) + 2) / 4.3);
      const map = new THREE.CanvasTexture(drawDeck(def)); map.anisotropy = 4;
      const m = new THREE.Mesh(geo, toon(0xffffff, { map, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
      m.rotation.x = Math.PI / 2; m.position.y = 0.137; m.receiveShadow = true; g.add(m);
    }
    if (def.trim && TRIM[def.trim]) TRIM[def.trim](g, def);
  };

  // ---------- outfits: which material of each Blender model is what (names as in models/*.glb, without .001 endings) ----------
  const PLAIN = { Material_1: 'shoes', Material_2: 'pants', Material_3: 'shirt', Material_7: 'accent' };
  const SKIRT = { Material_1: 'shoes', Material_3: 'shirt', Material_2: 'accent' };
  const SLOTS = {
    nova: { Material_1: 'shoes', Material_2: 'pants', Material_3: 'shirt', Material_10: 'shirt', Material_11: 'accent', Material_12: 'accent', hair: /1a795889/ },
    blaze: Object.assign({ hair: /2720efd8/ }, PLAIN), sunny: Object.assign({ hair: /8d333c31/ }, PLAIN), frost: Object.assign({ hair: /c5f31cb9/ }, PLAIN),
    leaf: Object.assign({ Material_7: 'pants', hair: /21933d7f/ }, SKIRT), ruby: Object.assign({ Material_8: 'pants', hair: /fa98c90d/ }, SKIRT),
    mira: Object.assign({ Material_9: 'accent', hair: /5afd4e7c/ }, SKIRT),
    dusk: { Suit: 'shirt', Hood: 'shirt', Pocket: 'pants', Glove: 'shoes', Strap: 'shoes', NeonPink: 'accent', NeonCyan: 'accent2', NeonCore: 'accent2', hair: /8b2cbbbb/ },
  };
  const hairCache = new WeakMap(), clothCache = {};
  // the hair's own painted light and shade, in another colour
  function dyed(map, color) {
    let by = hairCache.get(map.image); if (!by) hairCache.set(map.image, by = {});
    if (!by[color]) {
      const img = map.image, c = canvas(img.width, img.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height), p = d.data, r = color >> 16, g = color >> 8 & 255, b = color & 255; let sum = 0, n = 0;
      const lum = i => p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11;
      for (let i = 0; i < p.length; i += 64) { const l = lum(i); if (l > 12) { sum += l; n++; } }
      const mid = Math.max(20, n ? sum / n : 128);
      for (let i = 0; i < p.length; i += 4) {
        const k = lum(i) / mid, a = Math.min(1.12, 0.3 + k * 0.7), w = Math.max(0, Math.min(0.55, (k - 1.12) * 0.7));   // shade, then a white shine
        p[i] = Math.min(255, r * a) * (1 - w) + 255 * w; p[i + 1] = Math.min(255, g * a) * (1 - w) + 255 * w; p[i + 2] = Math.min(255, b * a) * (1 - w) + 255 * w;
      }
      x.putImageData(d, 0, 0); by[color] = c;
    }
    const t = new THREE.CanvasTexture(by[color]); t.flipY = map.flipY; t.encoding = map.encoding; t.wrapS = map.wrapS; t.wrapT = map.wrapT; t.anisotropy = map.anisotropy;
    return t;
  }
  function clothTexture(o) {
    const key = [o.cloth, ...o.clothColors].join();
    let c = clothCache[key];
    if (!c) { c = clothCache[key] = canvas(128, 128); const x = c.getContext('2d'), col = o.clothColors.map(css); x.fillStyle = col[0]; x.fillRect(0, 0, 128, 128); CLOTH[o.cloth](x, 128, col); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  }
  // recolour one model's materials for def.outfit (before js/chibi.js gives them their soft look)
  L.clothe = function (src, def) {
    const o = def.outfit, slots = SLOTS[def.file || def.id]; if (!o || !slots) return;
    const maps = {};   // one texture per model, so pieces of the same cloth still merge into one draw call
    src.traverse(m => {
      if (!m.isMesh || Array.isArray(m.material)) return;
      const name = m.material.name.replace(/\.\d+$/, '');
      if (slots.hair.test(name)) { if (o.hair !== undefined && m.material.map) { m.material = m.material.clone(); m.material.map = maps.hair || (maps.hair = dyed(m.material.map, o.hair)); } return; }
      const slot = slots[name], color = slot === 'accent2' ? (o.accent2 === undefined ? o.accent : o.accent2) : o[slot];
      if (!slot || color === undefined) return;
      const lit = m.material.emissive && m.material.emissive.r + m.material.emissive.g + m.material.emissive.b > 0.3;
      m.material = m.material.clone(); m.material.color.setHex(color);
      if (lit) m.material.emissive.setHex(color);
      else if (slot === 'shirt' && o.cloth) { m.material.color.setHex(0xffffff); m.material.map = maps.cloth || (maps.cloth = clothTexture(o)); m.userData.cloth = true; }
    });
  };
  const wrapCache = new WeakMap();
  // pieces with patterned cloth get texture coordinates: projected from the front, side or top, whichever each face looks to
  L.wrapCloth = function (src) {
    src.updateMatrixWorld(true);
    const s = new V3();
    src.traverse(m => {
      if (!m.isMesh || !m.userData.cloth) return;
      let g = wrapCache.get(m.geometry);
      if (!g) {
        g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        const p = g.attributes.position, uv = new Float32Array(p.count * 2), a = new V3(), b = new V3(), c = new V3(), n = new V3(), f = 2.1 * m.getWorldScale(s).y;
        for (let i = 0; i < p.count; i += 3) {
          a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
          n.copy(b).sub(a).cross(c.clone().sub(a)); const nx = Math.abs(n.x), ny = Math.abs(n.y), nz = Math.abs(n.z), top = ny > nx * 1.6 && ny > nz * 1.6, side = nx > nz;
          [a, b, c].forEach((v, j) => { uv[(i + j) * 2] = (side && !top ? v.z : v.x) * f; uv[(i + j) * 2 + 1] = (top ? v.z : v.y) * f; });
        }
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); wrapCache.set(m.geometry, g);
      }
      m.geometry = g;
    });
  };

  // ---------- accessories, fitted to each head by measuring it ----------
  // k: { hw, y(t): height from chin (0) to crown (1), top: hair top, front(y): how far hair or face reaches forward at y,
  //      ring(y): { x, z, cz } half-widths of everything above y }, all in the Head node's units
  function measure(head) {
    head.updateWorldMatrix(true, true);
    const inv = new THREE.Matrix4().copy(head.matrixWorld).invert(), m = new THREE.Matrix4(), v = new V3(), skull = new THREE.Box3(), all = [];
    const walk = o => {
      if (o.isMesh && !o.userData.acc) {
        const p = o.geometry.attributes.position, isSkull = /^(HeadSkin|Face)/i.test(o.name) || (o.parent && /^(HeadSkin|Face)/i.test(o.parent.name)); m.multiplyMatrices(inv, o.matrixWorld);
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); all.push(v.x, v.y, v.z); if (isSkull) skull.expandByPoint(v); }
      }
      o.children.forEach(walk);
    };
    walk(head);
    if (!all.length) return null;
    if (skull.isEmpty()) for (let i = 0; i < all.length; i += 3) skull.expandByPoint(v.set(all[i], all[i + 1], all[i + 2]));
    let top = -Infinity; for (let i = 1; i < all.length; i += 3) top = Math.max(top, all[i]);
    const H = skull.max.y - skull.min.y, hw = (skull.max.x - skull.min.x) / 2, cx = (skull.max.x + skull.min.x) / 2;
    return { hw, H, cx, cz: (skull.max.z + skull.min.z) / 2, top, y: t => skull.min.y + H * t,
      front(y) { let z = skull.max.z - H * 0.4; for (let i = 0; i < all.length; i += 3) if (Math.abs(all[i + 1] - y) < H * 0.05 && Math.abs(all[i] - cx) < hw * 0.55) z = Math.max(z, all[i + 2]); return z; },
      ring(y) { const b = new THREE.Box3(); for (let i = 0; i < all.length; i += 3) if (all[i + 1] >= y) b.expandByPoint(v.set(all[i], all[i + 1], all[i + 2])); if (b.isEmpty()) return { x: hw, z: hw, cx, cz: skull.getCenter(v).z };
        return { x: (b.max.x - b.min.x) / 2, z: (b.max.z - b.min.z) / 2, cx: (b.max.x + b.min.x) / 2, cz: (b.max.z + b.min.z) / 2 }; } };
  }
  const put = (g, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = true; m.userData.acc = true; g.add(m); return m; };
  // a dome over the hair down to height y, wide enough that no hair pokes through
  function dome(g, k, y, mat, grow = 1.05, lift = 1.04) {
    const r = k.ring(y), h = (k.top - y) * lift * 1.18;
    const m = put(g, new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat, r.cx, y, r.cz); m.scale.set(r.x * grow, h, r.z * grow);
    return { r, h, top: y + h };
  }
  const brim = (g, r, y, mat, grow, thick) => { const m = put(g, new THREE.CylinderGeometry(1, 1, 1, 32), mat, r.cx, y, r.cz); m.scale.set(r.x * grow, thick, r.z * grow); return m; };
  const ACC = {
    bow(g, k, o) {
      const y = k.y(0.93), r = k.ring(y), s = k.hw * 0.34, mat = solid(o.accColor);
      const b = new THREE.Group(); b.position.set(r.cx + r.x * 0.5, y + (k.top - y) * 0.6, r.cz + r.z * 0.66); b.rotation.set(-0.25, 0.4, -0.2); g.add(b);
      for (const d of [-1, 1]) {
        const m = put(b, new THREE.SphereGeometry(s, 16, 10), mat, d * s * 0.95, s * 0.18); m.scale.set(1, 0.72, 0.4); m.rotation.z = d * 0.32;
        const t = put(b, new THREE.SphereGeometry(s * 0.6, 12, 8), mat, d * s * 0.3, -s * 0.5, -s * 0.1); t.scale.set(0.42, 1, 0.25); t.rotation.z = d * 0.4;
      }
      put(b, new THREE.SphereGeometry(s * 0.36, 12, 8), solid(o.accColor2), 0, 0, s * 0.15);
    },
    visor(g, k, o) {   // a glowing see-through band over the eyes
      const y = k.y(0.5), z = k.front(y), R = k.hw * 1.05;
      const m = put(g, new THREE.CylinderGeometry(R, R, k.H * 0.2, 28, 1, true, -1.05, 2.1), new THREE.MeshBasicMaterial({ color: o.accColor, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }), k.cx, y, z + 0.02 * k.H - R * 0.97); m.castShadow = false;
      for (const d of [-1, 1]) put(g, new THREE.TorusGeometry(R, k.H * 0.014, 6, 28, 2.1), neon(o.accColor2), k.cx, y + d * k.H * 0.1, z + 0.02 * k.H - R * 0.97).rotation.set(Math.PI / 2, 0, Math.PI / 2 - 1.05);
    },
    shades(g, k, o, up = 0.78) {   // sunglasses (or swimming goggles) pushed up on the fringe
      const y = k.y(up), z = k.front(y) + k.H * 0.03, s = k.hw * 0.4;
      for (const d of [-1, 1]) {
        const lens = put(g, new THREE.SphereGeometry(s, 18, 10), new THREE.MeshStandardMaterial({ color: o.accColor, roughness: 0.15, metalness: 0.2, emissive: new THREE.Color(o.accColor).multiplyScalar(0.25) }), k.cx + d * s * 1.08, y, z); lens.scale.set(1, 0.74, 0.28); lens.rotation.set(-0.25, d * 0.28, 0);
        const rim = put(g, new THREE.TorusGeometry(s, s * 0.13, 8, 22), solid(o.accColor2, 0.35), k.cx + d * s * 1.08, y, z); rim.scale.y = 0.74; rim.rotation.set(-0.25, d * 0.28, 0);
      }
      put(g, new THREE.BoxGeometry(s * 0.4, s * 0.16, s * 0.2), solid(o.accColor2, 0.35), k.cx, y, z);
    },
    goggles(g, k, o) {
      ACC.shades(g, k, o); const y = k.y(0.78), r = k.ring(y), m = put(g, new THREE.TorusGeometry(1, 0.045, 6, 40), solid(o.accColor2), r.cx, y, r.cz); m.rotation.x = Math.PI / 2; m.scale.set(r.x * 0.98, r.z * 0.98, 1.6 * k.H);
    },
    beanie(g, k, o) {
      const y = k.y(0.82), d = dome(g, k, y, solid(o.accColor, 0.9)), b = put(g, new THREE.TorusGeometry(1, 0.11, 10, 36), solid(o.accColor2, 0.95), d.r.cx, y, d.r.cz); b.rotation.x = Math.PI / 2; b.scale.set(d.r.x * 1.03, d.r.z * 1.03, k.hw * 1.15);
      put(g, new THREE.IcosahedronGeometry(k.hw * 0.26, 1), solid(o.accColor2, 1), d.r.cx, d.top + k.hw * 0.14, d.r.cz);
    },
    cap(g, k, o) {
      const y = k.y(0.84), d = dome(g, k, y, solid(o.accColor, 0.75)), p = brim(g, d.r, y + k.H * 0.02, solid(o.accColor2, 0.7), 0.9, k.H * 0.045); p.position.z = d.r.cz + d.r.z * 0.95; p.rotation.x = 0.16;
      put(g, new THREE.SphereGeometry(k.hw * 0.08, 10, 6), solid(o.accColor2), d.r.cx, d.top, d.r.cz);
    },
    strawhat(g, k, o) {
      const y = k.y(0.86), d = dome(g, k, y, solid(o.accColor, 0.95), 1.13, 1.1); const b = put(g, new THREE.ConeGeometry(1, 1, 36, 1, true), solid(o.accColor, 0.95), d.r.cx, y - k.H * 0.01, d.r.cz); b.scale.set(d.r.x * 1.75, k.H * 0.2, d.r.z * 1.75);
      const t = put(g, new THREE.CylinderGeometry(1, 1.02, 1, 32, 1, true), solid(o.accColor2), d.r.cx, y + k.H * 0.09, d.r.cz); t.scale.set(d.r.x * 1.14, k.H * 0.09, d.r.z * 1.14);
    },
    witchhat(g, k, o) {
      const y = k.y(0.86), d = dome(g, k, y, solid(o.accColor, 0.8)); brim(g, d.r, y, solid(o.accColor, 0.8), 1.65, k.H * 0.03);
      const t = put(g, new THREE.CylinderGeometry(1, 1.02, 1, 32, 1, true), solid(o.accColor2, 0.4), d.r.cx, y + k.H * 0.07, d.r.cz); t.scale.set(d.r.x * 1.07, k.H * 0.1, d.r.z * 1.07);
      const c = put(g, new THREE.ConeGeometry(0.82, 1, 24), solid(o.accColor, 0.8), d.r.cx, y + d.h * 0.45 + k.H * 0.45, d.r.cz - d.r.z * 0.12); c.scale.set(d.r.x, k.H * 0.95, d.r.z); c.rotation.x = -0.16;
    },
    pirate(g, k, o) {
      const y = k.y(0.86), d = dome(g, k, y, solid(o.accColor, 0.8)); const s = new THREE.Shape(); s.moveTo(-1.55, 0.1); s.quadraticCurveTo(-0.9, 0.35, -0.55, 0.85); s.quadraticCurveTo(0, 1.25, 0.55, 0.85); s.quadraticCurveTo(0.9, 0.35, 1.55, 0.1); s.quadraticCurveTo(0, -0.28, -1.55, 0.1);
      for (const [sc, c, dz] of [[1.07, o.accColor2, 0], [1, o.accColor, 0.03 * k.H]]) { const m = put(g, new THREE.ExtrudeGeometry(s, { depth: k.H * 0.03, bevelEnabled: false }), solid(c, 0.7), d.r.cx, y + (sc > 1 ? -0.03 : 0) * k.H, d.r.cz + d.r.z * 1.0 + dz); m.scale.set(d.r.x * sc, d.h * 0.92 * sc, 1); m.rotation.x = -0.1; }
      const e = put(g, new THREE.SphereGeometry(k.hw * 0.16, 12, 8), solid(o.accColor2, 0.3), d.r.cx, y + d.h * 0.48, d.r.cz + d.r.z * 1.0 + k.H * 0.02); e.scale.z = 0.5;
    },
    crown(g, k, o) {
      const gold = new THREE.MeshStandardMaterial({ color: o.accColor, roughness: 0.25, metalness: 0.25, emissive: new THREE.Color(o.accColor).multiplyScalar(0.22), side: THREE.DoubleSide });
      const y = k.y(0.98), r = k.ring(y), R = Math.min(r.x, k.hw * 0.95) * 0.8, y0 = Math.max(y, k.top - k.H * 0.16);
      put(g, new THREE.CylinderGeometry(R * 1.06, R, k.H * 0.12, 28, 1, true), gold, r.cx, y0, r.cz);
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, x = r.cx + Math.sin(a) * R * 1.06, z = r.cz + Math.cos(a) * R * 1.06; put(g, new THREE.ConeGeometry(R * 0.24, k.H * 0.2, 4), gold, x, y0 + k.H * 0.14, z); put(g, new THREE.SphereGeometry(R * 0.11, 8, 6), solid(o.accColor2, 0.2), x, y0, z); }
    },
    flowers(g, k, o) {   // a wreath of blossoms round the hair
      const y = k.y(0.88), r = k.ring(y), geo = new THREE.SphereGeometry(k.hw * 0.13, 8, 6), petal = solid(o.accColor, 0.8), heart = solid(o.accColor2, 0.6), leaf = solid(0x3a9a4a, 0.9);
      for (let i = 0; i < 11; i++) {
        const a = i / 11 * Math.PI * 2, f = new THREE.Group(); f.position.set(r.cx + Math.sin(a) * r.x * 0.98, y + k.H * 0.02 * Math.cos(a * 3), r.cz + Math.cos(a) * r.z * 0.98); f.rotation.y = a; f.scale.setScalar(i % 2 ? 0.75 : 1.1); g.add(f);
        for (let j = 0; j < 5; j++) { const b = j / 5 * Math.PI * 2, m = put(f, geo, petal, Math.cos(b) * k.hw * 0.15, Math.sin(b) * k.hw * 0.15, 0); m.scale.z = 0.5; }
        put(f, geo, heart, 0, 0, k.hw * 0.05).scale.setScalar(0.6); put(f, geo, leaf, k.hw * 0.22, -k.hw * 0.12, -k.hw * 0.05).scale.set(1.3, 0.6, 0.4);
      }
    },
    halo(g, k, o) {
      const r = k.ring(k.y(0.95)); const m = put(g, new THREE.TorusGeometry(k.hw * 0.72, k.hw * 0.065, 10, 40), neon(o.accColor), r.cx, k.top + k.H * 0.12, r.cz); m.rotation.x = Math.PI / 2 - 0.12; m.castShadow = false;
    },
  };
  L.accessorize = function (head, def) {
    const o = def.outfit; if (!o || !o.acc || !ACC[o.acc]) return;
    const k = measure(head); if (!k) return;
    const g = new THREE.Group(); g.name = 'Accessory'; ACC[o.acc](g, k, o);
    g.updateMatrixWorld(true);   // pieces built in groups move up to one parent, so js/optimize.js can merge them
    const parts = []; g.traverse(m => { if (m.isMesh) parts.push(m); });
    parts.forEach(m => g.attach(m)); g.children.slice().forEach(c => { if (!c.isMesh) g.remove(c); });
    head.add(g);
  };
})();
