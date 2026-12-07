-- بيتي – جداول Supabase
-- الصق الملف ده كله في Supabase ← SQL Editor ← New query ← Run (مرة واحدة)

-- 1) الأصناف والأرشيف (صف لكل صنف)
create table if not exists public.bayti_items (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('item','arch')),
  id         text not null,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);

-- 2) باقي البيانات: التصنيفات (cats) والأيقونات (cic) والأوض (rooms)
create table if not exists public.bayti_meta (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  k          text not null check (k in ('cats','cic','rooms','needs')),
  v          jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, k)
);

-- 3) الأمان: كل مستخدم يشوف ويعدّل بياناته هو بس
alter table public.bayti_items enable row level security;
alter table public.bayti_meta  enable row level security;

drop policy if exists "own items" on public.bayti_items;
create policy "own items" on public.bayti_items
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "own meta" on public.bayti_meta;
create policy "own meta" on public.bayti_meta
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 4) صلاحيات الجداول (anon ممنوع تمامًا)
revoke all on public.bayti_items from anon;
revoke all on public.bayti_meta  from anon;
grant select, insert, update, delete on public.bayti_items to authenticated;
grant select, insert, update, delete on public.bayti_meta  to authenticated;


-- دالة خفيفة للـ keepalive (بتعمل نداء حقيقي على قاعدة البيانات)
create or replace function public.keepalive()
returns timestamptz
language sql
stable
security invoker
set search_path = ''
as $$ select now(); $$;
revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
