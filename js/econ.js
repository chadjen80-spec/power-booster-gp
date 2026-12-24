// Keeps the game in step with a signed-in player's save on the server (economy.js): coins, skins and Season Pass.
// Signed in, the shop and the Pass show the server's copy and every change goes through the server, which checks
// it; signed out, they use the guest save in this browser. Also tells the multiplayer server who is playing, so
// online races it watched can pay out to the account.
(function () {
  const PB = window.PB;
  const acc = PB.account;
  const econ = PB.econ = { listeners: [] };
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
  econ.post = async (path, body) => {
    const r = await acc.api(path, { method: 'POST', body: JSON.stringify(body || {}) });
    apply(r.save);
    return r;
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

  // a race against bots, or a Boss Stage run, finished signed in: the server pays out (rate-limited, capped per day)
  econ.soloRace = async ({ place, diff, stats, char, boss }) => (await econ.post('/api/race/solo', { place, diff, stats, char, boss: !!boss })).reward;

  // the multiplayer server learns who is playing whenever the socket opens or the player signs in or out
  PB.net.hello = async () => ({ t: 'hello', token: acc.enabled && acc.user ? await acc.token() : null });
  async function sayHello() { if (PB.net.connected()) PB.net.send(await PB.net.hello()); }

  econ.ready = (async () => {
    await acc.ready;
    if (!acc.enabled) return;
    acc.onChange(() => {
      sayHello().catch(() => {});
      if (acc.user) econ.refresh().catch(e => console.warn('[econ] refresh', e));
      else { PB.shop.setAccount(null); PB.pass.setAccount(null); changed(); }
    });
    if (acc.user) await econ.refresh().catch(e => console.warn('[econ] refresh', e));
  })();
})();
