-- Power Booster GP: purchase records. Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
-- Rows are written only by the game server (service role key, from the Stripe webhook / confirm call).
create table if not exists public.purchases (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  product text not null,
  stripe_session text not null unique,   -- one row per Stripe Checkout Session, so retries never double-grant
  amount integer not null,               -- in satang (3500 = 35.00 baht)
  currency text not null,
  created_at timestamptz not null default now()
);

-- the Starter Pack and each season's premium Pass can be bought once per account
create unique index if not exists purchases_one_starter on public.purchases (user_id) where product = 'starter';
create unique index if not exists purchases_one_pass on public.purchases (user_id, product) where product like 'pass\_s%';

-- players can read their own purchases; nobody but the server can write
alter table public.purchases enable row level security;
drop policy if exists "read own purchases" on public.purchases;
create policy "read own purchases" on public.purchases for select using (auth.uid() = user_id);

-- Ranked: one row per player per season, written only by the game server (ranked.js)
create table if not exists public.ranked (
  user_id uuid not null references auth.users (id) on delete cascade,
  season integer not null,
  name text not null,
  rp integer not null default 0,
  wins integer not null default 0,
  races integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, season)
);
create index if not exists ranked_leaderboard on public.ranked (season, rp desc);
-- the player agreed that the game may show their leaderboard name in its social media posts (ranked-weekly etc.);
-- off unless they tick the box on the Ranked screen, updated with every race they play
alter table public.ranked add column if not exists share_post boolean not null default false;

-- every ranked race result, for checking disputes and cheating reports
create table if not exists public.ranked_results (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  season integer not null,
  place integer not null,
  humans integer not null,
  rp_delta integer not null,
  reason text,                            -- null, 'left', 'timeout' or 'invalid' (lap times the server rejected)
  created_at timestamptz not null default now()
);

-- the leaderboard is served by the game server; players never touch these tables directly
alter table public.ranked enable row level security;
alter table public.ranked_results enable row level security;

-- ---------- 💎 Gems (real-money top-up currency) ----------
-- Safe to run again on an existing database. Gems live only here: every change is a row in gem_ledger and the
-- balance is their sum, so a top-up, a purchase and a refund can each be traced. Written only by the game server.

-- the Stripe payment behind each purchase, so a refund (charge.refunded) can find it
alter table public.purchases add column if not exists payment_intent text;
create index if not exists purchases_payment_intent on public.purchases (payment_intent);

create table if not exists public.gem_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  delta integer not null,                 -- + top-up, - purchase or refund
  reason text not null,                   -- 'topup:gems_180', 'topup:gems_180:x2', 'buy:g_holo', 'refund:gems_180'
  ref text not null unique,               -- one row per event, so retries never count twice: 'stripe:cs_...', 'buy:<user>:<item>', 'refund:cs_...'
  created_at timestamptz not null default now()
);
create index if not exists gem_ledger_user on public.gem_ledger (user_id, id);

alter table public.gem_ledger enable row level security;
drop policy if exists "read own gems" on public.gem_ledger;
create policy "read own gems" on public.gem_ledger for select using (auth.uid() = user_id);

-- spend gems on an item, all or nothing. Returns the new balance, -1 when there are not enough gems,
-- -2 when the item is already owned. A per-player lock keeps two purchases at once from both passing the check.
create or replace function public.spend_gems(uid uuid, cost integer, item text) returns integer
language plpgsql security definer set search_path = public as $$
declare bal integer;
begin
  if cost <= 0 then raise exception 'bad cost'; end if;
  perform pg_advisory_xact_lock(hashtext('gems:' || uid::text));
  if exists (select 1 from gem_ledger where ref = 'buy:' || uid::text || ':' || item) then return -2; end if;
  select coalesce(sum(delta), 0) into bal from gem_ledger where user_id = uid;
  if bal < cost then return -1; end if;
  insert into gem_ledger (user_id, delta, reason, ref) values (uid, -cost, 'buy:' || item, 'buy:' || uid::text || ':' || item);
  return bal - cost;
end $$;
-- only the server (service role) may call it
revoke execute on function public.spend_gems(uuid, integer, text) from public, anon, authenticated;

-- ---------- 🪙 coins, skins and Season Pass of signed-in players (economy.js) ----------
-- Safe to run again. One row per player, written only by the game server after checking the shared rules (js/rules.js),
-- so a player can't give themselves coins from the browser. Guests keep their save in the browser.
create table if not exists public.player_saves (
  user_id uuid primary key references auth.users (id) on delete cascade,
  coins integer not null default 200,
  owned text[] not null default '{}',        -- skins bought with coins, Pass skins, the Starter Pack skin (gem skins: gem_ledger)
  skin text not null default 'default',
  pass jsonb not null default '{}',          -- { season, xp, free, prem, premium, day, missions, bonus, last, mastery: { char: xp } }
  granted bigint[] not null default '{}',    -- purchases (purchases.id) already paid out into this save
  daily jsonb not null default '{}',         -- today's reward counters, against farming races: { day, soloCoins, soloRaces, soloAt, onlineCoins }
  imported boolean not null default false,   -- a guest's browser save was brought in (once)
  version integer not null default 0,        -- bumped on every write; a write from an older copy is refused
  updated_at timestamptz not null default now()
);
alter table public.player_saves enable row level security;
drop policy if exists "read own save" on public.player_saves;
create policy "read own save" on public.player_saves for select using (auth.uid() = user_id);

-- where coins and XP came from: 'solo', 'online', 'boss', 'pass', 'import', 'buy:<skin>'
create table if not exists public.econ_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  reason text not null,
  coins integer not null default 0,
  xp integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists econ_log_user on public.econ_log (user_id, id);
alter table public.econ_log enable row level security;

-- online races the server stopped counting (speed, teleport, skipped road): for checking cheating reports
create table if not exists public.race_flags (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  name text,
  track integer,
  ranked boolean not null default false,
  why text not null,
  created_at timestamptz not null default now()
);
alter table public.race_flags enable row level security;

-- playtest metrics (metrics.js, docs/METRICS.md): small anonymous game events, one row each. No names or emails:
-- device is a random id the browser made. src 'local' = played on the developer's computer.
create table if not exists public.events (
  id bigint generated always as identity primary key,
  ts timestamptz not null default now(),
  device text not null,
  type text not null,
  data jsonb,
  src text not null default 'web'
);
create index if not exists events_ts on public.events (ts);
alter table public.events enable row level security;

-- player profiles (profile.js): the racer name, male/female pick and country set up when a new player starts.
-- The Ranked leaderboard shows this name with the country's flag; tutorial_rewarded: the tutorial reward was paid (once).
-- Written only by the game server; a player may read their own row.
create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 14),
  gender text not null check (gender in ('m', 'f')),
  country text not null,
  char text,
  tutorial_rewarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select using (auth.uid() = user_id);
-- the male/female step was removed: new profiles have no gender (the column is kept, unused)
alter table public.profiles alter column gender drop not null;

-- ---------- the game server's access ----------
-- Newer Supabase projects give no role access to new tables by themselves, so the server (service role) is let in here.
-- Players get none: the game reads everything through the server. Harmless where the access is already there.
-- A new table must be added to this list too.
grant usage on schema public to service_role;
grant select, insert, update, delete on public.purchases, public.ranked, public.ranked_results, public.gem_ledger,
  public.player_saves, public.econ_log, public.race_flags, public.events, public.profiles to service_role;
grant execute on function public.spend_gems(uuid, integer, text) to service_role;
