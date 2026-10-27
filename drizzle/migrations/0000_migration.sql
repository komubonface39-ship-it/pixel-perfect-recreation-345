create type public.app_role as enum ('system_admin','school_admin','headteacher','deputy_headteacher','teacher','class_teacher','sports_coordinator','career_teacher','librarian','parent','learner','competition_official');
create type public.school_status as enum ('pending','active','suspended','archived');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  created_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

create table public.schools (
  id uuid primary key default gen_random_uuid(),
  school_code text not null unique,
  name text not null,
  school_type text not null default 'Public',
  levels text[] not null default '{}',
  county text,
  profile text,
  status public.school_status not null default 'pending',
  created_by uuid not null,
  registered_at timestamptz not null default now()
);
grant select, insert, update on public.schools to authenticated;
grant all on public.schools to service_role;
alter table public.schools enable row level security;

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  school_id uuid references public.schools(id) on delete cascade,
  unique (user_id, role, school_id)
);
grant select, insert, delete on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.is_system_admin(_uid uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from user_roles where user_id=_uid and role='system_admin') $$;
create or replace function public.is_school_member(_uid uuid, _school uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from user_roles where user_id=_uid and school_id=_school) $$;
create or replace function public.is_school_staff(_uid uuid, _school uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from user_roles r join schools s on s.id=r.school_id where r.user_id=_uid and r.school_id=_school and s.status='active' and r.role not in ('parent','learner')) $$;
create or replace function public.can_manage_school(_uid uuid, _school uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from user_roles r join schools s on s.id=r.school_id where r.user_id=_uid and r.school_id=_school and s.status='active' and r.role in ('school_admin','headteacher','deputy_headteacher')) $$;

create policy "own profile read" on public.profiles for select to authenticated using (id=auth.uid() or public.is_system_admin(auth.uid()));
create policy "own profile insert" on public.profiles for insert to authenticated with check (id=auth.uid());
create policy "own profile update" on public.profiles for update to authenticated using (id=auth.uid());

create policy "schools read" on public.schools for select to authenticated using (public.is_system_admin(auth.uid()) or public.is_school_member(auth.uid(), id) or created_by=auth.uid());
create policy "schools register" on public.schools for insert to authenticated with check (created_by=auth.uid() and status='pending');
create policy "schools update" on public.schools for update to authenticated using (public.is_system_admin(auth.uid()) or public.can_manage_school(auth.uid(), id));

create policy "roles read" on public.user_roles for select to authenticated using (user_id=auth.uid() or public.is_system_admin(auth.uid()) or (school_id is not null and public.can_manage_school(auth.uid(), school_id)));
create policy "roles admin manage" on public.user_roles for insert to authenticated with check (public.is_system_admin(auth.uid()) or (school_id is not null and role <> 'system_admin' and public.can_manage_school(auth.uid(), school_id)));
create policy "roles admin delete" on public.user_roles for delete to authenticated using (public.is_system_admin(auth.uid()) or (school_id is not null and role <> 'system_admin' and public.can_manage_school(auth.uid(), school_id)));

-- school creator becomes its school admin
create or replace function public.handle_new_school() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into user_roles(user_id, role, school_id) values (new.created_by,'school_admin',new.id); return new; end $$;
create trigger on_school_created after insert on public.schools for each row execute function public.handle_new_school();

-- block non-admins from changing status
create or replace function public.guard_school_status() returns trigger language plpgsql security definer set search_path=public as $$
begin if new.status is distinct from old.status and not is_system_admin(auth.uid()) then raise exception 'Only system administrators can change school status'; end if; return new; end $$;
create trigger guard_school_status before update on public.schools for each row execute function public.guard_school_status();

-- new user: profile; first user becomes system admin
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into profiles(id, full_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''));
  if not exists (select 1 from user_roles where role='system_admin') then
    insert into user_roles(user_id, role) values (new.id,'system_admin');
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  grade text not null,
  stream text not null default 'A',
  class_teacher_id uuid,
  unique (school_id, grade, stream)
);
grant select, insert, update, delete on public.classes to authenticated;
grant all on public.classes to service_role;
alter table public.classes enable row level security;
create policy "classes read" on public.classes for select to authenticated using (public.is_school_staff(auth.uid(), school_id) or public.is_system_admin(auth.uid()));
create policy "classes manage" on public.classes for all to authenticated using (public.can_manage_school(auth.uid(), school_id)) with check (public.can_manage_school(auth.uid(), school_id));

create table public.teachers (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_code text not null,
  tsc_number text,
  first_name text not null,
  last_name text not null,
  email text,
  phone text,
  subjects text[] not null default '{}',
  status text not null default 'active',
  created_at timestamptz not null default now(),
  unique (school_id, teacher_code)
);
grant select, insert, update, delete on public.teachers to authenticated;
grant all on public.teachers to service_role;
alter table public.teachers enable row level security;
create policy "teachers read" on public.teachers for select to authenticated using (public.is_school_staff(auth.uid(), school_id) or public.is_system_admin(auth.uid()));
create policy "teachers manage" on public.teachers for all to authenticated using (public.can_manage_school(auth.uid(), school_id)) with check (public.can_manage_school(auth.uid(), school_id));

create table public.learners (
  id uuid primary key default gen_random_uuid(),
  assessment_number text not null unique,
  school_id uuid not null references public.schools(id) on delete restrict,
  admission_number text not null,
  first_name text not null,
  last_name text not null,
  gender text not null,
  date_of_birth date,
  grade text not null,
  stream text not null default 'A',
  guardian_name text,
  guardian_phone text,
  previous_school text,
  enrollment_date date not null default current_date,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  unique (school_id, admission_number)
);
grant select, insert, update on public.learners to authenticated;
grant all on public.learners to service_role;
alter table public.learners enable row level security;
create policy "learners read" on public.learners for select to authenticated using (public.is_school_staff(auth.uid(), school_id) or public.is_system_admin(auth.uid()));
create policy "learners insert" on public.learners for insert to authenticated with check (public.can_manage_school(auth.uid(), school_id));
create policy "learners update" on public.learners for update to authenticated using (public.can_manage_school(auth.uid(), school_id));

-- permanent learner ID cannot change
create or replace function public.guard_learner_id() returns trigger language plpgsql as $$
begin if new.assessment_number <> old.assessment_number then raise exception 'Assessment number is permanent'; end if; return new; end $$;
create trigger guard_learner_id before update on public.learners for each row execute function public.guard_learner_id();

create table public.audit_log (
  id bigint generated always as identity primary key,
  school_id uuid,
  user_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  created_at timestamptz not null default now()
);
grant select on public.audit_log to authenticated;
grant all on public.audit_log to service_role;
alter table public.audit_log enable row level security;
create policy "audit read" on public.audit_log for select to authenticated using (public.is_system_admin(auth.uid()) or (school_id is not null and public.can_manage_school(auth.uid(), school_id)));

create or replace function public.write_audit() returns trigger language plpgsql security definer set search_path=public as $$
declare r record;
begin
  if tg_op='DELETE' then r:=old; else r:=new; end if;
  insert into audit_log(school_id,user_id,action,entity,entity_id)
  values (case when tg_table_name='schools' then r.id else (to_jsonb(r)->>'school_id')::uuid end, auth.uid(), lower(tg_op), tg_table_name, r.id::text);
  return r;
end $$;
create trigger audit_schools after insert or update on public.schools for each row execute function public.write_audit();
create trigger audit_learners after insert or update on public.learners for each row execute function public.write_audit();
create trigger audit_teachers after insert or update or delete on public.teachers for each row execute function public.write_audit();
create trigger audit_classes after insert or update or delete on public.classes for each row execute function public.write_audit();