// "Report a bug" (settings and pause menus) and automatic error reports, sent to reports.js on the server.
// Loaded before the rest of the game so it also catches errors while the game starts. What is sent: the error or the
// player's own words, which screen/track it was, screen size, frame rate and browser. No name, email or account.
(function () {
  const PB = window.PB = window.PB || {};
  const url = (PB.isApp ? PB.CONFIG.reports : '') + '/api/report';   // the app's own files have no server behind them
  const session = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);   // a new one each time the game opens
  const MAX_ERRORS = 10;
  const recent = [], seen = new Set();

  let frames = 0, fps = null, since = performance.now();
  (function count() {
    const now = performance.now();
    frames++;
    if (now - since >= 2000) { if (now - since < 4000) fps = Math.round(frames * 1000 / (now - since)); frames = 0; since = now; }
    requestAnimationFrame(count);
  })();

  function where() {
    let w = {};
    try { w = PB.where ? PB.where() : { screen: 'loading' }; } catch (e) { /* the game itself is broken: send the rest */ }
    return Object.assign(w, { w: innerWidth, h: innerHeight, fps, touch: matchMedia('(pointer: coarse)').matches, app: !!PB.isApp,
      quality: PB.quality && PB.quality.level });
  }
  // text/plain: lets the Android app send to the server without a preflight request
  const post = body => fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, keepalive: true,
    body: JSON.stringify(Object.assign({ s: session, ua: navigator.userAgent, where: where() }, body)) });

  function caught(msg, at, stack) {
    msg = String(msg || '').slice(0, 300); at = String(at || '').slice(0, 160);
    if (!msg || /ResizeObserver loop/.test(msg) || /extension:\/\//.test(at + stack)) return;   // harmless, or a browser add-on
    const key = msg + at;
    if (seen.has(key) || seen.size >= MAX_ERRORS) return;   // an error in every frame is one report
    seen.add(key); recent.push(msg);
    try { post({ kind: 'error', msg, at, stack: String(stack || '').slice(0, 1500) }).catch(() => {}); } catch (e) { /* never make it worse */ }
  }
  const file = u => String(u || '').replace(/^https?:\/\/[^/]+\//, '').replace(/[?#].*$/, '');
  addEventListener('error', e => {
    if (e.message) caught(e.message, e.filename ? `${file(e.filename)}:${e.lineno}:${e.colno}` : '', e.error && e.error.stack);
    else if (e.target && e.target.tagName === 'SCRIPT') caught('script failed to load', file(e.target.src), '');
  }, true);
  addEventListener('unhandledrejection', e => {
    const r = e.reason;
    caught('promise: ' + (r && r.message ? r.message : r), '', r && r.stack);
  });
  addEventListener('webglcontextlost', () => caught('graphics context lost', '', ''), true);
  PB.reportError = caught;

  // ---------- the dialog ----------
  addEventListener('DOMContentLoaded', () => {
    const $ = id => document.getElementById(id), box = $('bug'), text = $('bug-text'), msg = $('bug-msg'), go = $('bug-send');
    let back = null;
    const open = e => { back = e.currentTarget; msg.textContent = ''; box.classList.remove('hidden'); text.focus({ preventScroll: true }); };
    const close = () => { box.classList.add('hidden'); if (document.activeElement) document.activeElement.blur(); if (back && back.offsetParent) back.focus({ preventScroll: true }); };
    document.querySelectorAll('[data-bug]').forEach(b => b.addEventListener('click', open));
    $('bug-close').addEventListener('click', close);
    // keys and taps here are not for the game behind it
    for (const t of ['keydown', 'click', 'pointerdown', 'touchstart']) box.addEventListener(t, e => { e.stopPropagation(); if (t === 'keydown' && e.key === 'Escape') close(); });
    go.addEventListener('click', async () => {
      const words = text.value.trim();
      if (words.length < 5) { msg.textContent = 'เล่าสั้น ๆ ก่อนว่าเจออะไร'; text.focus(); return; }
      go.disabled = true; msg.textContent = 'กำลังส่ง...';
      try {
        const r = await post({ kind: 'bug', text: words, topic: $('bug-topic').value, errors: recent.slice(-3) });
        if (!r.ok) throw new Error(r.status === 429 ? 'ส่งรายงานถี่เกินไป รอสัก 10 นาทีแล้วลองใหม่' : '');
        text.value = ''; close();
        if (PB.toast) PB.toast('ส่งรายงานแล้ว ขอบคุณที่ช่วยทดสอบเกม');
      } catch (e) {
        msg.textContent = /^[฀-๿]/.test(e.message) ? e.message : 'ส่งไม่สำเร็จ ข้อความยังอยู่ ตรวจอินเทอร์เน็ตแล้วลองใหม่';
      } finally { go.disabled = false; }
    });
  });
})();
