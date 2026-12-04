-- 019_product_updates.sql
-- "Updates": product-update emails the owner composes in /admin/updates and
-- sends to the "cozi newsletter" segment as a Resend Broadcast.
--
-- One row per update. Drafts and the sent history live in the same table,
-- told apart by `status`:
--   draft    — editable
--   sending  — claimed by a send request; blocks a second send (double submit)
--   sent     — read-only history
--   failed   — the send did not complete; see last_error. If a Resend
--              broadcast was already created (resend_broadcast_id set), a
--              retry sends that same broadcast instead of creating another.
--
-- html_snapshot / text_snapshot hold exactly what was handed to Resend, so the
-- history shows what subscribers received even if the renderer changes later.
--
-- Access: RLS on with NO policies and no grants to anon/authenticated. Only
-- the server (service role) reads or writes it, after its own admin check.
-- Depends on nothing else; safe to apply after 018.
-- Apply in the Supabase SQL editor.

begin;

create table if not exists public.product_updates (
  id                  uuid primary key default gen_random_uuid(),
  subject             text not null default '' check (length(subject) <= 200),
  preview_text        text not null default '' check (length(preview_text) <= 300),
  blocks              jsonb not null default '[]'::jsonb check (jsonb_typeof(blocks) = 'array'),
  status              text not null default 'draft'
                        check (status in ('draft', 'sending', 'sent', 'failed')),
  html_snapshot       text,
  text_snapshot       text,
  resend_broadcast_id text unique,
  recipient_count     integer check (recipient_count is null or recipient_count >= 0),
  sent_at             timestamptz,
  sent_by             text,
  last_error          text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists product_updates_status_idx on public.product_updates (status, updated_at desc);

create or replace function public.product_updates_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists product_updates_touch_updated_at on public.product_updates;
create trigger product_updates_touch_updated_at
  before update on public.product_updates
  for each row execute function public.product_updates_touch_updated_at();

alter table public.product_updates enable row level security;
revoke all on table public.product_updates from public, anon, authenticated;
grant select, insert, update, delete on table public.product_updates to service_role;

commit;

-- ── Check after applying (run in a NEW query) ────────────────────────────
-- Expected: one row; has_table true, rls_on true, public_policies 0.
--
-- select
--   exists (select 1 from information_schema.tables
--     where table_schema = 'public' and table_name = 'product_updates')         as has_table,
--   (select relrowsecurity from pg_class where oid = 'public.product_updates'::regclass) as rls_on,
--   (select count(*) from pg_policies where tablename = 'product_updates')         as public_policies;
--
-- ── Updates at a glance ──────────────────────────────────────────────────
-- select status, count(*) from public.product_updates group by 1 order by 1;
