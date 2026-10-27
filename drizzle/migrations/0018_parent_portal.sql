CREATE TABLE public.parent_learner_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  parent_user_id uuid NOT NULL,
  relationship text NOT NULL DEFAULT 'guardian' CHECK (relationship IN ('parent', 'guardian', 'other')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'revoked')),
  requested_by uuid,
  approved_by uuid,
  approved_at timestamptz,
  identity_note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX parent_link_live_unique ON public.parent_learner_links (learner_id, parent_user_id) WHERE status <> 'revoked';
GRANT SELECT, INSERT, UPDATE ON public.parent_learner_links TO authenticated;
GRANT ALL ON public.parent_learner_links TO service_role;
ALTER TABLE public.parent_learner_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY parent_links_own_read ON public.parent_learner_links FOR SELECT TO authenticated USING (parent_user_id = auth.uid());
CREATE POLICY parent_links_own_request ON public.parent_learner_links FOR INSERT TO authenticated WITH CHECK (parent_user_id = auth.uid() AND status = 'pending' AND requested_by = auth.uid());
CREATE POLICY parent_links_staff_read ON public.parent_learner_links FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY parent_links_staff_insert ON public.parent_learner_links FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY parent_links_staff_update ON public.parent_learner_links FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY parent_links_manage_delete ON public.parent_learner_links FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));
CREATE TRIGGER audit_parent_links AFTER INSERT OR UPDATE OR DELETE ON public.parent_learner_links FOR EACH ROW EXECUTE FUNCTION public.write_audit();

CREATE OR REPLACE FUNCTION public.is_linked_parent(_uid uuid, _learner uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.parent_learner_links
    WHERE parent_user_id = _uid AND learner_id = _learner AND status = 'approved'
  )
$$;

CREATE TABLE public.parent_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  published boolean NOT NULL DEFAULT false,
  published_by uuid,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.parent_announcements TO authenticated;
GRANT ALL ON public.parent_announcements TO service_role;
ALTER TABLE public.parent_announcements ENABLE ROW LEVEL SECURITY;
CREATE POLICY parent_ann_staff_read ON public.parent_announcements FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY parent_ann_staff_write ON public.parent_announcements FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY parent_ann_staff_update ON public.parent_announcements FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY parent_ann_manage_delete ON public.parent_announcements FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY parent_ann_parent_read ON public.parent_announcements FOR SELECT TO authenticated USING (
  published AND EXISTS (
    SELECT 1 FROM public.parent_learner_links l
    WHERE l.parent_user_id = auth.uid() AND l.school_id = parent_announcements.school_id AND l.status = 'approved'
  )
);
CREATE TRIGGER audit_parent_announcements AFTER INSERT OR UPDATE OR DELETE ON public.parent_announcements FOR EACH ROW EXECUTE FUNCTION public.write_audit();

CREATE TABLE public.parent_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  learner_id uuid REFERENCES public.learners(id) ON DELETE SET NULL,
  parent_user_id uuid NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'replied', 'closed')),
  reply text,
  replied_by uuid,
  replied_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.parent_messages TO authenticated;
GRANT ALL ON public.parent_messages TO service_role;
ALTER TABLE public.parent_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY parent_msg_own_read ON public.parent_messages FOR SELECT TO authenticated USING (parent_user_id = auth.uid());
CREATE POLICY parent_msg_own_insert ON public.parent_messages FOR INSERT TO authenticated WITH CHECK (
  parent_user_id = auth.uid()
  AND (learner_id IS NULL OR public.is_linked_parent(auth.uid(), learner_id))
);
CREATE POLICY parent_msg_staff_read ON public.parent_messages FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY parent_msg_staff_update ON public.parent_messages FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE TRIGGER audit_parent_messages AFTER INSERT OR UPDATE OR DELETE ON public.parent_messages FOR EACH ROW EXECUTE FUNCTION public.write_audit();

CREATE TABLE public.parent_contact_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  parent_user_id uuid NOT NULL,
  phone text,
  email text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.parent_contact_updates TO authenticated;
GRANT ALL ON public.parent_contact_updates TO service_role;
ALTER TABLE public.parent_contact_updates ENABLE ROW LEVEL SECURITY;
CREATE POLICY parent_cu_own_read ON public.parent_contact_updates FOR SELECT TO authenticated USING (parent_user_id = auth.uid());
CREATE POLICY parent_cu_own_insert ON public.parent_contact_updates FOR INSERT TO authenticated WITH CHECK (
  parent_user_id = auth.uid() AND status = 'pending' AND public.is_linked_parent(auth.uid(), learner_id)
);
CREATE POLICY parent_cu_staff_read ON public.parent_contact_updates FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY parent_cu_manage_update ON public.parent_contact_updates FOR UPDATE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));
CREATE TRIGGER audit_parent_contact_updates AFTER INSERT OR UPDATE OR DELETE ON public.parent_contact_updates FOR EACH ROW EXECUTE FUNCTION public.write_audit();

CREATE TABLE public.parent_access_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  parent_user_id uuid NOT NULL,
  school_id uuid,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.parent_access_log TO authenticated;
GRANT ALL ON public.parent_access_log TO service_role;
ALTER TABLE public.parent_access_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY parent_log_own_read ON public.parent_access_log FOR SELECT TO authenticated USING (parent_user_id = auth.uid());
CREATE POLICY parent_log_manage_read ON public.parent_access_log FOR SELECT TO authenticated USING (school_id IS NOT NULL AND public.can_manage_school(auth.uid(), school_id));

CREATE OR REPLACE FUNCTION public.log_parent_access(_school uuid, _action text, _entity text, _entity_id text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.parent_access_log (parent_user_id, school_id, action, entity, entity_id)
  VALUES (auth.uid(), _school, _action, _entity, _entity_id);
END $$;

CREATE OR REPLACE FUNCTION public.parent_learners()
RETURNS TABLE (id uuid, school_id uuid, assessment_number text, first_name text, last_name text, gender text, grade text, stream text, status text, relationship text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.log_parent_access(NULL, 'read', 'parent_learners');
  RETURN QUERY
    SELECT l.id, l.school_id, l.assessment_number, l.first_name, l.last_name, l.gender, l.grade, l.stream, l.status, k.relationship
    FROM public.parent_learner_links k
    JOIN public.learners l ON l.id = k.learner_id
    WHERE k.parent_user_id = auth.uid() AND k.status = 'approved'
    ORDER BY l.last_name, l.first_name;
END $$;

CREATE OR REPLACE FUNCTION public.parent_report_cards(_learner uuid)
RETURNS TABLE (id uuid, learner_id uuid, term_id uuid, teacher_comment text, head_comment text, approved_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _school uuid;
BEGIN
  IF NOT public.is_linked_parent(auth.uid(), _learner) THEN
    RAISE EXCEPTION 'Not authorised for this learner';
  END IF;
  SELECT l.school_id INTO _school FROM public.learners l WHERE l.id = _learner;
  PERFORM public.log_parent_access(_school, 'read', 'report_cards', _learner::text);
  RETURN QUERY
    SELECT r.id, r.learner_id, r.term_id, r.teacher_comment, r.head_comment, r.approved_at
    FROM public.report_cards r
    WHERE r.learner_id = _learner AND r.status = 'approved'
    ORDER BY r.approved_at DESC NULLS LAST;
END $$;

CREATE OR REPLACE FUNCTION public.parent_attendance_summary(_learner uuid, _from date DEFAULT NULL, _to date DEFAULT NULL)
RETURNS TABLE (status public.attendance_status, days bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _school uuid;
BEGIN
  IF NOT public.is_linked_parent(auth.uid(), _learner) THEN
    RAISE EXCEPTION 'Not authorised for this learner';
  END IF;
  SELECT l.school_id INTO _school FROM public.learners l WHERE l.id = _learner;
  PERFORM public.log_parent_access(_school, 'read', 'attendance', _learner::text);
  RETURN QUERY
    SELECT a.status, count(*)::bigint
    FROM public.attendance a
    WHERE a.learner_id = _learner
      AND (_from IS NULL OR a.date >= _from)
      AND (_to IS NULL OR a.date <= _to)
    GROUP BY a.status;
END $$;

CREATE OR REPLACE FUNCTION public.parent_absence_notifications(_learner uuid)
RETURNS TABLE (id uuid, date date, channel text, sent_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _school uuid;
BEGIN
  IF NOT public.is_linked_parent(auth.uid(), _learner) THEN
    RAISE EXCEPTION 'Not authorised for this learner';
  END IF;
  SELECT l.school_id INTO _school FROM public.learners l WHERE l.id = _learner;
  PERFORM public.log_parent_access(_school, 'read', 'absence_notifications', _learner::text);
  RETURN QUERY
    SELECT n.id, n.date, n.channel, n.sent_at
    FROM public.absence_notifications n
    WHERE n.learner_id = _learner AND n.status = 'sent'
    ORDER BY n.date DESC;
END $$;

CREATE OR REPLACE FUNCTION public.parent_career_summary(_learner uuid)
RETURNS TABLE (kind text, category text, term_label text, body text, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _school uuid;
BEGIN
  IF NOT public.is_linked_parent(auth.uid(), _learner) THEN
    RAISE EXCEPTION 'Not authorised for this learner';
  END IF;
  SELECT l.school_id INTO _school FROM public.learners l WHERE l.id = _learner;
  PERFORM public.log_parent_access(_school, 'read', 'career_guidance', _learner::text);
  RETURN QUERY
    SELECT 'answer'::text, q.category, ('Term ' || coalesce(t.term::text, '—'))::text, (q.question || ' → ' || r.answer)::text, r.updated_at
    FROM public.career_responses r
    JOIN public.career_questions q ON q.id = r.question_id
    LEFT JOIN public.academic_terms t ON t.id = r.term_id
    WHERE r.learner_id = _learner
    UNION ALL
    SELECT 'guidance'::text, 'Teacher guidance'::text, ('Term ' || coalesce(t2.term::text, '—'))::text, c.comment, c.created_at
    FROM public.career_comments c
    LEFT JOIN public.academic_terms t2 ON t2.id = c.term_id
    WHERE c.learner_id = _learner
    ORDER BY 5 DESC;
END $$;

CREATE OR REPLACE FUNCTION public.parent_upcoming_events(_learner uuid)
RETURNS TABLE (kind text, title text, event_date date, end_date date, venue text, detail text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _school uuid; _grade text;
BEGIN
  IF NOT public.is_linked_parent(auth.uid(), _learner) THEN
    RAISE EXCEPTION 'Not authorised for this learner';
  END IF;
  SELECT l.school_id, l.grade INTO _school, _grade FROM public.learners l WHERE l.id = _learner;
  PERFORM public.log_parent_access(_school, 'read', 'events', _learner::text);
  RETURN QUERY
    SELECT 'Competition'::text, e.name, e.start_date, e.end_date, e.venue, (e.level || ' · ' || e.age_group)::text
    FROM public.competition_events e
    WHERE e.school_id = _school AND e.start_date >= current_date AND _grade = ANY(e.eligible_grades)
    UNION ALL
    SELECT 'Trip'::text, t.title, t.start_date, t.end_date, t.destination, t.purpose
    FROM public.trips t
    WHERE t.school_id = _school AND t.status = 'approved' AND t.start_date >= current_date AND _grade = ANY(t.grades)
    ORDER BY 3 NULLS LAST;
END $$;