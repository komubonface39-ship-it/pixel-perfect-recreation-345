create table public.club_evidence (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  club_id uuid not null references public.clubs(id) on delete cascade,
  learner_id uuid references public.learners(id) on delete set null,
  file_name text not null,
  path text not null,
  caption text,
  uploaded_by uuid,
  created_at timestamptz not null default now()
);
grant select, insert, delete on public.club_evidence to authenticated;
grant all on public.club_evidence to service_role;
alter table public.club_evidence enable row level security;
create policy club_evidence_select on public.club_evidence for select to authenticated using (public.is_school_staff(auth.uid(), school_id));
create policy club_evidence_insert on public.club_evidence for insert to authenticated with check (public.is_school_staff(auth.uid(), school_id));
create policy club_evidence_delete on public.club_evidence for delete to authenticated using (public.can_manage_school(auth.uid(), school_id));
create policy "staff read club evidence" on storage.objects for select to authenticated using (bucket_id='club-evidence' and public.is_school_staff(auth.uid(), ((storage.foldername(name))[1])::uuid));
create policy "staff upload club evidence" on storage.objects for insert to authenticated with check (bucket_id='club-evidence' and public.is_school_staff(auth.uid(), ((storage.foldername(name))[1])::uuid));
create policy "managers delete club evidence" on storage.objects for delete to authenticated using (bucket_id='club-evidence' and public.can_manage_school(auth.uid(), ((storage.foldername(name))[1])::uuid));