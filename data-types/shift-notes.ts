/**
 * Participant notes on a shift (backend ShiftNoteService; docs/shift-notes-design.md).
 * New, not part of the v2 contract: `shift/notes` and `shift/notes/save`.
 */

export type ShiftNoteStatus = "none" | "draft" | "submitted";

/** off: no notes at all; optional / required: "required" only means the office is asked at approval. */
export type ShiftNotesMode = "off" | "optional" | "required";

/** A person on a shift, as the shift payload's `participants` key sends it. */
export interface IShiftParticipant {
  id: number;
  name: string;
  preferred_name?: string | null;
  /** Only while the worker is on the person's support team. */
  photo_url?: string | null;
  /** YYYY-MM-DD, only while on the team. */
  date_of_birth?: string | null;
  attendance?: string | null;
  on_team?: boolean;
  key_worker?: boolean;
  /** The worker's own note; null when notes are switched off. */
  note_status?: ShiftNoteStatus | null;
}

export interface IShiftNotePrompt {
  key: string;
  text: string;
}

export interface IShiftNoteGoal {
  id: number;
  domain?: string | null;
  statement: string;
}

export interface IShiftNoteAnswer {
  key: string;
  prompt: string;
  answer: string;
}

export interface IShiftNoteGoalAnswer {
  goal_id: number;
  statement?: string;
  worked_on: boolean;
  comment?: string | null;
}

export interface IShiftNoteIncident {
  happened: boolean;
  at?: string | null;
  what?: string | null;
  injuries?: string | null;
  actions?: string | null;
}

export interface IShiftNote {
  id: number;
  status: "draft" | "submitted";
  author?: string | null;
  answers: IShiftNoteAnswer[];
  goals: IShiftNoteGoalAnswer[];
  incident: IShiftNoteIncident | null;
  person_safe: boolean | null;
  submitted_at?: string | null;
  edited_at?: string | null;
  updated_at?: string | null;
}

export interface IShiftNotesPerson {
  id: number;
  name: string;
  preferred_name?: string | null;
  photo_url?: string | null;
  date_of_birth?: string | null;
  attendance?: string | null;
  on_team: boolean;
  can_write: boolean;
  /** Why the worker can't write for this person (e.g. not on their support team). */
  reason?: string | null;
  goals: IShiftNoteGoal[];
  note: IShiftNote | null;
  note_status: ShiftNoteStatus;
}

export interface IShiftNotesData {
  mode: ShiftNotesMode;
  prompts: IShiftNotePrompt[];
  min_length: number;
  can_write: boolean;
  locked_reason: string | null;
  participants: IShiftNotesPerson[];
}

export interface IShiftNotesResponse {
  status: boolean;
  message: string;
  data?: IShiftNotesData | null;
}

export interface ISaveShiftNotePayload {
  shift_id: number;
  client_id: number;
  submit: boolean;
  answers: Record<string, string>;
  goals: { goal_id: number; worked_on: boolean; comment?: string | null }[];
  incident: IShiftNoteIncident | null;
  person_safe: boolean | null;
}

export interface ISaveShiftNoteResponse {
  status: boolean;
  message: string;
  data?: { note_id: number; note_status: "draft" | "submitted" } | null;
}
