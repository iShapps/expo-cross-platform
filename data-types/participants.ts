/**
 * The people a worker supports (shown as the organisation's term, e.g.
 * "Clients"). Only while the worker is on their support team.
 */

export interface ApiEnvelope<T> {
  status: boolean;
  message: string;
  data: T;
}

/** POST hcp/participants: one row. */
export interface ParticipantCard {
  id: number;
  name: string;
  preferred_name: string | null;
  photo_url: string | null;
  /** YYYY-MM-DD */
  date_of_birth: string | null;
  key_worker: boolean;
}

/** Ordered critical, important, info. */
export type ParticipantAlertSeverity = "critical" | "important" | "info" | string;

export interface ParticipantAlert {
  severity: ParticipantAlertSeverity;
  category: string | null;
  title: string;
  details: string | null;
}

export interface ParticipantGoal {
  id: number;
  domain: string | null;
  statement: string;
}

export interface SupportPlanTable {
  label: string;
  head: string[];
  rows: string[][];
}

/** One section of the support plan's workers' copy. */
export interface SupportPlanSection {
  title: string;
  /** [label, value] pairs. */
  rows: [string, string][];
  tables: SupportPlanTable[];
}

/** POST hcp/participants/{id} */
export interface ParticipantDetail extends ParticipantCard {
  gender: string | null;
  address: string | null;
  site: { id: number; name: string } | null;
  preferred_language: string | null;
  interpreter_required: boolean;
  communication_needs: string | null;
  alerts: ParticipantAlert[];
  goals: ParticipantGoal[];
  support_plan: SupportPlanSection[];
}

export interface WorkerNoteAnswer {
  key?: string;
  prompt?: string;
  answer: string;
}

export interface WorkerNoteGoal {
  goal_id: number;
  statement: string;
  worked_on: boolean;
  comment?: string;
}

export interface WorkerNoteIncident {
  happened: boolean;
  at?: string | null;
  what?: string;
  injuries?: string;
  actions?: string;
}

/** POST hcp/participants/{id}/notes: the worker's own note on one shift. */
/** A shift of the worker's with the person that can take a note now (POST hcp/participants/{id}/note-shifts). */
export interface NoteShift {
  shift_id: number;
  shift: string;
  /** Shift-local wall clock ("2026-11-24 07:00:00"). */
  shift_start: string | null;
  shift_end: string | null;
  state: "running" | "completed";
  note_status: "none" | "draft" | "submitted";
}

export interface ParticipantWorkerNote {
  id: number;
  shift_id: number;
  /** Shift reference, e.g. "SH1234". */
  shift: string | null;
  /** Shift-local wall clock ("YYYY-MM-DD HH:mm:ss"): shown as-is. */
  shift_start: string | null;
  shift_end: string | null;
  status: "draft" | "submitted" | string;
  answers: WorkerNoteAnswer[];
  goals: WorkerNoteGoal[];
  incident: WorkerNoteIncident | null;
  person_safe: boolean | null;
  submitted_at: string | null;
  edited_at: string | null;
}

export interface ParticipantNotesPage {
  notes: ParticipantWorkerNote[];
  current_page: number;
  last_page: number;
}
