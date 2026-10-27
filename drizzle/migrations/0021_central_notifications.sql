-- Central Notifications & Communication: templates, targeted announcements with
-- draft/approve/send workflow, per-recipient delivery tracking, and parent
-- contact preferences. Sending and approval are management-gated; delivery is
-- recorded honestly (never marked sent without provider confirmation).

CREATE TABLE public.message_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  name text NOT NULL,
  channel text NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app','email','sms')),
  body text NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.message_templates TO authenticated;
GRANT ALL ON public.message_templates TO service_role;
ALTER TABLE public.message_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY templates_read ON public.message_templates FOR SELECT TO authenticated
  USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY templates_manage ON public.message_templates FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY templates_update ON public.message_templates FOR UPDATE TO authenticated
  USING (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY templates_delete ON public.message_templates FOR DELETE TO authenticated
  USING (public.can_manage_school(auth.uid(), school_id));
CREATE TRIGGER audit_message_templates AFTER INSERT OR UPDATE OR DELETE ON public.message_templates
  FOR EACH ROW EXECUTE FUNCTION public.write_audit();

CREATE TABLE public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  priority text NOT NULL DEFAULT 'routine' CHECK (priority IN ('routine','emergency')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','approved','sent','cancelled')),
  audience jsonb NOT NULL DEFAULT '{}',
  channels text[] NOT NULL DEFAULT '{in_app}',
  scheduled_for timestamptz,
  created_by uuid,
  approved_by uuid,
  approved_at timestamptz,
  sent_by uuid,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.announcements TO authenticated;
GRANT ALL ON public.announcements TO service_role;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
CREATE POLICY announcements_read ON public.announcements FOR SELECT TO authenticated
  USING (public.is_school_staff(auth.uid(), school_id));
-- Any staff member may draft; only management edits after creation.
CREATE POLICY announcements_draft ON public.announcements FOR INSERT TO authenticated
  WITH CHECK (public.is_school_staff(auth.uid(), school_id) AND status = 'draft' AND created_by = auth.uid());
CREATE POLICY announcements_update ON public.announcements FOR UPDATE TO authenticated
  USING (
    public.can_manage_school(auth.uid(), school_id)
    OR (status IN ('draft','scheduled') AND created_by = auth.uid())
  );
CREATE TRIGGER audit_announcements AFTER INSERT OR UPDATE OR DELETE ON public.announcements
  FOR EACH ROW EXECUTE FUNCTION public.write_audit();

CREATE TABLE public.announcement_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id uuid NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  recipient_kind text NOT NULL CHECK (recipient_kind IN ('parent','staff','learner')),
  learner_id uuid REFERENCES public.learners(id),
  recipient_user_id uuid,
  channel text NOT NULL CHECK (channel IN ('in_app','email','sms')),
  recipient text NOT NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed','skipped')),
  error text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (announcement_id, channel, recipient)
);
GRANT SELECT ON public.announcement_recipients TO authenticated;
GRANT ALL ON public.announcement_recipients TO service_role;
ALTER TABLE public.announcement_recipients ENABLE ROW LEVEL SECURITY;
-- Staff see their school's delivery rows; linked parents see only their own in-app rows.
CREATE POLICY recipients_staff_read ON public.announcement_recipients FOR SELECT TO authenticated
  USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY recipients_parent_read ON public.announcement_recipients FOR SELECT TO authenticated
  USING (channel = 'in_app' AND recipient_user_id = auth.uid());
CREATE TRIGGER audit_announcement_recipients AFTER INSERT OR UPDATE OR DELETE ON public.announcement_recipients
  FOR EACH ROW EXECUTE FUNCTION public.write_audit();

CREATE TABLE public.notification_prefs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  parent_user_id uuid NOT NULL,
  allow_email boolean NOT NULL DEFAULT true,
  allow_sms boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id, parent_user_id)
);
GRANT SELECT, INSERT, UPDATE ON public.notification_prefs TO authenticated;
GRANT ALL ON public.notification_prefs TO service_role;
ALTER TABLE public.notification_prefs ENABLE ROW LEVEL SECURITY;
CREATE POLICY prefs_own ON public.notification_prefs FOR SELECT TO authenticated
  USING (parent_user_id = auth.uid() OR public.is_school_staff(auth.uid(), school_id));
CREATE POLICY prefs_own_insert ON public.notification_prefs FOR INSERT TO authenticated
  WITH CHECK (parent_user_id = auth.uid());
CREATE POLICY prefs_own_update ON public.notification_prefs FOR UPDATE TO authenticated
  USING (parent_user_id = auth.uid());
CREATE TRIGGER audit_notification_prefs AFTER INSERT OR UPDATE OR DELETE ON public.notification_prefs
  FOR EACH ROW EXECUTE FUNCTION public.write_audit();