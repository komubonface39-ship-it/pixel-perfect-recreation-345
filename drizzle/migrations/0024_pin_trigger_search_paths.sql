ALTER FUNCTION public.guard_csl_activation() SET search_path = public;
ALTER FUNCTION public.guard_learner_id() SET search_path = public;
ALTER FUNCTION public.guard_trip_confirmation() SET search_path = public;
REVOKE EXECUTE ON FUNCTION public.guard_csl_activation() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_learner_id() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_trip_confirmation() FROM PUBLIC, anon, authenticated;