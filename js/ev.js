// Playtest metrics (docs/METRICS.md): small anonymous game events (what was played, never names or emails) sent to
// /api/event in batches, for the numbers on /metrics. A random id in localStorage tells one player's events apart.
// Off in the Android app and in ?showcase (the trailer) or ?notrack.
(function () {
  const PB = window.PB = window.PB || {};
  const off = PB.isApp || /[?&](showcase|notrack)\b/.test(location.search);
  let device = 'nostore';
  try {
    device = localStorage.getItem('pb-device');
    if (!device) {
      device = crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
      localStorage.setItem('pb-device', device);
    }
  } catch (e) { device = 'nostore-' + Math.random().toString(36).slice(2, 10); }

  const queue = [];
  let timer = 0;
  function flush(leaving) {
    clearTimeout(timer); timer = 0;
    if (!queue.length) return;
    const body = JSON.stringify({ d: device, now: Date.now(), e: queue.splice(0, 20) });
    if (leaving && navigator.sendBeacon) navigator.sendBeacon('/api/event', new Blob([body], { type: 'application/json' }));
    else fetch('/api/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
    if (queue.length) timer = setTimeout(flush, 1500);
  }
  PB.ev = (type, data) => {
    if (off) return;
    queue.push({ t: type, k: data || undefined, at: Date.now() });
    if (!timer) timer = setTimeout(flush, 1500);
  };
  addEventListener('pagehide', () => flush(true));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(true); });

  let ref = '';
  try { ref = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) { /* no referrer */ }
  PB.ev('open', { touch: matchMedia('(pointer: coarse)').matches, ref });
  // while someone is playing, a ping every 2 minutes, so a session's length counts its stretches between other events.
  // A game left open untouched stops pinging after 5 minutes.
  let lastInput = Date.now();
  for (const t of ['keydown', 'pointerdown', 'touchstart']) addEventListener(t, () => { lastInput = Date.now(); }, { passive: true, capture: true });
  setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - lastInput < 5 * 60e3) PB.ev('ping'); }, 120e3);
})();
