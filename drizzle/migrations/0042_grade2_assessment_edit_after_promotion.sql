-- Record individual assessment-mark changes in the existing school audit log.
-- The existing write_audit() trigger function records actor, operation, entity and record id.
DROP TRIGGER IF EXISTS audit_assessment_marks ON public.assessment_marks;
CREATE TRIGGER audit_assessment_marks
AFTER INSERT OR UPDATE OR DELETE ON public.assessment_marks
FOR EACH ROW EXECUTE FUNCTION public.write_audit();
