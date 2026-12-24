// Chibi 3D riders (anime figure style: big glossy hair, large painted anime eyes, slim 2.5-head body, soft shading) on jet surfboards
(function () {
  const PB = window.PB = window.PB || {};
  const V3 = THREE.Vector3;

  // lashes: winged upper lashes (girls); mark: cheek sticker
  PB.CHARACTERS = [
    { id: 'nova', art: 'icons/art/nova.webp', artFace: [300, 210, 300], bangs: 'blunt', ult: 'thruster', name: 'Nova', title: 'ไอดอลไซเบอร์', skin: 0xffeee6, hair: 0x9cd2ff, hairTip: 0xd8b8ff, eyes: 0x8a4dff, lashes: true,
      style: 'braids', acc: 'catears', shirt: 0xe0207a, pants: 0x2a1730, shoes: 0xe6ecf5, accent: 0x22ffd2,
      board: 0x1b2730, boardAccent: 0x22ffcc, flame: 0x66ffee, stats: { speed: 4, accel: 3, handling: 4 } },
    // Blaze and Sunny swapped models: Blaze wears models/sunny.glb and Sunny models/blaze.glb
    { id: 'blaze', file: 'sunny', art: 'icons/art/blaze.webp', artFace: [300, 210, 300], bangs: 'spiky', ult: 'flame', name: 'Blaze', title: 'นักซิ่งเปลวไฟ', skin: 0xffeadc, hair: 0xff6a1a, eyes: 0xff7a1a,
      style: 'spiky', acc: 'none', shirt: 0xffffff, pants: 0x2b3f8c, shoes: 0x222222, accent: 0xe02020,
      board: 0xd23a2a, boardAccent: 0xffd23a, flame: 0xff9a2a, stats: { speed: 5, accel: 3, handling: 2 } },
    { id: 'frost', art: 'icons/art/frost.webp', artFace: [300, 210, 300], bangs: 'parted', ult: 'ice', name: 'Frost', title: 'อัศวินน้ำแข็ง', skin: 0xfff0e6, hair: 0xe8eef5, eyes: 0x3aa0ff,
      style: 'short', acc: 'none', shirt: 0xfff2a8, pants: 0xf5f5f5, shoes: 0x3aa0ff, accent: 0xffd23a,
      board: 0xbfe8ff, boardAccent: 0x3aa0ff, flame: 0x9ad8ff, stats: { speed: 3, accel: 4, handling: 4 } },
    { id: 'leaf', art: 'icons/art/leaf.webp', artFace: [300, 210, 300], bangs: 'side', ult: 'glide', name: 'Leaf', title: 'ภูตแห่งป่า', skin: 0xffeee2, hair: 0x8fd14f, eyes: 0x3fbf5a, lashes: true,
      style: 'long', acc: 'none', skirt: true, shirt: 0xf2e3b0, pants: 0x5c7a3a, shoes: 0x8a6a3a, accent: 0xd6ff5a,
      board: 0x2f8f4f, boardAccent: 0xd6ff5a, flame: 0xb8ff6a, stats: { speed: 3, accel: 5, handling: 3 } },
    { id: 'ruby', art: 'icons/art/ruby.webp', artFace: [300, 210, 300], bangs: 'soft', ult: 'lightning', name: 'Ruby', title: 'จอมเวทแดง', skin: 0xffeadc, hair: 0xd92a2a, eyes: 0x2aa04a, lashes: true,
      style: 'ponytail', acc: 'none', skirt: true, shirt: 0xa01818, pants: 0x5a1010, shoes: 0x3a1a10, accent: 0xffc04a,
      board: 0x8a1a2a, boardAccent: 0xffc04a, flame: 0xff5a3a, stats: { speed: 4, accel: 4, handling: 3 } },
    // Neon (was "Dusk"): the id stays 'dusk' so saved progress and online play keep working; his model is models/dusk.glb
    { id: 'dusk', scale: 1.25, art: 'icons/art/dusk.webp', artFace: [300, 210, 300], bangs: 'swept', ult: 'veil', name: 'Neon', title: 'เงานีออน', skin: 0xfedbc3, hair: 0x1a1a24, eyes: 0xb060ff,
      style: 'spiky', acc: 'horns', wings: true, shirt: 0x14141f, pants: 0x0c0c14, shoes: 0x1a1a26, accent: 0xff2bd6,
      // black cyber-surfer look: magenta and cyan neon on black, pink-violet jets
      board: 0x0c0c14, boardAccent: 0xff2bd6, boardAccent2: 0x22e6ff, flame: 0xc04dff, neonGlow: 1.6, stats: { speed: 5, accel: 2, handling: 3 } },
    // Mira (was "Sky"): the id stays 'sky' so saved progress and online play keep working; her model is models/mira.glb
    { id: 'sky', file: 'mira', art: 'icons/art/mira.webp', artFace: [300, 210, 300], bangs: 'wispy', ult: 'storm', name: 'Mira', title: 'ดีเจสายลม', skin: 0xfff4f0, hair: 0x6fe0f2, eyes: 0x2a7aff, lashes: true, mark: 'heart',
      style: 'lowtails', acc: 'headphones', skirt: true, shirt: 0xf26a8a, pants: 0xf26a8a, shoes: 0x2a4aaa, accent: 0xffffff,
      // black board with a cyan centre stripe, pink side stripes and rim, blue-pink jets (as in her artwork)
      board: 0x0c0c14, boardAccent: 0x22e6ff, boardAccent2: 0xff4fc8, flame: 0x8a9cff, stats: { speed: 3, accel: 3, handling: 5 } },
    { id: 'sunny', file: 'blaze', art: 'icons/art/sunny.webp', artFace: [300, 210, 300], bangs: 'sweptL', ult: 'radiant', name: 'Sunny', title: 'เด็กหนุ่มสดใส', skin: 0xffeadc, hair: 0xffd66a, eyes: 0xf0b030,
      style: 'short', acc: 'ahoge', shirt: 0xf0f0f0, pants: 0x6a4a2a, shoes: 0x3a2a1a, accent: 0x3a8aff,
      board: 0xffa83a, boardAccent: 0xffffff, flame: 0xffe06a, stats: { speed: 4, accel: 4, handling: 3 } },
  ];

  let gradMap = null;
  function grad() {
    if (!gradMap) {
      gradMap = new THREE.DataTexture(new Uint8Array([110, 180, 235, 255]), 4, 1, THREE.RedFormat);
      gradMap.minFilter = gradMap.magFilter = THREE.NearestFilter;
      gradMap.needsUpdate = true;
    }
    return gradMap;
  }
  const toon = (color, extra) => new THREE.MeshToonMaterial(Object.assign({ color, gradientMap: grad() }, extra || {}));
  const basic = (color, extra) => new THREE.MeshBasicMaterial(Object.assign({ color }, extra || {}));
  const glow = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacity == null ? 0.9 : opacity,
    blending: THREE.AdditiveBlending, depthWrite: false });
  PB.toon = toon; PB.glow = glow;
  // riders: smooth, slightly glossy shading (like a painted vinyl figure); a little self-light keeps them readable at night
  const soft = (color, rough, extra) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough == null ? 0.6 : rough, metalness: 0,
    emissive: new THREE.Color(color).multiplyScalar(0.07) }, extra || {}));

  function mesh(geo, mat, x, y, z, parent, shadow) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (shadow !== false) m.castShadow = true;
    if (parent) parent.add(m);
    return m;
  }
  const sphere = (r, w, h) => new THREE.SphereGeometry(r, w || 20, h || 14);
  const capsule = (r, len) => new THREE.CapsuleGeometry(r, len, 6, 14);
  // smooth surface of revolution through [r, y] control points (a Catmull-Rom curve, so no creases between them)
  const lathe = (pts, n, segs) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(n || 32), segs || 32);
  // capsule that narrows from radius r0 at its top (y = 0) to r1 at its bottom (y = -len), with round ends
  function taper(r0, r1, len) {
    const pts = [];
    for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(1e-3, r0 * Math.sin(a)), r0 * Math.cos(a))); }
    for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 + i / 8 * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(1e-3, r1 * Math.sin(a)), -len + r1 * Math.cos(a))); }
    return new THREE.LatheGeometry(pts, 28);
  }
  // Smooth shapes from a signed distance function: sdf(x, y, z) < 0 inside. The box is sampled on a grid of `cell`
  // and turned into a surface with naive surface nets (one vertex per cell the surface passes through, quads across
  // every grid edge it crosses); normals come from the field's gradient, so blended joins shade without creases.
  function sdfMesh(sdf, min, max, cell) {
    const nx = Math.ceil((max[0] - min[0]) / cell), ny = Math.ceil((max[1] - min[1]) / cell), nz = Math.ceil((max[2] - min[2]) / cell);
    const P = (i, j, k) => (k * (ny + 1) + j) * (nx + 1) + i;
    const f = new Float32Array((nx + 1) * (ny + 1) * (nz + 1));
    for (let k = 0; k <= nz; k++) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++)
      f[P(i, j, k)] = sdf(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
    const C = (i, j, k) => (k * ny + j) * nx + i, vid = new Int32Array(nx * ny * nz).fill(-1), pos = [];
    const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
    const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    const v = new Float32Array(8);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      let inside = 0;
      for (let c = 0; c < 8; c++) { v[c] = f[P(i + corners[c][0], j + corners[c][1], k + corners[c][2])]; if (v[c] < 0) inside++; }
      if (inside === 0 || inside === 8) continue;
      let sx = 0, sy = 0, sz = 0, m = 0;
      for (const [a, b] of edges) {
        if ((v[a] < 0) === (v[b] < 0)) continue;
        const t = v[a] / (v[a] - v[b]), A = corners[a], B = corners[b];
        sx += A[0] + (B[0] - A[0]) * t; sy += A[1] + (B[1] - A[1]) * t; sz += A[2] + (B[2] - A[2]) * t; m++;
      }
      vid[C(i, j, k)] = pos.length / 3;
      pos.push(min[0] + (i + sx / m) * cell, min[1] + (j + sy / m) * cell, min[2] + (k + sz / m) * cell);
    }
    const idx = [];
    const quad = (a, b, c, d) => { if (a >= 0 && b >= 0 && c >= 0 && d >= 0) idx.push(a, b, c, a, c, d); };
    for (let k = 1; k < nz; k++) for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) {   // grid edges along x
      if ((f[P(i, j, k)] < 0) === (f[P(i + 1, j, k)] < 0)) continue;
      quad(vid[C(i, j - 1, k - 1)], vid[C(i, j, k - 1)], vid[C(i, j, k)], vid[C(i, j - 1, k)]);
    }
    for (let k = 1; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 1; i < nx; i++) {   // along y
      if ((f[P(i, j, k)] < 0) === (f[P(i, j + 1, k)] < 0)) continue;
      quad(vid[C(i - 1, j, k - 1)], vid[C(i - 1, j, k)], vid[C(i, j, k)], vid[C(i, j, k - 1)]);
    }
    for (let k = 0; k < nz; k++) for (let j = 1; j < ny; j++) for (let i = 1; i < nx; i++) {   // along z
      if ((f[P(i, j, k)] < 0) === (f[P(i, j, k + 1)] < 0)) continue;
      quad(vid[C(i - 1, j - 1, k)], vid[C(i, j - 1, k)], vid[C(i, j, k)], vid[C(i - 1, j, k)]);
    }
    const nrm = new Float32Array(pos.length), e = cell * 0.5;
    for (let q = 0; q < pos.length; q += 3) {
      const x = pos[q], y = pos[q + 1], z = pos[q + 2];
      const gx = sdf(x + e, y, z) - sdf(x - e, y, z), gy = sdf(x, y + e, z) - sdf(x, y - e, z), gz = sdf(x, y, z + e) - sdf(x, y, z - e);
      const l = Math.hypot(gx, gy, gz) || 1;
      nrm[q] = gx / l; nrm[q + 1] = gy / l; nrm[q + 2] = gz / l;
    }
    // wind every triangle to face out along the field's gradient
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
      const wx = pos[c] - pos[a], wy = pos[c + 1] - pos[a + 1], wz = pos[c + 2] - pos[a + 2];
      const fx = uy * wz - uz * wy, fy = uz * wx - ux * wz, fz = ux * wy - uy * wx;
      if (fx * (nrm[a] + nrm[b] + nrm[c]) + fy * (nrm[a + 1] + nrm[b + 1] + nrm[c + 1]) + fz * (nrm[a + 2] + nrm[b + 2] + nrm[c + 2]) < 0) {
        const tmp = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = tmp;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    g.setIndex(idx);
    return g;
  }
  // distance helpers for sdfMesh shapes
  function sdCapsule(x, y, z, a, b, r) {   // segment a-b with radius r, or [ra, rb] for a round cone
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
    const h = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
    const rr = Array.isArray(r) ? r[0] + (r[1] - r[0]) * h : r;
    return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - rr;
  }
  function smin(a, b, k) { const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (b - a) / k)); return b + (a - b) * h - k * h * (1 - h); }
  // point a mesh's +Y axis along dir
  function aim(m, dir) { m.quaternion.setFromUnitVectors(new V3(0, 1, 0), dir.clone().normalize()); }

  // Teardrop hair strand: round top, pointed tip at -Y (fresh geometry each call so disposal stays simple)
  const strandGeo = () => new THREE.LatheGeometry([
    new THREE.Vector2(0, -1), new THREE.Vector2(0.28, -0.55), new THREE.Vector2(0.48, -0.1),
    new THREE.Vector2(0.52, 0.3), new THREE.Vector2(0.38, 0.7), new THREE.Vector2(0, 0.9)], 14);

  // Hair shell: a thick, rounded slab (outer surface, inner surface and a rim joining them) cut along a curved hairline.
  // Polar reach by direction: ~2.4 rad at the back (nape), ~1.7 over the ears, 1.0 at the front, with a soft wave along
  // the back and sides so the edge reads as locks rather than the rim of a bowl. Unit size; the mesh scale sets the radii.
  function hairShellGeo() {
    const W = 72, H = 22, THICK = 0.1;
    const pos = [], idx = [];
    const dir = (t, az) => [Math.sin(t) * Math.sin(az), Math.cos(t), -Math.sin(t) * Math.cos(az)];
    for (const inner of [false, true]) {          // outer then inner surface
      for (let r = 0; r <= H; r++) for (let a = 0; a < W; a++) {
        const az = -Math.PI + (a / W) * Math.PI * 2;   // 0 at the back, +-PI at the front
        const c = Math.cos(Math.abs(az) / 2), back = c * c;
        const k = inner ? 1 - THICK * (0.2 + 0.8 * back) : 1;   // thick at the back and sides, thin at the front so no brim shows over the fringe
        const reach = 1.0 + 1.42 * back + 0.09 * Math.sin(az * 11) * back;
        const t = (r / H) * reach * (k < 1 ? 0.985 : 1);   // inner edge tucks in a hair above the outer one
        const d = dir(t, az);
        pos.push(d[0] * k, d[1] * k, d[2] * k);
      }
    }
    const O = 0, I = (H + 1) * W, v = (base, r, a) => base + r * W + ((a + W) % W);
    for (let r = 0; r < H; r++) for (let a = 0; a < W; a++) {
      idx.push(v(O, r, a), v(O, r + 1, a), v(O, r, a + 1), v(O, r, a + 1), v(O, r + 1, a), v(O, r + 1, a + 1));   // outer, facing out
      idx.push(v(I, r, a), v(I, r, a + 1), v(I, r + 1, a), v(I, r, a + 1), v(I, r + 1, a + 1), v(I, r + 1, a));   // inner, facing in
    }
    for (let a = 0; a < W; a++) {   // rim along the hairline: this is what shows the hair's thickness
      idx.push(v(O, H, a), v(I, H, a), v(O, H, a + 1), v(O, H, a + 1), v(I, H, a), v(I, H, a + 1));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const n = g.attributes.normal;   // the crown is W copies of one point: give them the straight-up normal
    for (let a = 0; a < W; a++) { n.setXYZ(a, 0, 1, 0); n.setXYZ(I + a, 0, -1, 0); }
    return g;
  }

  // ---------- painted face (eyes, lashes, blush, mouth) on a sphere patch over the head ----------
  const FACE = { phiStart: Math.PI / 2 - 1.05, phiLen: 2.1, thetaStart: 1.0, thetaLen: 1.55 };   // reaches down to the chin
  function ellipse(x, cx, cy, rx, ry) { x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); }
  // One anime face for every racer (code-built heads and Blender "Face" layers alike): big glossy eyes with a thick lash
  // line and a flick at the outer corner, tapered brows, a small smile, blush with hatch strokes.
  // expression: true for a blink, 'wink' for a one-eyed smile, otherwise neutral.
  // G holds where things go on the canvas, in pixels: eye(s) -> {cx, cy, rx, ry}, brow(s) -> [x0, y0, xm, ym, x1, y1],
  // blush(s) -> [x, y], mouth -> [x, y, halfWidth], nose -> [x, y] or null, browColor. s = -1 is the character's right (screen left).
  function drawAnimeFace(x, def, expression, G) {
    const ec = new THREE.Color(def.eyes), hex = col => '#' + col.getHexString();
    const deep = hex(ec.clone().multiplyScalar(0.28)), mid = hex(ec.clone().multiplyScalar(0.75)), light = hex(ec.clone().lerp(new THREE.Color(1, 1, 1), 0.35));
    const lash = '#3a1e16';
    x.lineCap = 'round'; x.lineJoin = 'round';
    for (const s of [-1, 1]) {
      const { cx, cy, rx, ry } = G.eye(s);
      if (expression === 'wink' && s < 0) {
        x.strokeStyle = lash; x.lineWidth = ry * 0.18;
        x.beginPath(); x.moveTo(cx - rx, cy + ry * 0.24);
        x.quadraticCurveTo(cx, cy - ry * 0.58, cx + rx, cy + ry * 0.14); x.stroke();
      } else if (expression === true) {
        // lids shut: a soft downward curve with lashes along it and the flick at the outer corner
        x.strokeStyle = lash; x.lineWidth = ry * 0.16;
        x.beginPath(); x.ellipse(cx, cy + ry * 0.05, rx * 1.02, ry * 0.42, 0, Math.PI * 0.08, Math.PI * 0.92); x.stroke();
        x.lineWidth = ry * 0.1;
        x.beginPath(); x.moveTo(cx + s * rx * 0.98, cy + ry * 0.1); x.lineTo(cx + s * rx * 1.22, cy - ry * 0.12); x.stroke();
      } else {
        x.save();
        x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); x.clip();
        x.fillStyle = '#fffaf6'; x.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);   // white of the eye
        // iris: dark at the top, glowing lighter toward the bottom, with soft rings
        const ix = cx - s * rx * 0.04, iy = cy + ry * 0.1, irx = rx * 0.84, iry = ry * 0.9;
        const g = x.createLinearGradient(0, iy - iry, 0, iy + iry);
        g.addColorStop(0, deep); g.addColorStop(0.45, mid); g.addColorStop(1, light);
        x.fillStyle = g; x.beginPath(); x.ellipse(ix, iy, irx, iry, 0, 0, Math.PI * 2); x.fill();
        x.globalAlpha = 0.35; x.fillStyle = light; x.beginPath(); x.ellipse(ix, iy + iry * 0.45, irx * 0.62, iry * 0.4, 0, 0, Math.PI * 2); x.fill();
        x.globalAlpha = 1; x.fillStyle = deep; x.beginPath(); x.ellipse(ix, iy + iry * 0.02, irx * 0.42, iry * 0.48, 0, 0, Math.PI * 2); x.fill();
        x.strokeStyle = deep; x.lineWidth = rx * 0.06; x.beginPath(); x.ellipse(ix, iy, irx, iry, 0, 0, Math.PI * 2); x.stroke();
        // the upper lid casts a soft shadow over the top of the eye
        const sh = x.createLinearGradient(0, cy - ry, 0, cy - ry * 0.35);
        sh.addColorStop(0, 'rgba(90,40,30,0.55)'); sh.addColorStop(1, 'rgba(90,40,30,0)');
        x.fillStyle = sh; x.fillRect(cx - rx, cy - ry, rx * 2, ry * 0.7);
        // highlights: a big one up-left, a small one low-right
        x.fillStyle = '#ffffff';
        x.beginPath(); x.ellipse(ix - irx * 0.3, iy - iry * 0.42, irx * 0.24, iry * 0.22, 0, 0, Math.PI * 2); x.fill();
        x.beginPath(); x.ellipse(ix + irx * 0.32, iy + iry * 0.38, irx * 0.1, iry * 0.09, 0, 0, Math.PI * 2); x.fill();
        x.restore();
        // thick upper lash line with a flick at the outer corner, thin lower lash
        x.strokeStyle = lash; x.lineWidth = ry * 0.2;
        x.beginPath(); x.ellipse(cx, cy + ry * 0.04, rx * 1.04, ry * 1.0, 0, Math.PI * 1.1, Math.PI * 1.9); x.stroke();
        x.fillStyle = lash;
        x.beginPath(); x.moveTo(cx + s * rx * 0.86, cy - ry * 0.62); x.lineTo(cx + s * rx * 1.3, cy - ry * 0.48);
        x.lineTo(cx + s * rx * 1.02, cy - ry * 0.2); x.closePath(); x.fill();
        x.lineWidth = ry * 0.05; x.globalAlpha = 0.7;
        x.beginPath(); x.ellipse(cx, cy, rx * 0.96, ry * 0.97, 0, Math.PI * (s < 0 ? 0.55 : 0.08), Math.PI * (s < 0 ? 0.92 : 0.45)); x.stroke();
        x.globalAlpha = 1;
      }
      // brows: tapered arcs
      const [bx0, by0, bxm, bym, bx1, by1] = G.brow(s);
      x.strokeStyle = G.browColor; x.lineWidth = ry * 0.13;
      x.beginPath(); x.moveTo(bx0, by0); x.quadraticCurveTo(bxm, bym, bx1, by1); x.stroke();
      // blush with two little hatch strokes
      const [hx, hy] = G.blush(s);
      const bl = x.createRadialGradient(hx, hy, 0, hx, hy, rx * 0.8);
      bl.addColorStop(0, 'rgba(255,120,130,0.45)'); bl.addColorStop(1, 'rgba(255,120,130,0)');
      x.fillStyle = bl; x.beginPath(); x.ellipse(hx, hy, rx * 0.8, ry * 0.4, 0, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(220,90,100,0.75)'; x.lineWidth = rx * 0.06;
      for (const d of [-0.18, 0.12]) { x.beginPath(); x.moveTo(hx + rx * d - rx * 0.05, hy + ry * 0.1); x.lineTo(hx + rx * d + rx * 0.08, hy - ry * 0.1); x.stroke(); }
    }
    if (G.nose) { x.fillStyle = 'rgba(200,120,110,0.5)'; x.beginPath(); x.ellipse(G.nose[0], G.nose[1], G.mouth[2] * 0.14, G.mouth[2] * 0.1, 0, 0, Math.PI * 2); x.fill(); }
    // small smile
    const [mx, my, mw] = G.mouth;
    x.strokeStyle = '#5a2a20'; x.lineWidth = mw * 0.12;
    x.beginPath(); x.moveTo(mx - mw, my - mw * 0.12); x.quadraticCurveTo(mx, my + mw * 0.42, mx + mw, my - mw * 0.12);
    if (expression === 'wink') {
      x.bezierCurveTo(mx + mw * 0.7, my + mw * 1.4, mx - mw * 0.7, my + mw * 1.4, mx - mw, my - mw * 0.12);
      x.fillStyle = '#f5758c'; x.fill();
    }
    x.stroke();
  }

  // code-built heads: the face is painted on a sphere patch (FACE) over the front of the head, 512 px across;
  // 1 px = the same angle both ways, so the patch is 378 px tall. Proportions follow Blaze's sculpted head.
  function faceTexture(def, expression) {
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * FACE.thetaLen / FACE.phiLen);
    const x = c.getContext('2d');
    const C = 256, ry = 58;
    drawAnimeFace(x, def, expression, {
      eye: s => ({ cx: C + s * 100, cy: 186, rx: 50, ry }),
      brow: s => [C + s * 48, 108, C + s * 96, 94, C + s * 146, 112],
      blush: s => [C + s * 148, 268],
      mouth: [C, 304, 24],
      nose: [C, 256],
      browColor: '#' + new THREE.Color(def.hair).multiplyScalar(0.5).getHexString(),
    });
    if (def.mark === 'heart') {   // Mira's cheek sticker
      x.fillStyle = '#e8304a';
      const hx = C + 158, hy = 262;
      x.beginPath(); x.moveTo(hx, hy + 12);
      x.bezierCurveTo(hx - 16, hy, hx - 10, hy - 12, hx, hy - 4);
      x.bezierCurveTo(hx + 10, hy - 12, hx + 16, hy, hx, hy + 12); x.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    return t;
  }

  // ---------- head ----------
  const HEAD_R = 0.9;
  // Fringe cuts. shell: [from, to, edge] = fringe pieces across the face (radians either side of front) and how low they reach;
  // locks: [angle, length, width, tip tilt, elevation?]. Edge ~1.2 sits on the brows, ~1.28 is a heavy straight cut.
  const BANGS = {
    soft: { shell: [[-1.2, 1.2, 1.2]],   // a few broad rounded locks
      locks: [[-0.95, 0.24, 0.44, 0.2], [-0.48, 0.27, 0.44, 0.08], [0, 0.22, 0.44, 0], [0.48, 0.27, 0.44, -0.08], [0.95, 0.24, 0.44, -0.2]] },
    blunt: { shell: [[-1.25, 1.25, 1.27]],   // straight "hime" cut
      locks: [[-1.05, 0.34, 0.36, 0.05], [1.05, 0.34, 0.36, -0.05]] },
    parted: { shell: [[-1.2, -0.32, 0.98], [0.32, 1.2, 0.98]],   // centre parting: forehead shows, curtains swept out to the sides
      locks: [[-0.42, 0.34, 0.4, 0.6, 0.5], [-0.85, 0.36, 0.42, 0.35, 0.45], [0.42, 0.34, 0.4, -0.6, 0.5], [0.85, 0.36, 0.42, -0.35, 0.45]] },
    side: { shell: [[-1.2, -0.15, 0.92], [-0.15, 1.2, 1.26]],   // long fringe over the left eye, short on the right
      locks: [[0.5, 0.44, 0.62, -0.4], [-0.15, 0.36, 0.5, -0.65, 0.5], [-0.6, 0.26, 0.4, -0.5, 0.55], [-1.0, 0.22, 0.36, -0.2]] },
    swept: { shell: [[-1.2, 1.2, 0.95]],   // long locks combed hard toward the character's right
      locks: [[-0.95, 0.3, 0.4, 0.75, 0.5], [-0.45, 0.38, 0.42, 0.7, 0.5], [0.05, 0.4, 0.42, 0.65, 0.5], [0.55, 0.36, 0.4, 0.6, 0.5], [1.0, 0.28, 0.36, 0.45, 0.5]] },
    sweptL: { shell: [[-1.2, 1.2, 0.92]],   // short fluffy fringe flicked toward the character's left
      locks: [[0.9, 0.22, 0.4, -0.7, 0.55], [0.4, 0.25, 0.42, -0.65, 0.58], [-0.1, 0.25, 0.42, -0.6, 0.58], [-0.6, 0.22, 0.4, -0.55, 0.58], [-1.0, 0.18, 0.36, -0.4, 0.55]] },
    spiky: { shell: [[-1.2, 1.2, 0.95]],   // messy pointed locks of mixed length
      locks: [[-1.0, 0.3, 0.22, 0.35, 0.5], [-0.7, 0.4, 0.22, 0.15, 0.5], [-0.38, 0.3, 0.22, 0.3, 0.5], [-0.08, 0.42, 0.22, -0.05, 0.5],
        [0.22, 0.3, 0.22, -0.25, 0.5], [0.52, 0.4, 0.22, -0.1, 0.5], [0.82, 0.28, 0.22, -0.35, 0.5], [1.05, 0.32, 0.22, -0.15, 0.5]] },
    wispy: { shell: [[-1.2, 1.2, 1.16]],   // fine see-through strands
      locks: [[-0.9, 0.24, 0.18, 0.1], [-0.6, 0.28, 0.18, 0.05], [-0.3, 0.26, 0.18, 0.08], [0, 0.3, 0.18, 0], [0.3, 0.26, 0.18, -0.08],
        [0.6, 0.28, 0.18, -0.05], [0.9, 0.24, 0.18, -0.1]] },
  };
  function buildHead(def) {
    const head = new THREE.Group();
    const skinM = soft(def.skin, 0.75), hairM = soft(def.hair, 0.32);
    mesh(sphere(HEAD_R, 32, 24), skinM, 0, 0, 0, head);
    const sway = head.userData.sway = [];   // hair groups that swing with turns and wind
    const swing = (g, side, w) => { g.name = 'Hair' + (side < 0 ? 'R' : side > 0 ? 'L' : 'Back') + sway.length; sway.push({ g, side, w, z: g.rotation.z, x: g.rotation.x }); };
    const open = faceTexture(def), shut = faceTexture(def, true);
    const faceMat = new THREE.MeshBasicMaterial({ map: open, transparent: true, depthWrite: false });
    faceMat.userData.maps = [open, shut];   // both get disposed with the model
    const face = new THREE.Mesh(
      new THREE.SphereGeometry(HEAD_R + 0.006, 40, 20, FACE.phiStart, FACE.phiLen, FACE.thetaStart, FACE.thetaLen), faceMat);
    head.add(face);
    head.userData.face = { mat: faceMat, open, shut, makeWink: () => faceTexture(def, 'wink') };
    // little ears
    for (const s of [-1, 1]) { const e = mesh(sphere(1, 12, 10), skinM, s * 0.88, -0.05, 0.02, head); e.scale.set(0.1, 0.17, 0.12); }

    // hair: cap tilted back so the big eyes stay clear, plus a rounded back volume
    // big puffy hair: a cap over the top and a rounded back volume, a little larger than the skull
    // Hair: one shell hugging the skull. Its hairline curves: low at the nape, up over the ears, high at the front
    // (where the fringe takes over), so it follows the head down to the neck instead of ending in a helmet rim.
    const shell = mesh(hairShellGeo(), hairM, 0, 0.05, -0.06, head);
    shell.scale.set(HEAD_R + 0.12, HEAD_R + 0.1, HEAD_R + 0.15);   // close to the skull so the hair sits on the head, not over it
    // bangs: a smooth fringe shell over the forehead (edge at polar angle `edge`), plus locks along its edge.
    // Each racer has its own cut (def.bangs): see BANGS.
    hairM.side = THREE.DoubleSide;
    const fringe = (phi0, phi1, edge) => mesh(new THREE.SphereGeometry(HEAD_R + 0.11, 36, 14, Math.PI / 2 + phi0, phi1 - phi0, 0, edge), hairM, 0, 0, 0, head);
    const lock = (a, len, w, tilt, e) => {   // a: angle round the face (+ = character's left), tilt: lean of the tip
      e = e == null ? 0.42 : e;
      const r = HEAD_R + 0.11, dir = new V3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
      const b = mesh(strandGeo(), hairM, dir.x * r, dir.y * r, dir.z * r, head);
      b.scale.set(w, len, 0.14);
      b.rotation.order = 'YXZ';
      b.rotation.set(-e - 0.15, a, tilt);   // lies along the forehead, tip over the brow
    };
    const cut = BANGS[def.bangs] || BANGS.soft;
    cut.shell.forEach(([p0, p1, edge]) => fringe(p0, p1, edge));
    cut.locks.forEach(l => lock(...l));
    // long side locks framing the face, down past the chin; they start up inside the hair so they read as part of it
    for (const s of [-1, 1]) {
      const l = mesh(strandGeo(), hairM, s * 0.86, -0.12, 0.3, head);
      l.scale.set(0.3, 0.82, 0.28);
      l.rotation.set(0.16, s * 0.3, s * 0.05);
    }

    const tipM = soft(def.hairTip || def.hair, 0.32);
    switch (def.style) {
      case 'spiky':
        [[0, 1, -0.2], [0.5, 0.8, -0.3], [-0.5, 0.8, -0.3], [0.3, 0.6, -0.8], [-0.3, 0.6, -0.8], [0, 0.2, -1], [0.75, 0.4, -0.5], [-0.75, 0.4, -0.5], [0.2, 0.9, 0.3], [-0.25, 0.85, 0.25]]
          .forEach(d => {
            const dir = new V3(...d).normalize();
            const c = mesh(new THREE.ConeGeometry(0.27, 0.8, 10), hairM, dir.x * 1.02, dir.y * 1.02 + 0.04, dir.z * 1.02 - 0.04, head);   // just out of the hair shell
            aim(c, dir);
          });
        break;
      case 'twintails':
        for (const s of [-1, 1]) {
          const g = new THREE.Group(); g.position.set(s * 0.86, 0.3, -0.3); g.rotation.z = s * 0.18; head.add(g); swing(g, s, 0.8);
          mesh(sphere(0.15), soft(def.accent, 0.4), 0, 0, 0, g);
          const t1 = mesh(strandGeo(), hairM, s * 0.04, -0.62, -0.02, g); t1.scale.set(0.46, 0.66, 0.44);
          const t2 = mesh(strandGeo(), tipM, s * 0.02, -1.22, -0.04, g); t2.scale.set(0.3, 0.4, 0.3); t2.rotation.z = s * -0.15;
        }
        break;
      case 'braids': {   // twin plaits behind the ears: chains of links that swing on springs (see animateRider)
        head.userData.braids = [];
        const N = 7, L = 0.17;
        for (const s of [-1, 1]) {
          const base = new THREE.Group(); base.name = 'HairBraid' + (s < 0 ? 'R' : 'L');
          base.position.set(s * 0.84, 0.05, -0.28); base.rotation.z = s * 0.12; head.add(base);
          mesh(sphere(0.16), soft(def.accent, 0.4), 0, 0.02, 0, base);   // hair tie at the root
          const segs = []; let parent = base;
          for (let i = 0; i < N; i++) {
            const seg = new THREE.Group(); seg.name = base.name + i; seg.position.y = i ? -L : -0.06; parent.add(seg);
            const w = 0.135 - i * 0.008;   // tapers toward the end
            // one lobe per link, leaning left and right in turn: that zig-zag is what reads as a plait
            const lobe = mesh(sphere(1, 12, 10), i >= N - 2 ? tipM : hairM, (i % 2 ? 1 : -1) * w * 0.28, -L / 2, 0, seg);
            lobe.scale.set(w * 0.95, L * 0.62, w * 0.82); lobe.rotation.z = (i % 2 ? -1 : 1) * 0.55;
            segs.push({ g: seg, ax: 0, az: 0, vx: 0, vz: 0 });
            parent = seg;
          }
          const tie = mesh(new THREE.TorusGeometry(0.06, 0.025, 6, 14), soft(def.accent, 0.4), 0, -L, 0, parent); tie.rotation.x = Math.PI / 2;
          const tuft = mesh(strandGeo(), tipM, 0, -L - 0.14, 0, parent); tuft.scale.set(0.16, 0.16, 0.14);
          head.userData.braids.push({ side: s, segs });
        }
        break;
      }
      case 'lowtails': // big low twin tails hanging behind the ears (like the reference)
        for (const s of [-1, 1]) {
          const g = new THREE.Group(); g.position.set(s * 0.7, -0.12, -0.42); g.rotation.z = s * 0.12; head.add(g); swing(g, s, 1);
          mesh(sphere(0.13), toon(0xffffff), 0, 0, 0, g);
          const t = mesh(strandGeo(), hairM, s * 0.05, -0.75, -0.05, g); t.scale.set(0.42, 0.8, 0.4);
          const t2 = mesh(strandGeo(), hairM, s * 0.12, -1.35, 0.02, g); t2.scale.set(0.24, 0.4, 0.24); t2.rotation.z = s * 0.4;
        }
        break;
      case 'ponytail': {
        const g = new THREE.Group(); g.position.set(0, 0.38, -1.08); g.rotation.x = 0.45; head.add(g); swing(g, 0, 1.2);
        mesh(sphere(0.17), soft(def.accent, 0.4), 0, 0, 0, g);
        const t = mesh(strandGeo(), hairM, 0, -0.78, -0.08, g); t.scale.set(0.48, 0.85, 0.44); t.rotation.x = -0.15;
        break;
      }
      case 'long': {
        const g = new THREE.Group(); g.position.set(0, -0.1, -0.42); head.add(g); swing(g, 0, 0.5);
        const back = mesh(strandGeo(), hairM, 0, -0.65, 0, g); back.scale.set(1.75, 0.95, 0.85);
        for (const s of [-1, 1]) {
          const lg = new THREE.Group(); lg.position.set(s * 0.66, -0.2, -0.05); head.add(lg); swing(lg, s, 0.6);
          const l = mesh(strandGeo(), hairM, 0, -0.65, 0, lg); l.scale.set(0.3, 0.75, 0.3);
        }
        break;
      }
      default: break; // short
    }

    if (def.acc === 'catears') {
      for (const s of [-1, 1]) {
        const e = mesh(new THREE.ConeGeometry(0.26, 0.55, 4), toon(def.shirt), s * 0.56, 0.95, -0.1, head);
        e.rotation.set(-0.1, Math.PI / 4, -s * 0.45);
        const inner = mesh(new THREE.ConeGeometry(0.14, 0.34, 4), basic(0x22ffd2), s * 0.55, 0.93, 0.0, head, false);
        inner.rotation.copy(e.rotation);
      }
    } else if (def.acc === 'horns') {
      for (const s of [-1, 1]) {
        const h = mesh(new THREE.ConeGeometry(0.14, 0.7, 10), toon(0x6a4a2a), s * 0.58, 0.95, 0.05, head);
        h.rotation.set(-0.35, 0, -s * 0.55);
      }
    } else if (def.acc === 'ahoge') {
      const a = mesh(new THREE.TorusGeometry(0.24, 0.055, 6, 14, Math.PI * 1.2), hairM, 0.05, 1.2, 0, head);
      a.rotation.set(0, Math.PI / 2, 0.4);
    } else if (def.acc === 'headphones') {
      const band = mesh(new THREE.TorusGeometry(1.08, 0.07, 8, 32, Math.PI), toon(0xf2f4f8), 0, 0.05, -0.06, head);
      band.rotation.x = -0.15;
      for (const s of [-1, 1]) {
        const cup = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 20), toon(0xf2f4f8), s * 1.06, 0.02, -0.06, head);
        cup.rotation.z = Math.PI / 2;
        const pad = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 20), toon(0x2a3a6a), s * 1.18, 0.02, -0.06, head);
        pad.rotation.z = Math.PI / 2;
      }
    }
    return head;
  }

  // ---------- body: slim chibi figure, about 2.5 heads tall ----------
  // Posable parts: legs (squash to crouch, pivot at the feet) and upper body (pivot at the hips)
  const HIP_Y = 0.85;
  const LEG = { x: 0.13, hip: 0.78, a: 0.33, b: 0.33 };   // hip joint height, thigh and shin lengths (ankle at 0.12)
  const ELBOW_Y = -0.27;                                  // elbow, down the arm from the shoulder
  // cone-ish frill with a wavy hem (skirts, tops)
  function ruffle(rTop, rBottom, h, waves, amp) {
    const g = new THREE.CylinderGeometry(rTop, rBottom, h, 64, 3, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = (h / 2 - y) / h;   // 0 at the top, 1 at the hem
      const k = 1 + Math.sin(Math.atan2(z, x) * waves) * amp * t;
      p.setXYZ(i, x * k, y, z * k);
    }
    g.computeVertexNormals();
    return g;
  }
  // Arm and hand, in the arm's space (shoulder at the origin, hanging along -Y, +Z is the rider's front; the hand is
  // flat across X with the palm toward the body). A soft palm pad with four fingers and a thumb that grow out of it:
  // each finger is blended into the palm (and the palm into the wrist) with a smooth union, so the joins are rounded
  // like a vinyl figure's, while the fingers themselves stay apart. Built as one surface with sdfMesh.
  const WRIST_Y = -0.43;
  const FINGERS = [[-0.044, 0.056], [-0.0145, 0.07], [0.0145, 0.067], [0.044, 0.054]];   // [z, length], little finger at the back
  function handSdf(x, y, z) {
    // palm: a small slab with thick rounding all round, so its edges are soft like a pillow's, not boxy
    const qx = Math.abs(x) - 0.006, qy = Math.abs(y + 0.476) - 0.024, qz = Math.abs(z) - 0.03;
    const palm = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 0.036;
    // the wrist: a round taper from inside the forearm down into the palm
    let d = smin(sdCapsule(x, y, z, [0, WRIST_Y + 0.1, 0], [0, -0.47, 0], [0.05, 0.04]), palm, 0.03);
    let fingers = Infinity;
    for (const [fz, len] of FINGERS) {   // each finger blends into the palm, but not into its neighbours
      fingers = Math.min(fingers, smin(palm, sdCapsule(x, y, z, [0, -0.49, fz], [-0.004, -0.505 - len, fz * 1.25], [0.0155, 0.0135]), 0.012));
    }
    d = Math.min(d, fingers);
    const thumb = sdCapsule(x, y, z, [0, -0.455, 0.035], [0.004, -0.51, 0.076], [0.018, 0.015]);
    return smin(d, thumb, 0.018);
  }
  const HAND_LOW = -0.6;   // below the longest fingertip
  let handCache = null;
  // the hand starts a little inside the forearm's open end (see bodyGeo.forearm), so the two overlap without a lip
  const HAND_TOP = WRIST_Y + 0.06;
  const handGeo = () => handCache || (handCache = sdfMesh((x, y, z) => Math.max(handSdf(x, y, z), y - HAND_TOP),
    [-0.07, HAND_LOW, -0.085], [0.07, HAND_TOP + 0.01, 0.1], 0.006));
  // code-built arms: the hand rides the forearm group, whose origin is the elbow; y0 = palm centre in that group
  function buildHand(skinM, arm, y0) {
    return mesh(handGeo(), skinM, 0, (y0 == null ? -0.47 : y0) + 0.47, 0, arm);
  }
  PB.buildHand = buildHand;

  // a wing that flaps around its own origin (the root on the back); s = +1 character's left, -1 right
  function wingRig(g, s) { return { g, s, y: g.rotation.y, z: g.rotation.z }; }

  // Smooth body pieces, shared by every racer (built once). Coordinates match the body layout in buildRider: the torso in
  // rider space, the arm pieces in the arm's space (shoulder at the origin, hanging along -Y).
  const once = f => { let g; return () => g || (g = f()); };
  const bodyGeo = {
    // shirt: one smooth shape from waist to neck, widening into rounded shoulders that meet the arms
    torso: once(() => lathe([[0.001, 0.84], [0.19, 0.86], [0.25, 0.94], [0.255, 1.08], [0.27, 1.22], [0.295, 1.31],
      [0.28, 1.38], [0.2, 1.435], [0.11, 1.465], [0.001, 1.475]], 40, 40).scale(1, 1, 0.76)),
    // the same with the frilled top worn over a skirt
    torsoFrill: once(() => THREE.BufferGeometryUtils.mergeBufferGeometries([bodyGeo.torso().clone(),
      ruffle(0.24, 0.33, 0.14, 10, 0.12).translate(0, 1.22, 0)])),
    // sleeve: round shoulder cap (looks right at any arm angle), gently narrowing, with a turned-in hem
    sleeve: once(() => {
      const pts = new THREE.SplineCurve([[0.001, 0.1], [0.055, 0.088], [0.088, 0.05], [0.1, 0], [0.098, -0.08], [0.092, -0.16], [0.087, -0.21]]
        .map(([r, y]) => new THREE.Vector2(r, y))).getPoints(24);
      pts.push(new THREE.Vector2(0.079, -0.218), new THREE.Vector2(0.07, -0.2));
      return new THREE.LatheGeometry(pts, 32);
    }),
    // upper arm and forearm: their round ends share one radius at the elbow, so the bend stays seamless
    upperArm: once(() => taper(0.073, 0.064, -ELBOW_Y)),
    // forearm: a round top at the elbow narrowing to an open end at the wrist, which the hand covers. Its end is just
    // inside the hand's wrist, and the hand's top just inside the forearm, so there's no ball or step at the wrist.
    forearm: once(() => {
      const pts = [];
      for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(1e-3, 0.064 * Math.sin(a)), 0.064 * Math.cos(a))); }
      pts.push(new THREE.Vector2(0.04, WRIST_Y - ELBOW_Y + 0.01));
      return new THREE.LatheGeometry(pts, 28);
    }),
    // the whole bare arm as one piece, shoulder to fingertips (for Blender racers, whose elbows bend by skinning)
    // Blender racers' arms bend at the elbow by skinning, so the arm is one continuous tube from a round shoulder to an
    // open wrist end (no rounded ends meeting at the elbow, which showed as a ball), with the hand grown over its end
    armTube: once(() => {
      const pts = [];
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(1e-3, 0.073 * Math.sin(a)), 0.073 * Math.cos(a))); }
      [[0.073, 0], [0.069, -0.14], [0.064, ELBOW_Y], [0.054, -0.35], [0.04, WRIST_Y + 0.01]].forEach(([r, y]) => pts.push(new THREE.Vector2(r, y)));
      return new THREE.LatheGeometry(pts, 28);
    }),
    arm: once(() => THREE.BufferGeometryUtils.mergeBufferGeometries([bodyGeo.armTube().clone(), handGeo().clone()]
      .map(g => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k); return g; }))),
  };
  // Blender racers exported from the game's templates still carry the old primitive-built shirt and arms. Those pieces,
  // recognised by their exact size and triangle count (so anything re-modelled in Blender is left alone), get the smooth
  // shapes above, keeping the model's own materials and placement.
  const TEMPLATE_PARTS = [
    { tris: [1404], min: [-0.39, 0.81, -0.2], max: [0.39, 1.51, 0.2], geo: bodyGeo.torso },
    { tris: [1788], min: [-0.39, 0.81, -0.36], max: [0.39, 1.51, 0.36], geo: bodyGeo.torsoFrill },
    { tris: [952], min: [-0.1, -0.28, -0.1], max: [0.1, 0.1, 0.1], geo: bodyGeo.sleeve },
    { tris: [916, 2752], min: [-0.07, null, -0.08], max: [0.07, -0.13, 0.09], geo: bodyGeo.arm },
  ];
  const smoothCache = new WeakMap();   // template geometry -> smooth replacement (or null)
  function smoothTemplateBody(src) {
    src.traverse(o => {
      if (!o.isMesh || o.isSkinnedMesh || Array.isArray(o.material)) return;
      let rep = smoothCache.get(o.geometry);
      if (rep === undefined) {
        const g = o.geometry, tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
        if (!g.boundingBox) g.computeBoundingBox();
        const b = g.boundingBox, near = (v, t) => t == null || Math.abs(v - t) < 0.015;
        const part = TEMPLATE_PARTS.find(t => t.tris.includes(tris) &&
          ['x', 'y', 'z'].every((a, i) => near(b.min[a], t.min[i]) && near(b.max[a], t.max[i])));
        rep = part ? part.geo().clone() : null;   // a copy per model: the arm is skinned to that model's own bones
        smoothCache.set(o.geometry, rep);
      }
      if (rep) o.geometry = rep;
    });
  }

  function buildRider(def) {
    // node names are the contract with Blender models (see docs/BLENDER.md)
    const wings = [];
    const rider = new THREE.Group(); rider.name = 'Rider';
    const legs = new THREE.Group(); legs.name = 'Legs';
    rider.add(legs);
    const upper = new THREE.Group(); upper.name = 'Upper';
    upper.position.y = HIP_Y;
    rider.add(upper);
    const body = new THREE.Group();   // children use rider-space heights
    body.position.y = -HIP_Y;
    upper.add(body);
    const shirtM = soft(def.shirt, 0.55, { side: THREE.DoubleSide }), pantsM = soft(def.pants, 0.55, { side: THREE.DoubleSide }),
      skinM = soft(def.skin, 0.75), shoeM = soft(def.shoes, 0.4), accM = soft(def.accent, 0.45);
    // legs: pelvis > thigh (hip joint) > shin (knee) > foot (ankle); PB.animateRider poses them with IK
    const pelvis = new THREE.Group(); pelvis.name = 'Pelvis'; pelvis.position.y = LEG.hip; legs.add(pelvis);
    const legRig = [];
    for (const s of [-1, 1]) {
      const side = s < 0 ? 'R' : 'L';
      const thigh = new THREE.Group(); thigh.name = 'Thigh' + side; thigh.position.x = s * LEG.x; pelvis.add(thigh);
      const shin = new THREE.Group(); shin.name = 'Shin' + side; shin.position.y = -LEG.a; thigh.add(shin);
      const foot = new THREE.Group(); foot.name = 'Foot' + side; foot.position.y = -LEG.b; shin.add(foot);
      const th = mesh(sphere(0.135, 14, 10), skinM, 0, -0.14, 0, thigh); th.scale.y = 1.25;
      mesh(capsule(0.12, 0.2), skinM, 0, -0.2, 0, thigh);
      mesh(sphere(0.117, 14, 10), skinM, 0, 0, 0, shin);   // knee
      mesh(capsule(0.112, 0.2), skinM, 0, -0.16, 0, shin);
      const shoe = mesh(sphere(1, 14, 10), shoeM, 0, -0.04, 0.04, foot); shoe.scale.set(0.13, 0.11, 0.2);
      if (!def.skirt) mesh(capsule(0.145, 0.16), pantsM, 0, -0.05, 0, thigh);   // shorts leg covers the thigh
      legRig.push({ s, thigh, shin, foot, a: LEG.a, b: LEG.b });
    }
    if (def.skirt) {   // two-tier ruffled skirt
      mesh(ruffle(0.25, 0.4, 0.2, 9, 0.12), pantsM, 0, 0.9, 0, body);
      mesh(ruffle(0.33, 0.5, 0.18, 11, 0.14), pantsM, 0, 0.76, 0, body);
    } else {
      const hips = mesh(capsule(0.2, 0.06), pantsM, 0, 0.9, 0, body); hips.scale.set(1.15, 0.8, 0.85);   // slim seat, no bulge
      mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 18), accM, 0, 0.97, 0, body);   // belt
    }
    mesh(bodyGeo.torso(), shirtM, 0, 0, 0, body);
    if (def.skirt) mesh(ruffle(0.24, 0.33, 0.14, 10, 0.12), shirtM, 0, 1.22, 0, body);   // frilled top
    mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.28, 12), skinM, 0, 1.54, 0, body);   // neck, long enough to show under the chin
    mesh(new THREE.TorusGeometry(0.13, 0.04, 8, 16), accM, 0, 1.42, 0, body).rotation.x = Math.PI / 2;   // collar
    // arms out for balance: smooth sleeve, upper arm and forearm (see bodyGeo)
    const arms = [], fores = [];
    for (const s of [-1, 1]) {
      const sh = new THREE.Group(); sh.name = s < 0 ? 'ArmR' : 'ArmL'; sh.position.set(s * 0.31, 1.34, 0); sh.rotation.z = s * 1.05; body.add(sh);
      mesh(bodyGeo.sleeve(), shirtM, 0, 0, 0, sh);
      mesh(bodyGeo.upperArm(), skinM, 0, 0, 0, sh);
      const fore = new THREE.Group(); fore.name = 'Forearm' + (s < 0 ? 'R' : 'L'); fore.position.y = ELBOW_Y; sh.add(fore);
      mesh(bodyGeo.forearm(), skinM, 0, 0, 0, fore);
      buildHand(skinM, fore, -0.47 - ELBOW_Y);
      arms.push(sh); fores.push(fore);
    }
    if (def.wings) {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0); shape.lineTo(0.9, 0.5); shape.lineTo(0.75, 0.05); shape.lineTo(0.55, 0.2);
      shape.lineTo(0.45, -0.15); shape.lineTo(0.25, 0.0); shape.lineTo(0.1, -0.25); shape.lineTo(0, 0);
      const wm = toon(0x2a1f3a, { side: THREE.DoubleSide });
      for (const s of [-1, 1]) {   // each wing hangs from a pivot at its root so PB.animateRider can flap it
        const pivot = new THREE.Group(); pivot.name = s < 0 ? 'WingR' : 'WingL';
        pivot.position.set(s * 0.12, 1.3, -0.2); pivot.rotation.y = s * 0.5; body.add(pivot);
        const w = mesh(new THREE.ShapeGeometry(shape), wm, 0, 0, 0, pivot);
        w.scale.set(s * 0.85, 0.85, 0.85);
        wings.push(wingRig(pivot, s));
      }
    }
    const head = buildHead(def);
    head.name = 'Head';
    head.position.y = 2.23;
    head.scale.set(0.8, 0.76, 0.77);   // head-space is built at radius 0.9; this makes it ~0.7
    body.add(head);
    return { rider, legs, upper, head, arms, wings, rig: { pelvis, legs: legRig, fores, hip: LEG.hip } };
  }

  // ---------- jet surfboard ----------
  function buildBoard(def) {
    const g = new THREE.Group();
    const s = new THREE.Shape();
    s.moveTo(0, 2.3);
    s.bezierCurveTo(0.65, 1.8, 0.8, 0.2, 0.72, -1.2);
    s.quadraticCurveTo(0.66, -2.0, 0, -2.0);
    s.quadraticCurveTo(-0.66, -2.0, -0.72, -1.2);
    s.bezierCurveTo(-0.8, 0.2, -0.65, 1.8, 0, 2.3);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2, curveSegments: 20 });
    const deck = mesh(geo, toon(def.board), 0, 0.07, 0, g);
    deck.rotation.x = Math.PI / 2; // nose -> +Z, top face at y ~ 0.13
    if (PB.looks) PB.looks.deck(g, def, s, toon);   // a skin's picture on the deck and its trim (js/skins.js)
    // neon stripes
    // (boardAccent2, if set, is a second neon colour for the side stripes, rim and engine rings)
    const accent2 = def.boardAccent2 || def.boardAccent;
    const stripeM = basic(def.boardAccent), stripe2M = basic(accent2);
    if (!def.deck) mesh(new THREE.BoxGeometry(0.12, 0.03, 3.4), stripeM, 0, 0.14, 0.1, g, false);
    if (!def.deck) for (const x of [-0.45, 0.45]) mesh(new THREE.BoxGeometry(0.06, 0.03, 2.2), stripe2M, x, 0.14, -0.4, g, false);
    // rim light
    const rim = mesh(new THREE.TorusGeometry(1, 0.03, 4, 40), glow(accent2, 0.8), 0, -0.02, 0.1, g, false);
    rim.rotation.x = Math.PI / 2; rim.scale.set(0.74, 2.15, 1);

    // twin jet engines
    const engM = toon(0x3a3f4a), flames = [];
    for (const x of [-0.4, 0.4]) {
      const eng = mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.8, 14), engM, x, 0.05, -1.75, g);
      eng.rotation.x = Math.PI / 2;
      mesh(new THREE.TorusGeometry(0.24, 0.05, 6, 16), stripe2M, x, 0.05, -2.15, g, false);
      const outer = mesh(new THREE.ConeGeometry(0.22, 1.4, 12, 1, true), glow(def.flame, 0.75), x, 0.05, -2.85, g, false);
      outer.rotation.x = -Math.PI / 2;
      const core = mesh(new THREE.ConeGeometry(0.11, 0.9, 10, 1, true), glow(0xffffff, 0.9), x, 0.05, -2.6, g, false);
      core.rotation.x = -Math.PI / 2;
      flames.push({ outer, core, baseZ: -2.85 });
    }
    // hover glow underneath
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const cx = cv.getContext('2d');
    const gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
    const hover = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 5), new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(cv), color: def.flame, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
    hover.rotation.x = -Math.PI / 2; hover.position.y = -0.3;
    g.add(hover);
    return { group: g, flames, hover };
  }

  // ---------- Blender bodies: bones for knees and elbows ----------
  // The game's Blender templates keep the code-built body layout: one "Legs" object holding both legs (skin, shoes,
  // shorts) and "ArmL"/"ArmR" objects that each hold a whole arm. At load time the legs get pelvis > thigh > shin > foot
  // bones and each arm a forearm bone, and those meshes are skinned to them by where each vertex sits, so knees and elbows
  // bend smoothly. Joint heights are read off the Legs bounds, scaled from the code-built layout (LEG, ELBOW_Y).
  const bodyCache = new WeakMap();   // geometry -> { skinIndex, skinWeight } (clones share geometry)
  const smooth01 = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  function skinTo(mesh, bones, weigh) {
    // weigh(v in the bones' parent space) -> [[boneIndex, weight], ...]; returns the SkinnedMesh that replaced `mesh`
    const geo = mesh.geometry;
    let skin = bodyCache.get(geo);
    if (!skin) {
      const par = bones[0].parent;
      par.updateMatrixWorld(true);
      const m = new THREE.Matrix4().copy(par.matrixWorld).invert().multiply(mesh.matrixWorld);
      const p = geo.attributes.position, n = p.count, v = new V3();
      const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        const w = weigh(v.fromBufferAttribute(p, i).applyMatrix4(m)).filter(e => e[1] > 1e-4).sort((x, y) => y[1] - x[1]).slice(0, 4);
        const sum = w.reduce((t, e) => t + e[1], 0) || 1;
        w.forEach((e, j) => { si[i * 4 + j] = e[0]; sw[i * 4 + j] = e[1] / sum; });
      }
      skin = { skinIndex: new THREE.Uint16BufferAttribute(si, 4), skinWeight: new THREE.Float32BufferAttribute(sw, 4) };
      bodyCache.set(geo, skin);
    }
    if (!geo.attributes.skinIndex) { geo.setAttribute('skinIndex', skin.skinIndex); geo.setAttribute('skinWeight', skin.skinWeight); }
    const sk = new THREE.SkinnedMesh(geo, mesh.material);
    sk.name = mesh.name; sk.castShadow = mesh.castShadow; sk.renderOrder = mesh.renderOrder; sk.frustumCulled = false;
    sk.position.copy(mesh.position); sk.quaternion.copy(mesh.quaternion); sk.scale.copy(mesh.scale);
    mesh.parent.add(sk); mesh.parent.remove(mesh);
    return sk;
  }
  function rigGltfBody(src, legsNode, armNodes) {
    src.updateMatrixWorld(true);
    // --- legs ---
    const legMeshes = [];
    legsNode.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) legMeshes.push(o); });
    if (!legMeshes.length) return null;
    const inv = new THREE.Matrix4().copy(legsNode.matrixWorld).invert(), box = new THREE.Box3(), v = new V3();
    for (const o of legMeshes) {
      const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(m));
    }
    const k = (box.max.x - box.min.x) / 2 / 0.265;   // code-built legs are 0.265 wide either side
    const J = y => box.min.y + (y + 0.03) * k;      // code-built soles sit at -0.03
    const hip = J(LEG.hip), knee = J(LEG.hip - LEG.a), ankle = J(LEG.hip - LEG.a - LEG.b), hx = LEG.x * k;
    const pelvis = new THREE.Bone(); pelvis.name = 'Pelvis'; pelvis.position.y = hip; legsNode.add(pelvis);
    const bones = [pelvis], legRig = [];
    for (const s of [-1, 1]) {
      const side = s < 0 ? 'R' : 'L';
      const thigh = new THREE.Bone(); thigh.name = 'Thigh' + side; thigh.position.x = s * hx; pelvis.add(thigh);
      const shin = new THREE.Bone(); shin.name = 'Shin' + side; shin.position.y = knee - hip; thigh.add(shin);
      const foot = new THREE.Bone(); foot.name = 'Foot' + side; foot.position.y = ankle - knee; shin.add(foot);
      bones.push(thigh, shin, foot);
      legRig.push({ s, thigh, shin, foot, a: hip - knee, b: knee - ankle });
    }
    const bk = 0.05 * k, ba = 0.035 * k;   // blend half-widths at the knee and ankle
    const legW = (y, t0) => {   // weights down one leg; t0 = index of its thigh bone
      const toThigh = smooth01(hip + 0.02 * k, hip - 0.07 * k, y);
      const toShin = smooth01(knee + bk, knee - bk, y), toFoot = smooth01(ankle + ba, ankle - ba, y);
      return [[0, 1 - toThigh], [t0, toThigh * (1 - toShin)], [t0 + 1, toThigh * toShin * (1 - toFoot)], [t0 + 2, toThigh * toShin * toFoot]];
    };
    const legsSkel = [];
    for (const o of legMeshes) {
      legsSkel.push(skinTo(o, bones, q => {
        const fl = smooth01(-0.045 * k, 0.045 * k, q.x);   // share of the character's left leg (+X)
        const out = [];
        legW(q.y, 1).forEach(([b, w]) => out.push([b, w * (1 - fl)]));
        legW(q.y, 4).forEach(([b, w]) => out.push([b, w * fl]));
        const merged = new Map(); out.forEach(([b, w]) => merged.set(b, (merged.get(b) || 0) + w));
        return [...merged];
      }));
    }
    legsNode.updateMatrixWorld(true);
    const legSkeleton = new THREE.Skeleton(bones);
    legsSkel.forEach(sk => sk.bind(legSkeleton));
    // --- arms: the arm object itself turns at the shoulder; a forearm bone bends at the elbow ---
    const fores = armNodes.map(arm => {
      const meshes = [];
      arm.children.forEach(o => { if (o.isMesh && !o.isSkinnedMesh) meshes.push(o); });
      if (!meshes.length) return new THREE.Object3D();
      const ainv = new THREE.Matrix4().copy(arm.matrixWorld).invert();
      const lowOf = o => { const m = new THREE.Matrix4().multiplyMatrices(ainv, o.matrixWorld), p = o.geometry.attributes.position; let lo = 0;
        for (let i = 0; i < p.count; i++) lo = Math.min(lo, v.fromBufferAttribute(p, i).applyMatrix4(m).y); return lo; };
      const lows = meshes.map(lowOf), bottom = Math.min(...lows);
      const elbow = bottom * (-ELBOW_Y / 0.59);   // code-built arms reach 0.59 down, elbow at 0.27
      const root = new THREE.Bone(); root.name = arm.name + 'Root'; arm.add(root);
      const fore = new THREE.Bone(); fore.name = 'Forearm' + arm.name.slice(-1); fore.position.y = elbow; root.add(fore);
      const eb = 0.04 * k;
      const skinned = [];
      meshes.forEach((o, i) => {
        if (lows[i] > elbow + eb) return;   // the sleeve stays with the upper arm as it is
        skinned.push(skinTo(o, [root, fore], q => { const f = smooth01(elbow + eb, elbow - eb, q.y); return [[0, 1 - f], [1, f]]; }));
      });
      arm.updateMatrixWorld(true);
      const skel = new THREE.Skeleton([root, fore]);
      skinned.forEach(sk => sk.bind(skel));
      arm.children.slice().forEach(o => { if (/^Fingers/i.test(o.name)) fore.attach(o); });   // separate finger pieces ride the forearm
      return fore;
    });
    return { pelvis, legs: legRig, fores, hip };
  }

  // ---------- poses: leg IK ----------
  // A bone whose local -Y should point along `down`, turned so its local +Z faces `fwd` as closely as possible.
  const IK = { d: new V3(), p: new V3(), t: new V3(), k: new V3(), s: new V3(), x: new V3(), y: new V3(), z: new V3(), m: new THREE.Matrix4(),
    q: new THREE.Quaternion(), T: new V3(), pole: new V3() };
  function aimBone(down, fwd, out) {
    const y = IK.y.copy(down).negate().normalize();
    const z = IK.z.copy(fwd).addScaledVector(y, -fwd.dot(y)).normalize();
    const x = IK.x.crossVectors(y, z);
    return out.setFromRotationMatrix(IK.m.makeBasis(x, y, z));
  }
  // Two-bone leg IK in the pelvis's space: put the ankle on T, the knee bending toward `pole`, the foot kept level.
  function solveLeg(leg, T, pole) {
    const H = leg.thigh.position, a = leg.a, b = leg.b;
    const D = IK.d.subVectors(T, H);
    const d = Math.min(Math.max(D.length(), Math.abs(a - b) + 1e-3), a + b - 1e-3);
    D.normalize();
    const cosA = (a * a + d * d - b * b) / (2 * a * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const P = IK.p.copy(pole).addScaledVector(D, -pole.dot(D)).normalize();
    const thighDir = IK.t.copy(D).multiplyScalar(cosA).addScaledVector(P, sinA);
    const knee = IK.k.copy(H).addScaledVector(thighDir, a);
    const shinDir = IK.s.copy(H).addScaledVector(D, d).sub(knee).normalize();
    aimBone(thighDir, P, leg.thigh.quaternion);
    aimBone(shinDir, P, IK.q);                                            // the shin, in pelvis space
    leg.foot.quaternion.copy(IK.q).invert();                              // level foot (pelvis space = identity)
    leg.shin.quaternion.copy(leg.thigh.quaternion).invert().multiply(IK.q);
  }

  // Showroom choreography. One clock per selection, in seconds. Leave time between
  // actions for the rider to settle and hold eye contact with the player.
  const IDLES = {
    nova:  { gesture: 'wave', pace: 1,    side: 1, wink: true },
    blaze: { gesture: 'pump', pace: 1.1,  side: -1 },
    frost: { gesture: 'bow',  pace: 0.82, side: 1 },
    leaf:  { gesture: 'glide', pace: 0.86, side: -1 },
    ruby:  { gesture: 'pump', pace: 0.96, side: 1 },
    dusk:  { gesture: 'bow',  pace: 0.94, side: -1 },
    sky:   { gesture: 'beat', pace: 1.04, side: 1 },   // Mira's saved id
    sunny: { gesture: 'wave', pace: 1.12, side: 1 },
  };
  // Ease into a pose, hold, then release. Endpoints have zero velocity.
  const pulse = (t, start, peak, hold, end) => smooth01(start, peak, t) * smooth01(end, hold, t);
  const greetingTime = (t, p) => p.greet === false ? 0 : t % 24;
  function standTargets(m, p, T, hx) {
    const { gesture, pace, side } = m.idle;
    const t = p.time * pace, beat = t % 12, intro = greetingTime(t, p);
    const breath = Math.sin(t * 1.82 + 0.22 * Math.sin(t * 0.8));
    const shift = side * (0.8 - 1.8 * pulse(beat, 2.6, 3.85, 6.9, 8.45));
    const transfer = 1 - shift * shift;   // soften the knees as the hips cross the board
    const look = side * (pulse(beat, 3.55, 4.08, 5.12, 5.75) - 0.68 * pulse(beat, 8.5, 8.94, 9.45, 10.2));
    const follow = side * (pulse(beat, 3.74, 4.36, 5.2, 6) - 0.68 * pulse(beat, 8.68, 9.2, 9.55, 10.4));
    // Track a shallow turn of the showroom, but let the player inspect the profile and back.
    const yaw = m.root.rotation.y;
    const focus = -0.58 * Math.sin(yaw) * smooth01(0, 0.8, Math.cos(yaw));
    const nod = pulse(beat, 5.78, 6.04, 6.1, 6.52);
    const swing = Math.sin(t * 1.82 - 0.6);
    T.drop = 0.042 + 0.024 * transfer - 0.011 * breath;
    T.px = shift * 0.115; T.pz = -0.025 + 0.012 * breath;
    T.feet = [[-(hx + 0.065), 0, -0.085 * side], [hx + 0.065, 0, 0.085 * side]];
    T.pole = 0.28;
    T.torso = [0.038 - 0.025 * breath, 0.11 * shift + 0.11 * follow, 0.066 * shift];
    T.head = [0.02 + 0.018 * swing + 0.12 * nod - 0.06 * look,
      focus - 0.09 * shift + 0.31 * look, -0.11 * shift + 0.09 * look];
    T.arms = [[0.045 + 0.11 * shift + 0.052 * swing, 0.09, -0.27 - 0.06 * shift - 0.028 * breath],
      [0.045 - 0.11 * shift + 0.042 * swing, -0.09, 0.27 - 0.06 * shift + 0.028 * breath]];
    T.elbow = [0.29 + 0.12 * shift + 0.05 * swing, 0.29 - 0.12 * shift + 0.05 * swing];

    // Anticipation, action and a softer recovery. Lead with the shoulder and
    // let the forearm trail it. Keep the hand outside the oversized head.
    if (!intro || intro > 2.4) return;
    const dip = pulse(intro, 0, 0.21, 0.24, 0.57);
    const lift = pulse(intro, 0.2, 0.63, 1.55, 2.18);
    const bend = pulse(intro, 0.29, 0.69, 1.63, 2.36);
    T.drop += 0.047 * dip;
    T.head[0] += 0.09 * dip - 0.05 * lift;
    if (gesture === 'wave') {
      const wave = Math.sin((intro - 0.6) * 11) * pulse(intro, 0.52, 0.77, 1.41, 1.73);
      T.torso[2] -= 0.095 * lift;
      T.head[2] -= 0.085 * bend;
      T.torso[1] -= 0.21 * lift;
      T.head[1] += 0.16 * bend;
      lerpArr(T.arms[0], [-1.63, 0.07, -1.33], lift);
      T.elbow[0] += (1.12 + 0.32 * wave - T.elbow[0]) * bend;
      T.arms[1][2] += 0.2 * lift;
    } else if (gesture === 'glide') {
      // Spread both arms below Leaf's long curls.
      T.head[2] += 0.1 * bend;
      T.arms[0][2] -= 1.06 * lift;
      T.arms[1][2] += 0.92 * bend;
      T.arms[0][0] -= 0.32 * bend;
      T.arms[1][0] -= 0.32 * lift;
    } else if (gesture === 'pump') {
      const punch = pulse(intro, 0.32, 0.56, 0.64, 1.06);
      T.torso[1] -= 0.12 * lift;
      T.arms[0][0] -= 0.86 * lift + 0.36 * punch;
      T.arms[0][2] -= 0.38 * lift;
      T.elbow[0] += 1.52 * bend;
      T.arms[1][0] += 0.4 * lift;
    } else if (gesture === 'bow') {
      const bow = pulse(intro, 0.24, 0.68, 0.88, 1.58);
      T.torso[0] += 0.14 * bow;
      T.head[0] += 0.18 * bow;
      T.drop += 0.04 * bow;
      T.arms[0][0] -= 0.3 * bow;
      T.arms[1][0] -= 0.3 * bow;
    } else {   // Mira taps out a beat
      const groove = Math.sin(intro * 7.5) * lift;
      T.drop += 0.032 * (lift + groove);
      T.torso[2] += 0.1 * groove;
      T.head[2] += 0.12 * groove;
      T.arms[0][2] -= 0.51 * lift + 0.26 * groove;
      T.arms[1][2] += 0.51 * lift - 0.26 * groove;
      T.elbow[0] += 0.6 * bend;
      T.elbow[1] += 0.6 * bend;
    }
  }

  // Whole-body poses on the jointed skeleton (both code-built and Blender racers). Feet are placed by IK, so knees
  // really bend; distances are in leg lengths (Lg) so one set of numbers fits every body. Targets ease in, so switching
  // pose blends instead of snapping.
  //   stand: relaxed, breathing, weight shifting from foot to foot (menus)
  //   ride:  surfer's crouch on the board - feet apart and staggered (left foot forward), knees bent and turned out,
  //          weight shifted into turns, lower when boosting, tucked in the air
  //   run:   sprinting (p.runT = seconds into the run)
  //   jump:  leaping onto the board (p.jumpK 0..1), knees tucked, landing in the riding stance
  const RIDE_FEET = [[-0.28, -0.2], [0.28, 0.22]];   // [x, z] of the right (back) and left (front) foot, in Lg

  // Animation-only signals. A short trailing speed average picks up acceleration
  // without differentiating noisy 15 Hz network packets or requiring new inputs.
  function rideMotion(a, p, dt) {
    const ease = 1 - Math.exp(-10 * dt);
    const speed = Math.max(0, p.speed);
    if (a.speedAvg == null) {
      a.speedAvg = speed;
      a.drive = a.slide = a.air = a.impact = a.sinceLand = a.landingSpeed = 0;
      a.flightVy = 0;
      a.brake = a.slope = a.jolt = a.joltV = a.joltSide = a.joltSideV = 0;
      a.lastSpeed = p.speed; a.fell = false;
    }
    // A sudden loss of speed (a wall, a shove) throws the rider forward off the board's own motion; a spring brings the
    // body back. The game names the side of the contact; for remote racers the drop in speed alone still shows.
    const lost = a.lastSpeed - p.speed, thrown = lost > 8 && !p.hit && !p.falling && !a.fell;
    const kick = p.hit ? 0 : p.jolt ? p.jolt.power : thrown ? Math.min(1, lost / 25) : 0;
    a.lastSpeed = p.speed; a.fell = !!p.falling;
    if (kick) {
      a.joltV += 24 * kick; a.joltSideV += 24 * kick * ((p.jolt && p.jolt.side) || 0);
      if (thrown) a.speedAvg = speed;   // not braking
    }
    a.joltV -= (a.jolt * 170 + a.joltV * 13) * dt; a.jolt += a.joltV * dt;
    a.joltSideV -= (a.joltSide * 170 + a.joltSideV * 13) * dt; a.joltSide += a.joltSideV * dt;
    a.speedAvg += (speed - a.speedAvg) * (1 - Math.exp(-6 * dt));
    // Braking is read from the speed itself, so it needs no extra network data. Letting go of the throttle is too gentle to count.
    a.brake += ((p.air || p.hit || a.fell ? 0 : smooth01(6, 11.5, a.speedAvg - speed)) - a.brake) * ease;
    a.slope += ((p.slope || 0) - a.slope) * ease;
    const push = smooth01(0, 7, speed - a.speedAvg);
    const boost = Math.min(1, p.stage * 0.32 + (p.turbo ? 0.75 : 0));
    a.drive += (Math.min(1, push * 0.72 + boost) - a.drive) * ease;
    a.slide += (p.drift - a.slide) * ease;
    // Seed from the synced clock, then animate between packets at render rate.
    if (p.drift) a.driftAge = a.driftDir === p.drift ? a.driftAge + dt : p.driftTime || 0;
    a.driftDir = p.drift;
    // Look into the turn before the hips catch up. Countersteering trims a
    // drift without flipping the rider to the opposite edge of the board.
    const turn = p.drift ? 0.9 * p.drift + 0.26 * p.steer : p.steer;
    a.look = turn * (p.hit ? 1 : 0.18 + 0.82 * smooth01(0, 38, Math.abs(p.speed)));
    a.leanV += ((a.look - a.lean) * 105 - a.leanV * 14) * dt;
    a.lean += a.leanV * dt;

    // vy is already zero on the landing frame. Remember the incoming speed
    // and compress once, including for a remote racer who just touched down.
    if (p.air) {
      a.impact = 0;
      a.flightVy = p.vy || 0;
      a.hitAir = p.hit;
      a.landingSpeed = p.falling ? 0 : p.hit ? 10 : Math.max(0, -a.flightVy);
    } else if (a.landingSpeed > 0) {
      a.impact = smooth01(0, 18, a.landingSpeed);
      a.landingSpeed = 0;
      a.sinceLand = 0;
    }
    a.sinceLand += dt;
    a.air += ((p.air ? 1 : 0) - a.air) * (1 - Math.exp(-16 * dt));
    const load = Math.abs(a.lean) * 0.35 + Math.abs(a.slide) * 0.45 + a.drive * 0.46;
    a.crouch += (Math.min(1, load) - a.crouch) * ease;
  }

  function rideTargets(T, p, a) {
    const air = a.air, ground = 1 - air;
    const slide = Math.abs(a.slide), drive = a.drive * ground * (1 - slide * 0.55);
    const lean = a.lean * (1 - air * 0.48);
    const pace = Math.min(1, Math.abs(p.speed) / 90);
    // Fade out the last airborne pose, not a fresh apex tuck at vy = 0.
    const flight = a.hitAir ? 0 : air;
    const rise = flight * smooth01(0, 15, a.flightVy), descend = flight * smooth01(0, 13, -a.flightVy);
    const tuck = flight - rise - descend;
    const flail = air - flight;
    const land = a.impact * (pulse(a.sinceLand, 0, 0.07, 0.12, 0.3) - 0.22 * pulse(a.sinceLand, 0.29, 0.38, 0.42, 0.58));
    const load = p.ramp ? 0.12 : 0;
    // The board hops for the first quarter second of a drift. Unweight it
    // briefly, then sink into the edge as it comes back down.
    const entry = p.drift ? a.driftAge : 0;
    const hop = pulse(entry, 0, 0.08, 0.12, 0.22);
    const catchEdge = pulse(entry, 0.16, 0.23, 0.28, 0.5);
    const ripple = Math.sin(p.time * 6.3) * pace * ground;
    // Push off the lip, fold the knees near the apex, reach for the road
    // and absorb the impact through the joints. Feet stay fixed on the deck.
    const squat = 0.21 + 0.08 * pace + 0.17 * a.crouch + load + 0.014 * ripple - 0.08 * hop + 0.095 * catchEdge;
    T.drop = Math.min(0.61, ground * squat + air * 0.17 + 0.29 * tuck + 0.15 * flail + 0.24 * land);
    T.px = 0.14 * lean;
    T.pz = -0.08 - 0.065 * slide + 0.065 * drive - 0.11 * land - 0.06 * tuck;
    T.feet = RIDE_FEET.map(([x, z]) => [x, 0, z]);
    T.pole = 0.38 + 0.22 * slide + 0.13 * tuck;
    // Shoulders counter-rotate as the board slews sideways. Hold the gaze
    // closer to the horizon than the chest, including on steep descents.
    const pitch = 0.19 + 0.13 * pace + 0.3 * drive + 0.11 * slide + load
      + 0.19 * tuck - 0.16 * descend + 0.16 * land + 0.014 * ripple;
    T.torso = [pitch, -0.16 + 0.23 * lean - 0.41 * a.slide, -0.26 * lean - 0.08 * a.slide * catchEdge];
    T.head = [0.045 - 0.78 * pitch + 0.18 * rise - 0.21 * descend,
      -0.09 + 0.27 * a.look - 0.11 * a.slide, 0.18 * lean];

    // Sweep both arms back under power. Lower the inside hand through a
    // carve and open the outside arm, then fan both out before touchdown.
    const balance = 0.065 * Math.sin(p.time * 4.2) * pace + 0.022 * a.leanV;
    T.arms = []; T.elbow = [];
    for (const s of [-1, 1]) {
      const inside = Math.max(0, s * lean), outside = Math.max(0, -s * lean);
      const sweep = 0.16 + 0.69 * drive + 0.36 * outside - 0.88 * inside
        - 0.22 * descend + 0.14 * rise - 0.14 * s + 0.05 * ripple;
      const spread = 0.84 + 0.18 * pace - 0.36 * drive + 0.46 * outside
        - 0.45 * inside + 0.44 * air + 0.46 * flail + 0.22 * descend - 0.21 * tuck + 0.16 * land + 0.2 * hop - s * balance;
      T.arms.push([sweep, -s * 0.12, s * Math.max(0.32, Math.min(1.82, spread))]);
      T.elbow.push(0.32 + 0.27 * drive + 0.22 * inside + 0.55 * tuck + 0.23 * land + 0.06 * s);
    }
    rideReactions(T, p, a, ground, pace);
  }

  // What the rider does about the race itself, on top of the carving pose. The feet stay where they are.
  function rideReactions(T, p, a, ground, pace) {
    const [R, L] = T.arms, both = (dx, dz) => { R[0] += dx; L[0] += dx; R[2] -= dz; L[2] += dz; };
    // Braking: hips drop back behind the feet and the chest comes up, hands forward for balance.
    const brake = a.brake * ground;
    T.drop += 0.1 * brake; T.pz -= 0.13 * brake;
    T.torso[0] -= 0.34 * brake; T.head[0] += 0.26 * brake;
    both(-0.5 * brake, 0.1 * brake);
    // Hills: stay upright against gravity instead of tilting with the board, eyes on the road ahead.
    const hill = a.slope * ground;
    T.torso[0] += 0.6 * hill; T.head[0] += 0.3 * hill; T.pz += 0.15 * hill;
    // Knocked: the body carries on toward whatever the board hit, and the arms fly out.
    const jolt = Math.max(-0.4, Math.min(1, a.jolt)), side = Math.max(-1, Math.min(1, a.joltSide));
    T.torso[0] += 0.42 * jolt; T.torso[2] -= 0.42 * side;
    T.head[0] += 0.24 * jolt; T.head[2] -= 0.2 * side;
    T.px += 0.08 * side; T.drop += 0.12 * Math.max(0, jolt);
    both(-0.6 * jolt, 0.45 * Math.abs(jolt));
    // Backing up: look over the right shoulder.
    const back = smooth01(1, 8, -p.speed) * ground;
    T.torso[1] -= 0.42 * back; T.head[1] -= 0.85 * back;
    // Waiting on the grid: breathe, then coil up as the lights count down.
    const still = (1 - pace) * ground, breath = Math.sin(p.time * 1.9), ready = (p.ready || 0) * ground;
    T.torso[0] += 0.014 * breath * still + 0.17 * ready; T.head[0] -= 0.13 * ready;
    T.drop += 0.008 * breath * still + 0.12 * ready;
    both(0.3 * ready, -0.12 * ready);

    const act = p.act;
    if (act && !p.hit) {
      const k = pulse(act.t, 0, 0.06, 0.28, 0.62);
      if (act.it === 'missile' || act.it === 'bomb') {   // a sidearm throw (the camera is behind, so the arm must clear the body)
        lerpArr(R, [-1.15, 0, -1.3], k); T.elbow[0] += (0.12 - T.elbow[0]) * k;
        T.torso[1] += 0.36 * k; T.head[1] -= 0.3 * k;
      } else if (act.it === 'mine') {                     // dropped behind, with a glance back at it
        lerpArr(R, [1.2, 0, -0.6], k); T.elbow[0] += (0.1 - T.elbow[0]) * k;
        T.torso[1] -= 0.34 * k; T.head[1] -= 0.6 * k;
      } else if (act.it === 'shield') {                   // guard up
        lerpArr(R, [-1.15, 0, -0.5], k); lerpArr(L, [-1.15, 0, 0.5], k);
        T.elbow[0] += (1.35 - T.elbow[0]) * k; T.elbow[1] += (1.35 - T.elbow[1]) * k;
      } else if (act.it === 'emp') {                      // calls the lightning down
        lerpArr(R, [-0.2, 0, -1.95], k); T.elbow[0] += (0.15 - T.elbow[0]) * k;
        T.torso[2] += 0.1 * k;
      }
    }
    // Over the line: the winner throws both arms up, the podium pumps a fist, everyone else stands up and eases off.
    const cheer = p.cheer;
    if (cheer && !p.hit) {
      const k = pulse(cheer.t, 0.15, 0.55, 4.5, 5.5) * ground * (1 - Math.min(1, Math.abs(a.slide))), beat = Math.sin(cheer.t * 9);
      T.drop -= 0.09 * k; T.torso[0] -= 0.2 * k; T.head[0] += 0.08 * k;
      if (cheer.place === 1) {
        lerpArr(R, [-0.15, 0, -1.95 - 0.14 * beat], k); lerpArr(L, [-0.15, 0, 1.95 + 0.14 * beat], k);
        T.elbow[0] += (0.25 - T.elbow[0]) * k; T.elbow[1] += (0.25 - T.elbow[1]) * k;
        T.drop += 0.03 * beat * k;
      } else if (cheer.place <= 3) {
        lerpArr(R, [-1.1 - 0.2 * beat, 0, -0.95], k); T.elbow[0] += (1.5 + 0.35 * beat - T.elbow[0]) * k;
      } else { lerpArr(R, [0.1, 0, -0.4], k); lerpArr(L, [0.1, 0, 0.4], k); }
    }
    T.drop = Math.max(0.05, Math.min(0.61, T.drop));
  }

  function poseTargets(m, p, a, mode) {
    const R = m.rig, leg0 = R.legs[0], Lg = leg0.a + leg0.b, hx = Math.abs(leg0.thigh.position.x) / Lg;
    const T = { Lg };
    if (mode === 'stand') {
      standTargets(m, p, T, hx);
    } else if (mode === 'run') {
      const ph = p.runT * Math.PI * 2 * 2.6;
      T.feet = [-1, 1].map(s => { const q = ph + (s > 0 ? 0 : Math.PI); return [s * hx, Math.max(0, Math.cos(q)) * 0.32, Math.sin(q) * 0.38]; });
      T.drop = 0.12 - 0.04 * Math.abs(Math.sin(ph)); T.px = 0; T.pz = 0.06;
      T.pole = 0.15;
      T.torso = [0.32, Math.sin(ph) * 0.2, 0];
      T.head = [-0.22, -Math.sin(ph) * 0.15, 0];
      // each arm swings back as the leg on its side swings forward
      T.arms = [-1, 1].map(s => { const q = ph + (s > 0 ? 0 : Math.PI); return [Math.sin(q) * 0.9, 0, s * 0.25]; });
      T.elbow = [1.4, 1.4];
    } else if (mode === 'jump') {
      const k = Math.max(0, Math.min(1, p.jumpK)), tuck = Math.sin(k * Math.PI);
      T.feet = [-1, 1].map((s, i) => [s * hx + (RIDE_FEET[i][0] - s * hx) * k, tuck * 0.42, RIDE_FEET[i][1] * k]);
      T.drop = 0.12 + 0.08 * tuck; T.px = 0; T.pz = 0;
      T.pole = 0.3;
      T.torso = [0.25, 0, 0];
      T.head = [-0.15, 0, 0];
      T.arms = [[-0.4, 0, -1.2 - 0.6 * tuck], [-0.4, 0, 1.2 + 0.6 * tuck]];
      T.elbow = [0.5, 0.5];
    } else rideTargets(T, p, a);
    return T;
  }
  const lerpArr = (o, t, k) => { for (let i = 0; i < t.length; i++) { if (Array.isArray(t[i])) lerpArr(o[i], t[i], k); else o[i] += (t[i] - o[i]) * k; } };
  const cloneArr = t => t.map(e => Array.isArray(e) ? cloneArr(e) : e);
  function poseBody(m, p, a, mode, dt) {
    const R = m.rig, T = poseTargets(m, p, a, mode), Lg = T.Lg;
    const flat = [T.drop, T.px, T.pz, T.pole, T.feet, T.torso, T.head, T.arms, T.elbow];
    if (!a.pose) a.pose = cloneArr(flat);
    // quick follow while running (the cycle itself must not lag), gentler otherwise so pose changes blend
    lerpArr(a.pose, flat, 1 - Math.exp(-(mode === 'run' || mode === 'jump' ? 40 : 14) * dt));
    const [drop, px, pz, pole, feet, torso, head, arms, elbow] = a.pose;
    R.pelvis.position.set(px * Lg, R.hip - drop * Lg, pz * Lg);
    m.upper.position.set(px * Lg, m.hipY - drop * Lg, pz * Lg);
    R.legs.forEach((leg, i) => {
      const f = feet[i];
      IK.T.set(f[0] * Lg, R.hip - Lg + f[1] * Lg, f[2] * Lg).sub(R.pelvis.position);
      solveLeg(leg, IK.T, IK.pole.set(leg.s * pole, 0, 1));
    });
    m.upper.rotation.set(torso[0], torso[1], torso[2]);
    m.head.rotation.set(head[0], head[1], head[2]);
    m.arms[0].rotation.set(arms[0][0], arms[0][1], arms[0][2]);
    m.arms[1].rotation.set(arms[1][0], arms[1][1], arms[1][2]);
    R.fores.forEach((f, i) => { f.rotation.x = -elbow[i]; });
  }

  // Procedural riding pose. p: { dt, steer (-1..1, + = left), drift (-1/0/1), stage, speed, time, mode, runT, jumpK,
  //   turbo, driftTime, ramp, air, vy (vertical speed), hit, falling, slope (of the road ahead, + = uphill), ready (0..1, start
  //   countdown), jolt ({ power 0..1, side: 1 = contact on the left }, on that frame only), act ({ it, t }: item used t s ago),
  //   cheer ({ place, t }: finished t s ago) }
  // mode: 'ride' (default), 'stand', 'run' or 'jump' (see poseTargets).
  // Springs give a small overshoot when the rider snaps from one turn into another.
  PB.animateRider = function (m, p) {
    const a = m.anim, dt = Math.min(p.dt, 0.05);
    rideMotion(a, p, dt);

    if (m.rig) { poseBody(m, p, a, p.mode || 'ride', dt); if (m.rig.retarget) applyRetarget(m.rig); }
    else {   // a model without legs to bend: squash the legs to crouch, as before
      m.legs.scale.y = 1 - a.crouch * 0.32;
      m.upper.position.y = m.hipY * (1 - a.crouch * 0.32);
      m.upper.rotation.set(0.12 * a.crouch + p.stage * 0.05, a.lean * 0.3, -a.lean * 0.3);
      m.head.rotation.set(-0.08 * a.crouch, a.lean * 0.3, -a.lean * 0.12);
      const L = Math.max(a.lean, 0), R = Math.max(-a.lean, 0);
      const bob = Math.sin(p.time * 5) * 0.05;
      const up = a.air * 0.9;
      m.arms[1].rotation.set(-L * 0.8 + R * 0.6 + up * 0.3, 0, 1.05 - L * 0.55 + R * 0.45 + up + bob);    // character's left arm (+X)
      m.arms[0].rotation.set(-R * 0.8 + L * 0.6 + up * 0.3, 0, -1.05 + R * 0.55 - L * 0.45 - up - bob);   // character's right arm (-X)
    }
    // Keep eyes on the landing during a normal jump. Hits still squeeze them shut.
    const standing = p.mode === 'stand';
    if (m.face) {
      const intro = standing && m.idle.wink && m.face.makeWink ? greetingTime(p.time * m.idle.pace, p) : 0;
      const wink = intro >= 0.84 && intro < 1.23;
      // A single extra texture only for a waving Nova in the showroom.
      if (wink && !m.face.wink) {
        m.face.wink = m.face.makeWink();
        m.face.mat.userData.maps.push(m.face.wink);
      }
      if (intro > 0.28 && intro < 1.23) a.blink = Math.max(a.blink, 0.8);
      a.blink -= dt;
      if (a.blink < -0.11) a.blink = Math.random() < 0.2 ? 0.16 : 1.8 + Math.random() * 3.5;
      const shut = a.blink < 0 || (p.hit && a.air > 0.6);
      const map = wink ? m.face.wink : shut ? m.face.shut : m.face.open;
      if (m.face.mat.map !== map) m.face.mat.map = map;
    }

    // In the showroom a head tilt pulls the hair off vertical. Let the same
    // springs that handle race turns bring the tips back under their roots.
    const tilt = standing ? m.upper.rotation.z + m.head.rotation.z : 0;
    a.swayV += ((-a.lean * 0.65 - a.leanV * 0.02 - tilt * 0.6 - a.sway) * 50 - a.swayV * 4.5) * dt;
    a.sway += a.swayV * dt;
    const wind = Math.min(Math.abs(p.speed) / 110, 1) * 0.55 + p.stage * 0.1 + 0.18 * a.drive;
    for (const h of m.hair) {
      const flutter = Math.sin(p.time * 13 + h.side * 2) * 0.06 * wind;
      h.g.rotation.z = h.z + (a.sway + flutter) * h.w;
      h.g.rotation.x = h.x + (wind + flutter) * h.w;
    }

    // wings: beat faster and wider the faster the rider goes (and hard while airborne), slow and small when standing.
    // Each stroke folds the wing back and lifts it, then sweeps it open again.
    const pace = Math.min(Math.abs(p.speed) / 110, 1);   // 0 standing .. 1 at full speed
    if (m.wings && m.wings.length) {
      const rate = 4 + pace * 9 + p.stage * 0.8 + a.air * 5;   // rad/s of the beat
      a.wingPh = (a.wingPh || 0) + rate * dt;
      const amp = 0.18 + pace * 0.32 + a.air * 0.2;
      const beat = Math.sin(a.wingPh), lift = Math.sin(a.wingPh + 0.9);
      for (const w of m.wings) {
        w.g.rotation.y = w.y + w.s * amp * (0.45 + 0.55 * beat);   // + folds back behind the shoulders
        w.g.rotation.z = w.z + w.s * amp * 0.55 * lift + w.s * a.lean * 0.12;   // up/down, tilting into turns
      }
    }

    // braids: every link springs toward a pose set by the rider's motion. Lower links are softer and are also pushed by
    // how fast the link above is swinging, so a turn starts at the root and whips down the plait, then settles.
    // Blender hair rigged at load time uses the same springs, one chain per strand or per slice of a long hairdo
    // (amp: how strongly it follows, phase: so neighbouring chains ripple instead of moving as one board).
    if (m.braids) for (const b of m.braids) {
      const amp = b.amp || 1, ph = (b.phase || 0) + b.side;
      // flung outward through a turn, harder the faster you go, with an extra whip while the turn changes
      const side = (-a.lean * (0.55 + pace * 0.35) - a.leanV * 0.045 - tilt * 0.65) * amp;
      const back = (wind * 0.75 + a.air * 0.6 + Math.abs(a.lean) * pace * 0.15) * amp;   // streams back at speed, lifts in the air
      const n = b.segs.length;
      b.segs.forEach((sg, i) => {
        const k = 70 / (1 + i * 0.55), c = 4.6, up = i ? b.segs[i - 1] : null;   // light damping: swings past and bounces back
        const flutter = 0.018 * (0.3 + wind * 1.6);   // ripples more the faster you go
        const tz = side / n * (0.5 + i * 0.16) - (up ? up.vz * 0.03 : 0) + Math.sin(p.time * 8 + i * 0.8 + ph) * flutter;
        const tx = back / n * (0.6 + i * 0.12) - (up ? up.vx * 0.02 : 0) + Math.sin(p.time * 6.3 + i * 0.9 + ph * 1.7) * flutter * wind;   // lower links bend more, so it curves
        sg.vz += ((tz - sg.az) * k - sg.vz * c) * dt; sg.az += sg.vz * dt;
        if (b.side && sg.az * b.side < -0.035) { sg.az = -0.035 * b.side; sg.vz = 0; }   // never swing in through the shoulder
        sg.vx += ((tx - sg.ax) * k - sg.vx * c) * dt; sg.ax += sg.vx * dt;
        if (sg.ax < -0.03) { sg.ax = -0.03; sg.vx = 0; }   // nor forward into the back
        // chains of bones pointing up (spiky hair) bend the same way in the world with the opposite rotation
        if (b.up) { sg.g.rotation.z = -sg.az; sg.g.rotation.x = -sg.ax; } else { sg.g.rotation.z = sg.az; sg.g.rotation.x = sg.ax; }
      });
    }
  };

  // Full racer model. Hierarchy: root(yaw/pitch) > body(roll/spin/bob) > board + rider
  // ---------- Blender models (.glb) ----------
  // Drop models/<character id>.glb into the project (or set def.model) and that character uses it instead of
  // the built-in chibi. Parts are found by object name so the riding animation still works; see docs/BLENDER.md.
  const RIDER_HEIGHT = 2.9;   // feet to top of head in game units (= metres in Blender)
  PB.loadModels = async function () {
    if (!THREE.GLTFLoader) return;
    const loader = new THREE.GLTFLoader();
    // models/index.json lists the .glb files present (served by server.js, written by scripts/build-www.sh)
    let files = [];
    try { const res = await fetch('models/index.json', { cache: 'no-cache' }); if (res.ok) files = await res.json(); } catch (e) { /* offline or file:// */ }
    await Promise.all(PB.CHARACTERS.map(async def => {
      const base = def.file || def.id;   // the model's file name, when it differs from the id (e.g. Mira: id 'sky')
      const url = def.model || (files.includes(base + '.glb') ? `models/${base}.glb` : null);
      if (!url) return;   // no model for this character: keep the built-in chibi
      try { def._gltf = (await loader.loadAsync(url)).scene; }
      catch (e) { console.warn(`model ${url} could not be loaded, using the built-in chibi`, e); }
      // models/<id>-blink.png: the face texture redrawn with the eyes closed, worn while blinking (see autoBlink)
      if (def._gltf && files.includes(base + '-blink.png')) {
        try { def._blinkImg = await new THREE.ImageLoader().loadAsync(`models/${base}-blink.png`); }
        catch (e) { console.warn(`models/${base}-blink.png could not be loaded`, e); }
      }
    }));
  };

  // ---------- face decal for Blender heads ----------
  // A .glb head can carry a thin mesh named "Face" laid over the front of the head, with planar UVs: u runs left->right
  // across FACE_BOX.x, v runs top->bottom down FACE_BOX.y (in the Head node's own units). The game paints the face onto it
  // (open eyes, plus a closed frame for blinking). Layout is in the same Head-local units.
  const FACE_BOX = { x0: -0.6, x1: 0.6, y0: 0.05, y1: -0.95 };
  const FACE_LAYOUT = { eyeX: 0.32, eyeY: -0.42, eyeRX: 0.145, eyeRY: 0.17, browY: -0.13, browIn: 0.15, browOut: 0.46,
    mouthY: -0.76, mouthW: 0.075, blushX: 0.43, blushY: -0.67 };
  PB.FACE_BOX = FACE_BOX; PB.FACE_LAYOUT = FACE_LAYOUT;
  PB.paintFaceDecal = function (def, expression, L) {
    L = Object.assign({}, FACE_LAYOUT, L || {});
    const W = 1024, H = Math.round(W * (FACE_BOX.y0 - FACE_BOX.y1) / (FACE_BOX.x1 - FACE_BOX.x0));
    const k = W / (FACE_BOX.x1 - FACE_BOX.x0);   // px per unit (same both ways)
    const P = (x, y) => [(x - FACE_BOX.x0) * k, (FACE_BOX.y0 - y) * k];
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    drawAnimeFace(x, def, expression, {
      eye: s => { const [cx, cy] = P(s * L.eyeX, L.eyeY); return { cx, cy, rx: L.eyeRX * k, ry: L.eyeRY * k }; },
      brow: s => [...P(s * L.browIn, L.browY - 0.02), ...P(s * (L.browIn + L.browOut) / 2, L.browY + 0.03), ...P(s * L.browOut, L.browY - 0.04)],
      blush: s => P(s * L.blushX, L.blushY),
      mouth: [...P(0, L.mouthY), L.mouthW * k],
      nose: null,   // a sculpted head has a real nose
      browColor: '#6a3a24',
    });
    const t = new THREE.CanvasTexture(c);
    t.flipY = false;   // glTF UV convention
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    return t;
  };

  // A face mesh named "FaceArt" keeps the face painted in its own texture. Its blink frame is made from that picture:
  // each eye (the biggest patch of paint near where FACE_LAYOUT puts it, plus any specks inside it) is wiped, so the
  // head's skin shows through, and a closed lid is drawn across where it was.
  function artTexture(img) {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0);
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
  }
  function faceArtFrames(img) {
    const W = img.width, H = img.height;
    const canvas = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
    const tex = c => { const t = new THREE.CanvasTexture(c); t.flipY = false; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; };
    const oc = canvas(); oc.getContext('2d').drawImage(img, 0, 0);
    const sc = canvas(), x = sc.getContext('2d'); x.drawImage(img, 0, 0);
    const id = x.getImageData(0, 0, W, H), px = id.data;
    // label the patches of paint (4-connected, alpha > 40)
    const lab = new Int32Array(W * H).fill(-1), comps = [], stack = [], eyes = [];
    for (let i = 0; i < W * H; i++) {
      if (lab[i] >= 0 || px[i * 4 + 3] <= 40) continue;
      const c = { n: 0, sx: 0, sy: 0, x0: W, y0: H, x1: 0, y1: 0, dark: 765, col: [0, 0, 0] };
      lab[i] = comps.length; stack.push(i);
      while (stack.length) {
        const j = stack.pop(), jx = j % W, jy = (j - jx) / W;
        c.n++; c.sx += jx; c.sy += jy;
        if (jx < c.x0) c.x0 = jx; if (jx > c.x1) c.x1 = jx; if (jy < c.y0) c.y0 = jy; if (jy > c.y1) c.y1 = jy;
        const r = px[j * 4], g = px[j * 4 + 1], b = px[j * 4 + 2];
        if (px[j * 4 + 3] > 200 && r + g + b < c.dark) { c.dark = r + g + b; c.col = [r, g, b]; }
        for (const k of [jx > 0 ? j - 1 : -1, jx < W - 1 ? j + 1 : -1, j - W, j + W]) {
          if (k >= 0 && k < W * H && lab[k] < 0 && px[k * 4 + 3] > 40) { lab[k] = comps.length; stack.push(k); }
        }
      }
      comps.push(c);
    }
    const k = W / (FACE_BOX.x1 - FACE_BOX.x0);
    for (const s of [-1, 1]) {
      const ex = (s * FACE_LAYOUT.eyeX - FACE_BOX.x0) * k, ey = (FACE_BOX.y0 - FACE_LAYOUT.eyeY) * k;
      let eye = null;
      comps.forEach(c => {
        const cx = c.sx / c.n, cy = c.sy / c.n;
        if (Math.sign(cx - W / 2) === s && Math.hypot(cx - ex, cy - ey) < W * 0.2 && (!eye || c.n > eye.n)) eye = c;
      });
      if (!eye) continue;
      const pad = 3, bx0 = eye.x0 - pad, by0 = eye.y0 - pad, bx1 = eye.x1 + pad, by1 = eye.y1 + pad;
      // also take specks just around the eye (a lid crease, the tip of a lash wing), not the brow further up
      const ew = eye.x1 - eye.x0, eh = eye.y1 - eye.y0;
      const nx0 = eye.x0 - ew * 0.06, nx1 = eye.x1 + ew * 0.06, ny0 = eye.y0 - eh * 0.2, ny1 = eye.y1 + eh * 0.1;
      const wipe = new Set();
      comps.forEach((c, i) => {
        const cx = c.sx / c.n, cy = c.sy / c.n;
        if (cx > nx0 && cx < nx1 && cy > ny0 && cy < ny1 && c.x0 >= nx0 && c.x1 <= nx1 && c.y0 >= ny0 && c.y1 <= ny1) wipe.add(i);
      });
      wipe.add(comps.indexOf(eye));
      for (let y = Math.max(0, Math.floor(ny0) - pad); y <= Math.min(H - 1, Math.ceil(ny1) + pad); y++) {
        for (let xx = Math.max(0, Math.floor(nx0) - pad); xx <= Math.min(W - 1, Math.ceil(nx1) + pad); xx++) {
          const j = y * W + xx, inEye = xx >= bx0 && xx <= bx1 && y >= by0 && y <= by1;
          if (wipe.has(lab[j]) || (inEye && px[j * 4 + 3] <= 40)) px[j * 4 + 3] = 0;   // also the soft edge around the eye
        }
      }
      eye.s = s;
      eye.lid = 'rgb(' + eye.col.join(',') + ')';
      eyes.push(eye);
    }
    x.putImageData(id, 0, 0);
    // closed lids: a soft downward curve across each eye, with a flick at the outer corner
    x.lineCap = 'round';
    for (const e of eyes) {
      const w = e.x1 - e.x0, h = e.y1 - e.y0, cx = (e.x0 + e.x1) / 2, cy = e.y0 + h * 0.55;
      const outer = e.s < 0 ? e.x0 : e.x1;   // screen-left eye's outer corner is on the left
      x.strokeStyle = e.lid; x.lineWidth = Math.max(4, h * 0.07);
      x.beginPath(); x.ellipse(cx, cy - h * 0.06, w * 0.44, h * 0.16, 0, Math.PI * 0.06, Math.PI * 0.94); x.stroke();
      x.lineWidth = Math.max(3, h * 0.045);
      x.beginPath(); x.moveTo(outer - e.s * w * 0.06, cy); x.lineTo(outer + e.s * w * 0.04, cy - h * 0.12); x.stroke();
    }
    return { open: tex(oc), shut: tex(sc) };
  }

  // ---------- one-piece models with a Mixamo skeleton (e.g. rigged in Tripo or Mixamo) ----------
  // Such a model is one skinned mesh on bones named like Mixamo's ("mixamorig:Hips", or plain "Hips"). The game's poses
  // (poseBody) are written for its own layout - limbs hanging along -Y with identity rest rotations - so here that layout is
  // rebuilt as invisible proxy joints at the skeleton's joint positions, posed as usual, and every frame each mapped bone
  // takes its proxy's rotation, corrected by the difference between the two rest poses (e.g. a T-pose arm vs a hanging one).
  const MIXAMO = { hips: 'Hips', spine: 'Spine', head: 'Head', armL: 'LeftArm', foreL: 'LeftForeArm', armR: 'RightArm', foreR: 'RightForeArm',
    handL: 'LeftHand', handR: 'RightHand', thighL: 'LeftUpLeg', shinL: 'LeftLeg', footL: 'LeftFoot', thighR: 'RightUpLeg', shinR: 'RightLeg', footR: 'RightFoot' };
  const boneKey = name => name.replace(/^mixamorig\d*[:_]?/i, '').toLowerCase();
  function findMixamo(src) {
    const byKey = new Map();
    src.traverse(o => { if (o.isBone) byKey.set(boneKey(o.name), o); });
    const B = {};
    for (const [k, n] of Object.entries(MIXAMO)) { const b = byKey.get(n.toLowerCase()); if (!b) return null; B[k] = b; }
    return B;
  }
  function rigMixamo(src, rider, B) {
    rider.updateMatrixWorld(true);
    const P = b => rider.worldToLocal(b.getWorldPosition(new V3()));   // joint position in rider space
    const hips = P(B.hips);
    const legsP = new THREE.Group(); legsP.name = 'LegsProxy'; rider.add(legsP);
    const pelvis = new THREE.Group(); pelvis.position.set(0, hips.y, 0); legsP.add(pelvis);
    const legs = [];
    for (const [s, t, k, f] of [[-1, B.thighR, B.shinR, B.footR], [1, B.thighL, B.shinL, B.footL]]) {
      const pt = P(t), pk = P(k), pf = P(f);
      const thigh = new THREE.Group(); thigh.position.set(pt.x, pt.y - hips.y, pt.z - hips.z); pelvis.add(thigh);
      const a = pt.distanceTo(pk), b = pk.distanceTo(pf);
      const shin = new THREE.Group(); shin.position.y = -a; thigh.add(shin);
      const foot = new THREE.Group(); foot.position.y = -b; shin.add(foot);
      legs.push({ s, thigh, shin, foot, a, b });
    }
    const upper = new THREE.Group(); upper.name = 'UpperProxy'; upper.position.set(0, hips.y, 0); rider.add(upper);
    const at = (parent, b, origin) => { const g = new THREE.Group(); g.position.copy(P(b)).sub(origin); parent.add(g); return g; };
    const hipsAt = new V3(0, hips.y, 0);
    const head = at(upper, B.head, hipsAt);
    const arms = [], fores = [];
    for (const [arm, fore, hand] of [[B.armR, B.foreR, B.handR], [B.armL, B.foreL, B.handL]]) {
      const g = at(upper, arm, hipsAt);
      const fg = new THREE.Group(); fg.position.y = -P(arm).distanceTo(P(fore)); g.add(fg);
      arms.push(g); fores.push(fg);
    }
    rider.updateMatrixWorld(true);
    // C = (proxy rest)^-1 * A^-1 * (bone rest), A turning "hanging down" onto the bone's rest direction (limbs only)
    const down = new V3(), dir = new V3(), A = new THREE.Quaternion(), wq = new THREE.Quaternion();
    const link = (bone, proxy, child) => {
      const C = proxy.getWorldQuaternion(new THREE.Quaternion()).invert();
      if (child) {
        down.set(0, -1, 0).applyQuaternion(proxy.getWorldQuaternion(wq));
        dir.copy(child.getWorldPosition(new V3())).sub(bone.getWorldPosition(new V3())).normalize();
        C.multiply(A.setFromUnitVectors(down, dir).invert());
      }
      C.multiply(bone.getWorldQuaternion(wq));
      return { bone, proxy, C };
    };
    const links = [link(B.spine, upper), link(B.head, head),
      link(B.armR, arms[0], B.foreR), link(B.foreR, fores[0], B.handR), link(B.armL, arms[1], B.foreL), link(B.foreL, fores[1], B.handL),
      link(B.thighR, legs[0].thigh, B.shinR), link(B.shinR, legs[0].shin, B.footR), link(B.footR, legs[0].foot),
      link(B.thighL, legs[1].thigh, B.shinL), link(B.shinL, legs[1].shin, B.footL), link(B.footL, legs[1].foot)];
    const depth = o => { let d = 0; while (o.parent) { d++; o = o.parent; } return d; };
    links.sort((x, y) => depth(x.bone) - depth(y.bone));   // parents before children
    src.traverse(o => { if (o.isSkinnedMesh) o.frustumCulled = false; });   // bones move it beyond its bind-pose bounds
    const retarget = {
      links, hips: B.hips, hipsRest: B.hips.getWorldPosition(new V3()), pelvisRest: pelvis.position.clone(), rider,
      q: new THREE.Quaternion(), q2: new THREE.Quaternion(), v: new V3(),
    };
    retarget.hipsRest = rider.worldToLocal(retarget.hipsRest);
    return { legs: legsP, upper, head, arms, hipY: hips.y, rig: { pelvis, legs, fores, hip: hips.y, retarget } };
  }
  // A Mixamo model split into parts (e.g. Tripo's Segment) has every part skinned. The hair is found as the part that
  // rides the Head bone and reaches highest - there must also be another head part (the face) for this to apply - and is
  // turned into an ordinary mesh under the Head bone named "Hair", so the usual hair rig makes it sway. The face part's
  // centre is kept as the skull centre the hair rig measures from.
  function splitMixamoHair(src, B) {
    src.updateMatrixWorld(true);
    const v = new V3(), parts = [];
    src.traverse(o => {
      if (!o.isSkinnedMesh) return;
      const hi = o.skeleton.bones.indexOf(B.head);
      if (hi < 0) return;
      const g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, p = g.attributes.position;
      // (the attributes may be interleaved and normalised, so read them through getX..getW; r147 has no getComponent)
      const I = [si.getX, si.getY, si.getZ, si.getW], W = [sw.getX, sw.getY, sw.getZ, sw.getW];
      let onHead = 0;
      for (let i = 0; i < p.count; i++) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (I[k].call(si, i) === hi) w += W[k].call(sw, i);
        if (w > 0.5) onHead++;
      }
      if (onHead < p.count * 0.85) return;
      const box = new THREE.Box3();
      for (let i = 0; i < p.count; i++) box.expandByPoint(o.boneTransform(i, v.fromBufferAttribute(p, i)).applyMatrix4(o.matrixWorld));
      parts.push({ o, box });
    });
    if (parts.length < 2) return;
    parts.sort((a, b) => b.box.max.y - a.box.max.y);
    const hair = parts[0].o, toHead = new THREE.Matrix4().copy(B.head.matrixWorld).invert();
    const geo = hair.geometry.clone(), p = geo.attributes.position, nr = geo.attributes.normal, w = new V3(), q = new V3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      // normals go through the same transform (as the step from the vertex to a point just along its normal), so the
      // model's own smooth shading survives instead of being recomputed with hard edges at every UV seam
      if (nr) { w.fromBufferAttribute(nr, i).multiplyScalar(0.01).add(v); hair.boneTransform(i, w).applyMatrix4(hair.matrixWorld).applyMatrix4(toHead); }
      hair.boneTransform(i, v).applyMatrix4(hair.matrixWorld).applyMatrix4(toHead);
      p.setXYZ(i, v.x, v.y, v.z);
      if (nr) { q.subVectors(w, v).normalize(); nr.setXYZ(i, q.x, q.y, q.z); }
    }
    geo.deleteAttribute('skinIndex'); geo.deleteAttribute('skinWeight');
    if (!nr) geo.computeVertexNormals();
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, hair.material);
    mesh.name = 'Hair'; mesh.userData.wig = true;   // a whole hairdo: the hair rig sways it, it never swings as one piece
    B.head.add(mesh); hair.parent.remove(hair);
    // the skull: the biggest of the other head parts (tiny bits such as a stray strand are skipped)
    const skull = parts.slice(1).sort((a, b) => b.o.geometry.attributes.position.count - a.o.geometry.attributes.position.count)[0];
    B.head.userData.skullCentre = skull.box.getCenter(new V3());
    B.head.userData.facePart = skull.o;
  }

  // Spiky hair that stands up (nothing hangs below mid-head for rigHangingHair to swing): the hair beyond the skull is
  // skinned to short chains rising from the skull centre, one per slice around the head, so the spikes lean back in the
  // wind and are flung out through turns, the tips more than the roots.
  function rigSpikyHair(head) {
    let mesh = null;
    head.children.forEach(o => { if (o.isMesh && !o.isSkinnedMesh && /^Hair/i.test(o.name)) mesh = o; });
    if (!mesh || !head.userData.skullCentre) return null;
    head.updateMatrixWorld(true);
    const c = head.worldToLocal(head.userData.skullCentre.clone()), geo = mesh.geometry, p = geo.attributes.position, n = p.count, v = new V3();
    let R = 0;
    for (let i = 0; i < n; i++) R = Math.max(R, v.fromBufferAttribute(p, i).distanceTo(c));
    if (!R) return null;
    const K = 5, r0 = R * 0.55;   // slices around the head; nothing within r0 of the centre (the scalp) moves
    const anchor = new THREE.Bone(); anchor.position.copy(c); head.add(anchor);
    const bones = [anchor], chains = [];
    for (let k = 0; k < K; k++) {
      const a = new THREE.Bone(); a.position.copy(c); head.add(a);
      const b = new THREE.Bone(); b.position.set(0, R * 0.45, 0); a.add(b);
      bones.push(a, b);
      chains.push({ side: 0, up: true, phase: k * 1.3, amp: 0.75, segs: [a, b].map(g => ({ g, ax: 0, az: 0, vx: 0, vz: 0 })) });
    }
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(p, i).sub(c);
      const d = v.length(), t = smooth01(r0, R * 0.85, d), u = smooth01(R * 0.7, R, d);
      const s = ((Math.atan2(v.x, v.z) / (Math.PI * 2) + 1) % 1) * K, k0 = Math.floor(s) % K, k1 = (k0 + 1) % K, f = s - Math.floor(s);
      const w = [[0, 1 - t], [1 + k0 * 2, t * (1 - u) * (1 - f)], [2 + k0 * 2, t * u * (1 - f)], [1 + k1 * 2, t * (1 - u) * f], [2 + k1 * 2, t * u * f]]
        .sort((x, y) => y[1] - x[1]).slice(0, 4);
      const sum = w.reduce((q, e) => q + e[1], 0) || 1;
      w.forEach((e, j) => { si[i * 4 + j] = e[0]; sw[i * 4 + j] = e[1] / sum; });
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    const skinned = new THREE.SkinnedMesh(geo, mesh.material);
    skinned.name = mesh.name; skinned.castShadow = mesh.castShadow; skinned.frustumCulled = false;
    skinned.position.copy(mesh.position); skinned.quaternion.copy(mesh.quaternion); skinned.scale.copy(mesh.scale);
    head.add(skinned); head.remove(mesh);
    head.updateMatrixWorld(true);
    skinned.bind(new THREE.Skeleton(bones));
    return chains;
  }

  // Blinking for a model whose eyes are painted into the face texture (e.g. from Tripo). Worked out once per model:
  //   1. the face part is drawn from the front, unlit, so the picture shows the painted face;
  //   2. each eye is traced from its iris (the blue/violet blob) outward through everything that is not skin - the
  //      whites, the dark rim and lashes - kept inside a box around the iris so the brow is left alone;
  //   3. on that picture the eyes are filled in from the skin around them, a pixel ring at a time, and a closed-lid line
  //      is drawn along the lower part of each eye, thick in the middle and fine at the corners;
  //   4. a copy of the face texture takes those pixels wherever its texels land inside an eye (found by drawing the face
  //      in texture space with each texel's front-picture position as its colour).
  // While blinking, the face part simply wears the copy (the usual open/shut map swap in PB.animateRider), so the lids
  // are painted on the skin itself: same shading, no seams.
  let blinkRenderer = null;
  const blinkCache = new WeakMap();   // face geometry -> { shut, normal } or null
  // A hand-drawn closed-eye picture, models/<id>-blink.png, replaces the automatic lids: it is the front view of the face
  // (PB.faceFront(id) draws it, 1024 x 1024) with the eyes painted shut. It is laid onto the face texture the same way.
  // the front view of a Mixamo racer's face part to paint closed eyes on (a canvas); shut: with the automatic lids drawn in
  PB.faceFront = function (id, shut) {
    const def = PB.CHARACTERS.find(c => c.id === id), m = def && def._gltf && PB.buildRacerModel(def);
    const face = m && m.head.userData.facePart;
    if (!face) return null;
    m.rider.position.set(0, 0, 0); m.rider.rotation.set(0, 0, 0); m.root.updateMatrixWorld(true);   // as when it was built
    return buildBlink(face, null, shut ? 'shut' : true);
  };
  function autoBlink(head, def) {
    const face = head.userData.facePart;
    if (!face || !face.material || !face.material.map || !face.material.map.image) return null;
    let res = blinkCache.get(face.geometry);
    if (res === undefined) {
      try { res = buildBlink(face, def && def._blinkImg); }
      catch (e) { console.warn('blink:', e); res = null; }
      blinkCache.set(face.geometry, res);
    }
    if (!res) return null;
    const mat = face.material, open = mat.map, shut = res.shut;
    if (res.normal) mat.normalMap = res.normal;
    mat.userData.maps = [open, shut];
    return { mat, open, shut };
  }
  function buildBlink(face, hand, exportOnly) {
    const g = face.geometry, p = g.attributes.position, uv = g.attributes.uv, n = p.count, v = new V3();
    if (!uv) return null;
    // the face part in the world (= rider space: +Y up, facing +Z), where its bones put it
    face.updateMatrixWorld(true);
    const P = new Float32Array(n * 3), box = new THREE.Box3();
    for (let i = 0; i < n; i++) { face.boneTransform(i, v.fromBufferAttribute(p, i)).applyMatrix4(face.matrixWorld); v.toArray(P, i * 3); box.expandByPoint(v); }
    const idx = g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i);
    const S = hand || exportOnly ? 1024 : 512, x0 = box.min.x, x1 = box.max.x, y0 = box.min.y, y1 = box.max.y;
    const fx = X => (X - x0) / (x1 - x0) * S, fy = Y => (y1 - Y) / (y1 - y0) * S;   // world -> front picture pixel
    if (!blinkRenderer) blinkRenderer = new THREE.WebGLRenderer({ alpha: true, preserveDrawingBuffer: true });
    const R = blinkRenderer;
    // 1. front picture
    const flat = new THREE.BufferGeometry();
    flat.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); flat.setAttribute('uv', uv); flat.setIndex(idx);
    const scene = new THREE.Scene(), front = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: face.material.map }));
    scene.add(front);
    const cam = new THREE.OrthographicCamera(x0, x1, y1, y0, -100, 100); cam.position.set(0, 0, 50); cam.lookAt(0, 0, 0);
    R.setSize(S, S); R.outputEncoding = THREE.sRGBEncoding; R.setClearColor(0, 0); R.setRenderTarget(null);
    R.render(scene, cam);
    const fc = document.createElement('canvas'); fc.width = fc.height = S;
    const fctx = fc.getContext('2d', { willReadFrequently: true }); fctx.drawImage(R.domElement, 0, 0);
    const img = fctx.getImageData(0, 0, S, S), px = img.data;
    flat.dispose(); front.material.dispose();
    if (exportOnly === true) return fc;   // the plain front view
    let grown, shutPx;
    if (hand) {
      // a hand-drawn closed-eye picture of the same front view: the eyes are wherever it differs from the face
      const hc = document.createElement('canvas'); hc.width = hc.height = S;
      const hx = hc.getContext('2d', { willReadFrequently: true }); hx.drawImage(hand, 0, 0, S, S);
      shutPx = hx.getImageData(0, 0, S, S).data;
      const diff = new Uint8Array(S * S);
      for (let j = 0; j < S * S; j++) {
        if (px[j * 4 + 3] < 200) continue;
        if (Math.abs(px[j * 4] - shutPx[j * 4]) + Math.abs(px[j * 4 + 1] - shutPx[j * 4 + 1]) + Math.abs(px[j * 4 + 2] - shutPx[j * 4 + 2]) > 45) diff[j] = 1;
      }
      grown = new Uint8Array(diff);
      for (let j = 0; j < S * S; j++) if (diff[j]) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const x = (j % S) + dx, y = ((j / S) | 0) + dy; if (x >= 0 && x < S && y >= 0 && y < S && px[(y * S + x) * 4 + 3] > 200) grown[y * S + x] = 1;
      }
    } else {
    const on = j => px[j * 4 + 3] > 200;
    const skin = j => { const r = px[j * 4], gg = px[j * 4 + 1], b = px[j * 4 + 2]; return r > 105 && r - b > 20 && r >= gg; };
    const blue = j => { const r = px[j * 4], gg = px[j * 4 + 1], b = px[j * 4 + 2]; return on(j) && b > 90 && b > r + 25 && b > gg + 15; };
    // irises: the biggest blue/violet blob each side of the centre line, in the middle band of the face
    const lab = new Int32Array(S * S).fill(-1), comps = [];
    const grow = (seed, ok, id, keep) => {   // flood fill from seed over ok(); returns the region's bounds
      const c = { n: 0, sx: 0, x0: S, x1: 0, y0: S, y1: 0 }, st = [seed]; lab[seed] = id;
      while (st.length) {
        const q = st.pop(), qx = q % S, qy = (q / S) | 0;
        c.n++; c.sx += qx; c.x0 = Math.min(c.x0, qx); c.x1 = Math.max(c.x1, qx); c.y0 = Math.min(c.y0, qy); c.y1 = Math.max(c.y1, qy);
        if (keep) keep(q);
        for (const d of [-1, 1, -S, S]) { const r = q + d; if (r >= 0 && r < S * S && lab[r] !== id && Math.abs((r % S) - qx) <= 1 && ok(r)) { lab[r] = id; st.push(r); } }
      }
      return c;
    };
    for (let y = Math.floor(S * 0.2); y < S * 0.85; y++) for (let x = 0; x < S; x++) {
      const j = y * S + x;
      if (lab[j] < 0 && blue(j)) comps.push(grow(j, blue, comps.length));
    }
    const mid = S / 2, pick = s => comps.filter(c => Math.sign(c.sx / c.n - mid) === s && c.n > 40).sort((a, b) => b.n - a.n)[0];
    const irises = [pick(-1), pick(1)];
    if (!irises[0] || !irises[1]) return null;
    // 2. each eye: from the iris out through everything that is not skin, inside a box around the iris
    const mask = new Uint8Array(S * S), eyes = [];
    irises.forEach((c, k) => {
      const cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2, hw = (c.x1 - c.x0) / 2 + 1, hh = (c.y1 - c.y0) / 2 + 1;
      const bx0 = cx - hw * 3.2, bx1 = cx + hw * 3.2, by0 = cy - hh * 3.3, by1 = cy + hh * 1.5;
      const id = 1000 + k, seed = Math.round(cy) * S + Math.round(cx);
      const inBox = r => { const rx = r % S, ry = (r / S) | 0; return rx >= bx0 && rx <= bx1 && ry >= by0 && ry <= by1; };
      const e = grow(seed, r => on(r) && inBox(r) && !skin(r), id, q => { mask[q] = 1; });
      e.k = k; e.cx = cx; e.cy = cy; e.hw = hw; e.hh = hh; eyes.push(e);
    });
    // a little wider, to take the soft edge of the outline too
    grown = new Uint8Array(mask);
    for (let pass = 0; pass < 2; pass++) {
      const src = pass ? grown.slice() : mask;
      for (let j = 0; j < S * S; j++) if (src[j]) for (const d of [-1, 1, -S, S, -S - 1, -S + 1, S - 1, S + 1]) { const r = j + d; if (r >= 0 && r < S * S && on(r)) grown[r] = 1; }
    }
    // lid colour: the darkest tenth of each eye's pixels (its lash line)
    const dark = [];
    for (let j = 0; j < S * S; j++) if (mask[j]) dark.push(j);
    dark.sort((a, b) => (px[a * 4] + px[a * 4 + 1] + px[a * 4 + 2]) - (px[b * 4] + px[b * 4 + 1] + px[b * 4 + 2]));
    let lr = 0, lg = 0, lb = 0; const nd = Math.max(1, dark.length / 10 | 0);
    for (let i = 0; i < nd; i++) { lr += px[dark[i] * 4]; lg += px[dark[i] * 4 + 1]; lb += px[dark[i] * 4 + 2]; }
    const lid = `rgb(${lr / nd | 0},${lg / nd | 0},${lb / nd | 0})`;
    // 3. fill the eyes smoothly from the skin around them: start from the average skin and relax each pixel toward its
    //    neighbours many times over (a diffusion), with the skin pixels round the edge held fixed; hair, brows and gaps
    //    next to the eye are left out, so only skin colours flow in
    const src = new Uint8Array(S * S);
    for (let j = 0; j < S * S; j++) src[j] = on(j) && !grown[j] && skin(j) ? 1 : 0;
    const holes = []; let ar = 0, ag = 0, ab = 0, an = 0;
    for (let j = 0; j < S * S; j++) {
      if (!grown[j]) continue;
      holes.push(j);
      for (const d of [-1, 1, -S, S]) { const q = j + d; if (q >= 0 && q < S * S && src[q]) { ar += px[q * 4]; ag += px[q * 4 + 1]; ab += px[q * 4 + 2]; an++; } }
    }
    if (!an) return null;
    const F = new Float32Array(S * S * 3);
    for (let j = 0; j < S * S; j++) { F[j * 3] = px[j * 4]; F[j * 3 + 1] = px[j * 4 + 1]; F[j * 3 + 2] = px[j * 4 + 2]; }
    for (const j of holes) { F[j * 3] = ar / an; F[j * 3 + 1] = ag / an; F[j * 3 + 2] = ab / an; }
    for (let it = 0, its = 300 * (S / 512) ** 2; it < its; it++) {   // more passes for a bigger picture
      for (const j of holes) {
        let r = 0, gg = 0, b = 0, c = 0;
        for (const d of [-1, 1, -S, S]) { const q = j + d; if (q >= 0 && q < S * S && (src[q] || grown[q])) { r += F[q * 3]; gg += F[q * 3 + 1]; b += F[q * 3 + 2]; c++; } }
        if (c) { F[j * 3] = r / c; F[j * 3 + 1] = gg / c; F[j * 3 + 2] = b / c; }
      }
    }
    for (const j of holes) { px[j * 4] = F[j * 3]; px[j * 4 + 1] = F[j * 3 + 1]; px[j * 4 + 2] = F[j * 3 + 2]; px[j * 4 + 3] = 255; }
    fctx.putImageData(img, 0, 0);
    // closed lids: a thin line through the lower part of each eye, following its shape, a little fuller in the middle;
    // only across the eye itself (columns near the iris, rows below the brow line), not stray strokes the trace caught
    fctx.fillStyle = lid;
    for (const e of eyes) {
      const lx0 = Math.max(e.x0, Math.round(e.cx - e.hw * 2.5)), lx1 = Math.min(e.x1, Math.round(e.cx + e.hw * 2.5));
      const ytop = Math.round(e.cy - e.hh * 2.0), w = lx1 - lx0, h = e.hh * 2;
      for (let x = lx0; x <= lx1; x++) {
        let top = -1, bot = -1;
        for (let y = Math.max(e.y0, ytop); y <= e.y1; y++) if (mask[y * S + x]) { if (top < 0) top = y; bot = y; }
        if (top < 0) continue;
        const t = (x - lx0) / Math.max(1, w), thick = 0.8 + h * 0.035 * Math.sqrt(Math.sin(Math.PI * t));
        const y = top + (bot - top) * 0.6;
        fctx.beginPath(); fctx.arc(x, y, thick, 0, Math.PI * 2); fctx.fill();
      }
    }
    if (exportOnly === 'shut') return fc;   // the automatic closed eyes, as a starting point to paint over
    shutPx = fctx.getImageData(0, 0, S, S).data;
    }
    // 4. texture space: every texel's front-picture position (and whether its triangle faces the front)
    const map = face.material.map, W = map.image.width, H = map.image.height;
    const fpos = [], fuv = [], a = new V3(), b = new V3(), c = new V3(), nn = new V3();
    for (let t = 0; t < idx.length; t += 3) {
      a.fromArray(P, idx[t] * 3); b.fromArray(P, idx[t + 1] * 3); c.fromArray(P, idx[t + 2] * 3);
      nn.subVectors(c, b).cross(v.subVectors(a, b)).normalize();
      const facing = nn.z > 0.2 ? 1 : 0;
      for (const [q, vi] of [[a, idx[t]], [b, idx[t + 1]], [c, idx[t + 2]]]) { fpos.push(fx(q.x) / S, fy(q.y) / S, facing); fuv.push(uv.getX(vi), uv.getY(vi)); }
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(fuv, 2));
    const tm = new THREE.ShaderMaterial({
      vertexShader: 'varying vec3 vF; void main(){ vF = position; gl_Position = vec4(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 0.0, 1.0); }',
      fragmentShader: 'varying vec3 vF; void main(){ gl_FragColor = vec4(vF, 1.0); }', side: THREE.DoubleSide });
    const tmesh = new THREE.Mesh(tg, tm); tmesh.frustumCulled = false;   // its "positions" are picture coordinates, not 3D
    const ts = new THREE.Scene(); ts.add(tmesh);
    const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    R.setRenderTarget(rt); R.setClearColor(0, 0); R.clear(); R.render(ts, cam); R.setRenderTarget(null);
    const buf = new Float32Array(W * H * 4); R.readRenderTargetPixels(rt, 0, 0, W, H, buf);
    rt.dispose(); tg.dispose(); tm.dispose();
    // the copy of the texture, with the eyes' texels taken from the closed-eye picture
    const tc = document.createElement('canvas'); tc.width = W; tc.height = H;
    const tctx = tc.getContext('2d'); tctx.drawImage(map.image, 0, 0);
    const td = tctx.getImageData(0, 0, W, H), tp = td.data;
    let changed = 0;
    for (let row = 0; row < H; row++) for (let col = 0; col < W; col++) {
      const k = ((H - 1 - row) * W + col) * 4;   // render target rows run bottom-up; the texture's top row is v = 0
      if (buf[k + 3] < 0.5 || buf[k + 2] < 0.5) continue;
      const sx = Math.min(S - 1, Math.max(0, Math.round(buf[k] * S))), sy = Math.min(S - 1, Math.max(0, Math.round(buf[k + 1] * S))), j = sy * S + sx;
      if (!grown[j]) continue;
      const o = (row * W + col) * 4;
      tp[o] = shutPx[j * 4]; tp[o + 1] = shutPx[j * 4 + 1]; tp[o + 2] = shutPx[j * 4 + 2];
      changed++;
    }
    if (!changed) return null;
    // Tripo's atlas is cut into many small islands, and the texels just outside a triangle (the island's padding) are
    // still blended in when the texture is drawn: carry the new colours a few texels out past the islands' edges
    const done = new Uint8Array(W * H), covered = new Uint8Array(W * H);
    for (let row = 0; row < H; row++) for (let col = 0; col < W; col++) {
      const k = ((H - 1 - row) * W + col) * 4;
      if (buf[k + 3] >= 0.5) covered[row * W + col] = 1;
    }
    for (let row = 0; row < H; row++) for (let col = 0; col < W; col++) {
      const k = ((H - 1 - row) * W + col) * 4;
      if (buf[k + 3] < 0.5 || buf[k + 2] < 0.5) continue;
      const sx = Math.min(S - 1, Math.max(0, Math.round(buf[k] * S))), sy = Math.min(S - 1, Math.max(0, Math.round(buf[k + 1] * S)));
      if (grown[sy * S + sx]) done[row * W + col] = 1;
    }
    for (let pass = 0; pass < 4; pass++) {
      const add = [];
      for (let t = 0; t < W * H; t++) {
        if (done[t] || covered[t]) continue;
        const tx = t % W; let r = 0, gg = 0, b = 0, c = 0;
        for (const d of [-1, 1, -W, W]) { const q = t + d; if (q >= 0 && q < W * H && Math.abs((q % W) - tx) <= 1 && done[q]) { r += tp[q * 4]; gg += tp[q * 4 + 1]; b += tp[q * 4 + 2]; c++; } }
        if (c) add.push([t, r / c, gg / c, b / c]);
      }
      for (const [t, r, gg, b] of add) { tp[t * 4] = r; tp[t * 4 + 1] = gg; tp[t * 4 + 2] = b; done[t] = 1; }
    }
    tctx.putImageData(td, 0, 0);
    const shut = new THREE.CanvasTexture(tc);
    shut.flipY = map.flipY; shut.encoding = map.encoding; shut.wrapS = map.wrapS; shut.wrapT = map.wrapT;
    shut.minFilter = map.minFilter; shut.magFilter = map.magFilter; shut.anisotropy = map.anisotropy;
    // the normal map carries the painted eyes as relief too, which would show through the closed lids: flatten it there
    // (the open eyes are painted colour anyway, so they lose nothing that matters)
    let normal = null;
    const nm = face.material.normalMap;
    if (nm && nm.image) {
      const NW = nm.image.width, NH = nm.image.height, nc = document.createElement('canvas'); nc.width = NW; nc.height = NH;
      const nctx = nc.getContext('2d'); nctx.drawImage(nm.image, 0, 0);
      const nd = nctx.getImageData(0, 0, NW, NH), np = nd.data;
      for (let row = 0; row < NH; row++) for (let col = 0; col < NW; col++) {
        if (!done[Math.min(H - 1, row * H / NH | 0) * W + Math.min(W - 1, col * W / NW | 0)]) continue;
        const o = (row * NW + col) * 4; np[o] = 128; np[o + 1] = 128; np[o + 2] = 255;
      }
      nctx.putImageData(nd, 0, 0);
      normal = new THREE.CanvasTexture(nc);
      normal.flipY = nm.flipY; normal.encoding = nm.encoding; normal.wrapS = nm.wrapS; normal.wrapT = nm.wrapT;
    }
    return { shut, normal };
  }

  // after poseBody: carry the proxy pose over to the bones
  function applyRetarget(R) {
    const T = R.retarget, q = T.q;
    T.rider.updateMatrixWorld(true);
    // hips follow the pelvis (crouch, lean), so the whole skeleton drops into the squat
    const hp = T.v.copy(T.hipsRest).add(R.pelvis.position).sub(T.pelvisRest);
    T.hips.position.copy(T.hips.parent.worldToLocal(T.rider.localToWorld(hp)));
    T.hips.updateWorldMatrix(false, true);
    for (const L of T.links) {
      L.proxy.getWorldQuaternion(q).multiply(L.C);                                  // the bone's new world rotation
      L.bone.quaternion.copy(L.bone.parent.getWorldQuaternion(T.q2).invert().multiply(q));
      L.bone.updateWorldMatrix(false, true);
    }
  }

  // the glowing parts of a texture: bright, strongly coloured pixels (neon) kept, everything else black; once per texture
  const neonCache = new WeakMap();
  function neonMap(map) {
    if (neonCache.has(map)) return neonCache.get(map);
    let out = null;
    const img = map.image;
    if (img && img.width) {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
      let lit = 0;
      for (let i = 0; i < p.length; i += 4) {
        const r = p[i], g = p[i + 1], b = p[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        const s = mx ? (mx - mn) / mx : 0, v = mx / 255;
        // neon: vivid and bright; skin and other warm, soft tones (red well above blue, little saturation) stay dark
        const k = Math.max(0, Math.min(1, (s - 0.45) / 0.25)) * Math.max(0, Math.min(1, (v - 0.55) / 0.25)) * (b > 90 || g > 150 ? 1 : 0.3);
        p[i] = r * k; p[i + 1] = g * k; p[i + 2] = b * k; p[i + 3] = 255;
        if (k > 0.5) lit++;
      }
      if (lit > 20) {
        x.putImageData(d, 0, 0);
        out = new THREE.CanvasTexture(c);
        out.flipY = map.flipY; out.encoding = map.encoding; out.wrapS = map.wrapS; out.wrapT = map.wrapT;
      }
    }
    neonCache.set(map, out);
    return out;
  }

  function buildGltfRider(def) {
    const src = def._gltf.clone(true);
    src.traverse(o => {   // drop glTF extras (userData) so nothing exported from the game is mistaken for live data
      o.userData = {};
      (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []).forEach(m => { m.userData = {}; });
    });
    if (PB.looks) PB.looks.clothe(src, def);   // the outfit's colours, cloth and hair (js/skins.js)
    const rider = new THREE.Group(); rider.name = 'Rider';
    // a Mixamo-rigged model is turned to face +Z like every other racer
    const mixamo = findMixamo(src);
    if (mixamo) {
      // clone(true) copies the bones but leaves each skinned mesh bound to the original skeleton: rebind to the copies
      const byName = new Map(); src.traverse(o => { if (o.isBone) byName.set(o.name, o); });
      src.traverse(o => {
        if (!o.isSkinnedMesh) return;
        const sk = o.skeleton;
        o.bind(new THREE.Skeleton(sk.bones.map(b => byName.get(b.name) || b), sk.boneInverses.map(m => m.clone())), o.bindMatrix);
      });
      // turn the model about Y so its right-to-left hip line runs along +X, i.e. it faces +Z (exports may face -Z or +-X)
      src.updateMatrixWorld(true);
      const d = mixamo.thighL.getWorldPosition(new V3()).sub(mixamo.thighR.getWorldPosition(new V3()));
      src.rotation.y = Math.atan2(d.z, d.x);
      src.updateMatrixWorld(true);
    }
    // size it so the feet sit on the board and the character is chibi-height, whatever units it was made in.
    // A skinned body is measured where its bones actually put it: its raw vertices may sit somewhere else entirely.
    const box = new THREE.Box3();
    if (mixamo) {
      const v = new V3();
      src.traverse(o => {
        if (!o.isSkinnedMesh) return;
        const p = o.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) box.expandByPoint(o.boneTransform(i, v.fromBufferAttribute(p, i)).applyMatrix4(o.matrixWorld));
      });
      src.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) box.expandByObject(o); });
    } else box.setFromObject(src);
    const size = box.getSize(new V3());
    // def.scale: a racer whose tall hair counts toward RIDER_HEIGHT (Dusk's spikes) would otherwise come out small
    const k = size.y > 0 ? RIDER_HEIGHT * (def.scale || 1) / size.y : 1;
    src.scale.multiplyScalar(k);
    src.userData.riderScale = def.scale || 1;
    src.position.set(-(box.min.x + size.x / 2) * k, -box.min.y * k, -(box.min.z + size.z / 2) * k);
    rider.add(src);
    src.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true;
      // lit Blender materials get the same soft, slightly glossy look as the code-built racers (keeping colour, texture
      // and normal map); unlit ones (e.g. a painted face) stay as they are
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      // an untextured material with a strong Emission colour in Blender is a neon light: it keeps its glow
      const lit = m => !m.map && m.emissive && m.emissive.r + m.emissive.g + m.emissive.b > 0.3;
      const softMats = mats.map(m => m.isMeshStandardMaterial ? new THREE.MeshStandardMaterial({
        color: m.color, map: m.map, normalMap: m.normalMap, normalScale: m.normalScale, roughness: Math.min(0.85, Math.max(0.4, m.roughness)),
        metalness: 0, emissive: lit(m) ? m.emissive : m.map ? 0x0b0b0b : m.color.clone().multiplyScalar(0.07),
        // (Blender's Emission Strength above 1 is kept, up to 4, so a dark colour such as pink can still reach the bloom)
        emissiveIntensity: lit(m) ? Math.min(4, m.emissiveIntensity) * (def.neonGlow || 1) : 1, vertexColors: m.vertexColors,
        transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side }) : m);
      o.material = Array.isArray(o.material) ? softMats : softMats[0];
      // def.neonGlow: the neon painted on the model (knee lights, glove lights, suit stripes) glows, so a dark outfit
      // still reads on dark tracks (and catches the bloom)
      if (def.neonGlow) softMats.forEach(m => {
        const em = m.isMeshStandardMaterial && m.map && neonMap(m.map);
        if (em) { m.emissiveMap = em; m.emissive.set(0xffffff); m.emissiveIntensity = def.neonGlow; }
      });
    });
    smoothTemplateBody(src);
    if (PB.looks && def.outfit) PB.looks.wrapCloth(src);
    if (mixamo) splitMixamoHair(src, mixamo);
    const find = name => src.getObjectByName(name) || new THREE.Object3D();   // missing part: animate a dummy
    const upper = find('Upper');
    const head = mixamo ? mixamo.head : find('Head');
    // a "Hair" mesh that covers the head is a whole hairdo (e.g. a sculpted wig), not a lock that swings from its root:
    // it belongs to the head (re-attached there, keeping its place, if it was made outside Head) and does not sway
    const wigs = new Set();
    src.updateMatrixWorld(true);
    const headCentre = new THREE.Box3();
    head.traverse(o => { if (o.isMesh && !/^Hair/i.test(o.name)) headCentre.expandByObject(o); });
    const hc = headCentre.isEmpty() ? head.getWorldPosition(new V3()) : headCentre.getCenter(new V3());
    src.traverse(o => { if (o.isMesh && /^Hair/i.test(o.name) && (o.userData.wig || new THREE.Box3().setFromObject(o).containsPoint(hc))) wigs.add(o); });
    wigs.forEach(o => { let p = o.parent; while (p && p !== head) p = p.parent; if (!p) head.attach(o); });
    const hair = [];
    src.traverse(o => { if (/^Hair/i.test(o.name) && !wigs.has(o)) hair.push({ g: o, side: Math.sign(o.position.x), w: 1, z: o.rotation.z, x: o.rotation.x }); });
    head.userData.sway = hair;
    head.userData.face = null;
    // a mesh named "Face" over the head: the game paints the face onto it and blinks by swapping to a closed frame
    let faceMesh = null;
    src.traverse(o => { if (!faceMesh && o.isMesh && /^Face/i.test(o.name)) faceMesh = o; });
    if (!faceMesh) { const f = src.getObjectByName('Face'); if (f) f.traverse(o => { if (!faceMesh && o.isMesh) faceMesh = o; }); }
    // Leaf's decal has a generic mesh name. Keep its original painted artwork.
    const unnamedDecal = !faceMesh;
    if (unnamedDecal) head.traverse(o => { if (o.isMesh && o.material.name === 'FaceMat' && o.material.map) faceMesh = o; });
    if (faceMesh) {
      const artImg = (unnamedDecal || [faceMesh.name, faceMesh.parent && faceMesh.parent.name].some(n => /^FaceArt/i.test(n || ''))) &&
        faceMesh.material && faceMesh.material.map && faceMesh.material.map.image;
      // models/<id>-blink.png, when there is one, is that same face texture drawn with the eyes closed
      const { open, shut } = !artImg ? { open: PB.paintFaceDecal(def, false), shut: PB.paintFaceDecal(def, true) }
        : def._blinkImg ? { open: artTexture(artImg), shut: artTexture(def._blinkImg) } : faceArtFrames(artImg);
      const mat = new THREE.MeshBasicMaterial({ map: open, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      mat.userData.maps = [open, shut];
      faceMesh.material = mat; faceMesh.castShadow = false; faceMesh.renderOrder = 2;
      head.userData.face = { mat, open, shut, makeWink: artImg ? null : () => PB.paintFaceDecal(def, 'wink') };
    }
    if (mixamo && !head.userData.face) head.userData.face = autoBlink(head, def);   // eyes painted into the face texture
    if (def.neonGlow && mixamo) {   // the glow is for the outfit: not the face (its eyes would shine through the lids) or hair
      const unglow = m => { if (m && m.emissiveMap) { m.emissiveMap = null; m.emissive.setHex(0x0b0b0b); m.emissiveIntensity = 1; m.needsUpdate = true; } };
      if (head.userData.facePart) unglow(head.userData.facePart.material);
      head.traverse(o => { if (o.isMesh) unglow(o.material); });
    }
    // hair that hangs gets swinging chains; hair that stands up (nothing below mid-head) gets the spiky rig instead,
    // measured from the skull (the HeadSkin/Face pieces, for a game-layout model)
    if (!head.userData.skullCentre) {
      const sk = new THREE.Box3();
      head.traverse(o => { if (o.isMesh && /^(HeadSkin|Face)/i.test(o.name)) sk.expandByObject(o); });
      if (!sk.isEmpty()) head.userData.skullCentre = sk.getCenter(new V3());
    }
    head.userData.braids = rigHangingHair(src, head) || rigSpikyHair(head);
    if (mixamo) {   // poses drive proxy joints; the head proxy carries the real head's hair, face and braids
      const r = rigMixamo(src, rider, mixamo);
      r.head.userData = head.userData;
      return { rider, legs: r.legs, upper: r.upper, head: r.head, arms: r.arms, wings: [], rig: r.rig, hipY: r.hipY };
    }
    const legsNode = find('Legs'), arms = [find('ArmR'), find('ArmL')];
    const rig = legsNode.parent ? rigGltfBody(src, legsNode, arms) : null;
    // objects named WingL / WingR flap around their origin (put it where the wing meets the back)
    const wings = [];
    for (const [name, s] of [['WingL', 1], ['WingR', -1]]) {
      const w = src.getObjectByName(name);
      if (!w) continue;
      w.userData.keep = true;   // never merged into the body, or it could not move
      w.traverse(o => { if (o.isMesh) o.userData.keep = true; });
      wings.push(wingRig(w, s));
    }
    return { rider, legs: legsNode, upper, head, arms, wings, rig, hipY: upper.position.y };
  }

  // Blender hair moves at load time, with nothing needed in Blender: the hair mesh under Head (a sculpted wig, say) is
  // turned into a skinned mesh with chains of bones that PB.animateRider swings with the same springs as the code-built
  // braids. A long braid or ponytail (one strand hanging below the rest of the hair) gets a chain of its own; the rest
  // of the hair below mid-head gets six chains spaced around the head, each vertex blended between the two nearest,
  // so long hair flows as one sheet.
  const rigCache = new WeakMap();   // geometry -> rig data (joints in Head space, skin attributes, chains) or null
  function rigHangingHair(src, head) {
    src.updateMatrixWorld(true);
    const toModel = new THREE.Matrix4().copy(src.matrixWorld).invert();
    const modelOf = o => new THREE.Matrix4().multiplyMatrices(toModel, o.matrixWorld);
    const H = new THREE.Box3().setFromObject(src).getSize(new V3()).y / src.scale.y;   // model height, model units
    // the hair: the mesh under Head (not the face or skin) that reaches lowest
    let hair = null;
    const skull = new THREE.Box3();
    head.traverse(o => {
      if (!o.isMesh || o.isSkinnedMesh) return;
      if (/^(Face|HeadSkin)/i.test(o.name)) { skull.expandByObject(o); return; }
      const m = modelOf(o), p = o.geometry.attributes.position, v = new V3();
      let lo = Infinity;
      for (let i = 0; i < p.count; i++) lo = Math.min(lo, v.fromBufferAttribute(p, i).applyMatrix4(m).y);
      if (!hair || lo < hair.lo) hair = { o, m, lo };
    });
    if (!hair) return null;
    const mesh = hair.o, geo = mesh.geometry;
    let rig = rigCache.get(geo);
    if (rig === undefined) {
      const hc = head.userData.skullCentre ? head.userData.skullCentre.clone()
        : skull.isEmpty() ? head.getWorldPosition(new V3()) : skull.getCenter(new V3());
      // a skinned model's raw bounds can be anywhere: measure its height from the size it was scaled to instead
      const h = head.userData.skullCentre ? RIDER_HEIGHT * (src.userData.riderScale || 1) / src.scale.y : H;
      rig = computeHairRig(geo, hair.m, h, modelOf(head), hc.applyMatrix4(toModel));
      rigCache.set(geo, rig);
    }
    if (!rig) return null;
    if (!geo.attributes.skinIndex) { geo.setAttribute('skinIndex', rig.skinIndex); geo.setAttribute('skinWeight', rig.skinWeight); }
    // bones live under Head so the hair follows it; bone 0 is a fixed anchor for everything that does not move
    const bones = rig.joints.map((j, i) => { const b = new THREE.Bone(); b.name = 'HairBone' + i; return b; });
    rig.joints.forEach((j, i) => {
      const par = rig.parent[i];
      (par < 0 ? head : bones[par]).add(bones[i]);
      bones[i].position.copy(j); if (par >= 0) bones[i].position.sub(rig.joints[par]);
    });
    const skinned = new THREE.SkinnedMesh(geo, mesh.material);
    skinned.name = mesh.name; skinned.castShadow = mesh.castShadow; skinned.renderOrder = mesh.renderOrder;
    skinned.position.copy(mesh.position); skinned.quaternion.copy(mesh.quaternion); skinned.scale.copy(mesh.scale);
    mesh.parent.add(skinned); mesh.parent.remove(mesh);
    skinned.frustumCulled = false;   // swinging hair can leave the rest-pose bounds
    src.updateMatrixWorld(true);
    skinned.bind(new THREE.Skeleton(bones));
    return rig.chains.map(c => ({ side: c.side, phase: c.phase, amp: c.amp, segs: c.bones.map(i => ({ g: bones[i], ax: 0, az: 0, vx: 0, vz: 0 })) }));
  }

  // geometry + matrices -> { joints (Head space), parent, chains, skinIndex, skinWeight } or null when nothing can swing
  function computeHairRig(geo, toModel, H, headToModel, hc) {
    const p = geo.attributes.position, n = p.count, P = new Float32Array(n * 3), v = new V3();
    let tip = 0;
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, i).applyMatrix4(toModel); v.toArray(P, i * 3); if (v.y < P[tip * 3 + 1]) tip = i; }
    const X = i => P[i * 3], Y = i => P[i * 3 + 1], Z = i => P[i * 3 + 2];
    const joints = [new V3()], parent = [-1], chains = [];   // joint 0: the anchor (Head origin, never moves)
    const infl = Array.from({ length: n }, () => []);         // per vertex: [bone, weight] pairs

    // 1. a single strand (braid / ponytail) hanging below the rest of the hair: walk up from the lowest point in thin
    //    slices, following the centre of the strand, until the rest of the hair begins
    const step = 0.025 * H, R = 0.07 * H, trace = [];
    let cx = X(tip), cz = Z(tip);
    for (let k = 0, y = Y(tip); k < 60; k++, y += step) {
      let sx = 0, sz = 0, m = 0;
      for (let i = 0; i < n; i++) {
        if (Y(i) < y || Y(i) >= y + step || (X(i) - cx) ** 2 + (Z(i) - cz) ** 2 > R * R) continue;
        sx += X(i); sz += Z(i); m++;
      }
      if (!m) break;
      cx = sx / m; cz = sz / m; trace.push([cx, y + step / 2, cz]);
    }
    const onStrand = i => trace.some(t => Math.abs(t[1] - Y(i)) < step && (X(i) - t[0]) ** 2 + (Z(i) - t[2]) ** 2 < R * R);
    let strandY = Infinity;
    for (let i = 0; i < n; i++) if (!onStrand(i)) strandY = Math.min(strandY, Y(i));
    const path = trace.filter(t => t[1] < strandY).reverse();   // root -> tip
    let strand = false;
    if (path.length >= 4) {
      path.unshift([path[0][0], strandY, path[0][2]]); path.push([X(tip), Y(tip), Z(tip)]);
      const len = [0]; for (let i = 1; i < path.length; i++) len.push(len[i - 1] + Math.hypot(...[0, 1, 2].map(k => path[i][k] - path[i - 1][k])));
      const total = len[len.length - 1];
      if (total > 0.12 * H) {
        strand = true;
        const N = 5, pts = [];
        for (let j = 0; j <= N; j++) {
          const s = total * j / N; let i = 1; while (i < path.length - 1 && len[i] < s) i++;
          const f = (s - len[i - 1]) / Math.max(1e-6, len[i] - len[i - 1]);
          pts.push(new V3().fromArray(path[i - 1]).lerp(new V3().fromArray(path[i]), Math.min(1, f)));
        }
        const first = joints.length;
        pts.forEach((pt, j) => { joints.push(pt); parent.push(j ? joints.length - 2 : 0); });
        chains.push({ side: Math.sign(pts[0].x - hc.x) || 1, phase: 0, amp: 1, bones: [0, 1, 2, 3, 4].map(j => first + j) });
        const seg = new V3(), d = new V3();
        for (let i = 0; i < n; i++) {
          if (Y(i) >= strandY) continue;
          v.set(X(i), Y(i), Z(i));
          let best = 0, bestD = Infinity, bestT = 0;
          for (let j = 0; j < N; j++) {
            seg.subVectors(pts[j + 1], pts[j]); d.subVectors(v, pts[j]);
            const t = Math.max(0, Math.min(1, d.dot(seg) / seg.lengthSq())), dist = d.addScaledVector(seg, -t).lengthSq();
            if (dist < bestD) { bestD = dist; best = j; bestT = t; }
          }
          const s = best + bestT - 0.5, a = Math.max(0, Math.min(N - 1, Math.floor(s))), b = Math.min(N - 1, a + 1), f = Math.max(0, Math.min(1, s - a));
          infl[i].push([first + a, a === b ? 1 : 1 - f]); if (a !== b) infl[i].push([first + b, f]);
        }
      }
    }

    // 2. the rest of the hair below mid-head: six vertical chains around the head
    const K = 6, N = 4, rootY = hc.y - 0.02 * H;
    const free = i => Y(i) < rootY && !infl[i].length && !(strand && onStrand(i));   // the strand's upper part stays put
    const sectorOf = i => { const a = Math.atan2(X(i) - hc.x, Z(i) - hc.z); return ((a / (2 * Math.PI)) * K + K) % K; };
    const low = new Array(K).fill(rootY), cxk = new Array(K).fill(0), czk = new Array(K).fill(0), cnt = new Array(K).fill(0);
    let anyFree = 0;
    for (let i = 0; i < n; i++) {
      if (!free(i)) continue;
      anyFree++;
      const k = Math.round(sectorOf(i)) % K;
      low[k] = Math.min(low[k], Y(i)); cxk[k] += X(i); czk[k] += Z(i); cnt[k]++;
    }
    const deepest = Math.min(...low);
    if (anyFree && rootY - deepest > 0.08 * H) {
      const segLen = [], first = [];
      for (let k = 0; k < K; k++) {
        const a = k / K * 2 * Math.PI, r = 0.12 * H;
        const jx = cnt[k] ? cxk[k] / cnt[k] : hc.x + Math.sin(a) * r, jz = cnt[k] ? czk[k] / cnt[k] : hc.z + Math.cos(a) * r;
        const L = Math.max(rootY - low[k], 0.1 * H);
        segLen.push(L / N); first.push(joints.length);
        for (let j = 0; j <= N; j++) { joints.push(new V3(jx, rootY - L * j / N, jz)); parent.push(j ? joints.length - 2 : 0); }
        const side = Math.abs(jx - hc.x) > 0.06 * H ? Math.sign(jx - hc.x) : 0;
        chains.push({ side, phase: k * 1.3, amp: 0.8, bones: [0, 1, 2, 3].map(j => first[k] + j) });
      }
      for (let i = 0; i < n; i++) {
        if (!free(i)) continue;
        const u = sectorOf(i), k0 = Math.floor(u) % K, k1 = (k0 + 1) % K, fu = u - Math.floor(u);
        const depth = rootY - Y(i);
        const m = Math.min(1, depth / (0.06 * H));   // ease in just below the pivot line
        for (const [k, wk] of [[k0, 1 - fu], [k1, fu]]) {
          const s = depth / segLen[k] - 0.5, a = Math.max(0, Math.min(N - 1, Math.floor(s))), b = Math.min(N - 1, a + 1), f = Math.max(0, Math.min(1, s - a));
          infl[i].push([first[k] + a, wk * m * (a === b ? 1 : 1 - f)]); if (a !== b) infl[i].push([first[k] + b, wk * m * f]);
        }
        if (m < 1) infl[i].push([0, 1 - m]);
      }
    }
    if (!chains.length) return null;
    // keep the four strongest influences per vertex; everything else rides the anchor
    const skinIndex = new Uint16Array(n * 4), skinWeight = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const w = infl[i].filter(e => e[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4);
      const sum = w.reduce((s, e) => s + e[1], 0);
      if (!sum) { skinWeight[i * 4] = 1; continue; }
      w.forEach((e, j) => { skinIndex[i * 4 + j] = e[0]; skinWeight[i * 4 + j] = e[1] / sum; });
    }
    const fromModel = new THREE.Matrix4().copy(headToModel).invert();
    return { joints: joints.map(j => j.applyMatrix4(fromModel)), parent, chains,
      skinIndex: new THREE.Uint16BufferAttribute(skinIndex, 4), skinWeight: new THREE.Float32BufferAttribute(skinWeight, 4) };
  }

  PB.buildRacerModel = function (def) {
    const root = new THREE.Group();
    root.rotation.order = 'YXZ';
    const body = new THREE.Group();
    root.add(body);
    const board = buildBoard(def);
    board.group.position.y = 0.45;
    body.add(board.group);
    const r = def._gltf ? buildGltfRider(def) : buildRider(def);
    if (PB.looks) PB.looks.accessorize(r.head, def);
    r.rider.position.set(0, 0.62, -0.1);
    r.rider.rotation.y = 0.25;
    body.add(r.rider);
    const shield = new THREE.Mesh(new THREE.SphereGeometry(2.8, 24, 16), glow(0x44ccff, 0.25));
    shield.position.y = 1.7; shield.visible = false;
    body.add(shield);
    // ~70 small meshes per racer -> ~25: merge pieces that never move relative to each other.
    // Flames, hover glow and shield are animated on their own, so they stay separate.
    const keep = new Set([shield, board.hover]);
    board.flames.forEach(f => { keep.add(f.outer); keep.add(f.core); });
    PB.optimize.mergeRigid(root, keep);
    return { root, body, rider: r.rider, legs: r.legs, upper: r.upper, head: r.head, arms: r.arms, hair: r.head.userData.sway,
      braids: r.head.userData.braids || null, rig: r.rig || null, wings: r.wings || [],
      riderHome: r.rider.position.clone(), riderYaw: r.rider.rotation.y,   // where the rider stands on the board
      hipY: r.hipY == null ? HIP_Y : r.hipY,
      board: board.group, flames: board.flames, hover: board.hover, shield,
      face: r.head.userData.face || null, idle: IDLES[def.id] || IDLES.nova,
      anim: { lean: 0, leanV: 0, crouch: 0, sway: 0, swayV: 0, air: 0, blink: 0.5 + Math.random() * 3 } };
  };

  // Face-forward portrait (data URL) for menus
  // (or of the given racers, e.g. one character in each of its outfits for the shop: an array in the same order)
  PB.renderPortraits = function (defs) {
    const size = 160;
    const rend = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    rend.setSize(size, size);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8888aa, 0.9));
    const dl = new THREE.DirectionalLight(0xffffff, 0.7); dl.position.set(2, 4, 5); scene.add(dl);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    cam.position.set(0.4, 3.5, 4.6); cam.lookAt(0, 2.74, 0);
    const out = defs ? [] : {};
    for (const def of defs || PB.CHARACTERS) {
      const m = PB.buildRacerModel(def);
      m.root.rotation.y = -0.15; // cancel the surf-stance twist so the face looks at the camera
      scene.add(m.root);
      rend.render(scene, cam);
      if (defs) out.push(rend.domElement.toDataURL()); else out[def.id] = rend.domElement.toDataURL();
      scene.remove(m.root);
      PB.disposeTree(m.root);
    }
    rend.dispose(); if (defs) rend.forceContextLoss();   // opened again and again by the shop: give the context back
    return out;
  };

  // End of a race: give back the graphics memory of everything built for it (painted faces, decks, name tags, bone
  // tables, the sun's shadow map). The Blender models' own textures stay loaded, as every race and the menu share them.
  // Materials are left to the garbage collector: disposing them would make the next race compile its shaders again.
  // Freeing a texture that is still used elsewhere is safe: three.js uploads it again when it is next drawn.
  PB.freeTextures = function (scene) {
    const shared = new Set(), found = new Set();
    const collect = (root, into) => root.traverse(o => {
      for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
        for (const k in m) if (m[k] && m[k].isTexture) into.add(m[k]);
        for (const k in m.uniforms || {}) { const v = m.uniforms[k].value; if (v && v.isTexture) into.add(v); }
        ((m.userData && m.userData.maps) || []).forEach(t => t && t.isTexture && into.add(t));   // the face frame not showing now
      }
    });
    PB.CHARACTERS.forEach(c => { if (c._gltf) collect(c._gltf, shared); });
    collect(scene, found);
    if (scene.background && scene.background.isTexture) found.add(scene.background);
    found.forEach(t => { if (!shared.has(t)) t.dispose(); });
    scene.traverse(o => { if (o.skeleton) o.skeleton.dispose(); if (o.isLight && o.shadow) o.dispose(); });
  };

  PB.disposeTree = function (obj) {
    obj.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.skeleton) o.skeleton.dispose();   // the bone table is a texture too
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(m => {
          if (m.map) m.map.dispose(); if (m.emissiveMap && m.emissiveMap !== m.map) m.emissiveMap.dispose();
          (m.userData.maps || []).forEach(t => t && t !== m.map && t.isTexture && t.dispose());   // inactive face frames
          m.dispose();
        });
      }
    });
  };
})();
