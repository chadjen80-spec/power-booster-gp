// Lobby bots: racers who join players' rooms so a room never feels empty (server.js). They come in one at a time,
// with player-like names, racers and skins, and leave again to make room for real players. The room host drives
// them in the race like any other bot. Never used in Ranked rooms: Ranked RP only ever counts real players (ranked.js).
// Pure functions of a room and the time, so test/lobbybots.test.js can run them without a server.
'use strict';
const RULES = require('./js/rules');

const MAX_PLAYERS = 8;
// player-like names, at most 14 characters (server.js cleanName)
const NAMES = [
  'Ploy_Racer', 'NongBeam', 'Tonkla99', 'MaxSpeedTH', 'Ice.Cream', 'Pangpond', 'Kaimuk', 'P.Earth', 'Nuttapong_',
  'Mintty', 'Jaonaay', 'FahSai', 'BankZaa', 'Oat.oat', 'Kittisak77', 'Namwan', 'Gunner_TH', 'Phupha', 'Bow_Bow',
  'Tarn.T', 'Mew.Mew', 'Champ555', 'Ohm_GP', 'Fluke', 'Aomsin', 'Toey_KP', 'Boss_Wave', 'JaJa', 'NongPeach',
  'DriftKing', 'SurfBoy', 'WaveRider', 'Jetz', 'Nitro_Neko', 'Kenta', 'Hana_chan', 'Yuki.R', 'MinhAnh', 'DuyTran',
  'Rizky', 'Putri.A', 'Aiman', 'Jasmine_', 'Leo.M', 'Kai', 'Sora', 'Mochi', 'Boba_Tea', 'Captain_O', 'Zed',
  'NightOwl', 'Pixel', 'TurboTam', 'Somchai_J', 'Nina', 'Ryu', 'Lukas', 'Mia', 'Noah_K', 'Ethan.', 'Ava_Z',
  'Kanom', 'Pao', 'Ying_Y', 'Top_Gun', 'Win.W', 'Bright', 'Gulf', 'Sea_Breeze', 'Moo_Deng', 'Khaotom', 'Som_O',
];
// where bots say they are from, mostly near the game's own players (for when names show a country flag)
const COUNTRIES = ['TH', 'TH', 'TH', 'TH', 'TH', 'TH', 'VN', 'ID', 'MY', 'PH', 'SG', 'JP', 'KR', 'LA', 'KH', 'MM', 'US'];
const COIN_OUTFITS = Object.fromEntries(RULES.OUTFITS.filter(k => RULES.coinSkin(k.id)).map(k => [k.char, k.id]));
const COIN_SKINS = RULES.SKINS.filter(k => RULES.coinSkin(k.id)).map(k => k.id);

// how long until the next bot comes in (ms). 'bots' rooms fill fast so the player can start; 'friends' rooms slowly
const GAP = { bots: [350, 1100], friends: [3000, 9000] };
const FIRST = { bots: [300, 700], friends: [2000, 5000] };
const between = ([lo, hi], rand) => lo + Math.floor(rand() * (hi - lo));

// how many bots a room wants: 4-5, never so many that a real player can't get in
function wanted(room) {
  return Math.max(0, Math.min(room.botTarget, MAX_PLAYERS - room.players.length));
}

// set up a new (non-Ranked) room for lobby bots
function init(room, mode, now, rand = Math.random) {
  room.mode = mode === 'bots' ? 'bots' : 'friends';
  room.fakes = [];
  room.botSeq = 0;
  room.botTarget = 4 + (rand() < 0.5 ? 1 : 0);
  room.nextBotAt = now + between(FIRST[room.mode], rand);
}

// a name nobody in the room has (real players included)
function pickName(taken, rand) {
  const lower = new Set([...taken].map(n => String(n).toLowerCase()));
  const free = NAMES.filter(n => !lower.has(n.toLowerCase()));
  if (free.length) return free[Math.floor(rand() * free.length)];
  for (let i = 2; ; i++) { const n = NAMES[Math.floor(rand() * NAMES.length)].slice(0, 12) + i; if (!lower.has(n.toLowerCase())) return n; }
}
const namesIn = room => room.players.map(p => p.name).concat((room.fakes || []).map(f => f.name));

// a new bot: a racer not picked yet where possible, sometimes a coin-shop skin like players buy
function makeBot(room, charIds, rand = Math.random, extraTaken = []) {
  const used = new Set(room.players.map(p => p.char).concat(room.fakes.map(f => f.char)));
  const free = charIds.filter(c => !used.has(c));
  const pool = free.length ? free : charIds;
  const bot = {
    id: 'bot' + room.botSeq++,
    name: pickName(namesIn(room).concat(extraTaken), rand),
    char: pool[Math.floor(rand() * pool.length)],
    skin: rand() < 0.35 ? COIN_SKINS[Math.floor(rand() * COIN_SKINS.length)] : 'default',
    country: COUNTRIES[Math.floor(rand() * COUNTRIES.length)],
  };
  bot.outfit = rand() < 0.3 ? COIN_OUTFITS[bot.char] || '' : '';
  return bot;
}

// make room for a real player who is joining: the most recent bot leaves. Returns true if one left.
function makeSpace(room) {
  if (!room.fakes || !room.fakes.length || room.players.length + room.fakes.length < MAX_PLAYERS) return false;
  room.fakes.pop();
  return true;
}

// once a second: bots come in (or leave, if real players need the places). Returns true if the room changed.
function tick(room, now, charIds, rand = Math.random) {
  if (!room.fakes || room.ranked || room.racing) return false;
  let changed = false;
  const want = wanted(room);
  while (room.fakes.length > want) { room.fakes.pop(); changed = true; }
  if (room.fakes.length < want && now >= room.nextBotAt) {
    room.fakes.push(makeBot(room, charIds, rand));
    room.nextBotAt = now + between(GAP[room.mode], rand);
    changed = true;
  }
  return changed;
}

// back in the lobby after a race: now and then a bot moves on, and someone new may come in a little later
function afterRace(room, now, rand = Math.random) {
  if (!room.fakes) return;
  room.fakes = room.fakes.filter(() => rand() >= 0.25);
  room.botTarget = 4 + (rand() < 0.5 ? 1 : 0);
  room.nextBotAt = now + between(GAP[room.mode], rand);
}

// the bots of a race's starting grid: the room's lobby bots, then more with names until the grid is full
function grid(room, humans, charIds, rand = Math.random) {
  const out = (room.fakes || []).map(f => ({ id: f.id, name: f.name, char: f.char, skin: f.skin, outfit: f.outfit || '', bot: true }));
  const taken = out.map(b => b.name);
  while (humans.length + out.length < MAX_PLAYERS) {
    const b = makeBot(Object.assign({}, room, { fakes: room.fakes.concat(out) }), charIds, rand, taken);
    room.botSeq++;   // makeBot counted on the copy
    taken.push(b.name);
    out.push({ id: b.id, name: b.name, char: b.char, skin: b.skin, outfit: b.outfit || '', bot: true });
  }
  return out;
}

module.exports = { NAMES, COUNTRIES, MAX_PLAYERS, init, tick, makeSpace, afterRace, grid, makeBot, pickName };
