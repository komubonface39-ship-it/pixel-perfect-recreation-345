create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  term_id uuid not null references public.academic_terms(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  title text not null,
  kind text not null default 'Formative',
  max_score numeric not null default 100 check (max_score > 0),
  created_by uuid,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.assessments to authenticated;
grant all on public.assessments to service_role;
alter table public.assessments enable row level security;
create policy "assess read" on public.assessments for select to authenticated using (public.is_school_staff(auth.uid(), school_id) or public.is_system_admin(auth.uid()));
create policy "assess write" on public.assessments for insert to authenticated with check (public.is_school_staff(auth.uid(), school_id));
create policy "assess update" on public.assessments for update to authenticated using (public.is_school_staff(auth.uid(), school_id));
create policy "assess delete" on public.assessments for delete to authenticated using (public.can_manage_school(auth.uid(), school_id) or created_by = auth.uid());

create table public.assessment_marks (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  learner_id uuid not null references public.learners(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  score numeric check (score >= 0),
  comment text,
  updated_at timestamptz not null default now(),
  unique (assessment_id, learner_id)
);
grant select, insert, update, delete on public.assessment_marks to authenticated;
grant all on public.assessment_marks to service_role;
alter table public.assessment_marks enable row level security;
create policy "marks read" on public.assessment_marks for select to authenticated using (public.is_school_staff(auth.uid(), school_id) or public.is_system_admin(auth.uid()));
create policy "marks insert" on public.assessment_marks for insert to authenticated with check (public.is_school_staff(auth.uid(), school_id));
create policy "marks update" on public.assessment_marks for update to authenticated using (public.is_school_staff(auth.uid(), school_id));

create or replace function public.check_mark() returns trigger language plpgsql as $$
declare mx numeric;
begin
  select max_score into mx from public.assessments where id = new.assessment_id;
  if new.score is not null and new.score > mx then raise exception 'Score % is above the maximum of %', new.score, mx; end if;
  new.updated_at := now();
  return new;
end $$;
create trigger check_mark before insert or update on public.assessment_marks for each row execute function public.check_mark();

create table public.report_cards (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  learner_id uuid not null references public.learners(id) on delete cascade,
  term_id uuid not null references public.academic_terms(id) on delete cascade,
  teacher_comment text,
  head_comment text,
  status text not null default 'draft' check (status in ('draft','submitted','approved')),
  approved_by uuid,
  approved_at timestamptz,
  unique (learner_id, term_id)
);
grant select, insert, update on public.report_cards to authenticated;
grant all on public.report_cards to service_role;
alter table public.report_cards enable row level security;
create policy "reports read" on public.report_cards for select to authenticated using (public.is_school_staff(auth.uid(), school_id) or public.is_system_admin(auth.uid()));
create policy "reports insert" on public.report_cards for insert to authenticated with check (public.is_school_staff(auth.uid(), school_id) and status <> 'approved');
create policy "reports update" on public.report_cards for update to authenticated using (public.is_school_staff(auth.uid(), school_id));

create or replace function public.guard_report_approval() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.status = 'approved' and old.status <> 'approved' then
    if not can_manage_school(auth.uid(), new.school_id) then raise exception 'Only the headteacher or deputy can approve reports'; end if;
    new.approved_by := auth.uid(); new.approved_at := now();
  elsif old.status = 'approved' and not can_manage_school(auth.uid(), new.school_id) then
    raise exception 'Approved reports can only be changed by the headteacher or deputy';
  end if;
  if new.status <> 'approved' then new.approved_by := null; new.approved_at := null; end if;
  return new;
end $$;
create trigger guard_report_approval before update on public.report_cards for each row execute function public.guard_report_approval();

create trigger audit_assessments after insert or update or delete on public.assessments for each row execute function public.write_audit();
create trigger audit_reports after insert or update on public.report_cards for each row execute function public.write_audit();