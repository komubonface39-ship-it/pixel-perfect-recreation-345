create table public.learner_history (
  id bigint generated always as identity primary key,
  learner_id uuid not null references public.learners(id) on delete cascade,
  school_id uuid not null,
  event text not null,
  from_value text,
  to_value text,
  recorded_by uuid,
  created_at timestamptz not null default now()
);
grant select on public.learner_history to authenticated;
grant all on public.learner_history to service_role;
alter table public.learner_history enable row level security;
create policy "history read" on public.learner_history for select to authenticated using (
  public.is_system_admin(auth.uid())
  or exists (select 1 from public.learners l where l.id = learner_id and public.is_school_staff(auth.uid(), l.school_id))
);

create or replace function public.track_learner_changes() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.grade is distinct from old.grade then
    insert into learner_history(learner_id, school_id, event, from_value, to_value, recorded_by) values (new.id, new.school_id, 'grade', old.grade, new.grade, auth.uid());
  end if;
  if new.stream is distinct from old.stream then
    insert into learner_history(learner_id, school_id, event, from_value, to_value, recorded_by) values (new.id, new.school_id, 'stream', old.stream, new.stream, auth.uid());
  end if;
  if new.status is distinct from old.status then
    insert into learner_history(learner_id, school_id, event, from_value, to_value, recorded_by) values (new.id, new.school_id, 'status', old.status, new.status, auth.uid());
  end if;
  return new;
end $$;
create trigger track_learner_changes after update on public.learners for each row execute function public.track_learner_changes();

create or replace function public.track_learner_created() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into learner_history(learner_id, school_id, event, to_value, recorded_by) values (new.id, new.school_id, 'enrolled', new.grade || ' ' || new.stream, auth.uid());
  return new;
end $$;
create trigger track_learner_created after insert on public.learners for each row execute function public.track_learner_created();