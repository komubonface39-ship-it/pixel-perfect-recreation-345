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
    when _action = 'reject' and prev in ('pending','correction_requested','approved') then 'rejected'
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
  elsif prev = 'approved' then
    -- rejecting after approval: the school stops being active; its records stay
    update schools set status = 'pending' where id = a.school_id and status <> 'pending';
  end if;
  update school_applications set status = nxt, decision_reason = r, decided_by = uid, decided_at = now(),
    applicant_seen_at = null, updated_at = now() where id = a.id returning * into a;
  insert into school_application_events(application_id, school_id, applicant_id, actor_id, actor_name, action, reason, from_status, to_status)
  values (a.id, a.school_id, a.applicant_id, uid, coalesce((select full_name from profiles where id = uid), ''),
    case _action when 'approve' then 'approved' when 'request_correction' then 'correction_requested' when 'reject' then 'rejected' when 'cancel' then 'cancelled' else 'reopened' end,
    r, prev, nxt);
  return a;
end $$;