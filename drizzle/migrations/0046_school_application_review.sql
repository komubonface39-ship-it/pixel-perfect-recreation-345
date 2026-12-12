alter table public.schools add column if not exists platform_code text;
create unique index if not exists schools_platform_code_key on public.schools(platform_code) where platform_code is not null;
create sequence if not exists public.school_platform_code_seq;

create or replace function public.next_school_platform_code() returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  loop
    c := 'WE-' || lpad(nextval('public.school_platform_code_seq')::text, 5, '0');
    exit when not exists (select 1 from schools where platform_code = c);
  end loop;
  return c;
end $$;
revoke execute on function public.next_school_platform_code() from public, anon, authenticated;

create table public.school_applications (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null unique references public.schools(id) on delete cascade,
  applicant_id uuid not null,
  status text not null default 'pending' check (status in ('pending','correction_requested','approved','rejected','cancelled')),
  details jsonb not null default '{}'::jsonb,
  original jsonb,
  decision_reason text,
  decided_by uuid,
  decided_at timestamptz,
  submitted_at timestamptz not null default now(),
  resubmitted_at timestamptz,
  applicant_seen_at timestamptz,
  updated_at timestamptz not null default now()
);
grant select on public.school_applications to authenticated;
grant all on public.school_applications to service_role;
alter table public.school_applications enable row level security;
create index school_applications_applicant_idx on public.school_applications(applicant_id);
create index school_applications_status_idx on public.school_applications(status, submitted_at desc);
create policy "applications read" on public.school_applications for select to authenticated
  using (applicant_id = (select auth.uid()) or (select public.is_system_admin((select auth.uid()))));

create table public.school_application_events (
  id bigint generated always as identity primary key,
  application_id uuid not null references public.school_applications(id) on delete cascade,
  school_id uuid not null,
  applicant_id uuid not null,
  actor_id uuid,
  actor_name text not null default '',
  action text not null check (action in ('submitted','approved','correction_requested','rejected','cancelled','resubmitted','reopened','imported')),
  reason text,
  from_status text,
  to_status text not null,
  created_at timestamptz not null default now()
);
grant select on public.school_application_events to authenticated;
grant all on public.school_application_events to service_role;
alter table public.school_application_events enable row level security;
create index school_application_events_app_idx on public.school_application_events(application_id, created_at);
create index school_application_events_applicant_idx on public.school_application_events(applicant_id);
create policy "application events read" on public.school_application_events for select to authenticated
  using (applicant_id = (select auth.uid()) or (select public.is_system_admin((select auth.uid()))));

create table public.school_application_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.school_applications(id) on delete cascade,
  school_id uuid not null,
  kind text not null default 'Supporting document',
  file_name text not null,
  file_path text not null unique,
  uploaded_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
grant select, insert, delete on public.school_application_documents to authenticated;
grant all on public.school_application_documents to service_role;
alter table public.school_application_documents enable row level security;
create index school_application_documents_app_idx on public.school_application_documents(application_id);
create policy "application documents read" on public.school_application_documents for select to authenticated
  using ((select public.is_system_admin((select auth.uid()))) or application_id in (select id from public.school_applications where applicant_id = (select auth.uid())));
create policy "application documents add" on public.school_application_documents for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and file_path like school_id::text || '/%'
    and exists (select 1 from public.school_applications a where a.id = application_id and a.school_id = school_application_documents.school_id
      and a.applicant_id = (select auth.uid()) and a.status in ('pending','correction_requested')));
create policy "application documents remove" on public.school_application_documents for delete to authenticated
  using (exists (select 1 from public.school_applications a where a.id = application_id
      and a.applicant_id = (select auth.uid()) and a.status in ('pending','correction_requested')));

create policy "school application files read" on storage.objects for select to authenticated
  using (bucket_id = 'school-applications' and ((select public.is_system_admin((select auth.uid())))
    or exists (select 1 from public.school_applications a where a.school_id::text = (storage.foldername(name))[1] and a.applicant_id = (select auth.uid()))));
create policy "school application files add" on storage.objects for insert to authenticated
  with check (bucket_id = 'school-applications' and exists (select 1 from public.school_applications a
    where a.school_id::text = (storage.foldername(name))[1] and a.applicant_id = (select auth.uid()) and a.status in ('pending','correction_requested')));
create policy "school application files remove" on storage.objects for delete to authenticated
  using (bucket_id = 'school-applications' and exists (select 1 from public.school_applications a
    where a.school_id::text = (storage.foldername(name))[1] and a.applicant_id = (select auth.uid()) and a.status in ('pending','correction_requested')));

create or replace function public.school_application_details(_d jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select coalesce(jsonb_object_agg(k, left(trim(coalesce(_d->>k, '')), 500)), '{}'::jsonb)
  from unnest(array['applicant_name','applicant_position','applicant_phone','applicant_email','registration_number','knec_code','nemis_code',
    'school_phone','school_email','postal_address','website','sub_county','ward','physical_location','notes']) k
$$;

-- existing schools are already approved
do $$
declare s record; app uuid;
begin
  for s in select * from public.schools order by registered_at, id loop
    if s.status <> 'pending' and s.platform_code is null then
      update public.schools set platform_code = public.next_school_platform_code() where id = s.id;
    end if;
    insert into public.school_applications(school_id, applicant_id, status, decided_at, submitted_at, applicant_seen_at)
    values (s.id, s.created_by, case when s.status = 'pending' then 'pending' else 'approved' end,
      case when s.status = 'pending' then null else s.registered_at end, s.registered_at, now())
    returning id into app;
    insert into public.school_application_events(application_id, school_id, applicant_id, action, reason, to_status, created_at)
    values (app, s.id, s.created_by, case when s.status = 'pending' then 'submitted' else 'imported' end,
      case when s.status = 'pending' then null else 'Registered before application review was introduced' end,
      case when s.status = 'pending' then 'pending' else 'approved' end, s.registered_at);
  end loop;
end $$;

create or replace function public.handle_new_school_application() returns trigger
language plpgsql security definer set search_path = public as $$
declare app uuid; st text := case when new.status = 'pending' then 'pending' else 'approved' end;
begin
  insert into school_applications(school_id, applicant_id, status, applicant_seen_at)
  values (new.id, new.created_by, st, now()) returning id into app;
  insert into school_application_events(application_id, school_id, applicant_id, actor_id, actor_name, action, to_status)
  values (app, new.id, new.created_by, auth.uid(), coalesce((select full_name from profiles where id = auth.uid()), ''), 'submitted', st);
  return new;
end $$;
create trigger school_application_created after insert on public.schools
  for each row execute function public.handle_new_school_application();

create or replace function public.guard_school_status() returns trigger
language plpgsql security definer set search_path = public as $$
declare reviewing boolean := coalesce(current_setting('app.school_review', true), '') = 'on';
begin
  if new.status is distinct from old.status then
    if not is_system_admin(auth.uid()) then raise exception 'Only system administrators can change school status'; end if;
    if old.status = 'pending' and not reviewing then raise exception 'A school awaiting approval is activated through application review'; end if;
  end if;
  if new.platform_code is distinct from old.platform_code and not reviewing then
    raise exception 'The Worshipper Edu code is assigned on approval and cannot be changed';
  end if;
  return new;
end $$;

create or replace function public.submit_school_application(_school jsonb, _details jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); sid uuid; d jsonb := school_application_details(coalesce(_details, '{}'::jsonb));
begin
  if uid is null then raise exception 'Sign in to register a school' using errcode = '42501'; end if;
  if coalesce(trim(_school->>'name'), '') = '' or coalesce(trim(_school->>'school_code'), '') = '' then
    raise exception 'The school name and school code are required';
  end if;
  begin
    insert into schools(name, school_code, school_type, county, levels, created_by, status)
    values (trim(_school->>'name'), upper(trim(_school->>'school_code')), coalesce(nullif(trim(_school->>'school_type'), ''), 'Public'),
      nullif(trim(coalesce(_school->>'county', '')), ''),
      coalesce(array(select jsonb_array_elements_text(coalesce(_school->'levels', '[]'::jsonb))), '{}'), uid, 'pending')
    returning id into sid;
  exception when unique_violation then
    raise exception 'That school code is already registered.' using errcode = '23505';
  end;
  update school_applications set details = d,
    original = jsonb_build_object('school', (select jsonb_build_object('name', name, 'school_code', school_code, 'school_type', school_type, 'county', county, 'levels', to_jsonb(levels)) from schools where id = sid), 'details', d)
  where school_id = sid;
  return sid;
end $$;

create or replace function public.resubmit_school_application(_application uuid, _school jsonb, _details jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); a school_applications;
begin
  select * into a from school_applications where id = _application for update;
  if not found or uid is null or a.applicant_id <> uid then raise exception 'Application not found' using errcode = '42501'; end if;
  if a.status <> 'correction_requested' then raise exception 'This application can only be changed when a correction has been requested'; end if;
  if coalesce(trim(_school->>'name'), '') = '' or coalesce(trim(_school->>'school_code'), '') = '' then
    raise exception 'The school name and school code are required';
  end if;
  begin
    update schools set name = trim(_school->>'name'), school_code = upper(trim(_school->>'school_code')),
      school_type = coalesce(nullif(trim(_school->>'school_type'), ''), school_type),
      county = nullif(trim(coalesce(_school->>'county', '')), ''),
      levels = coalesce(array(select jsonb_array_elements_text(coalesce(_school->'levels', '[]'::jsonb))), '{}')
    where id = a.school_id and status = 'pending';
  exception when unique_violation then
    raise exception 'That school code is already registered.' using errcode = '23505';
  end;
  update school_applications set details = school_application_details(coalesce(_details, '{}'::jsonb)), status = 'pending',
    resubmitted_at = now(), updated_at = now(), applicant_seen_at = now() where id = a.id;
  insert into school_application_events(application_id, school_id, applicant_id, actor_id, actor_name, action, from_status, to_status)
  values (a.id, a.school_id, a.applicant_id, uid, coalesce((select full_name from profiles where id = uid), ''), 'resubmitted', a.status, 'pending');
  return a.school_id;
end $$;

create or replace function public.review_school_application(_application uuid, _action text, _reason text) returns public.school_applications
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); a school_applications; nxt text; prev text; r text := nullif(trim(coalesce(_reason, '')), '');
begin
  if uid is null or not is_system_admin(uid) then
    raise exception 'Only System Administrators can review school applications' using errcode = '42501';
  end if;
  select * into a from school_applications where id = _application for update;
  if not found then raise exception 'Application not found'; end if;
  prev := a.status;
  nxt := case
    when _action = 'approve' and prev = 'pending' then 'approved'
    when _action = 'request_correction' and prev = 'pending' then 'correction_requested'
    when _action = 'reject' and prev in ('pending','correction_requested') then 'rejected'
    when _action = 'cancel' and prev in ('pending','correction_requested') then 'cancelled'
    when _action = 'reopen' and prev in ('rejected','cancelled') then 'pending'
  end;
  if nxt is null then raise exception 'This action is not available for an application that is %', replace(prev, '_', ' '); end if;
  if _action in ('request_correction','reject','cancel') and r is null then raise exception 'A reason is required'; end if;
  if nxt = 'approved' then
    perform set_config('app.school_review', 'on', true);
    update schools set status = 'active', platform_code = coalesce(platform_code, next_school_platform_code())
      where id = a.school_id and status = 'pending';
    if not found then raise exception 'This school is no longer awaiting approval'; end if;
    perform set_config('app.school_review', 'off', true);
  end if;
  update school_applications set status = nxt, decision_reason = r, decided_by = uid, decided_at = now(),
    applicant_seen_at = null, updated_at = now() where id = a.id returning * into a;
  insert into school_application_events(application_id, school_id, applicant_id, actor_id, actor_name, action, reason, from_status, to_status)
  values (a.id, a.school_id, a.applicant_id, uid, coalesce((select full_name from profiles where id = uid), ''),
    case _action when 'approve' then 'approved' when 'request_correction' then 'correction_requested' when 'reject' then 'rejected' when 'cancel' then 'cancelled' else 'reopened' end,
    r, prev, nxt);
  return a;
end $$;

create or replace function public.acknowledge_school_decision(_application uuid) returns void
language sql security definer set search_path = public as $$
  update school_applications set applicant_seen_at = now() where id = _application and applicant_id = auth.uid()
$$;

revoke execute on function public.submit_school_application(jsonb, jsonb) from public, anon;
revoke execute on function public.resubmit_school_application(uuid, jsonb, jsonb) from public, anon;
revoke execute on function public.review_school_application(uuid, text, text) from public, anon;
revoke execute on function public.acknowledge_school_decision(uuid) from public, anon;
revoke execute on function public.handle_new_school_application() from public, anon, authenticated;
grant execute on function public.submit_school_application(jsonb, jsonb) to authenticated;
grant execute on function public.resubmit_school_application(uuid, jsonb, jsonb) to authenticated;
grant execute on function public.review_school_application(uuid, text, text) to authenticated;
grant execute on function public.acknowledge_school_decision(uuid) to authenticated;