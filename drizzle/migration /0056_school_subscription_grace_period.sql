
-- School Management subscription grace period: three full calendar days.
-- Manual suspension remains immediate.
-- AI Planner billing is not affected.

create or replace function public.is_school_staff(_uid uuid, _school uuid)
returns boolean
language sql stable security definer
set search_path = public
as $function$
  select exists (
    select 1
    from public.user_roles r
    join public.schools s on s.id = r.school_id
    where r.user_id = _uid
      and r.school_id = _school
      and s.status = 'active'
      and r.role not in ('parent', 'learner')
  )
  and not exists (
    select 1
    from public.school_subscriptions b
    where b.school_id = _school
      and (
        b.status = 'suspended'
        or (
          b.expires_on is not null
          and current_date > b.expires_on + 3
        )
      )
  );
$function$;

create or replace function public.can_manage_school(_uid uuid, _school uuid)
returns boolean
language sql stable security definer
set search_path = public
as $function$
  select exists (
    select 1
    from public.user_roles r
    join public.schools s on s.id = r.school_id
    where r.user_id = _uid
      and r.school_id = _school
      and s.status = 'active'
      and r.role in ('school_admin', 'headteacher', 'deputy_headteacher')
  )
  and not exists (
    select 1
    from public.school_subscriptions b
    where b.school_id = _school
      and (
        b.status = 'suspended'
        or (
          b.expires_on is not null
          and current_date > b.expires_on + 3
        )
      )
  );
$function$;

comment on function public.is_school_staff(uuid, uuid) is
  'Staff access is blocked for inactive schools, manually suspended subscriptions, or subscriptions more than three calendar days past expiry.';

comment on function public.can_manage_school(uuid, uuid) is
  'School management access is blocked for inactive schools, manually suspended subscriptions, or subscriptions more than three calendar days past expiry.';
