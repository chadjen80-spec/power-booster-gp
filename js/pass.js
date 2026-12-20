// Daily missions + Season Pass: races and missions give XP, XP climbs pass tiers, tiers hold coin and skin rewards.
// Signed in, the Pass lives on the server (economy.js) and tiers are claimed there; as a guest it's kept in this
// browser. The rules are in js/rules.js.
(function () {
  const PB = window.PB;
  const R = PB.RULES;

  const KEY = 'pb-pass';
  function load() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* storage unavailable or corrupt */ }
    return R.passClean(s);
  }
  const guest = load();
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(guest)); } catch (e) { /* storage unavailable */ } }
  if (R.passRefreshDay(guest)) persist();

  let account = null;   // the server's copy while signed in
  const cur = () => account || guest;
  // today's missions as they stand (the server moves its copy to a new day on the next change)
  const view = () => { const p = cur(); if (p.day !== R.dayKey()) { const v = Object.assign({}, p); R.passRefreshDay(v); return v; } return p; };

  PB.pass = {
    SEASON: { id: R.SEASON.id, name: R.SEASON.name, end: new Date(R.SEASON.end) },
    TIERS: R.TIERS, MAX_XP: R.MAX_XP, PREMIUM_PRODUCT: R.PREMIUM_PRODUCT, ALL_DONE: R.ALL_DONE, tierReward: R.tierReward,
    get xp() { return cur().xp; },
    get tier() { return R.tierOf(cur().xp); },
    // XP earned inside the current tier and the XP that tier needs
    progress() { const xp = cur().xp, t = R.tierOf(xp); return t >= R.TIERS ? null : { into: xp - R.TIER_START[t], need: R.TIER_COST[t] }; },
    get premium() { return cur().premium; },
    daysLeft: () => Math.max(0, Math.ceil((R.SEASON.end - Date.now()) / 86400000)),
    resetIn: () => R.hoursToNextDay(),   // hours until the daily missions change
    missions: () => view().missions.map(m => Object.assign({}, R.MISSIONS.find(x => x.id === m.id), m)),
    get bonusDone() { return view().bonus; },
    isClaimed: (tier, premium) => (premium ? cur().prem : cur().free).includes(tier),
    claimable: (tier, premium) => R.passClaimable(cur(), tier, premium),
    pending: () => R.passPending(cur()),
    // claim one tier, or every claimable tier (tier = 'all'); resolves to the rewards got ({ coins } / { skin })
    async claim(tier, premium) {
      if (account) {
        const r = await PB.econ.post('/api/pass/claim', tier === 'all' ? { all: true } : { tier, premium: !!premium });
        return r.rewards || [];
      }
      const got = [];
      const one = (t, pr) => { const rw = R.passClaim(guest, t, pr); if (rw) { got.push(rw); PB.shop.guestAdd(rw); } };
      if (tier === 'all') { for (let t = 1; t <= R.TIERS; t++) for (const pr of [false, true]) one(t, pr); }
      else one(tier, premium);
      persist();
      return got;
    },
    // a race finished as a guest: race XP plus mission progress, mission coins paid at once
    guestRecordRace({ place, online, stats }) {
      const res = R.passRecordRace(guest, { place, online, stats });
      persist();
      if (res.coins) PB.shop.guestAdd({ coins: res.coins });
      return res;
    },
    // the Boss Stage won as a guest: the daily Boss mission (its coins paid at once)
    guestRecordBoss() {
      const res = R.passRecordBoss(guest);
      persist();
      if (res.coins) PB.shop.guestAdd({ coins: res.coins });
      return res;
    },
    // XP from elsewhere (the tutorial reward, js/profile.js)
    guestAddXp(xp) { guest.xp = Math.min(R.MAX_XP, guest.xp + xp); persist(); },
    guestSave: () => guest,
    setAccount(p) { account = p ? R.passClean(p) : null; },
  };
})();
