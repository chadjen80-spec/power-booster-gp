// Real-money purchases (web version): Stripe Checkout takes the payment, Supabase holds player accounts and the
// purchase record. Only this server decides what was paid for; the game grants items from GET /api/purchases.
// Off until the Stripe keys and the Supabase keys (supabase.js) are set (see docs/PAYMENTS.md).
const Stripe = require('stripe');
const sb = require('./supabase');
const R = require('./js/rules');

const env = process.env;
const enabled = !!(sb.enabled && env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET);
const stripe = enabled ? Stripe(env.STRIPE_SECRET_KEY) : null;

// price list; amounts in satang (3500 = 35.00 baht). What each product contains is in js/shop.js (PB.PRODUCTS).
// The Season Pass premium product is per season (pass_s1, pass_s2, ...) so each season is bought once.
const PRODUCTS = {
  starter: { name: 'Starter Pack — Power Booster GP', amount: 3500, currency: 'thb', once: true },
  pass_s1: { name: 'Season Pass พรีเมียม ซีซัน 1 — Power Booster GP', amount: 14900, currency: 'thb', once: true },
  pass_s2: { name: 'Season Pass พรีเมียม ซีซัน 2 — Power Booster GP', amount: 14900, currency: 'thb', once: true },
  // 💎 Gems top-up packs: bigger packs give more gems per baht; each pack's first top-up on an account gives double
  gems_60: { name: '💎 60 Gems — Power Booster GP', amount: 3500, currency: 'thb', gems: 60 },
  gems_180: { name: '💎 180 Gems — Power Booster GP', amount: 9900, currency: 'thb', gems: 180 },
  gems_380: { name: '💎 380 Gems — Power Booster GP', amount: 19900, currency: 'thb', gems: 380 },
  gems_1000: { name: '💎 1,000 Gems — Power Booster GP', amount: 49900, currency: 'thb', gems: 1000 },
  gems_2100: { name: '💎 2,100 Gems — Power Booster GP', amount: 99900, currency: 'thb', gems: 2100 },
};
// what gems buy, and the price in gems. The items themselves (board skins and racer outfits) are in js/rules.js (gem: true).
const GEM_ITEMS = { g_holo: 120, g_jade: 300, g_thunder: 450, g_shark: 180, g_betta: 380, g_naga: 450,
  // racer outfits (R.OUTFITS)
  o_nova_cyber: 240, o_blaze_racer: 240, o_leaf_moon: 240, o_sky_cloud: 240, o_frost_prince: 360, o_ruby_witch: 360, o_dusk_ronin: 360, o_sunny_pirate: 360 };
const HISTORY = 30;   // ledger rows shown in the game

function json(res, code, body) {   // also used by ranked.js
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}
function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('body too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// the Supabase user behind the request's access token, or null
function userFrom(req) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  return m ? sb.userFromToken(m[1]) : null;
}
const purchasesOf = userId => sb.rows(`purchases?user_id=eq.${encodeURIComponent(userId)}&select=id,product,created_at&order=id`);
function origin(req) {
  if (env.PUBLIC_URL) return env.PUBLIC_URL.replace(/\/+$/, '');
  return `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host}`;
}

// a paid Checkout Session becomes a purchase row; safe to call more than once for the same session
async function recordPaid(session) {
  if (session.payment_status !== 'paid') return false;   // PromptPay can still be pending; async_payment_succeeded follows
  const product = session.metadata && session.metadata.product, user = session.client_reference_id;
  if (!PRODUCTS[product] || !user) return false;
  const r = await sb.db('purchases?on_conflict=stripe_session', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' },
    body: JSON.stringify({ user_id: user, product, stripe_session: session.id, amount: session.amount_total, currency: session.currency,
      payment_intent: typeof session.payment_intent === 'string' ? session.payment_intent : (session.payment_intent && session.payment_intent.id) || null }) });
  if (r.status === 409) {
    // a one-time product paid twice (two checkouts opened at once): the database keeps one, the other needs a refund
    console.warn(`[payments] duplicate ${product} for user ${user}, session ${session.id}: refund it in the Stripe dashboard`);
    return true;
  }
  if (!r.ok) throw new Error(`supabase ${r.status} ${await r.text()}`);
  if (PRODUCTS[product].gems) await creditGems(user, product, session.id);
  return true;
}

// ---------- 💎 gems ----------
const uidq = id => encodeURIComponent(id);
// a paid gem pack becomes a ledger row (once per Checkout Session). Double gems when this session is the account's
// first purchase of the pack: decided from the purchase rows' order, so a webhook and a confirm call agree.
async function creditGems(user, product, sessionId) {
  const first = await sb.rows(`purchases?user_id=eq.${uidq(user)}&product=eq.${product}&select=stripe_session&order=id&limit=1`);
  const x2 = !!first.length && first[0].stripe_session === sessionId;
  const r = await sb.db('gem_ledger?on_conflict=ref', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' },
    body: JSON.stringify({ user_id: user, delta: PRODUCTS[product].gems * (x2 ? 2 : 1), reason: `topup:${product}${x2 ? ':x2' : ''}`, ref: 'stripe:' + sessionId }) });
  if (!r.ok) throw new Error(`supabase ${r.status} ${await r.text()}`);
}
// a refunded gem pack takes its gems back (the balance may go below zero; the player then can't spend until it's back up)
async function refundGems(paymentIntent) {
  const [p] = await sb.rows(`purchases?payment_intent=eq.${encodeURIComponent(paymentIntent)}&select=user_id,product,stripe_session&limit=1`);
  if (!p) return;
  if (!PRODUCTS[p.product] || !PRODUCTS[p.product].gems) { console.warn(`[payments] refund of ${p.product} for user ${p.user_id}: take back its items by hand if needed`); return; }
  const [credit] = await sb.rows(`gem_ledger?ref=eq.${encodeURIComponent('stripe:' + p.stripe_session)}&select=delta&limit=1`);
  if (!credit) return;
  const r = await sb.db('gem_ledger?on_conflict=ref', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' },
    body: JSON.stringify({ user_id: p.user_id, delta: -credit.delta, reason: 'refund:' + p.product, ref: 'refund:' + p.stripe_session }) });
  if (!r.ok) throw new Error(`supabase ${r.status} ${await r.text()}`);
}
// a player's balance, the items bought with gems, recent history, and which packs still give double
async function wallet(userId) {
  const [ledger, bought] = await Promise.all([
    sb.rows(`gem_ledger?user_id=eq.${uidq(userId)}&select=delta,reason,created_at&order=id.desc`),
    sb.rows(`purchases?user_id=eq.${uidq(userId)}&product=like.gems_*&select=product`),
  ]);
  const gems = ledger.reduce((n, x) => n + x.delta, 0);
  const owned = ledger.filter(x => x.reason.startsWith('buy:')).map(x => x.reason.slice(4));
  const bonus = Object.fromEntries(Object.keys(PRODUCTS).filter(id => PRODUCTS[id].gems).map(id => [id, !bought.some(b => b.product === id)]));
  return { gems, owned, bonus, history: ledger.slice(0, HISTORY) };
}

async function route(req, res, url) {
  if (url === '/api/config' && req.method === 'GET') {
    // accounts: sign-in for Ranked and purchases. The anon key is public by design; row level security protects the data.
    // aiTracks: the AI Track Designer (trackai.js) has a Claude API key
    const cfg = { accounts: sb.enabled, payments: enabled, aiTracks: !!env.ANTHROPIC_API_KEY };
    if (sb.enabled) Object.assign(cfg, { supabaseUrl: env.SUPABASE_URL, supabaseAnonKey: env.SUPABASE_ANON_KEY });
    if (enabled) {
      cfg.products = Object.fromEntries(Object.entries(PRODUCTS).map(([id, p]) => [id, { amount: p.amount, currency: p.currency, gems: p.gems }]));
      cfg.gemItems = GEM_ITEMS;
    }
    return json(res, 200, cfg);
  }
  if (!enabled) return json(res, 503, { error: 'payments are not set up on this server' });

  // Stripe calls this when a payment completes; the signature proves it came from Stripe
  if (url === '/api/stripe-webhook' && req.method === 'POST') {
    let event;
    try { event = stripe.webhooks.constructEvent(await readBody(req), req.headers['stripe-signature'], env.STRIPE_WEBHOOK_SECRET); }
    catch (e) { return json(res, 400, { error: 'bad signature' }); }
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      await recordPaid(event.data.object);
    }
    // a full refund made in the Stripe dashboard takes the pack's gems back
    if (event.type === 'charge.refunded' && event.data.object.refunded && event.data.object.payment_intent) {
      await refundGems(event.data.object.payment_intent);
    }
    return json(res, 200, { received: true });
  }

  const user = await userFrom(req);
  if (!user) return json(res, 401, { error: 'not signed in' });

  if (url === '/api/purchases' && req.method === 'GET') return json(res, 200, { purchases: await purchasesOf(user.id) });
  if (url === '/api/wallet' && req.method === 'GET') return json(res, 200, await wallet(user.id));

  // buy an item with gems: the database checks the balance and takes the gems in one step (supabase/schema.sql spend_gems)
  if (url === '/api/gems/buy' && req.method === 'POST') {
    let body = {};
    try { body = JSON.parse(await readBody(req) || '{}'); } catch (e) { /* treated as no item */ }
    const cost = Object.prototype.hasOwnProperty.call(GEM_ITEMS, body.item) ? GEM_ITEMS[body.item] : 0;
    if (!cost) return json(res, 400, { error: 'unknown item' });
    const left = await sb.rows('rpc/spend_gems', { method: 'POST', body: JSON.stringify({ uid: user.id, cost, item: body.item }) });
    if (left === -1) return json(res, 402, { error: 'not enough gems', ...(await wallet(user.id)) });
    if (left === -2) return json(res, 409, { error: 'already owned', ...(await wallet(user.id)) });
    return json(res, 200, await wallet(user.id));
  }

  if (url === '/api/checkout' && req.method === 'POST') {
    let body = {};
    try { body = JSON.parse(await readBody(req) || '{}'); } catch (e) { /* treated as no product */ }
    const p = PRODUCTS[body.product];
    if (!p) return json(res, 400, { error: 'unknown product' });
    // only the running season's Pass is on sale
    if (/^pass_s/.test(body.product) && body.product !== R.premiumProduct(R.SEASON.id)) return json(res, 410, { error: 'season not running' });
    if (p.once && (await purchasesOf(user.id)).some(x => x.product === body.product)) return json(res, 409, { error: 'already bought' });
    const base = origin(req);
    // payment methods (card, PromptPay, ...) come from the Stripe dashboard settings
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [{ quantity: 1, price_data: { currency: p.currency, unit_amount: p.amount, product_data: { name: p.name } } }],
      client_reference_id: user.id,
      customer_email: user.email || undefined,
      metadata: { product: body.product },
      success_url: `${base}/?paid={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/?paid=cancel`,
    });
    return json(res, 200, { url: session.url });
  }

  // back from Checkout: record the payment now instead of waiting for the webhook
  if (url === '/api/confirm' && req.method === 'POST') {
    let body = {};
    try { body = JSON.parse(await readBody(req) || '{}'); } catch (e) { /* no session id */ }
    if (!/^cs_[A-Za-z0-9_]+$/.test(body.session || '')) return json(res, 400, { error: 'bad session id' });
    const session = await stripe.checkout.sessions.retrieve(body.session);
    if (session.client_reference_id !== user.id) return json(res, 403, { error: 'not your purchase' });
    const paid = await recordPaid(session);
    return json(res, 200, { paid, purchases: await purchasesOf(user.id) });
  }

  return json(res, 404, { error: 'not found' });
}

// handles /api/* requests; errors become a 500 without taking the game server down
exports.handle = (req, res, url) => {
  route(req, res, url).catch(e => {
    console.error('[payments]', e);
    if (!res.headersSent) json(res, 500, { error: 'server error' });
  });
};
exports.enabled = enabled;
exports.json = json;
exports.userFrom = userFrom;
exports.readBody = readBody;
exports.PRODUCTS = PRODUCTS;     // read by test/cosmetic.test.js
exports.GEM_ITEMS = GEM_ITEMS;
