-- Prevent a school from being registered more than once, even when a
-- second applicant enters a differently formatted official identifier.
-- The advisory locks serialize concurrent submissions for the same identity.

create or replace function public.guard_duplicate_school_application()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  school_row public.schools;
  lock_key text;
  normalized_code text;
  normalized_registration text;
  normalized_knec text;
  normalized_nemis text;
  normalized_name text;
  normalized_county text;
begin
  select * into school_row
  from public.schools
  where id = new.school_id;

  if not found then
    raise exception 'The school for this application could not be found.';
  end if;

  normalized_code := nullif(regexp_replace(upper(trim(coalesce(school_row.school_code, ''))), '[^A-Z0-9]', '', 'g'), '');
  normalized_registration := nullif(regexp_replace(upper(trim(coalesce(new.details->>'registration_number', ''))), '[^A-Z0-9]', '', 'g'), '');
  normalized_knec := nullif(regexp_replace(upper(trim(coalesce(new.details->>'knec_code', ''))), '[^A-Z0-9]', '', 'g'), '');
  normalized_nemis := nullif(regexp_replace(upper(trim(coalesce(new.details->>'nemis_code', ''))), '[^A-Z0-9]', '', 'g'), '');
  normalized_name := lower(regexp_replace(trim(school_row.name), '\s+', ' ', 'g'));
  normalized_county := lower(regexp_replace(trim(coalesce(school_row.county, '')), '\s+', ' ', 'g'));

  -- Acquire all identity locks in a stable order to avoid deadlocks.
  for lock_key in
    select distinct identity_key
    from unnest(array[
      'name:' || normalized_name || '|county:' || normalized_county,
      case when normalized_code is not null then 'code:' || normalized_code end,
      case when normalized_registration is not null then 'registration:' || normalized_registration end,
      case when normalized_knec is not null then 'knec:' || normalized_knec end,
      case when normalized_nemis is not null then 'nemis:' || normalized_nemis end
    ]) as identity_keys(identity_key)
    where identity_key is not null
    order by identity_key
  loop
    perform pg_advisory_xact_lock(hashtextextended(lock_key, 0));
  end loop;

  -- The same official name in the same county is treated as the same school.
  if exists (
    select 1
    from public.schools s
    where s.id <> new.school_id
      and lower(regexp_replace(trim(s.name), '\s+', ' ', 'g')) = normalized_name
      and lower(regexp_replace(trim(coalesce(s.county, '')), '\s+', ' ', 'g')) = normalized_county
  ) then
    raise exception 'A school with this official name is already registered in this county. Contact Worshipper Edu support if this is a separate institution.'
      using errcode = '23505';
  end if;

  -- Official identifiers are compared without spaces or punctuation.
  if exists (
    select 1
    from public.school_applications a
    where a.school_id <> new.school_id
      and (
        (normalized_registration is not null and
          nullif(regexp_replace(upper(trim(coalesce(a.details->>'registration_number', ''))), '[^A-Z0-9]', '', 'g'), '') = normalized_registration)
        or
        (normalized_knec is not null and
          nullif(regexp_replace(upper(trim(coalesce(a.details->>'knec_code', ''))), '[^A-Z0-9]', '', 'g'), '') = normalized_knec)
        or
        (normalized_nemis is not null and
          nullif(regexp_replace(upper(trim(coalesce(a.details->>'nemis_code', ''))), '[^A-Z0-9]', '', 'g'), '') = normalized_nemis)
      )
  ) then
    raise exception 'One of these official school identifiers (Ministry registration, KNEC or NEMIS/KEMIS) is already linked to another school.'
      using errcode = '23505';
  end if;

  -- Also protect the school code if a legacy record contains inconsistent formatting.
  if normalized_code is not null and exists (
    select 1
    from public.schools s
    where s.id <> new.school_id
      and nullif(regexp_replace(upper(trim(coalesce(s.school_code, ''))), '[^A-Z0-9]', '', 'g'), '') = normalized_code
  ) then
    raise exception 'That official school code is already registered.' using errcode = '23505';
  end if;

  return new;
end;
$$;

drop trigger if exists school_application_duplicate_guard on public.school_applications;
create trigger school_application_duplicate_guard
before insert or update of details, school_id
on public.school_applications
for each row
execute function public.guard_duplicate_school_application();

revoke execute on function public.guard_duplicate_school_application() from public, anon, authenticated;
