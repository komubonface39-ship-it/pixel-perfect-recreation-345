-- Automated onboarding email state. Service-role only: users cannot edit delivery state.
create table if not exists public.school_onboarding_emails (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  recipient_email text not null,
  recipient_name text not null default '',
  welcome_status text not null default 'pending'
    check (welcome_status in ('pending','sending','sent','failed','cancelled')),
  welcome_sent_at timestamptz,
  welcome_error text,
  reminder_status text not null default 'pending'
    check (reminder_status in ('pending','sending','sent','failed','cancelled')),
  reminder_due_at timestamptz not null default (now() + interval '3 days'),
  reminder_sent_at timestamptz,
  reminder_error text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists school_onboarding_due_idx
  on public.school_onboarding_emails(reminder_due_at)
  where reminder_status = 'pending';
alter table public.school_onboarding_emails enable row level security;
revoke all on public.school_onboarding_emails from anon, authenticated;
grant all on public.school_onboarding_emails to service_role;

-- Any school-scoped role means the user has joined a school; stop future reminders immediately.
create or replace function public.cancel_school_onboarding_for_member()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.school_id is not null then
    update public.school_onboarding_emails
       set welcome_status = case when welcome_status = 'pending' then 'cancelled' else welcome_status end,
           reminder_status = case when reminder_status in ('pending','sending','failed') then 'cancelled' else reminder_status end,
           completed_at = coalesce(completed_at, now()),
           updated_at = now()
     where user_id = new.user_id;
  end if;
  return new;
end $$;
drop trigger if exists cancel_school_onboarding_after_role on public.user_roles;
create trigger cancel_school_onboarding_after_role
after insert on public.user_roles
for each row execute function public.cancel_school_onboarding_for_member();
revoke execute on function public.cancel_school_onboarding_for_member() from public, anon, authenticated;
