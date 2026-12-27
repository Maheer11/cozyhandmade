-- 021_product_variant_image.sql
-- "Photo per option": a product's sizes/options (e.g. the Ivory Moses
-- Basket's "without stand" / "with stand") can each point at one of the
-- product's own photos. Picking the option on the product page slides the
-- gallery to that photo. Set per option in /admin/products → Price per size.
--
--   products.variant_image  { "<option>": "<url from products.images>" }
--                           Keys match entries in `sizes`, the same pattern as
--                           variant_price / variant_stock. An option with no
--                           entry leaves the gallery where it is.
--
-- Display only: nothing in checkout, the bag, stock or pricing reads it.
-- Changes no existing column, price or stock.
--
-- ORDER MATTERS: apply this BEFORE deploying the code that uses it. The admin
-- form sends variant_image on every product save, and until the column exists
-- Supabase rejects those saves ("column not found").
--
-- Apply in the Supabase SQL editor: the TEST project (cozihandmade_test)
-- first, then the live one.

begin;

alter table public.products
  add column if not exists variant_image jsonb not null default '{}'::jsonb;

comment on column public.products.variant_image is
  'Option → photo URL (one of products.images). Product page gallery jumps to it when the option is selected. Display only (migration 021).';

commit;
