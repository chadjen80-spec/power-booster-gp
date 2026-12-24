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
    return s;
  }
  const saved = load();
  let guest = R.passClean(saved);
  let account = null;   // the server's copy while signed in
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(guest)); } catch (e) { /* storage unavailable */ } }
  if (R.passRefreshDay(guest)) persist();
  // a new season for the guest save: rewards reached but not claimed are paid out, then the Pass starts over
  // (an account's save is moved on by the server, economy.js). Returns { season, coins, skins } to tell the player, or null.
  function guestRollover(from = guest) {
    const ended = R.passEnded(from, false);
    if (!ended) return null;
    if (from === guest) { guest = R.passClean(guest); R.passRefreshDay(guest); }
    persist();
    for (const rw of ended.rewards) PB.shop.guestAdd(rw);
    return { season: ended.season, coins: ended.rewards.reduce((n, r) => n + (r.coins || 0), 0), skins: ended.rewards.filter(r => r.skin).map(r => r.skin) };
  }
  let ended = guestRollover(saved);

  const cur = () => account || guest;
  // today's missions as they stand (the server moves its copy to a new day on the next change)
  const view = () => { const p = cur(); if (p.day !== R.dayKey()) { const v = Object.assign({}, p); R.passRefreshDay(v); return v; } return p; };

  PB.pass = {
    get SEASON() { return R.seasonById(cur().season) || R.SEASON; },   // the season of the save being shown
    get NEXT_SEASON() { return R.seasonById(cur().season + 1); },
    TIERS: R.TIERS, MAX_XP: R.MAX_XP, ALL_DONE: R.ALL_DONE,
    get PREMIUM_PRODUCT() { return R.premiumProduct(cur().season); },
    tierReward: (tier, premium) => R.tierReward(tier, premium, cur().season),
    // true when the season on screen has ended and its save must move on (js/game.js asks when a screen opens)
    get stale() { return cur().season < R.SEASON.id; },
    // moves the guest save on if needed; what an ended season paid, once: { season, coins, skins } or null
    takeEnded() { const e = (account ? null : guestRollover()) || ended; ended = null; return e; },
    // character mastery: { xp, level, into, need } (need 0 at the top level)
    mastery(char) {
      const xp = cur().mastery[char] || 0, level = R.masteryLevel(xp), base = R.MASTERY_START[level - 1], next = R.MASTERY_START[level];
      return { xp, level, into: xp - base, need: next ? next - base : 0 };
    },
    get xp() { return cur().xp; },
    get tier() { return R.tierOf(cur().xp); },
    // XP earned inside the current tier and the XP that tier needs
    progress() { const xp = cur().xp, t = R.tierOf(xp); return t >= R.TIERS ? null : { into: xp - R.TIER_START[t], need: R.TIER_COST[t] }; },
    get premium() { return cur().premium; },
    daysLeft: () => Math.max(0, Math.ceil((PB.pass.SEASON.end - Date.now()) / 86400000)),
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
    // a race finished as a guest: race XP plus mission progress and mastery, their coins paid at once
    guestRecordRace({ place, online, stats, char }) {
      const res = R.passRecordRace(guest, { place, online, stats, char });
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
    setAccount(p) { account = p ? R.passRead(p) : null; },
  };
})();
