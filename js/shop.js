// Coins + cosmetic shop: board skins bought with coins earned by racing. Skins only change colors, never stats.
// Signed in, the coins and skins live on the server (economy.js, kept in step by js/econ.js) and every purchase is
// made there; as a guest they're kept in this browser. Prices and rewards come from js/rules.js either way.
(function () {
  const PB = window.PB;
  const R = PB.RULES;

  PB.SKINS = R.SKINS;
  PB.RARITY = R.RARITY;
  // how each real-money product is shown (what it contains: R.PRODUCT_ITEMS; prices: payments.js on the server)
  PB.PRODUCTS = {
    starter: { name: 'Starter Pack', label: 'สกิน เอซ + 🪙 1,000' },
    pass_s1: { name: 'Season Pass พรีเมียม', label: 'ปลดล็อกรางวัลพรีเมียมแล้ว ไปกดรับได้ที่หน้า Pass' },
    pass_s2: { name: 'Season Pass พรีเมียม ซีซัน 2', label: 'ปลดล็อกรางวัลพรีเมียมแล้ว ไปกดรับได้ที่หน้า Pass' },
  };

  // the guest save in this browser
  const KEY = 'pb-shop';
  function load() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* storage unavailable or corrupt */ }
    if (!s || typeof s.coins !== 'number') s = { coins: R.START_COINS, owned: [], skin: 'default' };
    if (!Array.isArray(s.owned)) s.owned = [];
    if (!PB.SKINS.some(k => k.id === s.skin)) s.skin = 'default';
    return s;
  }
  const guest = load();
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(guest)); } catch (e) { /* storage unavailable */ } }

  let account = null;   // { coins, owned, skin } from the server while signed in
  const cur = () => account || guest;
  const listeners = [];
  function changed() { if (!account) persist(); listeners.forEach(f => f()); }

  PB.shop = {
    get coins() { return cur().coins; },
    get skin() { return cur().skin; },
    get signedIn() { return !!account; },
    onChange(f) { listeners.push(f); },
    find: id => PB.SKINS.find(k => k.id === id) || PB.SKINS[0],
    owns: id => id === 'default' || cur().owned.includes(id),
    // buy a coin skin and wear it: 'ok', 'coins' (not enough) or 'error'
    async buy(id) {
      const k = PB.shop.find(id);
      if (!R.coinSkin(k.id) || PB.shop.owns(k.id)) return 'error';
      if (cur().coins < k.price) return 'coins';
      if (account) {
        try { await PB.econ.post('/api/shop/buy', { id }); return 'ok'; }
        catch (e) { return e.status === 402 ? 'coins' : 'error'; }
      }
      guest.coins -= k.price; guest.owned.push(k.id); guest.skin = k.id;
      changed(); return 'ok';
    },
    equip(id) {
      if (!PB.shop.owns(id)) return false;
      cur().skin = PB.shop.find(id).id;
      if (account) PB.econ.post('/api/shop/equip', { id }).catch(e => console.warn('[shop] equip', e));
      changed(); return true;
    },
    // ---- guest only (signed in, the server pays out) ----
    // coins for a race finished as a guest
    guestReward(place, diff, online) { const n = R.raceCoins(place, diff, online); guest.coins += n; changed(); return n; },
    guestAdd(rw) {
      if (rw.coins) guest.coins += rw.coins;
      if (rw.skin && !guest.owned.includes(rw.skin)) guest.owned.push(rw.skin);
      changed();
    },
    guestSave: () => guest,
    // the server's copy while signed in (js/econ.js), or null to go back to the guest save
    setAccount(s) { account = s ? { coins: s.coins, owned: s.owned.slice(), skin: s.skin } : null; listeners.forEach(f => f()); },
    // skins shown in the shop grid: everything for sale (gem skins only where top-ups are on), plus pass and pack skins already owned
    shown: () => PB.SKINS.filter(k => (k.gem ? PB.pay && PB.pay.enabled : !(k.pass || k.pack)) || PB.shop.owns(k.id)),
    // character def with a skin's colors applied (unknown ids fall back to the character's own colors)
    dress(def, skinId) {
      const k = PB.shop.find(skinId);
      if (k.id === 'default') return def;
      return Object.assign({}, def, { board: k.board, boardAccent: k.boardAccent, boardAccent2: k.boardAccent2, flame: k.flame, rainbow: !!k.rainbow, boardSkin: k.id });
    },
    // skin for a bot: sometimes a shop skin, so players see what's on sale
    botSkin: () => (Math.random() < 0.4 ? PB.SKINS[1 + Math.floor(Math.random() * (PB.SKINS.length - 1))].id : 'default'),
  };
})();
