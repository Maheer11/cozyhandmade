-- 026_custom_order_split_payment.sql
-- Custom orders can be paid in two parts: half the piece price when ordering,
-- the rest (with delivery) when it's ready to ship. The owner switches it on per
-- order; the customer chooses on the payment page.
--
-- Safe before the new code is live: every existing order keeps allow_split =
-- false and is paid in full exactly as today. Doesn't touch
-- checkout_verified_order() or the normal cart checkout.
--
-- APPLY BEFORE deploying the code that uses it: Supabase SQL editor, TEST
-- project (cozihandmade_test) first, run the check at the bottom, then live.

begin;

alter table public.custom_orders
  add column allow_split          boolean not null default false,
  add column deposit_amount       numeric(10,2) check (deposit_amount > 0),
  add column deposit_intent_id    text unique,
  add column deposit_paid_at      timestamptz,
  add column balance_requested_at timestamptz;

alter table public.custom_orders drop constraint custom_orders_status_check;
alter table public.custom_orders
  add constraint custom_orders_status_check
    check (status in ('requested','link_sent','half_paid','paid','cancelled')),
  add constraint custom_orders_half_paid_has_deposit
    check (status <> 'half_paid' or (deposit_amount is not null and deposit_intent_id is not null));

-- Same name and arguments, so its permissions (server only) stay as they are.
create or replace function public.record_custom_order_payment(
  p_custom_order_id uuid, p_payment_intent_id text,
  p_total_amount numeric, p_shipping_amount numeric,
  p_currency text, p_charged_amount numeric, p_delivery_address jsonb
) returns uuid language plpgsql security invoker set search_path to 'public' as $$
declare
  v custom_orders%rowtype;
  v_full numeric;
  v_half numeric;
begin
  select * into v from custom_orders where id = p_custom_order_id for update;
  if not found then raise exception 'CUSTOM_ORDER_NOT_FOUND:%', p_custom_order_id; end if;

  -- same payment again: no-op. While half paid, payment_intent_id is the second
  -- payment, which isn't recorded yet, so only the first half counts as done.
  if v.order_id is not null and (
       (v.status in ('half_paid','paid') and p_payment_intent_id = v.deposit_intent_id)
       or (v.status = 'paid' and p_payment_intent_id = v.payment_intent_id)) then
    return v.order_id;
  end if;
  if v.status = 'paid' then
    raise exception 'CUSTOM_ORDER_ALREADY_PAID:%', p_custom_order_id;
  end if;
  if v.status not in ('link_sent','half_paid') then
    raise exception 'CUSTOM_ORDER_NOT_PAYABLE:% is %', p_custom_order_id, v.status;
  end if;
  if p_currency is distinct from 'EUR' or p_charged_amount is distinct from p_total_amount then
    raise exception 'CUSTOM_ORDER_AMOUNT_MISMATCH:%', p_custom_order_id;
  end if;

  v_full := v.item_price + v.delivery_price;
  v_half := round(v.item_price / 2, 2);

  -- The rest, once the first half is paid. Must be exactly what is left.
  if v.status = 'half_paid' then
    if v.order_id is null
       or p_total_amount is distinct from v_full - v.deposit_amount
       or p_shipping_amount is distinct from v.delivery_price then
      raise exception 'CUSTOM_ORDER_AMOUNT_MISMATCH:%', p_custom_order_id;
    end if;
    insert into transactions (order_id, user_id, stripe_session_id, amount, currency, status, payment_channel, paid_at)
    values (v.order_id, null, p_payment_intent_id, p_charged_amount, p_currency, 'success', 'stripe_card', now());
    update custom_orders set status = 'paid', payment_intent_id = p_payment_intent_id where id = v.id;
    return v.order_id;
  end if;

  -- The first payment: everything, or half the piece price if the owner allows it.
  -- (coalesce: a missing amount must be refused, not skipped)
  if not coalesce(p_total_amount = v_full and p_shipping_amount = v.delivery_price, false)
     and not coalesce(v.allow_split and p_total_amount = v_half and p_shipping_amount = 0, false) then
    raise exception 'CUSTOM_ORDER_AMOUNT_MISMATCH:%', p_custom_order_id;
  end if;

  insert into orders (id, user_id, status, total_amount, subtotal_amount, shipping_amount, delivery_address)
  values (v.id, null, 'processing', v_full, v.item_price, v.delivery_price, p_delivery_address);
  insert into order_items (order_id, product_id, product_name, product_image, quantity, unit_price)
  values (v.id, null, v.description, null, 1, v.item_price);
  insert into transactions (order_id, user_id, stripe_session_id, amount, currency, status, payment_channel, paid_at)
  values (v.id, null, p_payment_intent_id, p_charged_amount, p_currency, 'success', 'stripe_card', now());

  if p_total_amount = v_full then
    update custom_orders
       set status = 'paid', payment_intent_id = p_payment_intent_id, order_id = v.id
     where id = v.id;
  else
    -- payment_intent_id is emptied for the second payment.
    update custom_orders
       set status = 'half_paid', deposit_intent_id = p_payment_intent_id, deposit_amount = p_total_amount,
           deposit_paid_at = now(), payment_intent_id = null, price_version = price_version + 1,
           order_id = v.id, customer_email = coalesce(customer_email, nullif(p_delivery_address->>'email', ''))
     where id = v.id;
  end if;
  return v.id;
end $$;

commit;
notify pgrst, 'reload schema';

-- CHECK (new query; expect every column true)
-- select
--   (select count(*) = 5 from information_schema.columns where table_schema = 'public'
--     and table_name = 'custom_orders' and column_name in ('allow_split','deposit_amount',
--     'deposit_intent_id','deposit_paid_at','balance_requested_at')) as columns_added,
--   (select pg_get_constraintdef(oid) like '%half_paid%' from pg_constraint
--     where conname = 'custom_orders_status_check') as status_added,
--   (select prosrc like '%half_paid%' from pg_proc
--     where proname = 'record_custom_order_payment') as function_updated,
--   not has_function_privilege('authenticated',
--     'public.record_custom_order_payment(uuid,text,numeric,numeric,text,numeric,jsonb)',
--     'EXECUTE') as function_locked,
--   not has_table_privilege('anon', 'public.custom_orders', 'SELECT') as anon_blocked;

-- ROLLBACK: only while no order is 'half_paid'. Put the old code back first,
-- run the create function block from 024 as "create or replace", then:
-- begin;
-- alter table public.custom_orders drop constraint custom_orders_half_paid_has_deposit;
-- alter table public.custom_orders drop constraint custom_orders_status_check;
-- alter table public.custom_orders add constraint custom_orders_status_check
--   check (status in ('requested','link_sent','paid','cancelled'));
-- alter table public.custom_orders drop column allow_split, drop column deposit_amount,
--   drop column deposit_intent_id, drop column deposit_paid_at, drop column balance_requested_at;
-- commit;
-- notify pgrst, 'reload schema';
