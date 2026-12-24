-- 022 — Customers can read their orders but never write them; customers can
-- only edit their name, phone and avatar.
--
-- WHY
--   1. "Users can insert own orders" let any signed-in customer insert a row
--      into orders with any status and any total, without paying, using the
--      public anon key from the browser. Real orders are only ever created by
--      checkout_verified_order(), called by the Stripe webhook with the
--      service role, which this migration does not touch.
--   2. "Users can update own profile" let a customer update EVERY column of
--      their own profile, including coin_balance, tier and total_spent.
--      Those are only ever written by the server (lib/checkout/
--      updateSpendTier.ts, service role).
--
-- WHAT STILL WORKS
--   - Customers read their own orders, order items, transactions and profile
--     (/account, /account/orders): the select policies and select grants are
--     not changed.
--   - Checkout, the webhook, admin pages and updateSpendTier use the service
--     role, which is not affected by any of this.
--   - New sign-ups: the profile row is created by handle_new_user(), a
--     security definer trigger, not by the customer.
--   No code in the app inserts, updates or deletes orders or profiles with a
--   customer's own client (checked 2026-12-24).
--
-- APPLY: Supabase SQL editor, TEST project (cozihandmade_test) first, run the
-- check at the bottom, then the live project. Safe to deploy before or after
-- the code on branch fix/orders-security; the code does not depend on it.
--
-- One transaction: if anything fails, nothing changes.

begin;

-- ── 1. orders: read only for customers ───────────────────────────────────
drop policy if exists "Users can insert own orders" on public.orders;
revoke insert, update, delete, truncate on table public.orders from anon, authenticated;
-- Kept: policy "Users can view own orders" (select) and the select grant.

-- ── 2. profiles: customers may edit full_name, phone, avatar_url only ────
revoke insert, update, delete, truncate on table public.profiles from anon, authenticated;
grant update (full_name, phone, avatar_url) on table public.profiles to authenticated;
-- Kept: policies "Users can view own profile" and "Users can update own
-- profile" (the second now only reaches the three columns above).

commit;

-- ── Check after applying (run in a NEW query, same project) ──────────────
-- Expected: one row, every column true.
--
-- select
--   not exists (select 1 from pg_policies where schemaname = 'public'
--     and tablename = 'orders' and cmd = 'INSERT')                                as no_order_insert_policy,
--   not has_table_privilege('authenticated', 'public.orders', 'INSERT')          as orders_no_insert,
--   not has_table_privilege('authenticated', 'public.orders', 'UPDATE')          as orders_no_update,
--   not has_table_privilege('authenticated', 'public.orders', 'DELETE')          as orders_no_delete,
--   has_table_privilege('authenticated', 'public.orders', 'SELECT')              as orders_select,
--   not has_column_privilege('authenticated', 'public.profiles', 'coin_balance', 'UPDATE') as no_coins,
--   not has_column_privilege('authenticated', 'public.profiles', 'tier', 'UPDATE')         as no_tier,
--   not has_column_privilege('authenticated', 'public.profiles', 'total_spent', 'UPDATE')  as no_spend,
--   has_column_privilege('authenticated', 'public.profiles', 'full_name', 'UPDATE')        as name_ok,
--   has_table_privilege('service_role', 'public.orders', 'INSERT')               as service_role_ok;

-- ── Rollback (only if something breaks; restores the old permissions) ────
-- begin;
-- create policy "Users can insert own orders"
--   on public.orders for insert with check (auth.uid() = user_id);
-- grant insert, update, delete, truncate on table public.orders to anon, authenticated;
-- revoke update (full_name, phone, avatar_url) on table public.profiles from authenticated;
-- grant insert, update, delete, truncate on table public.profiles to anon, authenticated;
-- commit;
