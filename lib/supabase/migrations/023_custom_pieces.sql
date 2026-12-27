-- 023_custom_pieces.sql
-- "Custom pieces": the pieces a customer can have made (the homepage's "What
-- shall we make for you?" grid, /custom-order, /custom-order/<slug> and the
-- desktop homepage tiles). Until now they were a fixed list in
-- config/custom-pieces.ts; this table lets the owner add, edit, remove and
-- order them, with their photos, in /admin/custom-pieces.
--
--   slug           URL part (/custom-order/<slug>). Made from the name when the
--                  piece is created and never changed after, so links and
--                  half-filled orders keep working.
--   tab            Which filter tab it sits under: Throws, Baby, Bags, Baskets.
--   image          Photo URL (Cloudinary upload or a /images/ site photo).
--                  null = a plain colour block.
--   image_alt      What the photo shows. Required whenever there is a photo.
--   display_order  Lower first. The first four also fill the desktop homepage
--                  tiles (big tile, middle, right top, right bottom).
--
-- Sizes and prices are NOT here yet: they come with the custom order backend
-- (Phase 2). Until then every piece offers the same sizes, price "To be
-- confirmed".
--
-- Same access as categories (010): anyone may read; writes only through
-- /api/admin/custom-pieces* with the service role, after its admin check.
--
-- Until this file is applied the site keeps showing the fixed list from
-- config/custom-pieces.ts, so it is safe to deploy the code first.
--
-- Apply in the Supabase SQL editor: the TEST project (cozihandmade_test)
-- first, then the live one. Changes no existing table.

begin;

create table if not exists public.custom_pieces (
  slug          text primary key
                check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and slug <> 'something-else'),
  name          text not null check (length(btrim(name)) between 1 and 60),
  tab           text not null check (tab in ('Throws', 'Baby', 'Bags', 'Baskets')),
  image         text,
  image_alt     text not null default '',
  display_order integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint custom_pieces_photo_needs_alt
    check (image is null or length(btrim(image_alt)) > 0)
);

create index if not exists custom_pieces_display_order_idx
  on public.custom_pieces (display_order);

alter table public.custom_pieces enable row level security;

drop policy if exists "custom pieces are publicly readable" on public.custom_pieces;
create policy "custom pieces are publicly readable"
  on public.custom_pieces for select using (true);

-- No insert/update/delete policy: only the service role writes.
revoke insert, update, delete on public.custom_pieces from anon, authenticated;

-- Start with the pieces the site shows today, in the same order as the
-- fixed list (the first four are today's desktop tiles). The bag uses the tote photo already used by the Handbags category; the
-- Moses basket borrows the crochet baskets photo until a real one is uploaded.
insert into public.custom_pieces (slug, name, tab, image, image_alt, display_order) values
  ('chunky-throw',         'Chunky throw',         'Throws',  '/images/tbk1.JPG',
     'A wine red chunky knit throw over a white sofa', 1),
  ('top-handle-bag',       'Top-handle bag',       'Bags',
     'https://res.cloudinary.com/dr8tokw2e/image/upload/f_auto,q_auto,w_1600,c_limit/v1784120497/new-in-product/v9qvjiptopdjx2ymp9xp.jpg',
     'A brown crochet tote bag with a long tassel and a Cozi tag', 2),
  ('moses-basket',         'Moses basket',         'Baskets', '/images/newhome1.jpg',
     'Crochet baskets stacked on a table', 3),
  ('striped-baby-blanket', 'Striped baby blanket', 'Baby',    '/images/baby-blanket.jpg',
     'A lilac, pink and white striped baby blanket in a cot', 4),
  ('tasselled-throw',      'Tasselled throw',      'Throws',  '/images/TB1.jpg',
     'A navy chunky throw with tassels on a sofa', 5),
  ('soft-baby-blanket',    'Soft baby blanket',    'Baby',    '/images/newhome2.jpg',
     'Pink and lilac baby blankets tied with ribbon', 6),
  ('striped-throw',        'Striped throw',        'Throws',  '/images/blanket-room2.jpg',
     'A mustard and white striped chunky throw on an armchair', 7),
  ('small-basket',         'Small basket',         'Baskets', '/images/newhome1.jpg',
     'Three small crochet baskets stacked on a table', 8)
on conflict (slug) do nothing;

commit;

-- Make the API notice the new table straight away.
notify pgrst, 'reload schema';

-- ── Check after applying (run in a NEW query) ────────────────────────────
-- Expected: rls_on = true, pieces = 8 (or however many you have since added).
--
-- select
--   (select relrowsecurity from pg_class where oid = 'public.custom_pieces'::regclass) as rls_on,
--   (select count(*) from public.custom_pieces)                                         as pieces;
--
-- ── Rollback (removes the table and every piece in it) ──────────────────
-- The site goes back to the fixed list in config/custom-pieces.ts.
--
-- begin;
-- drop table if exists public.custom_pieces;
-- commit;
-- notify pgrst, 'reload schema';
