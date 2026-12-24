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
    if (!s || typeof s.coins !== 'number') s = { coins: R.START_COINS, owned: [], skin: 'default', wear: {} };
    s.wear = R.wearClean(s.wear);
    if (!Array.isArray(s.owned)) s.owned = [];
    if (!PB.SKINS.some(k => k.id === s.skin)) s.skin = 'default';
    return s;
  }
  const guest = load();
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(guest)); } catch (e) { /* storage unavailable */ } }

  let account = null;   // { coins, owned, skin, wear } from the server while signed in
  const rank = k => (k.id === 'default' ? 0 : k.deck ? 1 : 2);
  const cur = () => account || guest;
  const listeners = [];
  function changed() { if (!account) persist(); listeners.forEach(f => f()); }

  PB.shop = {
    get coins() { return cur().coins; },
    get skin() { return cur().skin; },
    get signedIn() { return !!account; },
    onChange(f) { listeners.push(f); },
    // outfits: one per character ('' = the character's own clothes), worn along with any board skin
    outfit: char => { const id = cur().wear[char]; return id && PB.shop.owns(id) ? id : ''; },
    outfitsOf: char => R.OUTFITS.filter(o => o.char === char && (!o.gem || (PB.pay && PB.pay.enabled) || PB.shop.owns(o.id))),
    takeOff(char) {
      delete cur().wear[char];
      if (account) PB.econ.post('/api/shop/equip', { char }).catch(e => console.warn('[shop] equip', e));
      changed();
    },
    find: id => R.outfit(id) || PB.SKINS.find(k => k.id === id) || PB.SKINS[0],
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
      guest.coins -= k.price; guest.owned.push(k.id);
      if (k.char) guest.wear[k.char] = k.id; else guest.skin = k.id;
      changed(); return 'ok';
    },
    equip(id) {
      if (!PB.shop.owns(id)) return false;
      const k = PB.shop.find(id);
      if (k.char) cur().wear[k.char] = k.id; else cur().skin = k.id;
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
    setAccount(s) { account = s ? { coins: s.coins, owned: s.owned.slice(), skin: s.skin, wear: R.wearClean(s.pass && s.pass.wear) } : null; listeners.forEach(f => f()); },
    // skins shown in the shop grid: everything for sale (gem skins only where top-ups are on), plus pass and pack skins already owned
    shown: () => PB.SKINS.filter(k => (k.gem ? PB.pay && PB.pay.enabled : !(k.pass || k.pack)) || PB.shop.owns(k.id))
      .sort((a, b) => rank(a) - rank(b)),   // the character's own colours, then boards with a picture, then plain colours
    // character def with a skin's colors applied (unknown ids fall back to the character's own colors)
    // and, when given, one of its outfits
    dress(def, skinId, outfitId) {
      const k = R.skin(skinId) || PB.SKINS[0], o = outfitId && R.outfit(outfitId);
      if (o && o.char === def.id) def = Object.assign({}, def, { outfit: o, shirt: o.shirt, pants: o.pants, shoes: o.shoes, accent: o.accent }, o.hair === undefined ? {} : { hair: o.hair, hairTip: undefined });
      if (k.id === 'default') return def;
      return Object.assign({}, def, { board: k.board, boardAccent: k.boardAccent, boardAccent2: k.boardAccent2, flame: k.flame, rainbow: !!k.rainbow, deck: k.deck, trim: k.trim, boardSkin: k.id });
    },
    // an outfit for a bot, now and then
    botOutfit(char) { const l = R.OUTFITS.filter(o => o.char === char); return l.length && Math.random() < 0.35 ? l[Math.floor(Math.random() * l.length)].id : ''; },
    // skin for a bot: sometimes a shop skin, so players see what's on sale
    botSkin: () => (Math.random() < 0.4 ? PB.SKINS[1 + Math.floor(Math.random() * (PB.SKINS.length - 1))].id : 'default'),
  };
})();
