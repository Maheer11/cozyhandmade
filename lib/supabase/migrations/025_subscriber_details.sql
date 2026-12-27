-- 025_subscriber_details.sql
-- Where a subscriber signed up from and on what, for Admin → Subscribers.
--
--   country  two-letter code, e.g. 'IE'
--   region   ISO 3166-2 region code without the country, e.g. 'L' or 'LA'
--   device   a short label, e.g. 'iPhone, Safari'
--
-- Saved by POST /api/subscribe from the request's own headers. All three may be
-- empty, and are for everyone who subscribed before this. The IP address, city,
-- coordinates and full User-Agent are never saved.
--
-- Changes no existing row and no access rule: the table stays closed to
-- everyone but the server (migration 018).
--
-- Apply in the Supabase SQL editor BEFORE deploying the code: the TEST project
-- first, then the live one. (Signups still work without it, but the details
-- aren't saved.)

begin;

alter table public.subscribers
  add column if not exists country text check (country ~ '^[A-Z]{2}$'),
  add column if not exists region  text check (region ~ '^[A-Z0-9]{1,3}$'),
  add column if not exists device  text check (length(device) <= 60);

commit;
notify pgrst, 'reload schema';

-- ── Check after applying (run in a NEW query) ────────────────────────────
-- Expected: one row; new_columns 3, rls_on true, public_policies 0,
-- customers_blocked true.
--
-- select
--   (select count(*) from information_schema.columns
--     where table_schema = 'public' and table_name = 'subscribers'
--     and column_name in ('country', 'region', 'device'))                     as new_columns,
--   (select relrowsecurity from pg_class where oid = 'public.subscribers'::regclass) as rls_on,
--   (select count(*) from pg_policies where tablename = 'subscribers')          as public_policies,
--   not has_table_privilege('authenticated', 'public.subscribers', 'SELECT')
--     and not has_table_privilege('anon', 'public.subscribers', 'SELECT')       as customers_blocked;
--
-- ── Rollback (deletes the saved locations and devices) ───────────────────
-- alter table public.subscribers drop column country, drop column region, drop column device;
-- notify pgrst, 'reload schema';
