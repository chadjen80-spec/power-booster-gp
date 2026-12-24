// Frame-rate meter for play tests: off for everyone until the game is opened once with ?fps in the address (?fps=off
// turns it off again; the choice stays in this browser). Only seconds spent racing count: not menus, pauses, or while
// the player is in another app. After a race it shows that race's result for a screenshot. Nothing is sent anywhere.
(function () {
  const PB = window.PB = window.PB || {};
  const MIN = 30, SLOW_SHARE = 0.05, ENOUGH = 20;   // passes: 30 FPS on average, under 30 for at most 5% of the race (20 s or more measured)
  // frames and lengths (ms) of each measured second -> the race's numbers
  PB.fpsResult = secs => {
    let frames = 0, ms = 0, slow = 0, low = Infinity;
    for (const [n, t] of secs) { const f = n * 1000 / t; frames += n; ms += t; low = Math.min(low, f); if (f < MIN) slow += t; }
    if (!ms) return null;
    const avg = frames * 1000 / ms;
    return { avg, low, slow: slow / 1000, secs: ms / 1000, enough: ms >= ENOUGH * 1000, ok: avg >= MIN && slow <= ms * SLOW_SHARE };
  };

  const KEY = 'pb-fps', want = /[?&]fps(?:=([^&#]*))?(?=[&#]|$)/.exec(location.search);
  let on = !!want && !/^(off|0)$/.test(want[1] || '');
  try {
    if (want) { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); }
    else on = localStorage.getItem(KEY) === '1';
  } catch (e) { /* storage off: this page only */ }
  PB.fpsOn = on;
  if (!on) return;

  const box = document.createElement('div');
  box.id = 'fps';
  box.style.cssText = 'position:fixed;left:50%;bottom:4px;transform:translateX(-50%);z-index:90;pointer-events:none;padding:2px 10px;border-radius:8px;'
    + 'background:rgba(0,0,0,.72);color:#fff;font:600 13px/1.5 system-ui,sans-serif;text-align:center;white-space:nowrap';
  document.body.appendChild(box);
  let secs = [], race = null, n = 0, since = 0, last = '';
  const racing = r => !!r && r.phase === 'race' && !r.paused && !document.hidden;
  const show = r => r && `เฉลี่ย ${r.avg.toFixed(1)} • ต่ำสุด ${r.low.toFixed(1)} • ต่ำกว่า ${MIN} อยู่ ${r.slow.toFixed(0)} จาก ${r.secs.toFixed(0)} วิ`;
  document.addEventListener('visibilitychange', () => { n = 0; since = 0; });
  (function tick() {
    requestAnimationFrame(tick);
    const now = performance.now(), r = PB.getRace && PB.getRace();
    if (racing(r)) {
      if (r !== race) { race = r; secs = []; n = 0; since = 0; last = ''; box.style.bottom = 'auto'; box.style.top = '4px'; }   // the touch and results buttons are at the bottom
      if (!since) { since = now; n = 0; return; }   // the first frame only starts the clock
      n++;
      if (now - since < 1000) return;
      secs.push([n, now - since]);
      box.textContent = `FPS ${Math.round(n * 1000 / (now - since))}`;   // short: the full line would cover the controls
      n = 0; since = now;
    } else {
      since = 0;
      const over = race && (r !== race || r.phase !== 'race');
      if (over && !last) {
        const x = PB.fpsResult(secs);
        last = x ? `FPS รอบนี้: ${show(x)} • กราฟิก ${{ high: 'สูง', medium: 'กลาง', low: 'ต่ำ' }[PB.quality.level] || PB.quality.level} • ${x.enough ? (x.ok ? '✅ ผ่าน' : '❌ ไม่ผ่าน') : 'วัดสั้นเกินไป'}` : '';
      }
      const text = last || (race ? box.textContent : 'ตัววัด FPS เปิดอยู่ เริ่มแข่งเพื่อวัด');
      if (box.textContent !== text) box.textContent = text;
    }
  })();
})();
