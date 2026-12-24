// The player's profile: racer name, male/female pick, starting racer, country (set up by the onboarding in js/game.js).
// Signed in, it lives on the server (profile.js) so the Ranked leaderboard shows the name and flag; as a guest, or
// while the server has no profiles table yet, it is kept in this browser. Also pays the tutorial reward once.
(function () {
  const PB = window.PB, R = PB.RULES, acc = PB.account;
  const KEY = 'pb-profile', CHAR_KEY = 'pb-char', TUT_PAID = 'pb-tutorial-reward';
  const local = {
    get() { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; } },
    set(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* storage off */ } },
  };
  const prof = PB.profile = { current: null, onServer: false };
  const listeners = [];
  prof.onChange = f => listeners.push(f);
  const changed = () => listeners.forEach(f => f());

  // a first guess at the player's country (they can change it): the device's time zone says more than its language,
  // since many players here use an English (en-US) browser; then the language's region; else Thailand
  prof.guessCountry = () => {
    let tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* old browser */ }
    const byTz = { 'Asia/Bangkok': 'TH', 'Asia/Vientiane': 'LA', 'Asia/Phnom_Penh': 'KH', 'Asia/Yangon': 'MM', 'Asia/Rangoon': 'MM',
      'Asia/Ho_Chi_Minh': 'VN', 'Asia/Saigon': 'VN', 'Asia/Kuala_Lumpur': 'MY', 'Asia/Singapore': 'SG', 'Asia/Jakarta': 'ID',
      'Asia/Manila': 'PH', 'Asia/Brunei': 'BN', 'Asia/Tokyo': 'JP', 'Asia/Seoul': 'KR', 'Asia/Shanghai': 'CN', 'Asia/Taipei': 'TW',
      'Asia/Hong_Kong': 'HK', 'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN' };
    if (byTz[tz]) return byTz[tz];
    for (const l of navigator.languages || [navigator.language || '']) {
      const m = /-([A-Z]{2})$/i.exec(l);
      if (m && R.country(m[1].toUpperCase())) return m[1].toUpperCase();
    }
    return 'TH';   // the game's home
  };

  // load the profile for whoever is playing now (the account's, else this browser's)
  async function load() {
    prof.onServer = false;
    let p = null;
    if (acc.user) {
      try { p = (await acc.api('/api/profile')).profile; prof.onServer = true; }
      catch (e) { if (e.status !== 503) console.warn('[profile] load', e.message); }
      // made as a guest on this device before signing in: bring it into the account
      if (prof.onServer && !p && local.get()) {
        try { p = (await acc.api('/api/profile', { method: 'POST', body: JSON.stringify(local.get()) })).profile; }
        catch (e) { console.warn('[profile] import', e.message); }
      }
    }
    prof.current = p || (prof.onServer ? null : local.get());
    changed();
  }
  // the racer to start with: the last one picked in this browser, else the profile's; -1 = never picked one
  prof.charIndex = () => {
    let id = null;
    try { id = localStorage.getItem(CHAR_KEY); } catch (e) { /* storage off */ }
    const find = c => PB.CHARACTERS.findIndex(x => x.id === c);
    const i = find(id);
    return i >= 0 ? i : find((prof.current || local.get() || {}).char);
  };
  prof.keepChar = id => { try { localStorage.setItem(CHAR_KEY, id); } catch (e) { /* storage off */ } };

  // save a profile ({ name, country, char }); throws Error(message) when the server refuses it
  prof.save = async p => {
    const name = R.cleanProfileName(p.name);
    if (!name) throw new Error('ชื่อต้องยาว 2-14 ตัวอักษร');
    const clean = { name, country: R.country(p.country) || 'OTHER', char: p.char || null };
    local.set(clean);
    if (acc.user && prof.onServer) clean.tutorialRewarded = !!(await acc.api('/api/profile', { method: 'POST', body: JSON.stringify(clean) })).profile.tutorialRewarded;
    prof.current = clean;
    changed();
    return clean;
  };

  // the tutorial was finished without skipping: { coins, xp } paid now, or null (already paid before, or failed)
  prof.claimTutorial = async () => {
    const T = R.TUTORIAL_REWARD;
    if (acc.user && prof.onServer) {
      try {
        const r = await acc.api('/api/profile/tutorial', { method: 'POST', body: '{}' });
        if (r.save) PB.econ.apply(r.save);
        return r.reward;
      } catch (e) { if (e.status !== 409) console.warn('[profile] tutorial', e.message); return null; }
    }
    if (acc.user) return null;   // signed in but the server can't record it yet: nothing paid rather than paid twice
    try { if (localStorage.getItem(TUT_PAID) === '1') return null; localStorage.setItem(TUT_PAID, '1'); } catch (e) { return null; }
    PB.shop.guestAdd({ coins: T.coins });
    PB.pass.guestAddXp(T.xp);
    return { coins: T.coins, xp: T.xp };
  };

  prof.ready = acc.ready.then(load);
  acc.onChange(() => { prof.ready = load(); });
})();
