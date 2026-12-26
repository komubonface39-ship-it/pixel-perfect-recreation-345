export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      absence_notifications: {
        Row: {
          attendance_id: string | null
          channel: string
          created_at: string
          created_by: string | null
          date: string
          error: string | null
          id: string
          learner_id: string
          message: string
          recipient: string
          school_id: string
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          attendance_id?: string | null
          channel: string
          created_at?: string
          created_by?: string | null
          date: string
          error?: string | null
          id?: string
          learner_id: string
          message: string
          recipient: string
          school_id: string
          sent_at?: string | null
          status?: string
        }
        Update: {
          attendance_id?: string | null
          channel?: string
          created_at?: string
          created_by?: string | null
          date?: string
          error?: string | null
          id?: string
          learner_id?: string
          message?: string
          recipient?: string
          school_id?: string
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "absence_notifications_attendance_id_fkey"
            columns: ["attendance_id"]
            isOneToOne: false
            referencedRelation: "attendance"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "absence_notifications_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "absence_notifications_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      academic_terms: {
        Row: {
          end_date: string | null
          half_term_end: string | null
          half_term_start: string | null
          id: string
          is_current: boolean
          school_id: string
          start_date: string | null
          term: number
          year: number
        }
        ComputedFields: never
        Insert: {
          end_date?: string | null
          half_term_end?: string | null
          half_term_start?: string | null
          id?: string
          is_current?: boolean
          school_id: string
          start_date?: string | null
          term: number
          year: number
        }
        Update: {
          end_date?: string | null
          half_term_end?: string | null
          half_term_start?: string | null
          id?: string
          is_current?: boolean
          school_id?: string
          start_date?: string | null
          term?: number
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "academic_terms_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_invoices: {
        Row: {
          created_at: string
          created_by: string | null
          description: string
          due_on: string | null
          id: string
          invoice_no: string
          notes: string
          school_id: string
          status: string
          subscription_id: string | null
          total: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description: string
          due_on?: string | null
          id?: string
          invoice_no: string
          notes?: string
          school_id: string
          status?: string
          subscription_id?: string | null
          total: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string
          due_on?: string | null
          id?: string
          invoice_no?: string
          notes?: string
          school_id?: string
          status?: string
          subscription_id?: string | null
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "ai_invoices_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_invoices_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "ai_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_packages: {
        Row: {
          active: boolean
          created_at: string
          id: string
          lesson_plans: number
          name: string
          position: number
          price: number
          schemes: number
          uploads: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          lesson_plans: number
          name: string
          position?: number
          price: number
          schemes: number
          uploads: number
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          lesson_plans?: number
          name?: string
          position?: number
          price?: number
          schemes?: number
          uploads?: number
        }
        Relationships: []
      }
      ai_payments: {
        Row: {
          amount: number
          confirmed_by: string | null
          created_at: string
          id: string
          invoice_id: string
          method: string
          notes: string
          paid_on: string
          reference: string
          school_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          confirmed_by?: string | null
          created_at?: string
          id?: string
          invoice_id: string
          method?: string
          notes?: string
          paid_on?: string
          reference?: string
          school_id: string
          status?: string
        }
        Update: {
          amount?: number
          confirmed_by?: string | null
          created_at?: string
          id?: string
          invoice_id?: string
          method?: string
          notes?: string
          paid_on?: string
          reference?: string
          school_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "ai_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_payments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_subscriptions: {
        Row: {
          academic_year: number
          created_at: string
          created_by: string | null
          expires_on: string
          id: string
          lesson_plans_quota: number
          lesson_plans_used: number
          notes: string
          package_id: string | null
          package_name: string
          price: number
          schemes_quota: number
          schemes_used: number
          school_id: string
          starts_on: string
          status: string
          term: number
          uploads_quota: number
          uploads_used: number
        }
        ComputedFields: never
        Insert: {
          academic_year: number
          created_at?: string
          created_by?: string | null
          expires_on: string
          id?: string
          lesson_plans_quota?: number
          lesson_plans_used?: number
          notes?: string
          package_id?: string | null
          package_name: string
          price?: number
          schemes_quota?: number
          schemes_used?: number
          school_id: string
          starts_on: string
          status?: string
          term: number
          uploads_quota?: number
          uploads_used?: number
        }
        Update: {
          academic_year?: number
          created_at?: string
          created_by?: string | null
          expires_on?: string
          id?: string
          lesson_plans_quota?: number
          lesson_plans_used?: number
          notes?: string
          package_id?: string | null
          package_name?: string
          price?: number
          schemes_quota?: number
          schemes_used?: number
          school_id?: string
          starts_on?: string
          status?: string
          term?: number
          uploads_quota?: number
          uploads_used?: number
        }
        Relationships: [
          {
            foreignKeyName: "ai_subscriptions_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "ai_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_subscriptions_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_topups: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          id: string
          lesson_plans: number
          note: string
          schemes: number
          school_id: string
          subscription_id: string
          uploads: number
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          lesson_plans?: number
          note?: string
          schemes?: number
          school_id: string
          subscription_id: string
          uploads?: number
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          lesson_plans?: number
          note?: string
          schemes?: number
          school_id?: string
          subscription_id?: string
          uploads?: number
        }
        Relationships: [
          {
            foreignKeyName: "ai_topups_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_topups_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "ai_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage: {
        Row: {
          created_at: string
          detail: string
          id: string
          kind: string
          refunded_at: string | null
          school_id: string
          subscription_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string
          id?: string
          kind: string
          refunded_at?: string | null
          school_id: string
          subscription_id: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          detail?: string
          id?: string
          kind?: string
          refunded_at?: string | null
          school_id?: string
          subscription_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_usage_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "ai_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      announcement_recipients: {
        Row: {
          announcement_id: string
          channel: string
          created_at: string
          error: string | null
          id: string
          learner_id: string | null
          message: string
          recipient: string
          recipient_kind: string
          recipient_user_id: string | null
          school_id: string
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          channel: string
          created_at?: string
          error?: string | null
          id?: string
          learner_id?: string | null
          message: string
          recipient: string
          recipient_kind: string
          recipient_user_id?: string | null
          school_id: string
          sent_at?: string | null
          status?: string
        }
        Update: {
          announcement_id?: string
          channel?: string
          created_at?: string
          error?: string | null
          id?: string
          learner_id?: string | null
          message?: string
          recipient?: string
          recipient_kind?: string
          recipient_user_id?: string | null
          school_id?: string
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_recipients_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcement_recipients_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcement_recipients_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          audience: NonNullable<Json>
          body: string
          channels: string[]
          created_at: string
          created_by: string | null
          id: string
          priority: string
          scheduled_for: string | null
          school_id: string
          sent_at: string | null
          sent_by: string | null
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          audience?: NonNullable<Json>
          body: string
          channels?: string[]
          created_at?: string
          created_by?: string | null
          id?: string
          priority?: string
          scheduled_for?: string | null
          school_id: string
          sent_at?: string | null
          sent_by?: string | null
          status?: string
          title: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          audience?: NonNullable<Json>
          body?: string
          channels?: string[]
          created_at?: string
          created_by?: string | null
          id?: string
          priority?: string
          scheduled_for?: string | null
          school_id?: string
          sent_at?: string | null
          sent_by?: string | null
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      assessment_marks: {
        Row: {
          assessment_id: string
          cbc_level: string | null
          comment: string | null
          core_competencies: string[]
          id: string
          learner_id: string
          pcis: string[]
          school_id: string
          score: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assessment_id: string
          cbc_level?: string | null
          comment?: string | null
          core_competencies?: string[]
          id?: string
          learner_id: string
          pcis?: string[]
          school_id: string
          score?: number | null
          updated_at?: string
        }
        Update: {
          assessment_id?: string
          cbc_level?: string | null
          comment?: string | null
          core_competencies?: string[]
          id?: string
          learner_id?: string
          pcis?: string[]
          school_id?: string
          score?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessment_marks_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_marks_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_marks_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      assessments: {
        Row: {
          class_id: string
          created_at: string
          created_by: string | null
          id: string
          kind: string
          max_score: number
          school_id: string
          subject_id: string
          term_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          class_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          max_score?: number
          school_id: string
          subject_id: string
          term_id: string
          title: string
        }
        Update: {
          class_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          max_score?: number
          school_id?: string
          subject_id?: string
          term_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessments_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessments_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessments_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "academic_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance: {
        Row: {
          date: string
          id: string
          learner_id: string
          reason: string | null
          recorded_by: string | null
          school_id: string
          session: string
          status: Database["public"]["Enums"]["attendance_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          date: string
          id?: string
          learner_id: string
          reason?: string | null
          recorded_by?: string | null
          school_id: string
          session?: string
          status: Database["public"]["Enums"]["attendance_status"]
          updated_at?: string
        }
        Update: {
          date?: string
          id?: string
          learner_id?: string
          reason?: string | null
          recorded_by?: string | null
          school_id?: string
          session?: string
          status?: Database["public"]["Enums"]["attendance_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_correction_requests: {
        Row: {
          attendance_id: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          id: string
          original_clock_in_at: string
          original_clock_in_corrected: boolean
          original_clock_out_at: string | null
          original_clock_out_corrected: boolean
          original_early_departure_minutes: number
          original_late_minutes: number
          reason: string
          requested_by: string
          requested_clock_in_at: string
          requested_clock_out_at: string | null
          school_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          attendance_id: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          id?: string
          original_clock_in_at: string
          original_clock_in_corrected: boolean
          original_clock_out_at?: string | null
          original_clock_out_corrected: boolean
          original_early_departure_minutes: number
          original_late_minutes: number
          reason: string
          requested_by: string
          requested_clock_in_at: string
          requested_clock_out_at?: string | null
          school_id: string
          status?: string
        }
        Update: {
          attendance_id?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          id?: string
          original_clock_in_at?: string
          original_clock_in_corrected?: boolean
          original_clock_out_at?: string | null
          original_clock_out_corrected?: boolean
          original_early_departure_minutes?: number
          original_late_minutes?: number
          reason?: string
          requested_by?: string
          requested_clock_in_at?: string
          requested_clock_out_at?: string | null
          school_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_correction_requests_school_attendance_fkey"
            columns: ["school_id", "attendance_id"]
            isOneToOne: false
            referencedRelation: "staff_attendance"
            referencedColumns: ["school_id", "id"]
          },
          {
            foreignKeyName: "attendance_correction_requests_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_corrections: {
        Row: {
          attendance_id: string
          changed_at: string
          changed_by: string | null
          id: number
          new_status: Database["public"]["Enums"]["attendance_status"] | null
          old_status: Database["public"]["Enums"]["attendance_status"] | null
          school_id: string
        }
        ComputedFields: never
        Insert: {
          attendance_id: string
          changed_at?: string
          changed_by?: string | null
          id?: never
          new_status?: Database["public"]["Enums"]["attendance_status"] | null
          old_status?: Database["public"]["Enums"]["attendance_status"] | null
          school_id: string
        }
        Update: {
          attendance_id?: string
          changed_at?: string
          changed_by?: string | null
          id?: never
          new_status?: Database["public"]["Enums"]["attendance_status"] | null
          old_status?: Database["public"]["Enums"]["attendance_status"] | null
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_corrections_attendance_id_fkey"
            columns: ["attendance_id"]
            isOneToOne: false
            referencedRelation: "attendance"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          created_at: string
          entity: string
          entity_id: string | null
          id: number
          school_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: never
          school_id?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: never
          school_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      billing_settings: {
        Row: {
          id: boolean
          learner_rate: number
          payment_instructions: string | null
          teacher_rate: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          learner_rate?: number
          payment_instructions?: string | null
          teacher_rate?: number
          updated_at?: string
        }
        Update: {
          id?: boolean
          learner_rate?: number
          payment_instructions?: string | null
          teacher_rate?: number
          updated_at?: string
        }
        Relationships: []
      }
      career_assessment_results: {
        Row: {
          arts_max: number
          arts_pct: number | null
          arts_raw: number
          completed_at: string | null
          created_at: string
          guidance_note: string | null
          id: string
          learner_id: string
          recommended_pathway: string | null
          recorded_by: string | null
          school_id: string
          secondary_pathway: string | null
          social_max: number
          social_pct: number | null
          social_raw: number
          stem_max: number
          stem_pct: number | null
          stem_raw: number
          term_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          arts_max?: number
          arts_pct?: number | null
          arts_raw?: number
          completed_at?: string | null
          created_at?: string
          guidance_note?: string | null
          id?: string
          learner_id: string
          recommended_pathway?: string | null
          recorded_by?: string | null
          school_id: string
          secondary_pathway?: string | null
          social_max?: number
          social_pct?: number | null
          social_raw?: number
          stem_max?: number
          stem_pct?: number | null
          stem_raw?: number
          term_id?: string | null
          updated_at?: string
        }
        Update: {
          arts_max?: number
          arts_pct?: number | null
          arts_raw?: number
          completed_at?: string | null
          created_at?: string
          guidance_note?: string | null
          id?: string
          learner_id?: string
          recommended_pathway?: string | null
          recorded_by?: string | null
          school_id?: string
          secondary_pathway?: string | null
          social_max?: number
          social_pct?: number | null
          social_raw?: number
          stem_max?: number
          stem_pct?: number | null
          stem_raw?: number
          term_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "career_assessment_results_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "career_assessment_results_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "career_assessment_results_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "academic_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      career_catalog: {
        Row: {
          created_at: string
          description: string | null
          id: string
          pathway: string
          school_id: string
          subjects: string[]
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          pathway: string
          school_id: string
          subjects?: string[]
          title: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          pathway?: string
          school_id?: string
          subjects?: string[]
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "career_catalog_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      career_comments: {
        Row: {
          author_id: string | null
          comment: string
          created_at: string
          id: string
          learner_id: string
          school_id: string
          term_id: string | null
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          comment: string
          created_at?: string
          id?: string
          learner_id: string
          school_id: string
          term_id?: string | null
        }
        Update: {
          author_id?: string | null
          comment?: string
          created_at?: string
          id?: string
          learner_id?: string
          school_id?: string
          term_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "career_comments_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "career_comments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "career_comments_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "academic_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      career_questions: {
        Row: {
          active: boolean
          category: string
          created_at: string
          grade: string
          id: string
          options: NonNullable<Json>
          pathway: string | null
          question: string
          school_id: string
          sort_order: number
          term: number | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category?: string
          created_at?: string
          grade?: string
          id?: string
          options?: NonNullable<Json>
          pathway?: string | null
          question: string
          school_id: string
          sort_order?: number
          term?: number | null
        }
        Update: {
          active?: boolean
          category?: string
          created_at?: string
          grade?: string
          id?: string
          options?: NonNullable<Json>
          pathway?: string | null
          question?: string
          school_id?: string
          sort_order?: number
          term?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "career_questions_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      career_responses: {
        Row: {
          answer: string
          id: string
          learner_id: string
          question_id: string
          recorded_by: string | null
          school_id: string
          term_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          id?: string
          learner_id: string
          question_id: string
          recorded_by?: string | null
          school_id: string
          term_id?: string | null
          updated_at?: string
        }
        Update: {
          answer?: string
          id?: string
          learner_id?: string
          question_id?: string
          recorded_by?: string | null
          school_id?: string
          term_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "career_responses_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "career_responses_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "career_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "career_responses_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "career_responses_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "academic_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      career_settings: {
        Row: {
          academic_weight: number
          disclaimer: string
          eligible_grades: string[]
          interest_weight: number
          school_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_weight?: number
          disclaimer?: string
          eligible_grades?: string[]
          interest_weight?: number
          school_id: string
          updated_at?: string
        }
        Update: {
          academic_weight?: number
          disclaimer?: string
          eligible_grades?: string[]
          interest_weight?: number
          school_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "career_settings_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: true
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      cl_curriculum_entries: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          assessment_methods: string
          confidence: number | null
          core_competencies: string
          created_at: string
          document_id: string
          id: string
          key_inquiry_questions: string
          learning_experiences: string
          pcis: string
          position: number
          resources: string
          specific_outcomes: string
          status: string
          strand: string
          sub_strand: string
          suggested_lessons: number | null
          updated_at: string
          values_text: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          assessment_methods?: string
          confidence?: number | null
          core_competencies?: string
          created_at?: string
          document_id: string
          id?: string
          key_inquiry_questions?: string
          learning_experiences?: string
          pcis?: string
          position?: number
          resources?: string
          specific_outcomes?: string
          status?: string
          strand?: string
          sub_strand?: string
          suggested_lessons?: number | null
          updated_at?: string
          values_text?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          assessment_methods?: string
          confidence?: number | null
          core_competencies?: string
          created_at?: string
          document_id?: string
          id?: string
          key_inquiry_questions?: string
          learning_experiences?: string
          pcis?: string
          position?: number
          resources?: string
          specific_outcomes?: string
          status?: string
          strand?: string
          sub_strand?: string
          suggested_lessons?: number | null
          updated_at?: string
          values_text?: string
        }
        Relationships: [
          {
            foreignKeyName: "cl_curriculum_entries_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "cl_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      cl_doc_versions: {
        Row: {
          content: NonNullable<Json>
          doc_id: string
          id: string
          saved_at: string
          saved_by: string | null
          status: string
          title: string
          version: number
        }
        ComputedFields: never
        Insert: {
          content: NonNullable<Json>
          doc_id: string
          id?: string
          saved_at?: string
          saved_by?: string | null
          status: string
          title: string
          version: number
        }
        Update: {
          content?: NonNullable<Json>
          doc_id?: string
          id?: string
          saved_at?: string
          saved_by?: string | null
          status?: string
          title?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "cl_doc_versions_doc_id_fkey"
            columns: ["doc_id"]
            isOneToOne: false
            referencedRelation: "cl_generated_docs"
            referencedColumns: ["id"]
          },
        ]
      }
      cl_documents: {
        Row: {
          academic_year: number | null
          created_at: string
          curriculum_level: string
          description: string
          doc_type: string
          extraction_error: string | null
          extraction_status: string
          file_name: string
          file_path: string
          file_size: number
          grade: string
          id: string
          learning_area: string
          title: string
          updated_at: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          academic_year?: number | null
          created_at?: string
          curriculum_level?: string
          description?: string
          doc_type?: string
          extraction_error?: string | null
          extraction_status?: string
          file_name: string
          file_path: string
          file_size?: number
          grade: string
          id?: string
          learning_area: string
          title: string
          updated_at?: string
          uploaded_by?: string
        }
        Update: {
          academic_year?: number | null
          created_at?: string
          curriculum_level?: string
          description?: string
          doc_type?: string
          extraction_error?: string | null
          extraction_status?: string
          file_name?: string
          file_path?: string
          file_size?: number
          grade?: string
          id?: string
          learning_area?: string
          title?: string
          updated_at?: string
          uploaded_by?: string
        }
        Relationships: []
      }
      cl_generated_docs: {
        Row: {
          academic_year: number | null
          approved_at: string | null
          content: NonNullable<Json>
          created_at: string
          created_by: string
          design_id: string | null
          grade: string
          id: string
          kind: string
          learning_area: string
          lesson: number | null
          scheme_id: string | null
          school_id: string | null
          status: string
          term: number | null
          title: string
          updated_at: string
          version: number
          week: number | null
        }
        ComputedFields: never
        Insert: {
          academic_year?: number | null
          approved_at?: string | null
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string
          design_id?: string | null
          grade: string
          id?: string
          kind: string
          learning_area: string
          lesson?: number | null
          scheme_id?: string | null
          school_id?: string | null
          status?: string
          term?: number | null
          title: string
          updated_at?: string
          version?: number
          week?: number | null
        }
        Update: {
          academic_year?: number | null
          approved_at?: string | null
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string
          design_id?: string | null
          grade?: string
          id?: string
          kind?: string
          learning_area?: string
          lesson?: number | null
          scheme_id?: string | null
          school_id?: string | null
          status?: string
          term?: number | null
          title?: string
          updated_at?: string
          version?: number
          week?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "cl_generated_docs_design_id_fkey"
            columns: ["design_id"]
            isOneToOne: false
            referencedRelation: "cl_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cl_generated_docs_scheme_id_fkey"
            columns: ["scheme_id"]
            isOneToOne: false
            referencedRelation: "cl_generated_docs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cl_generated_docs_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      cl_settings: {
        Row: {
          default_duration_minutes: number
          default_lessons_per_week: number
          default_weeks: number
          id: boolean
          teacher_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          default_duration_minutes?: number
          default_lessons_per_week?: number
          default_weeks?: number
          id?: boolean
          teacher_name?: string
          updated_at?: string
        }
        Update: {
          default_duration_minutes?: number
          default_lessons_per_week?: number
          default_weeks?: number
          id?: boolean
          teacher_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      classes: {
        Row: {
          class_teacher_id: string | null
          grade: string
          id: string
          school_id: string
          stream: string | null
        }
        ComputedFields: never
        Insert: {
          class_teacher_id?: string | null
          grade: string
          id?: string
          school_id: string
          stream?: string | null
        }
        Update: {
          class_teacher_id?: string | null
          grade?: string
          id?: string
          school_id?: string
          stream?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "classes_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      club_activities: {
        Row: {
          activity_date: string | null
          club_id: string
          created_at: string
          id: string
          kind: string
          learner_id: string | null
          notes: string | null
          school_id: string
          term_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          activity_date?: string | null
          club_id: string
          created_at?: string
          id?: string
          kind?: string
          learner_id?: string | null
          notes?: string | null
          school_id: string
          term_id?: string | null
          title: string
        }
        Update: {
          activity_date?: string | null
          club_id?: string
          created_at?: string
          id?: string
          kind?: string
          learner_id?: string | null
          notes?: string | null
          school_id?: string
          term_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_activities_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_activities_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_activities_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_activities_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "academic_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      club_attendance: {
        Row: {
          created_at: string
          id: string
          learner_id: string
          meeting_id: string
          school_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          learner_id: string
          meeting_id: string
          school_id: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          learner_id?: string
          meeting_id?: string
          school_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_attendance_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_attendance_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "club_meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_attendance_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      club_evidence: {
        Row: {
          caption: string | null
          club_id: string
          created_at: string
          file_name: string
          id: string
          learner_id: string | null
          path: string
          school_id: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          club_id: string
          created_at?: string
          file_name: string
          id?: string
          learner_id?: string | null
          path: string
          school_id: string
          uploaded_by?: string | null
        }
        Update: {
          caption?: string | null
          club_id?: string
          created_at?: string
          file_name?: string
          id?: string
          learner_id?: string | null
          path?: string
          school_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "club_evidence_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_evidence_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_evidence_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      club_meetings: {
        Row: {
          club_id: string
          created_at: string
          id: string
          meeting_date: string
          notes: string | null
          school_id: string
          topic: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          id?: string
          meeting_date: string
          notes?: string | null
          school_id: string
          topic: string
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          meeting_date?: string
          notes?: string | null
          school_id?: string
          topic?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_meetings_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_meetings_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      club_memberships: {
        Row: {
          assessment_number: string
          club_id: string
          created_at: string
          end_comment: string | null
          ended_at: string | null
          grade: string
          id: string
          joined_at: string
          learner_id: string
          role: string
          school_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          assessment_number: string
          club_id: string
          created_at?: string
          end_comment?: string | null
          ended_at?: string | null
          grade: string
          id?: string
          joined_at?: string
          learner_id: string
          role?: string
          school_id: string
          status?: string
        }
        Update: {
          assessment_number?: string
          club_id?: string
          created_at?: string
          end_comment?: string | null
          ended_at?: string | null
          grade?: string
          id?: string
          joined_at?: string
          learner_id?: string
          role?: string
          school_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_memberships_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_memberships_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_memberships_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      clubs: {
        Row: {
          active: boolean
          allow_requests: boolean
          category: string
          created_at: string
          id: string
          membership_rules: string | null
          name: string
          patron_id: string | null
          school_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          allow_requests?: boolean
          category?: string
          created_at?: string
          id?: string
          membership_rules?: string | null
          name: string
          patron_id?: string | null
          school_id: string
        }
        Update: {
          active?: boolean
          allow_requests?: boolean
          category?: string
          created_at?: string
          id?: string
          membership_rules?: string | null
          name?: string
          patron_id?: string | null
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clubs_patron_id_fkey"
            columns: ["patron_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clubs_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      competition_events: {
        Row: {
          age_group: string
          created_at: string
          eligible_grades: string[]
          end_date: string | null
          gender_category: string
          id: string
          level: string
          name: string
          notes: string | null
          school_id: string
          sport_id: string
          start_date: string | null
          venue: string | null
        }
        ComputedFields: never
        Insert: {
          age_group?: string
          created_at?: string
          eligible_grades?: string[]
          end_date?: string | null
          gender_category?: string
          id?: string
          level?: string
          name: string
          notes?: string | null
          school_id: string
          sport_id: string
          start_date?: string | null
          venue?: string | null
        }
        Update: {
          age_group?: string
          created_at?: string
          eligible_grades?: string[]
          end_date?: string | null
          gender_category?: string
          id?: string
          level?: string
          name?: string
          notes?: string | null
          school_id?: string
          sport_id?: string
          start_date?: string | null
          venue?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "competition_events_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competition_events_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
        ]
      }
      csl_assessments: {
        Row: {
          assessed_by: string | null
          criterion: string
          feedback: string | null
          id: string
          learner_id: string
          level: string
          project_id: string
          school_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assessed_by?: string | null
          criterion: string
          feedback?: string | null
          id?: string
          learner_id: string
          level: string
          project_id: string
          school_id: string
          updated_at?: string
        }
        Update: {
          assessed_by?: string | null
          criterion?: string
          feedback?: string | null
          id?: string
          learner_id?: string
          level?: string
          project_id?: string
          school_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "csl_assessments_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_assessments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "csl_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_assessments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      csl_attendance: {
        Row: {
          created_at: string
          id: string
          learner_id: string
          school_id: string
          session_id: string
          status: string
          tasks_completed: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          learner_id: string
          school_id: string
          session_id: string
          status?: string
          tasks_completed?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          learner_id?: string
          school_id?: string
          session_id?: string
          status?: string
          tasks_completed?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "csl_attendance_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_attendance_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_attendance_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "csl_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      csl_evidence: {
        Row: {
          caption: string | null
          created_at: string
          file_name: string
          id: string
          learner_id: string | null
          path: string
          project_id: string
          school_id: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          file_name: string
          id?: string
          learner_id?: string | null
          path: string
          project_id: string
          school_id: string
          uploaded_by?: string | null
        }
        Update: {
          caption?: string | null
          created_at?: string
          file_name?: string
          id?: string
          learner_id?: string | null
          path?: string
          project_id?: string
          school_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "csl_evidence_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_evidence_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "csl_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_evidence_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      csl_groups: {
        Row: {
          created_at: string
          id: string
          name: string
          project_id: string
          school_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          project_id: string
          school_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          project_id?: string
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "csl_groups_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "csl_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_groups_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      csl_participants: {
        Row: {
          assessment_number: string
          created_at: string
          grade: string
          group_id: string | null
          id: string
          learner_id: string
          project_id: string
          role: string
          school_id: string
        }
        ComputedFields: never
        Insert: {
          assessment_number: string
          created_at?: string
          grade: string
          group_id?: string | null
          id?: string
          learner_id: string
          project_id: string
          role?: string
          school_id: string
        }
        Update: {
          assessment_number?: string
          created_at?: string
          grade?: string
          group_id?: string | null
          id?: string
          learner_id?: string
          project_id?: string
          role?: string
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "csl_participants_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "csl_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_participants_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_participants_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "csl_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_participants_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      csl_projects: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          community_need: string
          created_at: string
          created_by: string | null
          end_date: string | null
          grades: string[]
          id: string
          learning_objectives: string | null
          location: string | null
          planned_activities: string | null
          school_id: string
          start_date: string | null
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          community_need: string
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          grades?: string[]
          id?: string
          learning_objectives?: string | null
          location?: string | null
          planned_activities?: string | null
          school_id: string
          start_date?: string | null
          status?: string
          title: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          community_need?: string
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          grades?: string[]
          id?: string
          learning_objectives?: string | null
          location?: string | null
          planned_activities?: string | null
          school_id?: string
          start_date?: string | null
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "csl_projects_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      csl_reflections: {
        Row: {
          collaboration: string | null
          id: string
          kind: string
          learner_id: string
          project_id: string
          recorded_by: string | null
          reflection: string
          school_id: string
          teacher_feedback: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          collaboration?: string | null
          id?: string
          kind?: string
          learner_id: string
          project_id: string
          recorded_by?: string | null
          reflection: string
          school_id: string
          teacher_feedback?: string | null
          updated_at?: string
        }
        Update: {
          collaboration?: string | null
          id?: string
          kind?: string
          learner_id?: string
          project_id?: string
          recorded_by?: string | null
          reflection?: string
          school_id?: string
          teacher_feedback?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "csl_reflections_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_reflections_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "csl_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_reflections_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      csl_rubrics: {
        Row: {
          active: boolean
          created_at: string
          criterion: string
          description: string | null
          id: string
          school_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          criterion: string
          description?: string | null
          id?: string
          school_id: string
          sort_order?: number
        }
        Update: {
          active?: boolean
          created_at?: string
          criterion?: string
          description?: string | null
          id?: string
          school_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "csl_rubrics_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      csl_sessions: {
        Row: {
          activity: string
          created_at: string
          id: string
          notes: string | null
          project_id: string
          school_id: string
          session_date: string
        }
        ComputedFields: never
        Insert: {
          activity: string
          created_at?: string
          id?: string
          notes?: string | null
          project_id: string
          school_id: string
          session_date: string
        }
        Update: {
          activity?: string
          created_at?: string
          id?: string
          notes?: string | null
          project_id?: string
          school_id?: string
          session_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "csl_sessions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "csl_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_sessions_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      csl_supervisors: {
        Row: {
          created_at: string
          id: string
          project_id: string
          school_id: string
          teacher_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          project_id: string
          school_id: string
          teacher_id: string
        }
        Update: {
          created_at?: string
          id?: string
          project_id?: string
          school_id?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "csl_supervisors_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "csl_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_supervisors_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_supervisors_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      curriculum_designs: {
        Row: {
          created_at: string
          created_by: string
          entries: NonNullable<Json>
          file_name: string
          grade: string
          id: string
          learning_area: string
          school_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          entries?: NonNullable<Json>
          file_name: string
          grade: string
          id?: string
          learning_area: string
          school_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          entries?: NonNullable<Json>
          file_name?: string
          grade?: string
          id?: string
          learning_area?: string
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "curriculum_designs_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      disciplinary_incidents: {
        Row: {
          action_taken: string | null
          approved_at: string | null
          approved_by: string | null
          created_at: string
          event_id: string
          id: string
          incident: string
          learner_id: string
          recorded_by: string | null
          school_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          action_taken?: string | null
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          event_id: string
          id?: string
          incident: string
          learner_id: string
          recorded_by?: string | null
          school_id: string
          status?: string
        }
        Update: {
          action_taken?: string | null
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          event_id?: string
          id?: string
          incident?: string
          learner_id?: string
          recorded_by?: string | null
          school_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "disciplinary_incidents_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "competition_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disciplinary_incidents_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disciplinary_incidents_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      end_term_assessment_rules: {
        Row: {
          assessment_id: string
          reviewed_at: string
          reviewed_by: string | null
          school_id: string
          status: string
          weight: number
        }
        ComputedFields: never
        Insert: {
          assessment_id: string
          reviewed_at?: string
          reviewed_by?: string | null
          school_id: string
          status?: string
          weight?: number
        }
        Update: {
          assessment_id?: string
          reviewed_at?: string
          reviewed_by?: string | null
          school_id?: string
          status?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "end_term_assessment_rules_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: true
            referencedRelation: "assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "end_term_assessment_rules_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      end_term_reports: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          comments: NonNullable<Json>
          created_at: string
          created_by: string
          id: string
          learner_id: string
          school_id: string
          snapshot: NonNullable<Json>
          source_signature: string
          status: string
          term_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          comments?: NonNullable<Json>
          created_at?: string
          created_by: string
          id?: string
          learner_id: string
          school_id: string
          snapshot?: NonNullable<Json>
          source_signature: string
          status?: string
          term_id: string
          version?: number
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          comments?: NonNullable<Json>
          created_at?: string
          created_by?: string
          id?: string
          learner_id?: string
          school_id?: string
          snapshot?: NonNullable<Json>
          source_signature?: string
          status?: string
          term_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "end_term_reports_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "end_term_reports_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "end_term_reports_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "academic_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      event_registrations: {
        Row: {
          assessment_number: string
          created_at: string
          eligibility_note: string | null
          event_id: string
          grade: string
          id: string
          learner_id: string
          registered_by: string | null
          represented_school: string
          school_id: string
          status: string
          team_id: string | null
        }
        ComputedFields: never
        Insert: {
          assessment_number: string
          created_at?: string
          eligibility_note?: string | null
          event_id: string
          grade: string
          id?: string
          learner_id: string
          registered_by?: string | null
          represented_school: string
          school_id: string
          status?: string
          team_id?: string | null
        }
        Update: {
          assessment_number?: string
          created_at?: string
          eligibility_note?: string | null
          event_id?: string
          grade?: string
          id?: string
          learner_id?: string
          registered_by?: string | null
          represented_school?: string
          school_id?: string
          status?: string
          team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "competition_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_registrations_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_registrations_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_registrations_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "sport_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      event_results: {
        Row: {
          achievement: string | null
          created_at: string
          event_id: string
          id: string
          learner_id: string | null
          medal: string | null
          participated: boolean
          position: number | null
          school_id: string
          score: string | null
          team_id: string | null
        }
        ComputedFields: never
        Insert: {
          achievement?: string | null
          created_at?: string
          event_id: string
          id?: string
          learner_id?: string | null
          medal?: string | null
          participated?: boolean
          position?: number | null
          school_id: string
          score?: string | null
          team_id?: string | null
        }
        Update: {
          achievement?: string | null
          created_at?: string
          event_id?: string
          id?: string
          learner_id?: string | null
          medal?: string | null
          participated?: boolean
          position?: number | null
          school_id?: string
          score?: string | null
          team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_results_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "competition_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_results_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_results_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_results_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "sport_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      learner_documents: {
        Row: {
          category: string
          created_at: string
          file_name: string
          id: string
          learner_id: string
          path: string
          school_id: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          file_name: string
          id?: string
          learner_id: string
          path: string
          school_id: string
          uploaded_by?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          file_name?: string
          id?: string
          learner_id?: string
          path?: string
          school_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learner_documents_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learner_documents_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      learner_history: {
        Row: {
          created_at: string
          event: string
          from_value: string | null
          id: number
          learner_id: string
          recorded_by: string | null
          school_id: string
          to_value: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event: string
          from_value?: string | null
          id?: never
          learner_id: string
          recorded_by?: string | null
          school_id: string
          to_value?: string | null
        }
        Update: {
          created_at?: string
          event?: string
          from_value?: string | null
          id?: never
          learner_id?: string
          recorded_by?: string | null
          school_id?: string
          to_value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learner_history_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
        ]
      }
      learner_links: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          id: string
          learner_id: string
          learner_user_id: string
          requested_by: string | null
          school_id: string
          status: string
          supervision_note: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          learner_id: string
          learner_user_id: string
          requested_by?: string | null
          school_id: string
          status?: string
          supervision_note?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          learner_id?: string
          learner_user_id?: string
          requested_by?: string | null
          school_id?: string
          status?: string
          supervision_note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learner_links_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learner_links_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      learner_progress_entries: {
        Row: {
          class_id: string | null
          created_at: string
          created_by: string
          finalized: boolean
          id: string
          learner_id: string | null
          payload: NonNullable<Json>
          record_kind: string
          school_id: string
          section: string
          subject_id: string | null
          term_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          class_id?: string | null
          created_at?: string
          created_by?: string
          finalized?: boolean
          id?: string
          learner_id?: string | null
          payload?: NonNullable<Json>
          record_kind: string
          school_id: string
          section: string
          subject_id?: string | null
          term_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          class_id?: string | null
          created_at?: string
          created_by?: string
          finalized?: boolean
          id?: string
          learner_id?: string | null
          payload?: NonNullable<Json>
          record_kind?: string
          school_id?: string
          section?: string
          subject_id?: string | null
          term_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learner_progress_entries_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learner_progress_entries_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learner_progress_entries_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learner_progress_entries_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learner_progress_entries_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "academic_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      learners: {
        Row: {
          admission_number: string
          assessment_number: string
          county_of_origin: string | null
          created_at: string
          date_of_birth: string | null
          enrollment_date: string
          first_name: string
          gender: string
          grade: string
          guardian_email: string | null
          guardian_name: string | null
          guardian_phone: string | null
          id: string
          last_name: string
          previous_school: string | null
          passport_photo_path: string | null
          school_id: string
          status: string
          stream: string | null
          sub_county: string | null
          village_estate: string | null
        }
        ComputedFields: never
        Insert: {
          admission_number?: string
          assessment_number: string
          county_of_origin?: string | null
          created_at?: string
          date_of_birth?: string | null
          enrollment_date?: string
          first_name: string
          gender: string
          grade: string
          guardian_email?: string | null
          guardian_name?: string | null
          guardian_phone?: string | null
          id?: string
          last_name: string
          previous_school?: string | null
          passport_photo_path?: string | null
          school_id: string
          status?: string
          stream?: string | null
          sub_county?: string | null
          village_estate?: string | null
        }
        Update: {
          admission_number?: string
          assessment_number?: string
          county_of_origin?: string | null
          created_at?: string
          date_of_birth?: string | null
          enrollment_date?: string
          first_name?: string
          gender?: string
          grade?: string
          guardian_email?: string | null
          guardian_name?: string | null
          guardian_phone?: string | null
          id?: string
          last_name?: string
          previous_school?: string | null
          passport_photo_path?: string | null
          school_id?: string
          status?: string
          stream?: string | null
          sub_county?: string | null
          village_estate?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learners_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_plans: {
        Row: {
          assessment_methods: string | null
          core_competencies: string | null
          created_at: string
          id: string
          key_inquiry_questions: string | null
          learning_experiences: string | null
          lesson: number
          pcis: string | null
          reflection: string | null
          resources: string | null
          scheme_id: string
          school_id: string
          specific_outcomes: string | null
          status: string
          strand: string
          sub_strand: string | null
          taught_at: string | null
          values: string | null
          week: number
        }
        ComputedFields: never
        Insert: {
          assessment_methods?: string | null
          core_competencies?: string | null
          created_at?: string
          id?: string
          key_inquiry_questions?: string | null
          learning_experiences?: string | null
          lesson: number
          pcis?: string | null
          reflection?: string | null
          resources?: string | null
          scheme_id: string
          school_id: string
          specific_outcomes?: string | null
          status?: string
          strand: string
          sub_strand?: string | null
          taught_at?: string | null
          values?: string | null
          week: number
        }
        Update: {
          assessment_methods?: string | null
          core_competencies?: string | null
          created_at?: string
          id?: string
          key_inquiry_questions?: string | null
          learning_experiences?: string | null
          lesson?: number
          pcis?: string | null
          reflection?: string | null
          resources?: string | null
          scheme_id?: string
          school_id?: string
          specific_outcomes?: string | null
          status?: string
          strand?: string
          sub_strand?: string | null
          taught_at?: string | null
          values?: string | null
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "lesson_plans_scheme_id_fkey"
            columns: ["scheme_id"]
            isOneToOne: false
            referencedRelation: "schemes_of_work"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_plans_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      library_copies: {
        Row: {
          accession_number: string
          condition: string
          created_at: string
          id: string
          resource_id: string
          school_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          accession_number: string
          condition?: string
          created_at?: string
          id?: string
          resource_id: string
          school_id: string
          status?: string
        }
        Update: {
          accession_number?: string
          condition?: string
          created_at?: string
          id?: string
          resource_id?: string
          school_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "library_copies_resource_id_fkey"
            columns: ["resource_id"]
            isOneToOne: false
            referencedRelation: "library_resources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_copies_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      library_loans: {
        Row: {
          assessment_number: string | null
          borrower_name: string
          borrower_type: string
          copy_id: string
          created_at: string
          due_date: string
          id: string
          issued_at: string
          issued_by: string | null
          learner_id: string | null
          notes: string | null
          received_by: string | null
          renewed_count: number
          return_condition: string | null
          returned_at: string | null
          school_id: string
          staff_teacher_id: string | null
        }
        ComputedFields: never
        Insert: {
          assessment_number?: string | null
          borrower_name: string
          borrower_type: string
          copy_id: string
          created_at?: string
          due_date: string
          id?: string
          issued_at?: string
          issued_by?: string | null
          learner_id?: string | null
          notes?: string | null
          received_by?: string | null
          renewed_count?: number
          return_condition?: string | null
          returned_at?: string | null
          school_id: string
          staff_teacher_id?: string | null
        }
        Update: {
          assessment_number?: string | null
          borrower_name?: string
          borrower_type?: string
          copy_id?: string
          created_at?: string
          due_date?: string
          id?: string
          issued_at?: string
          issued_by?: string | null
          learner_id?: string | null
          notes?: string | null
          received_by?: string | null
          renewed_count?: number
          return_condition?: string | null
          returned_at?: string | null
          school_id?: string
          staff_teacher_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "library_loans_copy_id_fkey"
            columns: ["copy_id"]
            isOneToOne: false
            referencedRelation: "library_copies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_loans_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_loans_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_loans_staff_teacher_id_fkey"
            columns: ["staff_teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      library_reservations: {
        Row: {
          assessment_number: string | null
          borrower_name: string
          borrower_type: string
          created_at: string
          id: string
          learner_id: string | null
          resource_id: string
          school_id: string
          staff_teacher_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          assessment_number?: string | null
          borrower_name: string
          borrower_type: string
          created_at?: string
          id?: string
          learner_id?: string | null
          resource_id: string
          school_id: string
          staff_teacher_id?: string | null
          status?: string
        }
        Update: {
          assessment_number?: string | null
          borrower_name?: string
          borrower_type?: string
          created_at?: string
          id?: string
          learner_id?: string | null
          resource_id?: string
          school_id?: string
          staff_teacher_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "library_reservations_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_reservations_resource_id_fkey"
            columns: ["resource_id"]
            isOneToOne: false
            referencedRelation: "library_resources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_reservations_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_reservations_staff_teacher_id_fkey"
            columns: ["staff_teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      library_resources: {
        Row: {
          author: string | null
          category: string
          created_at: string
          edition: string | null
          grades: string[]
          id: string
          isbn: string | null
          learning_area: string | null
          publisher: string | null
          school_id: string
          shelf_location: string | null
          subject: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          author?: string | null
          category?: string
          created_at?: string
          edition?: string | null
          grades?: string[]
          id?: string
          isbn?: string | null
          learning_area?: string | null
          publisher?: string | null
          school_id: string
          shelf_location?: string | null
          subject?: string | null
          title: string
        }
        Update: {
          author?: string | null
          category?: string
          created_at?: string
          edition?: string | null
          grades?: string[]
          id?: string
          isbn?: string | null
          learning_area?: string | null
          publisher?: string | null
          school_id?: string
          shelf_location?: string | null
          subject?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "library_resources_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      library_settings: {
        Row: {
          loan_days: number
          max_books: number
          max_renewals: number
          school_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          loan_days?: number
          max_books?: number
          max_renewals?: number
          school_id: string
          updated_at?: string
        }
        Update: {
          loan_days?: number
          max_books?: number
          max_renewals?: number
          school_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "library_settings_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: true
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      message_templates: {
        Row: {
          body: string
          channel: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          school_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          channel?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          school_id: string
        }
        Update: {
          body?: string
          channel?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_templates_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_prefs: {
        Row: {
          allow_email: boolean
          allow_sms: boolean
          id: string
          parent_user_id: string
          school_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_email?: boolean
          allow_sms?: boolean
          id?: string
          parent_user_id: string
          school_id: string
          updated_at?: string
        }
        Update: {
          allow_email?: boolean
          allow_sms?: boolean
          id?: string
          parent_user_id?: string
          school_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_prefs_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_settings: {
        Row: {
          email_template: string
          enabled: boolean
          school_id: string
          send_email: boolean
          send_sms: boolean
          sms_sender: string | null
          sms_template: string
          timing: string
          unexplained_only: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          email_template?: string
          enabled?: boolean
          school_id: string
          send_email?: boolean
          send_sms?: boolean
          sms_sender?: string | null
          sms_template?: string
          timing?: string
          unexplained_only?: boolean
          updated_at?: string
        }
        Update: {
          email_template?: string
          enabled?: boolean
          school_id?: string
          send_email?: boolean
          send_sms?: boolean
          sms_sender?: string | null
          sms_template?: string
          timing?: string
          unexplained_only?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_settings_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: true
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      parent_access_log: {
        Row: {
          action: string
          created_at: string
          entity: string
          entity_id: string | null
          id: number
          parent_user_id: string
          school_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: never
          parent_user_id: string
          school_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: never
          parent_user_id?: string
          school_id?: string | null
        }
        Relationships: []
      }
      parent_announcements: {
        Row: {
          body: string
          created_at: string
          id: string
          published: boolean
          published_at: string | null
          published_by: string | null
          school_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          published?: boolean
          published_at?: string | null
          published_by?: string | null
          school_id: string
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          published?: boolean
          published_at?: string | null
          published_by?: string | null
          school_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "parent_announcements_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      parent_contact_updates: {
        Row: {
          created_at: string
          email: string | null
          id: string
          learner_id: string
          parent_user_id: string
          phone: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          school_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          learner_id: string
          parent_user_id: string
          phone?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          school_id: string
          status?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          learner_id?: string
          parent_user_id?: string
          phone?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          school_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "parent_contact_updates_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parent_contact_updates_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      parent_learner_links: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          id: string
          identity_note: string | null
          learner_id: string
          parent_user_id: string
          relationship: string
          requested_by: string | null
          school_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          identity_note?: string | null
          learner_id: string
          parent_user_id: string
          relationship?: string
          requested_by?: string | null
          school_id: string
          status?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          identity_note?: string | null
          learner_id?: string
          parent_user_id?: string
          relationship?: string
          requested_by?: string | null
          school_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "parent_learner_links_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parent_learner_links_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      parent_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          learner_id: string | null
          parent_user_id: string
          replied_at: string | null
          replied_by: string | null
          reply: string | null
          school_id: string
          status: string
          subject: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          learner_id?: string | null
          parent_user_id: string
          replied_at?: string | null
          replied_by?: string | null
          reply?: string | null
          school_id: string
          status?: string
          subject: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          learner_id?: string | null
          parent_user_id?: string
          replied_at?: string | null
          replied_by?: string | null
          reply?: string | null
          school_id?: string
          status?: string
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: "parent_messages_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parent_messages_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      performance_level_settings: {
        Row: {
          bands: NonNullable<Json>
          id: string
          level: string
          school_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bands?: NonNullable<Json>
          id?: string
          level: string
          school_id: string
          updated_at?: string
        }
        Update: {
          bands?: NonNullable<Json>
          id?: string
          level?: string
          school_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "performance_level_settings_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name?: string
          id: string
          phone?: string | null
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          phone?: string | null
        }
        Relationships: []
      }
      records_of_work_covered: {
        Row: {
          id: string
          lesson_plan_id: string
          reflections: string | null
          scheme_id: string
          school_id: string
          taught_at: string
          taught_by: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          lesson_plan_id: string
          reflections?: string | null
          scheme_id: string
          school_id: string
          taught_at?: string
          taught_by?: string
        }
        Update: {
          id?: string
          lesson_plan_id?: string
          reflections?: string | null
          scheme_id?: string
          school_id?: string
          taught_at?: string
          taught_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "records_of_work_covered_lesson_plan_id_fkey"
            columns: ["lesson_plan_id"]
            isOneToOne: true
            referencedRelation: "lesson_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "records_of_work_covered_scheme_id_fkey"
            columns: ["scheme_id"]
            isOneToOne: false
            referencedRelation: "schemes_of_work"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "records_of_work_covered_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      report_cards: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          head_comment: string | null
          id: string
          learner_id: string
          school_id: string
          status: string
          teacher_comment: string | null
          term_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          head_comment?: string | null
          id?: string
          learner_id: string
          school_id: string
          status?: string
          teacher_comment?: string | null
          term_id: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          head_comment?: string | null
          id?: string
          learner_id?: string
          school_id?: string
          status?: string
          teacher_comment?: string | null
          term_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_cards_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_cards_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_cards_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "academic_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      schemes_of_work: {
        Row: {
          created_at: string
          created_by: string
          grade: string
          id: string
          learning_area: string
          school_id: string
          subject_id: string | null
          teacher_name: string
          term: number
          tsc_number: string | null
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          grade: string
          id?: string
          learning_area: string
          school_id: string
          subject_id?: string | null
          teacher_name: string
          term: number
          tsc_number?: string | null
          year: number
        }
        Update: {
          created_at?: string
          created_by?: string
          grade?: string
          id?: string
          learning_area?: string
          school_id?: string
          subject_id?: string | null
          teacher_name?: string
          term?: number
          tsc_number?: string | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "schemes_of_work_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schemes_of_work_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      school_application_documents: {
        Row: {
          application_id: string
          created_at: string
          file_name: string
          file_path: string
          id: string
          kind: string
          school_id: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          created_at?: string
          file_name: string
          file_path: string
          id?: string
          kind?: string
          school_id: string
          uploaded_by?: string
        }
        Update: {
          application_id?: string
          created_at?: string
          file_name?: string
          file_path?: string
          id?: string
          kind?: string
          school_id?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_application_documents_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "school_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      school_application_events: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string
          applicant_id: string
          application_id: string
          created_at: string
          from_status: string | null
          id: number
          reason: string | null
          school_id: string
          to_status: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string
          applicant_id: string
          application_id: string
          created_at?: string
          from_status?: string | null
          id?: never
          reason?: string | null
          school_id: string
          to_status: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string
          applicant_id?: string
          application_id?: string
          created_at?: string
          from_status?: string | null
          id?: never
          reason?: string | null
          school_id?: string
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_application_events_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "school_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      school_applications: {
        Row: {
          applicant_id: string
          applicant_seen_at: string | null
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          details: NonNullable<Json>
          id: string
          original: Json | null
          resubmitted_at: string | null
          school_id: string
          status: string
          submitted_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applicant_id: string
          applicant_seen_at?: string | null
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          details?: NonNullable<Json>
          id?: string
          original?: Json | null
          resubmitted_at?: string | null
          school_id: string
          status?: string
          submitted_at?: string
          updated_at?: string
        }
        Update: {
          applicant_id?: string
          applicant_seen_at?: string | null
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          details?: NonNullable<Json>
          id?: string
          original?: Json | null
          resubmitted_at?: string | null
          school_id?: string
          status?: string
          submitted_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_applications_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: true
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_attendance_settings: {
        Row: {
          correction_window_days: number
          created_at: string
          created_by: string | null
          early_grace_minutes: number
          enabled: boolean
          late_grace_minutes: number
          latitude: number
          longitude: number
          max_accuracy_m: number
          radius_m: number
          reporting_end: string
          reporting_start: string
          school_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          correction_window_days?: number
          created_at?: string
          created_by?: string | null
          early_grace_minutes?: number
          enabled?: boolean
          late_grace_minutes?: number
          latitude: number
          longitude: number
          max_accuracy_m?: number
          radius_m?: number
          reporting_end?: string
          reporting_start?: string
          school_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          correction_window_days?: number
          created_at?: string
          created_by?: string | null
          early_grace_minutes?: number
          enabled?: boolean
          late_grace_minutes?: number
          latitude?: number
          longitude?: number
          max_accuracy_m?: number
          radius_m?: number
          reporting_end?: string
          reporting_start?: string
          school_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "school_attendance_settings_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: true
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_calendar_events: {
        Row: {
          academic_year: number
          available_lessons_per_day: number | null
          created_at: string
          description: string
          end_date: string
          event_type: string
          id: string
          school_id: string
          shared_with_planner: boolean
          start_date: string
          teaching_effect: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_year: number
          available_lessons_per_day?: number | null
          created_at?: string
          description?: string
          end_date: string
          event_type: string
          id?: string
          school_id: string
          shared_with_planner?: boolean
          start_date: string
          teaching_effect: string
          title: string
          updated_at?: string
        }
        Update: {
          academic_year?: number
          available_lessons_per_day?: number | null
          created_at?: string
          description?: string
          end_date?: string
          event_type?: string
          id?: string
          school_id?: string
          shared_with_planner?: boolean
          start_date?: string
          teaching_effect?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_calendar_events_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_invoices: {
        Row: {
          created_at: string
          created_by: string | null
          discount_amount: number
          discount_percent: number
          due_on: string | null
          id: string
          invoice_no: string
          learner_rate: number
          learners: number
          notes: string
          package_name: string | null
          period_end: string | null
          period_label: string
          period_start: string | null
          plan: string
          school_id: string
          status: string
          subtotal: number
          teacher_rate: number
          teachers: number
          total: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          discount_amount?: number
          discount_percent?: number
          due_on?: string | null
          id?: string
          invoice_no: string
          learner_rate?: number
          learners?: number
          notes?: string
          package_name?: string | null
          period_end?: string | null
          period_label: string
          period_start?: string | null
          plan: string
          school_id: string
          status?: string
          subtotal: number
          teacher_rate?: number
          teachers?: number
          total: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          discount_amount?: number
          discount_percent?: number
          due_on?: string | null
          id?: string
          invoice_no?: string
          learner_rate?: number
          learners?: number
          notes?: string
          package_name?: string | null
          period_end?: string | null
          period_label?: string
          period_start?: string | null
          plan?: string
          school_id?: string
          status?: string
          subtotal?: number
          teacher_rate?: number
          teachers?: number
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "school_invoices_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_packages: {
        Row: {
          active: boolean
          amount: number
          created_at: string
          description: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount: number
          created_at?: string
          description?: string
          id?: string
          name: string
        }
        Update: {
          active?: boolean
          amount?: number
          created_at?: string
          description?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      school_payments: {
        Row: {
          amount: number
          confirmed_by: string | null
          created_at: string
          id: string
          invoice_id: string
          method: string
          notes: string
          paid_on: string
          reference: string
          school_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          confirmed_by?: string | null
          created_at?: string
          id?: string
          invoice_id: string
          method?: string
          notes?: string
          paid_on?: string
          reference?: string
          school_id: string
          status?: string
        }
        Update: {
          amount?: number
          confirmed_by?: string | null
          created_at?: string
          id?: string
          invoice_id?: string
          method?: string
          notes?: string
          paid_on?: string
          reference?: string
          school_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "school_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_payments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_print_settings: {
                Row: {
          headteacher_name: string | null
          headteacher_signature_path: string | null
          logo_path: string | null
          school_id: string
          school_stamp_path: string | null
          show_logo: boolean
          show_signature: boolean
          show_stamp: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          headteacher_name?: string | null
          headteacher_signature_path?: string | null
          logo_path?: string | null
          school_id: string
          school_stamp_path?: string | null
          show_logo?: boolean
          show_signature?: boolean
          show_stamp?: boolean
          updated_at?: string
        }
        Update: {
          headteacher_name?: string | null
          headteacher_signature_path?: string | null
          logo_path?: string | null
          school_id?: string
          school_stamp_path?: string | null
          show_logo?: boolean
          show_signature?: boolean
          show_stamp?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_print_settings_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: true
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_subscriptions: {
        Row: {
          discount_percent: number
          expires_on: string | null
          learner_rate: number | null
          notes: string
          package_id: string | null
          plan: string
          school_id: string
          starts_on: string | null
          status: string
          teacher_rate: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          discount_percent?: number
          expires_on?: string | null
          learner_rate?: number | null
          notes?: string
          package_id?: string | null
          plan?: string
          school_id: string
          starts_on?: string | null
          status?: string
          teacher_rate?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          discount_percent?: number
          expires_on?: string | null
          learner_rate?: number | null
          notes?: string
          package_id?: string | null
          plan?: string
          school_id?: string
          starts_on?: string | null
          status?: string
          teacher_rate?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "school_subscriptions_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "school_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_subscriptions_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: true
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      schools: {
        Row: {
          county: string | null
          created_by: string
          id: string
          levels: string[]
          name: string
          platform_code: string | null
          profile: string | null
          registered_at: string
          school_code: string
          school_type: string
          status: Database["public"]["Enums"]["school_status"]
        }
        ComputedFields: never
        Insert: {
          county?: string | null
          created_by: string
          id?: string
          levels?: string[]
          name: string
          platform_code?: string | null
          profile?: string | null
          registered_at?: string
          school_code: string
          school_type?: string
          status?: Database["public"]["Enums"]["school_status"]
        }
        Update: {
          county?: string | null
          created_by?: string
          id?: string
          levels?: string[]
          name?: string
          platform_code?: string | null
          profile?: string | null
          registered_at?: string
          school_code?: string
          school_type?: string
          status?: Database["public"]["Enums"]["school_status"]
        }
        Relationships: []
      }
      sport_teams: {
        Row: {
          active: boolean
          age_group: string
          coach_id: string | null
          created_at: string
          gender_category: string
          id: string
          name: string
          school_id: string
          sport_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          age_group?: string
          coach_id?: string | null
          created_at?: string
          gender_category?: string
          id?: string
          name: string
          school_id: string
          sport_id: string
        }
        Update: {
          active?: boolean
          age_group?: string
          coach_id?: string | null
          created_at?: string
          gender_category?: string
          id?: string
          name?: string
          school_id?: string
          sport_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sport_teams_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sport_teams_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sport_teams_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
        ]
      }
      sports: {
        Row: {
          active: boolean
          created_at: string
          id: string
          name: string
          school_id: string
          sport_type: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          name: string
          school_id: string
          sport_type?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          name?: string
          school_id?: string
          sport_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "sports_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_attendance: {
        Row: {
          attendance_date: string
          attendance_user_id: string
          clock_in_accuracy_m: number
          clock_in_at: string
          clock_in_corrected: boolean
          clock_in_distance_m: number
          clock_in_latitude: number
          clock_in_longitude: number
          clock_in_radius_m: number
          clock_out_accuracy_m: number | null
          clock_out_at: string | null
          clock_out_corrected: boolean
          clock_out_distance_m: number | null
          clock_out_latitude: number | null
          clock_out_longitude: number | null
          clock_out_radius_m: number | null
          created_at: string
          early_departure_minutes: number
          early_grace_minutes: number
          id: string
          late_grace_minutes: number
          late_minutes: number
          scheduled_end: string
          scheduled_start: string
          school_id: string
          teacher_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attendance_date: string
          attendance_user_id: string
          clock_in_accuracy_m: number
          clock_in_at: string
          clock_in_corrected?: boolean
          clock_in_distance_m: number
          clock_in_latitude: number
          clock_in_longitude: number
          clock_in_radius_m: number
          clock_out_accuracy_m?: number | null
          clock_out_at?: string | null
          clock_out_corrected?: boolean
          clock_out_distance_m?: number | null
          clock_out_latitude?: number | null
          clock_out_longitude?: number | null
          clock_out_radius_m?: number | null
          created_at?: string
          early_departure_minutes?: number
          early_grace_minutes: number
          id?: string
          late_grace_minutes: number
          late_minutes?: number
          scheduled_end: string
          scheduled_start: string
          school_id: string
          teacher_id: string
          updated_at?: string
        }
        Update: {
          attendance_date?: string
          attendance_user_id?: string
          clock_in_accuracy_m?: number
          clock_in_at?: string
          clock_in_corrected?: boolean
          clock_in_distance_m?: number
          clock_in_latitude?: number
          clock_in_longitude?: number
          clock_in_radius_m?: number
          clock_out_accuracy_m?: number | null
          clock_out_at?: string | null
          clock_out_corrected?: boolean
          clock_out_distance_m?: number | null
          clock_out_latitude?: number | null
          clock_out_longitude?: number | null
          clock_out_radius_m?: number | null
          created_at?: string
          early_departure_minutes?: number
          early_grace_minutes?: number
          id?: string
          late_grace_minutes?: number
          late_minutes?: number
          scheduled_end?: string
          scheduled_start?: string
          school_id?: string
          teacher_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_attendance_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_attendance_school_teacher_fkey"
            columns: ["school_id", "teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["school_id", "id"]
          },
        ]
      }
      subject_assignments: {
        Row: {
          class_id: string
          id: string
          school_id: string
          subject_id: string
          teacher_id: string | null
        }
        ComputedFields: never
        Insert: {
          class_id: string
          id?: string
          school_id: string
          subject_id: string
          teacher_id?: string | null
        }
        Update: {
          class_id?: string
          id?: string
          school_id?: string
          subject_id?: string
          teacher_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subject_assignments_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subject_assignments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subject_assignments_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subject_assignments_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      subjects: {
        Row: {
          active: boolean
          code: string | null
          grades: string[]
          id: string
          name: string
          school_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code?: string | null
          grades?: string[]
          id?: string
          name: string
          school_id: string
        }
        Update: {
          active?: boolean
          code?: string | null
          grades?: string[]
          id?: string
          name?: string
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subjects_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      teachers: {
        Row: {
          auth_user_id: string | null
          created_at: string
          designation: string | null
          email: string | null
          employment_date: string | null
          employment_type: string | null
          first_name: string
          gender: string | null
          id: string
          last_name: string
          national_id: string | null
          notes: string | null
          phone: string | null
          school_id: string
          staff_role: string | null
          status: string
          subjects: string[]
          teacher_code: string
          tsc_number: string | null
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          created_at?: string
          designation?: string | null
          email?: string | null
          employment_date?: string | null
          employment_type?: string | null
          first_name: string
          gender?: string | null
          id?: string
          last_name: string
          national_id?: string | null
          notes?: string | null
          phone?: string | null
          school_id: string
          staff_role?: string | null
          status?: string
          subjects?: string[]
          teacher_code: string
          tsc_number?: string | null
        }
        Update: {
          auth_user_id?: string | null
          created_at?: string
          designation?: string | null
          email?: string | null
          employment_date?: string | null
          employment_type?: string | null
          first_name?: string
          gender?: string | null
          id?: string
          last_name?: string
          national_id?: string | null
          notes?: string | null
          phone?: string | null
          school_id?: string
          staff_role?: string | null
          status?: string
          subjects?: string[]
          teacher_code?: string
          tsc_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "teachers_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      team_rosters: {
        Row: {
          id: string
          joined_at: string
          learner_id: string
          position: string | null
          school_id: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          joined_at?: string
          learner_id: string
          position?: string | null
          school_id: string
          team_id: string
        }
        Update: {
          id?: string
          joined_at?: string
          learner_id?: string
          position?: string | null
          school_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_rosters_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_rosters_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_rosters_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "sport_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      timetable_slots: {
        Row: {
          block: string | null
          class_id: string
          created_at: string
          day: number
          double_group: string | null
          end_min: number
          id: string
          locked: boolean
          period: number
          room: string | null
          school_id: string
          section: string
          start_min: number
          subject_id: string
          teacher_id: string | null
          timetable_id: string | null
        }
        ComputedFields: never
        Insert: {
          block?: string | null
          class_id: string
          created_at?: string
          day: number
          double_group?: string | null
          end_min: number
          id?: string
          locked?: boolean
          period: number
          room?: string | null
          school_id: string
          section: string
          start_min: number
          subject_id: string
          teacher_id?: string | null
          timetable_id?: string | null
        }
        Update: {
          block?: string | null
          class_id?: string
          created_at?: string
          day?: number
          double_group?: string | null
          end_min?: number
          id?: string
          locked?: boolean
          period?: number
          room?: string | null
          school_id?: string
          section?: string
          start_min?: number
          subject_id?: string
          teacher_id?: string | null
          timetable_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "timetable_slots_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_slots_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_slots_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_slots_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_slots_timetable_id_fkey"
            columns: ["timetable_id"]
            isOneToOne: false
            referencedRelation: "timetables"
            referencedColumns: ["id"]
          },
        ]
      }
      timetables: {
        Row: {
          academic_year: number
          created_at: string
          created_by: string | null
          id: string
          level: string
          name: string
          school_id: string
          settings: NonNullable<Json>
          status: string
          term: number
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          academic_year: number
          created_at?: string
          created_by?: string | null
          id?: string
          level: string
          name?: string
          school_id: string
          settings?: NonNullable<Json>
          status?: string
          term: number
          updated_at?: string
          version?: number
        }
        Update: {
          academic_year?: number
          created_at?: string
          created_by?: string | null
          id?: string
          level?: string
          name?: string
          school_id?: string
          settings?: NonNullable<Json>
          status?: string
          term?: number
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "timetables_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      training_activities: {
        Row: {
          activity: string
          activity_date: string
          created_at: string
          id: string
          notes: string | null
          school_id: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          activity: string
          activity_date: string
          created_at?: string
          id?: string
          notes?: string | null
          school_id: string
          team_id: string
        }
        Update: {
          activity?: string
          activity_date?: string
          created_at?: string
          id?: string
          notes?: string | null
          school_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_activities_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_activities_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "sport_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_participants: {
        Row: {
          assessment_number: string
          attended: boolean
          consent: string
          created_at: string
          grade: string
          id: string
          learner_id: string
          medical_notes: string | null
          payment_status: string
          returned: boolean
          school_id: string
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          assessment_number: string
          attended?: boolean
          consent?: string
          created_at?: string
          grade: string
          id?: string
          learner_id: string
          medical_notes?: string | null
          payment_status?: string
          returned?: boolean
          school_id: string
          trip_id: string
        }
        Update: {
          assessment_number?: string
          attended?: boolean
          consent?: string
          created_at?: string
          grade?: string
          id?: string
          learner_id?: string
          medical_notes?: string | null
          payment_status?: string
          returned?: boolean
          school_id?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_participants_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_participants_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_participants_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_supervisors: {
        Row: {
          created_at: string
          id: string
          school_id: string
          teacher_id: string
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          school_id: string
          teacher_id: string
          trip_id: string
        }
        Update: {
          created_at?: string
          id?: string
          school_id?: string
          teacher_id?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_supervisors_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_supervisors_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_supervisors_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trips: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          budget: number | null
          created_at: string
          created_by: string | null
          destination: string
          emergency_contact: string | null
          emergency_procedures: string | null
          end_date: string | null
          grades: string[]
          id: string
          learning_objectives: string | null
          purpose: string
          risk_checklist: NonNullable<Json>
          school_id: string
          start_date: string | null
          status: string
          title: string
          transport: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          budget?: number | null
          created_at?: string
          created_by?: string | null
          destination: string
          emergency_contact?: string | null
          emergency_procedures?: string | null
          end_date?: string | null
          grades?: string[]
          id?: string
          learning_objectives?: string | null
          purpose: string
          risk_checklist?: NonNullable<Json>
          school_id: string
          start_date?: string | null
          status?: string
          title: string
          transport?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          budget?: number | null
          created_at?: string
          created_by?: string | null
          destination?: string
          emergency_contact?: string | null
          emergency_procedures?: string | null
          end_date?: string | null
          grades?: string[]
          id?: string
          learning_objectives?: string | null
          purpose?: string
          risk_checklist?: NonNullable<Json>
          school_id?: string
          start_date?: string | null
          status?: string
          title?: string
          transport?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trips_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          school_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          school_id?: string | null
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          school_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_system_school_report: {
  Args: { _school: string };
  Returns: Json;
};
      acknowledge_school_decision: {
        Args: { _application: string }
        Returns: undefined
      }
      ai_add_topup: {
        Args: {
          _amount: number
          _lesson_plans: number
          _note: string
          _schemes: number
          _subscription: string
          _uploads: number
        }
        Returns: undefined
      }
      ai_consume: {
        Args: { _detail: string; _kind: string; _school: string; _user: string }
        Returns: Json
      }
      ai_refund: { Args: { _usage: string }; Returns: undefined }
      assessment_class_metrics: {
        Args: { _assessment: string }
        Returns: {
          ae: number
          be: number
          ee: number
          me: number
          missing: number
          recorded: number
        }[]
      }
      assign_ai_package: {
        Args: {
          _expires: string
          _package: string
          _school: string
          _starts: string
          _term: number
          _with_invoice: boolean
          _year: number
        }
        Returns: string
      }
      billing_quote_internal: { Args: { _school: string }; Returns: Json }
      can_manage_school: {
        Args: { _school: string; _uid: string }
        Returns: boolean
      }
      can_view_billing: {
        Args: { _school: string; _uid: string }
        Returns: boolean
      }
      can_write_progress: {
        Args: {
          _class: string
          _kind: string
          _school: string
          _subject: string
          _uid: string
        }
        Returns: boolean
      }
      clock_in_staff_attendance: {
        Args: {
          _accuracy_m: number
          _latitude: number
          _longitude: number
          _school: string
        }
        Returns: {
          attendance_date: string
          attendance_user_id: string
          clock_in_accuracy_m: number
          clock_in_at: string
          clock_in_corrected: boolean
          clock_in_distance_m: number
          clock_in_latitude: number
          clock_in_longitude: number
          clock_in_radius_m: number
          clock_out_accuracy_m: number | null
          clock_out_at: string | null
          clock_out_corrected: boolean
          clock_out_distance_m: number | null
          clock_out_latitude: number | null
          clock_out_longitude: number | null
          clock_out_radius_m: number | null
          created_at: string
          early_departure_minutes: number
          early_grace_minutes: number
          id: string
          late_grace_minutes: number
          late_minutes: number
          scheduled_end: string
          scheduled_start: string
          school_id: string
          teacher_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "staff_attendance"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      clock_out_staff_attendance: {
        Args: {
          _accuracy_m: number
          _attendance: string
          _latitude: number
          _longitude: number
        }
        Returns: {
          attendance_date: string
          attendance_user_id: string
          clock_in_accuracy_m: number
          clock_in_at: string
          clock_in_corrected: boolean
          clock_in_distance_m: number
          clock_in_latitude: number
          clock_in_longitude: number
          clock_in_radius_m: number
          clock_out_accuracy_m: number | null
          clock_out_at: string | null
          clock_out_corrected: boolean
          clock_out_distance_m: number | null
          clock_out_latitude: number | null
          clock_out_longitude: number | null
          clock_out_radius_m: number | null
          created_at: string
          early_departure_minutes: number
          early_grace_minutes: number
          id: string
          late_grace_minutes: number
          late_minutes: number
          scheduled_end: string
          scheduled_start: string
          school_id: string
          teacher_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "staff_attendance"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_school_invoice: {
        Args: {
          _due_on: string
          _notes: string
          _period_end: string
          _period_label: string
          _period_start: string
          _school: string
        }
        Returns: {
          created_at: string
          created_by: string | null
          discount_amount: number
          discount_percent: number
          due_on: string | null
          id: string
          invoice_no: string
          learner_rate: number
          learners: number
          notes: string
          package_name: string | null
          period_end: string | null
          period_label: string
          period_start: string | null
          plan: string
          school_id: string
          status: string
          subtotal: number
          teacher_rate: number
          teachers: number
          total: number
        }
        SetofOptions: {
          from: "*"
          to: "school_invoices"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      is_linked_learner: {
        Args: { _learner: string; _uid: string }
        Returns: boolean
      }
      is_linked_parent: {
        Args: { _learner: string; _uid: string }
        Returns: boolean
      }
      is_school_member: {
        Args: { _school: string; _uid: string }
        Returns: boolean
      }
      is_school_staff: {
        Args: { _school: string; _uid: string }
        Returns: boolean
      }
      is_staff_attendance_eligible: {
        Args: { _school: string; _uid: string }
        Returns: boolean
      }
      is_staff_attendance_manager: {
        Args: { _school: string; _uid: string }
        Returns: boolean
      }
      is_system_admin: { Args: { _uid: string }; Returns: boolean }
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      absence_notifications: {
        Row: {
          attendance_id: string | null
          channel: string
          created_at: string
          created_by: string | null
          date: string
          error: string | null
          id: string
          learner_id: string
          message: string
          recipient: string
          school_id: string
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          attendance_id?: string | null
          channel: string
          created_at?: string
          created_by?: string | null
          date: string
          error?: string | null
          id?: string
          learner_id: string
          message: string
          recipient: string
          school_id: string
          sent_at?: string | null
          status?: string
        }
        Update: {
          attendance_id?: string | null
          channel?: string
          created_at?: string
          created_by?: string | null
          date?: string
          error?: string | null
          id?: string
          learner_id?: string
          message?: string
          recipient?: string
          school_id?: string
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "absence_notifications_attendance_id_fkey"
            columns: ["attendance_id"]
            isOneToOne: false
            referencedRelation: "attendance"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "absence_notifications_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "absence_notifications_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      academic_terms: {
        Row: {
          end_date: string | null
          half_term_end: string | null
          half_term_start: string | null
          id: string
          is_current: boolean
          school_id: string
          start_date: string | null
          term: number
          year: number
        }
        ComputedFields: never
        Insert: {
          end_date?: string | null
          half_term_end?: string | null
          half_term_start?: string | null
          id?: string
          is_current?: boolean
          school_id: string
          start_date?: string | null
          term: number
          year: number
        }
        Update: {
          end_date?: string | null
          half_term_end?: string | null
          half_term_start?: string | null
          id?: string
          is_current?: boolean
          school_id?: string
          start_date?: string | null
          term?: number
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "academic_terms_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_invoices: {
        Row: {
          created_at: string
          created_by: string | null
          description: string
          due_on: string | null
          id: string
          invoice_no: string
          notes: string
          school_id: string
          status: string
          subscription_id: string | null
          total: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description: string
          due_on?: string | null
          id?: string
          invoice_no: string
          notes?: string
          school_id: string
          status?: string
          subscription_id?: string | null
          total: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string
          due_on?: string | null
          id?: string
          invoice_no?: string
          notes?: string
          school_id?: string
          status?: string
          subscription_id?: string | null
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "ai_invoices_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_invoices_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "ai_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_packages: {
        Row: {
          active: boolean
          created_at: string
          id: string
          lesson_plans: number
          name: string
          position: number
          price: number
          schemes: number
          uploads: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          lesson_plans: number
          name: string
          position?: number
          price: number
          schemes: number
          uploads: number
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          lesson_plans?: number
          name?: string
          position?: number
          price?: number
          schemes?: number
          uploads?: number
        }
        Relationships: []
      }
      ai_payments: {
        Row: {
          amount: number
          confirmed_by: string | null
          created_at: string
          id: string
          invoice_id: string
          method: string
          notes: string
          paid_on: string
          reference: string
          school_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          confirmed_by?: string | null
          created_at?: string
          id?: string
          invoice_id: string
          method?: string
          notes?: string
          paid_on?: string
          reference?: string
          school_id: string
          status?: string
        }
        Update: {
          amount?: number
          confirmed_by?: string | null
          created_at?: string
          id?: string
          invoice_id?: string
          method?: string
          notes?: string
          paid_on?: string
          reference?: string
          school_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "ai_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_payments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_subscriptions: {
        Row: {
          academic_year: number
          created_at: string
          created_by: string | null
          expires_on: string
          id: string
          lesson_plans_quota: number
          lesson_plans_used: number
          notes: string
          package_id: string | null
          package_name: string
          price: number
          schemes_quota: number
          schemes_used: number
          school_id: string
          starts_on: string
          status: string
          term: number
          uploads_quota: number
          uploads_used: number
        }
        ComputedFields: never
        Insert: {
          academic_year: number
          created_at?: string
          created_by?: string | null
          expires_on: string
          id?: string
          lesson_plans_quota?: number
          lesson_plans_used?: number
          notes?: string
          package_id?: string | null
          package_name: string
          price?: number
          schemes_quota?: number
          schemes_used?: number
          school_id: string
          starts_on: string
          status?: string
          term: number
          uploads_quota?: number
          uploads_used?: number
        }
        Update: {
          academic_year?: number
          created_at?: string
          created_by?: string | null
          expires_on?: string
          id?: string
          lesson_plans_quota?: number
          lesson_plans_used?: number
          notes?: string
          package_id?: string | null
          package_name?: string
          price?: number
          schemes_quota?: number
          schemes_used?: number
          school_id?: string
          starts_on?: string
          status?: string
          term?: number
          uploads_quota?: number
          uploads_used?: number
        }
        Relationships: [
          {
            foreignKeyName: "ai_subscriptions_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "ai_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_subscriptions_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_topups: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          id: string
          lesson_plans: number
          note: string
          schemes: number
          school_id: string
          subscription_id: string
          uploads: number
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          lesson_plans?: number
          note?: string
          schemes?: number
          school_id: string
          subscription_id: string
          uploads?: number
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          lesson_plans?: number
          note?: string
          schemes?: number
          school_id?: string
          subscription_id?: string
          uploads?: number
        }
        Relationships: [
          {
            foreignKeyName: "ai_topups_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_topups_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "ai_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage: {
        Row: {
          created_at: string
          detail: string
          id: string
          kind: string
          refunded_at: string | null
          school_id: string
          subscription_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string
          id?: string
          kind: string
          refunded_at?: string | null
          school_id: string
          subscription_id: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          detail?: string
          id?: string
          kind?: string
          refunded_at?: string | null
          school_id?: string
          subscription_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_usage_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "ai_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      announcement_recipients: {
        Row: {
          announcement_id: string
          channel: string
          created_at: string
          error: string | null
          id: string
          learner_id: string | null
          message: string
          recipient: string
          recipient_kind: string
          recipient_user_id: string | null
          school_id: string
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          channel: string
          created_at?: string
          error?: string | null
          id?: string
          learner_id?: string | null
          message: string
          recipient: string
          recipient_kind: string
          recipient_user_id?: string | null
          school_id: string
          sent_at?: string | null
          status?: string
        }
        Update: {
          announcement_id?: string
          channel?: string
          created_at?: string
          error?: string | null
          id?: string
          learner_id?: string | null
          message?: string
          recipient?: string
          recipient_kind?: string
          recipient_user_id?: string | null
          school_id?: string
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_recipients_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcement_recipients_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcement_recipients_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          audience: NonNullable<Json>
          body: string
          channels: string[]
          created_at: string
          created_by: string | null
          id: string
          priority: string
          scheduled_for: string | null
          school_id: string
          sent_at: string | null
          sent_by: string | null
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          audience?: NonNullable<Json>
          body: string
          channels?: string[]
          created_at?: string
          created_by?: string | null
          id?: string
          priority?: string
          scheduled_for?: string | null
          school_id: string
          sent_at?: string | null
          sent_by?: string | null
          status?: string
          title: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          audience?: NonNullable<Json>
          body?: string
          channels?: string[]
          created_at?: string
          created_by?: string | null
          id?: string
          priority?: string
          scheduled_for?: string | null
          school_id?: string
          sent_at?: string | null
          sent_by?: string | null
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      assessment_marks: {
        Row: {
          assessment_id: string
          cbc_level: string | null
          comment: string | null
          core_competencies: string[]
          id: string
          learner_id: string
          pcis: string[]
          school_id: string
          score: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assessment_id: string
          cbc_level?: string | null
          comment?: string | null
          core_competencies?: string[]
          id?: string
          learner_id: string
          pcis?: string[]
          school_id: string
          score?: number | null
          updated_at?: string
        }
        Update: {
          assessment_id?: string
          cbc_level?: string | null
          comment?: string | null
          core_competencies?: string[]
          id?: string
          learner_id?: string
          pcis?: string[]
          school_id?: string
          score?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessment_marks_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_marks_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_marks_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      assessments: {
        Row: {
          class_id: string
          created_at: string
          created_by: string | null
          id: string
          kind: string
          max_score: number
          school_id: string
          subject_id: string
          term_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          class_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          max_score?: number
          school_id: string
          subject_id: string
          term_id: string
          title: string
        }
        Update: {
          class_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          max_score?: number
          school_id?: string
          subject_id?: string
          term_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessments_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessments_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessments_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "academic_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance: {
        Row: {
          date: string
          id: string
          learner_id: string
          reason: string | null
          recorded_by: string | null
          school_id: string
          session: string
          status: Database["public"]["Enums"]["attendance_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          date: string
          id?: string
          learner_id: string
          reason?: string | null
          recorded_by?: string | null
          school_id: string
          session?: string
          status: Database["public"]["Enums"]["attendance_status"]
          updated_at?: string
        }
        Update: {
          date?: string
          id?: string
          learner_id?: string
          reason?: string | null
          recorded_by?: string | null
          school_id?: string
          session?: string
          status?: Database["public"]["Enums"]["attendance_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_correction_requests: {
        Row: {
          attendance_id: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          id: string
          original_clock_in_at: string
          original_clock_in_corrected: boolean
          original_clock_out_at: string | null
          original_clock_out_corrected: boolean
          original_early_departure_minutes: number
          original_late_minutes: number
          reason: string
          requested_by: string
          requested_clock_in_at: string
          requested_clock_out_at: string | null
          school_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          attendance_id: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          id?: string
          original_clock_in_at: string
          original_clock_in_corrected: boolean
          original_clock_out_at?: string | null
          original_clock_out_corrected: boolean
          original_early_departure_minutes: number
          original_late_minutes: number
          reason: string
          requested_by: string
          requested_clock_in_at: string
          requested_clock_out_at?: string | null
          school_id: string
          status?: string
        }
        Update: {
          attendance_id?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          id?: string
          original_clock_in_at?: string
          original_clock_in_corrected?: boolean
          original_clock_out_at?: string | null
          original_clock_out_corrected?: boolean
          original_early_departure_minutes?: number
          original_late_minutes?: number
          reason?: string
          requested_by?: string
          requested_clock_in_at?: string
          requested_clock_out_at?: string | null
          school_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_correction_requests_school_attendance_fkey"
            columns: ["school_id", "attendance_id"]
            isOneToOne: false
            referencedRelation: "staff_attendance"
            referencedColumns: ["school_id", "id"]
          },
          {
            foreignKeyName: "attendance_correction_requests_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_corrections: {
        Row: {
          attendance_id: string
          changed_at: string
          changed_by: string | null
          id: number
          new_status: Database["public"]["Enums"]["attendance_status"] | null
          old_status: Database["public"]["Enums"]["attendance_status"] | null
          school_id: string
        }
        ComputedFields: never
        Insert: {
          attendance_id: string
          changed_at?: string
          changed_by?: string | null
          id?: never
          new_status?: Database["public"]["Enums"]["attendance_status"] | null
          old_status?: Database["public"]["Enums"]["attendance_status"] | null
          school_id: string
        }
        Update: {
          attendance_id?: string
          changed_at?: string
          changed_by?: string | null
          id?: never
          new_status?: Database["public"]["Enums"]["attendance_status"] | null
          old_status?: Database["public"]["Enums"]["attendance_status"] | null
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_corrections_attendance_id_fkey"
            columns: ["attendance_id"]
            isOneToOne: false
            referencedRelation: "attendance"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          created_at: string
          entity: string
          entity_id: string | null
          id: number
          school_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: never
          school_id?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: never
          school_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      billing_settings: {
        Row: {
          id: boolean
          learner_rate: number
          payment_instructions: string | null
          teacher_rate: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          learner_rate?: number
          payment_instructions?: string | null
          teacher_rate?: number
          updated_at?: string
        }
        Update: {
          id?: boolean
          learner_rate?: number
          payment_instructions?: string | null
          teacher_rate?: number
          updated_at?: string
        }
        Relationships: []
      }
      career_assessment_results: {
        Row: {
          arts_max: number
          arts_pct: number | null
          arts_raw: number
          completed_at: string | null
          created_at: string
          guidance_note: string | null
          id: string
          learner_id: string
          recommended_pathway: string | null
          recorded_by: string | null
          school_id: string
          secondary_pathway: string | null
          social_max: number
          social_pct: number | null
          social_raw: number
          stem_max: number
          stem_pct: number | null
          stem_raw: number
          term_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          arts_max?: number
          arts_pct?: number | null
          arts_raw?: number
          completed_at?: string | null
          created_at?: string
          guidance_note?: string | null
          id?: string
          learner_id: string
          recommended_pathway?: string | null
          recorded_by?: string | null
          school_id: string
          secondary_pathway?: string | null
          social_max?: number
          social_pct?: number | null
          social_raw?: number
          stem_max?: number
          stem_pct?: number | null
          stem_raw?: number
          term_id?: string | null
          updated_at?: string
        }
        Update: {
          arts_max?: number
          arts_pct?: number | null
          arts_raw?: number
          completed_at?: string | null
          created_at?: string
          guidance_note?: string | null
          id?: string
          learner_id?: string
          recommended_pathway?: string | null
          recorded_by?: string | null
          school_id?: string
          secondary_pathway?: string | null
          social_max?: number
          social_pct?: number | null
          social_raw?: number
          stem_max?: number
          stem_pct?: number | null
          stem_raw?: number
          term_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "career_assessment_results_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "career_assessment_results_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "career_assessment_results_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "academic_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      career_catalog: {
        Row: {
          created_at: string
          description: string | null
          id: string
          pathway: string
          school_id: string
          subjects: string[]
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          pathway: string
          school_id: string
          subjects?: string[]
          title: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          pathway?: string
          school_id?: string
          subjects?: string[]
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "career_catalog_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      career_comments: {
        Row: {
          author_id: string | null
          comment: string
          created_at: string
          id: string
          learner_id: string
          school_id: string
          term_id: string | null
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          comment: string
          created_at?: string
          id?: string
          learner_id: string
          school_id: string
          term_id?: string | null
        }
        Update: {
          author_id?: string | null
          comment?: string
          created_at?: string
          id?: string
          learner_id?: string
          school_id?: string
          term_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "career_comments_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "career_comments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "career_comments_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "academic_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      career_questions: {
        Row: {
          active: boolean
          category: string
          created_at: string
          grade: string
          id: string
          options: NonNullable<Json>
          pathway: string | null
          question: string
          school_id: string
          sort_order: number
          term: number | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category?: string
          created_at?: string
          grade?: string
          id?: string
          options?: NonNullable<Json>
          pathway?: string | null
          question: string
          school_id: string
          sort_order?: number
          term?: number | null
        }
        Update: {
          active?: boolean
          category?: string
          created_at?: string
          grade?: string
          id?: string
          options?: NonNullable<Json>
          pathway?: string | null
          question?: string
          school_id?: string
          sort_order?: number
          term?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "career_questions_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      career_responses: {
        Row: {
          answer: string
          id: string
          learner_id: string
          question_id: string
          recorded_by: string | null
          school_id: string
          term_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          id?: string
          learner_id: string
          question_id: string
          recorded_by?: string | null
          school_id: string
          term_id?: string | null
          updated_at?: string
        }
        Update: {
          answer?: string
          id?: string
          learner_id?: string
          question_id?: string
          recorded_by?: string | null
          school_id?: string
          term_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "career_responses_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "career_responses_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "career_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "career_responses_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "career_responses_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "academic_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      career_settings: {
        Row: {
          academic_weight: number
          disclaimer: string
          eligible_grades: string[]
          interest_weight: number
          school_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_weight?: number
          disclaimer?: string
          eligible_grades?: string[]
          interest_weight?: number
          school_id: string
          updated_at?: string
        }
        Update: {
          academic_weight?: number
          disclaimer?: string
          eligible_grades?: string[]
          interest_weight?: number
          school_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "career_settings_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: true
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      cl_curriculum_entries: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          assessment_methods: string
          confidence: number | null
          core_competencies: string
          created_at: string
          document_id: string
          id: string
          key_inquiry_questions: string
          learning_experiences: string
          pcis: string
          position: number
          resources: string
          specific_outcomes: string
          status: string
          strand: string
          sub_strand: string
          suggested_lessons: number | null
          updated_at: string
          values_text: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          assessment_methods?: string
          confidence?: number | null
          core_competencies?: string
          created_at?: string
          document_id: string
          id?: string
          key_inquiry_questions?: string
          learning_experiences?: string
          pcis?: string
          position?: number
          resources?: string
          specific_outcomes?: string
          status?: string
          strand?: string
          sub_strand?: string
          suggested_lessons?: number | null
          updated_at?: string
          values_text?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          assessment_methods?: string
          confidence?: number | null
          core_competencies?: string
          created_at?: string
          document_id?: string
          id?: string
          key_inquiry_questions?: string
          learning_experiences?: string
          pcis?: string
          position?: number
          resources?: string
          specific_outcomes?: string
          status?: string
          strand?: string
          sub_strand?: string
          suggested_lessons?: number | null
          updated_at?: string
          values_text?: string
        }
        Relationships: [
          {
            foreignKeyName: "cl_curriculum_entries_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "cl_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      cl_doc_versions: {
        Row: {
          content: NonNullable<Json>
          doc_id: string
          id: string
          saved_at: string
          saved_by: string | null
          status: string
          title: string
          version: number
        }
        ComputedFields: never
        Insert: {
          content: NonNullable<Json>
          doc_id: string
          id?: string
          saved_at?: string
          saved_by?: string | null
          status: string
          title: string
          version: number
        }
        Update: {
          content?: NonNullable<Json>
          doc_id?: string
          id?: string
          saved_at?: string
          saved_by?: string | null
          status?: string
          title?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "cl_doc_versions_doc_id_fkey"
            columns: ["doc_id"]
            isOneToOne: false
            referencedRelation: "cl_generated_docs"
            referencedColumns: ["id"]
          },
        ]
      }
      cl_documents: {
        Row: {
          academic_year: number | null
          created_at: string
          curriculum_level: string
          description: string
          doc_type: string
          extraction_error: string | null
          extraction_status: string
          file_name: string
          file_path: string
          file_size: number
          grade: string
          id: string
          learning_area: string
          title: string
          updated_at: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          academic_year?: number | null
          created_at?: string
          curriculum_level?: string
          description?: string
          doc_type?: string
          extraction_error?: string | null
          extraction_status?: string
          file_name: string
          file_path: string
          file_size?: number
          grade: string
          id?: string
          learning_area: string
          title: string
          updated_at?: string
          uploaded_by?: string
        }
        Update: {
          academic_year?: number | null
          created_at?: string
          curriculum_level?: string
          description?: string
          doc_type?: string
          extraction_error?: string | null
          extraction_status?: string
          file_name?: string
          file_path?: string
          file_size?: number
          grade?: string
          id?: string
          learning_area?: string
          title?: string
          updated_at?: string
          uploaded_by?: string
        }
        Relationships: []
      }
      cl_generated_docs: {
        Row: {
          academic_year: number | null
          approved_at: string | null
          content: NonNullable<Json>
          created_at: string
          created_by: string
          design_id: string | null
          grade: string
          id: string
          kind: string
          learning_area: string
          lesson: number | null
          scheme_id: string | null
          school_id: string | null
          status: string
          term: number | null
          title: string
          updated_at: string
          version: number
          week: number | null
        }
        ComputedFields: never
        Insert: {
          academic_year?: number | null
          approved_at?: string | null
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string
          design_id?: string | null
          grade: string
          id?: string
          kind: string
          learning_area: string
          lesson?: number | null
          scheme_id?: string | null
          school_id?: string | null
          status?: string
          term?: number | null
          title: string
          updated_at?: string
          version?: number
          week?: number | null
        }
        Update: {
          academic_year?: number | null
          approved_at?: string | null
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string
          design_id?: string | null
          grade?: string
          id?: string
          kind?: string
          learning_area?: string
          lesson?: number | null
          scheme_id?: string | null
          school_id?: string | null
          status?: string
          term?: number | null
          title?: string
          updated_at?: string
          version?: number
          week?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "cl_generated_docs_design_id_fkey"
            columns: ["design_id"]
            isOneToOne: false
            referencedRelation: "cl_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cl_generated_docs_scheme_id_fkey"
            columns: ["scheme_id"]
            isOneToOne: false
            referencedRelation: "cl_generated_docs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cl_generated_docs_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      cl_settings: {
        Row: {
          default_duration_minutes: number
          default_lessons_per_week: number
          default_weeks: number
          id: boolean
          teacher_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          default_duration_minutes?: number
          default_lessons_per_week?: number
          default_weeks?: number
          id?: boolean
          teacher_name?: string
          updated_at?: string
        }
        Update: {
          default_duration_minutes?: number
          default_lessons_per_week?: number
          default_weeks?: number
          id?: boolean
          teacher_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      classes: {
        Row: {
          class_teacher_id: string | null
          grade: string
          id: string
          school_id: string
          stream: string | null
        }
        ComputedFields: never
        Insert: {
          class_teacher_id?: string | null
          grade: string
          id?: string
          school_id: string
          stream?: string | null
        }
        Update: {
          class_teacher_id?: string | null
          grade?: string
          id?: string
          school_id?: string
          stream?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "classes_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      club_activities: {
        Row: {
          activity_date: string | null
          club_id: string
          created_at: string
          id: string
          kind: string
          learner_id: string | null
          notes: string | null
          school_id: string
          term_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          activity_date?: string | null
          club_id: string
          created_at?: string
          id?: string
          kind?: string
          learner_id?: string | null
          notes?: string | null
          school_id: string
          term_id?: string | null
          title: string
        }
        Update: {
          activity_date?: string | null
          club_id?: string
          created_at?: string
          id?: string
          kind?: string
          learner_id?: string | null
          notes?: string | null
          school_id?: string
          term_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_activities_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_activities_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_activities_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_activities_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "academic_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      club_attendance: {
        Row: {
          created_at: string
          id: string
          learner_id: string
          meeting_id: string
          school_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          learner_id: string
          meeting_id: string
          school_id: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          learner_id?: string
          meeting_id?: string
          school_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_attendance_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_attendance_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "club_meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_attendance_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      club_evidence: {
        Row: {
          caption: string | null
          club_id: string
          created_at: string
          file_name: string
          id: string
          learner_id: string | null
          path: string
          school_id: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          club_id: string
          created_at?: string
          file_name: string
          id?: string
          learner_id?: string | null
          path: string
          school_id: string
          uploaded_by?: string | null
        }
        Update: {
          caption?: string | null
          club_id?: string
          created_at?: string
          file_name?: string
          id?: string
          learner_id?: string | null
          path?: string
          school_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "club_evidence_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_evidence_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_evidence_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      club_meetings: {
        Row: {
          club_id: string
          created_at: string
          id: string
          meeting_date: string
          notes: string | null
          school_id: string
          topic: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          id?: string
          meeting_date: string
          notes?: string | null
          school_id: string
          topic: string
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          meeting_date?: string
          notes?: string | null
          school_id?: string
          topic?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_meetings_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_meetings_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      club_memberships: {
        Row: {
          assessment_number: string
          club_id: string
          created_at: string
          end_comment: string | null
          ended_at: string | null
          grade: string
          id: string
          joined_at: string
          learner_id: string
          role: string
          school_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          assessment_number: string
          club_id: string
          created_at?: string
          end_comment?: string | null
          ended_at?: string | null
          grade: string
          id?: string
          joined_at?: string
          learner_id: string
          role?: string
          school_id: string
          status?: string
        }
        Update: {
          assessment_number?: string
          club_id?: string
          created_at?: string
          end_comment?: string | null
          ended_at?: string | null
          grade?: string
          id?: string
          joined_at?: string
          learner_id?: string
          role?: string
          school_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_memberships_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_memberships_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_memberships_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      clubs: {
        Row: {
          active: boolean
          allow_requests: boolean
          category: string
          created_at: string
          id: string
          membership_rules: string | null
          name: string
          patron_id: string | null
          school_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          allow_requests?: boolean
          category?: string
          created_at?: string
          id?: string
          membership_rules?: string | null
          name: string
          patron_id?: string | null
          school_id: string
        }
        Update: {
          active?: boolean
          allow_requests?: boolean
          category?: string
          created_at?: string
          id?: string
          membership_rules?: string | null
          name?: string
          patron_id?: string | null
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clubs_patron_id_fkey"
            columns: ["patron_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clubs_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      competition_events: {
        Row: {
          age_group: string
          created_at: string
          eligible_grades: string[]
          end_date: string | null
          gender_category: string
          id: string
          level: string
          name: string
          notes: string | null
          school_id: string
          sport_id: string
          start_date: string | null
          venue: string | null
        }
        ComputedFields: never
        Insert: {
          age_group?: string
          created_at?: string
          eligible_grades?: string[]
          end_date?: string | null
          gender_category?: string
          id?: string
          level?: string
          name: string
          notes?: string | null
          school_id: string
          sport_id: string
          start_date?: string | null
          venue?: string | null
        }
        Update: {
          age_group?: string
          created_at?: string
          eligible_grades?: string[]
          end_date?: string | null
          gender_category?: string
          id?: string
          level?: string
          name?: string
          notes?: string | null
          school_id?: string
          sport_id?: string
          start_date?: string | null
          venue?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "competition_events_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competition_events_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
        ]
      }
      csl_assessments: {
        Row: {
          assessed_by: string | null
          criterion: string
          feedback: string | null
          id: string
          learner_id: string
          level: string
          project_id: string
          school_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assessed_by?: string | null
          criterion: string
          feedback?: string | null
          id?: string
          learner_id: string
          level: string
          project_id: string
          school_id: string
          updated_at?: string
        }
        Update: {
          assessed_by?: string | null
          criterion?: string
          feedback?: string | null
          id?: string
          learner_id?: string
          level?: string
          project_id?: string
          school_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "csl_assessments_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_assessments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "csl_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_assessments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      csl_attendance: {
        Row: {
          created_at: string
          id: string
          learner_id: string
          school_id: string
          session_id: string
          status: string
          tasks_completed: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          learner_id: string
          school_id: string
          session_id: string
          status?: string
          tasks_completed?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          learner_id?: string
          school_id?: string
          session_id?: string
          status?: string
          tasks_completed?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "csl_attendance_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_attendance_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_attendance_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "csl_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      csl_evidence: {
        Row: {
          caption: string | null
          created_at: string
          file_name: string
          id: string
          learner_id: string | null
          path: string
          project_id: string
          school_id: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          file_name: string
          id?: string
          learner_id?: string | null
          path: string
          project_id: string
          school_id: string
          uploaded_by?: string | null
        }
        Update: {
          caption?: string | null
          created_at?: string
          file_name?: string
          id?: string
          learner_id?: string | null
          path?: string
          project_id?: string
          school_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "csl_evidence_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_evidence_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "csl_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_evidence_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      csl_groups: {
        Row: {
          created_at: string
          id: string
          name: string
          project_id: string
          school_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          project_id: string
          school_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          project_id?: string
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "csl_groups_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "csl_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_groups_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      csl_participants: {
        Row: {
          assessment_number: string
          created_at: string
          grade: string
          group_id: string | null
          id: string
          learner_id: string
          project_id: string
          role: string
          school_id: string
        }
        ComputedFields: never
        Insert: {
          assessment_number: string
          created_at?: string
          grade: string
          group_id?: string | null
          id?: string
          learner_id: string
          project_id: string
          role?: string
          school_id: string
        }
        Update: {
          assessment_number?: string
          created_at?: string
          grade?: string
          group_id?: string | null
          id?: string
          learner_id?: string
          project_id?: string
          role?: string
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "csl_participants_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "csl_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_participants_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_participants_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "csl_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_participants_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      csl_projects: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          community_need: string
          created_at: string
          created_by: string | null
          end_date: string | null
          grades: string[]
          id: string
          learning_objectives: string | null
          location: string | null
          planned_activities: string | null
          school_id: string
          start_date: string | null
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          community_need: string
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          grades?: string[]
          id?: string
          learning_objectives?: string | null
          location?: string | null
          planned_activities?: string | null
          school_id: string
          start_date?: string | null
          status?: string
          title: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          community_need?: string
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          grades?: string[]
          id?: string
          learning_objectives?: string | null
          location?: string | null
          planned_activities?: string | null
          school_id?: string
          start_date?: string | null
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "csl_projects_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      csl_reflections: {
        Row: {
          collaboration: string | null
          id: string
          kind: string
          learner_id: string
          project_id: string
          recorded_by: string | null
          reflection: string
          school_id: string
          teacher_feedback: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          collaboration?: string | null
          id?: string
          kind?: string
          learner_id: string
          project_id: string
          recorded_by?: string | null
          reflection: string
          school_id: string
          teacher_feedback?: string | null
          updated_at?: string
        }
        Update: {
          collaboration?: string | null
          id?: string
          kind?: string
          learner_id?: string
          project_id?: string
          recorded_by?: string | null
          reflection?: string
          school_id?: string
          teacher_feedback?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "csl_reflections_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_reflections_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "csl_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_reflections_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      csl_rubrics: {
        Row: {
          active: boolean
          created_at: string
          criterion: string
          description: string | null
          id: string
          school_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          criterion: string
          description?: string | null
          id?: string
          school_id: string
          sort_order?: number
        }
        Update: {
          active?: boolean
          created_at?: string
          criterion?: string
          description?: string | null
          id?: string
          school_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "csl_rubrics_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      csl_sessions: {
        Row: {
          activity: string
          created_at: string
          id: string
          notes: string | null
          project_id: string
          school_id: string
          session_date: string
        }
        ComputedFields: never
        Insert: {
          activity: string
          created_at?: string
          id?: string
          notes?: string | null
          project_id: string
          school_id: string
          session_date: string
        }
        Update: {
          activity?: string
          created_at?: string
          id?: string
          notes?: string | null
          project_id?: string
          school_id?: string
          session_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "csl_sessions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "csl_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_sessions_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      csl_supervisors: {
        Row: {
          created_at: string
          id: string
          project_id: string
          school_id: string
          teacher_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          project_id: string
          school_id: string
          teacher_id: string
        }
        Update: {
          created_at?: string
          id?: string
          project_id?: string
          school_id?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "csl_supervisors_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "csl_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_supervisors_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csl_supervisors_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      curriculum_designs: {
        Row: {
          created_at: string
          created_by: string
          entries: NonNullable<Json>
          file_name: string
          grade: string
          id: string
          learning_area: string
          school_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          entries?: NonNullable<Json>
          file_name: string
          grade: string
          id?: string
          learning_area: string
          school_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          entries?: NonNullable<Json>
          file_name?: string
          grade?: string
          id?: string
          learning_area?: string
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "curriculum_designs_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      disciplinary_incidents: {
        Row: {
          action_taken: string | null
          approved_at: string | null
          approved_by: string | null
          created_at: string
          event_id: string
          id: string
          incident: string
          learner_id: string
          recorded_by: string | null
          school_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          action_taken?: string | null
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          event_id: string
          id?: string
          incident: string
          learner_id: string
          recorded_by?: string | null
          school_id: string
          status?: string
        }
        Update: {
          action_taken?: string | null
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          event_id?: string
          id?: string
          incident?: string
          learner_id?: string
          recorded_by?: string | null
          school_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "disciplinary_incidents_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "competition_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disciplinary_incidents_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disciplinary_incidents_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      end_term_assessment_rules: {
        Row: {
          assessment_id: string
          reviewed_at: string
          reviewed_by: string | null
          school_id: string
          status: string
          weight: number
        }
        ComputedFields: never
        Insert: {
          assessment_id: string
          reviewed_at?: string
          reviewed_by?: string | null
          school_id: string
          status?: string
          weight?: number
        }
        Update: {
          assessment_id?: string
          reviewed_at?: string
          reviewed_by?: string | null
          school_id?: string
          status?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "end_term_assessment_rules_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: true
            referencedRelation: "assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "end_term_assessment_rules_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      end_term_reports: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          comments: NonNullable<Json>
          created_at: string
          created_by: string
          id: string
          learner_id: string
          school_id: string
          snapshot: NonNullable<Json>
          source_signature: string
          status: string
          term_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          comments?: NonNullable<Json>
          created_at?: string
          created_by: string
          id?: string
          learner_id: string
          school_id: string
          snapshot?: NonNullable<Json>
          source_signature: string
          status?: string
          term_id: string
          version?: number
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          comments?: NonNullable<Json>
          created_at?: string
          created_by?: string
          id?: string
          learner_id?: string
          school_id?: string
          snapshot?: NonNullable<Json>
          source_signature?: string
          status?: string
          term_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "end_term_reports_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "end_term_reports_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "end_term_reports_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "academic_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      event_registrations: {
        Row: {
          assessment_number: string
          created_at: string
          eligibility_note: string | null
          event_id: string
          grade: string
          id: string
          learner_id: string
          registered_by: string | null
          represented_school: string
          school_id: string
          status: string
          team_id: string | null
        }
        ComputedFields: never
        Insert: {
          assessment_number: string
          created_at?: string
          eligibility_note?: string | null
          event_id: string
          grade: string
          id?: string
          learner_id: string
          registered_by?: string | null
          represented_school: string
          school_id: string
          status?: string
          team_id?: string | null
        }
        Update: {
          assessment_number?: string
          created_at?: string
          eligibility_note?: string | null
          event_id?: string
          grade?: string
          id?: string
          learner_id?: string
          registered_by?: string | null
          represented_school?: string
          school_id?: string
          status?: string
          team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "competition_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_registrations_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_registrations_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_registrations_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "sport_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      event_results: {
        Row: {
          achievement: string | null
          created_at: string
          event_id: string
          id: string
          learner_id: string | null
          medal: string | null
          participated: boolean
          position: number | null
          school_id: string
          score: string | null
          team_id: string | null
        }
        ComputedFields: never
        Insert: {
          achievement?: string | null
          created_at?: string
          event_id: string
          id?: string
          learner_id?: string | null
          medal?: string | null
          participated?: boolean
          position?: number | null
          school_id: string
          score?: string | null
          team_id?: string | null
        }
        Update: {
          achievement?: string | null
          created_at?: string
          event_id?: string
          id?: string
          learner_id?: string | null
          medal?: string | null
          participated?: boolean
          position?: number | null
          school_id?: string
          score?: string | null
          team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_results_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "competition_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_results_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_results_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_results_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "sport_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      learner_documents: {
        Row: {
          category: string
          created_at: string
          file_name: string
          id: string
          learner_id: string
          path: string
          school_id: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          file_name: string
          id?: string
          learner_id: string
          path: string
          school_id: string
          uploaded_by?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          file_name?: string
          id?: string
          learner_id?: string
          path?: string
          school_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learner_documents_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learner_documents_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      learner_history: {
        Row: {
          created_at: string
          event: string
          from_value: string | null
          id: number
          learner_id: string
          recorded_by: string | null
          school_id: string
          to_value: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event: string
          from_value?: string | null
          id?: never
          learner_id: string
          recorded_by?: string | null
          school_id: string
          to_value?: string | null
        }
        Update: {
          created_at?: string
          event?: string
          from_value?: string | null
          id?: never
          learner_id?: string
          recorded_by?: string | null
          school_id?: string
          to_value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learner_history_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
        ]
      }
      learner_links: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          id: string
          learner_id: string
          learner_user_id: string
          requested_by: string | null
          school_id: string
          status: string
          supervision_note: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          learner_id: string
          learner_user_id: string
          requested_by?: string | null
          school_id: string
          status?: string
          supervision_note?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          learner_id?: string
          learner_user_id?: string
          requested_by?: string | null
          school_id?: string
          status?: string
          supervision_note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learner_links_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learner_links_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      learner_progress_entries: {
        Row: {
          class_id: string | null
          created_at: string
          created_by: string
          finalized: boolean
          id: string
          learner_id: string | null
          payload: NonNullable<Json>
          record_kind: string
          school_id: string
          section: string
          subject_id: string | null
          term_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          class_id?: string | null
          created_at?: string
          created_by?: string
          finalized?: boolean
          id?: string
          learner_id?: string | null
          payload?: NonNullable<Json>
          record_kind: string
          school_id: string
          section: string
          subject_id?: string | null
          term_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          class_id?: string | null
          created_at?: string
          created_by?: string
          finalized?: boolean
          id?: string
          learner_id?: string | null
          payload?: NonNullable<Json>
          record_kind?: string
          school_id?: string
          section?: string
          subject_id?: string | null
          term_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learner_progress_entries_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learner_progress_entries_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learner_progress_entries_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learner_progress_entries_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learner_progress_entries_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "academic_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      learners: {
        Row: {
          admission_number: string
          assessment_number: string
          county_of_origin: string | null
          created_at: string
          date_of_birth: string | null
          enrollment_date: string
          first_name: string
          gender: string
          grade: string
          guardian_email: string | null
          guardian_name: string | null
          guardian_phone: string | null
          id: string
          last_name: string
          previous_school: string | null
          passport_photo_path: string | null
          school_id: string
          status: string
          stream: string | null
          sub_county: string | null
          village_estate: string | null
        }
        ComputedFields: never
        Insert: {
          admission_number?: string
          assessment_number: string
          county_of_origin?: string | null
          created_at?: string
          date_of_birth?: string | null
          enrollment_date?: string
          first_name: string
          gender: string
          grade: string
          guardian_email?: string | null
          guardian_name?: string | null
          guardian_phone?: string | null
          id?: string
          last_name: string
          previous_school?: string | null
          passport_photo_path?: string | null
          school_id: string
          status?: string
          stream?: string | null
          sub_county?: string | null
          village_estate?: string | null
        }
        Update: {
          admission_number?: string
          assessment_number?: string
          county_of_origin?: string | null
          created_at?: string
          date_of_birth?: string | null
          enrollment_date?: string
          first_name?: string
          gender?: string
          grade?: string
          guardian_email?: string | null
          guardian_name?: string | null
          guardian_phone?: string | null
          id?: string
          last_name?: string
          previous_school?: string | null
          passport_photo_path?: string | null
          school_id?: string
          status?: string
          stream?: string | null
          sub_county?: string | null
          village_estate?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learners_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_plans: {
        Row: {
          assessment_methods: string | null
          core_competencies: string | null
          created_at: string
          id: string
          key_inquiry_questions: string | null
          learning_experiences: string | null
          lesson: number
          pcis: string | null
          reflection: string | null
          resources: string | null
          scheme_id: string
          school_id: string
          specific_outcomes: string | null
          status: string
          strand: string
          sub_strand: string | null
          taught_at: string | null
          values: string | null
          week: number
        }
        ComputedFields: never
        Insert: {
          assessment_methods?: string | null
          core_competencies?: string | null
          created_at?: string
          id?: string
          key_inquiry_questions?: string | null
          learning_experiences?: string | null
          lesson: number
          pcis?: string | null
          reflection?: string | null
          resources?: string | null
          scheme_id: string
          school_id: string
          specific_outcomes?: string | null
          status?: string
          strand: string
          sub_strand?: string | null
          taught_at?: string | null
          values?: string | null
          week: number
        }
        Update: {
          assessment_methods?: string | null
          core_competencies?: string | null
          created_at?: string
          id?: string
          key_inquiry_questions?: string | null
          learning_experiences?: string | null
          lesson?: number
          pcis?: string | null
          reflection?: string | null
          resources?: string | null
          scheme_id?: string
          school_id?: string
          specific_outcomes?: string | null
          status?: string
          strand?: string
          sub_strand?: string | null
          taught_at?: string | null
          values?: string | null
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "lesson_plans_scheme_id_fkey"
            columns: ["scheme_id"]
            isOneToOne: false
            referencedRelation: "schemes_of_work"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_plans_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      library_copies: {
        Row: {
          accession_number: string
          condition: string
          created_at: string
          id: string
          resource_id: string
          school_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          accession_number: string
          condition?: string
          created_at?: string
          id?: string
          resource_id: string
          school_id: string
          status?: string
        }
        Update: {
          accession_number?: string
          condition?: string
          created_at?: string
          id?: string
          resource_id?: string
          school_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "library_copies_resource_id_fkey"
            columns: ["resource_id"]
            isOneToOne: false
            referencedRelation: "library_resources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_copies_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      library_loans: {
        Row: {
          assessment_number: string | null
          borrower_name: string
          borrower_type: string
          copy_id: string
          created_at: string
          due_date: string
          id: string
          issued_at: string
          issued_by: string | null
          learner_id: string | null
          notes: string | null
          received_by: string | null
          renewed_count: number
          return_condition: string | null
          returned_at: string | null
          school_id: string
          staff_teacher_id: string | null
        }
        ComputedFields: never
        Insert: {
          assessment_number?: string | null
          borrower_name: string
          borrower_type: string
          copy_id: string
          created_at?: string
          due_date: string
          id?: string
          issued_at?: string
          issued_by?: string | null
          learner_id?: string | null
          notes?: string | null
          received_by?: string | null
          renewed_count?: number
          return_condition?: string | null
          returned_at?: string | null
          school_id: string
          staff_teacher_id?: string | null
        }
        Update: {
          assessment_number?: string | null
          borrower_name?: string
          borrower_type?: string
          copy_id?: string
          created_at?: string
          due_date?: string
          id?: string
          issued_at?: string
          issued_by?: string | null
          learner_id?: string | null
          notes?: string | null
          received_by?: string | null
          renewed_count?: number
          return_condition?: string | null
          returned_at?: string | null
          school_id?: string
          staff_teacher_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "library_loans_copy_id_fkey"
            columns: ["copy_id"]
            isOneToOne: false
            referencedRelation: "library_copies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_loans_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_loans_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_loans_staff_teacher_id_fkey"
            columns: ["staff_teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      library_reservations: {
        Row: {
          assessment_number: string | null
          borrower_name: string
          borrower_type: string
          created_at: string
          id: string
          learner_id: string | null
          resource_id: string
          school_id: string
          staff_teacher_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          assessment_number?: string | null
          borrower_name: string
          borrower_type: string
          created_at?: string
          id?: string
          learner_id?: string | null
          resource_id: string
          school_id: string
          staff_teacher_id?: string | null
          status?: string
        }
        Update: {
          assessment_number?: string | null
          borrower_name?: string
          borrower_type?: string
          created_at?: string
          id?: string
          learner_id?: string | null
          resource_id?: string
          school_id?: string
          staff_teacher_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "library_reservations_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_reservations_resource_id_fkey"
            columns: ["resource_id"]
            isOneToOne: false
            referencedRelation: "library_resources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_reservations_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_reservations_staff_teacher_id_fkey"
            columns: ["staff_teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      library_resources: {
        Row: {
          author: string | null
          category: string
          created_at: string
          edition: string | null
          grades: string[]
          id: string
          isbn: string | null
          learning_area: string | null
          publisher: string | null
          school_id: string
          shelf_location: string | null
          subject: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          author?: string | null
          category?: string
          created_at?: string
          edition?: string | null
          grades?: string[]
          id?: string
          isbn?: string | null
          learning_area?: string | null
          publisher?: string | null
          school_id: string
          shelf_location?: string | null
          subject?: string | null
          title: string
        }
        Update: {
          author?: string | null
          category?: string
          created_at?: string
          edition?: string | null
          grades?: string[]
          id?: string
          isbn?: string | null
          learning_area?: string | null
          publisher?: string | null
          school_id?: string
          shelf_location?: string | null
          subject?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "library_resources_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      library_settings: {
        Row: {
          loan_days: number
          max_books: number
          max_renewals: number
          school_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          loan_days?: number
          max_books?: number
          max_renewals?: number
          school_id: string
          updated_at?: string
        }
        Update: {
          loan_days?: number
          max_books?: number
          max_renewals?: number
          school_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "library_settings_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: true
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      message_templates: {
        Row: {
          body: string
          channel: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          school_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          channel?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          school_id: string
        }
        Update: {
          body?: string
          channel?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_templates_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_prefs: {
        Row: {
          allow_email: boolean
          allow_sms: boolean
          id: string
          parent_user_id: string
          school_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_email?: boolean
          allow_sms?: boolean
          id?: string
          parent_user_id: string
          school_id: string
          updated_at?: string
        }
        Update: {
          allow_email?: boolean
          allow_sms?: boolean
          id?: string
          parent_user_id?: string
          school_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_prefs_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_settings: {
        Row: {
          email_template: string
          enabled: boolean
          school_id: string
          send_email: boolean
          send_sms: boolean
          sms_sender: string | null
          sms_template: string
          timing: string
          unexplained_only: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          email_template?: string
          enabled?: boolean
          school_id: string
          send_email?: boolean
          send_sms?: boolean
          sms_sender?: string | null
          sms_template?: string
          timing?: string
          unexplained_only?: boolean
          updated_at?: string
        }
        Update: {
          email_template?: string
          enabled?: boolean
          school_id?: string
          send_email?: boolean
          send_sms?: boolean
          sms_sender?: string | null
          sms_template?: string
          timing?: string
          unexplained_only?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_settings_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: true
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      parent_access_log: {
        Row: {
          action: string
          created_at: string
          entity: string
          entity_id: string | null
          id: number
          parent_user_id: string
          school_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: never
          parent_user_id: string
          school_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: never
          parent_user_id?: string
          school_id?: string | null
        }
        Relationships: []
      }
      parent_announcements: {
        Row: {
          body: string
          created_at: string
          id: string
          published: boolean
          published_at: string | null
          published_by: string | null
          school_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          published?: boolean
          published_at?: string | null
          published_by?: string | null
          school_id: string
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          published?: boolean
          published_at?: string | null
          published_by?: string | null
          school_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "parent_announcements_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      parent_contact_updates: {
        Row: {
          created_at: string
          email: string | null
          id: string
          learner_id: string
          parent_user_id: string
          phone: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          school_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          learner_id: string
          parent_user_id: string
          phone?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          school_id: string
          status?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          learner_id?: string
          parent_user_id?: string
          phone?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          school_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "parent_contact_updates_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parent_contact_updates_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      parent_learner_links: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          id: string
          identity_note: string | null
          learner_id: string
          parent_user_id: string
          relationship: string
          requested_by: string | null
          school_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          identity_note?: string | null
          learner_id: string
          parent_user_id: string
          relationship?: string
          requested_by?: string | null
          school_id: string
          status?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          identity_note?: string | null
          learner_id?: string
          parent_user_id?: string
          relationship?: string
          requested_by?: string | null
          school_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "parent_learner_links_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parent_learner_links_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      parent_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          learner_id: string | null
          parent_user_id: string
          replied_at: string | null
          replied_by: string | null
          reply: string | null
          school_id: string
          status: string
          subject: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          learner_id?: string | null
          parent_user_id: string
          replied_at?: string | null
          replied_by?: string | null
          reply?: string | null
          school_id: string
          status?: string
          subject: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          learner_id?: string | null
          parent_user_id?: string
          replied_at?: string | null
          replied_by?: string | null
          reply?: string | null
          school_id?: string
          status?: string
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: "parent_messages_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parent_messages_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      performance_level_settings: {
        Row: {
          bands: NonNullable<Json>
          id: string
          level: string
          school_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bands?: NonNullable<Json>
          id?: string
          level: string
          school_id: string
          updated_at?: string
        }
        Update: {
          bands?: NonNullable<Json>
          id?: string
          level?: string
          school_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "performance_level_settings_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name?: string
          id: string
          phone?: string | null
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          phone?: string | null
        }
        Relationships: []
      }
      records_of_work_covered: {
        Row: {
          id: string
          lesson_plan_id: string
          reflections: string | null
          scheme_id: string
          school_id: string
          taught_at: string
          taught_by: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          lesson_plan_id: string
          reflections?: string | null
          scheme_id: string
          school_id: string
          taught_at?: string
          taught_by?: string
        }
        Update: {
          id?: string
          lesson_plan_id?: string
          reflections?: string | null
          scheme_id?: string
          school_id?: string
          taught_at?: string
          taught_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "records_of_work_covered_lesson_plan_id_fkey"
            columns: ["lesson_plan_id"]
            isOneToOne: true
            referencedRelation: "lesson_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "records_of_work_covered_scheme_id_fkey"
            columns: ["scheme_id"]
            isOneToOne: false
            referencedRelation: "schemes_of_work"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "records_of_work_covered_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      report_cards: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          head_comment: string | null
          id: string
          learner_id: string
          school_id: string
          status: string
          teacher_comment: string | null
          term_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          head_comment?: string | null
          id?: string
          learner_id: string
          school_id: string
          status?: string
          teacher_comment?: string | null
          term_id: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          head_comment?: string | null
          id?: string
          learner_id?: string
          school_id?: string
          status?: string
          teacher_comment?: string | null
          term_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_cards_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_cards_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_cards_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "academic_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      schemes_of_work: {
        Row: {
          created_at: string
          created_by: string
          grade: string
          id: string
          learning_area: string
          school_id: string
          subject_id: string | null
          teacher_name: string
          term: number
          tsc_number: string | null
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          grade: string
          id?: string
          learning_area: string
          school_id: string
          subject_id?: string | null
          teacher_name: string
          term: number
          tsc_number?: string | null
          year: number
        }
        Update: {
          created_at?: string
          created_by?: string
          grade?: string
          id?: string
          learning_area?: string
          school_id?: string
          subject_id?: string | null
          teacher_name?: string
          term?: number
          tsc_number?: string | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "schemes_of_work_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schemes_of_work_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      school_application_documents: {
        Row: {
          application_id: string
          created_at: string
          file_name: string
          file_path: string
          id: string
          kind: string
          school_id: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          created_at?: string
          file_name: string
          file_path: string
          id?: string
          kind?: string
          school_id: string
          uploaded_by?: string
        }
        Update: {
          application_id?: string
          created_at?: string
          file_name?: string
          file_path?: string
          id?: string
          kind?: string
          school_id?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_application_documents_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "school_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      school_application_events: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string
          applicant_id: string
          application_id: string
          created_at: string
          from_status: string | null
          id: number
          reason: string | null
          school_id: string
          to_status: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string
          applicant_id: string
          application_id: string
          created_at?: string
          from_status?: string | null
          id?: never
          reason?: string | null
          school_id: string
          to_status: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string
          applicant_id?: string
          application_id?: string
          created_at?: string
          from_status?: string | null
          id?: never
          reason?: string | null
          school_id?: string
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_application_events_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "school_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      school_applications: {
        Row: {
          applicant_id: string
          applicant_seen_at: string | null
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          details: NonNullable<Json>
          id: string
          original: Json | null
          resubmitted_at: string | null
          school_id: string
          status: string
          submitted_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applicant_id: string
          applicant_seen_at?: string | null
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          details?: NonNullable<Json>
          id?: string
          original?: Json | null
          resubmitted_at?: string | null
          school_id: string
          status?: string
          submitted_at?: string
          updated_at?: string
        }
        Update: {
          applicant_id?: string
          applicant_seen_at?: string | null
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          details?: NonNullable<Json>
          id?: string
          original?: Json | null
          resubmitted_at?: string | null
          school_id?: string
          status?: string
          submitted_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_applications_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: true
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_attendance_settings: {
        Row: {
          correction_window_days: number
          created_at: string
          created_by: string | null
          early_grace_minutes: number
          enabled: boolean
          late_grace_minutes: number
          latitude: number
          longitude: number
          max_accuracy_m: number
          radius_m: number
          reporting_end: string
          reporting_start: string
          school_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          correction_window_days?: number
          created_at?: string
          created_by?: string | null
          early_grace_minutes?: number
          enabled?: boolean
          late_grace_minutes?: number
          latitude: number
          longitude: number
          max_accuracy_m?: number
          radius_m?: number
          reporting_end?: string
          reporting_start?: string
          school_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          correction_window_days?: number
          created_at?: string
          created_by?: string | null
          early_grace_minutes?: number
          enabled?: boolean
          late_grace_minutes?: number
          latitude?: number
          longitude?: number
          max_accuracy_m?: number
          radius_m?: number
          reporting_end?: string
          reporting_start?: string
          school_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "school_attendance_settings_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: true
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_calendar_events: {
        Row: {
          academic_year: number
          available_lessons_per_day: number | null
          created_at: string
          description: string
          end_date: string
          event_type: string
          id: string
          school_id: string
          shared_with_planner: boolean
          start_date: string
          teaching_effect: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_year: number
          available_lessons_per_day?: number | null
          created_at?: string
          description?: string
          end_date: string
          event_type: string
          id?: string
          school_id: string
          shared_with_planner?: boolean
          start_date: string
          teaching_effect: string
          title: string
          updated_at?: string
        }
        Update: {
          academic_year?: number
          available_lessons_per_day?: number | null
          created_at?: string
          description?: string
          end_date?: string
          event_type?: string
          id?: string
          school_id?: string
          shared_with_planner?: boolean
          start_date?: string
          teaching_effect?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_calendar_events_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_invoices: {
        Row: {
          created_at: string
          created_by: string | null
          discount_amount: number
          discount_percent: number
          due_on: string | null
          id: string
          invoice_no: string
          learner_rate: number
          learners: number
          notes: string
          package_name: string | null
          period_end: string | null
          period_label: string
          period_start: string | null
          plan: string
          school_id: string
          status: string
          subtotal: number
          teacher_rate: number
          teachers: number
          total: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          discount_amount?: number
          discount_percent?: number
          due_on?: string | null
          id?: string
          invoice_no: string
          learner_rate?: number
          learners?: number
          notes?: string
          package_name?: string | null
          period_end?: string | null
          period_label: string
          period_start?: string | null
          plan: string
          school_id: string
          status?: string
          subtotal: number
          teacher_rate?: number
          teachers?: number
          total: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          discount_amount?: number
          discount_percent?: number
          due_on?: string | null
          id?: string
          invoice_no?: string
          learner_rate?: number
          learners?: number
          notes?: string
          package_name?: string | null
          period_end?: string | null
          period_label?: string
          period_start?: string | null
          plan?: string
          school_id?: string
          status?: string
          subtotal?: number
          teacher_rate?: number
          teachers?: number
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "school_invoices_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_packages: {
        Row: {
          active: boolean
          amount: number
          created_at: string
          description: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount: number
          created_at?: string
          description?: string
          id?: string
          name: string
        }
        Update: {
          active?: boolean
          amount?: number
          created_at?: string
          description?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      school_payments: {
        Row: {
          amount: number
          confirmed_by: string | null
          created_at: string
          id: string
          invoice_id: string
          method: string
          notes: string
          paid_on: string
          reference: string
          school_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          confirmed_by?: string | null
          created_at?: string
          id?: string
          invoice_id: string
          method?: string
          notes?: string
          paid_on?: string
          reference?: string
          school_id: string
          status?: string
        }
        Update: {
          amount?: number
          confirmed_by?: string | null
          created_at?: string
          id?: string
          invoice_id?: string
          method?: string
          notes?: string
          paid_on?: string
          reference?: string
          school_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "school_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_payments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_print_settings: {
                Row: {
          headteacher_name: string | null
          headteacher_signature_path: string | null
          logo_path: string | null
          school_id: string
          school_stamp_path: string | null
          show_logo: boolean
          show_signature: boolean
          show_stamp: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          headteacher_name?: string | null
          headteacher_signature_path?: string | null
          logo_path?: string | null
          school_id: string
          school_stamp_path?: string | null
          show_logo?: boolean
          show_signature?: boolean
          show_stamp?: boolean
          updated_at?: string
        }
        Update: {
          headteacher_name?: string | null
          headteacher_signature_path?: string | null
          logo_path?: string | null
          school_id?: string
          school_stamp_path?: string | null
          show_logo?: boolean
          show_signature?: boolean
          show_stamp?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_print_settings_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: true
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_subscriptions: {
        Row: {
          discount_percent: number
          expires_on: string | null
          learner_rate: number | null
          notes: string
          package_id: string | null
          plan: string
          school_id: string
          starts_on: string | null
          status: string
          teacher_rate: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          discount_percent?: number
          expires_on?: string | null
          learner_rate?: number | null
          notes?: string
          package_id?: string | null
          plan?: string
          school_id: string
          starts_on?: string | null
          status?: string
          teacher_rate?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          discount_percent?: number
          expires_on?: string | null
          learner_rate?: number | null
          notes?: string
          package_id?: string | null
          plan?: string
          school_id?: string
          starts_on?: string | null
          status?: string
          teacher_rate?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "school_subscriptions_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "school_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_subscriptions_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: true
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      schools: {
        Row: {
          county: string | null
          created_by: string
          id: string
          levels: string[]
          name: string
          platform_code: string | null
          profile: string | null
          registered_at: string
          school_code: string
          school_type: string
          status: Database["public"]["Enums"]["school_status"]
        }
        ComputedFields: never
        Insert: {
          county?: string | null
          created_by: string
          id?: string
          levels?: string[]
          name: string
          platform_code?: string | null
          profile?: string | null
          registered_at?: string
          school_code: string
          school_type?: string
          status?: Database["public"]["Enums"]["school_status"]
        }
        Update: {
          county?: string | null
          created_by?: string
          id?: string
          levels?: string[]
          name?: string
          platform_code?: string | null
          profile?: string | null
          registered_at?: string
          school_code?: string
          school_type?: string
          status?: Database["public"]["Enums"]["school_status"]
        }
        Relationships: []
      }
      sport_teams: {
        Row: {
          active: boolean
          age_group: string
          coach_id: string | null
          created_at: string
          gender_category: string
          id: string
          name: string
          school_id: string
          sport_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          age_group?: string
          coach_id?: string | null
          created_at?: string
          gender_category?: string
          id?: string
          name: string
          school_id: string
          sport_id: string
        }
        Update: {
          active?: boolean
          age_group?: string
          coach_id?: string | null
          created_at?: string
          gender_category?: string
          id?: string
          name?: string
          school_id?: string
          sport_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sport_teams_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sport_teams_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sport_teams_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
        ]
      }
      sports: {
        Row: {
          active: boolean
          created_at: string
          id: string
          name: string
          school_id: string
          sport_type: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          name: string
          school_id: string
          sport_type?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          name?: string
          school_id?: string
          sport_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "sports_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_attendance: {
        Row: {
          attendance_date: string
          attendance_user_id: string
          clock_in_accuracy_m: number
          clock_in_at: string
          clock_in_corrected: boolean
          clock_in_distance_m: number
          clock_in_latitude: number
          clock_in_longitude: number
          clock_in_radius_m: number
          clock_out_accuracy_m: number | null
          clock_out_at: string | null
          clock_out_corrected: boolean
          clock_out_distance_m: number | null
          clock_out_latitude: number | null
          clock_out_longitude: number | null
          clock_out_radius_m: number | null
          created_at: string
          early_departure_minutes: number
          early_grace_minutes: number
          id: string
          late_grace_minutes: number
          late_minutes: number
          scheduled_end: string
          scheduled_start: string
          school_id: string
          teacher_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attendance_date: string
          attendance_user_id: string
          clock_in_accuracy_m: number
          clock_in_at: string
          clock_in_corrected?: boolean
          clock_in_distance_m: number
          clock_in_latitude: number
          clock_in_longitude: number
          clock_in_radius_m: number
          clock_out_accuracy_m?: number | null
          clock_out_at?: string | null
          clock_out_corrected?: boolean
          clock_out_distance_m?: number | null
          clock_out_latitude?: number | null
          clock_out_longitude?: number | null
          clock_out_radius_m?: number | null
          created_at?: string
          early_departure_minutes?: number
          early_grace_minutes: number
          id?: string
          late_grace_minutes: number
          late_minutes?: number
          scheduled_end: string
          scheduled_start: string
          school_id: string
          teacher_id: string
          updated_at?: string
        }
        Update: {
          attendance_date?: string
          attendance_user_id?: string
          clock_in_accuracy_m?: number
          clock_in_at?: string
          clock_in_corrected?: boolean
          clock_in_distance_m?: number
          clock_in_latitude?: number
          clock_in_longitude?: number
          clock_in_radius_m?: number
          clock_out_accuracy_m?: number | null
          clock_out_at?: string | null
          clock_out_corrected?: boolean
          clock_out_distance_m?: number | null
          clock_out_latitude?: number | null
          clock_out_longitude?: number | null
          clock_out_radius_m?: number | null
          created_at?: string
          early_departure_minutes?: number
          early_grace_minutes?: number
          id?: string
          late_grace_minutes?: number
          late_minutes?: number
          scheduled_end?: string
          scheduled_start?: string
          school_id?: string
          teacher_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_attendance_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_attendance_school_teacher_fkey"
            columns: ["school_id", "teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["school_id", "id"]
          },
        ]
      }
      subject_assignments: {
        Row: {
          class_id: string
          id: string
          school_id: string
          subject_id: string
          teacher_id: string | null
        }
        ComputedFields: never
        Insert: {
          class_id: string
          id?: string
          school_id: string
          subject_id: string
          teacher_id?: string | null
        }
        Update: {
          class_id?: string
          id?: string
          school_id?: string
          subject_id?: string
          teacher_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subject_assignments_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subject_assignments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subject_assignments_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subject_assignments_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      subjects: {
        Row: {
          active: boolean
          code: string | null
          grades: string[]
          id: string
          name: string
          school_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code?: string | null
          grades?: string[]
          id?: string
          name: string
          school_id: string
        }
        Update: {
          active?: boolean
          code?: string | null
          grades?: string[]
          id?: string
          name?: string
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subjects_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      teachers: {
        Row: {
          auth_user_id: string | null
          created_at: string
          designation: string | null
          email: string | null
          employment_date: string | null
          employment_type: string | null
          first_name: string
          gender: string | null
          id: string
          last_name: string
          national_id: string | null
          notes: string | null
          phone: string | null
          school_id: string
          staff_role: string | null
          status: string
          subjects: string[]
          teacher_code: string
          tsc_number: string | null
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          created_at?: string
          designation?: string | null
          email?: string | null
          employment_date?: string | null
          employment_type?: string | null
          first_name: string
          gender?: string | null
          id?: string
          last_name: string
          national_id?: string | null
          notes?: string | null
          phone?: string | null
          school_id: string
          staff_role?: string | null
          status?: string
          subjects?: string[]
          teacher_code: string
          tsc_number?: string | null
        }
        Update: {
          auth_user_id?: string | null
          created_at?: string
          designation?: string | null
          email?: string | null
          employment_date?: string | null
          employment_type?: string | null
          first_name?: string
          gender?: string | null
          id?: string
          last_name?: string
          national_id?: string | null
          notes?: string | null
          phone?: string | null
          school_id?: string
          staff_role?: string | null
          status?: string
          subjects?: string[]
          teacher_code?: string
          tsc_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "teachers_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      team_rosters: {
        Row: {
          id: string
          joined_at: string
          learner_id: string
          position: string | null
          school_id: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          joined_at?: string
          learner_id: string
          position?: string | null
          school_id: string
          team_id: string
        }
        Update: {
          id?: string
          joined_at?: string
          learner_id?: string
          position?: string | null
          school_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_rosters_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_rosters_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_rosters_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "sport_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      timetable_slots: {
        Row: {
          block: string | null
          class_id: string
          created_at: string
          day: number
          double_group: string | null
          end_min: number
          id: string
          locked: boolean
          period: number
          room: string | null
          school_id: string
          section: string
          start_min: number
          subject_id: string
          teacher_id: string | null
          timetable_id: string | null
        }
        ComputedFields: never
        Insert: {
          block?: string | null
          class_id: string
          created_at?: string
          day: number
          double_group?: string | null
          end_min: number
          id?: string
          locked?: boolean
          period: number
          room?: string | null
          school_id: string
          section: string
          start_min: number
          subject_id: string
          teacher_id?: string | null
          timetable_id?: string | null
        }
        Update: {
          block?: string | null
          class_id?: string
          created_at?: string
          day?: number
          double_group?: string | null
          end_min?: number
          id?: string
          locked?: boolean
          period?: number
          room?: string | null
          school_id?: string
          section?: string
          start_min?: number
          subject_id?: string
          teacher_id?: string | null
          timetable_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "timetable_slots_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_slots_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_slots_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_slots_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_slots_timetable_id_fkey"
            columns: ["timetable_id"]
            isOneToOne: false
            referencedRelation: "timetables"
            referencedColumns: ["id"]
          },
        ]
      }
      timetables: {
        Row: {
          academic_year: number
          created_at: string
          created_by: string | null
          id: string
          level: string
          name: string
          school_id: string
          settings: NonNullable<Json>
          status: string
          term: number
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          academic_year: number
          created_at?: string
          created_by?: string | null
          id?: string
          level: string
          name?: string
          school_id: string
          settings?: NonNullable<Json>
          status?: string
          term: number
          updated_at?: string
          version?: number
        }
        Update: {
          academic_year?: number
          created_at?: string
          created_by?: string | null
          id?: string
          level?: string
          name?: string
          school_id?: string
          settings?: NonNullable<Json>
          status?: string
          term?: number
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "timetables_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      training_activities: {
        Row: {
          activity: string
          activity_date: string
          created_at: string
          id: string
          notes: string | null
          school_id: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          activity: string
          activity_date: string
          created_at?: string
          id?: string
          notes?: string | null
          school_id: string
          team_id: string
        }
        Update: {
          activity?: string
          activity_date?: string
          created_at?: string
          id?: string
          notes?: string | null
          school_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_activities_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_activities_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "sport_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_participants: {
        Row: {
          assessment_number: string
          attended: boolean
          consent: string
          created_at: string
          grade: string
          id: string
          learner_id: string
          medical_notes: string | null
          payment_status: string
          returned: boolean
          school_id: string
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          assessment_number: string
          attended?: boolean
          consent?: string
          created_at?: string
          grade: string
          id?: string
          learner_id: string
          medical_notes?: string | null
          payment_status?: string
          returned?: boolean
          school_id: string
          trip_id: string
        }
        Update: {
          assessment_number?: string
          attended?: boolean
          consent?: string
          created_at?: string
          grade?: string
          id?: string
          learner_id?: string
          medical_notes?: string | null
          payment_status?: string
          returned?: boolean
          school_id?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_participants_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_participants_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_participants_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_supervisors: {
        Row: {
          created_at: string
          id: string
          school_id: string
          teacher_id: string
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          school_id: string
          teacher_id: string
          trip_id: string
        }
        Update: {
          created_at?: string
          id?: string
          school_id?: string
          teacher_id?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_supervisors_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_supervisors_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_supervisors_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trips: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          budget: number | null
          created_at: string
          created_by: string | null
          destination: string
          emergency_contact: string | null
          emergency_procedures: string | null
          end_date: string | null
          grades: string[]
          id: string
          learning_objectives: string | null
          purpose: string
          risk_checklist: NonNullable<Json>
          school_id: string
          start_date: string | null
          status: string
          title: string
          transport: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          budget?: number | null
          created_at?: string
          created_by?: string | null
          destination: string
          emergency_contact?: string | null
          emergency_procedures?: string | null
          end_date?: string | null
          grades?: string[]
          id?: string
          learning_objectives?: string | null
          purpose: string
          risk_checklist?: NonNullable<Json>
          school_id: string
          start_date?: string | null
          status?: string
          title: string
          transport?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          budget?: number | null
          created_at?: string
          created_by?: string | null
          destination?: string
          emergency_contact?: string | null
          emergency_procedures?: string | null
          end_date?: string | null
          grades?: string[]
          id?: string
          learning_objectives?: string | null
          purpose?: string
          risk_checklist?: NonNullable<Json>
          school_id?: string
          start_date?: string | null
          status?: string
          title?: string
          transport?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trips_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          school_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          school_id?: string | null
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          school_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_system_school_report: {
  Args: { _school: string };
  Returns: Json;
};
      acknowledge_school_decision: {
        Args: { _application: string }
        Returns: undefined
      }
      ai_add_topup: {
        Args: {
          _amount: number
          _lesson_plans: number
          _note: string
          _schemes: number
          _subscription: string
          _uploads: number
        }
        Returns: undefined
      }
      ai_consume: {
        Args: { _detail: string; _kind: string; _school: string; _user: string }
        Returns: Json
      }
      ai_refund: { Args: { _usage: string }; Returns: undefined }
      assessment_class_metrics: {
        Args: { _assessment: string }
        Returns: {
          ae: number
          be: number
          ee: number
          me: number
          missing: number
          recorded: number
        }[]
      }
      assign_ai_package: {
        Args: {
          _expires: string
          _package: string
          _school: string
          _starts: string
          _term: number
          _with_invoice: boolean
          _year: number
        }
        Returns: string
      }
      billing_quote_internal: { Args: { _school: string }; Returns: Json }
      can_manage_school: {
        Args: { _school: string; _uid: string }
        Returns: boolean
      }
      can_view_billing: {
        Args: { _school: string; _uid: string }
        Returns: boolean
      }
      can_write_progress: {
        Args: {
          _class: string
          _kind: string
          _school: string
          _subject: string
          _uid: string
        }
        Returns: boolean
      }
      clock_in_staff_attendance: {
        Args: {
          _accuracy_m: number
          _latitude: number
          _longitude: number
          _school: string
        }
        Returns: {
          attendance_date: string
          attendance_user_id: string
          clock_in_accuracy_m: number
          clock_in_at: string
          clock_in_corrected: boolean
          clock_in_distance_m: number
          clock_in_latitude: number
          clock_in_longitude: number
          clock_in_radius_m: number
          clock_out_accuracy_m: number | null
          clock_out_at: string | null
          clock_out_corrected: boolean
          clock_out_distance_m: number | null
          clock_out_latitude: number | null
          clock_out_longitude: number | null
          clock_out_radius_m: number | null
          created_at: string
          early_departure_minutes: number
          early_grace_minutes: number
          id: string
          late_grace_minutes: number
          late_minutes: number
          scheduled_end: string
          scheduled_start: string
          school_id: string
          teacher_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "staff_attendance"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      clock_out_staff_attendance: {
        Args: {
          _accuracy_m: number
          _attendance: string
          _latitude: number
          _longitude: number
        }
        Returns: {
          attendance_date: string
          attendance_user_id: string
          clock_in_accuracy_m: number
          clock_in_at: string
          clock_in_corrected: boolean
          clock_in_distance_m: number
          clock_in_latitude: number
          clock_in_longitude: number
          clock_in_radius_m: number
          clock_out_accuracy_m: number | null
          clock_out_at: string | null
          clock_out_corrected: boolean
          clock_out_distance_m: number | null
          clock_out_latitude: number | null
          clock_out_longitude: number | null
          clock_out_radius_m: number | null
          created_at: string
          early_departure_minutes: number
          early_grace_minutes: number
          id: string
          late_grace_minutes: number
          late_minutes: number
          scheduled_end: string
          scheduled_start: string
          school_id: string
          teacher_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "staff_attendance"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_school_invoice: {
        Args: {
          _due_on: string
          _notes: string
          _period_end: string
          _period_label: string
          _period_start: string
          _school: string
        }
        Returns: {
          created_at: string
          created_by: string | null
          discount_amount: number
          discount_percent: number
          due_on: string | null
          id: string
          invoice_no: string
          learner_rate: number
          learners: number
          notes: string
          package_name: string | null
          period_end: string | null
          period_label: string
          period_start: string | null
          plan: string
          school_id: string
          status: string
          subtotal: number
          teacher_rate: number
          teachers: number
          total: number
        }
        SetofOptions: {
          from: "*"
          to: "school_invoices"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      is_linked_learner: {
        Args: { _learner: string; _uid: string }
        Returns: boolean
      }
      is_linked_parent: {
        Args: { _learner: string; _uid: string }
        Returns: boolean
      }
      is_school_member: {
        Args: { _school: string; _uid: string }
        Returns: boolean
      }
      is_school_staff: {
        Args: { _school: string; _uid: string }
        Returns: boolean
      }
      is_staff_attendance_eligible: {
        Args: { _school: string; _uid: string }
        Returns: boolean
      }
      is_staff_attendance_manager: {
        Args: { _school: string; _uid: string }
        Returns: boolean
      }
      is_system_admin: { Args: { _uid: string }; Returns: boolean }
      learner_my_learner_with_photo: {
        Args: Record<PropertyKey, never>
        Returns: {
          assessment_number: string
          first_name: string
          gender: string
          grade: string
          id: string
          last_name: string
          passport_photo_path: string | null
          school_id: string
          status: string
          stream: string
        }[]
      }
      learner_my_learner: {
        Args: Record<PropertyKey, never>
        Returns: {
          assessment_number: string
          first_name: string
          gender: string
          grade: string
          id: string
          last_name: string
          school_id: string
          status: string
          stream: string
        }[]
      }
      link_teacher_account: {
        Args: { _school: string; _teacher: string; _user: string }
        Returns: undefined
      }
      log_parent_access: {
        Args: {
          _action: string
          _entity: string
          _entity_id?: string
          _school: string
        }
        Returns: undefined
      }
      my_school_billing_quote: { Args: { _school: string }; Returns: Json }
      next_school_platform_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      norm_stream: { Args: { _s: string }; Returns: string }
      parent_absence_notifications: {
        Args: { _learner: string }
        Returns: {
          channel: string
          date: string
          id: string
          sent_at: string
        }[]
      }
      parent_attendance_summary: {
        Args: { _from?: string; _learner: string; _to?: string }
        Returns: {
          days: number
          status: Database["public"]["Enums"]["attendance_status"]
        }[]
      }
      parent_career_summary: {
        Args: { _learner: string }
        Returns: {
          body: string
          category: string
          created_at: string
          kind: string
          term_label: string
        }[]
      }
      parent_learners_with_photo: {
        Args: Record<PropertyKey, never>
        Returns: {
          assessment_number: string
          first_name: string
          gender: string
          grade: string
          id: string
          last_name: string
          passport_photo_path: string | null
          relationship: string
          school_id: string
          status: string
          stream: string
        }[]
      }
      parent_learners: {
        Args: Record<PropertyKey, never>
        Returns: {
          assessment_number: string
          first_name: string
          gender: string
          grade: string
          id: string
          last_name: string
          relationship: string
          school_id: string
          status: string
          stream: string
        }[]
      }
      parent_report_cards: {
        Args: { _learner: string }
        Returns: {
          approved_at: string
          head_comment: string
          id: string
          learner_id: string
          teacher_comment: string
          term_id: string
        }[]
      }
      parent_upcoming_events: {
        Args: { _learner: string }
        Returns: {
          detail: string
          end_date: string
          event_date: string
          kind: string
          title: string
          venue: string
        }[]
      }
      request_staff_attendance_correction: {
        Args: {
          _attendance: string
          _reason: string
          _requested_clock_in_at: string
          _requested_clock_out_at: string
        }
        Returns: {
          attendance_id: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          id: string
          original_clock_in_at: string
          original_clock_in_corrected: boolean
          original_clock_out_at: string | null
          original_clock_out_corrected: boolean
          original_early_departure_minutes: number
          original_late_minutes: number
          reason: string
          requested_by: string
          requested_clock_in_at: string
          requested_clock_out_at: string | null
          school_id: string
          status: string
        }
        SetofOptions: {
          from: "*"
          to: "attendance_correction_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      resubmit_school_application: {
        Args: { _application: string; _details: Json; _school: Json }
        Returns: string
      }
      review_school_application: {
        Args: { _action: string; _application: string; _reason: string }
        Returns: {
          applicant_id: string
          applicant_seen_at: string | null
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          details: NonNullable<Json>
          id: string
          original: Json | null
          resubmitted_at: string | null
          school_id: string
          status: string
          submitted_at: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "school_applications"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_staff_attendance_correction: {
        Args: { _approve: boolean; _decision_reason: string; _request: string }
        Returns: {
          attendance_id: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          id: string
          original_clock_in_at: string
          original_clock_in_corrected: boolean
          original_clock_out_at: string | null
          original_clock_out_corrected: boolean
          original_early_departure_minutes: number
          original_late_minutes: number
          reason: string
          requested_by: string
          requested_clock_in_at: string
          requested_clock_out_at: string | null
          school_id: string
          status: string
        }
        SetofOptions: {
          from: "*"
          to: "attendance_correction_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_school_attendance_settings: {
        Args: {
          _correction_window_days: number
          _early_grace_minutes: number
          _enabled: boolean
          _late_grace_minutes: number
          _latitude: number
          _longitude: number
          _max_accuracy_m: number
          _radius_m: number
          _reporting_end: string
          _reporting_start: string
          _school: string
        }
        Returns: {
          correction_window_days: number
          created_at: string
          created_by: string | null
          early_grace_minutes: number
          enabled: boolean
          late_grace_minutes: number
          latitude: number
          longitude: number
          max_accuracy_m: number
          radius_m: number
          reporting_end: string
          reporting_start: string
          school_id: string
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "school_attendance_settings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      school_application_details: { Args: { _d: Json }; Returns: Json }
      school_billing_blocked: { Args: { _school: string }; Returns: boolean }
      school_billing_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          learners: number
          school_id: string
          teachers: number
        }[]
      }
      staff_attendance_distance_m: {
        Args: {
          _latitude: number
          _longitude: number
          _school_latitude: number
          _school_longitude: number
        }
        Returns: number
      }
      submit_school_application: {
        Args: { _details: Json; _school: Json }
        Returns: string
      }
      update_my_staff_profile: {
        Args: {
          _gender: string
          _national_id: string
          _phone: string
          _teacher: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role:
        | "system_admin"
        | "school_admin"
        | "headteacher"
        | "deputy_headteacher"
        | "teacher"
        | "class_teacher"
        | "sports_coordinator"
        | "career_teacher"
        | "librarian"
        | "parent"
        | "learner"
        | "competition_official"
      attendance_status: "present" | "absent" | "late" | "authorized"
      school_status: "pending" | "active" | "suspended" | "archived"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "system_admin",
        "school_admin",
        "headteacher",
        "deputy_headteacher",
        "teacher",
        "class_teacher",
        "sports_coordinator",
        "career_teacher",
        "librarian",
        "parent",
        "learner",
        "competition_official",
      ],
      attendance_status: ["present", "absent", "late", "authorized"],
      school_status: ["pending", "active", "suspended", "archived"],
    },
  },
} as const
