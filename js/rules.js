// Game economy rules shared by the browser (js/shop.js, js/pass.js) and the game server (economy.js, server.js):
// skins and prices, race coins, daily missions and the Season Pass. The server applies them to signed-in players'
// saves, so nothing here can be changed from a player's browser to earn more. Pure data and pure functions only.
(function (root) {
  const R = {};

  R.COUNTDOWN_MS = 3200;   // elapsed time from the starting grid to GO, shared with the server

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
    { id: 's2_pearl', name: 'ไข่มุก', rarity: 'rare', pass: true, board: 0xf4f0ff, boardAccent: 0x8ad8ff, flame: 0xc8f0ff },
    { id: 's2_tide', name: 'คลื่นยักษ์', rarity: 'epic', pass: true, board: 0x06283a, boardAccent: 0x2affd8, flame: 0x3ae0ff },
    { id: 's2_coral', name: 'ปะการังไฟ', rarity: 'epic', pass: true, board: 0x3a1030, boardAccent: 0xff7a5a, flame: 0xff9a7a },
    { id: 's2_storm', name: 'พายุสมุทร', rarity: 'legend', pass: true, board: 0x101a2e, boardAccent: 0xffe66a, boardAccent2: 0x4a9aff, flame: 0x9ac8ff },
    { id: 's2_leviathan', name: 'เลเวียธาน', rarity: 'legend', pass: true, board: 0x04201c, boardAccent: 0x3affa8, boardAccent2: 0xb04aff, flame: 0x5affc8, rainbow: true },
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
    pass_s2: { passSeason: 2 },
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
  // Seasons follow each other by date, for the Pass and Ranked alike: the next one opens by itself when the last ends, with
  // no restart or deploy. Each ends at 23:59:59 Thailand time (UTC+7) on its last day. skins: the Pass skins, free (tier 15)
  // and premium (tiers 1, 10, 20, 30). A new season also needs its product in payments.js, PB.PRODUCTS and PRODUCT_ITEMS.
  R.SEASONS = [
    { id: 1, name: 'NEON SUMMER', end: Date.UTC(2026, 11, 31, 16, 59, 59), skins: { free: 'pass_bubble', prem: ['s1_aurora', 's1_cyber', 's1_phoenix', 's1_galaxy'] } },
    { id: 2, name: 'OCEAN STORM', end: Date.UTC(2027, 2, 31, 16, 59, 59), skins: { free: 's2_pearl', prem: ['s2_tide', 's2_coral', 's2_storm', 's2_leviathan'] } },
  ];
  // the season running at `now`; after the last one it stays the last (Ranked then closes its queue)
  R.seasonAt = (now = Date.now()) => R.SEASONS.find(s => now <= s.end) || R.SEASONS[R.SEASONS.length - 1];
  R.seasonById = id => R.SEASONS.find(s => s.id === id) || null;
  Object.defineProperty(R, 'SEASON', { get: () => R.seasonAt(), enumerable: true });
  R.TIERS = 30;
  // XP to reach each tier: cheap first tiers so new players level up on day one, then ~6 weeks in total
  // at 5 races a day with every mission done
  const TIER_COST = R.TIER_COST = [150, 300, 500, 800, 1100].concat(Array(R.TIERS - 5).fill(1650));
  const TIER_START = R.TIER_START = TIER_COST.reduce((a, c, i) => (a.push(a[i] + c), a), [0]);   // total XP at tier 0..TIERS
  R.MAX_XP = TIER_START[R.TIERS];
  const XP_PLACE = [130, 115, 100, 90, 80, 70, 65, 60];   // race XP for 1st..8th
  R.premiumProduct = season => 'pass_s' + season;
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
  R.tierReward = (tier, premium, season = R.SEASON.id) => {
    const { free, prem } = (R.seasonById(season) || R.SEASON).skins;
    if (premium) {
      const skin = { 1: prem[0], 10: prem[1], 20: prem[2], 30: prem[3] }[tier];
      return skin ? { skin } : { coins: tier % 5 === 0 ? 300 : 100 };
    }
    if (tier === 15) return { skin: free };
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

  // ---------- character mastery ----------
  // Racing with a character earns that character's own XP; levels unlock looks (a title, a jet colour, a name frame) and a
  // few coins, never stats. It is kept inside the pass object (so it needs no database column) but lasts across seasons.
  const MASTERY_START = R.MASTERY_START = [0, 100, 300, 600, 1000, 1500, 2200, 3100, 4200, 5500];   // total XP at level 1..10
  R.MASTERY_MAX = MASTERY_START.length;
  R.MASTERY_AT = { title: 3, flame: 5, frame: 7, master: 10 };   // the level each look unlocks at (master: second title and jet colour)
  R.MASTERY_COINS = { 2: 50, 4: 100, 6: 150, 8: 200, 9: 250 };
  const MASTERY_PLACE = [100, 90, 80, 75, 70, 65, 60, 50];       // XP for 1st..8th
  // by character id: titles and jet colours for levels 3 / 5 and 10
  R.MASTERY = {
    nova: { titles: ['ดาวรุ่งไซเบอร์', 'ซูเปอร์สตาร์แห่งโลกนีออน'], flames: [0xb48aff, 0xff7af0] },
    blaze: { titles: ['นักล่าเปลวเพลิง', 'ราชันเพลิงนิรันดร์'], flames: [0xff4a10, 0xffe04a] },
    frost: { titles: ['อัศวินหิมะ', 'จอมทัพเหมันต์'], flames: [0x4ab0ff, 0xe8fbff] },
    leaf: { titles: ['ผู้พิทักษ์ป่า', 'จิตวิญญาณแห่งพงไพร'], flames: [0x4aff7a, 0xf0ff5a] },
    ruby: { titles: ['แม่มดสายฟ้า', 'มหาจอมเวทแดง'], flames: [0xff2a5a, 0xffc04a] },
    dusk: { titles: ['เงาแห่งรัตติกาล', 'เจ้าแห่งเงานีออน'], flames: [0x22e6ff, 0xff2bd6] },
    sky: { titles: ['ดีเจพายุ', 'ราชินีแห่งสายลม'], flames: [0xff8ad0, 0x7af7ff] },
    sunny: { titles: ['แสงแรกแห่งวัน', 'สุริยันผู้ไม่แพ้'], flames: [0xff9a2a, 0xffffc0] },
  };
  const isChar = c => typeof c === 'string' && Object.prototype.hasOwnProperty.call(R.MASTERY, c);
  R.masteryLevel = xp => { let l = 1; while (l < R.MASTERY_MAX && xp >= MASTERY_START[l]) l++; return l; };
  // { char: xp } with only real characters and sensible numbers
  R.masteryClean = (m, max = MASTERY_START[R.MASTERY_MAX - 1]) => {
    const out = {};
    if (m && typeof m === 'object') for (const c in R.MASTERY) { const v = Number(m[c]); if (Number.isFinite(v) && v >= 1) out[c] = Math.min(max, Math.floor(v)); }
    return out;
  };
  // what a character of this level shows: { title, flame, frame }, each null / false until unlocked
  R.masteryLook = (char, level) => {
    const m = isChar(char) ? R.MASTERY[char] : null, at = R.MASTERY_AT;
    if (!m) return { title: null, flame: null, frame: false };
    const top = level >= at.master ? 1 : 0;
    return { title: level >= at.title ? m.titles[top] : null, flame: level >= at.flame ? m.flames[top] : null, frame: level >= at.frame };
  };
  // the reward for reaching a level: { coins } or { title } / { flame } / { frame }
  R.masteryReward = (char, level) => {
    const m = R.MASTERY[char], at = R.MASTERY_AT;
    if (level === at.title) return { title: m.titles[0] };
    if (level === at.flame) return { flame: m.flames[0] };
    if (level === at.frame) return { frame: true };
    if (level === at.master) return { title: m.titles[1], flame: m.flames[1] };
    return R.MASTERY_COINS[level] ? { coins: R.MASTERY_COINS[level] } : null;
  };
  // a finished race with `char`: changes p.mastery; returns { char, xp, before, after, coins }, or null for an unknown character
  function masteryRace(p, char, place, online) {
    if (!isChar(char)) return null;
    const had = (p.mastery || (p.mastery = {}))[char] || 0;
    const now = Math.min(MASTERY_START[R.MASTERY_MAX - 1], had + Math.round(MASTERY_PLACE[placeIdx(place)] * (online ? ONLINE_MUL : 1)));
    p.mastery[char] = now;
    const before = R.masteryLevel(had), after = R.masteryLevel(now);
    let coins = 0;
    for (let l = before + 1; l <= after; l++) coins += R.MASTERY_COINS[l] || 0;
    return { char, xp: now - had, before, after, coins };
  }

  // a player's Season Pass progress: { season, xp, free: [tiers claimed], prem: [...], premium, day, missions, bonus },
  // plus what outlives the season: mastery ({ char: xp }) and last ({ season, tier, prem }, the season before this one)
  R.passFresh = (now) => ({ season: R.seasonAt(now).id, xp: 0, free: [], prem: [], premium: false, day: '', missions: [], bonus: false, mastery: {}, last: null });
  // a save moved on to a new season: every reward reached but not claimed is handed over rather than lost.
  // premium: the player had that season's premium Pass. Returns { season, tier, premium, rewards } or null when nothing ended.
  R.passEnded = (p, premium, now) => {
    if (!p || typeof p !== 'object' || !R.seasonById(p.season) || p.season >= R.seasonAt(now).id) return null;
    const old = passRead(p), rewards = [];
    old.premium = !!premium;
    for (let t = 1; t <= R.TIERS; t++) for (const pr of [false, true]) { const rw = R.passClaim(old, t, pr); if (rw) rewards.push(rw); }
    return { season: old.season, tier: R.tierOf(old.xp), premium: old.premium, rewards };
  };
  // the premium rewards of the season before, for a premium Pass whose payment only arrived after that season ended
  R.passLatePremium = (p, season) => {
    if (!p.last || p.last.season !== season || p.last.prem) return [];
    p.last.prem = true;
    const out = [];
    for (let t = 1; t <= p.last.tier; t++) out.push(R.tierReward(t, true, season));
    return out;
  };
  // a usable pass object: a save from an older season starts over (its mastery stays), a broken one is replaced
  R.passClean = (p, now) => {
    const cur = R.seasonAt(now).id;
    if (!p || typeof p !== 'object') return R.passFresh(now);
    if (R.seasonById(p.season) && p.season >= cur) return passRead(p);
    const fresh = R.passFresh(now);
    fresh.mastery = R.masteryClean(p.mastery);
    if (R.seasonById(p.season)) fresh.last = { season: p.season, tier: R.tierOf(passRead(p).xp), prem: !!p.premium };
    return fresh;
  };
  // the save as it stands, whatever season it is from
  const passRead = R.passRead = p => {
    const tiers = a => (Array.isArray(a) ? a.filter(t => Number.isInteger(t) && t >= 1 && t <= R.TIERS) : []);
    const xp = Number.isFinite(p.xp) ? Math.max(0, Math.min(R.MAX_XP, Math.floor(p.xp))) : 0;
    const missions = Array.isArray(p.missions) ? p.missions.filter(m => m && R.MISSIONS.some(x => x.id === m.id)).slice(0, 3)
      .map(m => ({ id: m.id, prog: Math.max(0, m.prog | 0), done: !!m.done })) : [];
    const l = p.last;
    return { season: p.season, xp, free: tiers(p.free), prem: tiers(p.prem), premium: !!p.premium,
      day: typeof p.day === 'string' ? p.day : '', missions: missions.length === 3 ? missions : [], bonus: !!p.bonus,
      mastery: R.masteryClean(p.mastery),
      last: l && R.seasonById(l.season) ? { season: l.season, tier: Math.max(0, Math.min(R.TIERS, l.tier | 0)), prem: !!l.prem } : null };
  };
  // new day: new missions. Returns true when the missions changed.
  R.passRefreshDay = (p, now) => {
    const d = R.dayKey(now);
    if (p.day === d && p.missions.length === 3) return false;
    p.day = d; p.missions = R.pickMissions(d); p.bonus = false;
    return true;
  };
  // a finished race: race XP, mission progress and the character's mastery. Changes p; returns what was earned
  // (coins: from missions and mastery levels, paid by the caller).
  R.passRecordRace = (p, { place, online, stats, char }, now) => {
    R.passRefreshDay(p, now);
    const tierBefore = R.tierOf(p.xp);
    const all = Object.assign(R.cleanStats(stats), { races: 1, top3: place <= 3 ? 1 : 0, wins: place === 1 ? 1 : 0, online: online ? 1 : 0 });
    const out = missionProgress(p, all, Math.round(XP_PLACE[placeIdx(place)] * (online ? ONLINE_MUL : 1)), tierBefore);
    out.mastery = masteryRace(p, char, place, online);
    if (out.mastery) out.coins += out.mastery.coins;
    return out;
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
  R.passClaimable = (p, tier, premium) => tier >= 1 && tier <= R.tierOf(p.xp) && !!R.tierReward(tier, premium, p.season) &&
    !(premium ? p.prem : p.free).includes(tier) && (!premium || p.premium);
  // marks a tier claimed and returns its reward ({ coins } or { skin }), or null; the caller hands the reward out
  R.passClaim = (p, tier, premium) => {
    if (!R.passClaimable(p, tier, premium)) return null;
    (premium ? p.prem : p.free).push(tier);
    return R.tierReward(tier, premium, p.season);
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
