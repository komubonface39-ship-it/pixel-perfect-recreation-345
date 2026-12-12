ALTER TABLE public.billing_settings ADD COLUMN IF NOT EXISTS payment_instructions text;

CREATE OR REPLACE FUNCTION public.my_school_billing_quote(_school uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare q jsonb; instructions text;
begin
  if auth.uid() is null or not (public.is_system_admin(auth.uid()) or public.can_view_billing(auth.uid(), _school)) then
    raise exception 'Billing details are shown only to the school administrator and head teachers' using errcode = '42501';
  end if;
  begin
    q := public.billing_quote_internal(_school);
  exception when raise_exception then
    q := jsonb_build_object('unavailable', true);
  end;
  select payment_instructions into instructions from public.billing_settings where id;
  return q || jsonb_build_object('payment_instructions', coalesce(instructions, ''));
end $function$;

REVOKE EXECUTE ON FUNCTION public.my_school_billing_quote(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_school_billing_quote(uuid) TO authenticated, service_role;