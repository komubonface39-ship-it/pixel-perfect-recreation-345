create table public.academic_terms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  year int not null,
  term int not null check (term between 1 and 3),
  start_date date,
  end_date date,
  is_current boolean not null default false,
  unique (school_id, year, term)
);
grant select, insert, update, delete on public.academic_terms to authenticated;
grant all on public.academic_terms to service_role;
alter table public.academic_terms enable row level security;
create policy "terms read" on public.academic_terms for select to authenticated using (public.is_school_staff(auth.uid(), school_id) or public.is_system_admin(auth.uid()));
create policy "terms manage" on public.academic_terms for all to authenticated using (public.can_manage_school(auth.uid(), school_id)) with check (public.can_manage_school(auth.uid(), school_id));

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,
  code text,
  grades text[] not null default '{}',
  active boolean not null default true,
  unique (school_id, name)
);
grant select, insert, update, delete on public.subjects to authenticated;
grant all on public.subjects to service_role;
alter table public.subjects enable row level security;
create policy "subjects read" on public.subjects for select to authenticated using (public.is_school_staff(auth.uid(), school_id) or public.is_system_admin(auth.uid()));
create policy "subjects manage" on public.subjects for all to authenticated using (public.can_manage_school(auth.uid(), school_id)) with check (public.can_manage_school(auth.uid(), school_id));

create table public.subject_assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  teacher_id uuid references public.teachers(id) on delete set null,
  unique (subject_id, class_id)
);
grant select, insert, update, delete on public.subject_assignments to authenticated;
grant all on public.subject_assignments to service_role;
alter table public.subject_assignments enable row level security;
create policy "assign read" on public.subject_assignments for select to authenticated using (public.is_school_staff(auth.uid(), school_id) or public.is_system_admin(auth.uid()));
create policy "assign manage" on public.subject_assignments for all to authenticated using (public.can_manage_school(auth.uid(), school_id)) with check (public.can_manage_school(auth.uid(), school_id));

create type public.attendance_status as enum ('present','absent','late','authorized');
create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  learner_id uuid not null references public.learners(id) on delete cascade,
  date date not null,
  status public.attendance_status not null,
  reason text,
  recorded_by uuid,
  updated_at timestamptz not null default now(),
  unique (learner_id, date)
);
grant select, insert, update on public.attendance to authenticated;
grant all on public.attendance to service_role;
alter table public.attendance enable row level security;
create policy "attendance read" on public.attendance for select to authenticated using (public.is_school_staff(auth.uid(), school_id) or public.is_system_admin(auth.uid()));
create policy "attendance insert" on public.attendance for insert to authenticated with check (public.is_school_staff(auth.uid(), school_id) and recorded_by = auth.uid());
create policy "attendance update" on public.attendance for update to authenticated using (public.is_school_staff(auth.uid(), school_id)) with check (public.is_school_staff(auth.uid(), school_id));

create table public.attendance_corrections (
  id bigint generated always as identity primary key,
  attendance_id uuid not null references public.attendance(id) on delete cascade,
  school_id uuid not null,
  old_status public.attendance_status,
  new_status public.attendance_status,
  changed_by uuid,
  changed_at timestamptz not null default now()
);
grant select on public.attendance_corrections to authenticated;
grant all on public.attendance_corrections to service_role;
alter table public.attendance_corrections enable row level security;
create policy "corrections read" on public.attendance_corrections for select to authenticated using (public.can_manage_school(auth.uid(), school_id) or public.is_system_admin(auth.uid()));

create or replace function public.track_attendance_correction() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.status is distinct from old.status then
    insert into attendance_corrections(attendance_id, school_id, old_status, new_status, changed_by) values (new.id, new.school_id, old.status, new.status, auth.uid());
  end if;
  new.updated_at := now();
  new.recorded_by := old.recorded_by;
  return new;
end $$;
create trigger track_attendance_correction before update on public.attendance for each row execute function public.track_attendance_correction();

create trigger audit_subjects after insert or update or delete on public.subjects for each row execute function public.write_audit();
create trigger audit_terms after insert or update or delete on public.academic_terms for each row execute function public.write_audit();