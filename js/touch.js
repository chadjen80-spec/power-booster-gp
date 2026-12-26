// Touch controls for phones/tablets: drag anywhere on the left half to steer (analog), buttons on the right.
// Shown after the first real touch (or straight away on touch-first devices); the throttle is held automatically.
(function () {
  const PB = window.PB;
  const input = PB.input;
  const $ = id => document.getElementById(id);
  const T = PB.touchState = { active: false };

  function activate() {
    if (T.active) return;
    T.active = true;
    document.body.classList.add('touch');
    input.setTouchMode(true);
  }
  if (window.matchMedia('(pointer: coarse)').matches) activate();
  window.addEventListener('touchstart', activate, { passive: true });
  // Track active pointers even if the browser refuses pointer capture. An up
  // outside the control, a cancel and a capture loss can all end the same press.
  const pointers = new Map();
  function release({ pointerId }) {
    const finish = pointers.get(pointerId);
    if (!finish) return;
    pointers.delete(pointerId);
    finish();
  }
  function resetControls() {
    for (const finish of pointers.values()) finish();
    pointers.clear();
  }
  // A pointer ID may be reused after a missed release outside the window.
  window.addEventListener('pointerdown', release, true);
  window.addEventListener('pointerup', release, true);
  window.addEventListener('pointercancel', release, true);
  window.addEventListener('blur', resetControls);
  window.addEventListener('pagehide', resetControls);
  document.addEventListener('visibilitychange', () => { if (document.hidden) resetControls(); });

  // Release touch keys before the game's keydown handler sets the physical key.
  window.addEventListener('keydown', e => {
    if (!T.active || e.repeat || e.code === 'Unidentified') return;
    if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;   // typing a name on the on-screen keyboard
    resetControls();
    T.active = false; document.body.classList.remove('touch'); input.setTouchMode(false);
  }, true);

  // keep receiving a finger's events after it slides off the control (some browsers refuse for odd pointers)
  const capture = (el, id) => { try { el.setPointerCapture(id); } catch (e) { /* events still arrive while over the element */ } };

  // ---------- steering stick ----------
  const zone = $('t-stick-zone'), base = $('t-stick'), knob = $('t-knob');
  const RANGE = 60;   // px of drag for full lock
  let stickId = null, ox = 0, oy = 0;
  zone.addEventListener('pointerdown', e => {
    if (stickId !== null) return;
    stickId = e.pointerId; capture(zone, e.pointerId);
    pointers.set(stickId, () => {
      stickId = null; base.classList.remove('on'); input.setSteer(null);
    });
    ox = e.clientX; oy = e.clientY;
    const r = zone.getBoundingClientRect();   // stick is positioned inside the zone
    base.style.left = (ox - r.left) + 'px'; base.style.top = (oy - r.top) + 'px';
    base.classList.add('on'); knob.style.transform = 'translate(-50%,-50%)';
    e.preventDefault();
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== stickId) return;
    const dx = Math.max(-RANGE, Math.min(RANGE, e.clientX - ox));
    knob.style.transform = `translate(calc(-50% + ${dx}px),-50%)`;
    input.setSteer(-dx / RANGE);   // drag left = steer left (+1)
  });
  zone.addEventListener('lostpointercapture', release);

  // ---------- buttons ----------
  document.querySelectorAll('#touch-ui [data-hold], #touch-ui [data-tap]').forEach(b => {
    const hold = b.dataset.hold, tap = b.dataset.tap;
    let fingers = 0;
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); capture(b, e.pointerId);
      fingers++;
      pointers.set(e.pointerId, () => {
        if (--fingers) return;
        b.classList.remove('down');
        if (hold) input.hold(hold, false);
      });
      b.classList.add('down');
      if (hold && fingers === 1) input.hold(hold, true);
      if (tap) input.tap(tap);
    });
    b.addEventListener('lostpointercapture', release);
  });
  // no long-press menus, text selection or double-tap zoom on the controls
  $('touch-ui').addEventListener('contextmenu', e => e.preventDefault());

  // ---------- fullscreen + landscape lock (where the browser allows it) ----------
  // resolves to true when the browser turned the screen itself (the lock only works in fullscreen)
  async function goLandscape() {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      if (!screen.orientation || !screen.orientation.lock) return false;
      await screen.orientation.lock('landscape');
      return true;
    } catch (e) { return false; /* iPhone Safari has no element fullscreen; the rotate prompt still guides the player */ }
  }
  $('btn-fullscreen').addEventListener('click', goLandscape);
  // the same from the "turn your phone" screen
  $('btn-landscape').addEventListener('click', async () => {
    if (!await goLandscape()) $('rotate-hint').textContent = 'เครื่องนี้หมุนจอให้เองไม่ได้ เปิด "หมุนอัตโนมัติ" แล้วหมุนเครื่องเป็นแนวนอน';
  });
  // the Android app already runs fullscreen in landscape
  if (!document.documentElement.requestFullscreen || PB.isApp) for (const id of ['btn-fullscreen', 'btn-landscape']) $(id).classList.add('hidden');
})();
