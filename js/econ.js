// Keeps the game in step with a signed-in player's save on the server (economy.js): coins, skins and Season Pass.
// Signed in, the shop and the Pass show the server's copy and every change goes through the server, which checks
// it; signed out, they use the guest save in this browser. Also tells the multiplayer server who is playing, so
// online races it watched can pay out to the account.
(function () {
  const PB = window.PB;
  const acc = PB.account;
  const econ = PB.econ = { listeners: [] };
  // an id for one race, so its reward is paid once
  PB.newId = () => Date.now().toString(36) + '-' + Array.from({ length: 3 }, () => Math.random().toString(36).slice(2, 9)).join('');
  econ.onChange = f => econ.listeners.push(f);
  const changed = () => econ.listeners.forEach(f => f());

  // the server's save, shown everywhere; `granted` lists real-money products just paid out into it
  function apply(save) {
    if (!save) return;
    PB.shop.setAccount(save);
    PB.pass.setAccount(save.pass);
    for (const id of save.granted || []) {
      const prod = PB.PRODUCTS[id];
      if (prod && PB.toast) PB.toast(`🎁 ได้รับ ${prod.name}: ${prod.label}`);
    }
    if (save.ended && econ.onEnded) econ.onEnded(save.ended);   // a new season began: what the last one paid out
    changed();
  }
  econ.apply = apply;
  // a change made on the server; resolves to the whole reply (save included) or throws with .status
  econ.post = async (path, body, limitMs) => {
    const stop = limitMs && window.AbortController ? new AbortController() : null;
    const t = stop && setTimeout(() => stop.abort(), limitMs);
    try {
      const r = await acc.api(path, Object.assign({ method: 'POST', body: JSON.stringify(body || {}) }, stop ? { signal: stop.signal } : {}));
      apply(r.save);
      return r;
    } finally { clearTimeout(t); }
  };

  // a guest who signs in brings their browser progress into the account once (the server caps how much)
  function guestProgress() {
    const s = PB.shop.guestSave(), p = PB.pass.guestSave();
    return s.coins !== PB.RULES.START_COINS || s.owned.length > 0 || p.xp > 0 || Object.keys(p.mastery).length > 0;
  }
  econ.refresh = async () => {
    if (!acc.user) return null;
    let r = await acc.api('/api/save');
    if (!r.save.imported && guestProgress()) {
      const s = PB.shop.guestSave();
      try { r = await acc.api('/api/save/import', { method: 'POST', body: JSON.stringify({ coins: s.coins, owned: s.owned, wear: s.wear, pass: PB.pass.guestSave() }) }); }
      catch (e) { console.warn('[econ] import', e); }
    }
    apply(r.save);
    return r.save;
  };

  // ---------- rewards that wait for the server ----------
  // A result is written down in this browser before it is sent, and stays until the server has answered: with the
  // network down, the server restarting or the tab closed, it is sent again later. Every result has an id and the
  // server pays an id once (economy.js), so sending it twice is safe. Each belongs to the account that earned it.
  const KEY = 'pb-claims', MAX = 20, KEEP_MS = 7 * 86400000, SEND_MS = 90000;   // SEND_MS: a sleeping server needs a minute
  const BACKOFF = [3000, 6000, 15000, 30000, 60000];
  let mem = [], fails = 0, busy = false, timer = null;
  const waiting = new Map();   // id -> { ok, fail, kept } of a results screen in this tab
  function list() { try { const l = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return mem; } }
  function put(l) { mem = l; try { if (l.length) localStorage.setItem(KEY, JSON.stringify(l)); else localStorage.removeItem(KEY); } catch (e) { /* storage off: kept until the tab closes */ } }
  // takes a result off the list; false when it was no longer there (another tab got the answer first)
  function remove(id) { const l = list(), left = l.filter(x => x.id !== id); if (left.length < l.length) put(left); return left.length < l.length; }
  function finish(id, reward, error) {
    const was = remove(id), w = waiting.get(id);
    waiting.delete(id);
    if (w) { if (reward) w.ok(reward); else w.fail(error || new Error('not paid')); }
    else if (was && reward) econ.late(reward);
  }
  // a reward that arrived after its results screen was left
  econ.late = rw => {
    const coins = (rw.coins || 0) + (rw.passCoins || 0);
    if (PB.toast) PB.toast(`🎁 ได้รับรางวัลที่ค้างอยู่: 🪙 +${coins.toLocaleString()}${rw.xp ? ` +${rw.xp} XP` : ''}`);
  };
  // the server paid (or refused) this result another way: the multiplayer server's own message
  econ.settle = (id, reward) => finish(id, reward);
  // resolves to the reward once the server pays, however long that takes; rejects when it says no.
  // kept(queued): it couldn't be paid yet (queued: only because another result was paid a moment ago)
  econ.claim = ({ id, path, body, delay, kept }) => new Promise((ok, fail) => {
    waiting.set(id, { ok, fail, kept });
    const l = list();
    if (!l.some(x => x.id === id)) put(l.concat({ id, uid: acc.user.id, path, body, at: Date.now(), from: Date.now() + (delay || 0), tries: 0 }).slice(-MAX));
    // no answer yet and no error either (a dead connection, a server waking up): say it is safe
    setTimeout(() => { const w = waiting.get(id); if (w && w.kept) w.kept(false); }, (delay || 0) + 8000);
    flush();
  });
  function later(ms) { clearTimeout(timer); timer = setTimeout(flush, ms); }
  async function flush() {
    if (busy || !acc.user) return;
    busy = true;
    try {
      for (;;) {
        const now = Date.now(), mine = list().filter(x => acc.user && x.uid === acc.user.id);
        for (const x of mine) if (now - x.at > KEEP_MS) finish(x.id, null);
        const due = mine.filter(x => now - x.at <= KEEP_MS), x = due.find(q => !(q.from > now));
        if (!x) { if (due.length) later(Math.max(500, Math.min(...due.map(q => q.from)) - now)); return; }
        put(list().map(q => (q.id === x.id ? Object.assign(q, { tries: q.tries + 1 }) : q)));
        try {
          const r = await econ.post(x.path, Object.assign({}, x.body, { id: x.id, again: x.tries > 0 }), SEND_MS);
          fails = 0;
          finish(x.id, r.reward);
        } catch (e) {
          if ([400, 404, 409].includes(e.status)) { finish(x.id, null, e); continue; }   // asking again won't change the answer
          for (const q of due) { const w = waiting.get(q.id); if (w && w.kept && !(q.from > Date.now())) w.kept(e.status === 429); }   // the ones behind it wait too
          later(e.status === 429 ? (e.wait || 40000) + 300 : BACKOFF[Math.min(fails++, BACKOFF.length - 1)]);
          return;
        }
      }
    } finally { busy = false; }
  }
  // back online, or back in the game: no need to wait for the timer
  const soon = () => { if (fails) { fails = 0; flush(); } };
  addEventListener('online', soon);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(); });

  // a race against bots, or a Boss Stage run, finished signed in: the server pays out (rate-limited, capped per day).
  // Also an online race whose reward never came: same id, so the server answers with what it paid, or pays it as a
  // race against bots if the finish never reached it
  econ.soloRace = ({ id, place, diff, stats, char, boss, delay, kept }) =>
    econ.claim({ id, path: '/api/race/solo', body: { place, diff, stats, char, boss: !!boss }, delay, kept });

  // the multiplayer server learns who is playing whenever the socket opens or the player signs in or out
  PB.net.hello = async () => ({ t: 'hello', token: acc.enabled && acc.user ? await acc.token() : null });
  async function sayHello() { if (PB.net.connected()) PB.net.send(await PB.net.hello()); }

  econ.ready = (async () => {
    await acc.ready;
    if (!acc.enabled) return;
    acc.onChange(() => {
      sayHello().catch(() => {});
      if (acc.user) econ.refresh().catch(e => console.warn('[econ] refresh', e)).then(flush);
      else { PB.shop.setAccount(null); PB.pass.setAccount(null); changed(); }
    });
    if (acc.user) await econ.refresh().catch(e => console.warn('[econ] refresh', e));
    flush();   // results left over from last time
  })();
})();
