CREATE TABLE public.notification_settings (
  school_id uuid PRIMARY KEY REFERENCES public.schools(id),
  enabled boolean NOT NULL DEFAULT false,
  send_sms boolean NOT NULL DEFAULT false,
  send_email boolean NOT NULL DEFAULT false,
  timing text NOT NULL DEFAULT 'end_of_day' CHECK (timing IN ('immediate','end_of_day')),
  unexplained_only boolean NOT NULL DEFAULT true,
  sms_sender text,
  sms_template text NOT NULL DEFAULT '{{school}}: {{learner}} ({{class}}) was marked absent on {{date}}. Please contact the school if this is unexpected.',
  email_template text NOT NULL DEFAULT 'Dear {{guardian}},\n\n{{learner}} ({{class}}) was marked absent from {{school}} on {{date}}. If this absence is expected, please let the school know.\n\nThank you.',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.notification_settings TO authenticated;
GRANT ALL ON public.notification_settings TO service_role;
ALTER TABLE public.notification_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read notification settings" ON public.notification_settings FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY "managers manage notification settings" ON public.notification_settings FOR INSERT TO authenticated WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY "managers update notification settings" ON public.notification_settings FOR UPDATE TO authenticated USING (public.can_manage_school(auth.uid(), school_id)) WITH CHECK (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.absence_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id),
  learner_id uuid NOT NULL REFERENCES public.learners(id),
  attendance_id uuid REFERENCES public.attendance(id),
  date date NOT NULL,
  channel text NOT NULL CHECK (channel IN ('sms','email')),
  recipient text NOT NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed','skipped')),
  error text,
  sent_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (learner_id, date, channel)
);
GRANT SELECT, INSERT, UPDATE ON public.absence_notifications TO authenticated;
GRANT ALL ON public.absence_notifications TO service_role;
ALTER TABLE public.absence_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read notifications" ON public.absence_notifications FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY "staff create notifications" ON public.absence_notifications FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY "staff update notification status" ON public.absence_notifications FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id)) WITH CHECK (public.is_school_staff(auth.uid(), school_id));

CREATE TRIGGER audit_notification_settings AFTER INSERT OR UPDATE OR DELETE ON public.notification_settings FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_absence_notifications AFTER INSERT OR UPDATE OR DELETE ON public.absence_notifications FOR EACH ROW EXECUTE FUNCTION public.write_audit();