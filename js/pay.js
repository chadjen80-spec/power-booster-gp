// Real-money purchases (web version): pay on Stripe Checkout as a signed-in player (js/account.js), then the items
// arrive from the server's purchase record (payments.js). Off in the Android app and when the server has no keys.
(function () {
  const PB = window.PB;
  const acc = PB.account;
  const OFFER_HOURS = 72;

  // gems: 💎 balance on the server (null until known); gemItems: item -> price in gems; bonus: pack -> first top-up still doubles
  const pay = PB.pay = { enabled: false, bought: new Set(), products: {}, onChange: null, gems: null, gemItems: {}, bonus: {}, history: [] };
  Object.defineProperty(pay, 'user', { get: () => acc.user });
  pay.login = email => acc.login(email);
  pay.logout = () => acc.logout();

  // the Starter Pack offer runs for 72 hours from the first time this device opened the game
  const firstSeen = (() => {
    try {
      let t = +localStorage.getItem('pb-first');
      if (!t) { t = Date.now(); localStorage.setItem('pb-first', t); }
      return t;
    } catch (e) { return Date.now(); }
  })();
  pay.offerLeft = () => Math.max(0, firstSeen + OFFER_HOURS * 3600e3 - Date.now());
  pay.offerOpen = () => pay.enabled && !pay.bought.has('starter') && pay.offerLeft() > 0;
  pay.priceText = id => { const p = pay.products[id]; return p ? `${(p.amount / 100).toLocaleString()} บาท` : ''; };

  const changed = () => { if (pay.onChange) pay.onChange(); };
  function toast(text) {
    const t = document.getElementById('toast');
    t.textContent = text; t.classList.add('show');
    clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('show'), 6000);
  }
  PB.toast = toast;

  // what the account has bought; the server pays it out into the account's save (economy.js), which js/econ.js shows
  function apply(list) {
    const fresh = list.some(p => !pay.bought.has(p.product));
    for (const p of list) pay.bought.add(p.product);
    changed();
    if (fresh) PB.econ.refresh().catch(e => console.warn('[pay] save', e));
  }
  pay.sync = async () => { if (acc.user) apply((await acc.api('/api/purchases')).purchases); };

  // ---------- 💎 Gems ----------
  pay.gemPacks = () => Object.keys(pay.products).filter(id => pay.products[id].gems)
    .map(id => Object.assign({ id, x2: !!pay.bonus[id] }, pay.products[id])).sort((a, b) => a.amount - b.amount);
  // the server's word on the wallet (skins bought with gems show up in the account's save, js/econ.js)
  function setWallet(w) {
    pay.gems = w.gems; pay.bonus = w.bonus || {}; pay.history = w.history || [];
    changed();
  }
  pay.syncWallet = async () => { if (acc.user) setWallet(await acc.api('/api/wallet')); };
  // buy an item with gems; throws with .status 402 (not enough gems) or 409 (already owned), after refreshing the wallet
  pay.buyItem = async item => {
    try { setWallet(await acc.api('/api/gems/buy', { method: 'POST', body: JSON.stringify({ item }) })); }
    catch (e) { if (e.status === 402 || e.status === 409) await pay.syncWallet().catch(() => {}); throw e; }
    await PB.econ.refresh();
  };
  pay.buy = async product => {
    if (PB.ev) PB.ev('buy_click', { p: product });   // playtest metrics: interest in paying (docs/METRICS.md)
    const { url } = await acc.api('/api/checkout', { method: 'POST', body: JSON.stringify({ product }) });
    location.href = url;
  };

  // back from Stripe Checkout: ?paid=<session id> or ?paid=cancel
  async function handleReturn() {
    const q = new URLSearchParams(location.search), sid = q.get('paid');
    if (!sid) return;
    q.delete('paid');
    history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : ''));
    if (sid === 'cancel') { toast('ยกเลิกการชำระเงินแล้ว'); return; }
    if (!acc.user) return;
    // PromptPay can take a little while to clear, so ask a few times
    for (let i = 0; i < 6; i++) {
      try {
        const r = await acc.api('/api/confirm', { method: 'POST', body: JSON.stringify({ session: sid }) });
        apply(r.purchases);
        if (r.paid) {
          await PB.econ.refresh().catch(e => console.warn('[pay] save', e));   // Starter Pack / Pass premium
          const before = pay.gems;
          await pay.syncWallet().catch(e => console.warn('[pay] wallet', e));
          if (pay.gems > before) toast(`💎 เติมสำเร็จ +${(pay.gems - before).toLocaleString()} Gems (คงเหลือ ${pay.gems.toLocaleString()})`);
          return;
        }
      } catch (e) { console.warn('[pay] confirm', e); }
      await new Promise(ok => setTimeout(ok, 2500));
    }
    toast('ยังไม่ได้รับการยืนยันการชำระเงิน ของจะเข้าเองเมื่อชำระสำเร็จ (เปิดเกมใหม่ภายหลัง)');
  }

  pay.ready = (async () => {
    await acc.ready;
    if (!acc.enabled || !acc.config.payments) return;
    pay.products = acc.config.products || {};
    pay.gemItems = acc.config.gemItems || {};
    pay.enabled = true;
    acc.onChange(() => {
      pay.bought.clear(); pay.gems = null; pay.bonus = {}; pay.history = [];
      changed();
      if (acc.user) { pay.sync().catch(e => console.warn('[pay] sync', e)); pay.syncWallet().catch(e => console.warn('[pay] wallet', e)); }
    });
    changed();
    if (acc.user) {
      await pay.sync().catch(e => console.warn('[pay] sync', e));
      await pay.syncWallet().catch(e => console.warn('[pay] wallet', e));
    }
    await handleReturn();
  })();
})();
