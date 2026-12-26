// Power Booster GP — main game: menus, race loop, racers, AI, items, 3-stage booster
(function () {
  const PB = window.PB;
  const V3 = THREE.Vector3;
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const wrapAngle = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
  // Convert the original 60 Hz position and height gains to exponential decay rates.
  const REMOTE_FOLLOW = -60 * Math.log(1 - 12 / 60);
  const REMOTE_HEIGHT = -60 * Math.log(1 - 14 / 60);
  const audio = PB.audio;

  const LAPS = 3;
  const STAGE_TIME = 3;                          // seconds per booster stage
  const BOOST_MUL = [1, 1.25, 1.5, 1.8, 1.8];    // top-speed multiplier per booster stage (Lv.4 keeps Lv.3 speed)
  const BOOST_COLORS = [0, 0x22e6ff, 0xff3ad0, 0xffffff, 0xffffff];
  // Lv.4 ultimates (character def.ult). Each gets the same budget: 6s, no extra speed, power comes from the effect.
  // Lv.4 follows Lv.3 by itself only when the separate ultimate meter is full; the meter fills faster further back.
  const ULT_TIME = 6;
  const ULTS = {
    flame: { name: 'ทางไฟ', desc: 'ทิ้งไฟไว้ข้างหลัง ใครวิ่งทับจะช้าลง (โล่กันได้)', color: 0xff5a10 },
    glide: { name: 'ร่อนลม', desc: 'กระโดดลอยร่อนข้ามช่องว่างและสิ่งกีดขวาง', color: 0x5aff8a },
    veil: { name: 'ล่องหน', desc: 'ล่องหน ไม่โดนโจมตี มิสไซล์ล็อกเป้าไม่ได้', color: 0xff2bd6 },
    thruster: { name: 'ไฟไอพ่นยักษ์', desc: 'ไฟไอพ่นลูกใหญ่ ใครโดนชนจะกระเด็นและช้าลง (โล่กันได้)', color: 0x66ffee },
    ice: { name: 'ถนนน้ำแข็ง', desc: 'ทิ้งน้ำแข็งไว้ข้างหลัง ใครวิ่งทับจะลื่นไถล', color: 0x9ae8ff },
    storm: { name: 'ลมพายุ', desc: 'พายุหมุนรอบตัว ผลักคนใกล้ๆ ให้กระเด็นออกด้านข้าง', color: 0xd8f6ff },
    lightning: { name: 'สายฟ้า', desc: 'ฟ้าผ่าคนที่อยู่ใกล้ที่สุด 1 คนให้ช็อต (โล่กันได้)', color: 0xffe14a },
    radiant: { name: 'พลังแสง', desc: 'ล้างสถานะไม่ดี กันการชนและสิ่งกีดขวาง และกันการโจมตีได้ 1 ครั้ง', color: 0xffd23a },
  };
  // Passives: one per racer (by character id), always on, the same in every mode including Ranked, and never sold.
  // They change how fast a racer charges, recovers or earns turbo time, never top speed: raceguard.js caps speed from
  // the stats alone. The numbers are read through Racer.mod(), so a racer without a passive runs on the plain rules.
  const PASSIVES = {
    nova: { icon: '🔋', name: 'ไอดอลชาร์จไว', desc: 'เกจ Booster ชาร์จเองเร็วขึ้น 12%', gaugeRegen: 1.12 },
    blaze: { icon: '🔥', name: 'ไฟไม่มอด', desc: 'เทอร์โบจากการดริฟต์นานขึ้น 0.3 วินาที', driftTurboAdd: 0.3 },
    frost: { icon: '🧊', name: 'ใจเย็นดั่งน้ำแข็ง', desc: 'ฟื้นจากการหมุน ช็อต ไฟลวก และลื่น เร็วขึ้น เวลาที่โดนสั้นลง 25%', hitTime: 0.75 },
    leaf: { icon: '🍃', name: 'ลงพื้นนุ่มนวล', desc: 'บูสต์ตอนลงพื้นหลังกระโดดนานขึ้น 40%', landTurbo: 1.4 },
    ruby: { icon: '🔮', name: 'พลังเวทเอ่อล้น', desc: 'เกจท่าไม้ตายเต็มเร็วขึ้น 20%', ultCharge: 1.2 },
    dusk: { icon: '🦇', name: 'เงาตามตัว', desc: 'จี้ท้ายคันหน้าในระยะ 16 เมตร เกจ Booster ชาร์จเร็วขึ้น 40%', draftRegen: 1.4 },
    sky: { icon: '🎧', name: 'จับจังหวะดริฟต์', desc: 'ดริฟต์สั้นลง 20% ก็ได้เทอร์โบ', driftNeed: 0.8 },
    sunny: { icon: '☀️', name: 'พลังบวก', desc: 'เก็บกล่องไอเทมแล้วได้เกจ Booster เพิ่มอีก 6% (รวมเป็น 18%)', boxGaugeAdd: 6 },
  };
  const DRAFT_DIST = 16, DRAFT_CONE = 0.9;       // Neon: how close behind a racer, and how straight ahead it must be (cosine)
  const DRIFT_T1 = 0.9, DRIFT_T2 = 2;            // seconds of drifting for the small / big turbo
  // status effects from other racers' ultimates don't touch Shadow Veil or Radiant
  const unstoppable = r => r.stage === 4 && (r.def.ult === 'veil' || r.def.ult === 'radiant');
  const veiled = r => r.stage === 4 && r.def.ult === 'veil';
  // Wind Glide roll: full turns, seconds to spin up / down, and pivot height (mid-rider) above the board
  const CORK_TURNS = 10, CORK_RAMP = 0.5, CORK_PIVOT = 1.6;
  const GAUGE_REGEN = 7;                         // gauge % per second
  const EMP_DELAY = 10;                          // seconds an EMP counts down over each target's head before it strikes
  const BOOST_MIN = 20;                          // gauge % needed for a short Lv.1-only boost
  const GRAVITY = 34;
  const AIR_TIME_EPS = 1e-9;   // ignore accumulated frame-time roundoff at landing thresholds
  const FALL_DURATION = 1.3;   // seconds before returning to the road
  const MINE_SIZE = 2.7, MINE_HIT = 3.5;   // TNT crate edge and pick-up radius
  const BOUNCE_T = 0.6;
  const SHIELD_CHARGE = 4;   // ultimate charge for a hit the shield blocked (a real hit gives 6-15)   // seconds a hit pops the racer up into the air (visual only)
  const START_EARLY = 0.3, START_LATE = 0.35;    // perfect-start window around GO, in seconds before / after
  const START_EPS = 1e-9;   // ignore roundoff from accumulating frame deltas at start boundaries
  const GO_AT = 1;   // countdown reaches GO at one second remaining
  const GRID_CD = GO_AT + (PB.RULES.COUNTDOWN_MS ?? 3200) / 1000;   // older offline caches lack the rule
  const DIFFICULTY = [{ skill: [0.78, 0.86], rubber: 0.06, item: 0.6 }, { skill: [0.86, 0.94], rubber: 0.09, item: 1 }, { skill: [0.93, 1.0], rubber: 0.12, item: 1.4 }];

  // Item-slot picture of the TNT crate, matching the red box with the yellow TNT label dropped on the track
  function tntIcon() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    const face = (pts, fill) => { x.beginPath(); pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.closePath(); x.fillStyle = fill; x.fill(); x.strokeStyle = '#5a1208'; x.lineWidth = 3; x.stroke(); };
    face([[22, 42], [64, 22], [106, 42], [64, 62]], '#f0583c');                       // top
    face([[22, 42], [64, 62], [64, 112], [22, 92]], '#d03a20');                       // front-left
    face([[64, 62], [106, 42], [106, 92], [64, 112]], '#9a2412');                     // front-right
    // yellow label with TNT on the left face, as on the 3D crate
    face([[27, 58], [59, 74], [59, 94], [27, 78]], '#ffd23a');
    x.save(); x.transform(1, 0.5, 0, 1, 27, 58);
    x.fillStyle = '#d03a20'; x.font = 'bold 15px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('TNT', 16, 10); x.restore();
    face([[69, 72], [101, 56], [101, 76], [69, 92]], '#e0b020');                      // label wraps round the corner
    return c.toDataURL();
  }

  const ITEMS = {
    missile: { icon: '🚀', name: 'มิสไซล์ติดตาม' },
    bomb: { icon: '💣', name: 'ระเบิดขว้าง' },
    mine: { icon: '🧨', img: tntIcon(), name: 'กับระเบิด TNT (กันมิสไซล์/ระเบิดขว้างได้)' },
    shield: { icon: '🛡️', name: 'โล่พลังงาน' },
    turbo: { icon: '🔥', name: 'เทอร์โบ' },
    emp: { icon: '⚡', name: 'EMP ช็อกทุกคัน (นับถอยหลัง 10 วิ)' },
  };
  const isItem = it => typeof it === 'string' && Object.prototype.hasOwnProperty.call(ITEMS, it);
  const isBotItem = it => it !== 'emp' && isItem(it);
  const BOT_ROLL_TIME = 0.5;
  const ITEM_TABLE = [
    { mine: 4, shield: 3, bomb: 2, turbo: 1 },                         // 1st-2nd
    { missile: 3, bomb: 3, mine: 2, shield: 2, turbo: 2 },             // 3rd-5th
    { missile: 4, turbo: 3, emp: 2, shield: 1, bomb: 1 },              // 6th-8th
  ];
  // counts a player action for the daily missions (js/pass.js)
  function stat(r, k) { if (r.isPlayer && race && race.stats) race.stats[k] = (race.stats[k] || 0) + 1; }

  // bot: AI racers never get EMP (it is the players' comeback item)
  function rollItem(place, bot) {
    if (race && race.bossMode) return Math.random() < 0.55 ? 'turbo' : 'shield';
    const t = Object.assign({}, ITEM_TABLE[place <= 2 ? 0 : place <= 5 ? 1 : 2]);
    if (bot) delete t.emp;
    let sum = 0; for (const k in t) sum += t[k];
    let r = Math.random() * sum;
    for (const k in t) { r -= t[k]; if (r <= 0) return k; }
    return 'turbo';
  }

  // ---------------- renderer / cameras ----------------
  const renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: true });
  const Q = PB.quality;   // graphics preset (js/optimize.js)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, Q.pixelRatio));
  renderer.shadowMap.enabled = Q.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000);
  renderer.setSize(window.innerWidth, window.innerHeight);
  const post = PB.fx.createComposer(renderer, new THREE.Scene(), camera, { msaa: Q.msaa, bloom: Q.bloom });
  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight);
    post.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();
  function renderScene(scene) {
    if (!window.innerWidth || !window.innerHeight) return;   // minimized / hidden: nothing to draw into
    post.setScene(scene); post.render();
  }

  // ---------------- input ----------------
  const keys = {};
  const touchHeld = new Set();
  const held = code => keys[code] || touchHeld.has(code);
  const pressed = new Set();
  window.addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('input, textarea, select')) return;   // typing: spaces and arrows belong to the text box
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat || document.hidden) return;   // a held key can repeat after switching back
    if (!held(e.code)) pressed.add(e.code);
    keys[e.code] = true;
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
  const down = (...codes) => codes.some(held);
  const hit = (...codes) => codes.some(c => pressed.has(c));
  const gasHit = () => hit('KeyW', 'ArrowUp', 'TouchDrift');
  // virtual input for touch controls (js/touch.js): held buttons map onto key codes, steering is analog
  const vin = { steer: null, touch: false };   // touch: on-screen controls are in use
  PB.input = {
    hold(code, on) {
      // Only the on-screen DRIFT button doubles as throttle, even when switching controls mid-press.
      const button = code === 'Space' ? 'TouchDrift' : code;
      if (on && !held(button)) pressed.add(button);
      if (on) touchHeld.add(button);
      else touchHeld.delete(button);
    },
    tap(code) { pressed.add(code); },
    setSteer(v) { vin.steer = v; },
    setTouchMode(on) { vin.touch = on; },
  };

  function resetRaceInput() {
    for (const k in keys) keys[k] = false;
    touchHeld.clear();
    pressed.clear();
    vin.steer = null;
  }
  window.addEventListener('blur', resetRaceInput);
  window.addEventListener('pagehide', resetRaceInput);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) resetRaceInput();
    // no engine droning on behind another app; an offline race that is paused stays silent
    if (audio.ctx) document.hidden || (race && race.paused && !race.online) ? audio.ctx.suspend() : audio.ctx.resume();
  });

  // ---------------- menu showroom ----------------
  const menu = { scene: new THREE.Scene(), model: null, t: 0, yaw: 0.45, spin: 0, drag: null };   // yaw: showroom turntable angle, spin: its fling speed
  (function buildShowroom() {
    const s = menu.scene;
    const c = document.createElement('canvas'); c.width = 2; c.height = 256;
    const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#120838'); g.addColorStop(0.6, '#3a1a7a'); g.addColorStop(1, '#ff3ad0');
    x.fillStyle = g; x.fillRect(0, 0, 2, 256);
    s.background = new THREE.CanvasTexture(c);
    s.add(new THREE.HemisphereLight(0xffffff, 0x6a4aaa, 0.85));
    const dl = new THREE.DirectionalLight(0xffffff, 0.8); dl.position.set(4, 8, 6); s.add(dl);
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.4, 0.6, 48), new THREE.MeshLambertMaterial({ color: 0x1a1240 }));
    plat.position.y = -0.6; s.add(plat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.08, 8, 64), new THREE.MeshBasicMaterial({ color: 0x22f0ff }));
    ring.rotation.x = Math.PI / 2; ring.position.y = -0.28; s.add(ring);
    const grid = new THREE.GridHelper(200, 50, 0xff3ad0, 0x2a1a5a); grid.position.y = -0.9; s.add(grid);
  })();
  // showroom turntable: drag (mouse or finger) anywhere off the panels to turn the racer 360 degrees, flick to spin it
  (function showroomDrag() {
    const ui = '.panel, button, a, input, select, .t-top, .t-menu, .t-corner, .t-pop, .char-grid';
    let lastX = 0, lastT = 0;
    ['scr-title', 'scr-char', 'scr-shop'].forEach(id => {
      const el = document.getElementById(id);
      el.addEventListener('pointerdown', e => {
        if (e.button > 0 || e.target.closest(ui)) return;
        menu.drag = e.pointerId; lastX = e.clientX; lastT = performance.now(); menu.spin = 0;
        try { el.setPointerCapture(e.pointerId); } catch (err) { /* still get moves while over the screen */ }
        el.classList.add('turning');
      });
      el.addEventListener('pointermove', e => {
        if (e.pointerId !== menu.drag) return;
        const now = performance.now(), d = (e.clientX - lastX) * 0.012;
        menu.yaw += d;
        menu.spin = d / Math.max(0.008, (now - lastT) / 1000) * 0.5 + menu.spin * 0.5;   // smoothed fling speed (rad/s)
        lastX = e.clientX; lastT = now;
      });
      const end = e => {
        if (e.pointerId !== menu.drag) return;
        menu.drag = null; el.classList.remove('turning');
        if (performance.now() - lastT > 80) menu.spin = 0;   // held still before letting go: no fling
      };
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    });
  })();
  function setMenuModel(def) {
    if (menu.model) { menu.scene.remove(menu.model.root); PB.disposeTree(menu.model.root); }
    menu.model = PB.buildRacerModel(def);
    menu.poseStart = menu.t;
    menu.model.rainbow = !!def.rainbow;
    menu.scene.add(menu.model.root);
  }

  // ---------------- game state ----------------
  const state = { screen: 'title', charIdx: 0, trackIdx: 0, diff: 1, items: true, mode: 'solo' };
  let race = null;

  function show(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('show'));
    if (id) $(id).classList.add('show');
  }
  function goScreen(name) {
    // a guest can't reach the top-up or Starter Pack screens: they are asked to sign in instead
    if ((name === 'topup' || name === 'offer') && PB.account.isGuest()) { askSignIn(name === 'topup' ? 'เติม Gems' : 'ซื้อ Starter Pack'); return; }
    audio.sfx('select');
    if (name !== 'ranked' && rk.queued) leaveQueue();   // leaving the Ranked screen gives up the queue spot
    state.screen = name;
    if (name === 'title') { endRace(); show('scr-title'); setMenuModel(myDress(PB.CHARACTERS[state.charIdx])); checkSeason(); updatePassBadge(); }
    if (name === 'char') { trackFrom = 'char'; endRace(); show('scr-char'); openMastery(false); selectChar(state.charIdx); }
    if (name === 'track') { endRace(); show('scr-track'); }
    if (name === 'shop' || name === 'pass' || name === 'offer') metric('screen', { s: name });
    if (name === 'shop') { endRace(); show('scr-shop'); openShop(); }
    if (name === 'pass') { endRace(); show('scr-pass'); openPass(); }
    if (name === 'welcome') { endRace(); show('scr-welcome'); renderWelcome(); }
    if (name === 'onboard') { endRace(); show('scr-onboard'); renderOnboard(); }
    if (name === 'offer') { endRace(); show('scr-offer'); $('offer-msg').textContent = ''; renderOffer(); }
    if (name === 'topup') { endRace(); show('scr-topup'); $('tu-msg').textContent = ''; renderTopup(); PB.pay.syncWallet().catch(() => {}); }
    if (name === 'ranked') { endRace(); show('scr-ranked'); $('rk-msg').textContent = ''; openRanked(); }
    if (name === 'online') { endRace(); show('scr-online'); $('on-msg').textContent = ''; openRoomList(); }
    if (name === 'lobby') { endRace(); show('scr-lobby'); renderLobby(); $('on-msg').textContent = ''; }
    $('hud').classList.toggle('hidden', !!(name !== 'race'));
  }
  function leaveOnline() { if (PB.net.room) PB.net.leave(); }
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => goScreen(b.dataset.go)));
  // one way in for racing against others: the lobby (room list, rooms with bots, rooms that wait for friends)
  $('btn-lobby').addEventListener('click', () => { audio.init(); leaveOnline(); state.mode = 'online'; goScreen('online'); });
  $('btn-boss').addEventListener('click', () => { audio.init(); leaveOnline(); state.mode = 'boss'; goScreen('char'); });
  $('btn-char-ok').addEventListener('click', () => {
    if (state.mode === 'solo') { goScreen('track'); return; }
    if (state.mode === 'boss') { startRace(null, { boss: true }); return; }
    if (state.mode === 'ranked') { goScreen('ranked'); return; }
    if (PB.net.room) { PB.net.send({ t: 'setChar', ...myRacer(), tune: myTune() }); goScreen('lobby'); }
    else goScreen('online');
  });
  $('btn-shop').addEventListener('click', () => { audio.init(); goScreen('shop'); });
  $('btn-race').addEventListener('click', () => startRace());
  $('btn-resume').addEventListener('click', () => togglePause(false));
  $('btn-restart').addEventListener('click', () => startRace(null, { boss: !!(race && race.bossMode), tutorial: !!(race && race.tutorial) }));
  $('btn-quit').addEventListener('click', () => { leaveOnline(); goScreen('title'); });
  $('btn-again').addEventListener('click', () => {
    if (race && race.ranked) { leaveOnline(); goScreen('ranked'); return; }   // a ranked room is for one race
    if (race && race.bossMode) { startRace(null, { boss: true }); return; }
    if (!race || !race.online) { startRace(); return; }
    if (PB.net.isHost()) PB.net.send({ t: 'end' });
    else goScreen('lobby');
  });
  $('btn-tracks').addEventListener('click', () => goScreen('track'));
  $('btn-chars').addEventListener('click', () => { state.mode = race && race.bossMode ? 'boss' : 'solo'; goScreen('char'); });   // pick a racer, then a track
  // title extras (How to play / Settings): small panels that open on demand and close on a tap elsewhere
  const closePops = () => document.querySelectorAll('.t-pop').forEach(p => p.classList.add('hidden')) ||
    document.querySelectorAll('[data-pop]').forEach(b => b.classList.remove('on'));
  document.querySelectorAll('[data-pop]').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation();
    const pop = $(b.dataset.pop), open = pop.classList.contains('hidden');
    closePops();
    if (open) { pop.classList.remove('hidden'); b.classList.add('on'); audio.sfx('select'); }
  }));
  document.querySelectorAll('.t-pop').forEach(p => p.addEventListener('click', e => e.stopPropagation()));
  $('scr-title').addEventListener('click', closePops);
  // graphics quality: renderer settings are fixed at startup, so switching reloads the page (only offered on the title screen)
  document.querySelectorAll('[data-q]').forEach(b => {
    b.classList.toggle('sel', b.dataset.q === Q.level);
    b.addEventListener('click', () => { if (b.dataset.q === Q.level) return; PB.optimize.setLevel(b.dataset.q); location.reload(); });
  });
  const showVolume = () => document.querySelectorAll('[data-vol]').forEach(b => b.classList.toggle('sel', +b.dataset.vol === audio.volume));
  document.querySelectorAll('[data-vol]').forEach(b => b.addEventListener('click', () => { audio.setVolume(+b.dataset.vol); showVolume(); if (!race) { audio.init(); audio.sfx('select'); } }));
  showVolume();
  $('btn-menu').addEventListener('click', () => { leaveOnline(); goScreen('title'); });

  // ---------------- online lobby ----------------
  const metric = (type, data) => { if (PB.ev) PB.ev(type, data); };   // playtest metrics (js/ev.js, docs/METRICS.md)
  const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } } };
  $('on-name').value = store.get('pb-name') || '';
  // the web version talks to the server it was loaded from; the Android app (served from its own files) uses PB.CONFIG.server
  const defaultServer = PB.isApp ? (PB.CONFIG.server || '') : location.protocol.startsWith('http') ? location.host : 'localhost:3000';
  $('on-server').value = store.get('pb-server') || defaultServer;
  const serverAddr = () => $('on-server').value.trim() || defaultServer;   // an emptied box means the usual server
  $('on-code').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase(); });
  // shown when connecting takes more than a few seconds: a free-plan server that was asleep needs up to a minute
  const WAKING = 'กำลังปลุกเซิร์ฟเวอร์... อาจใช้เวลาถึง 1 นาที';
  async function connectAnd(msg) {
    const name = $('on-name').value.trim() || 'Player', server = serverAddr();
    store.set('pb-name', name); store.set('pb-server', server);
    $('on-msg').textContent = 'กำลังเชื่อมต่อ...';
    try { await PB.net.connect(server, () => { $('on-msg').textContent = WAKING; }); }
    catch (e) { $('on-msg').textContent = `เชื่อมต่อเซิร์ฟเวอร์ ${server} ไม่ได้ เช็กอินเทอร์เน็ตแล้วลองอีกครั้ง`; return; }
    PB.net.send(Object.assign({ name, ...myRacer(), tune: myTune() }, msg));
  }
  $('btn-create').addEventListener('click', () => connectAnd({ t: 'create', mode: 'friends' }));
  $('btn-create-bots').addEventListener('click', () => connectAnd({ t: 'create', mode: 'bots' }));
  // no server to reach (offline, or the app without one): race the bots on this device instead
  $('btn-offline').addEventListener('click', () => { leaveOnline(); state.mode = 'solo'; goScreen('char'); });

  // ---------------- room list ----------------
  // connects to the server as soon as the lobby opens, and asks for the open rooms every few seconds while it is shown
  let roomTimer = 0, shownRooms = '';
  async function openRoomList() {
    clearInterval(roomTimer);
    $('btn-offline').classList.add('hidden');
    const server = serverAddr();
    if (!PB.net.connected()) {
      $('room-list').innerHTML = '<li class="empty">กำลังเชื่อมต่อ...</li>'; shownRooms = '';
      try { await PB.net.connect(server, () => { $('room-list').innerHTML = `<li class="empty">${WAKING}</li>`; shownRooms = ''; }); }
      catch (e) {
        if (state.screen !== 'online') return;
        $('room-list').innerHTML = '<li class="empty">เชื่อมต่อเซิร์ฟเวอร์ไม่ได้</li>'; shownRooms = '';
        $('btn-offline').classList.remove('hidden');
        return;
      }
    }
    if (state.screen !== 'online') return;
    PB.net.send({ t: 'list' });
    roomTimer = setInterval(() => {
      if (state.screen !== 'online' || !PB.net.connected()) { clearInterval(roomTimer); return; }
      PB.net.send({ t: 'list' });
    }, 3000);
  }
  $('btn-rooms-refresh').addEventListener('click', () => { if (PB.net.connected()) PB.net.send({ t: 'list' }); else openRoomList(); });
  PB.net.on('rooms', m => {
    if (state.screen !== 'online') return;
    const list = m.rooms || [];
    // only redraw when something changed, so a tap on a room's button is never lost to a redraw
    const html = list.length ? list.map(r => {
      const t = PB.TRACKS[r.track];
      return `<li><div><b>ห้องของ ${esc(r.name)}</b><small>${t ? esc(t.th || t.name) : ''} • ${r.n}/8 คน${r.w ? ` • 👁 ${r.w}` : ''}${r.racing ? ' • กำลังแข่ง' : ''}</small></div>` +
        `<span class="room-btns"><button class="btn ghost small" data-watch="${esc(r.code)}"${r.watch === false ? ' disabled' : ''}>👁 ดู</button>` +
        `<button class="btn small" data-room="${esc(r.code)}"${r.racing || r.n >= 8 ? ' disabled' : ''}>เข้า</button></span></li>`;
    }).join('') : '<li class="empty">ยังไม่มีห้องที่เปิดอยู่ สร้างห้องใหม่ได้เลย!</li>';
    if (html !== shownRooms) $('room-list').innerHTML = shownRooms = html;
  });
  $('room-list').addEventListener('click', e => {
    const b = e.target.closest('[data-room], [data-watch]');
    if (b && !b.disabled) connectAnd(b.dataset.watch ? { t: 'join', code: b.dataset.watch, watch: true } : { t: 'join', code: b.dataset.room });
  });
  $('btn-join').addEventListener('click', () => {
    const code = $('on-code').value.trim();
    if (code.length !== 4) { $('on-msg').textContent = 'ใส่รหัสห้อง 4 ตัว'; return; }
    connectAnd({ t: 'join', code });
  });
  $('on-code').addEventListener('keydown', e => { if (e.key === 'Enter') $('btn-join').click(); });
  PB.TRACKS.forEach((t, i) => $('lb-track').insertAdjacentHTML('beforeend', `<option value="${i}">${t.name} — ${t.th}</option>`));
  const sendSettings = () => PB.net.send({ t: 'settings', track: +$('lb-track').value, diff: +$('lb-diff').value, items: +$('lb-items').value });
  $('lb-track').addEventListener('change', sendSettings);
  $('lb-items').addEventListener('change', sendSettings);
  $('lb-diff').addEventListener('change', sendSettings);
  $('lb-start').addEventListener('click', () => PB.net.send({ t: 'start' }));
  // Observe: watch the race instead of racing in it (server.js 'watch'); during a race it brings a watcher back to it
  const amWatching = () => !!PB.net.room && (PB.net.room.watchers || []).some(p => p.id === PB.net.id);
  $('lb-watch').addEventListener('click', () => {
    audio.sfx('select'); $('on-msg').textContent = '';
    PB.net.send({ t: 'watch', on: PB.net.room.racing || !amWatching() });
  });
  // while watching: whose race is on screen, and the way out (functions by startWatching below)
  $('watch-prev').addEventListener('click', () => watchNext(-1));
  $('watch-next').addEventListener('click', () => watchNext(1));
  $('hud-standings').addEventListener('click', e => {
    const li = e.target.closest('li');
    if (li && race && race.watch) watchRacer(race.racers.find(r => r.netId === li.dataset.id));
  });
  $('watch-exit').addEventListener('click', () => {
    if (!race || !race.watch) return;
    if (!PB.net.isHost()) { goScreen('lobby'); return; }
    // the host drives the bots, so leaving the race ends it for the room
    if (endAsked > performance.now()) { PB.net.send({ t: 'end' }); return; }
    endAsked = performance.now() + 4000; showWatched();
    setTimeout(() => { if (race && race.watch) showWatched(); }, 4100);
  });
  $('lb-char').addEventListener('click', () => goScreen('char'));
  $('lb-leave').addEventListener('click', () => { leaveOnline(); goScreen('online'); });

  function renderLobby() {
    const room = PB.net.room;
    if (!room) return;
    const host = PB.net.isHost();
    $('lb-code').textContent = room.code;
    // "localhost" only works on the host's own machine, so point friends at the server's LAN address instead
    const here = !PB.isApp && location.protocol.startsWith('http') ? location.host : serverAddr();
    const local = /^(localhost|127\.)/.test(here);
    $('lb-url').textContent = local && room.lan && room.lan.length ? room.lan.join(' หรือ ') : here;
    const slots = room.players.map(p => {
      const c = PB.CHARACTERS.find(x => x.id === p.char) || PB.CHARACTERS[0];
      const look = RULES.masteryLook(c.id, p.ml || 0);
      return `<li class="${p.id === PB.net.id ? 'me' : ''}${look.frame ? ' framed' : ''}"><img src="${portraits[c.id] || ''}" alt="">` +
        `<div><div class="nm">${p.id === room.host ? '👑 ' : ''}${esc(p.name)}</div><div class="sub">${c.name}${p.tune ? ' • ⚙ ' + p.tune.speed + '/' + p.tune.accel + '/' + p.tune.handling : ''}${p.id === PB.net.id ? ' • คุณ' : ''}</div>` +
        `${look.title ? `<div class="mst-title">🎖️ ${look.title}</div>` : ''}</div></li>`;
    });
    for (let i = room.players.length; i < 8; i++) slots.push(`<li class="empty">${room.mode ? 'ว่าง • รอผู้เล่น...' : '🤖 บอท AI'}</li>`);
    $('lb-players').innerHTML = slots.join('');
    $('lb-track').value = room.track; $('lb-diff').value = room.diff; $('lb-items').value = room.items === false ? '0' : '1';
    $('lb-track').disabled = $('lb-diff').disabled = $('lb-items').disabled = !host;
    $('lb-start').classList.toggle('hidden', !host);
    $('lb-start').disabled = room.racing;
    const watch = amWatching(), seats = room.watchers || [];
    $('lb-watch').textContent = !watch ? '👁 ดูการแข่ง' : room.racing ? '👁 ดูการแข่งตอนนี้' : '🏁 กลับมาลงแข่ง';
    $('lb-watch').disabled = room.racing && !watch;
    $('lb-char').classList.toggle('hidden', watch);
    $('lb-watchers').classList.toggle('hidden', !seats.length);
    $('lb-watchers').textContent = '👁 ผู้ชม: ' + seats.map(p => (p.id === room.host ? '👑 ' : '') + p.name + (p.id === PB.net.id ? ' (คุณ)' : '')).join(', ');
    $('lb-wait').textContent = (state.tuneRefused ? '⚠ เซิร์ฟเวอร์ไม่รับค่าสถานะที่ปรับ จะแข่งด้วยค่ามาตรฐาน • ' : '') + (room.racing ? 'ห้องนี้กำลังแข่งอยู่... รอหัวห้องพากลับล็อบบี้' : host ? 'คุณเป็นหัวห้อง เลือกด่านแล้วกดเริ่มแข่งได้เลย' : 'รอหัวห้องกดเริ่มแข่ง...');
  }

  // ---------------- invite links ----------------
  // ?room=CODE in the address joins that room straight away (read now, before anything rewrites the address)
  const inviteCode = (() => {
    const q = new URLSearchParams(location.search), code = (q.get('room') || '').toUpperCase();
    if (!q.has('room')) return null;
    q.delete('room');
    history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
    return /^[A-Z0-9]{4}$/.test(code) ? code : null;
  })();
  function inviteUrl(code) {
    const room = PB.net.room;
    let base;
    if (PB.isApp || !location.protocol.startsWith('http')) base = 'https://' + serverAddr().replace(/^\w+:\/\//, '').replace(/\/+$/, '');
    else base = /^(localhost|127\.)/.test(location.host) && room && room.lan && room.lan.length ? `http://${room.lan[0]}` : location.origin;
    return `${base}/?room=${code}${PB.fpsOn ? '&fps' : ''}`;
  }
  $('lb-share').addEventListener('click', async () => {
    const code = PB.net.room.code, url = inviteUrl(code), text = `มาแข่งเจ็ทเซิร์ฟกันใน Power Booster GP! ห้อง ${code}`;
    // phones: the share sheet (LINE, Messenger, ...); elsewhere: copy the link
    if (navigator.share) {
      try { await navigator.share({ title: 'Power Booster GP', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(`${text} ${url}`); $('lb-share-msg').textContent = 'คัดลอกลิงก์แล้ว ส่งให้เพื่อนได้เลย'; }
    catch (e) { $('lb-share-msg').textContent = url; }
  });
  $('lb-line').addEventListener('click', () => {
    window.open('https://social-plugins.line.me/lineit/share?url=' + encodeURIComponent(inviteUrl(PB.net.room.code)), '_blank', 'noopener');
  });

  // ---------------- Ranked ----------------
  const acc = PB.account;
  const rk = { tiers: [], top: [], me: null, season: 1, seasonEnd: 0, rpTable: [], queued: false, result: null };
  const tierInfo = id => rk.tiers.find(t => t.id === id) || { name: '', icon: '', min: 0 };
  // "may the game show my name in its posts": off unless the player ticks it; the server keeps the last answer
  $('rk-share').checked = store.get('pb-share') === '1';
  $('rk-share').addEventListener('change', () => store.set('pb-share', $('rk-share').checked ? '1' : '0'));
  async function openRanked() {
    renderRanked();
    await acc.ready;
    if (!acc.enabled) { renderRanked(); return; }
    try {
      const lb = await acc.api('/api/ranked/leaderboard');
      Object.assign(rk, { tiers: lb.tiers, top: lb.top, season: lb.season, seasonName: lb.seasonName || '', seasonEnd: lb.seasonEnd || 0, rpTable: lb.rpTable || [] });
      rk.me = acc.user ? (await acc.api('/api/ranked/me')).me : null;
      if (rk.me && rk.me.races > 0 && store.get('pb-share') === null) $('rk-share').checked = !!rk.me.share;
    } catch (e) { $('rk-msg').textContent = 'โหลดข้อมูล Ranked ไม่สำเร็จ ลองใหม่อีกครั้ง'; }
    renderRanked();
  }
  // the full rules, from the numbers the server uses (ranked.js / server.js)
  function renderRankedRules() {
    const end = rk.seasonEnd ? new Date(rk.seasonEnd).toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'long', year: 'numeric' }) : '';
    const rows = rk.rpTable.map(r => `<tr><td>${r.humans}</td><td>+${r.first}</td><td>${r.last}</td></tr>`).join('');
    $('rk-howto').innerHTML = '<ul>' +
      `<li>ซีซัน ${rk.season}${end ? ` จบวันที่ ${end} เวลา 23:59 น. (เวลาไทย) ซีซันใหม่เริ่มนับแต้มใหม่จาก 0` : ''}</li>` +
      '<li>เข้าสู่ระบบแล้วกด หาแมตช์: เริ่มเมื่อมีผู้เล่นจริง 2 คนขึ้นไปรอครบ 20 วินาที หรือครบ 8 คน บอทเติมที่ว่าง สุ่มด่าน ไอเทมเปิดเสมอ</li>' +
      '<li>ทุกคนใช้ค่าสถานะมาตรฐานและความสามารถติดตัวของตัวละคร (ปรับค่าไม่ได้) สกินเปลี่ยนแค่สี ของที่ซื้อด้วยเงินจริงไม่มีผลกับความเร็ว ไอเทม หรือ Booster</li>' +
      '<li>แข่ง 3 รอบ เซิร์ฟเวอร์ตัดสินอันดับเองจากการขับที่ตรวจแล้ว ข้อมูลผิดปกติ (เร็วเกินจริง วาร์ป รอบไม่ครบ) นับเป็นอันดับท้าย</li>' +
      '<li>หลังคนแรกเข้าเส้นชัย คนอื่นมีเวลา 90 วินาที ไม่จบหรือออกกลางคันนับต่อท้ายตามจำนวนรอบที่ขับได้</li>' +
      '<li>แต้มคิดจากอันดับในผู้เล่นจริงเท่านั้น ยิ่งคนเยอะยิ่งได้/เสียมาก ระดับบรอนซ์ไม่เสียแต้ม แต้มไม่ต่ำกว่า 0</li>' +
      '</ul>' + (rows ? `<table><tr><th>ผู้เล่นจริง</th><th>ที่ 1</th><th>ที่สุดท้าย</th></tr>${rows}</table>` : '') +
      (rk.tiers.length ? '<div>ระดับ: ' + rk.tiers.map(t => `${t.icon} ${t.name} ${t.min.toLocaleString()}`).join(' • ') + ' RP</div>' : '') +
      '<div>เซิร์ฟเวอร์รีสตาร์ตระหว่างแข่ง (อัปเดตเกม) = รอบนั้นไม่นับแต้มของทุกคน</div>';
  }
  function renderRanked() {
    const on = acc.enabled, signed = on && !!acc.user;
    $('rk-season').textContent = `ซีซัน ${rk.season}${rk.seasonName ? ' • ' + rk.seasonName : ''}`;
    renderRankedRules();
    $('rk-off').classList.toggle('hidden', on);
    $('rk-off').textContent = PB.isApp ? 'Ranked เล่นได้บนเว็บไซต์ของเกม' : 'Ranked ยังไม่เปิดบนเซิร์ฟเวอร์นี้ (ต้องตั้งค่า Supabase ก่อน ดู docs/PAYMENTS.md)';
    $('rk-login').classList.toggle('hidden', !on || signed);
    $('rk-me').classList.toggle('hidden', !signed);
    $('rk-charname').textContent = PB.CHARACTERS[state.charIdx].name;
    if (!$('rk-name').value) $('rk-name').value = $('on-name').value;
    if (rk.me && rk.tiers.length) {
      const t = tierInfo(rk.me.tier), next = rk.tiers[rk.tiers.indexOf(t) + 1];
      $('rk-icon').textContent = t.icon;
      $('rk-tier').textContent = t.name;
      $('rk-rp').textContent = `${rk.me.rp.toLocaleString()} RP`;
      $('rk-bar').style.width = (next ? (rk.me.rp - t.min) / (next.min - t.min) : 1) * 100 + '%';
      $('rk-next').textContent = next ? `อีก ${next.min - rk.me.rp} RP ถึง ${next.icon} ${next.name}` : 'ระดับสูงสุดแล้ว!';
      $('rk-stats').textContent = `แข่ง ${rk.me.races} • ชนะ ${rk.me.wins}`;
    }
    $('rk-find').classList.toggle('hidden', rk.queued);
    // signed in with a profile on the server: the leaderboard shows the profile name (change it from 👤)
    const profName = PB.profile.onServer && PB.profile.current;
    if (profName) $('rk-name').value = profName.name;
    $('rk-name').title = profName ? 'ชื่อจากโปรไฟล์ แก้ได้ที่ปุ่ม 👤 หน้าแรก' : '';
    $('rk-char').disabled = $('rk-share').disabled = rk.queued;
    $('rk-name').disabled = rk.queued || !!profName;
    $('rk-queue').classList.toggle('hidden', !rk.queued);
    $('rk-board').innerHTML = rk.top.length ? rk.top.map((r, i) => {
      const t = tierInfo(r.tier), me = rk.me && r.name === rk.me.name && r.rp === rk.me.rp;
      return `<tr class="${me ? 'me' : ''}"><td>${i + 1}</td><td>${t.icon} ${esc(r.name)} ${flagHtml(r.country)}</td><td>${r.wins}/${r.races}</td><td>${r.rp.toLocaleString()} RP</td></tr>`;
    }).join('') : `<tr><td colspan="4" class="rk-empty">${on ? 'ยังไม่มีใครแข่ง Ranked ซีซันนี้ เป็นคนแรกเลย!' : ''}</td></tr>`;
  }
  acc.onChange(() => { if (state.screen === 'ranked') openRanked(); });
  function leaveQueue() { rk.queued = false; PB.net.send({ t: 'leaveQueue' }); }
  $('btn-ranked').addEventListener('click', () => { audio.init(); goScreen('ranked'); });
  $('rk-char').addEventListener('click', () => { state.mode = 'ranked'; goScreen('char'); });
  $('rk-logout').addEventListener('click', () => { rk.me = null; acc.logout(); });
  $('rk-send').addEventListener('click', async () => {
    const email = $('rk-email').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { $('rk-msg').textContent = 'ใส่อีเมลให้ถูกต้อง'; return; }
    $('rk-send').disabled = true; $('rk-msg').textContent = 'กำลังส่ง...';
    try { await acc.login(email); $('rk-msg').textContent = `ส่งลิงก์ไปที่ ${email} แล้ว เปิดอีเมลบนเครื่องนี้แล้วกดลิงก์เพื่อเข้าสู่ระบบ`; }
    catch (e) { $('rk-msg').textContent = 'ส่งลิงก์ไม่สำเร็จ ลองใหม่อีกครั้ง (' + e.message + ')'; }
    $('rk-send').disabled = false;
  });
  $('rk-find').addEventListener('click', async () => {
    audio.init();
    const name = $('rk-name').value.trim();
    if (!name) { $('rk-msg').textContent = 'ตั้งชื่อที่จะแสดงในตารางอันดับก่อน'; return; }
    store.set('pb-name', name); $('on-name').value = name;
    $('rk-msg').textContent = 'กำลังเชื่อมต่อ...';
    leaveOnline();
    try { await PB.net.connect(serverAddr(), () => { $('rk-msg').textContent = WAKING; }); }
    catch (e) { $('rk-msg').textContent = 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง'; return; }
    const token = await acc.token();
    if (!token) { $('rk-msg').textContent = 'กรุณาเข้าสู่ระบบใหม่อีกครั้ง'; return; }
    state.mode = 'ranked';
    PB.net.send({ t: 'rankedQueue', token, name, share: $('rk-share').checked, ...myRacer() });
    rk.queued = true;
    $('rk-msg').textContent = ''; $('rk-qtext').textContent = 'กำลังเข้าคิว...';
    renderRanked();
  });
  $('rk-cancel').addEventListener('click', () => { leaveQueue(); renderRanked(); });
  PB.net.on('queue', m => {
    if (m.replaced) { rk.queued = false; $('rk-msg').textContent = 'บัญชีนี้เข้าคิวจากหน้าจออื่นแล้ว'; renderRanked(); return; }
    if (!rk.queued) return;
    $('rk-qtext').textContent = m.n < 2 ? `กำลังหาผู้เล่นจริงอีกอย่างน้อย 1 คน... (ในคิว ${m.n} คน)` : `พบผู้เล่น ${m.n} คน! เริ่มแข่งใน ${m.wait} วินาที`;
  });
  // the server's verdict on a ranked race; it can arrive before or after this player's results screen
  PB.net.on('rankedResult', m => { rk.result = m; renderRankedResult(); });
  // online, signed in: what the server paid out after watching this player finish (it may come before the results screen)
  PB.net.on('reward', m => {
    if (m.save) PB.econ.apply(m.save);
    if (m.error) return;   // the results screen asks again itself (claimReward)
    if (m.race) PB.econ.settle(m.race, m.reward);
    if (!race || (m.race ? race.id !== m.race : !race.online)) return;   // an earlier race
    race.reward = m.reward;
    if (race.phase === 'done') renderReward(race.reward);
  });
  // the server caught this player's racer breaking the rules: it no longer counts, and pays nothing
  PB.net.on('flagged', m => {
    console.warn('[race] flagged by the server:', m.why);
    if (!race || !race.online) return;
    race.flagged = true;
    PB.econ.settle(race.id, null);
    bigMsg('⚠️ ข้อมูลการแข่งผิดปกติ', true);
    if (race.phase === 'done') renderReward(null);
  });
  function renderRankedResult() {
    const el = $('res-ranked'), m = rk.result;
    el.classList.toggle('hidden', !(race && race.ranked));
    if (!m) { el.textContent = 'กำลังรอผลการแข่งของทุกคนเพื่อคำนวณแต้ม Ranked...'; return; }
    if (m.error) { el.textContent = m.lost ? 'หลุดจากเซิร์ฟเวอร์ก่อนจบการแข่ง: Ranked รอบนี้ไม่นับแต้ม' : 'บันทึกผล Ranked ไม่สำเร็จ'; return; }
    const why = { invalid: ' (ข้อมูลการแข่งผิดปกติ นับเป็นอันดับท้าย)', left: ' (ออกกลางคัน)', timeout: ' (หมดเวลา)' }[m.out] || '';
    const t = tierInfo(m.tier);
    el.innerHTML = `🏆 Ranked: อันดับ <b>${m.place}/${m.humans}</b> ในผู้เล่นจริง${why} • ` +
      `<b class="${m.delta >= 0 ? 'up' : 'down'}">${m.delta >= 0 ? '+' : ''}${m.delta} RP</b> → ${t.icon} ${t.name} ${m.rp.toLocaleString()} RP`;
    if (rk.me) Object.assign(rk.me, { rp: m.rp, tier: m.tier });
  }

  const net = PB.net;
  net.on('room', () => {
    if (state.screen === 'online') goScreen('lobby');
    else if (state.screen === 'lobby') renderLobby();
  });
  // the server refused our stat tuning (it breaks the rules): we race with the racer's own stats, and the lobby says so
  net.on('tuneRefused', () => { state.tuneRefused = true; if (state.screen === 'lobby') renderLobby(); });
  net.on('error', m => {
    if (state.screen === 'ranked') { rk.queued = false; $('rk-msg').textContent = m.msg; renderRanked(); }
    else if (state.screen === 'lobby') $('lb-wait').textContent = m.msg;
    else {
      $('on-msg').textContent = m.msg;
      if (m.watch) {   // full or already racing: a seat to watch from instead
        const b = document.createElement('button');
        b.className = 'btn small'; b.textContent = '👁 เข้าดูแทน';
        b.addEventListener('click', () => connectAnd({ t: 'join', code: m.watch, watch: true }));
        $('on-msg').append(' ', b);
      }
    }
  });
  net.on('start', m => {
    state.trackIdx = m.track; state.diff = m.diff; state.items = m.items !== false;
    togglePause(false);
    $('scr-results').classList.remove('show');
    rk.queued = false; rk.result = null;
    startRace(m.grid, { elapsed: m.elapsed });
    if (m.race) race.id = m.race;
    race.ranked = !!m.ranked;
    if (!race.watch) metric('race_start', { mode: race.ranked ? 'ranked' : 'online', char: race.player.def.id });
  });
  net.on('lobby', () => { if (state.mode === 'online') goScreen('lobby'); });
  net.on('state', m => {
    if (!race || !race.online) return;
    const now = performance.now();
    for (const pk of m.r || []) {
      const r = race.racers.find(q => q.netId === pk.id);
      if (r && !r.auth) {
        // A stalled tab can receive the whole fall and recovery before the next frame.
        // Keep the return event with the newest position even after protection expires.
        const prev = r.net || r.handoffState;
        r.handoffState = null;
        const wasFalling = prev ? prev.a === 2 : r.falling;
        const timerRestarted = pk.rt > (prev?.rt ?? r.respawnT);
        pk.respawned = pk.a !== 2 && (wasFalling || timerRestarted || prev?.respawned === true);
        pk.controller = m.from || r.netId;
        // a watcher who came in mid-race: this racer goes straight from the grid to where it is now
        if (race.late && !r.placed && Number.isInteger(pk.i)) { r.placed = true; r.idx = pk.i; pk.respawned = true; }
        pk.at = now; pk.pending = true; r.net = pk;
      }
    }
  });
  net.on('event', m => {
    if (!race || !race.online) return;
    if (m.e === 'item') {
      if (!isItem(m.it)) return;
      const r = race.racers.find(q => q.netId === m.r);
      if (r && !r.auth && !r.finishReported) {
        applyItem(r, m);
        // Retire the spent item and only its own timer in the preceding state.
        const previous = r.net || r.handoffState;
        if (previous) previous.botItem = previous.botRoll = undefined;
        if (previous && m.it === 'shield') previous.sh = undefined;
        if (previous && m.it === 'turbo') previous.tu = undefined;
        // Use the driver's exact post-item charge. Our local standings can differ.
        if (r.def.ult && (previous?.st ?? r.stage) !== 4 && Number.isFinite(m.u) && m.u >= 0 && m.u <= 100) {
          if (previous) previous.u = m.u;
          r.ult = m.u;
        }
      }
    } else if (m.e === 'boom') {
      const p = race.projectiles.find(q => q.id === m.pid);
      if (p) { p.pos.set(m.x, m.y, m.z); detonate(p, !!m.ab); }
    } else if (m.e === 'ult') {
      if (m.r == null) return;
      const r = race.racers.find(q => q.netId === m.r);
      if (!r || r.auth || r.finishReported) return;
      // A target can finish in transit. Show the usual sky bolt without hitting another racer.
      const tg = m.tg == null ? null : race.racers.find(q => q.netId === m.tg && !q.finishReported);
      lightningStrike(r, tg || null);
    } else if (m.e === 'mine') {
      const mn = race.mines.find(q => q.id === m.pid);
      if (mn && !mn.dead) { mn.dead = true; explode(mn.pos.clone(), 5, 0xff5020); }
    }
  });
  // a player who leaves mid-race keeps racing as a bot (driven by the host)
  net.on('left', m => {
    if (state.screen === 'lobby') renderLobby();
    if (!race || !race.online) return;
    const r = race.racers.find(q => q.netId === m.id);
    if (r && r.ctrl === 'remote') {
      r.ctrl = 'bot';
      bigMsg(`${r.name} ออกจากเกม`, true);
    }
    takeOverBots(m.id);
    if (race.watch) showWatched();   // the way out reads differently for the host
  });
  // A host change can transfer existing bots as well as the departing racer.
  function takeOverBots(departedId) {
    for (const r of race.racers) {
      if (r.ctrl !== 'bot' || (!r.net && !r.handoffState)) continue;
      if (!r.auth) {
        // The next host can leave before sending its first update for this bot.
        if (r.net?.controller !== departedId) continue;
        if (race.phase !== 'countdown') r.handoffState = r.net;
        r.net = null;
        continue;
      }
      // Stop waiting before applying any queued state, exactly once.
      r.net = r.net || r.handoffState;
      r.handoffState = null;
      if (race.phase !== 'countdown') {
        if (r.net.pending) r.updateRemote(0, race.track, true);
        // The flight timer and vertical speed correspond to the reported height.
        r.takeoverJumpY = r.air && !r.glided && !r.falling && Number.isFinite(r.net.y) ? r.net.y : null;
        // The server identifies the controller separately from the bot it drives.
        const { botItem, botWait, botRoll, controller } = r.net;
        if (race.items && !r.finished && controller !== r.netId && !r.item && r.rolling <= 0) {
          if (isBotItem(botItem) && Number.isFinite(botWait) && botWait >= 0 && botWait <= 4) {
            r.item = botItem;
            r.aiItemTimer = botWait;
          } else if (isBotItem(botRoll?.it) && Number.isFinite(botRoll.left) &&
                     botRoll.left > 0 && botRoll.left <= BOT_ROLL_TIME) {
            // The original pickup already selected an item and charged the gauge.
            r.pendingItem = botRoll.it;
            r.rolling = botRoll.left;
          }
        }
        // Smoothing may put the board across the line from its reported lap.
        // Start local physics on the reported side without replaying the pose.
        const { i, x, y, z } = r.net, { N } = race.track;
        if (Number.isInteger(i) && i >= 0 && i < N && Math.abs(r.idx - i) > N / 2 &&
            Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
          r.pos.set(x, y, z);
          r.idx = i;
          r.progress = (r.lap - 1) * N + i;
        }
      }
      r.net = null;
    }
  }
  // the server is shutting down (an update or the free plan going to sleep): rooms and races on it are gone
  net.on('serverRestart', () => {
    if (race && race.online && race.ranked) $('res-ranked').textContent = 'เซิร์ฟเวอร์รีสตาร์ต: Ranked รอบนี้ไม่นับแต้ม';
  });
  net.on('disconnect', () => {
    const lost = PB.net.restarting ? 'เซิร์ฟเวอร์กำลังรีสตาร์ต ห้องนี้ปิดแล้ว เข้าใหม่ได้ในอีกสักครู่' : 'หลุดจากเซิร์ฟเวอร์';
    if (rk.queued) { rk.queued = false; $('rk-msg').textContent = lost; renderRanked(); }
    if (race && race.online && race.watch) { goScreen('online'); $('on-msg').textContent = lost; }   // nothing left to watch
    else if (race && race.online) {
      // finish the race offline: everyone else becomes a local bot (a Ranked race the server never finished earns no RP)
      race.online = false;
      race.racers.forEach(r => { if (r.ctrl === 'remote') r.ctrl = 'bot'; });
      takeOverBots();
      bigMsg(PB.net.restarting ? 'เซิร์ฟเวอร์รีสตาร์ต' : 'หลุดจากเซิร์ฟเวอร์', true);
      if (race.ranked && !rk.result) rk.result = { error: true, lost: true };
    } else if (state.screen === 'lobby') {
      goScreen('online'); $('on-msg').textContent = lost;
    }
  });

  // character grid
  let portraits = {};
  // Characters with artwork (def.art, def.artFace = [centre x, centre y, square size] of the face in the picture's pixels)
  // show a crop of it on their card instead of the rendered head. Off for now: every card shows the rendered head
  // (the artwork still slides in for the ultimate). Set CARD_ART = true to bring it back.
  const CARD_ART = false;
  async function artPortraits() {
    if (!CARD_ART) return;
    await Promise.all(PB.CHARACTERS.filter(c => c.art && c.artFace).map(async c => {
      try {
        // onload rather than decode(), which can stall; and never hold up the boot for more than a few seconds
        const img = new Image();
        const ok = await new Promise(res => { img.onload = () => res(true); img.onerror = () => res(false); setTimeout(() => res(false), 4000); img.src = c.art; });
        if (!ok) return;
        const [cx, cy, s] = c.artFace, out = document.createElement('canvas'); out.width = out.height = 160;
        out.getContext('2d').drawImage(img, cx - s / 2, cy - s / 2, s, s, 0, 0, 160, 160);
        portraits[c.id] = out.toDataURL();
      } catch (e) { console.warn('artwork for ' + c.id + ' could not be loaded', e); }
    }));
  }
  function buildCharGrid() {
    const grid = $('char-grid');
    grid.innerHTML = '';
    PB.CHARACTERS.forEach((c, i) => {
      const d = document.createElement('div');
      d.className = 'char-card';
      d.innerHTML = `<img src="${portraits[c.id]}" alt=""><i class="mst-lv"></i><span>${c.name}</span>`;
      d.addEventListener('click', () => { audio.sfx('select'); PB.profile.keepChar(c.id); selectChar(i); });
      grid.appendChild(d);
    });
  }
  function selectChar(i) {
    state.charIdx = i;
    const c = PB.CHARACTERS[i];
    document.querySelectorAll('.char-card').forEach((d, k) => d.classList.toggle('sel', k === i));
    $('char-name').textContent = c.name;
    $('char-title').textContent = c.title;
    const u = c.ult && ULTS[c.ult];
    const ps = PASSIVES[c.id];
    $('char-passive').innerHTML = ps ? `${ps.icon} ติดตัว: <b>${ps.name}</b> — ${ps.desc}` : '';
    $('char-ult').innerHTML = u ? `★ ท่าไม้ตาย Lv.4: <b>${u.name}</b> — ${u.desc}` : 'ท่าไม้ตาย Lv.4: ยังไม่มี (เร็วๆ นี้)';
    showStats(c);
    showMastery(c);
    setMenuModel(myDress(c));
  }

  // ---------------- character mastery: levels earned by racing with a character (js/rules.js R.MASTERY) ----------------
  // The jet colour from mastery can be turned on or off per character; until the player chooses, it shows on the default
  // skin only, so it never covers a skin someone picked for its flame.
  const FLAME_KEY = 'pb-mflame';
  const flamePref = (() => { try { return JSON.parse(localStorage.getItem(FLAME_KEY)) || {}; } catch (e) { return {}; } })();
  const flameOn = id => (typeof flamePref[id] === 'boolean' ? flamePref[id] : PB.shop.skin === 'default');
  // a racer's def in a skin, with the mastery jet colour on top when it is unlocked and on
  function dressAs(c, skin, level, flame, outfit) {
    const def = PB.shop.dress(c, skin, outfit), look = RULES.masteryLook(c.id, level || 0);
    return flame && look.flame !== null ? Object.assign({}, def, { flame: look.flame, rainbow: false }) : def;
  }
  const myDress = c => dressAs(c, PB.shop.skin, PB.pass.mastery(c.id).level, flameOn(c.id), PB.shop.outfit(c.id));
  // what the server is told about our racer (it looks the mastery level up itself)
  const myRacer = () => { const c = PB.CHARACTERS[state.charIdx]; return { char: c.id, skin: PB.shop.skin, outfit: PB.shop.outfit(c.id), mf: flameOn(c.id) }; };
  function masteryRewardText(id, level) {
    const rw = RULES.masteryReward(id, level);
    if (!rw) return '';
    if (rw.coins) return `🪙 ${rw.coins}`;
    const dot = rw.flame !== undefined ? `<i class="mst-dot" style="background:${hex(rw.flame)}"></i>สีไฟไอพ่น` : '';
    return [rw.title ? `ฉายา “${rw.title}”` : '', dot, rw.frame ? 'กรอบชื่อทอง' : ''].filter(Boolean).join(' + ');
  }
  function showMastery(c) {
    const m = PB.pass.mastery(c.id), look = RULES.masteryLook(c.id, m.level);
    document.querySelectorAll('.char-card .mst-lv').forEach((e, i) => { const l = PB.pass.mastery(PB.CHARACTERS[i].id).level; e.textContent = l > 1 ? l : ''; });
    $('char-title').textContent = c.title + (look.title ? ` • 🎖️ ${look.title}` : '');
    $('mst-level').textContent = `Lv.${m.level}`;
    $('mst-bar').style.width = (m.need ? m.into / m.need : 1) * 100 + '%';
    $('mst-text').textContent = m.need ? `${m.into.toLocaleString()}/${m.need.toLocaleString()}` : 'สูงสุดแล้ว';
    $('mst-flame').classList.toggle('hidden', look.flame === null);
    $('mst-flame').textContent = flameOn(c.id) ? '🔥 ไฟประจำตัว: เปิด' : '🔥 ไฟประจำตัว: ปิด';
    $('mst-flame').setAttribute('aria-pressed', flameOn(c.id));
    let rows = '';
    for (let l = 2; l <= RULES.MASTERY_MAX; l++) rows += `<li class="${l <= m.level ? 'got' : ''}"><b>Lv.${l}</b><span>${masteryRewardText(c.id, l)}</span>${l <= m.level ? '✔' : ''}</li>`;
    $('mst-list').innerHTML = rows;
  }
  const openMastery = on => { $('mst-panel').classList.toggle('hidden', !on); $('mst-open').setAttribute('aria-expanded', on); };
  $('mst-open').addEventListener('click', () => { audio.sfx('select'); openMastery($('mst-panel').classList.contains('hidden')); });
  $('mst-close').addEventListener('click', () => openMastery(false));
  $('mst-flame').addEventListener('click', () => {
    const c = PB.CHARACTERS[state.charIdx];
    flamePref[c.id] = !flameOn(c.id);
    try { localStorage.setItem(FLAME_KEY, JSON.stringify(flamePref)); } catch (e) { /* storage unavailable */ }
    audio.sfx('select'); showMastery(c); setMenuModel(myDress(c));
  });

  // ---------------- stat tuning: a fixed budget of points per racer ----------------
  // The budget is the sum of the racer's own stats. Points can be moved between speed / accel / handling, each staying
  // 1..5 and at most TUNE_SPAN away from the racer's own value: a racer can lean further into a style, never get more in total.
  const TUNE_KEY = 'pb.tune', STAT_KEYS = ['speed', 'accel', 'handling'], TUNE_SPAN = 2;
  const tunes = (() => { try { return JSON.parse(localStorage.getItem(TUNE_KEY)) || {}; } catch (e) { return {}; } })();
  const saveTunes = () => { try { localStorage.setItem(TUNE_KEY, JSON.stringify(tunes)); } catch (e) { /* storage unavailable */ } };
  const statSum = s => STAT_KEYS.reduce((n, k) => n + s[k], 0);
  const tuneLo = (c, k) => Math.max(1, c.stats[k] - TUNE_SPAN), tuneHi = (c, k) => Math.min(5, c.stats[k] + TUNE_SPAN);
  const tuneOk = (c, s) => STAT_KEYS.every(k => Number.isInteger(s[k]) && s[k] >= tuneLo(c, k) && s[k] <= tuneHi(c, k)) && statSum(s) <= statSum(c.stats);
  // the stats this player races with: their saved tuning when it is within the rules, otherwise the racer's own
  function tunedStats(c) {
    const t = tunes[c.id];
    return t && tuneOk(c, t) ? { speed: t.speed, accel: t.accel, handling: t.handling } : Object.assign({}, c.stats);
  }
  // what goes to the server with our character: the tuning, or null when racing with the racer's own stats.
  // The server checks it against the same rules and puts its verdict in the starting grid (Ranked always gets null).
  function myTune() { state.tuneRefused = false; const c = PB.CHARACTERS[state.charIdx]; return tunes[c.id] ? tunedStats(c) : null; }
  // Ranked races use every racer's own stats, so the tuning is shown but locked there
  const tuneLocked = () => state.mode === 'ranked';
  function showStats(c) {
    const locked = tuneLocked(), s = locked ? Object.assign({}, c.stats) : tunedStats(c), left = statSum(c.stats) - statSum(s);
    STAT_KEYS.forEach(k => {
      const bar = $('st-' + k), row = bar.closest('.stat');
      bar.style.width = s[k] * 20 + '%';
      bar.parentNode.style.setProperty('--base', c.stats[k]);   // a tick marks the racer's own value
      row.querySelector('[data-d="-1"]').disabled = locked || s[k] <= tuneLo(c, k);
      row.querySelector('[data-d="1"]').disabled = locked || s[k] >= tuneHi(c, k) || left <= 0;
      row.classList.toggle('up', s[k] > c.stats[k]);
      row.classList.toggle('down', s[k] < c.stats[k]);
    });
    $('tune-left').innerHTML = locked ? '🔒 Ranked ใช้ค่ามาตรฐานของตัวละคร'
      : left > 0 ? `แต้มเหลือ <b>${left}</b> — กด + เพื่อใช้`
      : `แต้มรวม <b>${statSum(c.stats)}</b> • ย้ายแต้มได้ไม่เกิน ±${TUNE_SPAN} ต่อค่า`;
    $('btn-tune-reset').disabled = locked || !tunes[c.id];
  }
  document.querySelectorAll('#scr-char .stat').forEach(row => row.querySelectorAll('.tn').forEach(b => b.addEventListener('click', () => {
    if (tuneLocked()) return;
    const c = PB.CHARACTERS[state.charIdx], s = tunedStats(c);
    s[row.dataset.stat] += +b.dataset.d;
    if (!tuneOk(c, s)) return;
    if (STAT_KEYS.every(k => s[k] === c.stats[k])) delete tunes[c.id]; else tunes[c.id] = s;
    saveTunes(); audio.sfx('select'); showStats(c);
  })));
  $('btn-tune-reset').addEventListener('click', () => {
    const c = PB.CHARACTERS[state.charIdx];
    delete tunes[c.id]; saveTunes(); audio.sfx('select'); showStats(c);
  });

  // ---------------- shop ----------------
  // the showroom model wears whichever skin is picked in the grid, so it can be tried before buying
  // tab 'board': board skins, for every racer; tab 'outfit': clothes, for one racer at a time (shopUI.char)
  const shopUI = { tab: 'board', sel: PB.shop.skin, char: '' };
  const hex = n => '#' + n.toString(16).padStart(6, '0');
  const showCoins = () => document.querySelectorAll('[data-coins]').forEach(e => { e.textContent = PB.shop.coins.toLocaleString(); });
  PB.shop.onChange(showCoins);
  showCoins();
  // color chip for a skin: board / stripe / flame on the current character
  function swatch(id) {
    const k = PB.shop.find(id), d = PB.shop.dress(PB.CHARACTERS[state.charIdx], id);
    const chip = PB.looks.deckChip(k);
    if (chip) return `url(${chip}) center/cover`;
    return k.rainbow ? 'linear-gradient(135deg,#ff3a3a,#ffd23a,#3aff7a,#22c0ff,#b03aff)'
      : `linear-gradient(135deg,${hex(d.board)} 55%,${hex(d.boardAccent)} 55% 75%,${hex(d.flame)} 75%)`;
  }
  const shopChar = () => PB.CHARACTERS.find(c => c.id === shopUI.char) || PB.CHARACTERS[state.charIdx];
  // pictures of a racer in each outfit, drawn once
  const outfitPics = {};
  function outfitPic(c, id) {
    if (!outfitPics[c.id]) {
      const ids = [''].concat(RULES.OUTFITS.filter(o => o.char === c.id).map(o => o.id)), pics = PB.renderPortraits(ids.map(o => PB.shop.dress(c, 'default', o)));
      outfitPics[c.id] = Object.fromEntries(ids.map((o, i) => [o, pics[i]]));
    }
    return outfitPics[c.id][id];
  }
  function buildOutfitGrid() {
    const c = shopChar(), worn = PB.shop.outfit(c.id);
    $('shop-chars').innerHTML = PB.CHARACTERS.map(h => `<button class="${h.id === c.id ? 'sel' : ''}" data-char="${h.id}" title="${h.name}"><img src="${portraits[h.id] || ''}" alt="${h.name}"></button>`).join('');
    $('shop-chars').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { audio.sfx('select'); shopUI.char = b.dataset.char; pickOutfit(PB.shop.outfit(shopUI.char)); }));
    $('shop-grid').innerHTML = [{ id: '', name: 'ชุดประจำตัว', rarity: 'common' }].concat(PB.shop.outfitsOf(c.id)).map(k => {
      const tag = k.id === worn ? '✔ ใส่อยู่' : !k.id || PB.shop.owns(k.id) ? 'มีแล้ว' : k.gem ? `💎 ${gemPrice(k.id).toLocaleString()}` : `🪙 ${k.price.toLocaleString()}`;
      return `<div class="shop-card r-${k.rarity}${k.id === shopUI.sel ? ' sel' : ''}" data-skin="${k.id}">` +
        `<img class="sw" src="${outfitPic(c, k.id)}" alt=""><div class="nm">${k.name}</div><div class="pr">${tag}</div></div>`;
    }).join('');
    $('shop-grid').querySelectorAll('.shop-card').forEach(d => d.addEventListener('click', () => { audio.sfx('select'); pickOutfit(d.dataset.skin); }));
  }
  // the price or state on the big button, shared by both tabs
  function shopAct(k, worn, owned) {
    const act = $('btn-shop-act');
    act.disabled = worn;
    act.textContent = worn ? '✔ ใส่อยู่' : owned ? (k.char || !k.id ? 'ใส่ชุดนี้' : 'ใส่สกินนี้')
      : k.gem ? `${PB.account.isGuest() ? '🔒 ' : ''}ซื้อ 💎 ${gemPrice(k.id).toLocaleString()}` : `ซื้อ 🪙 ${k.price.toLocaleString()}`;
  }
  function pickOutfit(id) {
    const c = shopChar(), k = RULES.outfit(id) || { id: '', name: 'ชุดประจำตัว', rarity: 'common' };
    shopUI.sel = k.id; shopUI.char = c.id;
    $('shop-name').textContent = k.name;
    $('shop-rarity').textContent = `${c.name} • ${PB.RARITY[k.rarity]}`;
    $('shop-rarity').className = 'shop-rarity r-' + k.rarity;
    $('shop-msg').textContent = '';
    shopAct(k, k.id === PB.shop.outfit(c.id), !k.id || PB.shop.owns(k.id));
    buildOutfitGrid();
    setMenuModel(PB.shop.dress(c, PB.shop.skin, k.id));
  }
  function shopTab(tab) {
    shopUI.tab = tab;
    document.querySelectorAll('#shop-tabs button').forEach(b => b.classList.toggle('sel', b.dataset.tab === tab));
    $('shop-chars').classList.toggle('hidden', tab !== 'outfit');
    $('shop-grid').classList.toggle('outfits', tab === 'outfit');
    $('shop-sub').textContent = tab === 'outfit' ? 'ชุดและเครื่องประดับ • เลือกแยกได้ทุกตัวละคร • ไม่เพิ่มความเร็ว' : 'สกินบอร์ด + ไฟ Booster • ใช้ได้กับทุกตัวละคร • ไม่เพิ่มความเร็ว';
    $('shop-grid').scrollTop = 0;
    if (tab === 'outfit') pickOutfit(PB.shop.outfit(shopChar().id)); else pickSkin(PB.shop.skin);
  }
  document.querySelectorAll('#shop-tabs button').forEach(b => b.addEventListener('click', () => { audio.sfx('select'); shopTab(b.dataset.tab); }));
  function buildShopGrid() {
    const grid = $('shop-grid');
    grid.innerHTML = PB.shop.shown().map(k => {
      const sw = swatch(k.id);
      const tag = k.id === PB.shop.skin ? '✔ ใส่อยู่' : PB.shop.owns(k.id) ? (k.pass ? '🎟️ Pass' : k.pack ? '🎁 Pack' : 'มีแล้ว')
        : k.gem ? `💎 ${gemPrice(k.id).toLocaleString()}` : `🪙 ${k.price.toLocaleString()}`;
      return `<div class="shop-card r-${k.rarity}${k.id === shopUI.sel ? ' sel' : ''}" data-skin="${k.id}">` +
        `<div class="sw" style="background:${sw}"></div><div class="nm">${k.name}</div><div class="pr">${tag}</div></div>`;
    }).join('');
    grid.querySelectorAll('.shop-card').forEach(c => c.addEventListener('click', () => { audio.sfx('select'); pickSkin(c.dataset.skin); }));
  }
  function pickSkin(id) {
    if (shopUI.tab === 'outfit') { pickOutfit(id); return; }
    shopUI.sel = id;
    const k = PB.shop.find(id);
    $('shop-name').textContent = k.name;
    $('shop-rarity').textContent = PB.RARITY[k.rarity];
    $('shop-rarity').className = 'shop-rarity r-' + k.rarity;
    $('shop-msg').textContent = '';
    shopAct(k, id === PB.shop.skin, PB.shop.owns(id));
    buildShopGrid();
    setMenuModel(PB.shop.dress(PB.CHARACTERS[state.charIdx], id, PB.shop.outfit(PB.CHARACTERS[state.charIdx].id)));
  }
  function openShop() { shopUI.char = PB.CHARACTERS[state.charIdx].id; shopTab(shopUI.tab); }
  const gemPrice = id => PB.pay.gemItems[id] || 0;
  // a gem skin: the server takes the gems, then the skin is given and worn
  async function buyWithGems(id) {
    const pay = PB.pay, cost = gemPrice(id), act = $('btn-shop-act');
    if (!pay.user) { askSignIn('ซื้อด้วย 💎 Gems'); return; }
    if (pay.gems !== null && pay.gems < cost) {
      $('shop-msg').innerHTML = `💎 ไม่พอ ขาดอีก ${(cost - pay.gems).toLocaleString()} <button class="chip" id="shop-topup">เติม Gems</button>`;
      $('shop-topup').addEventListener('click', () => { topupFrom = 'shop'; goScreen('topup'); });
      return;
    }
    act.disabled = true; $('shop-msg').textContent = 'กำลังซื้อ...';
    let msg = '';
    try {
      await pay.buyItem(id);
      PB.shop.equip(id); msg = '✔ ได้รับสกินแล้ว';
    } catch (e) {
      msg = e.status === 402 ? '💎 ไม่พอ เติม Gems ก่อนนะ' : e.status === 409 ? 'มีสกินนี้แล้ว' : 'ซื้อไม่สำเร็จ ลองใหม่อีกครั้ง';
    }
    pickSkin(id); $('shop-msg').textContent = msg;
  }
  $('btn-shop-act').addEventListener('click', async () => {
    const id = shopUI.sel, k = PB.shop.find(id), act = $('btn-shop-act');
    if (shopUI.tab === 'outfit' && !id) {   // back to the racer's own clothes
      PB.shop.takeOff(shopUI.char); audio.sfx('finish'); pickSkin(''); $('shop-msg').textContent = 'กลับมาใส่ชุดประจำตัวแล้ว';
      if (PB.net.room) PB.net.send({ t: 'setChar', ...myRacer(), tune: myTune() });
      return;
    }
    if (!PB.shop.owns(id) && k.gem) { buyWithGems(id); return; }
    if (PB.shop.owns(id)) PB.shop.equip(id);
    else {
      // signed in, the server takes the coins (economy.js); as a guest it happens in this browser
      act.disabled = true; $('shop-msg').textContent = PB.shop.signedIn ? 'กำลังซื้อ...' : '';
      const r = await PB.shop.buy(id);
      act.disabled = false;
      if (r !== 'ok') {
        $('shop-msg').textContent = r === 'coins' ? `เหรียญไม่พอ ขาดอีก 🪙 ${(k.price - PB.shop.coins).toLocaleString()} ลงแข่งเพื่อรับเหรียญ!`
          : 'ซื้อไม่สำเร็จ ลองใหม่อีกครั้ง';
        return;
      }
    }
    audio.sfx('finish');
    pickSkin(id);
    $('shop-msg').textContent = k.char ? 'ใส่ชุดแล้ว!' : 'ใส่สกินแล้ว!';
    if (PB.net.room) PB.net.send({ t: 'setChar', ...myRacer(), tune: myTune() });
  });

  // ---------------- daily missions + season pass ----------------
  const pass = PB.pass;
  function rewardHTML(rw) {
    if (!rw) return '';
    if (rw.coins) return `<span class="rw-ico">🪙</span><b>${rw.coins}</b>`;
    const k = PB.shop.find(rw.skin);
    return `<span class="rw-sw" style="background:${swatch(k.id)}"></span><b class="r-${k.rarity}">${k.name}</b>`;
  }
  // a season that ended while we were away (or with the game open): move on to the new one and say what was paid out
  function seasonEnded(e) {
    if (!e) return;
    const got = [e.coins ? `🪙 ${e.coins.toLocaleString()}` : '', ...e.skins.map(id => 'สกิน ' + PB.shop.find(id).name)].filter(Boolean).join(' + ');
    PB.toast(`🌊 ซีซัน ${RULES.SEASON.id} ${RULES.SEASON.name} เริ่มแล้ว!` + (got ? ` รางวัลซีซัน ${e.season} ที่ยังไม่ได้กดรับ: ${got}` : ''));
  }
  PB.econ.onEnded = seasonEnded;
  function checkSeason() {
    seasonEnded(pass.takeEnded());
    if (pass.stale) PB.econ.refresh().catch(e => console.warn('[season]', e));   // an account: the server moves it on
  }
  function updatePassBadge() { $('pass-dot').classList.toggle('hidden', !pass.pending()); }
  function renderPass() {
    const tier = pass.tier, pr = pass.progress();
    $('ps-season').textContent = `ซีซัน ${pass.SEASON.id} • ${pass.SEASON.name}`;
    $('ps-tier').textContent = tier;
    $('ps-xpbar').style.width = (pr ? pr.into / pr.need : 1) * 100 + '%';
    $('ps-xptext').textContent = pr ? `${pr.into.toLocaleString()} / ${pr.need.toLocaleString()} XP ถึง TIER ${tier + 1}` : 'ครบทุกขั้นแล้ว!';
    const days = pass.daysLeft(), next = pass.NEXT_SEASON;
    $('ps-days').textContent = `เหลือ ${days} วัน`;
    $('ps-next').classList.toggle('hidden', !next || days > 14);
    if (next) $('ps-next').textContent = `🌊 ซีซัน ${next.id} ${next.name} เริ่มต่อทันทีที่ซีซันนี้จบ รางวัลที่ถึงขั้นแล้วแต่ยังไม่กดรับ ระบบจะรับให้เอง`;
    $('ms-reset').textContent = `ภารกิจใหม่ใน ${pass.resetIn()} ชม.`;
    const ms = pass.missions();
    $('ms-list').innerHTML = ms.map(m => `<li class="${m.done ? 'done' : ''}"><div class="ms-text">${m.done ? '✅ ' : ''}${m.text}` +
      (m.id === 'boss' && !m.done ? ' <button class="chip ms-go" data-go-boss>ไปด่านบอส ▶</button>' : '') +
      `<div class="bar"><i style="width:${(m.prog / m.target) * 100}%"></i></div></div>` +
      `<div class="ms-prog">${m.prog}/${m.target}</div><div class="ms-rw">+${m.xp} XP<br>🪙 ${m.coins}</div></li>`).join('') +
      `<li class="bonus ${pass.bonusDone ? 'done' : ''}"><div class="ms-text">${pass.bonusDone ? '✅ ' : '⭐ '}ทำครบทั้ง 3 ภารกิจ</div>` +
      `<div class="ms-prog">${ms.filter(m => m.done).length}/3</div><div class="ms-rw">+${pass.ALL_DONE.xp} XP<br>🪙 ${pass.ALL_DONE.coins}</div></li>`;
    const cell = (t, prem) => {
      const rw = pass.tierReward(t, prem);
      if (!rw) return '<div class="ps-cell empty"></div>';
      const st = pass.isClaimed(t, prem) ? 'claimed' : pass.claimable(t, prem) ? 'ready' : 'locked';
      const lock = prem && !pass.premium ? '<i class="lock">🔒</i>' : '';
      return `<div class="ps-cell ${prem ? 'prem ' : ''}${st}" data-tier="${t}" data-prem="${prem ? 1 : 0}">${rewardHTML(rw)}${lock}` +
        `${st === 'claimed' ? '<i class="ok">✔</i>' : ''}</div>`;
    };
    let cols = '';
    for (let t = 1; t <= pass.TIERS; t++) {
      cols += `<div class="ps-col${t <= tier ? ' reached' : ''}${t === tier + 1 ? ' next' : ''}"><div class="ps-num">${t}</div>${cell(t, false)}${cell(t, true)}</div>`;
    }
    $('ps-track').innerHTML = cols;
    $('ps-track').querySelectorAll('.ps-cell.ready').forEach(c => c.addEventListener('click', () => claimTiers(+c.dataset.tier, c.dataset.prem === '1')));
    $('ps-claim').disabled = !pass.pending();
    const price = PB.pay.priceText(pass.PREMIUM_PRODUCT);
    $('ps-buy').textContent = pass.premium ? '✔ พรีเมียมแล้ว' : (PB.account.isGuest() ? '🔒 ' : '') + (price ? `ปลดล็อก ${price}` : 'ปลดล็อกพรีเมียม');
    $('ps-buy').disabled = pass.premium;
    $('ps-login').classList.toggle('hidden', pass.premium || !PB.pay.enabled || !!PB.account.user || !$('ps-login').dataset.asked);
    updatePassBadge();
  }
  // claim one tier, or 'all'; signed in, the server hands the rewards out (economy.js)
  let claiming = false;
  async function claimTiers(tier, premium) {
    if (claiming) return;
    claiming = true; $('ps-claim').disabled = true;
    try {
      const got = await pass.claim(tier, premium);
      if (got.length) claimed(got); else renderPass();
    } catch (e) { $('ps-msg').textContent = 'รับรางวัลไม่สำเร็จ ลองใหม่อีกครั้ง'; renderPass(); }
    claiming = false;
  }
  function claimed(list) {
    audio.sfx('finish');
    const coins = list.reduce((a, r) => a + (r.coins || 0), 0), skins = list.filter(r => r.skin).map(r => PB.shop.find(r.skin).name);
    $('ps-msg').textContent = 'ได้รับ ' + [coins ? `🪙 ${coins}` : '', ...skins.map(s => `สกิน ${s} (ใส่ได้ที่ร้านค้า)`)].filter(Boolean).join(' + ');
    renderPass();
  }
  function openPass() {
    checkSeason();
    $('ps-msg').textContent = '';
    renderPass();
    // scroll the reward track to the next tier to reach
    const next = $('ps-track').querySelector('.ps-col.next') || $('ps-track').lastElementChild;
    $('ps-track').scrollLeft = Math.max(0, next.offsetLeft - $('ps-track').clientWidth / 2);
  }
  $('btn-pass').addEventListener('click', () => { audio.init(); goScreen('pass'); });
  $('ps-claim').addEventListener('click', () => claimTiers('all'));
  $('ms-list').addEventListener('click', e => { if (e.target.closest('[data-go-boss]')) $('btn-boss').click(); });
  // the account's save changed (signed in / out, a purchase paid out, a reward): show it
  PB.econ.onChange(() => { updatePassBadge(); if (state.screen === 'pass') renderPass(); if (state.screen === 'shop') pickSkin(shopUI.sel); });
  // premium Pass: real money through Stripe (js/pay.js); a signed-in account keeps it across devices
  $('ps-buy').addEventListener('click', async () => {
    const pay = PB.pay;
    if (!pay.enabled) {
      $('ps-msg').textContent = PB.isApp ? 'ซื้อพรีเมียมได้บนเว็บไซต์ของเกม แล้วเข้าสู่ระบบบัญชีเดียวกัน'
        : 'ระบบชำระเงินยังไม่เปิดบนเซิร์ฟเวอร์นี้ ระหว่างนี้เก็บ XP ไว้ก่อนได้ รางวัลพรีเมียมย้อนรับได้ทั้งหมด';
      return;
    }
    if (!PB.account.user) { askSignIn('ปลดล็อก Pass พรีเมียม'); return; }
    $('ps-buy').disabled = true; $('ps-msg').textContent = 'กำลังไปหน้าชำระเงิน...';
    try { await pay.buy(pass.PREMIUM_PRODUCT); }
    catch (e) {
      $('ps-msg').textContent = e.status === 409 ? 'บัญชีนี้ซื้อพรีเมียมซีซันนี้ไปแล้ว กำลังกู้คืน...' : 'เปิดหน้าชำระเงินไม่สำเร็จ ลองใหม่อีกครั้ง';
      if (e.status === 409) pay.sync().then(renderPass).catch(() => {});
      renderPass();
    }
  });
  $('ps-send').addEventListener('click', async () => {
    const email = $('ps-email').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { $('ps-msg').textContent = 'ใส่อีเมลให้ถูกต้อง'; return; }
    $('ps-send').disabled = true; $('ps-msg').textContent = 'กำลังส่ง...';
    try { await PB.account.login(email); $('ps-msg').textContent = `ส่งลิงก์ไปที่ ${email} แล้ว เปิดอีเมลบนเครื่องนี้แล้วกดลิงก์เพื่อเข้าสู่ระบบ`; }
    catch (e) { $('ps-msg').textContent = 'ส่งลิงก์ไม่สำเร็จ ลองใหม่อีกครั้ง (' + e.message + ')'; }
    $('ps-send').disabled = false;
  });
  updatePassBadge();

  // ---------------- welcome: sign in or play as a guest (js/account.js) ----------------
  // shown on first open when this server has accounts; a guest plays at once (progress in this browser) but can't buy
  let welcomeBack = null;   // the screen ◀ returns to, or null on first open (then only the two choices)
  function askSignIn(what) {
    welcomeBack = state.screen === 'welcome' ? welcomeBack : state.screen || 'title';
    goScreen('welcome');
    $('wl-reason').textContent = `🔒 ผู้เล่น Guest ${what} ไม่ได้ เข้าสู่ระบบก่อนนะ`;
    $('wl-reason').classList.remove('hidden');
  }
  function renderWelcome() {
    const acc = PB.account, user = acc.user;
    $('wl-reason').classList.add('hidden');
    $('wl-signin').classList.toggle('hidden', !!user);
    $('wl-account').classList.toggle('hidden', !user);
    if (user) $('wl-user').textContent = user.email || 'ผู้เล่น';
    $('wl-guest-box').classList.toggle('hidden', !!user || (welcomeBack !== null && acc.choseGuest()));
    $('wl-back').classList.toggle('hidden', welcomeBack === null);
    $('wl-profile').classList.toggle('hidden', welcomeBack === null || !PB.profile.current);
    $('wl-msg').textContent = '';
  }
  function renderAccountButton() {
    const acc = PB.account, b = $('btn-account');
    b.classList.toggle('hidden', !acc.enabled);
    b.textContent = acc.user ? '👤 ' + ((acc.user.email || 'บัญชี').split('@')[0]).slice(0, 12) : '👤 Guest • เข้าสู่ระบบ';
  }
  $('btn-account').addEventListener('click', () => { audio.init(); welcomeBack = 'title'; goScreen('welcome'); });
  $('wl-back').addEventListener('click', () => goScreen(welcomeBack || 'title'));
  $('wl-guest').addEventListener('click', () => {
    audio.init(); PB.account.playAsGuest();
    if (!PB.profile.current) { openOnboard(false); return; }   // a new player: make a racer first
    goScreen(welcomeBack && welcomeBack !== 'welcome' ? welcomeBack : 'title');
  });
  $('wl-send').addEventListener('click', async () => {
    const email = $('wl-email').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { $('wl-msg').textContent = 'ใส่อีเมลให้ถูกต้อง'; return; }
    $('wl-send').disabled = true; $('wl-msg').textContent = 'กำลังส่ง...';
    try { await PB.account.login(email); $('wl-msg').textContent = `ส่งลิงก์ไปที่ ${email} แล้ว เปิดอีเมลบนเครื่องนี้แล้วกดลิงก์เพื่อเข้าสู่ระบบ`; }
    catch (e) { $('wl-msg').textContent = 'ส่งลิงก์ไม่สำเร็จ ลองใหม่อีกครั้ง (' + e.message + ')'; }
    $('wl-send').disabled = false;
  });
  $('wl-email').addEventListener('keydown', e => { if (e.key === 'Enter') $('wl-send').click(); });
  $('wl-logout').addEventListener('click', () => PB.account.logout());
  $('wl-profile').addEventListener('click', () => openOnboard(true));

  // ---------------- new player: a racer (all of them in one list), a name and a country, then the tutorial ----------------
  const ob = { char: null, edit: false, step: 1 };
  const RULES = PB.RULES;
  // the player's own racer in races on this device: their profile name (the racer's name until they have one)
  const myName = () => (PB.profile.current ? PB.profile.current.name : null);
  const flagHtml = c => (c ? `<span class="flag" title="${esc(c)}">${RULES.flag(c)}</span>` : '');
  RULES.COUNTRIES.forEach(([c, n]) => $('ob-country').insertAdjacentHTML('beforeend', `<option value="${c}">${RULES.flag(c)} ${n}</option>`));
  // edit: change name/country later (from the 👤 screen); otherwise the first-time setup that ends in the tutorial
  function openOnboard(edit) {
    const p = PB.profile.current;
    Object.assign(ob, { edit, char: edit && p ? PB.CHARACTERS[state.charIdx].id : p && p.char ? p.char : null, step: edit && p ? 2 : 1 });
    goScreen('onboard');
  }
  const tutRewardOpen = () => {
    const p = PB.profile.current;
    if (PB.account.user) return !(p && p.tutorialRewarded);
    return store.get('pb-tutorial-reward') !== '1';
  };
  function renderOnboard() {
    $('ob-step1').classList.toggle('hidden', ob.step !== 1);
    $('ob-step2').classList.toggle('hidden', ob.step !== 2);
    $('ob-msg').textContent = '';
    if (ob.step === 1) {
      $('ob-chars').innerHTML = PB.CHARACTERS.map(c =>
        `<button class="ob-char${c.id === ob.char ? ' sel' : ''}" data-char="${c.id}"><img src="${portraits[c.id] || ''}" alt=""><b>${esc(c.name)}</b><small>${esc(c.title)}</small></button>`).join('');
      $('ob-next').disabled = !ob.char;
      return;
    }
    const p = PB.profile.current, c = PB.CHARACTERS.find(x => x.id === ob.char) || PB.CHARACTERS[state.charIdx];
    $('ob-face').src = portraits[c.id] || '';
    $('ob-charname').textContent = c.name; $('ob-chartitle').textContent = c.title;
    $('ob-name').value = p ? p.name : (store.get('pb-name') || '');
    $('ob-country').value = p ? p.country : PB.profile.guessCountry();
    $('ob-title2').firstChild.textContent = ob.edit ? 'แก้ไขโปรไฟล์ ' : 'ตั้งชื่อตัวละคร ';
    $('ob-new').classList.toggle('hidden', ob.edit);
    $('ob-edit').classList.toggle('hidden', !ob.edit);
    const T = RULES.TUTORIAL_REWARD;
    $('ob-reward').textContent = tutRewardOpen() ? `รับ 🪙 ${T.coins} + ${T.xp} XP` : '1 นาที';
  }
  $('ob-chars').addEventListener('click', e => {
    const b = e.target.closest('[data-char]');
    if (!b) return;
    audio.init(); audio.sfx('select'); ob.char = b.dataset.char; renderOnboard(); showcaseChar(ob.char);
  });
  // the picked racer stands on the menu stage behind the panel
  function showcaseChar(id) {
    const i = PB.CHARACTERS.findIndex(c => c.id === id);
    if (i < 0) return;
    state.charIdx = i;
    setMenuModel(PB.shop.dress(PB.CHARACTERS[i], PB.shop.skin, PB.shop.outfit(id)));
  }
  $('ob-next').addEventListener('click', () => { if (ob.char) { ob.step = 2; audio.sfx('select'); renderOnboard(); } });
  async function saveOnboard() {
    const btns = ['ob-tut', 'ob-skip', 'ob-save'].map($);
    btns.forEach(b => { b.disabled = true; });
    $('ob-msg').textContent = 'กำลังบันทึก...';
    try {
      const p = await PB.profile.save({ name: $('ob-name').value, country: $('ob-country').value, char: ob.char });
      store.set('pb-name', p.name); $('on-name').value = p.name; $('rk-name').value = p.name;
      if (ob.char) { PB.profile.keepChar(ob.char); showcaseChar(ob.char); }
      $('ob-msg').textContent = '';
      return p;
    } catch (e) {
      $('ob-msg').textContent = e.message && !/^HTTP/.test(e.message) ? e.message : 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง';
      return null;
    } finally { btns.forEach(b => { b.disabled = false; }); }
  }
  $('ob-tut').addEventListener('click', async () => {
    audio.init();
    if (!(await saveOnboard())) return;
    leaveOnline(); state.mode = 'solo'; startRace(null, { tutorial: true });
  });
  $('ob-skip').addEventListener('click', async () => {
    if (!(await saveOnboard())) return;
    goScreen('title');
    PB.toast('ข้ามบทสอนแล้ว จึงไม่ได้รับรางวัล • เล่นบทสอนครบทุกขั้นจากเมนู 🎓 เมื่อไรก็ได้ เพื่อรับรางวัล');
  });
  $('ob-save').addEventListener('click', async () => { if (await saveOnboard()) { PB.toast('✔ บันทึกโปรไฟล์แล้ว'); goScreen('title'); } });
  $('ob-back').addEventListener('click', () => goScreen('title'));
  $('ob-name').addEventListener('keydown', e => { if (e.key === 'Enter') (ob.edit ? $('ob-save') : $('ob-tut')).click(); });
  // the profile name is the name others see: in the lobby and (signed in) in the Ranked leaderboard
  PB.profile.onChange(() => {
    const p = PB.profile.current;
    if (p) { $('on-name').value = p.name; $('rk-name').value = p.name; }
    if (state.screen === 'ranked') renderRanked();
  });
  // signed in or out: buttons and locks follow; signing in from the welcome screen goes on to where the player was
  PB.account.onChange(() => {
    renderAccountButton(); renderOffer(); showGems();
    if (state.screen === 'shop') pickSkin(shopUI.sel);
    if (state.screen === 'pass') renderPass();
    if (state.screen === 'welcome') {
      if (PB.account.user && welcomeBack === null) {
        PB.toast('✔ เข้าสู่ระบบแล้ว ความคืบหน้าจะถูกบันทึกในบัญชี'); goScreen('title');
        PB.profile.ready.then(() => { if (!PB.profile.current && state.screen === 'title') openOnboard(false); });
      }
      else renderWelcome();
    }
  });

  // ---------------- Starter Pack (real money, js/pay.js) ----------------
  const pay = PB.pay;
  const fmtLeft = ms => { const h = Math.floor(ms / 3600e3), m = Math.floor(ms / 60e3) % 60; return `${h}:${String(m).padStart(2, '0')} ชม.`; };
  function renderOffer() {
    const open = pay.offerOpen(), left = fmtLeft(pay.offerLeft()), price = pay.priceText('starter');
    $('offer-banner').classList.toggle('hidden', !open);
    $('offer-banner').classList.toggle('locked', PB.account.isGuest());
    $('offer-price').textContent = price;
    $('offer-time').textContent = `เหลือ ${left}`;
    if (state.screen !== 'offer') return;
    $('offer-time2').textContent = left;
    $('offer-sw').style.background = swatch('starter_ace');
    $('offer-login').classList.toggle('hidden', !!pay.user);
    $('offer-account').classList.toggle('hidden', !pay.user);
    if (pay.user) $('offer-user').textContent = pay.user.email || 'ผู้เล่น';
    const bought = pay.bought.has('starter');
    $('offer-buy').textContent = bought ? '✔ ซื้อแล้ว ของอยู่ในร้านค้า' : `ซื้อ ${price}`;
    $('offer-buy').disabled = bought || !open;
  }
  pay.onChange = () => { renderOffer(); if (state.screen === 'pass') renderPass(); };
  setInterval(renderOffer, 30000);   // countdown
  $('offer-banner').addEventListener('click', () => { audio.init(); goScreen('offer'); });
  $('offer-send').addEventListener('click', async () => {
    const email = $('offer-email').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { $('offer-msg').textContent = 'ใส่อีเมลให้ถูกต้อง'; return; }
    $('offer-send').disabled = true; $('offer-msg').textContent = 'กำลังส่ง...';
    try { await pay.login(email); $('offer-msg').textContent = `ส่งลิงก์ไปที่ ${email} แล้ว เปิดอีเมลบนเครื่องนี้แล้วกดลิงก์เพื่อเข้าสู่ระบบ`; }
    catch (e) { $('offer-msg').textContent = 'ส่งลิงก์ไม่สำเร็จ ลองใหม่อีกครั้ง (' + e.message + ')'; }
    $('offer-send').disabled = false;
  });
  $('offer-logout').addEventListener('click', () => pay.logout());
  $('offer-buy').addEventListener('click', async () => {
    $('offer-buy').disabled = true; $('offer-msg').textContent = 'กำลังไปหน้าชำระเงิน...';
    try { await pay.buy('starter'); }
    catch (e) {
      $('offer-msg').textContent = e.status === 409 ? 'บัญชีนี้ซื้อ Starter Pack ไปแล้ว' : 'เปิดหน้าชำระเงินไม่สำเร็จ ลองใหม่อีกครั้ง';
      if (e.status === 409) pay.sync().catch(() => {});
      renderOffer();
    }
  });

  // ---------------- 💎 Gems top-up (real money, js/pay.js) ----------------
  let topupFrom = 'title';   // where ◀ goes back to
  const baht = amount => (amount / 100).toLocaleString() + ' บาท';
  const showGems = () => {
    document.querySelectorAll('[data-gem-btn]').forEach(b => { b.classList.toggle('hidden', !pay.enabled); b.classList.toggle('locked', PB.account.isGuest()); });
    document.querySelectorAll('[data-gems]').forEach(e => { e.textContent = pay.gems === null ? (pay.user ? '…' : '0') : pay.gems.toLocaleString(); });
  };
  document.querySelectorAll('[data-gem-btn]').forEach(b => b.addEventListener('click', () => {
    audio.init(); topupFrom = state.screen === 'shop' ? 'shop' : 'title'; goScreen('topup');
  }));
  $('tu-back').addEventListener('click', () => goScreen(topupFrom));
  function ledgerLine(x) {
    const [kind, what, x2] = x.reason.split(':');
    const label = kind === 'buy' ? `ซื้อสกิน ${PB.shop.find(what).name}`
      : kind === 'topup' ? `เติมแพ็ก ${((pay.products[what] || {}).gems || 0).toLocaleString()} 💎${x2 ? ' (x2 ครั้งแรก)' : ''}`
      : kind === 'refund' ? `คืนเงินแพ็ก ${((pay.products[what] || {}).gems || 0).toLocaleString()} 💎` : x.reason;
    const when = new Date(x.created_at).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' });
    return `<li><span>${esc(label)}</span><small>${when}</small><b class="${x.delta < 0 ? 'out' : 'in'}">${x.delta > 0 ? '+' : ''}${x.delta.toLocaleString()}</b></li>`;
  }
  function renderTopup() {
    showGems();
    if (state.screen !== 'topup') return;
    $('tu-balance').textContent = pay.gems === null ? '–' : pay.gems.toLocaleString();
    $('tu-login').classList.toggle('hidden', !pay.enabled || !!pay.user);
    $('tu-account').classList.toggle('hidden', !pay.enabled || !pay.user);
    if (!pay.enabled) { $('tu-msg').textContent = 'เซิร์ฟเวอร์นี้ยังไม่เปิดระบบเติมเงิน'; return; }
    if (!pay.user) return;
    $('tu-user').textContent = pay.user.email || 'ผู้เล่น';
    $('tu-packs').innerHTML = pay.gemPacks().map(p =>
      `<button class="tu-pack${p.x2 ? ' x2' : ''}" data-pack="${p.id}">${p.x2 ? '<em>x2 ครั้งแรก</em>' : ''}` +
      `<b>💎 ${(p.gems * (p.x2 ? 2 : 1)).toLocaleString()}</b><s>${p.x2 ? p.gems.toLocaleString() : ''}</s><span>${baht(p.amount)}</span></button>`).join('');
    $('tu-packs').querySelectorAll('.tu-pack').forEach(b => b.addEventListener('click', () => buyPack(b.dataset.pack)));
    $('tu-history').innerHTML = pay.history.length ? pay.history.map(ledgerLine).join('') : '<li class="empty">ยังไม่มีรายการ</li>';
  }
  async function buyPack(id) {
    audio.sfx('select');
    $('tu-packs').querySelectorAll('button').forEach(b => { b.disabled = true; });
    $('tu-msg').textContent = 'กำลังไปหน้าชำระเงิน...';
    try { await pay.buy(id); }
    catch (e) { renderTopup(); $('tu-msg').textContent = 'เปิดหน้าชำระเงินไม่สำเร็จ ลองใหม่อีกครั้ง'; }
  }
  $('tu-send').addEventListener('click', async () => {
    const email = $('tu-email').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { $('tu-msg').textContent = 'ใส่อีเมลให้ถูกต้อง'; return; }
    $('tu-send').disabled = true; $('tu-msg').textContent = 'กำลังส่ง...';
    try { await pay.login(email); $('tu-msg').textContent = `ส่งลิงก์ไปที่ ${email} แล้ว เปิดอีเมลบนเครื่องนี้แล้วกดลิงก์เพื่อเข้าสู่ระบบ`; }
    catch (e) { $('tu-msg').textContent = 'ส่งลิงก์ไม่สำเร็จ ลองใหม่อีกครั้ง (' + e.message + ')'; }
    $('tu-send').disabled = false;
  });
  $('tu-logout').addEventListener('click', () => pay.logout());
  const payChanged = pay.onChange;
  pay.onChange = () => { payChanged(); renderTopup(); if (state.screen === 'shop') buildShopGrid(); };
  showGems();

  // ---------------- AI Track Designer (trackai.js on the server) ----------------
  // Tracks Claude designed for this player are kept in this browser (newest first) and raced solo like any track;
  // online rooms and Ranked only use the built-in tracks, which the server knows (raceguard.js).
  const AI_KEY = 'pb-ai-tracks', AI_MAX = 8, BUILTIN_TRACKS = PB.TRACKS.length;
  const aiTracks = (() => { try { const a = JSON.parse(localStorage.getItem(AI_KEY)); return Array.isArray(a) ? a.slice(0, AI_MAX) : []; } catch (e) { return []; } })();
  const saveAiTracks = () => { try { localStorage.setItem(AI_KEY, JSON.stringify(aiTracks)); } catch (e) { /* storage full or off */ } };
  // PB.TRACKS = the built-in tracks, then the AI ones; state.trackIdx indexes it
  function syncAiTracks() { PB.TRACKS.length = BUILTIN_TRACKS; PB.TRACKS.push(...aiTracks); }
  syncAiTracks();
  let aiAvailable = false;
  PB.account.ready.then(() => {
    aiAvailable = !!PB.account.config.aiTracks;
    $('btn-ai-map').classList.toggle('hidden', !aiAvailable);   // not in the Android app or on a server without the AI
    if (state.screen === 'track') renderTrackCards();
  });
  // the lobby's way to the designer and the maps made earlier; going back returns to the lobby
  let trackFrom = 'char';
  $('btn-ai-map').addEventListener('click', () => {
    audio.init(); leaveOnline(); state.mode = 'solo'; goScreen('track'); trackFrom = 'online'; openAiDesigner();
  });
  $('btn-track-back').addEventListener('click', () => {
    const to = trackFrom; trackFrom = 'char';
    if (to === 'online') state.mode = 'online';
    goScreen(to);
  });
  function openAiDesigner() {
    $('ai-msg').classList.remove('busy');
    $('ai-msg').textContent = aiAvailable ? '' : 'เซิร์ฟเวอร์นี้ยังไม่เปิดระบบ AI ออกแบบด่าน';
    $('ai-go').disabled = !aiAvailable;
    $('ai-track').classList.remove('hidden');
    if (aiAvailable) $('ai-prompt').focus();
    metric('ai_open', { on: aiAvailable });
  }
  $('ai-close').addEventListener('click', () => { if (!$('ai-go').dataset.busy) $('ai-track').classList.add('hidden'); });
  document.querySelectorAll('[data-idea]').forEach(b => b.addEventListener('click', () => { audio.sfx('select'); $('ai-prompt').value = b.dataset.idea; }));
  // weather and hazard chips add to what is typed, so they can be combined
  document.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => {
    audio.sfx('select');
    const box = $('ai-prompt'), has = box.value.trim();
    if (has.includes(b.dataset.add)) return;
    box.value = (has ? has + ' ' : 'ด่านที่มี').concat(b.dataset.add).slice(0, 300);
  }));
  $('ai-go').addEventListener('click', async () => {
    const prompt = $('ai-prompt').value.trim();
    if (prompt.length < 3) { $('ai-msg').textContent = 'พิมพ์บอกก่อนว่าอยากได้ด่านแบบไหน'; return; }
    audio.sfx('select');
    const go = $('ai-go'), msg = $('ai-msg');
    go.disabled = true; go.dataset.busy = '1';
    msg.textContent = 'AI กำลังออกแบบด่าน (ประมาณ 20-60 วินาที)'; msg.classList.add('busy');
    const asked = performance.now();
    try {
      const r = await fetch('/api/track/design', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt }) });
      const body = await r.json().catch(() => ({}));
      if (!r.ok || !body.track) throw new Error(body.error || 'HTTP ' + r.status);
      const t = body.track;
      metric('ai_made', { secs: Math.round((performance.now() - asked) / 1000), theme: t.theme, tries: t.attempts });
      aiTracks.unshift(t); aiTracks.length = Math.min(aiTracks.length, AI_MAX);
      saveAiTracks(); syncAiTracks();
      state.trackIdx = BUILTIN_TRACKS;   // the new track, first of the AI ones
      renderTrackCards();
      $('track-grid').scrollTop = 0;   // its card is at the top
      $('ai-track').classList.add('hidden');
      audio.sfx('finish');
      $('ai-prompt').value = '';
    } catch (e) {
      msg.textContent = /^[฀-๿]/.test(e.message) ? e.message : 'สร้างด่านไม่สำเร็จ ลองใหม่อีกครั้ง';
      metric('ai_fail', { why: String(e.message).slice(0, 80) });
    } finally {
      msg.classList.remove('busy'); go.disabled = false; delete go.dataset.busy;
    }
  });

  // track grid with minimap previews; the first card opens the AI Track Designer
  function renderTrackCards() {
    const grid = $('track-grid');
    grid.innerHTML = '';
    if (state.trackIdx >= PB.TRACKS.length) state.trackIdx = 0;
    const make = document.createElement('div');
    make.className = 'track-card ai-new';
    make.innerHTML = '<div class="ai-spark">✨</div><h3>AI สร้างด่าน</h3><div class="th">พิมพ์บอก แล้ว AI ออกแบบให้</div>';
    make.addEventListener('click', () => { audio.sfx('select'); openAiDesigner(); });
    grid.appendChild(make);
    // the player's AI tracks come first (newest on top), then the built-in ones; i stays the index in PB.TRACKS
    const order = [...PB.TRACKS.keys()];
    [...order.slice(BUILTIN_TRACKS), ...order.slice(0, BUILTIN_TRACKS)].forEach(i => {
      const t = PB.TRACKS[i], d = document.createElement('div');
      d.className = 'track-card' + (i === state.trackIdx ? ' sel' : '');
      const cv = document.createElement('canvas'); cv.width = 280; cv.height = 200;
      const pts = PB.trackPreview(t, 200);
      const ctx = cv.getContext('2d');
      const bg = { cove: ['#1aa3c9', '#7fe0ff'], neon: ['#0a0420', '#3a0f5a'], volcano: ['#40100a', '#ff8a40'],
        sky: ['#4aa0ff', '#ffe6f5'], snow: ['#061230', '#7ab0e0'], abyss: ['#021c28', '#0b7a8a'] }[t.theme];
      const gr = ctx.createLinearGradient(0, 0, 0, 200); gr.addColorStop(0, bg[0]); gr.addColorStop(1, bg[1]);
      ctx.fillStyle = gr; ctx.fillRect(0, 0, 280, 200);
      drawPath(ctx, pts, 280, 200, 22, t.theme === 'neon' ? '#22f0ff' : '#ffffff', 7);
      d.appendChild(cv);
      // sky, weather and hazards of an AI-designed track, as small icons over the map
      const tags = PB.hazards.tags(t);
      if (tags.length) d.insertAdjacentHTML('beforeend', `<div class="tr-tags">${tags.map(g => `<span title="${esc(g.th)}">${g.icon}</span>`).join('')}</div>`);
      d.insertAdjacentHTML('beforeend', `<h3>${esc(t.name)}</h3><div class="th">${esc(t.th)}</div><p>${esc(t.desc || '')}</p>`);
      if (t.ai) {
        // made by the AI Track Designer: labelled as such, with what the player asked for, and can be removed
        d.insertAdjacentHTML('beforeend', '<span class="ai-badge">✨ AI</span><button class="ai-del" title="ลบด่านนี้" aria-label="ลบด่านนี้">✕</button>');
        d.title = 'ออกแบบโดย AI จากคำขอ: ' + (t.prompt || '');
        d.querySelector('.ai-del').addEventListener('click', e => {
          e.stopPropagation(); audio.sfx('select');
          aiTracks.splice(i - BUILTIN_TRACKS, 1); saveAiTracks(); syncAiTracks();
          if (state.trackIdx >= i) state.trackIdx = Math.max(0, state.trackIdx === i ? 0 : state.trackIdx - 1);
          renderTrackCards();
        });
      }
      d.addEventListener('click', () => {
        audio.sfx('select'); state.trackIdx = i;
        grid.querySelectorAll('.track-card').forEach(e => e.classList.toggle('sel', e === d));
      });
      grid.appendChild(d);
    });
  }
  function buildTrackGrid() {
    renderTrackCards();
    // items on / off: off means no item boxes on the track (boost pads and the Booster still work)
    document.querySelectorAll('[data-items]').forEach(b => {
      b.classList.toggle('sel', (b.dataset.items === '1') === state.items);
      b.addEventListener('click', () => {
        state.items = b.dataset.items === '1'; audio.sfx('select');
        document.querySelectorAll('[data-items]').forEach(e => e.classList.toggle('sel', e === b));
      });
    });
    document.querySelectorAll('[data-diff]').forEach(b => {
      b.classList.toggle('sel', +b.dataset.diff === state.diff);
      b.addEventListener('click', () => {
        state.diff = +b.dataset.diff; audio.sfx('select');
        document.querySelectorAll('[data-diff]').forEach(e => e.classList.toggle('sel', e === b));
      });
    });
  }
  function mapFit(pts, w, h, pad) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    pts.forEach(p => { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); });
    const s = Math.min((w - pad * 2) / (maxX - minX), (h - pad * 2) / (maxZ - minZ));
    const ox = (w - (maxX - minX) * s) / 2, oz = (h - (maxZ - minZ) * s) / 2;
    // x is mirrored so the map matches the rear-view camera's left/right
    return p => [w - (ox + (p.x - minX) * s), oz + (p.z - minZ) * s];
  }
  function drawPath(ctx, pts, w, h, pad, color, width) {
    const f = mapFit(pts, w, h, pad);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = width + 4;
    ctx.beginPath(); pts.forEach((p, i) => { const [x, y] = f(p); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); pts.forEach((p, i) => { const [x, y] = f(p); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); ctx.stroke();
    const [sx, sy] = f(pts[0]);
    ctx.fillStyle = '#ffd23a'; ctx.fillRect(sx - 5, sy - 5, 10, 10);
    return f;
  }

  // ---------------- trails (booster ribbons) ----------------
  class Trail {
    constructor(scene, len) {
      this.len = len; this.pts = [];
      const g = new THREE.BufferGeometry();
      this.pos = new Float32Array(len * 2 * 3);
      this.col = new Float32Array(len * 2 * 4); // RGBA: alpha fades the tail
      g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
      const idx = [];
      for (let i = 0; i < len - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      g.setIndex(idx);
      this.geo = g;
      this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true,
        depthWrite: false, side: THREE.DoubleSide }));
      this.mesh.frustumCulled = false;
      scene.add(this.mesh);
      this.c = new THREE.Color();
    }
    update(active, center, right, width, colorFn, time) {
      if (active) this.pts.push({ c: center.clone(), r: right.clone() });
      if (this.pts.length > this.len || (!active && this.pts.length)) this.pts.shift();
      if (!active && this.pts.length) this.pts.shift();
      const n = this.pts.length;
      for (let i = 0; i < n; i++) {
        const p = this.pts[i], a = (i + 1) / n, w = width * (0.3 + 0.7 * a);
        const k = i * 6;
        this.pos[k] = p.c.x + p.r.x * w; this.pos[k + 1] = p.c.y; this.pos[k + 2] = p.c.z + p.r.z * w;
        this.pos[k + 3] = p.c.x - p.r.x * w; this.pos[k + 4] = p.c.y; this.pos[k + 5] = p.c.z - p.r.z * w;
        colorFn(this.c, i / this.len, time);
        const q = i * 8, alpha = a * a * 0.6;
        this.col[q] = this.col[q + 4] = this.c.r;
        this.col[q + 1] = this.col[q + 5] = this.c.g;
        this.col[q + 2] = this.col[q + 6] = this.c.b;
        this.col[q + 3] = this.col[q + 7] = alpha;
      }
      this.geo.setDrawRange(0, Math.max(0, n - 1) * 6);
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.color.needsUpdate = true;
    }
  }

  // ---------------- racer ----------------
  class Racer {
    // opts.ctrl: 'local' (this browser's human), 'remote' (another human online) or 'bot'
    constructor(def, isPlayer, track, idx, lat, scene, diff, opts) {
      opts = opts || {};
      this.def = def; this.isPlayer = isPlayer; this.name = opts.name || def.name;
      this.ctrl = opts.ctrl || (isPlayer ? 'local' : 'bot');
      this.netId = opts.netId;
      this.net = null;   // latest network state for racers simulated elsewhere
      this.handoffState = null;   // last driver packet while waiting for the host
      this.model = PB.buildRacerModel(def);
      if (this.ctrl === 'remote') this.model.root.add(makeNameTag(this.name, opts.look));
      scene.add(this.model.root);
      this.trail = new Trail(scene, 46);
      const s = track.samples[idx];
      this.pos = s.p.clone().addScaledVector(s.n, lat);
      this.heading = Math.atan2(s.flat.x, s.flat.z);
      this.speed = 0; this.idx = idx; this.lap = 0; this.progress = 0;
      this.finished = false; this.finishTime = 0; this.place = 8;
      this.item = null; this.rolling = 0; this.pendingItem = null;
      this.gauge = rand(40, 70); this.stage = 0; this.stageTimer = 0; this.stageDur = STAGE_TIME; this.boostMax = 3;
      this.ult = rand(0, 30);   // ultimate meter (only used when def.ult is set)
      this.burn = 0; this.glided = false; this.fireAcc = 0; this.veilShown = false;
      this.icy = 0; this.knockT = 0;   // Ice Road slide / Mega Thruster knock cooldown
      this.turbo = 0; this.spin = 0; this.shield = 0; this.shock = 0;
      this.drifting = false; this.driftDir = 0; this.driftTime = 0;
      this.hop = 0; this.bob = Math.random() * 10; this.wallCd = 0;
      this.bounceT = 0; this.bounceH = 0; this.pSpin = 0; this.pShock = 0; this.pBurn = 0;
      this.wrongTime = 0;
      this.jolt = null; this.act = null; this.cheer = null; this.scrapeT = 0;   // what the rider reacts to (updateModel)
      // jumping / falling
      this.air = false; this.vy = 0; this.airTime = 0; this.onRamp = null;
      this.takeoverJumpY = null;
      this.falling = false; this.fallT = 0; this.respawnT = 0;
      this.moveHeading = this.heading;   // travel direction; lags the nose on slippery tracks
      this.passive = PASSIVES[def.id] || {}; this.passiveT = 0;   // passiveT: seconds the HUD keeps showing it at work
      const st = def.stats;
      this.maxSpeed = 70 + (st.speed - 3) * 2.6;
      this.accel = 32 + (st.accel - 3) * 5;
      this.turnRate = 1.75 + (st.handling - 3) * 0.12;
      // AI personality
      const d = DIFFICULTY[diff];
      this.skill = rand(d.skill[0], d.skill[1]);
      this.lane = rand(-0.5, 0.5) * track.W;
      this.laneTimer = rand(2, 6);
      this.aiItemTimer = 0;
      this.aiDrift = 0;
      this.input = { throttle: 0, brake: 0, steer: 0, drift: false };
    }

    // one of the passive's numbers, or the neutral value for racers whose passive does something else
    mod(k, neutral = 1) { return this.passive[k] ?? neutral; }
    passiveUsed(secs = 1) { this.passiveT = Math.max(this.passiveT, secs); }

    // 0 = no turbo yet, 1 = small, 2 = big: what releasing the drift now would pay
    get driftTier() { const k = this.mod('driftNeed'); return this.driftTime > DRIFT_T2 * k ? 2 : this.driftTime > DRIFT_T1 * k ? 1 : 0; }

    // right behind another racer and facing it (a veiled one can't be followed)
    drafting() {
      const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
      return race.racers.some(r => {
        if (r === this || r.finishReported || r.falling || veiled(r)) return false;
        const dx = r.pos.x - this.pos.x, dz = r.pos.z - this.pos.z, d = Math.hypot(dx, dz);
        return d > 0.5 && d < DRAFT_DIST && (dx * fx + dz * fz) / d > DRAFT_CONE;
      });
    }

    get forward() { return new V3(Math.sin(this.heading), 0, Math.cos(this.heading)); }

    // true when this browser simulates the racer: our own player, and the bots when we host (or play solo)
    get auth() { return this.ctrl === 'local' || (this.ctrl === 'bot' && (!race.online || PB.net.isHost())); }

    // A finish can be queued until the next frame or a host change.
    get finishReported() { return this.finished || !!(this.net || this.handoffState)?.f; }

    serialize() {
      const r2 = v => Math.round(v * 100) / 100;
      // Sliding can outlast a drift. Omit the angle from JSON when travelling straight.
      const slip = r2(wrapAngle(this.moveHeading - this.heading));
      // Keep human inventory private. A bot's roulette is not yet a usable item.
      const shareItems = this.ctrl === 'bot' && race.items && !this.finished;
      const botItem = shareItems && isBotItem(this.item) ? this.item : undefined;
      const botRoll = shareItems && !this.item && this.rolling > 0 && isBotItem(this.pendingItem)
        ? { it: this.pendingItem, left: this.rolling } : undefined;
      // Only a full-gauge boost can chain into an ultimate after a bot takes over.
      const boostKind = this.stage === 3 && this.freeBoost ? 'free'
        : this.stage === 1 && this.boostMax === 1 ? 'short' : undefined;
      // A rounded height or vertical speed can change a landing reward after takeover.
      const jumping = this.air && !this.glided && !this.falling;
      const y = jumping ? (this.takeoverJumpY ?? this.pos.y) : r2(this.pos.y);
      return { id: this.netId, x: r2(this.pos.x), y, z: r2(this.pos.z), h: r2(this.heading), s: r2(this.speed),
        sl: slip || undefined,
        botItem, botWait: botItem ? this.aiItemTimer : undefined, botRoll,
        bk: boostKind, u: this.def.ult ? this.ult : undefined, g: this.gauge,
        st: this.stage, stt: r2(this.stageTimer), tu: r2(this.turbo), sp: r2(this.spin), sh: r2(this.shield), sk: r2(this.shock),
        // Rounding an active drift can change its reward when a bot takes over.
        dr: this.drifting ? this.driftDir : 0, dt: this.drifting ? this.driftTime : 0,
        l: this.lap, i: this.idx, f: this.finished ? 1 : 0,
        ft: r2(this.finishTime), str: r2(this.input.steer), th: this.input.throttle,
        // Wind Glide can land before Lv.4 ends. A later ramp jump is a normal jump.
        gl: this.air && this.glided && !this.falling ? 1 : undefined,
        // Keep the full jump duration across takeover, even near the 0.6 s reward threshold.
        airT: jumping ? this.airTime : undefined,
        // Preserve the exact respawn frame if a bot takes over mid-fall.
        fallT: this.falling ? this.fallT : undefined,
        a: this.falling ? 2 : this.air ? 1 : 0, vy: jumping ? this.vy : r2(this.vy), rt: r2(this.respawnT) };
    }

    // follow the latest network state: extrapolate along the reported velocity and ease toward it
    updateRemote(dt, track, takeover = false) {
      // Count down a newer item locally until the next report supplies its remaining time.
      const previous = this.net || this.handoffState;
      if (previous?.sh === undefined) this.shield = Math.max(0, this.shield - dt);
      if (previous?.tu === undefined) this.turbo = Math.max(0, this.turbo - dt);
      // Keep the visible pose moving without predicting from a departed driver.
      if (this.handoffState) return this.updateModel(dt, track.samples[this.idx], this.input);
      // A peer can reach GO first. Keep its latest packet queued while we show the grid.
      const n = race.phase === 'countdown' ? null : this.net;
      const reportedIdx = n && Number.isInteger(n.i) && n.i >= 0 && n.i < track.N ? n.i : null;
      if (n) {
        n.pending = false;
        const slip = Number.isFinite(n.sl) && Math.abs(n.sl) <= Math.PI ? n.sl : 0;
        // Hand off the last reported position, without predicting a second physics step.
        if (n.respawned || takeover) {
          n.respawned = false;
          this.pos.set(n.x, n.y, n.z);
          this.heading = n.h;
          if (takeover && reportedIdx !== null) this.idx = reportedIdx;
        } else {
          const age = Math.min(0.3, (performance.now() - n.at) / 1000);
          const direction = n.h + slip;
          const tx = n.x + Math.sin(direction) * n.s * age, tz = n.z + Math.cos(direction) * n.s * age;
          const dx = tx - this.pos.x, dz = tz - this.pos.z;
          const k = 1 - Math.exp(-REMOTE_FOLLOW * dt);
          if (dx * dx + dz * dz > 400) this.pos.set(tx, n.y, tz);
          else { this.pos.x += dx * k; this.pos.z += dz * k; }
          this.heading += wrapAngle(n.h - this.heading) * k;
        }
        // Preserve the slide relative to the visible board when a bot takes over.
        this.moveHeading = this.heading + slip;
        this.speed = n.s; this.stage = n.st; this.stageTimer = n.stt; this.spin = n.sp;
        this.boostMax = n.st === 1 && n.bk === 'short' ? 1 : 3;
        this.freeBoost = n.st === 3 && n.bk === 'free';
        if (Number.isFinite(n.g) && n.g >= 0 && n.g <= 100) this.gauge = n.g;
        if (n.st === 4) this.ult = 0;
        else if (Number.isFinite(n.u) && n.u >= 0 && n.u <= 100) this.ult = n.u;
        if (n.tu !== undefined) this.turbo = n.tu;
        if (n.sh !== undefined) this.shield = n.sh;
        this.shock = n.sk;
        this.drifting = n.dr === -1 || n.dr === 1;
        this.driftDir = this.drifting ? n.dr : 0;
        this.driftTime = this.drifting && Number.isFinite(n.dt) && n.dt >= 0 ? n.dt : 0;
        this.lap = n.l; this.finished = !!n.f; this.finishTime = n.ft;
        this.input.steer = n.str; this.input.throttle = n.th;
        this.air = n.a === 1; this.falling = n.a === 2; this.vy = n.vy || 0; this.respawnT = n.rt || 0;
        this.glided = this.air && this.def.ult === 'glide' && n.gl === 1;
        // Keep jump and fall timers in sync with the reported velocity. Never advance either by packet age.
        this.airTime = this.air && !this.glided && Number.isFinite(n.airT) && n.airT > 0 ? n.airT : 0;
        this.fallT = this.falling && Number.isFinite(n.fallT) && n.fallT > 0 && n.fallT <= FALL_DURATION ? n.fallT : 0;
        this.model.body.rotation.x = this.falling ? this.model.body.rotation.x + dt * 7 : 0;
      }
      // updateFall keeps the index where the fall began, even if momentum carries the racer past the gap.
      this.idx = this.falling && reportedIdx !== null ? reportedIdx : track.nearest(this.pos, this.idx);
      // Use the local track position on the grid and once we control the bot.
      this.progress = (this.lap - 1) * track.N + (takeover ? this.idx : reportedIdx ?? this.idx);
      const gy = n ? n.y : track.heightAt(this.pos, this.idx);   // reported height, so jumps and falls show
      this.pos.y += (gy - this.pos.y) * (1 - Math.exp(-REMOTE_HEIGHT * dt));
      if (!takeover) this.updateModel(dt, track.samples[this.idx], this.input);
    }

    // Full gauge: Lv.1 -> Lv.2 -> Lv.3 with a 3s countdown each.
    // Partial gauge (>= BOOST_MIN): Lv.1 only, lasting a share of 3s that matches the gauge, and it empties the gauge.
    activateBooster() {
      if (this.stage > 0 || this.gauge < BOOST_MIN || this.spin > 0) return false;
      const full = this.gauge >= 100;
      this.stage = 1;
      this.boostMax = full ? 3 : 1; this.freeBoost = false;
      this.stageDur = full ? STAGE_TIME : Math.max(0.6, STAGE_TIME * this.gauge / 100);
      this.stageTimer = this.stageDur;
      this.gauge = full ? 100 : 0;
      if (this.isPlayer) { audio.sfx('boost1'); bigMsg(full ? 'BOOST Lv.1' : 'BOOST!', true); }
      return true;
    }

    // perfect start: one stage of Booster Lv.3 straight off the line; it does not use or empty the gauge
    startBoost() {
      this.stage = 3; this.boostMax = 3; this.freeBoost = true; this.stageTimer = this.stageDur = STAGE_TIME;
      if (this.isPlayer) { audio.sfx('boost3'); bigMsg('PERFECT START! BOOST Lv.3', true); race.shake = 0.4; stat(this, 'perfectstart'); }
    }

    // boost pad: jumps straight to Booster Lv.3 for a full stage. A boost the racer paid for with a full gauge stays
    // theirs (so it can still chain into the ultimate); otherwise it is free and leaves the gauge alone.
    padBoost() {
      if (this.stage === 4) return;
      const fresh = this.stage < 3 || this.stageTimer < STAGE_TIME - 0.6;   // announce on entry, not every frame on the pad
      const paid = this.stage > 0 && !this.freeBoost && this.boostMax === 3;
      this.stage = 3; this.boostMax = 3; this.freeBoost = !paid; this.stageTimer = this.stageDur = STAGE_TIME;
      if (this.isPlayer && fresh) { audio.sfx('boost3'); bigMsg('BOOST Lv.3!', true); race.shake = 0.3; }
    }

    // ultimate meter: fills from driving well (drifts, air time, items) and faster for racers further back
    chargeUlt(amount) {
      if (!this.def.ult || this.stage === 4) return;
      this.ult = Math.min(100, this.ult + amount * (1 + (this.place - 1) * 0.12) * this.mod('ultCharge'));
      if (this.passive.ultCharge && amount >= 1) this.passiveUsed();
    }

    startUltimate() {
      const u = ULTS[this.def.ult];
      this.stage = 4; this.stageTimer = this.stageDur = ULT_TIME; this.ult = 0;
      stat(this, 'ultimate');
      if (this.def.ult === 'glide' && !this.falling) {   // leap up and float
        this.air = true; this.vy = Math.max(this.vy, 11); this.airTime = 0; this.onRamp = null; this.drifting = false;
      }
      this.glided = this.def.ult === 'glide';
      if (this.def.ult === 'radiant') {   // shake everything off and keep a one-hit guard for the duration
        this.spin = 0; this.shock = 0; this.burn = 0; this.icy = 0;
        this.shield = Math.max(this.shield, ULT_TIME);
      }
      if (this.def.ult === 'lightning') {   // strike the nearest racer (ahead first) within range
        const cands = race.racers.filter(r => r !== this && !r.finishReported && !veiled(r) && r.pos.distanceTo(this.pos) < 60);
        cands.sort((a, b) => (a.place < this.place ? 0 : 30) + a.pos.distanceTo(this.pos) - ((b.place < this.place ? 0 : 30) + b.pos.distanceTo(this.pos)));
        const tgt = cands[0] || null;
        lightningStrike(this, tgt);
        netEvent({ e: 'ult', r: this.netId, tg: tgt ? tgt.netId : null });
      }
      if (this.isPlayer) { audio.sfx('boost3'); bigMsg(`★ ${u.name}! ★`, true); race.shake = 0.4; }
      else if (near(this)) bigMsg(`${this.name}: ${u.name}!`, true);
    }

    // Flame Road: slower top speed for a second; a shield soaks it, a veiled racer passes through
    applyBurn() {
      if (!this.auth || this.burn > 0 || unstoppable(this) || this.respawnT > 0) return;
      if (this.shield > 0) { this.shield = 0; spawnBurst(this.pos.clone().add(new V3(0, 1.6, 0)), 0x44ccff, 3.5); this.hurtCharge(SHIELD_CHARGE); return; }
      this.burn = 1.0; this.speed *= 0.85; this.hurtCharge(8);
      if (this.isPlayer) { audio.sfx('hit'); bigMsg('ไฟลวก!', true); }
    }

    // Ice Road: the board slides for a moment (terrain, so a shield doesn't help)
    applyIce() {
      if (!this.auth || this.icy > 0 || unstoppable(this) || this.respawnT > 0) return;
      this.icy = 1.1;
      if (this.isPlayer) bigMsg('ลื่น!', true);
    }

    // Mega Thruster / Storm Wind: shoved sideways away from `from`, losing some speed; a shield soaks one knock
    knock(from, strength) {
      if (!this.auth || this.knockT > 0 || unstoppable(this) || this.respawnT > 0 || this.falling) return;
      this.knockT = 0.8;
      if (this.shield > 0) { this.shield = 0; spawnBurst(this.pos.clone().add(new V3(0, 1.6, 0)), 0x44ccff, 3.5); this.hurtCharge(SHIELD_CHARGE); return; }
      const dx = this.pos.x - from.pos.x, dz = this.pos.z - from.pos.z, d = Math.hypot(dx, dz) || 1;
      this.pos.x += dx / d * strength; this.pos.z += dz / d * strength;
      this.speed *= strength > 3 ? 0.5 : 0.8;
      this.hop = 0.35; this.hurtCharge(strength > 3 ? 10 : 6);
      if (this.isPlayer) { audio.sfx('bump'); race.shake = Math.max(race.shake, 0.4); }
    }

    // the board hit something in direction (x, z): the rider is thrown that way
    bumped(power, x, z) { this.jolt = { power, side: Math.sign(x * Math.cos(this.heading) - z * Math.sin(this.heading)) }; }

    // taking damage builds the ultimate meter (on top of the usual catch-up boost for racers further back)
    hurtCharge(amount) {
      this.chargeUlt(amount);
      if (this.isPlayer) { const row = document.getElementById('ult-row'); row.classList.remove('charged'); void row.offsetWidth; row.classList.add('charged'); }
    }

    takeHit(kind) {
      if (!this.auth) return;   // the browser that simulates a racer decides its hits
      if (this.respawnT > 0 || this.falling || veiled(this)) return;
      if (this.finished && !this.isPlayer) return;
      if (this.shield > 0) {
        this.shield = 0;
        spawnBurst(this.pos.clone().add(new V3(0, 1.6, 0)), 0x44ccff, 3.5);
        if (this.isPlayer) audio.sfx('shield');
        this.hurtCharge(SHIELD_CHARGE);   // blocked, but still a little charge
        return;
      }
      if (kind === 'shock') { this.shock = 2.5; this.speed *= 0.55; this.hurtCharge(12); }
      else { this.spin = 1.4; this.speed *= 0.25; this.hurtCharge(15); }
      if (this.stage > 0) { this.stage = 0; if (this.boostMax === 3 && !this.freeBoost) this.gauge = 30; this.freeBoost = false; }   // a full boost keeps a little charge
      this.drifting = false; this.turbo = 0;
      if (this.isPlayer) { audio.sfx('hit'); race.shake = 0.6; bigMsg(kind === 'shock' ? 'โดนช็อก!' : 'โดนโจมตี!', true); }
    }

    giveItemBox() {
      if (!this.auth || this.finished) return;
      this.gauge = Math.min(100, this.gauge + 12 + this.mod('boxGaugeAdd', 0));
      if (this.passive.boxGaugeAdd) this.passiveUsed();
      stat(this, 'boxes');
      if (this.item || this.rolling > 0) return;
      this.pendingItem = rollItem(this.place, this.ctrl === 'bot');
      this.rolling = this.isPlayer ? 1.2 : BOT_ROLL_TIME;
      // Include the pickup in this frame's regular state broadcast.
      if (race.online && this.ctrl === 'bot') race.netT = 0;
      if (this.isPlayer) audio.sfx('pickup');
    }

    useItem() {
      const it = this.item;
      if (!it || this.finished) return;
      this.item = null;
      stat(this, 'items');
      const ev = { e: 'item', r: this.netId, it, x: this.pos.x, y: this.pos.y, z: this.pos.z, h: this.heading, s: this.speed,
        pid: `${race.online ? PB.net.id : 'L'}-${race.pidSeq++}` };
      if (it === 'missile') {
        const target = race.racers.filter(r => r !== this && !r.finishReported && !veiled(r) && r.place < this.place).sort((a, b) => b.place - a.place)[0];
        ev.tg = target ? target.netId : null;
      }
      applyItem(this, ev);
      this.chargeUlt(6);
      if (this.def.ult && this.stage !== 4) ev.u = this.ult;
      netEvent(ev);
    }

    progressTotal() { return this.finished ? 1e9 - this.finishTime : this.progress; }

    think(dt, track) {
      const inp = this.input;
      const N = track.N;
      // occasionally change preferred lane
      this.laneTimer -= dt;
      if (this.laneTimer <= 0) { this.laneTimer = rand(2, 6); this.lane = clamp(this.lane + rand(-6, 6), -track.W * 0.65, track.W * 0.65); }
      const look = 6 + Math.floor(Math.abs(this.speed) * 0.12);
      const ti = (this.idx + look) % N;
      const s = track.samples[ti];
      // dodge mines ahead
      let lane = this.lane;
      for (const m of race.mines) {
        if (m.dead) continue;
        const d = (m.idx - this.idx + N) % N;
        if (d > 2 && d < 28 && Math.abs(m.lat - lane) < 5) lane = m.lat + (m.lat > 0 ? -7 : 7);
      }
      // steer around holes: nudge the lane just clear of each one, on whichever side it already is
      for (const h of track.holes) {
        const d = (h.idx - this.idx + N) % N, need = h.r + 2.5;
        if (d > 1 && d < 50 && Math.abs(lane - h.lat) < need) lane = h.lat + Math.sign(lane - h.lat || -h.lat) * need;
      }
      if (race.hz) lane = race.hz.avoid(this, lane);   // meteors, barriers... on AI-designed tracks
      const tx = s.p.x + s.n.x * lane, tz = s.p.z + s.n.z * lane;
      const desired = Math.atan2(tx - this.pos.x, tz - this.pos.z);
      // steer by where we're actually travelling, so bots counter-steer their slides on ice
      const diff = wrapAngle(desired - this.moveHeading);
      inp.steer = clamp(diff * 3 + wrapAngle(this.moveHeading - this.heading) * 1.5, -1, 1);
      inp.throttle = 1;
      inp.brake = Math.abs(diff) > 1.2 && this.speed > 30 ? 1 : 0;
      // drift through sharp corners
      const curv = track.samples[(this.idx + look + 4) % N].curv;
      if (Math.abs(curv) > 0.3 && this.speed > 40) this.aiDrift = 0.9;
      this.aiDrift -= dt;
      inp.drift = this.aiDrift > 0;
      // booster: fire on straights
      if (this.stage === 0 && this.gauge >= 100 && Math.abs(curv) < 0.12 && Math.random() < dt * 0.6) this.activateBooster();
      // items
      if (this.item) {
        this.aiItemTimer -= dt * DIFFICULTY[state.diff].item;
        if (this.aiItemTimer <= 0) {
          const it = this.item;
          if (it === 'missile' && this.place === 1) { if (Math.random() < 0.5) this.useItem(); else this.aiItemTimer = 2; }
          else if (it === 'turbo' && Math.abs(curv) > 0.15) this.aiItemTimer = 0.5;
          else this.useItem();
        }
      }
    }

    update(dt, track, canControl, frameDt = dt) {
      // Network interpolation follows the full frame even when local movement starts mid-frame.
      if (!this.auth) { this.updateRemote(frameDt, track); return; }
      if (this.takeoverJumpY !== null) {
        if (this.air && !this.falling && !this.glided) this.pos.y = this.takeoverJumpY;
        this.takeoverJumpY = null;
      }
      const inp = this.input;
      const N = track.N;
      // --- item roulette ---
      if (this.rolling > 0) {
        this.rolling -= dt;
        if (this.rolling <= 0) {
          this.item = this.pendingItem; this.pendingItem = null;
          this.aiItemTimer = rand(1, 4);
          if (this.isPlayer) audio.sfx('got');
        }
      }
      // --- control source ---
      if (this.falling) {
        // Ignore player and AI actions through the respawn frame. Timers still run below.
        inp.throttle = inp.brake = inp.steer = 0;
        inp.drift = false;
      } else if (this.isPlayer && race.bossMode && !this.finished) {
        bossControl(this, dt, track);
        if (canControl && !race.boss.over) {
          if (hit('ShiftLeft', 'ShiftRight', 'KeyK')) {
            if (!this.activateBooster() && this.stage === 0) bigMsg(`BOOSTER ${Math.floor(this.gauge)}% (ต้องมี ${BOOST_MIN}%)`, true);
          }
          if (hit('KeyE', 'KeyJ')) this.useItem();
        }
      } else if (this.isPlayer && race.autopilot) {
        if (canControl) this.think(dt, track);   // showcase mode: the player's racer drives itself
      } else if (this.isPlayer && !this.finished && race.paused) {
        // Online simulation keeps running. Ignore held keys and the touch stick until resume.
        inp.throttle = inp.brake = inp.steer = 0;
        inp.drift = false;
      } else if (this.isPlayer && !this.finished) {
        inp.brake = down('KeyS', 'ArrowDown') ? 1 : 0;
        // touch: hold GO to run; holding DRIFT runs too, so one thumb can drift without also holding GO
        inp.throttle = down('KeyW', 'ArrowUp', 'TouchDrift') ? 1 : 0;
        inp.steer = vin.steer !== null ? vin.steer : (down('KeyA', 'ArrowLeft') ? 1 : 0) - (down('KeyD', 'ArrowRight') ? 1 : 0);
        inp.drift = down('Space', 'TouchDrift');
        if (canControl) {
          if (hit('ShiftLeft', 'ShiftRight', 'KeyK')) {
            if (!this.activateBooster() && this.stage === 0) bigMsg(`BOOSTER ${Math.floor(this.gauge)}% (ต้องมี ${BOOST_MIN}%)`, true);
          }
          if (hit('KeyE', 'KeyJ')) this.useItem();
        }
      } else if (canControl) {
        this.think(dt, track);
      }
      if (!canControl) { inp.steer = 0; inp.drift = false; if (!this.isPlayer) inp.throttle = 0; }

      // --- timers ---
      const hitDt = dt / this.mod('hitTime');   // Frost's bad effects run out sooner, whatever caused them
      if (this.passive.hitTime && (this.spin > 0 || this.shock > 0 || this.burn > 0 || this.icy > 0)) this.passiveUsed(0.5);
      this.passiveT = Math.max(0, this.passiveT - dt);
      this.spin = Math.max(0, this.spin - hitDt);
      this.shock = Math.max(0, this.shock - hitDt);
      this.turbo = Math.max(0, this.turbo - dt);
      this.shield = Math.max(0, this.shield - dt);
      this.wallCd = Math.max(0, this.wallCd - dt);
      this.respawnT = Math.max(0, this.respawnT - dt);
      if (this.falling) { this.updateFall(dt, track); return; }

      // --- 3-stage booster ---
      if (this.stage > 0) {
        const before = Math.ceil(this.stageTimer);
        this.stageTimer -= dt;
        if (this.isPlayer && Math.ceil(this.stageTimer) !== before && this.stageTimer > 0) audio.sfx('tick');
        if (this.stageTimer <= 0) {
          if (this.stage < this.boostMax) {
            this.stage++; this.stageTimer = this.stageDur = STAGE_TIME;
            if (this.stage === 3) stat(this, 'maxboost');
            if (this.isPlayer) { audio.sfx('boost' + this.stage); bigMsg(this.stage === 3 ? 'MAX BOOST!!' : 'BOOST Lv.' + this.stage, true); race.shake = 0.3; }
          } else if (this.stage === 3 && this.boostMax === 3 && !this.freeBoost && this.def.ult && this.ult >= 100 && !this.finishReported) {
            this.startUltimate();
          } else { this.stage = 0; if (!this.freeBoost) this.gauge = 0; this.freeBoost = false; }   // the start boost keeps the gauge
        }
      } else if (canControl) {
        let regen = GAUGE_REGEN * this.mod('gaugeRegen');
        const draft = this.passive.draftRegen && this.drafting();
        if (draft) regen *= this.passive.draftRegen;
        if (this.gauge < 100 && (draft || this.passive.gaugeRegen)) this.passiveUsed(0.3);
        this.gauge = Math.min(100, this.gauge + regen * dt);
      }
      if (canControl && this.stage < 4) this.chargeUlt(0.6 * dt);
      this.burn = Math.max(0, this.burn - hitDt);
      this.icy = Math.max(0, this.icy - hitDt);
      this.knockT = Math.max(0, this.knockT - dt);

      // --- speed ---
      let top = this.maxSpeed * BOOST_MUL[this.stage] * (this.turbo > 0 ? 1.3 : 1) * (this.shock > 0 ? 0.6 : 1) * (this.burn > 0 ? 0.7 : 1);
      if (!this.isPlayer || this.finished) top *= this.aiFactor();
      let throttle = inp.throttle, steer = inp.steer;
      if (this.spin > 0) { throttle = 0; steer = 0; }
      if (!canControl) throttle = 0;
      if (this.stage > 0 || this.turbo > 0) throttle = Math.max(throttle, 1);   // boosting always pushes forward
      else if (this.air) throttle = 0;                                          // no grip in the air: just coast
      const brake = inp.brake && !this.air;   // keep the input held, but braking and reverse need ground contact
      if (throttle && !(brake && this.stage === 0)) {
        const a = this.accel * (this.stage > 0 ? 1.4 + this.stage * 0.3 : 1) * (this.turbo > 0 ? 2 : 1);
        if (this.speed < top) this.speed = Math.min(top, this.speed + a * dt * (this.speed < 0 ? 3 : 1));
      } else if (brake && canControl && this.spin <= 0) {
        // Holding both controls brakes to a stop. Only brake alone requests reverse.
        const braking = 75 * dt;
        if (inp.throttle) this.speed -= clamp(this.speed, -braking, braking);
        else this.speed = Math.max(-18, this.speed - (this.speed > 0 ? braking : 22 * dt));
      } else {
        const drag = (this.air ? 3 : 14) * dt;
        this.speed = Math.abs(this.speed) < drag ? 0 : this.speed - Math.sign(this.speed) * drag;
      }
      if (this.speed > top) this.speed = Math.max(top, this.speed - 40 * dt);

      // --- steering + drift ---
      let eff = steer;
      if (inp.drift && !this.drifting && !this.air && Math.abs(steer) > 0.2 && this.speed > 30 && this.spin <= 0) {
        this.drifting = true; this.driftDir = Math.sign(steer); this.driftTime = 0; this.hop = 0.35;
      }
      if (this.drifting) {
        if (!inp.drift || this.speed < 18 || this.spin > 0) {
          const tier = this.driftTier;
          if (tier && this.spin <= 0) {
            this.chargeUlt(tier === 2 ? 18 : 10);
            this.turbo = Math.max(this.turbo, (tier === 2 ? 1.2 : 0.7) + this.mod('driftTurboAdd', 0));
            if (this.passive.driftTurboAdd || this.passive.driftNeed) this.passiveUsed();
            stat(this, 'drift');
            if (this.isPlayer) audio.sfx('turbo');
          }
          this.drifting = false;
        } else {
          this.driftTime += dt;
          eff = this.driftDir * 0.65 + steer * 0.55;
        }
      }
      const handling = this.turnRate * (1 - 0.1 * this.stage) * (this.drifting ? 1.3 : 1) * (this.air ? (this.glided ? 0.8 : 0.45) : 1);
      const sf = clamp(Math.abs(this.speed) / 22, 0, 1);
      this.heading += eff * handling * sf * dt * Math.sign(this.speed || 1);
      if (this.spin > 0) this.speed *= Math.pow(0.4, dt);

      // --- move --- (on ice the travel direction catches up with the nose slowly, so the board slides)
      const grip = Math.min(track.theme.grip || 30, this.icy > 0 ? 2.5 : 99);   // Ice Road: the board slides
      if (!this.air) this.moveHeading += wrapAngle(this.heading - this.moveHeading) * Math.min(1, grip * dt * (this.drifting ? 0.7 : 1));
      const prevX = this.pos.x, prevZ = this.pos.z;
      this.pos.x += Math.sin(this.moveHeading) * this.speed * dt;
      this.pos.z += Math.cos(this.moveHeading) * this.speed * dt;

      // --- track constraint ---
      const prevIdx = this.idx;
      this.idx = track.nearest(this.pos, this.idx);
      const s = track.samples[this.idx];
      const lat = track.lateral(this.pos, this.idx);
      const lim = track.W - 1.1;
      if (Math.abs(lat) > lim) {
        const over = lat - Math.sign(lat) * lim;
        this.pos.x -= s.n.x * over; this.pos.z -= s.n.z * over;
        const th = Math.atan2(s.flat.x, s.flat.z);
        const toward = Math.abs(wrapAngle(th - this.heading)) < Math.PI / 2 ? th : th + Math.PI;
        this.heading += wrapAngle(toward - this.heading) * 0.15;
        this.moveHeading += wrapAngle(this.heading - this.moveHeading) * 0.5;
        if (this.wallCd <= 0) {
          const power = clamp(Math.abs(this.speed) * (this.stage > 0 ? 0.15 : 0.28) / 22, 0.15, 1);
          this.speed *= this.stage > 0 ? 0.85 : 0.72;
          this.wallCd = 0.35;
          this.bumped(power, s.n.x * Math.sign(lat), s.n.z * Math.sign(lat));
          if (this.isPlayer) { audio.sfx('bump', { vol: 0.5 + 0.7 * power, pan: -0.5 * this.jolt.side }); race.shake = Math.max(race.shake, 0.2); }
        }
        this.scrapeT = 0.12;
        // scrape sparks against the barrier
        if (Math.abs(this.speed) > 20 && near(this)) {
          const wallPt = this.pos.clone().addScaledVector(s.n, Math.sign(lat) * 1.2).add(new V3(0, 0.8, 0));
          race.particles.emit(2, { pos: wallPt, vel: this.forward.multiplyScalar(-this.speed * 0.3).add(new V3(0, 6, 0)), spread: 6,
            color: 0xffd080, life: 0.35, size: [0.6, 0.1], grav: -30 });
        }
      }
      // --- ground: ramps launch, gaps and holes drop you ---
      const g = track.groundAt(this.pos, this.idx);
      if (this.air) {
        const gravity = GRAVITY * (this.glided && this.stage === 4 ? 0.25 : 1);
        const y = this.pos.y, vy = this.vy;
        this.pos.y = y + (vy - 0.5 * gravity * dt) * dt;
        this.vy -= gravity * dt;
        if (!g.hole && (this.pos.y < g.y || (this.vy <= 0 && this.pos.y <= g.y + 1e-9))) {
          // Solve contact against the slope between the two road samples.
          // Across a gap the first known solid surface is at the end of the step.
          const from = track.groundAt({ x: prevX, z: prevZ }, prevIdx);
          const height = y - from.y;
          let flight = from.hole ? dt : 0;
          if (!from.hole && height >= 0 && dt > 0) {
            const v = vy - (g.y - from.y) / dt;
            const impact = Math.sqrt(v * v + 2 * gravity * height);
            const hit = v < 0 ? 2 * height / (impact - v) : (v + impact) / gravity;
            flight = Math.min(dt, hit);
          }
          this.airTime += flight;
          this.landed(g.y);
        } else {
          this.airTime += dt;
          if (g.hole === 'gap' && this.pos.y < g.y - 1.2) this.startFall();
          else if (g.hole === 'pit' && this.pos.y < g.y + 0.2) this.startFall();
        }
      } else if (g.hole === 'pit') {
        this.startFall();                                  // pits swallow you whatever your speed
      } else if (this.onRamp && !g.ramp && this.speed > 12 &&
                 (this.pos.x - prevX) * s.flat.x + (this.pos.z - prevZ) * s.flat.z > 0) {
        // A forward exit can cross the lip and reach the gap in one step.
        this.pos.y = this.onRamp.lipY ?? this.pos.y;
        this.launch();
      } else if (g.hole) {
        this.air = true; this.vy = 0; this.airTime = 0;   // rolled off the edge of a gap
        this.onRamp = null;
      } else {
        if (g.ramp) this.pos.y = g.y;
        else this.pos.y += (g.y - this.pos.y) * Math.min(1, 14 * dt);
        this.onRamp = g.ramp;
      }

      // --- lap counting ---
      if (prevIdx > N * 0.8 && this.idx < N * 0.2) this.onCrossLine();
      else if (prevIdx < N * 0.2 && this.idx > N * 0.8) this.lap--;
      this.progress = (this.lap - 1) * N + this.idx;

      // wrong-way (player)
      if (this.isPlayer) {
        const dot = Math.sin(this.heading) * s.flat.x + Math.cos(this.heading) * s.flat.z;
        this.wrongTime = dot < -0.3 && canControl ? this.wrongTime + dt : 0;
      }

      this.updateModel(dt, s, inp);
    }

    aiFactor() {
      if (this.isPlayer) return 0.95;
      // the bots keep near the player; with only watchers here, near the leading real racer (if any)
      const p = race.watch ? leadingHuman() : race.player;
      let f = this.skill;
      if (!p) return f;
      const lapsBehind = (p.progressTotal() - this.progressTotal()) / race.track.N;
      const rb = DIFFICULTY[state.diff].rubber;
      if (!p.finished) f += lapsBehind > 0 ? Math.min(rb, lapsBehind * 0.5) : Math.max(-rb, lapsBehind * 0.4);
      return f;
    }

    launch() {
      this.takeoverJumpY = null;
      this.air = true; this.onRamp = null; this.airTime = 0; this.drifting = false;
      this.vy = 6 + this.speed * 0.2;
      if (this.isPlayer) audio.sfx('jump');
    }

    // hang time pays out a landing boost, like CTR
    landed(groundY) {
      this.air = false; this.pos.y = groundY; this.vy = 0;
      const big = this.airTime > 0.6 + AIR_TIME_EPS && this.spin <= 0 && !this.glided;
      if (big) this.chargeUlt(Math.min(this.airTime, 2) * 8);
      this.glided = false;
      if (big) {
        this.turbo = Math.max(this.turbo, (0.5 + Math.min(this.airTime, 1.6) * 0.5) * this.mod('landTurbo')); stat(this, 'air');
        if (this.passive.landTurbo) this.passiveUsed();
      }
      if (near(this)) race.particles.emit(18, { pos: this.pos.clone().add(new V3(0, 0.4, 0)), spread: 7, vel: new V3(0, 3, 0),
        color: 0xffffff, life: 0.5, size: [1.2, 0.3], drag: 3 });
      if (this.isPlayer) {
        audio.sfx('land');
        race.shake = Math.max(race.shake, 0.25);
        if (big && this.airTime > 1 + AIR_TIME_EPS) bigMsg('AIR BOOST!', true);
      }
    }

    startFall() {
      this.falling = true; this.fallT = 0; this.stage = 0; this.turbo = 0; this.drifting = false;
      if (this.isPlayer) { audio.sfx('fall'); bigMsg('ตกหลุม!', true); }
    }

    updateFall(dt, track) {
      this.fallT += dt;
      this.vy -= GRAVITY * dt;
      this.pos.y += this.vy * dt;
      this.speed *= Math.pow(0.3, dt);
      this.pos.x += Math.sin(this.moveHeading) * this.speed * dt;
      this.pos.z += Math.cos(this.moveHeading) * this.speed * dt;
      this.model.body.rotation.x += dt * 7;   // tumble
      if (this.fallT > FALL_DURATION) this.respawn(track);
      this.updateModel(dt, track.samples[this.idx], this.input);
    }

    // put the racer back on the road a little before where it fell
    respawn(track) {
      const N = track.N, j = track.safeIdx(this.idx);
      if (this.idx < N * 0.2 && j > N * 0.8) this.lap--;   // stepped back over the start line
      const s = track.samples[j];
      this.idx = j;
      this.pos.copy(s.p);
      this.heading = this.moveHeading = Math.atan2(s.flat.x, s.flat.z);
      this.speed = 0; this.vy = 0;
      this.air = this.falling = false; this.fallT = 0; this.onRamp = null;
      this.takeoverJumpY = null;
      // Falling skips landed(), so the next jump must not inherit Wind Glide.
      this.glided = false; this.airTime = 0;
      this.spin = 0; this.respawnT = 1.5; this.lane = 0;
      this.model.body.rotation.x = 0;
      this.progress = (this.lap - 1) * N + this.idx;
      if (near(this)) spawnBurst(this.pos.clone().add(new V3(0, 1.5, 0)), 0x88eeff, 3);
      if (this.isPlayer) race.camYaw = this.heading;
    }

    onCrossLine() {
      this.lap++;
      if (this.lap > race.laps && !this.finished) {
        this.finished = true;
        this.finishTime = race.time;
        // Autopilot keeps driving, but only effects activated before the finish remain.
        this.item = this.pendingItem = null;
        this.rolling = this.aiItemTimer = 0;
        if (race.online) race.netT = 0;
        if (this.isPlayer) onPlayerFinish();
      } else if (this.isPlayer && this.lap >= 2) {
        audio.sfx('lap');
        bigMsg(this.lap === race.laps ? 'FINAL LAP!' : `LAP ${this.lap}`, true);
      }
    }

    updateModel(dt, s, inp) {
      const m = this.model;
      this.bob += dt * 3;
      this.hop = Math.max(0, this.hop - dt * 1.4);
      const hopY = Math.sin((0.35 - this.hop) / 0.35 * Math.PI) * (this.hop > 0 ? 0.9 : 0);
      // hit bounce: popped up into the air when hit. Read from the hit state (spin/shock are synced), so remote racers bounce too.
      const pop = this.spin > this.pSpin + 0.3 ? 2.4 : this.shock > this.pShock + 0.3 ? 1.6 : this.burn > this.pBurn + 0.3 ? 1.1 : 0;
      this.pSpin = this.spin; this.pShock = this.shock; this.pBurn = this.burn;
      if (pop) { this.bounceT = BOUNCE_T; this.bounceH = pop; }
      this.bounceT = Math.max(0, this.bounceT - dt);
      const bounceY = this.bounceT > 0 ? Math.sin((1 - this.bounceT / BOUNCE_T) * Math.PI) * this.bounceH : 0;
      m.root.position.set(this.pos.x, this.pos.y + 0.35 + Math.sin(this.bob) * 0.12 + hopY + bounceY, this.pos.z);
      // nose follows the road, or the flight arc while airborne
      const pitch = this.air ? -clamp(this.vy * 0.025, -0.4, 0.4) : -Math.asin(clamp(s.t.y, -0.9, 0.9));
      // ...lifting under power and dipping under the brakes
      const rider = m.anim, push = this.air || !rider ? 0 : 0.05 * (rider.drive || 0) - 0.07 * (rider.brake || 0);
      const nose = pitch - Math.min(this.speed, 140) * 0.0006 - this.stage * 0.02 - push;
      m.root.rotation.set(m.root.rotation.x + (nose - m.root.rotation.x) * (1 - Math.exp(-20 * dt)), this.heading, 0);
      // blink while invulnerable after a respawn
      m.root.visible = !(this.respawnT > 0 && Math.floor(this.respawnT * 12) % 2 === 0);
      const flail = this.spin > 0 || this.falling;
      const hit = flail || this.bounceT > 0;
      this.scrapeT = Math.max(0, this.scrapeT - dt);
      if (this.act && (this.act.t += dt) > 1) this.act = null;
      if (this.finished) {
        if (!this.cheer) this.cheer = { t: 0, place: race.bossMode ? 1 : race.racers.filter(r => r.finished).length };
        this.cheer.t += dt;
      }
      const along = Math.sin(this.heading) * s.flat.x + Math.cos(this.heading) * s.flat.z;   // -1 when facing the wrong way
      PB.animateRider(m, { dt, steer: flail ? Math.sin(race.time * 18) : inp.steer,
        drift: this.drifting ? this.driftDir : 0, driftTime: this.driftTime, stage: this.stage, speed: this.speed, time: race.time,
        turbo: this.turbo > 0, ramp: !!this.onRamp, air: this.air || this.falling || this.bounceT > 0,
        vy: this.vy, hit, falling: this.falling, slope: Math.asin(clamp(s.t.y, -0.9, 0.9)) * along,
        ready: race.phase === 'countdown' ? clamp(1 - (race.cd - GO_AT) / 1.2, 0, 1) : 0, jolt: this.jolt, act: this.act, cheer: this.cheer });
      this.jolt = null;
      // Bank the rider and board together so neither foot slips through the deck.
      const a = m.anim;
      m.body.rotation.z = -a.lean * (0.24 + 0.065 * Math.abs(a.slide)) * (1 - 0.56 * a.air);
      // Wind Glide: corkscrew roll around the direction of travel, pivoting at the rider's middle;
      // eased 3 full turns, so it ends upright exactly when the ultimate does
      const roll = this.stage === 4 && this.def.ult === 'glide' ? this.corkscrewAngle() : 0;
      if (roll) {
        m.body.rotation.z = roll;
        m.body.position.set(CORK_PIVOT * Math.sin(roll), CORK_PIVOT * (1 - Math.cos(roll)), 0);
      } else if (m.body.position.x || m.body.position.y) m.body.position.set(0, 0, 0);
      if (this.spin > 0) m.body.rotation.y = (1.4 - this.spin) * 11;
      else m.body.rotation.y += ((this.drifting ? this.driftDir * 0.5 : 0) - wrapAngle(m.body.rotation.y)) * Math.min(1, 10 * dt);
      m.shield.visible = this.shield > 0;
      m.shield.material.color.setHex(this.stage === 4 && this.def.ult === 'radiant' ? 0xffd23a : 0x44ccff);
      if (m.shield.visible) m.shield.material.opacity = 0.2 + Math.sin(race.time * 10) * 0.06;
      // shock flicker
      m.rider.visible = !(this.shock > 0 && Math.floor(race.time * 20) % 2 === 0);
      if (this.shock > 0) crackle(this);
      this.ultimateEffects(dt);

      // flames: size and color by state
      const power = Math.max(this.input.throttle * 0.6, 0.25) + this.stage * 0.45 + (this.turbo > 0 ? 0.6 : 0);
      let col = this.def.flame;
      if (this.stage === 4) col = ULTS[this.def.ult].color;
      else if (this.stage > 0) col = BOOST_COLORS[this.stage];
      else if (this.turbo > 0) col = 0xff8a20;
      else if (this.drifting) col = [0x80c0ff, 0xffe040, 0xff5020][this.driftTier];
      const mega = this.stage === 4 && this.def.ult === 'thruster' ? 2.4 : 1;   // Mega Thruster: much bigger jets
      for (const f of m.flames) {
        const len = power * (0.9 + Math.random() * 0.25) * mega;
        f.outer.scale.set((1 + this.stage * 0.25) * mega, len, (1 + this.stage * 0.25) * mega);
        f.outer.position.z = -2.15 - 0.7 * len;
        f.core.scale.set(1, len * 0.9, 1);
        f.core.position.z = -2.15 - 0.45 * len * 0.9;
        if (this.stage === 3 || (this.def.rainbow && col === this.def.flame)) f.outer.material.color.setHSL((race.time * 2) % 1, 1, 0.6);
        else f.outer.material.color.setHex(col);
      }
      m.hover.material.opacity = 0.45 + this.stage * 0.15;

      // trail
      const active = this.stage > 0 || this.turbo > 0;
      const back = m.root.localToWorld(new V3(0, 0.5, -2.4));
      const right = new V3(Math.cos(this.heading), 0, -Math.sin(this.heading));
      const stage = this.stage, turbo = this.turbo;
      const ultCol = stage === 4 ? ULTS[this.def.ult].color : 0;
      this.trail.update(active, back, right, stage >= 3 ? (stage === 4 ? 1.3 : 1.0) : 0.7, (c, a, t) => {
        if (stage === 4) c.setHex(ultCol);
        else if (stage === 3) c.setHSL((a * 4 + t * 1.5) % 1, 1, 0.55);
        else if (stage > 0) c.setHex(BOOST_COLORS[stage]);
        else if (turbo > 0) c.setHex(0xff8a20);
      }, race.time);

      if (m.root.position.distanceTo(camera.position) < 150) this.emitParticles(dt, col);
    }

    updateRoadTrail(dt, ult) {
      if (this.finishReported) return;
      this.fireAcc += dt;
      if (this.fireAcc < 0.12) return;
      this.fireAcc %= 0.12;   // one patch per position even on a long frame

      // An extrapolated board may cross before its final report arrives.
      // Pause drops at the line without changing the racer's official lap.
      const report = this.net || this.handoffState;
      const N = race.track.N;
      if (report && report.l === race.laps && report.i > N * 0.8 && this.idx < N * 0.2) return;

      const root = this.model.root;
      root.updateWorldMatrix(true, false);   // localToWorld needs this frame's board pose
      spawnFire(this, root.localToWorld(new V3(0, 0, -2.8)), ult === 'ice' ? 'ice' : 'fire');
    }

    // Lv.4 effects run for every racer on every browser.
    ultimateEffects(dt) {
      const m = this.model, ult = this.stage === 4 ? this.def.ult : null;
      // Shadow Veil: fade the whole racer out (less for your own, so you can still steer)
      const veil = ult === 'veil';
      if (veil !== this.veilShown) {
        this.veilShown = veil;
        m.root.traverse(o => {
          if (o.isSprite && !o.userData.fx) o.visible = !veil;   // name tag (not the veil's own shadow wisps)
          if (!o.isMesh || !o.material) return;
          for (const mt of Array.isArray(o.material) ? o.material : [o.material]) {
            if (veil) { mt.userData.veil = { t: mt.transparent, o: mt.opacity, dw: mt.depthWrite }; mt.transparent = true; mt.depthWrite = false; }
            else if (mt.userData.veil) { Object.assign(mt, { transparent: mt.userData.veil.t, opacity: mt.userData.veil.o, depthWrite: mt.userData.veil.dw }); delete mt.userData.veil; }
            mt.needsUpdate = true;
          }
        });
      }
      if (veil) {
        const a = (this.isPlayer ? 0.35 : 0.12) + Math.sin(race.time * 14) * 0.05;
        m.root.traverse(o => { if (o.isMesh && o.material && o.material.userData.veil) o.material.opacity = o.material.userData.veil.o * a; });
      }
      // ...and trailed by streaks of neon light, magenta and cyan, shooting back from around rider and board
      if (veil || (m.neonStreaks && m.neonStreaks.visible)) {
        if (!m.neonStreaks) { m.neonStreaks = makeNeonStreaks(); m.root.add(m.neonStreaks); }
        const w = m.neonStreaks, u = w.userData;
        u.fade += ((veil ? 1 : 0) - u.fade) * Math.min(1, dt * (veil ? 8 : 3));
        w.visible = u.fade > 0.02;
        const see = this.isPlayer ? 1 : 0.6;   // a veiled rival's light is fainter, so they stay hard to spot
        for (const it of u.items) {
          const t = (race.time * it.speed + it.ph) % 1;           // 0..1 through one dash
          if (t < it.last) newStreakLane(it);                       // each dash leaves from a new spot round the rider
          it.last = t;
          const len = it.len * (0.4 + t);                          // stretches as it flies off
          // back and outward from the rider (a fan, so the chase camera sees lines, not one bright column)
          it.mesh.position.set(it.x + it.dir.x * t * 6.5, 1.6 + (it.y - 1.6) + it.dir.y * t * 6.5, 1 + it.dir.z * t * 6.5).addScaledVector(it.dir, len / 2);   // tail leaves from the rider, head leads
          it.mesh.scale.set(it.w, it.w, len);
          it.mesh.material.opacity = Math.sin(Math.min(1, t * 1.3) * Math.PI) * u.fade * see;
        }
      }
      if (ult === 'flame' || ult === 'ice') this.updateRoadTrail(dt, ult);
      const close = ult && m.root.position.distanceTo(camera.position) < 150;
      // Wind Glide whirl of leaves round Leaf, with a light green breeze swirling through it
      if (ult === 'glide' || (m.leafWhirl && m.leafWhirl.visible)) {
        if (!m.leafWhirl) { m.leafWhirl = makeLeafWhirl(); m.root.add(m.leafWhirl); }
        const w = m.leafWhirl, u = w.userData, on = ult === 'glide';
        u.fade += ((on ? 1 : 0) - u.fade) * Math.min(1, dt * (on ? 6 : 3));
        w.visible = u.fade > 0.02;
        w.rotation.y += dt * 5;
        for (const it of u.items) {
          it.s.position.y = it.y + Math.sin(race.time * 3 + it.a * 3) * 0.35;   // leaves bob up and down as they circle
          it.s.material.rotation += dt * it.spin;                                 // and tumble
          it.s.scale.setScalar(it.k * (0.75 + 0.25 * Math.abs(Math.sin(race.time * it.spin * 0.5 + it.a))));   // flipping over
          it.s.material.opacity = u.fade;
        }
      }
      if (close && ult === 'glide') {
        this.swirl(m, { n: 3, strands: 3, spin: 5, r: [1.4, 2.3], y: [0.2, 3], up: 1.5, around: 5, life: 0.5, size: [0.5, 0.1],
          color: c => c.setHSL(0.25 + Math.random() * 0.08, 0.9, 0.7) });
      }
      // Mega Thruster hologram rings round Nova, with pink and cyan data motes streaming up through them
      if (ult === 'thruster' || (m.cyberRings && m.cyberRings.visible)) {
        if (!m.cyberRings) { m.cyberRings = makeCyberRings(); m.root.add(m.cyberRings); }
        const g = m.cyberRings, u = g.userData, on = ult === 'thruster';
        u.fade += ((on ? 1 : 0) - u.fade) * Math.min(1, dt * (on ? 6 : 3));
        g.visible = u.fade > 0.02;
        u.list.forEach((it, i) => {
          it.ring.rotation.y += dt * it.spin;
          it.pivot.rotation.y += dt * 0.8 * (i - 1);   // the tilted axes slowly wander, like a gyroscope
          it.ring.material.opacity = (0.9 + Math.sin(race.time * 11 + i * 2) * 0.1) * u.fade;   // hologram flicker
        });
      }
      if (close && ult === 'thruster') {
        this.swirl(m, { n: 5, strands: 2, spin: 5, r: [1.2, 2.2], y: [0.2, 3], up: 3, around: 2, life: 0.5, size: [0.45, 0.1],
          color: c => Math.random() < 0.5 ? c.setHex(0xff4fa8) : c.setHex(0x3dffe0) });
      }
      // Storm Beat whirlwind round Mira, fading in and out with the ultimate
      if (ult === 'storm' || (m.windVortex && m.windVortex.visible)) {
        if (!m.windVortex) { m.windVortex = makeWindVortex(); m.root.add(m.windVortex); }
        const v = m.windVortex, u = v.userData, on = ult === 'storm';
        u.fade += ((on ? 1 : 0) - u.fade) * Math.min(1, dt * (on ? 6 : 3));
        v.visible = u.fade > 0.02;
        v.rotation.z -= dt * 7;   // the tunnel spins about the line of travel
        u.bands.forEach((b, i) => {
          b.material.map.offset.x -= dt * (3.2 + i * 0.3);   // streaks rush back along the ribbons
          b.material.opacity = (0.8 + Math.sin(race.time * 7 + i * 1.7) * 0.15) * u.fade;
        });
      }
      if (close && ult === 'storm') {   // ring of wind streaks spinning around the racer
        for (let k = 0; k < 6; k++) {
          const a = race.time * 9 + k * Math.PI / 3, rr = 5 + Math.random() * 6;
          const p = m.root.position.clone().add(new V3(Math.cos(a) * rr, 0.5 + Math.random() * 4, Math.sin(a) * rr));
          race.particles.emit(1, { pos: p, vel: new V3(-Math.sin(a) * 18, 1, Math.cos(a) * 18), color: 0xe8fbff, life: 0.4, size: [0.8, 0.2], drag: 2 });
        }
      }
      // Lightning Strike: a cage of bolts crackling round Ruby, reshaped about 14 times a second and flickering
      if (ult === 'lightning' || (m.boltCage && m.boltCage.visible)) {
        if (!m.boltCage) { m.boltCage = makeBoltCage(); m.root.add(m.boltCage); }
        const cage = m.boltCage, u = cage.userData, on = ult === 'lightning';
        u.fade += ((on ? 1 : 0) - u.fade) * Math.min(1, dt * (on ? 8 : 4));
        cage.visible = u.fade > 0.02;
        u.t += dt;
        if (cage.visible && close && u.t > 0.07) { u.t = 0; rebuildBolts(cage); }
        const fl = 0.55 + Math.random() * 0.45;
        u.core.opacity = fl * u.fade; u.glow.opacity = 0.35 * fl * u.fade;
      }
      if (close && ult === 'lightning') {   // crackling sparks round the rider
        race.particles.emit(3, { pos: m.root.position.clone().add(new V3(0, 1.8, 0)), spread: 10, color: c => c.setHSL(0.14, 1, 0.6 + Math.random() * 0.3),
          life: 0.2, size: [0.6, 0.1], jitter: 3 });
      }
      // Radiant Light: a warm golden glow round Sunny, motes of light swirling up around the body, and sparkles drifting off
      if (ult === 'radiant' || (m.radiantGlow && m.radiantGlow.visible)) {
        if (!m.radiantGlow) { m.radiantGlow = makeRadiantGlow(); m.root.add(m.radiantGlow); }
        const g = m.radiantGlow, f = g.userData;
        f.fade += ((ult === 'radiant' ? 1 : 0) - f.fade) * Math.min(1, dt * (ult === 'radiant' ? 6 : 3));
        g.visible = f.fade > 0.02;
        const pulse = 1 + Math.sin(race.time * 6) * 0.06;
        f.core.material.opacity = 0.4 * f.fade; f.core.scale.setScalar(3.4 * pulse);   // soft enough that Sunny still shows
        f.halo.material.opacity = 0.22 * f.fade; f.halo.scale.setScalar(6.5 * (2 - pulse));
      }
      if (close && ult === 'radiant') {
        const run = this.forward.multiplyScalar(this.speed);   // motes move with the racer, so they stay around it
        for (let k = 0; k < 6; k++) {   // three spiral strands of light winding up round the rider
          const a = race.time * 7 + (k % 3) * Math.PI * 2 / 3 + Math.random() * 0.5, rr = 1.3 + Math.random() * 0.7;
          const p = m.root.position.clone().add(new V3(Math.cos(a) * rr, 0.3 + Math.random() * 3, Math.sin(a) * rr));
          race.particles.emit(1, { pos: p, vel: run.clone().add(new V3(-Math.sin(a) * 4, 2.5, Math.cos(a) * 4)),
            color: c => c.setHSL(0.11 + Math.random() * 0.04, 1, 0.6 + Math.random() * 0.25), life: 0.5, size: [0.8, 0.1] });
        }
        race.particles.emit(2, { pos: m.root.position.clone().add(new V3(0, 1.6, 0)), spread: 2.5, vel: new V3(0, 4, 0), color: 0xfff0a0,
          life: 0.8, size: [0.7, 0.1], drag: 1, jitter: 4 });   // sparkles left drifting up behind
      }
      // ring of flames (Blaze) or ice crystals (Frost) circling the rider, fading in and out with the ultimate
      for (const [kind, on] of [['fire', ult === 'flame'], ['ice', ult === 'ice']]) {
        const key = kind === 'fire' ? 'fireRing' : 'iceRing';
        if (!on && !(m[key] && m[key].visible)) continue;
        if (!m[key]) { m[key] = makeOrbitRing(kind); m.root.add(m[key]); }
        const ring = m[key], u = ring.userData;
        u.fade += ((on ? 1 : 0) - u.fade) * Math.min(1, dt * (on ? 6 : 3));
        ring.visible = u.fade > 0.02;
        ring.rotation.y += dt * (kind === 'fire' ? 7 : 4.5);
        for (const it of u.items) {
          const fl = kind === 'fire' ? 1 + Math.sin(race.time * 18 + it.a * 5) * 0.2 : 1 + Math.sin(race.time * 5 + it.a * 3) * 0.12;
          it.s.scale.setScalar((kind === 'fire' ? 1.3 : 0.95) * it.k * fl);
          it.s.material.opacity = (kind === 'fire' ? 0.85 : 0.9) * u.fade;
          it.s.material.rotation = kind === 'ice' ? race.time * 2 + it.a : 0;
        }
      }
      // Flame Road: two tongues of fire whirling round Blaze and licking upward, throwing off embers
      if (close && ult === 'flame') {
        this.swirl(m, { n: 18, strands: 2, spin: 9, r: [1.4, 2.0], y: [0.1, 3.2], up: 3.5, around: 6, life: 0.5, size: [1.7, 0.3],
          color: c => c.setHSL(0.01 + Math.random() * 0.07, 1, 0.45 + Math.random() * 0.15) });
        this.swirl(m, { n: 3, strands: 2, spin: 9, r: [1.8, 2.4], y: [1, 3], up: 6, around: 3, life: 0.7, size: [0.4, 0.05],
          color: c => c.setHSL(0.12, 1, 0.75) });   // sparks of embers
      }
      // Ice Road: a ring of ice crystals spinning round Frost at chest height, glinting, with cold mist curling up
      if (close && ult === 'ice') {
        this.swirl(m, { n: 14, strands: 3, spin: 6, r: [1.7, 2.1], y: [0.8, 2.6], up: 0.3, around: 9, life: 0.5, size: [1.0, 0.45],
          color: c => c.setHSL(0.53 + Math.random() * 0.05, 1, 0.6 + Math.random() * 0.3) });
        this.swirl(m, { n: 2, strands: 3, spin: 6, r: [1.2, 1.8], y: [0.1, 0.8], up: 1.8, around: 2, life: 0.8, size: [1.0, 1.4],
          color: 0xdaf6ff });   // mist rising off the board
      }
      if (close && ult === 'ice') {
        race.particles.emit(2, { pos: m.root.localToWorld(new V3(0, 0.4, -2.4)), spread: 3, vel: new V3(0, 2, 0), color: 0xeaffff, life: 0.5, size: [0.6, 0.1], drag: 2 });
      }
      if (ult === 'glide' && m.root.position.distanceTo(camera.position) < 150) {
        // two strands of leaves spiralling around the roll, left hanging in the air so they draw a corkscrew trail
        const a = this.corkscrewAngle();
        for (const off of [0, Math.PI]) {
          const p = m.root.localToWorld(new V3(Math.cos(a + off) * 2.3, CORK_PIVOT + Math.sin(a + off) * 2.3, -0.8));
          race.particles.emit(2, { pos: p, spread: 0.6, vel: new V3(0, 0, 0), color: c => c.setHSL(0.27 + Math.random() * 0.12, 0.95, 0.55),
            life: 0.7, size: [0.9, 0.25], drag: 4, jitter: 0.4 });
        }
      }
    }

    // Particles whirling round the racer: `strands` evenly spaced arms turning at `spin` rad/s, each particle born at a radius
    // in o.r and a height in o.y, moving with the racer (so the swirl stays around it) plus tangential and upward drift.
    swirl(m, o) {
      const run = this.forward.multiplyScalar(this.speed), c = m.root.position;
      for (let k = 0; k < o.n; k++) {
        const a = race.time * o.spin + (k % o.strands) * Math.PI * 2 / o.strands + Math.random() * 0.5;
        const rr = o.r[0] + Math.random() * (o.r[1] - o.r[0]);
        const p = new V3(c.x + Math.cos(a) * rr, c.y + o.y[0] + Math.random() * (o.y[1] - o.y[0]), c.z + Math.sin(a) * rr);
        race.particles.emit(1, { pos: p, vel: run.clone().add(new V3(-Math.sin(a) * o.around, o.up, Math.cos(a) * o.around)),
          color: o.color, life: o.life, size: o.size });
      }
    }

    // roll angle through Wind Glide: spins up in CORK_RAMP seconds, drills at a steady rate, then spins down to level
    corkscrewAngle() {
      const T = ULT_TIME, r = CORK_RAMP, total = Math.PI * 2 * CORK_TURNS, w = total / (T - r);
      const t = Math.min(T, Math.max(0, T - this.stageTimer));
      if (t < r) return w * t * t / (2 * r);
      if (t > T - r) return total - w * (T - t) * (T - t) / (2 * r);
      return w * (t - r / 2);
    }

    emitParticles(dt, flameCol) {
      const P = race.particles, m = this.model;
      const f = this.forward, back = f.clone().multiplyScalar(-1);
      // jet exhaust: sparks out of each engine, denser and longer while boosting
      const rate = 14 + Math.abs(this.speed) * 0.25 + this.stage * 40 + (this.turbo > 0 ? 30 : 0);
      this.fxAcc = (this.fxAcc || 0) + rate * dt;
      const n = Math.floor(this.fxAcc); this.fxAcc -= n;
      if (n > 0) {
        const stage = this.stage;
        const color = stage === 3 ? c => c.setHSL(Math.random(), 1, 0.6) : flameCol;   // Lv.4: flameCol is the ultimate's colour
        for (const x of [-0.4, 0.4]) {
          const p = m.root.localToWorld(new V3(x, 0.5, -2.7));
          P.emit(Math.ceil(n / 2), { pos: p, vel: back.clone().multiplyScalar(8 + stage * 6).addScaledVector(f, this.speed * 0.85), spread: 2.5 + stage,
            color, life: 0.28 + stage * 0.08, size: [0.9 + stage * 0.35, 0.15], drag: 2, jitter: 0.3 });
        }
      }
      // drift sparks off the board rails, color shows the mini-turbo charge level
      if (this.drifting && this.speed > 25) {
        this.sparkAcc = (this.sparkAcc || 0) + 50 * dt;
        const k = Math.floor(this.sparkAcc); this.sparkAcc -= k;
        const col = [0x80d0ff, 0xffe040, 0xff6030][this.driftTier];
        const side = new V3(Math.cos(this.heading), 0, -Math.sin(this.heading)).multiplyScalar(-this.driftDir);
        for (let i = 0; i < k; i++) {
          const p = m.root.localToWorld(new V3(-this.driftDir * 0.7, 0.3, -1.4));
          P.emit(1, { pos: p, vel: side.clone().multiplyScalar(6).addScaledVector(f, this.speed * 0.6).add(new V3(0, 7, 0)), spread: 4,
            color: col, life: 0.4, size: [0.55, 0.1], grav: -35 });
        }
      }
    }
  }

  // how loud and from which side the player hears something at pos
  function heard(pos) {
    const p = race.player, dx = pos.x - p.pos.x, dz = pos.z - p.pos.z, d = Math.hypot(dx, dz);
    const left = dx * Math.cos(p.heading) - dz * Math.sin(p.heading);
    return { vol: clamp(1.1 - d / 130, 0.12, 1), pan: d > 0.5 ? -0.8 * left / Math.max(d, 6) : 0 };
  }
  function near(r) { return race.player && r.pos.distanceTo(race.player.pos) < 80; }

  // ---------------- projectiles, mines, effects ----------------
  const boxGeo = new THREE.BoxGeometry(2.4, 2.4, 2.4);
  let boxMat = null;
  function itemBoxMaterial() {
    if (boxMat) return boxMat;
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 128, 128);
    g.addColorStop(0, '#ff3ad0'); g.addColorStop(0.5, '#ffd23a'); g.addColorStop(1, '#22f0ff');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    x.fillStyle = 'rgba(255,255,255,0.25)'; x.fillRect(8, 8, 112, 112);
    x.font = 'bold 92px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#fff'; x.strokeStyle = '#5a1a8a'; x.lineWidth = 6;
    x.strokeText('?', 64, 70); x.fillText('?', 64, 70);
    boxMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.85 });
    return boxMat;
  }

  // Runs an item for racer r. ev carries everything needed so remote browsers replay the exact same shot.
  function applyItem(r, ev) {
    r.act = { it: ev.it, t: 0 };
    const at = r.isPlayer ? null : heard(r.pos);   // where the sound comes from
    const f = new V3(Math.sin(ev.h), 0, Math.cos(ev.h));
    const pos = new V3(ev.x, ev.y, ev.z);
    const loud = r.isPlayer || near(r);
    if (ev.it === 'missile') {
      const target = race.racers.find(q => q.netId === ev.tg) || null;
      spawnProjectile('missile', r, pos.addScaledVector(f, 3).add(new V3(0, 1.3, 0)), Math.max(ev.s + 55, 115), target, ev.pid, ev.h);
      if (loud) audio.sfx('fire', at);
    } else if (ev.it === 'bomb') {
      spawnProjectile('bomb', r, pos.addScaledVector(f, 3).add(new V3(0, 1.5, 0)), Math.max(ev.s + 80, 160), null, ev.pid, ev.h);   // well ahead of even a boosting thrower
      if (loud) audio.sfx('throw', at);
    } else if (ev.it === 'mine') {
      spawnMine(r, pos.addScaledVector(f, -4.5), ev.pid);
      if (loud) audio.sfx('drop', at);
    } else if (ev.it === 'shield') {
      r.shield = 10; if (r.isPlayer) audio.sfx('shield');
    } else if (ev.it === 'turbo') {
      r.turbo = 1.8; if (r.isPlayer) audio.sfx('turbo');
    } else if (ev.it === 'emp') {
      // every other racer gets a countdown over their head; the bolt lands when it runs out (see updateEmp)
      race.racers.forEach(q => { if (q !== r && !q.finishReported) armEmp(q); });
      race.flash = Math.max(race.flash, 0.15);
      audio.sfx('zap');
      bigMsg(r.isPlayer ? `⚡ EMP! ทุกคนโดนใน ${EMP_DELAY} วิ` : `⚡ ${r.name} ใช้ EMP! อีก ${EMP_DELAY} วิ`, true);
    }
  }

  function netEvent(ev) { if (race.online) PB.net.send(Object.assign({ t: 'event' }, ev)); }

  // Name label floating above remote players
  // look: what the player's mastery shows (R.masteryLook): a gold frame, and a title under the name
  function makeNameTag(name, look) {
    const title = look && look.title, H = title ? 96 : 64;
    const c = document.createElement('canvas'); c.width = 256; c.height = H;
    const x = c.getContext('2d');
    x.font = '600 34px Kanit, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const w = Math.min(250, x.measureText(name).width + 30);
    x.fillStyle = 'rgba(10,8,40,0.7)'; x.beginPath(); x.roundRect ? x.roundRect(128 - w / 2, 8, w, 48, 22) : x.rect(128 - w / 2, 8, w, 48); x.fill();
    if (look && look.frame) { x.strokeStyle = '#ffd23a'; x.lineWidth = 4; x.stroke(); }
    x.fillStyle = '#ffd23a'; x.fillText(name, 128, 33);
    if (title) {
      x.font = '600 22px Kanit, sans-serif'; x.lineWidth = 5; x.strokeStyle = 'rgba(10,8,40,0.85)'; x.lineJoin = 'round';
      x.strokeText(title, 128, 76, 250); x.fillStyle = '#ffffff'; x.fillText(title, 128, 76, 250);
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false }));
    s.scale.set(4, H / 64, 1); s.position.y = 4.4 + (H - 64) / 128;
    return s;
  }

  function spawnProjectile(type, owner, pos, speed, target, pid, heading) {
    const g = new THREE.Group();
    if (type === 'missile') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.8, 10), PB.toon(0xeeeeee));
      body.rotation.x = Math.PI / 2; g.add(body);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 10), PB.toon(0xff2a3a));
      nose.rotation.x = Math.PI / 2; nose.position.z = 1.2; g.add(nose);
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.4, 8), PB.glow(0xffa020));
      fl.rotation.x = -Math.PI / 2; fl.position.z = -1.6; g.add(fl);
    } else {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 12), PB.toon(0x222233)); g.add(b);
      const fuse = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), PB.glow(0xffd23a)); fuse.position.y = 0.9; g.add(fuse);
    }
    g.position.copy(pos);
    race.scene.add(g);
    const idx = race.track.nearest(pos, owner.idx);
    race.projectiles.push({ id: pid, type, owner, pos: pos.clone(), heading, speed, target, mesh: g, life: type === 'missile' ? 7 : 2.6,
      age: 0, idx, lat: race.track.lateral(pos, idx), trail: new Trail(race.scene, 24) });
  }

  // Lightning ultimate: a jagged bolt from src to tgt (or into the sky), shocking tgt on the browser that simulates it
  // A jagged lightning bolt from a to b: a hot core inside a soft glow, with a few side forks. Fades out over `life` seconds.
  const BOLT_GEO = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true), UP = new V3(0, 1, 0);
  function makeBolt(a, b, o) {
    o = Object.assign({ core: 0.18, glow: 0.7, jitter: 1.6, segs: 12, forks: 3, color: 0xfff6a0, glowColor: 0x8ad8ff, life: 0.4 }, o);
    const g = new THREE.Group();
    const core = new THREE.MeshBasicMaterial({ color: o.color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const halo = new THREE.MeshBasicMaterial({ color: o.glowColor, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const seg = (p, q, k) => {   // one straight piece, as a core rod plus a fatter glow rod
      const d = q.clone().sub(p), len = d.length(); if (len < 0.01) return;
      const rot = new THREE.Quaternion().setFromUnitVectors(UP, d.divideScalar(len));
      for (const [mat, r] of [[core, o.core * k], [halo, o.glow * k]]) {
        const m = new THREE.Mesh(BOLT_GEO, mat);
        m.position.copy(p).lerp(q, 0.5); m.quaternion.copy(rot); m.scale.set(r, len, r);
        g.add(m);
      }
    };
    const path = (p0, p1, n, jit, k) => {
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const p = p0.clone().lerp(p1, i / n);
        if (i > 0 && i < n) p.add(new V3(rand(-jit, jit), rand(-jit, jit) * 0.6, rand(-jit, jit)));
        pts.push(p);
      }
      for (let i = 0; i < n; i++) seg(pts[i], pts[i + 1], k);
      return pts;
    };
    const main = path(a, b, o.segs, o.jitter, 1);
    for (let f = 0; f < o.forks; f++) {   // side forks branching off the main channel
      const from = main[1 + Math.floor(Math.random() * (o.segs - 2))];
      const to = from.clone().add(new V3(rand(-1, 1), rand(-1, -0.3), rand(-1, 1)).multiplyScalar(a.distanceTo(b) * rand(0.12, 0.25)));
      path(from, to, 4, o.jitter * 0.6, 0.55);
    }
    race.scene.add(g);
    race.bolts.push({ obj: g, mats: [core, halo], t: 0, life: o.life });
    return g;
  }

  function lightningStrike(src, tgt) {
    const a = src.pos.clone().add(new V3(0, 3, 0));
    const b = tgt ? tgt.pos.clone().add(new V3(0, 1.5, 0)) : a.clone().add(new V3(0, 30, 0));
    makeBolt(a, b, { forks: 2 });
    race.flash = 0.25;
    if (tgt) {
      spawnBurst(b, 0xffe14a, 4);
      tgt.takeHit('shock');   // only acts on the target's own browser; a shield or Shadow Veil stops it
    }
    if (near(src) || (tgt && near(tgt))) audio.sfx('boom', heard((tgt || src).pos));
  }

  // EMP: a bolt from the sky onto the racer, a flash of sparks, and the rider keeps crackling while shocked (see crackle())
  function empStrike(q) {
    const top = q.pos.clone().add(new V3(rand(-6, 6), 45, rand(-6, 6))), hitPt = q.pos.clone().add(new V3(0, 1.4, 0));
    makeBolt(top, hitPt, { core: 0.22, glow: 0.8, jitter: 2.4, segs: 14, forks: 4, life: 0.5, glowColor: 0x4a9aff });
    makeBolt(top, hitPt, { core: 0.12, glow: 0.5, jitter: 3, segs: 14, forks: 1, life: 0.3 });   // a second, fainter channel
    spawnBurst(hitPt, 0x5ab8ff, 2.2);
    if (q.pos.distanceTo(camera.position) < 150) {
      race.particles.emit(26, { pos: hitPt, spread: 2, vel: new V3(0, 6, 0), color: c => c.setHSL(0.15 + Math.random() * 0.4, 1, 0.75),
        life: 0.5, size: [0.7, 0.1], drag: 2, jitter: 14 });
    }
  }
  // EMP countdown: a glowing number over each target's head, 10 -> 1, red and pulsing for the last 3 seconds.
  // Runs on every browser (the item event is replayed everywhere); the hit itself only lands on the target's own one,
  // and a shield up at the moment of the strike blocks it.
  function armEmp(q) {
    if (q.emp) return;   // already counting down: keep the earlier one
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const tex = new THREE.CanvasTexture(c);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, depthTest: false }));
    tag.renderOrder = 5; tag.scale.setScalar(2); tag.position.y = q.ctrl === 'remote' ? 5.8 : 4.6;   // above the head (and a name tag)
    q.model.root.add(tag);
    q.emp = { t: EMP_DELAY, tag, c, tex, shown: 0 };
  }
  function drawEmpTag(e, n) {
    const x = e.c.getContext('2d'), urgent = n <= 3;
    x.clearRect(0, 0, 128, 128);
    x.fillStyle = urgent ? 'rgba(120,10,20,0.85)' : 'rgba(10,24,70,0.85)';
    x.strokeStyle = urgent ? '#ff4a4a' : '#5ab8ff'; x.lineWidth = 8;
    x.beginPath(); x.arc(64, 64, 52, 0, Math.PI * 2); x.fill(); x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '28px sans-serif'; x.fillText('⚡', 64, 26);
    x.font = 'bold 60px Kanit, sans-serif'; x.fillStyle = '#fff';
    x.fillText(String(n), 64, 76);
    e.tex.needsUpdate = true;
  }
  function clearEmp(q) {
    const e = q.emp; if (!e) return;
    e.tag.parent && e.tag.parent.remove(e.tag);
    e.tag.material.dispose(); e.tex.dispose();
    q.emp = null;
  }
  function updateEmp(dt) {
    for (const q of race.racers) {
      const e = q.emp; if (!e) continue;
      if (q.finishReported) { clearEmp(q); continue; }
      e.t -= dt;
      const n = Math.max(1, Math.ceil(e.t));
      if (n !== e.shown) { e.shown = n; drawEmpTag(e, n); if (q.isPlayer) audio.sfx(n <= 3 ? 'count' : 'tick'); }
      const beat = 1 - (e.t - Math.floor(e.t));   // 0 -> 1 through each second
      e.tag.scale.setScalar(2 * (n <= 3 ? 1 + 0.25 * Math.max(0, 1 - beat * 3) : 1));
      e.tag.visible = !veiled(q);
      if (e.t <= 0) {
        clearEmp(q);
        if (!veiled(q)) empStrike(q);   // everyone sees the bolt; the hit itself lands on q's own browser
        q.takeHit('shock');
        if (q.isPlayer) race.flash = Math.max(race.flash, 0.3);
        if (near(q)) audio.sfx('boom', heard(q.pos));
      }
    }
  }

  // Radiant Light glow: two additive sprites (a bright core and a wide soft halo) centred on Sunny's body
  let radiantTex = null;
  function makeRadiantGlow() {
    if (!radiantTex) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,248,210,1)'); gr.addColorStop(0.25, 'rgba(255,214,90,0.75)');
      gr.addColorStop(0.6, 'rgba(255,170,30,0.22)'); gr.addColorStop(1, 'rgba(255,150,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      radiantTex = new THREE.CanvasTexture(c);
    }
    const sprite = () => new THREE.Sprite(new THREE.SpriteMaterial({ map: radiantTex, color: 0xffffff, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false }));
    const glow = new THREE.Group(), core = sprite(), halo = sprite();
    core.position.y = 1.5; halo.position.y = 1.5; halo.material.color.setHex(0xffc040);
    glow.add(halo, core);
    glow.userData = { core, halo, fade: 0 };
    return glow;
  }
  // Flame Road / Ice Road: glowing flames or ice crystals (additive sprites) circling the rider on a spinning, tilted ring
  const orbitTex = {};
  function orbitTexture(kind) {
    if (orbitTex[kind]) return orbitTex[kind];
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    if (kind === 'fire') {   // soft flame blob, white-hot core to red edge
      const gr = g.createRadialGradient(64, 72, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,250,200,1)'); gr.addColorStop(0.25, 'rgba(255,190,60,0.9)');
      gr.addColorStop(0.55, 'rgba(255,90,20,0.45)'); gr.addColorStop(1, 'rgba(200,30,0,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(64, 70, 46, 58, 0, 0, Math.PI * 2); g.fill();
    } else {   // ice crystal: a four-point star with a bright centre and a faint glow
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(230,250,255,0.9)'); gr.addColorStop(0.4, 'rgba(120,210,255,0.25)'); gr.addColorStop(1, 'rgba(80,180,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      g.fillStyle = 'rgba(235,252,255,1)';
      g.beginPath(); g.moveTo(64, 4); g.lineTo(74, 54); g.lineTo(124, 64); g.lineTo(74, 74); g.lineTo(64, 124); g.lineTo(54, 74);
      g.lineTo(4, 64); g.lineTo(54, 54); g.closePath(); g.fill();
    }
    return (orbitTex[kind] = new THREE.CanvasTexture(c));
  }
  function makeOrbitRing(kind) {
    const ring = new THREE.Group(), items = [], n = kind === 'fire' ? 12 : 9;
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: orbitTexture(kind), transparent: true, opacity: 0,
        color: kind === 'fire' ? 0xffffff : 0xdff6ff, blending: THREE.AdditiveBlending, depthWrite: false }));
      const a = i / n * Math.PI * 2;
      s.position.set(Math.cos(a) * 2, 1.5 + Math.sin(a * 2) * 0.5, Math.sin(a) * 2);   // the ring dips and rises as it turns
      items.push({ s, a, k: 0.8 + Math.random() * 0.5 });
      ring.add(s);
    }
    ring.userData = { kind, items, fade: 0 };
    return ring;
  }
  // Lightning Strike: jagged bolts crackling round Ruby, redrawn in new shapes many times a second
  const boltCore = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const boltGlow = new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
  function jaggedTube(pts, r) {
    const path = new THREE.CurvePath();
    for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
    return new THREE.TubeGeometry(path, pts.length * 2, r, 4, false);
  }
  function makeBoltCage() {
    const cage = new THREE.Group();
    cage.userData = { t: 1, fade: 0, core: boltCore.clone(), glow: boltGlow.clone() };
    return cage;
  }
  function rebuildBolts(cage) {
    const u = cage.userData;
    for (const o of cage.children.slice()) { o.geometry.dispose(); cage.remove(o); }
    const J = () => (Math.random() - 0.5) * 0.45;
    const bolts = [];
    for (let k = 0; k < 3; k++) {   // arcs wrapping round the rider
      const a0 = Math.random() * Math.PI * 2, span = 1.2 + Math.random() * 1.2, r = 1.6 + Math.random() * 0.6, y0 = 0.4 + Math.random() * 2.4;
      const pts = [];
      for (let i = 0; i <= 7; i++) { const a = a0 + span * i / 7; pts.push(new V3(Math.cos(a) * r + J(), y0 + J() * 1.6, Math.sin(a) * r + J())); }
      bolts.push(pts);
    }
    for (let k = 0; k < 2; k++) {   // bolts leaping off the body
      const a = Math.random() * Math.PI * 2, y = 0.8 + Math.random() * 1.8, out = 2.2 + Math.random() * 0.8;
      const pts = [];
      for (let i = 0; i <= 5; i++) { const t = i / 5, rr = 0.35 + (out - 0.35) * t; pts.push(new V3(Math.cos(a) * rr + J() * t, y + J() * 1.4 * t, Math.sin(a) * rr + J() * t)); }
      bolts.push(pts);
    }
    for (const pts of bolts) {
      cage.add(new THREE.Mesh(jaggedTube(pts, 0.035), u.core));
      cage.add(new THREE.Mesh(jaggedTube(pts, 0.12), u.glow));
    }
  }
  // Storm Beat: a whirlwind round Mira - translucent ribbons of wind spiralling up around the rider, spinning fast
  let windTex = null;
  function makeWindVortex() {
    if (!windTex) {   // streaky band: wispy lines along its length, fading out at both edges
      const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
      for (let i = 0; i < 14; i++) {
        const y = 8 + Math.random() * 48, x = Math.random() * 256, len = 60 + Math.random() * 140, a = 0.25 + Math.random() * 0.6;
        const gr = g.createLinearGradient(x, 0, x + len, 0);
        gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        for (const dx of [0, -256]) g.fillRect(x + dx, y, len, 1.5 + Math.random() * 3);   // wraps round so the band tiles
      }
      const edge = g.createLinearGradient(0, 0, 0, 64);   // soft top and bottom
      edge.addColorStop(0, 'rgba(0,0,0,1)'); edge.addColorStop(0.3, 'rgba(0,0,0,0)'); edge.addColorStop(0.7, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(0,0,0,1)');
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = edge; g.fillRect(0, 0, 256, 64);
      windTex = new THREE.CanvasTexture(c); windTex.wrapS = THREE.RepeatWrapping;
    }
    // The whirlwind streams out behind Mira like a slipstream: ribbons corkscrew round the line of travel from just in front
    // of her to far behind (-Z), flaring wider and fading out toward the tail, and the whole tunnel spins about that line.
    const vortex = new THREE.Group(), bands = [];
    vortex.position.y = 1.5;   // the tunnel's axis runs through her middle
    for (let b = 0; b < 4; b++) {
      const N = 64, a0 = b * Math.PI / 2, turns = 1.6, w = 0.6, pos = [], uv = [], col = [], idx = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N, a = a0 + t * turns * Math.PI * 2, r = 1.5 + 1.3 * t, z = 1.2 - 9 * t;
        const fadeIn = Math.min(1, t / 0.08), fade = fadeIn * Math.pow(1 - t, 1.4);   // soft nose, long fading tail
        for (const s of [0, 1]) {
          pos.push(Math.cos(a) * r, Math.sin(a) * r * 0.85, z + (s - 0.5) * w);
          uv.push(t * 3, s); col.push(fade, fade, fade);   // additive: darker vertices = more see-through
        }
        if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
      const mat = new THREE.MeshBasicMaterial({ map: windTex.clone(), vertexColors: true, color: b % 2 ? 0xbff4ff : 0xffffff, transparent: true, opacity: 0,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
      mat.map.needsUpdate = true; mat.map.offset.x = Math.random();
      const band = new THREE.Mesh(geo, mat); vortex.add(band); bands.push(band);
    }
    vortex.userData = { bands, fade: 0 };
    return vortex;
  }
  // Mega Thruster: neon hologram rings round Nova - three dashed HUD bands, pink and cyan, gyroscoping on tilted axes
  let cyberTex = null;
  function makeCyberRings() {
    if (!cyberTex) {   // dashes of differing length with tick marks, like a sci-fi HUD dial
      const c = document.createElement('canvas'); c.width = 512; c.height = 32; const g = c.getContext('2d');
      g.fillStyle = '#fff';
      let x = 0;
      while (x < 512) { const len = 10 + Math.random() * 50; g.globalAlpha = 0.6 + Math.random() * 0.4; g.fillRect(x, 10, Math.min(len, 512 - x), 12); x += len + 6 + Math.random() * 14; }
      g.globalAlpha = 0.9;
      for (let t = 0; t < 512; t += 16) g.fillRect(t, 0, 2, 6), g.fillRect(t + 8, 26, 2, 6);
      cyberTex = new THREE.CanvasTexture(c); cyberTex.wrapS = THREE.RepeatWrapping;
    }
    const rings = new THREE.Group(), list = [];
    [[2.0, 0xff3d9a, 0.35, 0], [2.3, 0x22ffd2, -0.5, 1.2], [1.7, 0xc070ff, 0.9, 2.4]].forEach(([r, col, tilt, yaw], i) => {
      const geo = new THREE.CylinderGeometry(r, r, 0.3, 64, 1, true);
      const tex = cyberTex.clone(); tex.needsUpdate = true; tex.repeat.x = 2 + i;
      const mat = new THREE.MeshBasicMaterial({ map: tex, color: col, transparent: true, opacity: 0, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false });
      const pivot = new THREE.Group(); pivot.position.y = 1.5; pivot.rotation.set(tilt, yaw, 0);
      const ring = new THREE.Mesh(geo, mat); pivot.add(ring); rings.add(pivot);
      list.push({ pivot, ring, spin: (i % 2 ? -1 : 1) * (3 + i) });
    });
    rings.userData = { list, fade: 0 };
    return rings;
  }
  // Wind Glide: a whirl of leaves round Leaf - leaf sprites in several greens circling on a wavy ring, each one tumbling
  let leafTex = null;
  function makeLeafWhirl() {
    if (!leafTex) {   // a single leaf: pointed oval with a midrib, white so each sprite can be tinted
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
      g.translate(32, 32); g.rotate(-0.6);
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -28); g.quadraticCurveTo(20, -6, 0, 28); g.quadraticCurveTo(-20, -6, 0, -28); g.fill();
      g.strokeStyle = 'rgba(0,60,0,0.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -24); g.lineTo(0, 26); g.stroke();
      leafTex = new THREE.CanvasTexture(c);
    }
    const whirl = new THREE.Group(), items = [], n = 16;
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: leafTex, transparent: true, opacity: 0, depthWrite: false,
        color: new THREE.Color().setHSL(0.22 + Math.random() * 0.12, 0.8, 0.45 + Math.random() * 0.2) }));
      const a = i / n * Math.PI * 2, r = 1.9 + Math.random() * 0.5;
      s.position.set(Math.cos(a) * r, 0.4 + ((i * 7) % n) / n * 2.8, Math.sin(a) * r);   // scattered up the whirl
      items.push({ s, a, y: s.position.y, r, spin: (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 4), k: 0.6 + Math.random() * 0.4 });
      whirl.add(s);
    }
    whirl.userData = { items, fade: 0 };
    return whirl;
  }

  // Shadow Veil (Neon): thin streaks of light racing back past the rider - a bright core fading to a coloured tail.
  // Each is two crossed ribbons so it reads from any camera angle; additive, so the bloom turns them into neon.
  let neonGeo = null, neonTex = null;
  function makeNeonStreaks() {
    if (!neonGeo) {
      // texture v=1 (the bright head) ends up at +Z, the front
      const a = new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2), v = new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2).rotateZ(Math.PI / 2);
      neonGeo = THREE.BufferGeometryUtils.mergeBufferGeometries([a, v]);   // flat + upright ribbon, 1 long along Z
      const c = document.createElement('canvas'); c.width = 16; c.height = 128; const g = c.getContext('2d');
      const along = g.createLinearGradient(0, 0, 0, 128);                 // v=1 (top) is the head, the tail fades out
      along.addColorStop(0, 'rgba(255,255,255,1)'); along.addColorStop(0.15, 'rgba(255,255,255,0.9)'); along.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = along; g.fillRect(0, 0, 16, 128);
      g.globalCompositeOperation = 'destination-in';                       // soft edges across the ribbon
      const across = g.createLinearGradient(0, 0, 16, 0);
      across.addColorStop(0, 'rgba(0,0,0,0)'); across.addColorStop(0.5, 'rgba(0,0,0,1)'); across.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = across; g.fillRect(0, 0, 16, 128);
      neonTex = new THREE.CanvasTexture(c);
    }
    const group = new THREE.Group(), items = [], cols = [0xff2bd6, 0x22e6ff, 0xff2bd6, 0x22e6ff, 0xc8f4ff];
    for (let i = 0; i < 22; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: neonTex, color: cols[i % cols.length], transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(neonGeo, mat);
      mesh.userData.fx = true; mesh.frustumCulled = false; mesh.renderOrder = 3;
      group.add(mesh);
      items.push({ mesh, ph: i / 22 + Math.random() * 0.05, speed: rand(1.6, 2.6), len: rand(2.2, 4.2), w: i % 5 === 4 ? 0.18 : rand(0.26, 0.4),
        x: 0, y: 0, dir: null, last: 1 });
    }
    items.forEach(newStreakLane);
    group.userData = { items, fade: 0 };
    return group;
  }
  // a streak's start round the rider's outline, and its heading: mostly straight back, splaying away from the body
  const ZFWD = new V3(0, 0, 1);
  function newStreakLane(it) {
    const ang = rand(0, Math.PI * 2), rx = rand(1, 1.9), ry = rand(0.8, 1.5);
    it.x = Math.cos(ang) * rx; it.y = Math.max(0.35, 1.6 + Math.sin(ang) * ry);
    it.dir = new V3(it.x * 0.3, (it.y - 1.6) * 0.2, -1).normalize();
    it.mesh.quaternion.setFromUnitVectors(ZFWD, it.dir);   // the ribbon's bright head (+Z) points the way it flies
  }

  // small arcs and sparks around a shocked rider
  function crackle(q) {
    if (q.pos.distanceTo(camera.position) > 120 || Math.random() > 0.35) return;
    const c = q.pos.clone().add(new V3(0, 1.4, 0));
    const a = c.clone().add(new V3(rand(-1.4, 1.4), rand(-1, 1.2), rand(-1.4, 1.4)));
    const b = c.clone().add(new V3(rand(-1.4, 1.4), rand(-1, 1.2), rand(-1.4, 1.4)));
    makeBolt(a, b, { core: 0.07, glow: 0.25, jitter: 0.5, segs: 4, forks: 0, life: 0.12 });
    race.particles.emit(2, { pos: c, spread: 1.6, vel: new V3(0, 2, 0), color: 0xbfefff, life: 0.25, size: [0.4, 0.05], drag: 2, jitter: 6 });
  }

  // Flame Road / Ice Road patch: a glowing disc on the road that lasts 3s
  function spawnFire(owner, pos, kind) {
    if (!race.fireGeo) {
      race.fireGeo = new THREE.CircleGeometry(3.2, 20);
      race.fireMat = PB.glow(0xff6a10, 0.75);
      race.iceMat = PB.glow(0x8adfff, 0.55);
    }
    kind = kind || 'fire';
    const idx = race.track.nearest(pos, owner.idx);
    pos.y = race.track.heightAt(pos, idx) + 0.12;
    const mesh = new THREE.Mesh(race.fireGeo, kind === 'ice' ? race.iceMat : race.fireMat);
    mesh.rotation.x = -Math.PI / 2; mesh.position.copy(pos);
    race.scene.add(mesh);
    race.fires.push({ owner, pos, mesh, life: 3, kind });
  }

  function mesh0(geo, mat, x, y, z, parent) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; }
  function spawnMine(owner, pos, pid) {
    const g = new THREE.Group();
    const S = MINE_SIZE;
    // crate glows red in pulses (see the mine loop) so it reads as a bomb from far off
    const crateMat = PB.toon(0xd03a20, { emissive: new THREE.Color(0xff2000), emissiveIntensity: 0 });
    const crate = new THREE.Mesh(new THREE.BoxGeometry(S, S, S), crateMat);
    crate.castShadow = true; g.add(crate);
    const c = document.createElement('canvas'); c.width = 64; c.height = 32;
    const x = c.getContext('2d'); x.fillStyle = '#ffd23a'; x.fillRect(0, 0, 64, 32);
    x.fillStyle = '#d03a20'; x.font = 'bold 26px sans-serif'; x.textAlign = 'center'; x.fillText('TNT', 32, 26);
    const labelMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) });
    for (let k = 0; k < 4; k++) {   // label on all four sides
      const label = new THREE.Mesh(new THREE.PlaneGeometry(S * 0.82, S * 0.41), labelMat);
      label.rotation.y = k * Math.PI / 2;
      label.position.set(Math.sin(k * Math.PI / 2) * (S / 2 + 0.01), 0, Math.cos(k * Math.PI / 2) * (S / 2 + 0.01));
      g.add(label);
    }
    // warning beacon on top and a pulsing red ring on the road
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8), PB.glow(0xff3020, 1));
    beacon.position.y = S / 2 + 0.3; g.add(beacon);
    mesh0(new THREE.CylinderGeometry(0.2, 0.26, 0.24, 10), PB.toon(0x333333), 0, S / 2 + 0.06, 0, g);
    const ring = new THREE.Mesh(new THREE.RingGeometry(S * 0.75, S * 0.95, 32), PB.glow(0xff2a10, 0.8));
    ring.rotation.x = -Math.PI / 2; ring.position.y = -S / 2 + 0.06; g.add(ring);
    const idx = race.track.nearest(pos, owner.idx);
    pos.y = race.track.heightAt(pos, idx) + S / 2;
    g.position.copy(pos);
    race.scene.add(g);
    race.mines.push({ id: pid, owner, pos, mesh: g, crateMat, beacon, ring, immune: 1.0, idx, lat: race.track.lateral(pos, idx), life: 40, t: Math.random() });
  }

  // projectile blows up: visuals everywhere, bomb splash hits whichever racers this browser simulates.
  // absorbed: it ran into a TNT crate, which takes the blast (no bomb splash, so a crate dropped behind you shields you)
  function detonate(p, absorbed) {
    if (p.dead) return;
    p.dead = true;
    explode(p.pos.clone(), absorbed ? 5 : p.type === 'bomb' ? 9 : 4, absorbed ? 0xff5020 : undefined);
    if (p.type === 'bomb' && !absorbed) {
      for (const r of race.racers) {
        if (r !== p.owner && !r.finishReported && r.pos.distanceTo(p.pos) < 9) r.takeHit('spin');
      }
    }
  }

  function explode(pos, radius, color) {
    spawnBurst(pos, color || 0xffa020, radius);
    // fireball + flying embers
    race.particles.emit(45, { pos, spread: radius * 2.2, vel: new V3(0, radius * 1.2, 0), color: c => c.setHSL(0.02 + Math.random() * 0.1, 1, 0.5 + Math.random() * 0.2),
      life: 0.7, size: [radius * 0.9, radius * 0.2], drag: 3, jitter: radius * 0.4 });
    race.particles.emit(25, { pos, spread: radius * 4, vel: new V3(0, radius * 2, 0), color: 0xffe080, life: 1.0, size: [0.5, 0.1], grav: -25, drag: 0.5 });
    if (race.player.pos.distanceTo(pos) < 120) { audio.sfx('boom', heard(pos)); race.shake = Math.max(race.shake, 0.4 * (1 - race.player.pos.distanceTo(pos) / 120)); }
  }

  function spawnBurst(pos, color, size) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), PB.glow(color, 0.9));
    m.position.copy(pos);
    race.scene.add(m);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.15, 6, 32), PB.glow(0xffffff, 0.9));
    ring.position.copy(pos); ring.rotation.x = Math.PI / 2;
    race.scene.add(ring);
    race.effects.push({ m, ring, t: 0, dur: 0.55, size });
  }

  function updateWorldObjects(dt) {
    const track = race.track, N = track.N;
    updateEmp(dt);
    // item boxes
    for (const b of race.boxes) {
      if (!b.active) {
        b.timer -= dt;
        if (b.timer <= 0) { b.active = true; b.mesh.visible = true; b.mesh.scale.setScalar(0.1); }
        continue;
      }
      b.mesh.rotation.y += dt * 1.5; b.mesh.rotation.x += dt * 0.7;
      b.mesh.position.y = b.baseY + Math.sin(race.time * 3 + b.phase) * 0.35;
      b.mesh.scale.setScalar(Math.min(1, b.mesh.scale.x + dt * 3));
      for (const r of race.racers) {
        if (r.falling || r.finishReported) continue;
        if (Math.abs(r.pos.x - b.mesh.position.x) < 2.8 && Math.abs(r.pos.z - b.mesh.position.z) < 2.8) {
          b.active = false; b.mesh.visible = false; b.timer = 2.5;
          r.giveItemBox();
          if (near(r)) {
            spawnBurst(b.mesh.position.clone(), 0xffd23a, 1.6);
            race.particles.emit(28, { pos: b.mesh.position, spread: 10, vel: new V3(0, 4, 0), color: c => c.setHSL(Math.random(), 1, 0.65),
              life: 0.7, size: [0.8, 0.1], drag: 2.5 });
          }
          break;
        }
      }
    }
    // boost pads
    for (const p of track.pads) {
      for (const r of race.racers) {
        if (!r.auth || r.falling) continue;
        const d = (r.idx - p.idx + N) % N;   // samples are 2.5 apart: the 12-long pad spans about +-2.4 samples
        if ((d <= 2 || d >= N - 2) && Math.abs(track.lateral(r.pos, r.idx) - p.lat) < p.half + 0.4 && r.spin <= 0) {
          r.padBoost();
          r.turbo = Math.max(r.turbo, 1.0);
        }
      }
    }
    // projectiles
    for (const p of race.projectiles) {
      if (p.dead) continue;   // A peer already reported the impact before this frame.
      p.age += dt; p.life -= dt;
      p.idx = track.nearest(p.pos, p.idx);
      const s = track.samples[(p.idx + 8) % N];
      let aim;
      if (p.target && (p.target.finishReported || veiled(p.target))) p.target = null;   // fly on down the track
      if (p.type === 'missile' && p.target && p.target.pos.distanceTo(p.pos) < 45) aim = p.target.pos;
      else {
        const lat = p.type === 'missile' && p.target ? clamp(track.lateral(p.target.pos, p.target.idx), -track.W, track.W) : p.lat;
        aim = s.p.clone().addScaledVector(s.n, lat);
      }
      const desired = Math.atan2(aim.x - p.pos.x, aim.z - p.pos.z);
      p.heading += clamp(wrapAngle(desired - p.heading), -3.5 * dt, 3.5 * dt);
      p.pos.x += Math.sin(p.heading) * p.speed * dt;
      p.pos.z += Math.cos(p.heading) * p.speed * dt;
      const gy = track.heightAt(p.pos, p.idx) + (p.type === 'missile' ? 1.4 : 1.0 + Math.abs(Math.sin(p.age * 7)) * 1.2);
      p.pos.y += (gy - p.pos.y) * Math.min(1, 15 * dt);
      p.mesh.position.copy(p.pos);
      p.mesh.rotation.y = p.heading;
      if (p.type === 'bomb') { p.mesh.rotation.x += dt * 12; p.speed = Math.max(130, p.speed - 10 * dt); }
      const back = p.pos.clone().add(new V3(-Math.sin(p.heading) * 1.6, 0, -Math.cos(p.heading) * 1.6));
      p.trail.update(true, back, new V3(Math.cos(p.heading), 0, -Math.sin(p.heading)), 0.35, c => c.setHex(0xff9a40), race.time);
      // collisions: only against racers this browser simulates; it then tells everyone where the shot blew up
      if (p.life <= 0 || Math.abs(track.lateral(p.pos, p.idx)) > track.W + 1) { detonate(p); continue; }
      // a TNT crate in the way stops missiles and thrown bombs: both blow up together. Decided by the shooter's browser.
      if (p.owner.auth) {
        const hitR = MINE_HIT + (p.type === 'bomb' ? 0.7 : 0.3);
        const m = race.mines.find(m => !m.dead && m.owner !== p.owner && Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) < hitR && Math.abs(m.pos.y - p.pos.y) < 3.5);
        if (m) {
          m.dead = true; detonate(p, true);
          netEvent({ e: 'boom', pid: p.id, x: p.pos.x, y: p.pos.y, z: p.pos.z, ab: 1 });
          netEvent({ e: 'mine', pid: m.id });
          if (p.owner.isPlayer || m.owner.isPlayer) bigMsg(m.owner.isPlayer ? '🧨 TNT กันไว้ได้!' : '🧨 ชน TNT!', true);
          continue;
        }
      }
      for (const r of race.racers) {
        if (!r.auth || r === p.owner || r.finishReported) continue;
        if (r.pos.distanceTo(p.pos) < (p.type === 'missile' ? 3 : 4.2)) {
          if (p.type === 'missile') r.takeHit('spin');
          detonate(p);
          netEvent({ e: 'boom', pid: p.id, x: p.pos.x, y: p.pos.y, z: p.pos.z });
          break;
        }
      }
    }
    race.projectiles = race.projectiles.filter(p => {
      if (p.dead) { race.scene.remove(p.mesh); race.scene.remove(p.trail.mesh); PB.disposeTree(p.mesh); PB.disposeTree(p.trail.mesh); }
      return !p.dead;
    });
    // Flame/Ice Road patches: flicker, then shrink away; affect grounded racers (not the owner) that this browser simulates
    for (const f of race.fires) {
      f.life -= dt;
      if (f.life <= 0) { f.dead = true; race.scene.remove(f.mesh); continue; }
      const ice = f.kind === 'ice';
      f.mesh.scale.setScalar(Math.min(1, f.life / 0.5) * (ice ? 1 : 0.9 + Math.sin(race.time * 20 + f.pos.x) * 0.1));
      if (ice && f.mesh.position.distanceTo(camera.position) < 120 && Math.random() < 0.3) {
        race.particles.emit(1, { pos: f.pos, spread: 1, vel: new V3(0, 2, 0), color: 0xeaffff, life: 0.6, size: [0.6, 0.1], drag: 1, jitter: 5 });
      } else if (!ice && f.mesh.position.distanceTo(camera.position) < 120 && Math.random() < 0.5) {
        race.particles.emit(1, { pos: f.pos, spread: 1.5, vel: new V3(0, 6, 0), color: c => c.setHSL(0.03 + Math.random() * 0.08, 1, 0.55),
          life: 0.5, size: [1.6, 0.3], drag: 1, jitter: 4 });
      }
      for (const r of race.racers) {
        if (!r.auth || r === f.owner || r.air || r.finishReported) continue;
        const dx = r.pos.x - f.pos.x, dz = r.pos.z - f.pos.z;
        if (dx * dx + dz * dz < 3.2 * 3.2 && Math.abs(r.pos.y - f.pos.y) < 2) { if (ice) r.applyIce(); else r.applyBurn(); }
      }
    }
    race.fires = race.fires.filter(f => !f.dead);
    // Storm Wind shoves everyone close by; Mega Thruster knocks aside whoever it touches
    for (const o of race.racers) {
      if (o.stage !== 4 || o.finishReported || (o.def.ult !== 'storm' && o.def.ult !== 'thruster')) continue;
      for (const r of race.racers) {
        if (r === o || !r.auth || r.finishReported) continue;
        const d = r.pos.distanceTo(o.pos);
        if (o.def.ult === 'storm' && d < 12) r.knock(o, 2.2);
        else if (o.def.ult === 'thruster' && d < 3.6) r.knock(o, 5);
      }
    }
    for (const b of race.bolts) {
      b.t += dt;
      const f = Math.max(0, 1 - b.t / b.life) * (Math.random() < 0.3 ? 0.35 : 1);   // fade with a flicker
      b.mats[0].opacity = f; b.mats[1].opacity = f * 0.45;
      if (b.t > b.life) { b.dead = true; race.scene.remove(b.obj); b.mats.forEach(m => m.dispose()); }
    }
    race.bolts = race.bolts.filter(b => !b.dead);
    // mines
    for (const m of race.mines) {
      if (m.dead) continue;   // A projectile or a remote detonation can precede cleanup.
      m.immune -= dt; m.life -= dt; m.t += dt;
      m.mesh.rotation.y += dt;
      // warning blink: beacon flashes, crate glows red and the ring pulses out, about twice a second
      const on = (m.t * 2.2) % 1 < 0.5, f = (m.t * 2.2) % 1;
      m.beacon.visible = on;
      m.crateMat.emissiveIntensity = on ? 0.55 : 0;
      m.ring.scale.setScalar(1 + f * 0.5); m.ring.material.opacity = 0.8 * (1 - f);
      for (const r of race.racers) {
        if (!r.auth || r.finished || (r === m.owner && m.immune > 0) || veiled(r)) continue;
        if (r.pos.distanceTo(m.pos) < MINE_HIT) {
          r.takeHit('spin'); m.dead = true; explode(m.pos.clone(), 6, 0xff5020);
          netEvent({ e: 'mine', pid: m.id });
          break;
        }
      }
      if (m.life <= 0) m.dead = true;
    }
    race.mines = race.mines.filter(m => { if (m.dead) { race.scene.remove(m.mesh); PB.disposeTree(m.mesh); } return !m.dead; });
    // effects
    for (const e of race.effects) {
      e.t += dt;
      const k = e.t / e.dur;
      e.m.scale.setScalar(e.size * (0.3 + k));
      e.m.material.opacity = 0.9 * (1 - k);
      e.ring.scale.setScalar(e.size * (0.5 + k * 1.6));
      e.ring.material.opacity = 0.9 * (1 - k);
      if (k >= 1) { e.dead = true; race.scene.remove(e.m); race.scene.remove(e.ring); PB.disposeTree(e.m); PB.disposeTree(e.ring); }
    }
    race.effects = race.effects.filter(e => !e.dead);

    // racer vs racer bumps
    const rs = race.racers;
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      if (a.finishReported || b.finishReported) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d2 = dx * dx + dz * dz;
      if (d2 < 2.6 * 2.6 && d2 > 0.0001 && Math.abs(a.pos.y - b.pos.y) < 2) {
        const d = Math.sqrt(d2), push = (2.6 - d) / 2;
        const nx = dx / d, nz = dz / d;
        // only move racers simulated here; remote ones get corrected by their owner's next update
        const wa = !a.auth ? 0 : b.stage > a.stage ? 1.6 : 1, wb = !b.auth ? 0 : a.stage > b.stage ? 1.6 : 1;
        a.pos.x -= nx * push * wa; a.pos.z -= nz * push * wa;
        b.pos.x += nx * push * wb; b.pos.z += nz * push * wb;
        // both riders are thrown toward the contact, once per knock and not all the while they rub along
        const power = clamp(0.3 + Math.abs(a.speed - b.speed) / 60, 0.3, 0.8);
        if (race.time - (a.bumpAt || 0) > 0.4) a.bumped(power, nx, nz);
        if (race.time - (b.bumpAt || 0) > 0.4) b.bumped(power, -nx, -nz);
        a.bumpAt = b.bumpAt = race.time;
        const me = a.isPlayer ? a : b.isPlayer ? b : null;
        if (me && race.time - (race.lastBump || 0) > 0.3) { audio.sfx('bump', { vol: 0.5 + 0.6 * power, pan: heard((me === a ? b : a).pos).pan }); race.lastBump = race.time; }
      }
    }
  }

  // ---------------- race lifecycle ----------------
  // grid: optional online starting grid from the server [{id, name, char, bot}], front row first
  function startRace(grid, opts) {
    opts = opts || {};
    audio.init();
    endRace();
    show(null);
    if (document.activeElement) document.activeElement.blur(); // Space must not re-click the menu button
    $('hud').classList.remove('hidden');
    state.screen = 'race';
    const scene = new THREE.Scene();
    const tdef = opts.boss ? PB.BOSS_TRACK : PB.TRACKS[opts.tutorial ? 0 : state.trackIdx];   // the tutorial always runs on Coral Cove
    const track = PB.buildTrack(tdef, scene);
    race = { id: PB.newId(), scene, track, racers: [], boxes: [], projectiles: [], mines: [], effects: [], fires: [], bolts: [], time: 0, phase: 'countdown', cd: GRID_CD, stats: {},
      shake: 0, flash: 0, paused: false, standingsT: 0, finishT: 0, camPos: null, camLook: null,
      online: !!grid && PB.net.connected(), pidSeq: 0, netT: 0, start: { state: 'wait' }, laps: opts.boss ? 1 : opts.tutorial ? 999 : LAPS, bossMode: !!opts.boss, tutorial: !!opts.tutorial };
    document.body.classList.toggle('boss-mode', !!opts.boss);
    race.particles = new PB.fx.Particles(scene, Q.particles);
    scene.add(camera);                       // speed lines ride on the camera
    race.lines = new PB.fx.SpeedLines(camera, Q.speedLines);
    const th = track.theme;
    post.bloom.strength = th.bloom[0]; post.bloom.radius = th.bloom[1]; post.bloom.threshold = th.bloom[2];
    post.u.uSat.value = th.grade.sat; post.u.uContrast.value = th.grade.contrast;

    // grid: 4 rows x 2. Solo: 7 random bots and the player starts at the back
    if (!grid && (opts.boss || opts.tutorial)) {   // boss stage: just you (and the fish); the tutorial: just you
      grid = [{ id: 'me', name: myName(), char: PB.CHARACTERS[state.charIdx].id, skin: PB.shop.skin, bot: false, local: true }];
    }
    if (!grid) {
      const others = PB.CHARACTERS.filter((c, i) => i !== state.charIdx).sort(() => Math.random() - 0.5).slice(0, 7);
      grid = others.map((c, i) => ({ id: 'bot' + i, char: c.id, skin: PB.shop.botSkin(), outfit: PB.shop.botOutfit(c.id), bot: true }));
      grid.push({ id: 'me', name: myName(), char: PB.CHARACTERS[state.charIdx].id, skin: PB.shop.skin, bot: false, local: true });
    }
    const myId = race.online ? PB.net.id : 'me';
    grid.forEach((g, i) => {
      const ch = PB.CHARACTERS.find(c => c.id === g.char) || PB.CHARACTERS[0];
      const row = Math.floor(i / 2), col = i % 2;
      const idx = track.N - 4 - row * 5;
      const lat = opts.boss || opts.tutorial ? 0 : (col ? -1 : 1) * track.W * 0.4 + (row % 2 ? 1.5 : -1.5);
      const mine = g.id === myId;
      // stat tuning: offline our own racer uses the saved tuning; online every racer uses the server's verdict
      // (g.tune: checked against the rules, always null in Ranked), so a tuning the server refused never races
      const stats = race.online ? (g.tune || ch.stats) : mine ? tunedStats(ch) : ch.stats;
      // our own mastery comes from our save; other players' level and choice come from the server
      const ml = mine ? PB.pass.mastery(ch.id).level : g.ml || 0, mf = mine ? flameOn(ch.id) : !!g.mf;
      const def = Object.assign({}, dressAs(ch, g.skin, ml, mf, mine ? PB.shop.outfit(ch.id) : g.outfit), { stats: Object.assign({}, stats) });
      const r = new Racer(def, mine, track, idx, lat, scene, state.diff,
        { ctrl: mine ? 'local' : g.bot ? 'bot' : 'remote', netId: g.id, look: RULES.masteryLook(ch.id, ml), name: (g.tier ? g.tier + ' ' : '') + (g.name || def.name) });
      r.lap = 0;
      race.racers.push(r);
    });
    race.player = race.racers.find(r => r.isPlayer);
    // Observe: nobody here is ours. race.player is then the racer being watched: the camera, HUD and sound follow it
    race.watch = race.online && !race.player;
    if (race.watch) race.player = race.racers.find(r => r.ctrl === 'remote') || race.racers[0];
    else race.player.gauge = 50;
    ultArt(race.player.def);   // the player's cut-in picture, fetched now so it shows at once
    document.body.classList.toggle('watching', race.watch);
    $('watch-bar').classList.toggle('hidden', !race.watch);
    if (race.watch) startWatching(opts.elapsed);
    if (opts.boss) setupBoss();

    // item boxes (none when items are switched off; the Boss Stage always has its shields and turbos)
    race.items = !!opts.boss || !!opts.tutorial || state.items !== false;
    document.querySelector('.hud-item').classList.toggle('hidden', !race.items);
    document.querySelector('.t-item').classList.toggle('hidden', !race.items);
    const mat = itemBoxMaterial();
    if (race.items) for (const spot of track.boxSpots) {
      const s = track.samples[spot.idx];
      const m = new THREE.Mesh(boxGeo, mat);
      m.position.copy(s.p).addScaledVector(s.n, spot.lat);
      const baseY = s.p.y + 1.8; m.position.y = baseY;
      scene.add(m);
      race.boxes.push({ mesh: m, baseY, active: true, timer: 0, phase: Math.random() * 6 });
    }

    // minimap base image
    const mm = $('minimap');
    race.mapBase = document.createElement('canvas'); race.mapBase.width = mm.width; race.mapBase.height = mm.height;
    race.mapFn = drawPath(race.mapBase.getContext('2d'), track.samples.map(s => s.p), mm.width, mm.height, 16,
      'rgba(255,255,255,0.85)', 5);

    buildStandingsList();
    audio.startEngine();
    if ((tdef.hazards && tdef.hazards.length) || tdef.weather) race.hz = PB.hazards.create(tdef, { race, track, scene, camera, audio, diff: state.diff, spawnFire, explode, spawnBurst, makeBolt, bigMsg });
    snapCamera();
    if (opts.boss) bigMsg('หนีให้ถึง GOAL!', true); else bigMsg('', false);
    if (opts.tutorial) tutorialStart();
    if (!race.online) metric('race_start', { mode: opts.boss ? 'boss' : opts.tutorial ? 'tutorial' : 'solo', track: tdef.id, ai: !!tdef.ai, char: race.player.def.id });
  }

  function endRace() {
    if (!race) return;
    $('start-tip').classList.add('hidden');
    $('tut').classList.add('hidden'); $('tut-done').classList.add('hidden'); tut.i = -1;
    // a cut-in still playing belongs to this race: stop it, or it replays when the HUD shows again
    stopUltArt(); hudCache.artId = null;
    document.body.classList.remove('boss-mode', 'watching');
    $('watch-bar').classList.add('hidden');
    audio.stopEngine();
    if (race.hz) { race.hz.dispose(); race.hz = null; }
    race.lines.dispose();
    for (const r of race.racers) clearEmp(r);
    race.scene.remove(camera);
    race.scene.traverse(o => { if (o.geometry && o.geometry !== boxGeo) o.geometry.dispose(); });
    PB.freeTextures(race.scene);
    post.u.uSpeed.value = 0; post.u.uFast.value = 0; post.u.uChroma.value = 0; post.u.uTintAmt.value = 0;
    PB.disposeTree(race.track.group);
    race = null;
  }

  // online races can't freeze: the menu just overlays while the race keeps running
  function togglePause(force) {
    if (!race || race.phase === 'done') return;
    const next = force == null ? !race.paused : force;
    // Discard taps queued since the last paused frame. Held controls still apply on resume.
    if (race.paused && !next) pressed.clear();
    race.paused = next;
    $('scr-pause').classList.toggle('show', race.paused);
    $('btn-restart').classList.toggle('hidden', race.online);
    if (audio.ctx && !race.online) race.paused ? audio.ctx.suspend() : audio.ctx.resume();
  }

  // ---------------- Observe: watching an online race ----------------
  const leadingHuman = () => race.racers.filter(r => r.ctrl === 'remote' && !r.finished).sort((a, b) => b.progressTotal() - a.progressTotal())[0];
  const WATCH_QUIET = 30;   // seconds without a word from a player before the watchers stop waiting for them
  // elapsed: seconds since GO when the race was already on (negative while it still counts down); undefined from the grid
  function startWatching(elapsed) {
    race.start.state = 'done';   // no perfect start to press for
    race.watchFrom = 0;
    if (Number.isFinite(elapsed)) {
      race.late = true;
      if (elapsed < 0) race.cd = Math.min(GRID_CD, GO_AT - elapsed);
      else { race.phase = 'race'; race.time = race.watchFrom = elapsed; race.track.startLights.forEach(l => l.material.color.setHex(0x30ff50)); }
    }
    endAsked = 0;
    showWatched();
  }
  let endAsked = 0;   // the host ends the race for everyone, so that button wants a second tap
  function showWatched() {
    $('watch-name').textContent = race.player.name;
    $('watch-exit').textContent = !PB.net.isHost() ? 'ออกจากการดู' : endAsked > performance.now() ? 'แตะอีกครั้งเพื่อจบ' : 'จบการแข่ง (ทุกคน)';
  }
  function watchRacer(r) {
    if (!race || !race.watch || !r || r === race.player) return;
    race.player = r;
    race.standingsT = 0;
    snapCamera();
    showWatched();
  }
  function watchNext(step) {
    if (!race || !race.watch) return;
    const list = sortedRacers(), n = list.length;
    watchRacer(list[(list.indexOf(race.player) + step + n) % n]);
    audio.sfx('select');
  }
  // over once every real racer has finished or gone quiet; a race of bots only, once they all have
  function updateWatching() {
    if (hit('ArrowLeft', 'KeyA')) watchNext(-1);
    if (hit('ArrowRight', 'KeyD')) watchNext(1);
    if (race.phase !== 'race') return;
    const humans = race.racers.filter(r => r.ctrl === 'remote'), now = performance.now();
    const quiet = r => (r.net ? (now - r.net.at) / 1000 : race.time - race.watchFrom) > WATCH_QUIET;
    if (!(humans.length ? humans.every(r => r.finished || quiet(r)) : race.racers.every(r => r.finished))) return;
    const first = race.racers.filter(r => r.finished).sort((a, b) => a.finishTime - b.finishTime)[0];
    if (first) { watchRacer(first); audio.sfx('finish'); bigMsg(`🏆 ${first.name} ชนะ!`, true); }
    race.phase = 'finished'; race.finishT = 4;
  }
  function onPlayerFinish() {
    if (race.bossMode && race.boss.over) return;
    if (race.bossMode) { audio.sfx('finish'); bigMsg('GOAL! 🏁', true); race.phase = 'finished'; race.finishT = 3; return; }
    audio.sfx('finish');
    const p = race.player;
    p.place = race.racers.filter(r => r.finished).length;
    metric('race_finish', { mode: race.ranked ? 'ranked' : race.online ? 'online' : 'solo', place: p.place, secs: Math.round(race.time) });
    // online: this race's stats for the daily missions; sent before the finish report, which the server pays out on
    if (race.online) PB.net.send({ t: 'stats', stats: race.stats });
    bigMsg(p.place === 1 ? 'WINNER! 🏆' : 'FINISH!', true);
    race.phase = 'finished';
    race.finishT = 3.5;
  }

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function showResults() {
    race.phase = 'done';
    const p = race.player;
    if (race.bossMode) { showBossResults(); return; }
    if (race.watch) {   // a watcher earns nothing: just the table
      $('res-title').textContent = '🏁 ผลการแข่งขัน';
      renderResults();
      $('res-pass').innerHTML = ''; $('res-coins').innerHTML = '<span>👁 คุณดูการแข่งรอบนี้ ผู้ชมไม่ได้รับเหรียญหรือ XP</span>';
      $('btn-again').textContent = PB.net.isHost() ? 'กลับล็อบบี้ (ทุกคน)' : 'กลับล็อบบี้';
      $('btn-tracks').classList.add('hidden'); $('btn-chars').classList.add('hidden');
      renderRankedResult();
      $('scr-results').classList.add('show');
      audio.stopEngine();
      return;
    }
    $('res-title').textContent = p.place === 1 ? '🏆 ชนะเลิศ! 🏆' : `จบอันดับที่ ${p.place}`;
    renderResults();
    const online = race.online;
    $('res-pass').innerHTML = '';
    if (!signedIn()) {
      // guest: coins and Pass XP are kept in this browser
      const coins = PB.shop.guestReward(p.place, state.diff, online);
      const ps = PB.pass.guestRecordRace({ place: p.place, online, stats: race.stats, char: p.def.id });
      renderReward({ coins, xp: ps.xp, passCoins: ps.coins, completed: ps.completed, tierBefore: ps.tierBefore, tierAfter: ps.tierAfter, mastery: ps.mastery });
    } else if (race.reward || race.flagged) renderReward(race.flagged ? null : race.reward);
    // signed in: the server pays out (it limits how fast and how much, see economy.js). Online it does so by itself
    // once it has watched this player finish (net 'reward' / 'flagged'), so it is only asked if that doesn't come
    else claimReward({ place: p.place, diff: state.diff, stats: race.stats, char: p.def.id, delay: online ? 12000 : 0 });
    $('btn-again').textContent = race.ranked ? 'Ranked อีกรอบ' : online ? (PB.net.isHost() ? 'กลับล็อบบี้ (ทุกคน)' : 'กลับล็อบบี้') : 'แข่งอีกครั้ง';
    $('btn-tracks').classList.toggle('hidden', online || !!race.ranked);
    $('btn-chars').classList.toggle('hidden', online || !!race.ranked);
    renderRankedResult();
    $('scr-results').classList.add('show');
    audio.stopEngine();
  }
  // signed in, even if the account's save couldn't be loaded: the reward belongs to the account, not to the guest save
  const signedIn = () => PB.shop.signedIn || !!PB.account.user;
  // asks the server for this race's reward; until it answers the result is kept in the browser and sent again (js/econ.js)
  function claimReward(result) {
    const r = race, say = t => { if (race === r) $('res-coins').innerHTML = `<span>${t}</span>`; };
    say('กำลังบันทึกรางวัล...');
    PB.econ.soloRace(Object.assign({ id: r.id, kept: queued => say(queued ? 'เซิร์ฟเวอร์เพิ่งจ่ายรางวัลรอบก่อน รอบนี้เข้าคิวไว้แล้ว จะได้รับเองในอีกสักครู่'
      : 'ยังต่อเซิร์ฟเวอร์ไม่ได้ เก็บผลรอบนี้ไว้ในเครื่องแล้ว ต่อเน็ตได้เมื่อไรจะรับรางวัลให้เอง (ภายใน 7 วัน)') }, result))
      .then(rw => { if (race !== r) PB.econ.late(rw); else if (!r.reward) { r.reward = rw; renderReward(rw); } })
      .catch(e => { if (!r.flagged) { console.warn('[race] reward', e.message); say('รอบนี้ไม่ได้รับรางวัล'); } });
  }
  // what a race paid: { coins, xp, passCoins, completed, tierBefore, tierAfter, capped }; null when the server refused it
  function renderReward(rw) {
    if (!rw) {
      $('res-coins').innerHTML = `<span>${race && race.flagged ? '⚠️ เซิร์ฟเวอร์ตรวจพบข้อมูลการแข่งผิดปกติ รอบนี้ไม่ได้รับรางวัล' : 'รอบนี้ไม่ได้รับรางวัล'}</span>`;
      return;
    }
    $('res-coins').innerHTML = `ได้รับ <b>🪙 +${(rw.coins + (rw.passCoins || 0)).toLocaleString()}</b>` + (rw.xp ? ` <b class="xp">+${rw.xp} XP</b>` : '') +
      ` <span>รวม 🪙 ${PB.shop.coins.toLocaleString()}</span>` + (rw.capped ? ' <span>(ถึงเพดานเหรียญจากการแข่งของวันนี้แล้ว)</span>' : '');
    $('res-pass').innerHTML = (rw.tierAfter > rw.tierBefore ? `<div class="tier-up">🎟️ Season Pass ขึ้น TIER ${rw.tierAfter}!${PB.pass.pending() ? ' ไปรับรางวัลได้เลย' : ''}</div>` : '') +
      (rw.completed || []).map(t => `<div>✅ ภารกิจสำเร็จ: ${t}</div>`).join('') + masteryResult(rw.mastery);
    updatePassBadge();
  }
  // the character's mastery after a race: XP earned, how far to the next level, and what a new level unlocked
  function masteryResult(m) {
    const c = m && PB.CHARACTERS.find(x => x.id === m.char);
    if (!c) return '';
    const now = PB.pass.mastery(m.char);
    if (m.after > m.before) {
      const got = [];
      for (let l = m.before + 1; l <= m.after; l++) got.push(masteryRewardText(m.char, l));
      return `<div class="tier-up">🎖️ ความชำนาญ ${c.name} ขึ้น Lv.${m.after}! ปลดล็อก ${got.join(' + ')}</div>`;
    }
    return now.need ? `<div>🎖️ ความชำนาญ ${c.name} +${m.xp} • Lv.${now.level} (${now.into.toLocaleString()}/${now.need.toLocaleString()})</div>` : '';
  }
  // online the table keeps filling in as other players cross the line
  function renderResults() {
    $('res-body').innerHTML = sortedRacers().map((r, i) => `<tr class="${r.isPlayer ? 'me' : ''}"><td>${i + 1}</td>` +
      `<td>${esc(r.name)}${r.isPlayer ? ' (คุณ)' : r.ctrl === 'remote' ? ' 🌐' : ''}</td>` +
      `<td>${r.finished ? fmtTime(r.finishTime) : '--:--.--'}</td></tr>`).join('');
  }

  function sortedRacers() {
    return race.racers.slice().sort((a, b) => b.progressTotal() - a.progressTotal());
  }


  // ---------------- tutorial: a practice run on Coral Cove, one skill at a time, each finished by doing it ----------------
  // need: seconds of doing it (check returns dt while it's being done) or a count of a race stat (count). enter: set up
  // the step (a full Booster gauge, a full ultimate). The run has no bots and no finish, and pays nothing.
  const TUT_KEY = 'pb-tutorial-done';
  const TUT = [
    { title: 'เร่งความเร็ว', need: 2, check: (p, dt) => (p.speed > 40 ? dt : 0),
      keys: 'กด <b>W</b> หรือ <b>↑</b> ค้างไว้ เพื่อพุ่งไปข้างหน้า', touch: 'กดปุ่ม <b>เร่ง</b> ค้างไว้ เพื่อพุ่งไปข้างหน้า' },
    { title: 'เลี้ยว', need: 1.5, check: (p, dt) => (Math.abs(p.input.steer) > 0.3 && p.speed > 15 ? dt : 0),
      keys: 'กด <b>A / D</b> หรือ <b>← →</b> เลี้ยวตามโค้ง', touch: '<b>ลากนิ้วซ้าย</b> ไปทางซ้าย-ขวา เพื่อเลี้ยวตามโค้ง' },
    { title: 'ดริฟต์รับเทอร์โบ', need: 2, count: 'drift',
      keys: 'ตอนเลี้ยว กด <b>Space</b> ค้างให้บอร์ดไถลข้าง แล้ว<b>ปล่อย</b> = ได้เทอร์โบ 🔥 (ทำ 2 ครั้ง)',
      touch: 'ตอนเลี้ยว กดปุ่ม <b>ดริฟต์</b> ค้างให้บอร์ดไถลข้าง แล้ว<b>ปล่อย</b> = ได้เทอร์โบ 🔥 (ทำ 2 ครั้ง)' },
    // Lv.3 counts however it was reached (a boost pad also jumps straight to Lv.3)
    { title: 'BOOSTER 3 จังหวะ', need: 1, check: p => (p.stage >= 3 ? 1 : 0), enter: p => { p.gauge = 100; },
      keys: 'เกจ BOOSTER เต็มแล้ว! กด <b>Shift</b> ครั้งเดียว แล้วรอแรงขึ้นเอง Lv.1 → Lv.2 → <b>Lv.3</b>',
      touch: 'เกจ BOOSTER เต็มแล้ว! กดปุ่ม <b>BOOST</b> ครั้งเดียว แล้วรอแรงขึ้นเอง Lv.1 → Lv.2 → <b>Lv.3</b>' },
    { title: 'ไอเท็ม', need: 1, count: 'items',
      keys: 'วิ่งชน<b>กล่องไอเท็ม</b> 🎁 บนถนน แล้วกด <b>E</b> เพื่อใช้ (จรวด ระเบิด โล่ ...)',
      touch: 'วิ่งชน<b>กล่องไอเท็ม</b> 🎁 บนถนน แล้วกดปุ่ม <b>ไอเทม</b> เพื่อใช้ (จรวด ระเบิด โล่ ...)' },
    { title: '★ ท่าไม้ตาย', need: 1, check: p => (p.stage === 4 ? 1 : 0), enter: p => { p.gauge = 100; p.ult = 100; }, skip: p => !p.def.ult,
      keys: 'เกจ BOOSTER และเกจ ★ เต็มทั้งคู่ → กด <b>Shift</b> ผ่าน Lv.3 ไปให้ได้ จะปล่อย <b>{ult}</b>!',
      touch: 'เกจ BOOSTER และเกจ ★ เต็มทั้งคู่ → กดปุ่ม <b>BOOST</b> ผ่าน Lv.3 ไปให้ได้ จะปล่อย <b>{ult}</b>!' },
  ];
  const tut = { i: -1, prog: 0, base: 0, okT: 0, skipped: false };
  function tutorialStart() {
    metric('tut_start');
    tut.i = -1; tut.skipped = false;
    $('tut-done').classList.add('hidden');
    $('tut').classList.remove('hidden');
    tutNext();
  }
  function tutNext() {
    const p = race.player;
    do tut.i++; while (tut.i < TUT.length && TUT[tut.i].skip && TUT[tut.i].skip(p));
    if (tut.i >= TUT.length) { tutFinish(); return; }
    const s = TUT[tut.i];
    tut.prog = 0; tut.okT = 0; tut.base = s.count ? race.stats[s.count] || 0 : 0;
    if (s.enter) s.enter(p);
    const ult = p.def.ult && ULTS[p.def.ult] ? ULTS[p.def.ult].name : '';
    $('tut').classList.remove('ok');
    $('tut-step').textContent = `${tut.i + 1}/${TUT.length}`;
    $('tut-title').textContent = s.title;
    $('tut-text').innerHTML = (vin.touch ? s.touch : s.keys).replace('{ult}', esc(ult));
    $('tut-bar').style.width = '0%';
  }
  function updateTutorial(dt) {
    if (tut.i < 0 || tut.i >= TUT.length || race.phase === 'countdown') return;
    const s = TUT[tut.i], p = race.player;
    if (tut.okT > 0) { tut.okT -= dt; if (tut.okT <= 0) tutNext(); return; }
    if (s.count) tut.prog = (race.stats[s.count] || 0) - tut.base;
    else tut.prog += s.check(p, dt);
    if (s.enter && p.stage === 0 && p.gauge < 100) s.enter(p);   // used it up without finishing the step: try again
    $('tut-bar').style.width = Math.min(100, (tut.prog / s.need) * 100) + '%';
    if (tut.prog >= s.need) {
      tut.okT = 1.4;
      $('tut').classList.add('ok');
      $('tut-text').innerHTML = '✅ เยี่ยมมาก!';
      audio.sfx('lap');
    }
  }
  function tutFinish() {
    $('tut').classList.add('hidden');
    $('tut-done').classList.remove('hidden');
    store.set(TUT_KEY, '1');
    markTutorialButton();
    metric('tut_done');
    // the reward: once, and only for doing every step (a skipped step, or skipping the tutorial, pays nothing)
    const el = $('tut-reward');
    el.classList.remove('hidden');
    if (tut.skipped) { el.textContent = 'ข้ามบางขั้น จึงไม่ได้รับรางวัลบทสอน • ทำครบทุกขั้นเพื่อรับรางวัล'; el.className = 'tut-reward none'; return; }
    el.textContent = 'กำลังรับรางวัล...'; el.className = 'tut-reward';
    PB.profile.claimTutorial(() => { el.textContent = 'ยังต่อเซิร์ฟเวอร์ไม่ได้ ต่อเน็ตได้เมื่อไรจะรับรางวัลบทสอนให้เอง'; }).then(r => {
      el.innerHTML = r ? `🎁 รางวัลบทสอน: <b>🪙 +${r.coins}</b> และ <b>+${r.xp} XP</b>` : 'รับรางวัลบทสอนไปแล้ว';
      if (!r) el.className = 'tut-reward none';
      if (PB.profile.current && r) PB.profile.current.tutorialRewarded = true;
    });
  }
  // new players see the tutorial button pulse until they have finished it once
  function markTutorialButton() { $('btn-tutorial').classList.toggle('new', store.get(TUT_KEY) !== '1'); }
  markTutorialButton();
  $('btn-tutorial').addEventListener('click', () => { audio.init(); leaveOnline(); state.mode = 'solo'; startRace(null, { tutorial: true }); });
  $('tut-skip').addEventListener('click', () => { if (race && race.tutorial && tut.okT <= 0) { audio.sfx('select'); tut.skipped = true; tutNext(); } });
  $('tut-race').addEventListener('click', () => { state.mode = 'solo'; goScreen('track'); });
  $('tut-menu').addEventListener('click', () => goScreen('title'));

  // ---------------- showcase: a scripted gameplay reel for recording a trailer (open the game with ?showcase) ----------------
  // The player's racer drives itself (race.autopilot), captions explain each part, and the AI Track Designer makes a
  // real track from a typed prompt. Record the window with OBS; nothing here is reachable without the URL flag.
  if (/[?&]showcase\b/.test(location.search)) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const css = 'position:fixed;z-index:50;pointer-events:none;font-family:Kanit,Tahoma,sans-serif;color:#F4F1FF;';
    const cap = document.createElement('div');   // caption, bottom left
    cap.style.cssText = css + 'left:4vw;bottom:9vh;max-width:70vw;padding:14px 26px;border-radius:16px;background:rgba(14,10,42,0.78);' +
      'border-left:6px solid #FF3AD0;font-size:clamp(22px,2.6vw,46px);font-weight:600;opacity:0;transition:opacity .35s, transform .35s;transform:translateY(12px);';
    const card = document.createElement('div');  // full-screen title / end card
    card.style.cssText = css + 'inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2vh;text-align:center;' +
      'background:radial-gradient(circle at 50% 45%, rgba(58,15,90,0.82), rgba(10,4,32,0.95));opacity:0;transition:opacity .6s;';
    const start = document.createElement('button');
    start.textContent = '▶ เริ่มโชว์ (เริ่มอัดหน้าจอก่อนกด)';
    start.style.cssText = 'position:fixed;z-index:60;left:50%;top:50%;transform:translate(-50%,-50%);font:600 28px Kanit,sans-serif;padding:18px 36px;border-radius:999px;border:0;background:#FFD23A;color:#10081e;cursor:pointer;';
    document.body.append(cap, card, start);
    const say = async (text, ms) => { cap.innerHTML = text; cap.style.opacity = 1; cap.style.transform = 'none'; if (ms) { await sleep(ms); hide(); } };
    const hide = () => { cap.style.opacity = 0; cap.style.transform = 'translateY(12px)'; };
    const showCard = html => { card.innerHTML = html; card.style.opacity = 1; };
    const logo = sub => `<div style="font-family:Orbitron,sans-serif;font-weight:900;font-style:italic;font-size:clamp(48px,8vw,140px);line-height:1;letter-spacing:2px">POWER <span style="color:#FF3AD0">BOOSTER</span> GP</div>` +
      `<div style="font-size:clamp(20px,2.4vw,40px);font-weight:600">${sub}</div>`;
    const ultName = c => (c.ult && ULTS[c.ult] ? ULTS[c.ult].name : '');
    // a solo race with racer i on track t: the player's racer drives itself; quick skips the countdown
    const race1 = async (i, t, quick) => {
      state.charIdx = i; state.trackIdx = t; state.diff = 2; state.items = true; state.mode = 'solo';
      startRace();
      race.autopilot = true;
      if (quick) race.cd = 1.02;
    };
    const ultNow = () => { const p = race.player; p.stage = 0; p.ult = 100; p.gauge = 100; p.startUltimate(); };

    start.addEventListener('click', async () => {
      start.remove(); audio.init(); document.body.style.cursor = 'none';
      for (const c of PB.CHARACTERS) ultArt(c);   // every cut-in ready
      // 1. title
      goScreen('title');
      showCard(logo('เกมแข่งเจ็ทเซิร์ฟนีออน ที่ AI ออกแบบสนามให้') + '<div style="font-size:clamp(16px,1.6vw,28px);opacity:.8">AI Game Accelerator 2026 • ทีม Mercurialz</div>');
      await sleep(4500); card.style.opacity = 0; await sleep(600);
      // 2. a full race start on Neon Highway: countdown, the field, drifting and boosting, an ultimate
      await race1(0, 1, false);
      await sleep(2500); say('แข่งเจ็ทเซิร์ฟ 8 คน 3 รอบ • เล่นบนเว็บและมือถือ');
      await sleep(5000); say('ดริฟต์รับเทอร์โบ • BOOSTER 3 จังหวะ • ไอเท็มโจมตีคู่แข่ง');
      await sleep(6000); say(`★ ท่าไม้ตาย Lv.4 • ${esc(PB.CHARACTERS[0].name)} — ${esc(ultName(PB.CHARACTERS[0]))}`); ultNow();
      await sleep(5000); hide();
      // 3. every racer's ultimate, each on another track
      say('★ 8 ตัวละคร 8 ท่าไม้ตาย');
      await sleep(1500);
      for (let i = 1; i < PB.CHARACTERS.length; i++) {
        const c = PB.CHARACTERS[i];
        await race1(i, i % BUILTIN_TRACKS, true);
        say(`★ ${esc(c.name)} — ${esc(ultName(c))}`);
        await sleep(1600); ultNow(); await sleep(ULT_CUTIN ? 3200 : 2600);   // with the cut-in on, its 2.6 s ends before the next racer
      }
      hide();
      // 4. the AI Track Designer: type a wish, Claude designs the track, race on it
      goScreen('track');
      say('✨ AI Track Designer: พิมพ์บอกสนามที่อยากได้');
      await sleep(1500); openAiDesigner(); await sleep(800);
      const wish = 'ด่านภูเขาไฟ โค้งหักศอกเยอะ มีกระโดดข้ามลาวา 3 จุด', box = $('ai-prompt');
      box.value = '';
      for (const ch of wish) { box.value += ch; await sleep(55); }
      await sleep(700);
      $('ai-go').click();
      say('Claude ออกแบบเส้นทาง ความสูง จุดกระโดด และธีม • เซิร์ฟเวอร์ตรวจทุกแบบก่อนใช้');
      const t0 = Date.now();
      while (!$('ai-track').classList.contains('hidden') && Date.now() - t0 < 120000) await sleep(250);
      const made = $('ai-track').classList.contains('hidden') && PB.TRACKS[state.trackIdx] && PB.TRACKS[state.trackIdx].ai;
      say(made ? `ได้สนามใหม่ “${esc(PB.TRACKS[state.trackIdx].name)}” ใน ${Math.round((Date.now() - t0) / 1000)} วินาที` : 'ใช้สนามที่ AI ออกแบบไว้ก่อนหน้า');
      if (!made) { $('ai-track').classList.add('hidden'); if (aiTracks.length) state.trackIdx = BUILTIN_TRACKS; }
      await sleep(3000);
      if (PB.TRACKS[state.trackIdx] && PB.TRACKS[state.trackIdx].ai) {
        await race1(1, state.trackIdx, false);
        await sleep(2000); say('สนามจาก AI ลงแข่งได้ทันที • สร้างได้ไม่จำกัด');
        await sleep(9000); ultNow(); await sleep(4000); hide();
      }
      // 5. end card
      showCard(logo('พิมพ์สนามที่อยากแข่ง แล้วให้ AI สร้างให้') +
        '<div style="font-size:clamp(20px,2.2vw,38px);color:#22E6FF;font-weight:600">power-booster-gp.onrender.com</div>' +
        '<div style="font-size:clamp(16px,1.6vw,28px);opacity:.8">ทีม Mercurialz • AI Game Accelerator 2026</div>');
      await sleep(6000);
      document.body.style.cursor = '';
    });
  }

  // ---------------- Boss Stage: escape the giant electric arowana ----------------
  // You auto-run along the road and only dodge left/right; the camera looks back at the chase.
  // Bubbles slow you down (and let it gain on you); touching an electric baby fish, or getting caught, is Game Over.
  const BOSS_SCALE = 1.9, BOSS_START_GAP = 40, BOSS_LANE_SPEED = 26;
  const FISH_SCALE = 2.2, FISH_HALF = 2.9;   // electric baby fish size, and half the width of its deadly lane
  const BOSS_BITE = 7.6 * BOSS_SCALE + 1, BOSS_MOUTH = 7.4 * BOSS_SCALE / 2.5;   // nose reach (units) and mouth ahead of centre (samples)
  const BOSS_DIFF = [
    { speed: 0.82, bubble: [3.4, 4.8], volley: 1, fish: [5.5, 8], warn: 1.45 },
    { speed: 0.87, bubble: [2.8, 4.2], volley: 2, fish: [4.5, 6.8], warn: 1.25 },
    { speed: 0.93, bubble: [2.2, 3.4], volley: 3, fish: [3.4, 5.2], warn: 1.05 },
  ];
  // a point on the road at fractional sample `prog` (unwrapped) and lateral offset `lat`
  function roadAt(prog, lat) {
    const tr = race.track, N = tr.N, i0 = Math.floor(prog), f = prog - i0;
    const a = tr.samples[((i0 % N) + N) % N], b = tr.samples[(((i0 + 1) % N) + N) % N];
    return { pos: a.p.clone().lerp(b.p, f).addScaledVector(a.n, lat), s: a };
  }
  function setupBoss() {
    const m = PB.buildArowana();
    m.root.scale.setScalar(BOSS_SCALE);
    race.scene.add(m.root);
    const p = race.player;
    race.boss = { m, prog: p.progress - BOSS_START_GAP / 2.5, lat: 0, speed: 0, t: 0, wake: 1.5, nextBubble: 3.5, nextFish: 6, arcT: 0,
      bubbles: [], fish: [], warns: [], over: null, startProg: p.progress };
    race.boss.nextFish = 8;   // a few seconds to get used to dodging bubbles first
    race.bossLane = 0;
    placeBoss(0);
  }
  function placeBoss(dt) {
    const B = race.boss, r = roadAt(B.prog, B.lat + Math.sin(B.t * 1.2) * 4);   // weaves across the road as it swims
    B.t += dt;
    const effort = clamp(B.speed / 120, 0, 1);
    B.m.root.position.copy(r.pos).add(new V3(0, 2.2 * BOSS_SCALE + Math.sin(B.t * 1.6) * 0.6, 0));
    B.m.root.rotation.set(Math.sin(B.t * 1.1) * 0.05, Math.atan2(r.s.flat.x, r.s.flat.z) + Math.cos(B.t * 1.2) * 0.3, Math.sin(B.t * 1.3) * 0.06);
    PB.animateArowana(B.m, B.t, effort);
  }
  function bossControl(r, dt, track) {
    const inp = r.input;
    const want = vin.steer !== null ? vin.steer : (down('KeyA', 'ArrowLeft') ? 1 : 0) - (down('KeyD', 'ArrowRight') ? 1 : 0);
    // the camera faces back at the rider, so screen-left is the rider's right (negative lateral)
    if (canControlNow() && !race.boss.over) race.bossLane = clamp(race.bossLane - want * BOSS_LANE_SPEED * dt, -track.W + 3, track.W - 3);
    const look = 8 + Math.floor(Math.abs(r.speed) * 0.1);
    const s = track.samples[(r.idx + look) % track.N];
    const tx = s.p.x + s.n.x * race.bossLane, tz = s.p.z + s.n.z * race.bossLane;
    const diff = wrapAngle(Math.atan2(tx - r.pos.x, tz - r.pos.z) - r.moveHeading);
    inp.steer = clamp(diff * 3 + wrapAngle(r.moveHeading - r.heading) * 1.5, -1, 1);
    inp.throttle = race.boss.over ? 0 : 1; inp.brake = 0; inp.drift = false;
  }
  function canControlNow() { return race.phase !== 'countdown'; }
  function bossGameOver(reason) {
    const B = race.boss;
    if (B.over || race.phase !== 'race') return;
    B.over = reason;
    const p = race.player;
    p.speed *= 0.2; p.spin = Math.max(p.spin, 1.2);
    const at = p.pos.clone().add(new V3(0, 1.5, 0));
    if (reason === 'fish') { for (let k = 0; k < 3; k++) makeBolt(at.clone().add(new V3(rand(-6, 6), 30, rand(-6, 6))), at, { core: 0.25, glow: 0.9, jitter: 2.4, life: 0.6 }); spawnBurst(at, 0x9ae8ff, 5); }
    else { explode(at, 5, 0x40ffd0); }
    audio.sfx('boom'); race.shake = 0.9; race.flash = 0.5;
    bigMsg(reason === 'fish' ? '⚡ โดนลูกปลาไฟฟ้า!' : '🐟 ถูกจับได้!', true);
    race.phase = 'finished'; race.finishT = 2.8;
  }
  // a glowing strip on the road showing the lane an electric fish is about to charge down
  function warnStripe(lat, fromProg, toProg) {
    const tr = race.track, pos = [], idx = [];
    const a = Math.floor(fromProg), b = Math.ceil(toProg);
    for (let i = a, k = 0; i <= b; i += 2, k++) {
      const r1 = roadAt(i, lat - FISH_HALF), r2 = roadAt(i, lat + FISH_HALF);
      pos.push(r1.pos.x, r1.pos.y + 0.12, r1.pos.z, r2.pos.x, r2.pos.y + 0.12, r2.pos.z);
      if (i > a) { const v = (k - 1) * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    race.scene.add(m);
    return m;
  }
  function updateBoss(dt) {
    const B = race.boss, p = race.player, tr = race.track, D = BOSS_DIFF[state.diff] || BOSS_DIFF[1];
    const plat = tr.lateral(p.pos, p.idx);
    const gap = (p.progress - B.prog) * 2.5;
    const running = race.phase === 'race' && !B.over;
    // chase: a bit slower than your normal top speed, but it closes in fast if you fall far behind
    if (race.phase === 'countdown') B.speed = 0;
    else if (B.wake > 0) { B.wake -= dt; B.speed = 0; if (B.wake <= 0) { bigMsg('⚡ ปลาตะพัดยักษ์ไล่มาแล้ว!', true); audio.sfx('boom'); race.shake = 0.5; } }
    else if (B.over || race.phase !== 'race') B.speed += (Math.abs(p.speed) * 0.6 - B.speed) * Math.min(1, 2 * dt);
    else B.speed = p.maxSpeed * D.speed + Math.max(0, gap - 50) * 1.4;
    B.prog += B.speed * dt / 2.5;
    if (B.over) B.prog = Math.min(B.prog, p.progress - (BOSS_BITE + 3) / 2.5);   // after the catch it looms right behind you, not through you
    B.lat += clamp(plat - B.lat, -7 * dt, 7 * dt);
    placeBoss(dt);
    if (running && B.wake <= 0 && gap < BOSS_BITE) bossGameOver('caught');

    // crackling arcs round the boss
    B.arcT -= dt;
    if (B.arcT <= 0 && B.m.root.position.distanceTo(camera.position) < 140) {
      B.arcT = 0.12 + Math.random() * 0.2;
      const c = B.m.root.position, j = () => new V3(rand(-3, 3), rand(-2.5, 2.5), rand(-9, 9)).multiplyScalar(BOSS_SCALE);
      makeBolt(c.clone().add(j()), c.clone().add(j()), { core: 0.08, glow: 0.35, jitter: 1, segs: 6, forks: 1, life: 0.15 });
    }

    // bubble volleys aimed at your lane
    if (running && B.wake <= 0) B.nextBubble -= dt;
    if (B.nextBubble <= 0) {
      B.nextBubble = rand(D.bubble[0], D.bubble[1]);
      const n = 1 + Math.floor(Math.random() * D.volley);
      for (let k = 0; k < n; k++) {
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(1.3, 16, 12), new THREE.MeshStandardMaterial({ color: 0xbff4ff, transparent: true, opacity: 0.45, roughness: 0.05, metalness: 0.3, emissive: 0x2a8aa0, emissiveIntensity: 0.5 }));
        race.scene.add(mesh);
        B.bubbles.push({ mesh, prog: B.prog + BOSS_MOUTH, lat: B.lat, tlat: clamp(plat + (k ? rand(-5, 5) : rand(-1.5, 1.5)), -tr.W + 2, tr.W - 2),
          speed: B.speed + 30 + k * 4, t: 0 });
      }
      audio.sfx('fire');
    }
    for (const b of B.bubbles) {
      b.t += dt; b.prog += b.speed * dt / 2.5; b.lat += (b.tlat - b.lat) * Math.min(1, 1.4 * dt);
      const r = roadAt(b.prog, b.lat + Math.sin(b.t * 4) * 0.4);
      b.mesh.position.copy(r.pos).add(new V3(0, 1.6 + Math.sin(b.t * 3) * 0.3, 0));
      b.mesh.scale.set(1 + Math.sin(b.t * 7) * 0.06, 1 - Math.sin(b.t * 7) * 0.06, 1);
      const dp = (b.prog - p.progress) * 2.5;
      if (running && Math.abs(dp) < 2.6 && Math.abs(b.lat - plat) < 2.6 && p.respawnT <= 0) {
        b.dead = true;
        spawnBurst(b.mesh.position.clone(), 0xdffaff, 2.5);
        if (p.shield > 0) { p.shield = 0; spawnBurst(p.pos.clone().add(new V3(0, 1.6, 0)), 0x44ccff, 3.5); p.hurtCharge(SHIELD_CHARGE); audio.sfx('shield'); }
        else { p.spin = Math.max(p.spin, 0.45); p.speed *= 0.6; if (p.stage > 0 && p.stage < 4) p.stage = 0; p.hurtCharge(10); audio.sfx('hit'); race.shake = 0.5; bigMsg('โดนฟอง!', true); }
      }
      if (dp > 30 || b.t > 6) { b.dead = true; spawnBurst(b.mesh.position.clone(), 0xdffaff, 1.5); }
    }
    B.bubbles = B.bubbles.filter(b => { if (b.dead) { race.scene.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh.material.dispose(); } return !b.dead; });

    // electric baby fish: a red lane warning first, then a fish charges down it
    if (running && B.wake <= 0) B.nextFish -= dt;
    if (B.nextFish <= 0) {
      B.nextFish = rand(D.fish[0], D.fish[1]);
      const lat = Math.random() < 0.5 ? clamp(plat, -tr.W + 3, tr.W - 3) : rand(-tr.W + 3, tr.W - 3);
      B.warns.push({ lat, t: D.warn, mesh: warnStripe(lat, B.prog, p.progress + 30) });
      audio.sfx('alarm'); bigMsg('⚠ ลูกปลาไฟฟ้า!', true);
    }
    for (const w of B.warns) {
      w.t -= dt;
      w.mesh.material.opacity = (Math.floor(w.t * 10) % 2 ? 0.75 : 0.25);
      if (w.t <= 0 || !running) {
        w.dead = true;
        if (running) {
          const f = PB.buildElectricFish(); f.root.scale.setScalar(FISH_SCALE); race.scene.add(f.root);
          B.fish.push({ f, prog: B.prog + BOSS_MOUTH, lat: w.lat, speed: B.speed + 78, t: 0 });
          audio.sfx('zap');
        }
      }
    }
    B.warns = B.warns.filter(w => { if (w.dead) { race.scene.remove(w.mesh); w.mesh.geometry.dispose(); w.mesh.material.dispose(); } return !w.dead; });
    for (const fsh of B.fish) {
      fsh.t += dt; fsh.prog += fsh.speed * dt / 2.5;
      const r = roadAt(fsh.prog, fsh.lat);
      fsh.f.root.position.copy(r.pos).add(new V3(0, 0.9 * FISH_SCALE + Math.sin(fsh.t * 10) * 0.2, 0));
      fsh.f.root.rotation.y = Math.atan2(r.s.flat.x, r.s.flat.z);
      fsh.f.tailFin.rotation.y = Math.sin(fsh.t * 30) * 0.5;
      fsh.f.halo.material.opacity = 0.2 + Math.random() * 0.3;
      if (Math.random() < 0.25 && fsh.f.root.position.distanceTo(camera.position) < 90) {
        const c = fsh.f.root.position, k = FISH_SCALE; makeBolt(c.clone().add(new V3(rand(-1, 1) * k, rand(-1, 1) * k, rand(-1, 1) * k)), c.clone().add(new V3(rand(-1.5, 1.5) * k, rand(-1, 1) * k, rand(-1.5, 1.5) * k)), { core: 0.08, glow: 0.3, jitter: 0.6, segs: 4, forks: 0, life: 0.1 });
      }
      const dp = (fsh.prog - p.progress) * 2.5;
      if (running && Math.abs(dp) < 1.4 * FISH_SCALE && Math.abs(fsh.lat - plat) < FISH_HALF && p.respawnT <= 0) bossGameOver('fish');
      if (dp > 60) fsh.dead = true;
    }
    B.fish = B.fish.filter(fsh => { if (fsh.dead) { race.scene.remove(fsh.f.root); PB.disposeTree(fsh.f.root); } return !fsh.dead; });
  }
  function updateBossHUD() {
    const B = race.boss, p = race.player, N = race.track.N;
    // START is where you begin, GOAL is the line one lap on (progress N)
    const bf = clamp((B.prog - B.startProg) / (N - B.startProg), 0, 1);
    const pf = clamp((p.progress - B.startProg) / (N - B.startProg), 0, 1);
    $('boss-me').style.left = (pf * 100) + '%';
    $('boss-fish').style.left = (bf * 100) + '%';
    const gap = Math.max(0, Math.round((p.progress - B.prog) * 2.5 - BOSS_BITE));   // distance to its nose
    setText('boss-gap', B.wake > 0 ? 'เตรียมตัว...' : `ระยะห่าง ${gap} m`);
    $('boss-hud').classList.toggle('danger', B.wake <= 0 && gap < 15);
  }
  function showBossResults() {
    const p = race.player, B = race.boss, won = !B.over;
    const N = race.track.N, frac = clamp((p.progress - B.startProg) / (N - B.startProg), 0, 1);
    $('res-title').textContent = won ? '🏁 หนีรอดสำเร็จ!' : '💀 GAME OVER';
    $('res-body').innerHTML = `<tr class="me"><td>${won ? '🏁' : '💀'}</td><td>${esc(p.name)} (คุณ)</td>` +
      `<td>${won ? fmtTime(p.finishTime) : `ไปได้ ${Math.round(frac * 100)}%`}</td></tr>`;
    $('res-pass').innerHTML = '';
    // a win pays the stage's coins and counts for the daily Boss mission (js/rules.js passRecordBoss)
    if (won && !signedIn()) {
      const coins = PB.shop.guestReward(1, state.diff, false), ps = PB.pass.guestRecordBoss();
      renderReward({ coins, xp: ps.xp, passCoins: ps.coins, completed: ps.completed, tierBefore: ps.tierBefore, tierAfter: ps.tierAfter });
    } else if (won) {
      claimReward({ place: 1, diff: state.diff, boss: true });
    } else {
      $('res-coins').innerHTML = `<span>${B.over === 'fish' ? 'โดนลูกปลาไฟฟ้าช็อต' : 'ปลาตะพัดยักษ์ไล่ทัน'} — หลบให้ดีแล้วลองใหม่!</span>`;
    }
    $('btn-again').textContent = won ? 'เล่นอีกครั้ง' : 'ลองอีกครั้ง';
    $('btn-tracks').classList.add('hidden');
    $('btn-chars').classList.remove('hidden');
    renderRankedResult();
    $('scr-results').classList.add('show');
    audio.stopEngine();
  }

  // ---------------- HUD ----------------
  const hudCache = {};
  // Ultimate cut-ins: each character has its own <img> in #ult-arts, made once with that character's picture.
  // Nothing is ever swapped, so a cut-in can only show its own character.
  // Off for now: the artwork pulled the eye away from the racer being played. Set true to bring it back.
  const ULT_CUTIN = false;
  const ultArts = {};
  function ultArt(def) {
    if (!ULT_CUTIN || !def || !def.art) return null;
    let img = ultArts[def.id];
    if (!img) {
      img = ultArts[def.id] = document.createElement('img');
      img.className = 'ult-art'; img.alt = ''; img.dataset.id = def.id; img.src = def.art;
      $('ult-arts').appendChild(img);
    }
    return img;
  }
  function stopUltArt() { for (const id in ultArts) ultArts[id].classList.remove('play'); }
  function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
  function fmtTime(t) {
    const m = Math.floor(t / 60), s = t - m * 60;
    return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
  }
  const suffix = n => (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
  let msgTimer = null;
  function bigMsg(text, pop) {
    const el = $('big-msg');
    el.textContent = text;
    el.classList.toggle('small', text.length > 10);
    el.classList.remove('pop');
    void el.offsetWidth;
    if (pop && text) el.classList.add('pop');
    clearTimeout(msgTimer);
  }
  function buildStandingsList() {
    $('hud-standings').innerHTML = race.racers.map(() => '<li><b></b><i></i><span></span></li>').join('');
  }
  let rollIconT = 0;
  // emoji for most items; the TNT crate uses its own drawn picture
  function showItemIcon(slot, key) {
    if (slot.dataset.item === (key || '')) return;
    slot.dataset.item = key || '';
    const it = key ? ITEMS[key] : null;
    slot.innerHTML = it ? (it.img ? `<img src="${it.img}" alt="">` : it.icon) : '';
  }
  function updateHUD(dt) {
    const p = race.player;
    if (race.bossMode) updateBossHUD();
    setText('hud-pos', String(p.place));
    setText('hud-pos-suf', suffix(p.place));
    setText('hud-lap', String(clamp(p.lap, 1, race.laps)));
    setText('hud-time', fmtTime(race.time));
    setText('hud-speed', String(Math.round(Math.abs(p.speed) * 3.6)));

    // item slot
    const slot = $('hud-item');
    if (p.rolling > 0) {
      rollIconT -= dt;
      if (rollIconT <= 0) { rollIconT = 0.07; const ks = Object.keys(ITEMS); showItemIcon(slot, ks[(Math.random() * ks.length) | 0]); audio.sfx('item'); }
      slot.classList.add('rolling'); setText('hud-item-name', '???');
    } else {
      slot.classList.remove('rolling');
      const it = p.item ? ITEMS[p.item] : null;
      showItemIcon(slot, p.item);
      setText('hud-item-name', it ? it.name + (vin.touch || race.watch ? '' : ' [E]') : '');
    }
    // the slot only appears while an item is rolling or in hand; the touch button dims when there's nothing to use
    const holding = p.rolling > 0 || !!p.item;
    if (holding !== hudCache.holding) {
      hudCache.holding = holding;
      document.querySelector('.hud-item').classList.toggle('empty', !holding);
      document.querySelector('.t-item').classList.toggle('empty', !holding);
    }

    // booster
    const panel = $('boost-panel');
    $('hud-gauge').style.width = (p.stage > 0 ? (p.stageTimer / p.stageDur) * 100 : p.gauge) + '%';
    panel.classList.toggle('ready', p.stage === 0 && p.gauge >= 100);
    // touch BOOST button says which boost a tap gives: full Lv.1->3, short Lv.1 only, or not yet
    const bstate = p.stage > 0 ? 'on' : p.gauge >= 100 ? (p.def.ult && p.ult >= 100 ? 'full ult' : 'full') : p.gauge >= BOOST_MIN ? 'part' : 'low';
    if (bstate !== hudCache.bstate) {
      hudCache.bstate = bstate;
      const tb = document.querySelector('.t-boost');
      tb.className = 't-btn t-boost ' + bstate;
      tb.innerHTML = { 'full ult': 'BOOST<small>Lv.1→4 ★</small>', full: 'BOOST<small>Lv.1→3</small>', part: 'BOOST<small>Lv.1</small>', low: 'BOOST<small>ชาร์จ</small>', on: 'BOOST' }[bstate];
    }
    for (let i = 1; i <= 4; i++) panel.classList.toggle('lv' + i, p.stage === i);
    // ultimate cut-in: when Lv.4 starts, the racer's artwork (def.art) plays once: in from the right, hold, out to the right
    const artId = ULT_CUTIN && p.stage === 4 && p.def.art ? p.def.id : null;
    if (artId !== hudCache.artId) {
      hudCache.artId = artId;
      stopUltArt();   // another racer's cut-in never stays up
      if (artId) {
        const art = ultArt(p.def);
        // start once the picture is in, and only if this racer's ultimate is still the one showing
        const play = () => { if (hudCache.artId !== artId) return; art.classList.remove('play'); void art.offsetWidth; art.classList.add('play'); };
        if (art.complete && art.naturalWidth) play(); else art.addEventListener('load', play, { once: true });
      }
    }
    // passive: its name, lit while it is doing something
    setText('hud-passive', p.passive.name ? `${p.passive.icon} ${p.passive.name}` : '');
    $('hud-passive').classList.toggle('on', p.passiveT > 0);
    // ultimate meter (only for characters that have a Lv.4)
    const ult = p.def.ult && ULTS[p.def.ult];
    panel.classList.toggle('has-ult', !!ult);
    if (ult) {
      $('hud-ult').style.width = (p.stage === 4 ? (p.stageTimer / ULT_TIME) * 100 : p.ult) + '%';
      $('hud-ult').style.background = '#' + new THREE.Color(ult.color).getHexString();
      panel.classList.toggle('ult-ready', p.ult >= 100 && p.stage < 4);
      setText('hud-ult-name', p.ult >= 100 && p.stage < 4 ? `★ ${ult.name} พร้อม` : `★ ${ult.name}`);
    }
    panel.querySelectorAll('.boost-lv i').forEach(e => e.classList.toggle('on', +e.dataset.lv <= p.stage));
    if (p.stage > 0) {
      setText('hud-boost-state', p.stage === 4 ? `★ ULTIMATE: ${ult.name}!` : p.boostMax === 1 ? 'BOOST Lv.1' : p.stage < 3 ? `BOOST Lv.${p.stage} → Lv.${p.stage + 1}`
        : ult && p.ult >= 100 ? 'MAX BOOST!! → ★ Lv.4' : 'MAX BOOST!!');
      setText('hud-boost-count', String(Math.ceil(p.stageTimer)));
    } else {
      setText('hud-boost-state', race.watch ? `ชาร์จ ${Math.floor(p.gauge)}%` : p.gauge >= 100 ? (vin.touch ? 'พร้อมแล้ว! กด BOOST' : 'พร้อมแล้ว! กด SHIFT')
        : p.gauge >= BOOST_MIN ? `ชาร์จ ${Math.floor(p.gauge)}% • กดได้ (Lv.1)` : `ชาร์จพลัง ${Math.floor(p.gauge)}%`);
      setText('hud-boost-count', '');
    }

    $('wrong-way').classList.toggle('hidden', race.watch || p.wrongTime < 1.2);

    // standings (throttled)
    race.standingsT -= dt;
    if (race.standingsT <= 0) {
      race.standingsT = 0.25;
      const lis = $('hud-standings').children;
      sortedRacers().forEach((r, i) => {
        const li = lis[i];
        li.className = r === p ? 'me' : '';
        li.dataset.id = r.netId;
        li.children[0].textContent = i + 1;
        li.children[1].style.background = '#' + r.def.hair.toString(16).padStart(6, '0');
        li.children[2].textContent = r.name + (r.finished ? ' 🏁' : '');
      });
    }

    // minimap
    const mm = $('minimap'), ctx = mm.getContext('2d');
    ctx.clearRect(0, 0, mm.width, mm.height);
    ctx.drawImage(race.mapBase, 0, 0);
    for (const r of race.racers) {
      if (r.isPlayer) continue;
      const [x, y] = race.mapFn(r.pos);
      ctx.fillStyle = '#' + r.def.hair.toString(16).padStart(6, '0');
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    }
    const [px, py] = race.mapFn(p.pos);
    ctx.fillStyle = '#ffd23a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px, py, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  // ---------------- camera ----------------
  // Rigidly attached to the player; only the yaw, distance and height are smoothed so the camera never lags at speed
  function camTargets() {
    const p = race.player;
    const f = new V3(Math.sin(race.camYaw), 0, Math.cos(race.camYaw));
    if (race.bossMode) {
      const pos = p.pos.clone().addScaledVector(f, 9.5).add(new V3(0, 6.2, 0));
      const look = p.pos.clone().addScaledVector(f, -14).add(new V3(0, 1.2, 0));
      return { pos, look };
    }
    const pos = p.pos.clone().addScaledVector(f, -race.camDist).add(new V3(0, 5.2 + p.stage * 0.3, 0));
    const look = p.pos.clone().addScaledVector(f, 8).add(new V3(0, 2.0, 0));
    return { pos, look };
  }
  function snapCamera() {
    race.camYaw = race.player.heading; race.camDist = 10.5;
    const t = camTargets();
    race.camPos = t.pos; race.camLook = t.look;
    camera.position.copy(t.pos); camera.lookAt(t.look);
  }
  function updateCamera(dt) {
    const p = race.player;
    if (race.phase === 'finished' || race.phase === 'done') {
      // orbit the player after finishing
      race.orbit = (race.orbit || p.heading + Math.PI) + dt * 0.4;
      const pos = p.pos.clone().add(new V3(Math.sin(race.orbit) * 11, 4.5, Math.cos(race.orbit) * 11));
      race.camPos.lerp(pos, Math.min(1, 3 * dt));
      race.camLook.lerp(p.pos.clone().add(new V3(0, 1.8, 0)), Math.min(1, 6 * dt));
    } else {
      race.camYaw += wrapAngle(p.heading - race.camYaw) * (1 - Math.exp(-6 * dt));
      race.camDist += (10.5 + p.stage * 1.2 - race.camDist) * (1 - Math.exp(-3 * dt));
      const t = camTargets();
      const y = race.camPos.y + (t.pos.y - race.camPos.y) * (1 - Math.exp(-8 * dt));
      race.camPos.copy(t.pos); race.camPos.y = y;
      race.camLook.copy(t.look);
      // keep the camera above the road surface
      const gy = race.track.samples[race.track.nearest(race.camPos, p.idx)].p.y + 1.5;
      if (race.camPos.y < gy) race.camPos.y = gy;
    }
    camera.position.copy(race.camPos);
    if (race.shake > 0) {
      race.shake = Math.max(0, race.shake - dt);
      camera.position.x += rand(-1, 1) * race.shake; camera.position.y += rand(-1, 1) * race.shake * 0.6;
    }
    camera.lookAt(race.camLook);
    const fov = 70 + Math.min(Math.abs(p.speed), 160) * 0.06 + p.stage * 4 + (p.turbo > 0 ? 3 : 0);
    camera.fov += (fov - camera.fov) * Math.min(1, 4 * dt);
    camera.updateProjectionMatrix();
    // shadow camera follows the player
    const sun = race.track.sun;
    sun.position.copy(p.pos).add(race.track.sunOffset);
    sun.target.position.copy(p.pos);
    race.track.sky.position.copy(camera.position);
  }

  // screen-space speed feel: zoom blur, chromatic split at max boost, booster-colored edge tint
  const tintCol = new THREE.Color();
  function updatePostFX(dt) {
    const p = race.player, u = post.u;
    const target = clamp((Math.abs(p.speed) - 55) / 80, 0, 1) * 0.55 + p.stage * 0.15 + (p.turbo > 0 ? 0.2 : 0);
    u.uSpeed.value += (target - u.uSpeed.value) * Math.min(1, 5 * dt);
    u.uChroma.value += ((p.stage >= 3 ? 1 : p.stage === 2 ? 0.35 : 0) - u.uChroma.value) * Math.min(1, 5 * dt);
    // Fast Blur only at MAX BOOST: snaps in quickly, fades out a little slower when the boost ends
    const fast = p.stage >= 3 ? 0.85 + Math.min(Math.abs(p.speed), 140) / 140 * 0.15 : 0;
    u.uFast.value += (fast - u.uFast.value) * Math.min(1, (fast > u.uFast.value ? 6 : 3) * dt);
    if (p.stage === 4) tintCol.setHex(ULTS[p.def.ult].color);
    else if (p.stage === 3) tintCol.setHSL((race.time * 0.8) % 1, 1, 0.55);
    else if (p.stage > 0) tintCol.setHex(BOOST_COLORS[p.stage]);
    else if (p.turbo > 0) tintCol.setHex(0xff8a20);
    if (p.stage > 0 || p.turbo > 0) u.uTint.value.lerp(tintCol, Math.min(1, 10 * dt));
    const amt = p.stage > 0 ? 0.12 + p.stage * 0.07 : p.turbo > 0 ? 0.12 : 0;
    u.uTintAmt.value += (amt - u.uTintAmt.value) * Math.min(1, 6 * dt);
    const lineCol = p.stage >= 3 ? tintCol : p.stage > 0 ? BOOST_COLORS[p.stage] : 0xffffff;
    race.lines.update(dt, Math.max(p.speed, 0), clamp((Math.abs(p.speed) - 70) / 60, 0, 1) * 0.5 + p.stage * 0.15, lineCol);
  }

  // ---------------- main loop ----------------
  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    frame(dt);
  }
  PB.step = frame; // debug hook: advance the game manually
  function frame(dt) {
    PB.fx.time.value += dt;
    if (!race) {
      // menu showroom
      menu.t += dt;
      if (menu.model) {
        if (menu.drag == null) { menu.yaw += menu.spin * dt; menu.spin *= Math.exp(-2.5 * dt); }   // fling coasts to a stop
        menu.model.root.rotation.y = menu.yaw;
        menu.model.root.position.y = 0.3 + Math.sin(menu.t * 2) * 0.065;
        menu.model.flames.forEach(f => {
          const l = 0.6 + Math.random() * 0.2; f.outer.scale.set(1, l, 1); f.outer.position.z = -2.15 - 0.7 * l;
          if (menu.model.rainbow) f.outer.material.color.setHSL((menu.t * 0.8) % 1, 1, 0.6);
        });
        // showroom: standing relaxed on the board, breathing and shifting weight
        menu.model.body.rotation.z = 0; menu.model.rider.rotation.y = 0;
        PB.animateRider(menu.model, { dt, steer: 0, drift: 0, stage: 0, speed: 0,
          time: menu.t - menu.poseStart, mode: 'stand', greet: state.screen !== 'shop' });
      }
      const onRight = state.screen === 'char' || state.screen === 'shop';
      const onLeft = state.screen === 'title';   // title menu sits on the left, so the racer stands on the right
      camera.fov = 45; camera.updateProjectionMatrix();
      // character select on wide screens: the camera moves in to 65% of the distance, so the racer shows about 1.5x as big
      // (eased in and out). Phones keep the normal framing: there the racer has only the strip above the panel.
      const zoomIn = state.screen === 'char' && window.innerWidth > 560 && window.innerWidth > window.innerHeight;
      menu.zoom = (menu.zoom || 0) + ((zoomIn ? 1 : 0) - (menu.zoom || 0)) * Math.min(1, dt * 6);
      const zk = 1 - 0.35 * menu.zoom;
      camera.position.set(0, 3.2 - 0.55 * menu.zoom, 10.5 * zk);
      camera.lookAt(window.innerWidth > 560 ? (onRight ? 3.2 : onLeft ? -2.8 : 0) * zk : 0, 1.6 + 0.3 * menu.zoom, 0);
      post.bloom.strength = 0.6; post.bloom.radius = 0.5; post.bloom.threshold = 0.93;
      post.u.uSat.value = 1.12; post.u.uContrast.value = 1.05;
      renderScene(menu.scene);
      pressed.clear();
      return;
    }

    if (hit('Escape', 'KeyP')) togglePause();
    if (race.paused && !race.online) { pressed.clear(); renderScene(race.scene); return; }
    if (race.paused) pressed.clear();   // online: the race runs on behind the menu, but ignore race keys
    if (race.watch) updateWatching();

    let raceDt = dt;
    race.time += race.phase === 'countdown' ? 0 : dt;
    // countdown
    if (race.phase === 'countdown') {
      const before = Math.ceil(race.cd - GO_AT - START_EPS);
      race.cd -= dt;
      const untilGo = race.cd - GO_AT;
      const now2 = Math.ceil(untilGo - START_EPS);
      const go = untilGo <= START_EPS;
      if (now2 !== before && now2 >= 1 && now2 <= 3) { bigMsg(String(now2), true); audio.sfx('count'); }
      // reminder under the count (not in a false start, which has its own message)
      $('start-tip').classList.toggle('hidden', race.watch || race.start.state === 'early');
      // start lights: one more red per count, all green on GO
      const reds = now2 <= 3 ? 4 - Math.max(now2, 1) : 0;
      race.track.startLights.forEach((l, k) => l.material.color.setHex(go ? 0x30ff50 : k < reds && k < 3 ? 0xff2a2a : 0x2a0808));
      // perfect start: press GO right as "GO!" shows (a press earlier in the countdown is a false start)
      if (gasHit() && race.start.state === 'wait' && untilGo >= -START_LATE - START_EPS) {
        race.start.state = untilGo > START_EARLY + START_EPS ? 'early' : 'hit';
        if (race.start.state === 'early') bigMsg('เร็วไป!', true);
      }
      if (go) {
        // Only the part of this frame after GO counts toward race time and movement.
        raceDt = untilGo < -START_EPS ? Math.min(dt, -untilGo) : 0;
        race.time = raceDt;
        race.phase = 'race';
        $('start-tip').classList.add('hidden');
        bigMsg('GO!', true); audio.sfx('go');
        if (race.start.state === 'hit') { race.start.state = 'done'; race.player.startBoost(); }
        // bots get a perfect start now and then (more often on harder difficulties)
        for (const r of race.racers) if (r.ctrl === 'bot' && r.auth && Math.random() < 0.15 + state.diff * 0.1) r.startBoost();
      }
    } else if (race.start.state === 'wait' && race.time <= START_LATE + START_EPS) {
      if (gasHit()) { race.start.state = 'done'; race.player.startBoost(); }
    }
    const canControl = race.phase !== 'countdown';

    for (const r of race.racers) r.update(raceDt, race.track, canControl, dt);
    sortedRacers().forEach((r, i) => { r.place = i + 1; });
    if (race.bossMode) updateBoss(raceDt);
    if (race.tutorial) updateTutorial(raceDt);
    updateWorldObjects(dt);
    if (race.hz) race.hz.update(dt);
    race.particles.update(dt);

    // theme animation
    const ud = race.track.group.userData;
    if (ud.embers) { ud.embers.position.y = (race.time * 4) % 30 - 15; }
    if (ud.tick) ud.tick(dt, race.time, race.player.pos);

    if (race.phase === 'finished') {
      race.finishT -= dt;
      if (race.finishT <= 0) showResults();
    }

    // online: share the racers we simulate ~15x per second
    if (race.online) {
      race.netT -= dt;
      if (race.netT <= 0) {
        race.netT = 1 / 15;
        PB.net.send({ t: 'state', r: race.racers.filter(r => r.auth).map(r => r.serialize()) });
        if (race.phase === 'done') renderResults();
      }
    }

    updateCamera(dt);
    updatePostFX(dt);
    updateHUD(dt);
    audio.setEngine(race.player.speed, race.player.stage, engineState());
    pressed.clear();
    renderScene(race.scene);
  }

  // what the player's board is doing, and the two nearest rivals to hear going by
  function engineState() {
    const p = race.player, a = p.model.anim || {}, rivals = [];
    for (const r of race.racers) {
      if (r === p || r.stage === 4 && r.def.ult === 'veil') continue;
      const d = r.pos.distanceTo(p.pos);
      if (d < 45) rivals.push({ r, d });
    }
    rivals.sort((x, y) => x.d - y.d);
    return { air: p.air || p.falling, drift: p.drifting,
      brake: a.brake || 0, scrape: p.scrapeT > 0,
      rivals: rivals.slice(0, 2).map(({ r, d }) => Object.assign(heard(r.pos), { d, speed: r.speed, stage: r.stage })) };
  }

  PB.getRace = () => race; // debug hooks
  // where the player is, for bug and error reports (js/report.js)
  PB.where = () => ({ screen: state.screen, char: PB.CHARACTERS[state.charIdx] && PB.CHARACTERS[state.charIdx].id,
    track: race && race.bossMode ? 'boss' : (PB.TRACKS[state.trackIdx] || {}).id, lap: race && race.player ? race.player.lap : undefined,
    mode: !race ? undefined : race.tutorial ? 'tutorial' : race.bossMode ? 'boss' : race.ranked ? 'ranked' : race.watch ? 'watch' : race.online ? 'online' : 'solo' });
  PB.renderer = renderer;

  // ---------------- boot ----------------
  (async () => {
    await PB.loadModels();   // Blender models in models/, if any (js/chibi.js)
    try {
      portraits = PB.renderPortraits();
    } catch (e) { console.warn('portrait render failed', e); }
    await artPortraits();
    buildCharGrid();
    buildTrackGrid();
    state.charIdx = Math.max(0, PB.profile.charIndex());   // the racer picked last time
    setMenuModel(myDress(PB.CHARACTERS[state.charIdx]));
    $('loading').classList.add('hidden');
    requestAnimationFrame(loop);
    if (inviteCode) { state.mode = 'online'; goScreen('online'); $('on-code').value = inviteCode; connectAnd({ t: 'join', code: inviteCode }); }
    // first open on a server with accounts: sign in or play as a guest (an invite link goes straight to the room)
    await PB.account.ready;
    renderAccountButton();
    if (PB.account.enabled && !PB.account.user && !PB.account.choseGuest() && !inviteCode && state.screen === 'title') {
      welcomeBack = null; goScreen('welcome');
      return;
    }
    await PB.profile.ready;
    // signed in on a new device: the racer comes with the account's profile
    const mine = PB.profile.charIndex();
    if (mine >= 0 && mine !== state.charIdx && state.screen === 'title') { state.charIdx = mine; setMenuModel(myDress(PB.CHARACTERS[mine])); }
    if (!PB.profile.current && !inviteCode && state.screen === 'title') openOnboard(false);
  })();
})();
