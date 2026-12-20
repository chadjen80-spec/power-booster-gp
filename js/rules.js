// Game economy rules shared by the browser (js/shop.js, js/pass.js) and the game server (economy.js, server.js):
// skins and prices, race coins, daily missions and the Season Pass. The server applies them to signed-in players'
// saves, so nothing here can be changed from a player's browser to earn more. Pure data and pure functions only.
(function (root) {
  const R = {};

  R.RARITY = { common: 'ธรรมดา', rare: 'หายาก', epic: 'มหากาพย์', legend: 'ตำนาน' };
  // board / boardAccent / flame override the character's own colors; rainbow cycles the flame color
  R.SKINS = [
    { id: 'default', name: 'สีประจำตัว', rarity: 'common', price: 0 },
    { id: 'neon', name: 'นีออนฟ้า', rarity: 'common', price: 150, board: 0x0a1a2a, boardAccent: 0x22f0ff, flame: 0x22f0ff },
    { id: 'sakura', name: 'ซากุระ', rarity: 'common', price: 250, board: 0xffc0dc, boardAccent: 0xff5aa8, flame: 0xff8ad0 },
    { id: 'mint', name: 'มินต์ช็อก', rarity: 'common', price: 300, board: 0x9af0d0, boardAccent: 0x3a2418, flame: 0x7affd0 },
    { id: 'lava', name: 'ลาวา', rarity: 'rare', price: 400, board: 0x2a0a06, boardAccent: 0xff5a1a, flame: 0xff3a10 },
    { id: 'ocean', name: 'คลื่นทะเล', rarity: 'rare', price: 450, board: 0x0a4a8a, boardAccent: 0xffffff, flame: 0x4ad0ff },
    { id: 'songkran', name: 'สงกรานต์', rarity: 'rare', price: 600, board: 0x2ad0ff, boardAccent: 0xffe04a, flame: 0x7af7ff },
    { id: 'midnight', name: 'มิดไนท์', rarity: 'epic', price: 800, board: 0x0a0a14, boardAccent: 0x8a4aff, flame: 0xb07aff },
    { id: 'gold', name: 'ทองคำ', rarity: 'epic', price: 1200, board: 0xd4a020, boardAccent: 0xfff0a0, flame: 0xffd23a },
    { id: 'rainbow', name: 'สายรุ้ง', rarity: 'legend', price: 2000, board: 0xffffff, boardAccent: 0xff3ad0, flame: 0xffffff, rainbow: true },
    // Season Pass rewards: not sold in the shop
    { id: 'pass_bubble', name: 'บับเบิ้ลกัม', rarity: 'rare', pass: true, board: 0xff8ad8, boardAccent: 0x7af7ff, flame: 0xff9aff },
    { id: 's1_aurora', name: 'ออโรร่า', rarity: 'epic', pass: true, board: 0x0a2a3a, boardAccent: 0x3affb0, flame: 0x7affe0 },
    { id: 's1_cyber', name: 'ไซเบอร์', rarity: 'epic', pass: true, board: 0x101018, boardAccent: 0xff2a6a, flame: 0xff3ad0 },
    { id: 's1_phoenix', name: 'ฟีนิกซ์', rarity: 'legend', pass: true, board: 0x3a0a00, boardAccent: 0xffb020, flame: 0xff6a10 },
    { id: 's1_galaxy', name: 'กาแล็กซี', rarity: 'legend', pass: true, board: 0x140a3a, boardAccent: 0xffffff, flame: 0xffffff, rainbow: true },
    // bought with 💎 Gems (real-money top-up); the gem prices are set on the server (GEM_ITEMS in payments.js)
    { id: 'g_holo', name: 'โฮโลแกรม', rarity: 'epic', gem: true, board: 0xd8e8ff, boardAccent: 0x7af0ff, boardAccent2: 0xff8af0, flame: 0xb8f4ff },
    { id: 'g_jade', name: 'มังกรหยก', rarity: 'legend', gem: true, board: 0x0a3a2a, boardAccent: 0xffd23a, boardAccent2: 0x3affa0, flame: 0x3affb0 },
    { id: 'g_thunder', name: 'ราชันสายฟ้า', rarity: 'legend', gem: true, board: 0x0a0a2a, boardAccent: 0xffe04a, boardAccent2: 0x4a8aff, flame: 0x9ab8ff },
    // Starter Pack (real money): not sold for coins
    { id: 'starter_ace', name: 'เอซ', rarity: 'legend', pack: true, board: 0x111111, boardAccent: 0xffd23a, flame: 0xff4a2a },
  ];
  R.skin = id => R.SKINS.find(k => k.id === id) || null;
  R.coinSkin = id => { const k = R.skin(id); return !!k && k.price > 0 && !k.pass && !k.pack && !k.gem; };
  // what each real-money product gives; prices are set on the server (payments.js)
  R.PRODUCT_ITEMS = {
    starter: { coins: 1000, skin: 'starter_ace' },
    pass_s1: { passSeason: 1 },
  };

  // ---------- coins for racing ----------
  R.START_COINS = 200;                                // enough for a first skin right away
  const PLACE_COINS = [100, 80, 65, 55, 45, 40, 35, 30];   // finishing 1st..8th
  const DIFF_MUL = [0.8, 1, 1.3];                      // bot difficulty
  const ONLINE_MUL = 1.2;
  const placeIdx = p => Math.max(0, Math.min(7, (p | 0) - 1));
  R.raceCoins = (place, diff, online) =>
    Math.round(PLACE_COINS[placeIdx(place)] * DIFF_MUL[Math.max(0, Math.min(2, diff | 0))] * (online ? ONLINE_MUL : 1));

  // ---------- daily missions + Season Pass ----------
  // the season ends at 23:59:59 Thailand time (UTC+7) on the last day
  R.SEASON = { id: 1, name: 'NEON SUMMER', end: Date.UTC(2026, 11, 31, 16, 59, 59) };
  R.TIERS = 30;
  // XP to reach each tier: cheap first tiers so new players level up on day one, then ~6 weeks in total
  // at 5 races a day with every mission done
  const TIER_COST = R.TIER_COST = [150, 300, 500, 800, 1100].concat(Array(R.TIERS - 5).fill(1650));
  const TIER_START = R.TIER_START = TIER_COST.reduce((a, c, i) => (a.push(a[i] + c), a), [0]);   // total XP at tier 0..TIERS
  R.MAX_XP = TIER_START[R.TIERS];
  const XP_PLACE = [130, 115, 100, 90, 80, 70, 65, 60];   // race XP for 1st..8th
  R.PREMIUM_PRODUCT = 'pass_s' + R.SEASON.id;
  R.ALL_DONE = { xp: 200, coins: 100 };                    // bonus for finishing all three missions of the day

  // a mission counts a race stat up to its target
  R.MISSIONS = [
    { id: 'races', stat: 'races', target: 3, xp: 150, coins: 50, text: 'ลงแข่งให้จบ 3 รอบ' },
    { id: 'top3', stat: 'top3', target: 2, xp: 180, coins: 60, text: 'จบใน 3 อันดับแรก 2 ครั้ง' },
    { id: 'win', stat: 'wins', target: 1, xp: 250, coins: 80, text: 'ชนะที่ 1 หนึ่งครั้ง' },
    { id: 'maxboost', stat: 'maxboost', target: 3, xp: 150, coins: 50, text: 'ขึ้น MAX BOOST (Lv.3) 3 ครั้ง' },
    { id: 'items', stat: 'items', target: 8, xp: 150, coins: 50, text: 'ใช้ไอเทม 8 ครั้ง' },
    { id: 'drift', stat: 'drift', target: 10, xp: 150, coins: 50, text: 'ดริฟต์จนได้เทอร์โบ 10 ครั้ง' },
    { id: 'air', stat: 'air', target: 5, xp: 150, coins: 50, text: 'ลอยตัวจากแท่นกระโดดแล้วได้บูสต์ตอนลงพื้น 5 ครั้ง' },
    { id: 'boxes', stat: 'boxes', target: 15, xp: 150, coins: 50, text: 'เก็บกล่องไอเทม 15 กล่อง' },
    { id: 'online', stat: 'online', target: 1, xp: 250, coins: 80, text: 'แข่งออนไลน์กับเพื่อน 1 รอบ' },
    // the daily Boss Stage mission: one of every day's three (R.pickMissions), counted by R.passRecordBoss
    { id: 'boss', stat: 'boss', target: 1, xp: 250, coins: 80, text: 'ชนะด่านบอส 🐟 1 ครั้ง', daily: true },
  ];
  // the most of each race stat one 3-lap race can plausibly give; anything above is cut down to this
  const STAT_MAX = { maxboost: 10, items: 25, drift: 45, air: 25, boxes: 30 };
  R.cleanStats = s => {
    const out = {};
    for (const k in STAT_MAX) { const v = s && Number(s[k]); out[k] = Number.isFinite(v) ? Math.max(0, Math.min(STAT_MAX[k], Math.floor(v))) : 0; }
    return out;
  };

  // reward for each tier on both tracks: { coins } or { skin }, or null for an empty free slot
  R.tierReward = (tier, premium) => {
    if (premium) {
      const skin = { 1: 's1_aurora', 10: 's1_cyber', 20: 's1_phoenix', 30: 's1_galaxy' }[tier];
      return skin ? { skin } : { coins: tier % 5 === 0 ? 300 : 100 };
    }
    if (tier === 15) return { skin: 'pass_bubble' };
    if (tier % 5 === 0) return { coins: 150 };
    return tier % 2 === 0 ? { coins: 50 } : null;
  };
  R.tierOf = xp => { let t = 0; while (t < R.TIERS && xp >= TIER_START[t + 1]) t++; return t; };

  // the day in Thailand ('2026-12-02'): missions change at midnight Thailand time for everyone
  const TH = 7 * 3600e3;
  R.dayKey = (now = Date.now()) => new Date(now + TH).toISOString().slice(0, 10);
  R.hoursToNextDay = (now = Date.now()) => Math.ceil((86400e3 - ((now + TH) % 86400e3)) / 3600e3);
  // the same three missions for everyone on a given day: the Boss Stage mission every day, plus two from the rest
  R.pickMissions = day => {
    let h = 2166136261;
    for (const c of day) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    const pool = R.MISSIONS.filter(m => !m.daily), out = R.MISSIONS.filter(m => m.daily).map(m => m.id);
    while (out.length < 3) { h = Math.imul(h ^ (h >>> 13), 1274126177); out.push(pool.splice((h >>> 0) % pool.length, 1)[0].id); }
    return out.map(id => ({ id, prog: 0, done: false }));
  };

  // a player's Season Pass progress: { season, xp, free: [tiers claimed], prem: [...], premium, day, missions, bonus }
  R.passFresh = () => ({ season: R.SEASON.id, xp: 0, free: [], prem: [], premium: false, day: '', missions: [], bonus: false });
  // a save from an older season (or a broken one) starts over; returns a usable pass object
  R.passClean = p => {
    if (!p || typeof p !== 'object' || p.season !== R.SEASON.id) return R.passFresh();
    const tiers = a => (Array.isArray(a) ? a.filter(t => Number.isInteger(t) && t >= 1 && t <= R.TIERS) : []);
    const xp = Number.isFinite(p.xp) ? Math.max(0, Math.min(R.MAX_XP, Math.floor(p.xp))) : 0;
    const missions = Array.isArray(p.missions) ? p.missions.filter(m => m && R.MISSIONS.some(x => x.id === m.id)).slice(0, 3)
      .map(m => ({ id: m.id, prog: Math.max(0, m.prog | 0), done: !!m.done })) : [];
    return { season: R.SEASON.id, xp, free: tiers(p.free), prem: tiers(p.prem), premium: !!p.premium,
      day: typeof p.day === 'string' ? p.day : '', missions: missions.length === 3 ? missions : [], bonus: !!p.bonus };
  };
  // new day: new missions. Returns true when the missions changed.
  R.passRefreshDay = (p, now) => {
    const d = R.dayKey(now);
    if (p.day === d && p.missions.length === 3) return false;
    p.day = d; p.missions = R.pickMissions(d); p.bonus = false;
    return true;
  };
  // a finished race: race XP plus mission progress. Changes p; returns what was earned (mission coins are paid by the caller).
  R.passRecordRace = (p, { place, online, stats }, now) => {
    R.passRefreshDay(p, now);
    const tierBefore = R.tierOf(p.xp);
    const all = Object.assign(R.cleanStats(stats), { races: 1, top3: place <= 3 ? 1 : 0, wins: place === 1 ? 1 : 0, online: online ? 1 : 0 });
    return missionProgress(p, all, Math.round(XP_PLACE[placeIdx(place)] * (online ? ONLINE_MUL : 1)), tierBefore);
  };
  // the Boss Stage won: it counts for the Boss mission only (no race XP, the stage pays its own coins)
  R.passRecordBoss = (p, now) => {
    R.passRefreshDay(p, now);
    return missionProgress(p, { boss: 1 }, 0, R.tierOf(p.xp));
  };
  // missions moved on by `all` (stat -> amount), plus `xp` earned anyway; changes p
  function missionProgress(p, all, xp, tierBefore) {
    let coins = 0;
    const completed = [];
    for (const m of p.missions) {
      if (m.done) continue;
      const def = R.MISSIONS.find(x => x.id === m.id);
      m.prog = Math.min(def.target, m.prog + (all[def.stat] || 0));
      if (m.prog >= def.target) { m.done = true; xp += def.xp; coins += def.coins; completed.push(def.text); }
    }
    if (!p.bonus && p.missions.every(m => m.done)) { p.bonus = true; xp += R.ALL_DONE.xp; coins += R.ALL_DONE.coins; completed.push('ทำภารกิจครบทั้ง 3 ข้อ'); }
    p.xp = Math.min(R.MAX_XP, p.xp + xp);
    return { xp, coins, completed, tierBefore, tierAfter: R.tierOf(p.xp) };
  }
  R.passClaimable = (p, tier, premium) => tier >= 1 && tier <= R.tierOf(p.xp) && !!R.tierReward(tier, premium) &&
    !(premium ? p.prem : p.free).includes(tier) && (!premium || p.premium);
  // marks a tier claimed and returns its reward ({ coins } or { skin }), or null; the caller hands the reward out
  R.passClaim = (p, tier, premium) => {
    if (!R.passClaimable(p, tier, premium)) return null;
    (premium ? p.prem : p.free).push(tier);
    return R.tierReward(tier, premium);
  };
  R.passPending = p => { let n = 0; for (let t = 1; t <= R.TIERS; t++) for (const pr of [false, true]) if (R.passClaimable(p, t, pr)) n++; return n; };

  // ---------- player profile (set up when a new player starts: js/game.js onboarding, profile.js on the server) ----------
  // finishing the whole tutorial without skipping a step pays this once per account (or once per browser as a guest)
  R.TUTORIAL_REWARD = { coins: 300, xp: 150 };
  // the countries a player can pick; the flag follows their name in the Ranked leaderboard
  R.COUNTRIES = [
    ['TH', 'ไทย'], ['LA', 'ลาว'], ['KH', 'กัมพูชา'], ['MM', 'เมียนมา'], ['VN', 'เวียดนาม'], ['MY', 'มาเลเซีย'], ['SG', 'สิงคโปร์'],
    ['ID', 'อินโดนีเซีย'], ['PH', 'ฟิลิปปินส์'], ['BN', 'บรูไน'], ['JP', 'ญี่ปุ่น'], ['KR', 'เกาหลีใต้'], ['CN', 'จีน'], ['TW', 'ไต้หวัน'],
    ['HK', 'ฮ่องกง'], ['IN', 'อินเดีย'], ['AU', 'ออสเตรเลีย'], ['NZ', 'นิวซีแลนด์'], ['US', 'สหรัฐอเมริกา'], ['CA', 'แคนาดา'],
    ['GB', 'สหราชอาณาจักร'], ['DE', 'เยอรมนี'], ['FR', 'ฝรั่งเศส'], ['BR', 'บราซิล'], ['OTHER', 'อื่นๆ'],
  ];
  R.country = c => (R.COUNTRIES.some(x => x[0] === c) ? c : null);
  // a country code as a flag emoji (🇹🇭); 'OTHER' and unknown codes show a white flag
  R.flag = c => (R.country(c) && c !== 'OTHER' ? String.fromCodePoint(...[...c].map(ch => 0x1f1e6 + ch.charCodeAt(0) - 65)) : '🏳️');
  R.GENDERS = ['m', 'f'];
  // a racer's name: 2-14 characters, no markup characters, no leading/trailing spaces; null if it can't be used
  R.cleanProfileName = n => {
    const s = String(n == null ? '' : n).replace(/[<>&"'`\u0000-\u001f\u200b-\u200f\u2028-\u202e]/g, '').replace(/\s+/g, ' ').trim();
    return [...s].length >= 2 && [...s].length <= 14 ? s : null;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = R;
  else (root.PB = root.PB || {}).RULES = R;
})(typeof window !== 'undefined' ? window : this);
