-- 020_homepage_hero.sql
-- "Homepage hero": the owner picks which products the homepage hero shows
-- (the swipeable photo on desktop, the swipeable cards on phones) and in what
-- order, in /admin/hero.
--
--   products.hero_position  null = not in the hero; 1, 2, 3… = slide order.
--
-- If no product has a position, the homepage falls back to its old behaviour:
-- every in-stock product, newest first. Sold-out products are always left out
-- of the hero, picked or not.
--
-- set_homepage_hero(ids) replaces the whole selection in ONE statement, so a
-- save can never leave the hero half-updated: products in `ids` get their
-- position (1-based, in array order), every other product goes back to null.
-- Only the server (service role) may call it, after its own admin check.
--
-- Changes no existing column, price or stock. Apply in the Supabase SQL
-- editor: the TEST project (cozihandmade_test) first, then the live one.

begin;

alter table public.products
  add column if not exists hero_position integer
  check (hero_position is null or hero_position > 0);

create index if not exists products_hero_position_idx
  on public.products (hero_position)
  where hero_position is not null;

create or replace function public.set_homepage_hero(p_ids text[])
returns void
language sql
security invoker
set search_path = public
as $$
  update public.products
     set hero_position = array_position(p_ids, id)
   where hero_position is not null
      or id = any (p_ids);
$$;

revoke all on function public.set_homepage_hero(text[]) from public, anon, authenticated;
grant execute on function public.set_homepage_hero(text[]) to service_role;

commit;

-- Make the API notice the new column and function straight away.
notify pgrst, 'reload schema';

-- ── Check after applying (run in a NEW query) ────────────────────────────
-- Expected: one row, both columns true.
--
-- select
--   exists (select 1 from information_schema.columns
--     where table_schema = 'public' and table_name = 'products' and column_name = 'hero_position') as has_column,
--   exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--     where n.nspname = 'public' and p.proname = 'set_homepage_hero')                              as has_function;
--
-- ── The hero at a glance ─────────────────────────────────────────────────
-- select hero_position, name, stock_quantity from public.products
-- where hero_position is not null order by hero_position;
