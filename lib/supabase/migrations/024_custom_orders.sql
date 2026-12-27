-- 024_custom_orders.sql
-- Custom orders, from request to payment. One row per order: what the customer
-- asked for, what the owner agreed (price, delivery, making time), the private
-- payment link, and the order it became once paid.
--
-- Only the server (service role) can read or write it: it holds contact details
-- and payment links. Nothing here changes checkout_verified_order() or any
-- existing row.
--
-- record_custom_order_payment() is called by the Stripe webhook only. The order
-- it creates takes the custom order's own id, so the customer sees one
-- reference throughout and a second order for it is impossible.
--
-- APPLY BEFORE deploying the code that uses it: Supabase SQL editor, TEST
-- project (cozihandmade_test) first, run the check at the bottom, then live.
-- Applied to test: 2026-12-26.

begin;

create table public.custom_orders (
  id                uuid primary key default gen_random_uuid(),
  status            text not null default 'requested'
                    check (status in ('requested','link_sent','paid','cancelled')),
  -- the request
  customer_name     text not null check (length(btrim(customer_name)) between 1 and 100),
  customer_email    text check (length(customer_email) <= 200),
  customer_whatsapp text check (customer_whatsapp ~ '^\+[1-9][0-9]{6,14}$'),
  delivery_country  text check (length(delivery_country) <= 60),
  piece_slug        text,
  piece_name        text not null check (length(btrim(piece_name)) between 1 and 100),
  size              text,
  colours           text,
  needed_by         text,
  for_whom          text,
  notes             text check (length(notes) <= 3000),
  -- what the owner agreed (EUR)
  description       text check (length(description) <= 500),
  item_price        numeric(10,2) check (item_price > 0),
  delivery_price    numeric(10,2) check (delivery_price >= 0),
  delivery_method   text check (delivery_method in ('post','pickup')),
  making_time       text check (length(making_time) <= 100),
  -- the link and payment
  pay_token         text unique check (length(pay_token) >= 43), -- 32 bytes, base64url
  link_expires_at   timestamptz,
  price_version     integer not null default 1 check (price_version > 0),
  payment_intent_id text unique,
  order_id          uuid unique references public.orders(id) on delete set null,
  link_emailed_at   timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint custom_orders_link_is_complete check (
    pay_token is null or (
      item_price is not null and delivery_price is not null
      and delivery_method is not null and link_expires_at is not null
      and description is not null and length(btrim(description)) > 0
      and making_time is not null and length(btrim(making_time)) > 0)),
  constraint custom_orders_status_needs_link check (
    status in ('requested','cancelled') or pay_token is not null),
  constraint custom_orders_pickup_is_free check (
    delivery_method is distinct from 'pickup' or delivery_price is null or delivery_price = 0)
);

create index custom_orders_status_created_idx on public.custom_orders (status, created_at);
create index custom_orders_last_price_idx on public.custom_orders (piece_slug, size, updated_at desc);

create trigger custom_orders_updated_at before update on public.custom_orders
  for each row execute function public.update_updated_at();

alter table public.custom_orders enable row level security;
revoke all on table public.custom_orders from public, anon, authenticated;
grant select, insert, update, delete on table public.custom_orders to service_role;

-- restrict: losing this id would send a custom payment down the cart path
alter table public.pending_stripe_orders
  add column custom_order_id uuid references public.custom_orders(id) on delete restrict;
create index pending_stripe_orders_custom_order_idx
  on public.pending_stripe_orders (custom_order_id);

create function public.record_custom_order_payment(
  p_custom_order_id uuid, p_payment_intent_id text,
  p_total_amount numeric, p_shipping_amount numeric,
  p_currency text, p_charged_amount numeric, p_delivery_address jsonb
) returns uuid language plpgsql security invoker set search_path to 'public' as $$
declare v custom_orders%rowtype;
begin
  select * into v from custom_orders where id = p_custom_order_id for update;
  if not found then raise exception 'CUSTOM_ORDER_NOT_FOUND:%', p_custom_order_id; end if;

  if v.status = 'paid' then
    if v.payment_intent_id = p_payment_intent_id and v.order_id is not null then
      return v.order_id;                        -- same payment again: no-op
    end if;
    raise exception 'CUSTOM_ORDER_ALREADY_PAID:%', p_custom_order_id;
  end if;
  if v.status <> 'link_sent' then
    raise exception 'CUSTOM_ORDER_NOT_PAYABLE:% is %', p_custom_order_id, v.status;
  end if;
  if p_currency is distinct from 'EUR'
     or p_shipping_amount is distinct from v.delivery_price
     or p_total_amount is distinct from v.item_price + v.delivery_price
     or p_charged_amount is distinct from p_total_amount then
    raise exception 'CUSTOM_ORDER_AMOUNT_MISMATCH:%', p_custom_order_id;
  end if;

  insert into orders (id, user_id, status, total_amount, subtotal_amount, shipping_amount, delivery_address)
  values (v.id, null, 'processing', p_total_amount, v.item_price, v.delivery_price, p_delivery_address);
  insert into order_items (order_id, product_id, product_name, product_image, quantity, unit_price)
  values (v.id, null, v.description, null, 1, v.item_price);
  insert into transactions (order_id, user_id, stripe_session_id, amount, currency, status, payment_channel, paid_at)
  values (v.id, null, p_payment_intent_id, p_charged_amount, p_currency, 'success', 'stripe_card', now());

  update custom_orders
     set status = 'paid', payment_intent_id = p_payment_intent_id, order_id = v.id
   where id = v.id;
  return v.id;
end $$;

revoke all on function public.record_custom_order_payment(uuid,text,numeric,numeric,text,numeric,jsonb)
  from public, anon, authenticated;
grant execute on function public.record_custom_order_payment(uuid,text,numeric,numeric,text,numeric,jsonb)
  to service_role;

commit;
notify pgrst, 'reload schema';

-- CHECK (new query; expect every column true)
-- select
--   (select relrowsecurity from pg_class where oid = 'public.custom_orders'::regclass) as rls_on,
--   not exists (select 1 from pg_policies where schemaname = 'public'
--     and tablename = 'custom_orders') as no_policies,
--   not has_table_privilege('anon', 'public.custom_orders', 'SELECT') as anon_blocked,
--   not has_table_privilege('authenticated', 'public.custom_orders', 'SELECT') as customers_blocked,
--   has_table_privilege('service_role', 'public.custom_orders', 'INSERT') as server_ok,
--   not has_function_privilege('authenticated',
--     'public.record_custom_order_payment(uuid,text,numeric,numeric,text,numeric,jsonb)',
--     'EXECUTE') as function_locked,
--   exists (select 1 from information_schema.columns where table_schema = 'public'
--     and table_name = 'pending_stripe_orders' and column_name = 'custom_order_id') as pending_column;

-- ROLLBACK (deletes every custom order request; roll the code back first)
-- begin;
-- drop function public.record_custom_order_payment(uuid,text,numeric,numeric,text,numeric,jsonb);
-- alter table public.pending_stripe_orders drop column custom_order_id;
-- drop table public.custom_orders;
-- commit;
-- notify pgrst, 'reload schema';
