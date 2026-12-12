create sequence if not exists public.school_invoice_seq;
create sequence if not exists public.ai_invoice_seq;

create or replace function public.can_view_billing(_uid uuid, _school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from user_roles where user_id = _uid and school_id = _school and role in ('school_admin','headteacher','deputy_headteacher')) $$;
revoke execute on function public.can_view_billing(uuid, uuid) from public, anon;
grant execute on function public.can_view_billing(uuid, uuid) to authenticated, service_role;

-- ───────── System 1: school management ─────────
create table public.billing_settings (
  id boolean primary key default true check (id),
  learner_rate numeric(12,2) not null default 50 check (learner_rate >= 0),
  teacher_rate numeric(12,2) not null default 100 check (teacher_rate >= 0),
  updated_at timestamptz not null default now()
);
insert into public.billing_settings (id) values (true);

create table public.school_packages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  amount numeric(12,2) not null check (amount >= 0),
  description text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.school_subscriptions (
  school_id uuid primary key references public.schools(id) on delete cascade,
  plan text not null default 'per_head' check (plan in ('per_head','package')),
  package_id uuid references public.school_packages(id),
  learner_rate numeric(12,2) check (learner_rate >= 0),
  teacher_rate numeric(12,2) check (teacher_rate >= 0),
  discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100),
  status text not null default 'active' check (status in ('active','suspended')),
  starts_on date,
  expires_on date,
  notes text not null default '',
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now()
);
create index school_subscriptions_package_idx on public.school_subscriptions (package_id);

create table public.school_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_no text not null unique,
  school_id uuid not null references public.schools(id) on delete cascade,
  period_label text not null,
  period_start date,
  period_end date,
  due_on date,
  plan text not null,
  package_name text,
  learners integer not null default 0,
  teachers integer not null default 0,
  learner_rate numeric(12,2) not null default 0,
  teacher_rate numeric(12,2) not null default 0,
  subtotal numeric(12,2) not null,
  discount_percent numeric(5,2) not null default 0,
  discount_amount numeric(12,2) not null default 0,
  total numeric(12,2) not null,
  status text not null default 'issued' check (status in ('issued','void')),
  notes text not null default '',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index school_invoices_school_idx on public.school_invoices (school_id, created_at desc);

create table public.school_payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.school_invoices(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  method text not null default 'M-Pesa',
  reference text not null default '',
  paid_on date not null default current_date,
  status text not null default 'confirmed' check (status in ('confirmed','reversed')),
  notes text not null default '',
  confirmed_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index school_payments_invoice_idx on public.school_payments (invoice_id);
create index school_payments_school_idx on public.school_payments (school_id, created_at desc);

-- ───────── System 2: AI planner ─────────
create table public.ai_packages (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  price numeric(12,2) not null check (price >= 0),
  schemes integer not null check (schemes >= 0),
  lesson_plans integer not null check (lesson_plans >= 0),
  uploads integer not null check (uploads >= 0),
  position integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
insert into public.ai_packages (name, price, schemes, lesson_plans, uploads, position) values
  ('Small', 2500, 20, 100, 50, 1),
  ('Medium', 5500, 50, 300, 150, 2),
  ('Large', 10000, 100, 700, 400, 3),
  ('Comprehensive', 15000, 200, 1500, 1000, 4);

create table public.ai_subscriptions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  package_id uuid references public.ai_packages(id),
  package_name text not null,
  price numeric(12,2) not null default 0,
  academic_year integer not null,
  term integer not null check (term between 1 and 3),
  starts_on date not null,
  expires_on date not null,
  status text not null default 'active' check (status in ('active','suspended','ended')),
  schemes_quota integer not null default 0 check (schemes_quota >= 0),
  lesson_plans_quota integer not null default 0 check (lesson_plans_quota >= 0),
  uploads_quota integer not null default 0 check (uploads_quota >= 0),
  schemes_used integer not null default 0 check (schemes_used >= 0),
  lesson_plans_used integer not null default 0 check (lesson_plans_used >= 0),
  uploads_used integer not null default 0 check (uploads_used >= 0),
  notes text not null default '',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  check (expires_on >= starts_on)
);
create index ai_subscriptions_school_idx on public.ai_subscriptions (school_id, expires_on desc);
create index ai_subscriptions_package_idx on public.ai_subscriptions (package_id);

create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  subscription_id uuid not null references public.ai_subscriptions(id) on delete cascade,
  kind text not null check (kind in ('schemes','lesson_plans','uploads')),
  detail text not null default '',
  user_id uuid,
  refunded_at timestamptz,
  created_at timestamptz not null default now()
);
create index ai_usage_school_idx on public.ai_usage (school_id, created_at desc);
create index ai_usage_subscription_idx on public.ai_usage (subscription_id);

create table public.ai_topups (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  subscription_id uuid not null references public.ai_subscriptions(id) on delete cascade,
  schemes integer not null default 0 check (schemes >= 0),
  lesson_plans integer not null default 0 check (lesson_plans >= 0),
  uploads integer not null default 0 check (uploads >= 0),
  amount numeric(12,2) not null default 0 check (amount >= 0),
  note text not null default '',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index ai_topups_school_idx on public.ai_topups (school_id, created_at desc);
create index ai_topups_subscription_idx on public.ai_topups (subscription_id);

create table public.ai_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_no text not null unique,
  school_id uuid not null references public.schools(id) on delete cascade,
  subscription_id uuid references public.ai_subscriptions(id) on delete set null,
  description text not null,
  due_on date,
  total numeric(12,2) not null check (total >= 0),
  status text not null default 'issued' check (status in ('issued','void')),
  notes text not null default '',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index ai_invoices_school_idx on public.ai_invoices (school_id, created_at desc);
create index ai_invoices_subscription_idx on public.ai_invoices (subscription_id);

create table public.ai_payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.ai_invoices(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  method text not null default 'M-Pesa',
  reference text not null default '',
  paid_on date not null default current_date,
  status text not null default 'confirmed' check (status in ('confirmed','reversed')),
  notes text not null default '',
  confirmed_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index ai_payments_invoice_idx on public.ai_payments (invoice_id);
create index ai_payments_school_idx on public.ai_payments (school_id, created_at desc);

-- Grants, RLS and policies
do $$
declare t text;
begin
  foreach t in array array['school_subscriptions','school_invoices','school_payments','ai_subscriptions','ai_usage','ai_topups','ai_invoices','ai_payments'] loop
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.is_system_admin((select auth.uid()))) or school_id in (select r.school_id from public.user_roles r where r.user_id = (select auth.uid()) and r.role in (''school_admin'',''headteacher'',''deputy_headteacher'')))', t || ' read', t);
    if t <> 'ai_usage' then
      execute format('create policy %I on public.%I for insert to authenticated with check ((select public.is_system_admin((select auth.uid()))))', t || ' admin insert', t);
      execute format('create policy %I on public.%I for update to authenticated using ((select public.is_system_admin((select auth.uid())))) with check ((select public.is_system_admin((select auth.uid()))))', t || ' admin update', t);
    end if;
  end loop;
  foreach t in array array['billing_settings','school_packages','ai_packages'] loop
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
    if t = 'billing_settings' then
      execute format('create policy %I on public.%I for select to authenticated using ((select public.is_system_admin((select auth.uid()))))', t || ' read', t);
    else
      execute format('create policy %I on public.%I for select to authenticated using (true)', t || ' read', t);
    end if;
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.is_system_admin((select auth.uid()))))', t || ' admin insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.is_system_admin((select auth.uid())))) with check ((select public.is_system_admin((select auth.uid()))))', t || ' admin update', t);
  end loop;
  foreach t in array array['school_subscriptions','school_invoices','school_payments','ai_subscriptions','ai_topups','ai_invoices','ai_payments'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.write_audit()', 'audit_' || t, t);
  end loop;
end $$;

-- A suspended school management subscription closes staff access (AI billing never does).
create or replace function public.is_school_staff(_uid uuid, _school uuid) returns boolean
language sql stable security definer set search_path to 'public' as $function$
  select exists(select 1 from user_roles r join schools s on s.id=r.school_id where r.user_id=_uid and r.school_id=_school and s.status='active' and r.role not in ('parent','learner'))
    and not exists(select 1 from school_subscriptions b where b.school_id=_school and b.status='suspended') $function$;
create or replace function public.can_manage_school(_uid uuid, _school uuid) returns boolean
language sql stable security definer set search_path to 'public' as $function$
  select exists(select 1 from user_roles r join schools s on s.id=r.school_id where r.user_id=_uid and r.school_id=_school and s.status='active' and r.role in ('school_admin','headteacher','deputy_headteacher'))
    and not exists(select 1 from school_subscriptions b where b.school_id=_school and b.status='suspended') $function$;

create or replace function public.school_billing_blocked(_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (is_system_admin(auth.uid()) or is_school_member(auth.uid(), _school))
    and exists(select 1 from school_subscriptions where school_id = _school and status = 'suspended') $$;
revoke execute on function public.school_billing_blocked(uuid) from public, anon;
grant execute on function public.school_billing_blocked(uuid) to authenticated, service_role;

-- What a school owes for one period, from live active counts.
create or replace function public.billing_quote_internal(_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare st billing_settings; sub school_subscriptions; pkg school_packages;
  l integer; t integer; lr numeric; tr numeric; plan text; subtotal numeric; disc numeric; pct numeric;
begin
  select * into st from billing_settings where id;
  select * into sub from school_subscriptions where school_id = _school;
  select count(*) into l from learners where school_id = _school and status = 'active';
  select count(*) into t from teachers where school_id = _school and status = 'active';
  plan := coalesce(sub.plan, 'per_head');
  lr := coalesce(sub.learner_rate, st.learner_rate, 0);
  tr := coalesce(sub.teacher_rate, st.teacher_rate, 0);
  if plan = 'package' then
    select * into pkg from school_packages where id = sub.package_id;
    if pkg.id is null then raise exception 'Choose a package for this school first'; end if;
    subtotal := pkg.amount;
  else
    subtotal := l * lr + t * tr;
  end if;
  pct := coalesce(sub.discount_percent, 0);
  disc := round(subtotal * pct / 100, 2);
  return jsonb_build_object('learners', l, 'teachers', t, 'learner_rate', lr, 'teacher_rate', tr, 'plan', plan,
    'package_name', pkg.name, 'subtotal', subtotal, 'discount_percent', pct, 'discount_amount', disc, 'total', subtotal - disc);
end $$;
revoke execute on function public.billing_quote_internal(uuid) from public, anon, authenticated;
grant execute on function public.billing_quote_internal(uuid) to service_role;

create or replace function public.school_billing_overview() returns table(school_id uuid, learners integer, teachers integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_system_admin(auth.uid()) then raise exception 'Only system administrators can view billing for all schools'; end if;
  return query select s.id,
    (select count(*)::integer from learners l where l.school_id = s.id and l.status = 'active'),
    (select count(*)::integer from teachers t where t.school_id = s.id and t.status = 'active')
  from schools s;
end $$;
revoke execute on function public.school_billing_overview() from public, anon;
grant execute on function public.school_billing_overview() to authenticated, service_role;

create or replace function public.create_school_invoice(_school uuid, _period_label text, _period_start date, _period_end date, _due_on date, _notes text)
returns public.school_invoices language plpgsql security definer set search_path = public as $$
declare q jsonb; inv school_invoices;
begin
  if not is_system_admin(auth.uid()) then raise exception 'Only system administrators can create invoices'; end if;
  if coalesce(trim(_period_label), '') = '' then raise exception 'Enter the billing period'; end if;
  if not exists(select 1 from schools where id = _school) then raise exception 'School not found'; end if;
  q := billing_quote_internal(_school);
  insert into school_invoices (invoice_no, school_id, period_label, period_start, period_end, due_on, plan, package_name, learners, teachers,
    learner_rate, teacher_rate, subtotal, discount_percent, discount_amount, total, notes, created_by)
  values ('SM-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('school_invoice_seq')::text, 5, '0'), _school, trim(_period_label), _period_start, _period_end, _due_on,
    q->>'plan', q->>'package_name', (q->>'learners')::int, (q->>'teachers')::int, (q->>'learner_rate')::numeric, (q->>'teacher_rate')::numeric,
    (q->>'subtotal')::numeric, (q->>'discount_percent')::numeric, (q->>'discount_amount')::numeric, (q->>'total')::numeric, coalesce(_notes, ''), auth.uid())
  returning * into inv;
  return inv;
end $$;
revoke execute on function public.create_school_invoice(uuid, text, date, date, date, text) from public, anon;
grant execute on function public.create_school_invoice(uuid, text, date, date, date, text) to authenticated, service_role;

-- Payments: each system checks only its own invoices.
create or replace function public.check_billing_payment() returns trigger
language plpgsql security definer set search_path = public as $$
declare inv_school uuid; inv_total numeric; inv_status text; paid numeric;
begin
  if tg_table_name = 'school_payments' then
    select school_id, total, status into inv_school, inv_total, inv_status from school_invoices where id = new.invoice_id for update;
    select coalesce(sum(amount), 0) into paid from school_payments where invoice_id = new.invoice_id and status = 'confirmed' and id <> new.id;
  else
    select school_id, total, status into inv_school, inv_total, inv_status from ai_invoices where id = new.invoice_id for update;
    select coalesce(sum(amount), 0) into paid from ai_payments where invoice_id = new.invoice_id and status = 'confirmed' and id <> new.id;
  end if;
  if inv_school is null then raise exception 'Invoice not found'; end if;
  if tg_op = 'UPDATE' and (new.invoice_id <> old.invoice_id or new.amount <> old.amount) then raise exception 'Reverse this payment and record a new one instead'; end if;
  new.school_id := inv_school;
  if tg_op = 'INSERT' then
    if inv_status = 'void' then raise exception 'This invoice was cancelled'; end if;
    new.confirmed_by := coalesce(auth.uid(), new.confirmed_by);
  end if;
  if new.status = 'confirmed' and paid + new.amount > inv_total then raise exception 'This payment is more than the outstanding balance of %', inv_total - paid; end if;
  return new;
end $$;
create trigger check_school_payment before insert or update on public.school_payments for each row execute function public.check_billing_payment();
create trigger check_ai_payment before insert or update on public.ai_payments for each row execute function public.check_billing_payment();

-- AI package assignment, renewal and top-ups
create or replace function public.assign_ai_package(_school uuid, _package uuid, _year integer, _term integer, _starts date, _expires date, _with_invoice boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare p ai_packages; sid uuid;
begin
  if not is_system_admin(auth.uid()) then raise exception 'Only system administrators can assign AI packages'; end if;
  select * into p from ai_packages where id = _package;
  if p.id is null then raise exception 'Package not found'; end if;
  if not exists(select 1 from schools where id = _school) then raise exception 'School not found'; end if;
  if _expires < _starts then raise exception 'The expiry date must be on or after the start date'; end if;
  update ai_subscriptions set status = 'ended' where school_id = _school and status in ('active','suspended');
  insert into ai_subscriptions (school_id, package_id, package_name, price, academic_year, term, starts_on, expires_on, schemes_quota, lesson_plans_quota, uploads_quota, created_by)
  values (_school, p.id, p.name, p.price, _year, _term, _starts, _expires, p.schemes, p.lesson_plans, p.uploads, auth.uid()) returning id into sid;
  if _with_invoice then
    insert into ai_invoices (invoice_no, school_id, subscription_id, description, due_on, total, created_by)
    values ('AI-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('ai_invoice_seq')::text, 5, '0'), _school, sid,
      'AI Planner ' || p.name || ' package, Term ' || _term || ' ' || _year, _starts, p.price, auth.uid());
  end if;
  return sid;
end $$;
revoke execute on function public.assign_ai_package(uuid, uuid, integer, integer, date, date, boolean) from public, anon;
grant execute on function public.assign_ai_package(uuid, uuid, integer, integer, date, date, boolean) to authenticated, service_role;

create or replace function public.ai_add_topup(_subscription uuid, _schemes integer, _lesson_plans integer, _uploads integer, _amount numeric, _note text)
returns void language plpgsql security definer set search_path = public as $$
declare s ai_subscriptions;
begin
  if not is_system_admin(auth.uid()) then raise exception 'Only system administrators can add AI top-ups'; end if;
  select * into s from ai_subscriptions where id = _subscription for update;
  if s.id is null then raise exception 'Subscription not found'; end if;
  if coalesce(_schemes,0) < 0 or coalesce(_lesson_plans,0) < 0 or coalesce(_uploads,0) < 0 or coalesce(_amount,0) < 0 then raise exception 'Top-up values cannot be negative'; end if;
  if coalesce(_schemes,0) + coalesce(_lesson_plans,0) + coalesce(_uploads,0) = 0 then raise exception 'Enter at least one credit to add'; end if;
  update ai_subscriptions set schemes_quota = schemes_quota + coalesce(_schemes,0), lesson_plans_quota = lesson_plans_quota + coalesce(_lesson_plans,0),
    uploads_quota = uploads_quota + coalesce(_uploads,0) where id = s.id;
  insert into ai_topups (school_id, subscription_id, schemes, lesson_plans, uploads, amount, note, created_by)
  values (s.school_id, s.id, coalesce(_schemes,0), coalesce(_lesson_plans,0), coalesce(_uploads,0), coalesce(_amount,0), coalesce(_note,''), auth.uid());
  if coalesce(_amount,0) > 0 then
    insert into ai_invoices (invoice_no, school_id, subscription_id, description, due_on, total, created_by)
    values ('AI-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('ai_invoice_seq')::text, 5, '0'), s.school_id, s.id,
      'AI Planner top-up: ' || coalesce(_schemes,0) || ' schemes, ' || coalesce(_lesson_plans,0) || ' lesson plans, ' || coalesce(_uploads,0) || ' uploads', current_date, _amount, auth.uid());
  end if;
end $$;
revoke execute on function public.ai_add_topup(uuid, integer, integer, integer, numeric, text) from public, anon;
grant execute on function public.ai_add_topup(uuid, integer, integer, integer, numeric, text) to authenticated, service_role;

-- AI credits: taken and returned only by the server.
create or replace function public.ai_consume(_school uuid, _kind text, _user uuid, _detail text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s ai_subscriptions; today date := (now() at time zone 'Africa/Nairobi')::date; quota integer; used integer; uid uuid; label text;
begin
  if _kind not in ('schemes','lesson_plans','uploads') then raise exception 'Unknown AI credit type'; end if;
  label := case _kind when 'schemes' then 'schemes of work' when 'lesson_plans' then 'lesson plans' else 'document uploads' end;
  select * into s from ai_subscriptions where school_id = _school and status <> 'ended' order by expires_on desc, created_at desc limit 1 for update;
  if s.id is null then return jsonb_build_object('ok', false, 'error', 'This school has no AI Planner subscription. Ask Worshipper Edu to assign an AI package.'); end if;
  if s.status = 'suspended' then return jsonb_build_object('ok', false, 'error', 'This school''s AI Planner subscription is suspended.'); end if;
  if today < s.starts_on then return jsonb_build_object('ok', false, 'error', 'This school''s AI Planner subscription starts on ' || to_char(s.starts_on, 'DD Mon YYYY') || '.'); end if;
  if today > s.expires_on then return jsonb_build_object('ok', false, 'error', 'This school''s AI Planner subscription expired on ' || to_char(s.expires_on, 'DD Mon YYYY') || '. Renew it to continue.'); end if;
  quota := case _kind when 'schemes' then s.schemes_quota when 'lesson_plans' then s.lesson_plans_quota else s.uploads_quota end;
  used := case _kind when 'schemes' then s.schemes_used when 'lesson_plans' then s.lesson_plans_used else s.uploads_used end;
  if used >= quota then return jsonb_build_object('ok', false, 'error', 'This school has used all ' || quota || ' AI ' || label || ' for this term. Ask Worshipper Edu for a top-up.'); end if;
  update ai_subscriptions set schemes_used = schemes_used + (_kind = 'schemes')::int, lesson_plans_used = lesson_plans_used + (_kind = 'lesson_plans')::int,
    uploads_used = uploads_used + (_kind = 'uploads')::int where id = s.id;
  insert into ai_usage (school_id, subscription_id, kind, detail, user_id) values (_school, s.id, _kind, left(coalesce(_detail, ''), 200), _user) returning id into uid;
  return jsonb_build_object('ok', true, 'usage_id', uid, 'remaining', quota - used - 1);
end $$;
create or replace function public.ai_refund(_usage uuid) returns void
language plpgsql security definer set search_path = public as $$
declare u ai_usage;
begin
  update ai_usage set refunded_at = now() where id = _usage and refunded_at is null returning * into u;
  if u.id is null then return; end if;
  update ai_subscriptions set schemes_used = greatest(schemes_used - (u.kind = 'schemes')::int, 0), lesson_plans_used = greatest(lesson_plans_used - (u.kind = 'lesson_plans')::int, 0),
    uploads_used = greatest(uploads_used - (u.kind = 'uploads')::int, 0) where id = u.subscription_id;
end $$;
revoke execute on function public.ai_consume(uuid, text, uuid, text) from public, anon, authenticated;
revoke execute on function public.ai_refund(uuid) from public, anon, authenticated;
grant execute on function public.ai_consume(uuid, text, uuid, text) to service_role;
grant execute on function public.ai_refund(uuid) to service_role;