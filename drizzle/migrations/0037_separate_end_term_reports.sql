CREATE TABLE public.end_term_assessment_rules (
 assessment_id uuid PRIMARY KEY REFERENCES public.assessments(id) ON DELETE CASCADE,
 school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','excluded')),
 weight numeric NOT NULL DEFAULT 1 CHECK (weight > 0 AND weight <= 1000),
 reviewed_by uuid,
 reviewed_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.end_term_assessment_rules TO authenticated;
GRANT ALL ON public.end_term_assessment_rules TO service_role;
ALTER TABLE public.end_term_assessment_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "School staff read end term eligibility" ON public.end_term_assessment_rules FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id) OR public.is_system_admin(auth.uid()));
CREATE POLICY "Managers configure end term eligibility" ON public.end_term_assessment_rules FOR ALL TO authenticated USING (public.can_manage_school(auth.uid(),school_id) OR public.is_system_admin(auth.uid())) WITH CHECK ((public.can_manage_school(auth.uid(),school_id) OR public.is_system_admin(auth.uid())) AND EXISTS (SELECT 1 FROM public.assessments a WHERE a.id=assessment_id AND a.school_id=end_term_assessment_rules.school_id));
CREATE FUNCTION public.guard_end_term_rule() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.assessments a WHERE a.id=NEW.assessment_id AND a.school_id=NEW.school_id) THEN RAISE EXCEPTION 'Assessment belongs to a different school'; END IF;
 NEW.reviewed_by=auth.uid(); NEW.reviewed_at=now(); RETURN NEW;
END $$;
CREATE TRIGGER end_term_rule_guard BEFORE INSERT OR UPDATE ON public.end_term_assessment_rules FOR EACH ROW EXECUTE FUNCTION public.guard_end_term_rule();
CREATE TABLE public.end_term_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
 learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
 term_id uuid NOT NULL REFERENCES public.academic_terms(id) ON DELETE CASCADE,
 version integer NOT NULL DEFAULT 1,
 status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','approved')),
 snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
 comments jsonb NOT NULL DEFAULT '{}'::jsonb,
 source_signature text NOT NULL,
 created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 approved_by uuid,
 approved_at timestamptz,
 UNIQUE(school_id,learner_id,term_id,version)
);
GRANT SELECT ON public.end_term_reports TO authenticated;
GRANT ALL ON public.end_term_reports TO service_role;
ALTER TABLE public.end_term_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "School staff read end term report versions" ON public.end_term_reports FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(),school_id) OR public.is_system_admin(auth.uid()));
CREATE FUNCTION public.guard_end_term_report() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.learners l WHERE l.id=NEW.learner_id AND l.school_id=NEW.school_id) OR NOT EXISTS(SELECT 1 FROM public.academic_terms t WHERE t.id=NEW.term_id AND t.school_id=NEW.school_id) THEN RAISE EXCEPTION 'Report learner and term must belong to the same school'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER end_term_report_guard BEFORE INSERT OR UPDATE ON public.end_term_reports FOR EACH ROW EXECUTE FUNCTION public.guard_end_term_report();
CREATE INDEX end_term_reports_scope ON public.end_term_reports(school_id,term_id,learner_id,version DESC);
