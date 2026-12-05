import type { Tone } from "@/constants/design";
import type { IShift } from "@/data-types/shifts";
import type {
  IShiftParticipant,
  ShiftNoteStatus,
} from "@/data-types/shift-notes";

export const shiftNotesQueryKey = (shiftId: number | string) =>
  ["shift-notes", String(shiftId)] as const;

/** The shift payload's `participants` key (new, additive; [] on facility shifts and older servers). */
export function shiftParticipants(shift?: IShift | null): IShiftParticipant[] {
  const list = (shift as (IShift & { participants?: unknown }) | null | undefined)
    ?.participants;
  return Array.isArray(list) ? (list as IShiftParticipant[]) : [];
}

/**
 * Notes are on for this shift when it has people and the server sent a note
 * status for them (null when the organisation has notes switched off).
 */
export function shiftHasNotes(shift?: IShift | null): boolean {
  return shiftParticipants(shift).some(
    (p) => p.note_status !== null && p.note_status !== undefined,
  );
}

/**
 * People on the shift the worker still owes a note: attending, on their team,
 * not yet submitted.
 */
export function peopleNeedingNotes(shift?: IShift | null): IShiftParticipant[] {
  return shiftParticipants(shift).filter(
    (p) =>
      p.note_status != null &&
      p.note_status !== "submitted" &&
      p.on_team !== false &&
      (p.attendance == null || p.attendance === "attending"),
  );
}

export function noteStatusChip(status?: ShiftNoteStatus | null): {
  label: string;
  tone: Tone;
} {
  switch (status) {
    case "submitted":
      return { label: "Submitted", tone: "success" };
    case "draft":
      return { label: "Draft", tone: "warning" };
    default:
      return { label: "No note", tone: "neutral" };
  }
}

/** YYYY-MM-DD → "4 Mar 1987" (a calendar date: no time zone shift). */
export function formatDob(value?: string | null): string | null {
  if (!value) return null;
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return value;
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const month = months[Number(match[2]) - 1];
  return month ? `${Number(match[3])} ${month} ${match[1]}` : value;
}

/** The fallback reason when only the shift payload is known. */
export const NOT_ON_TEAM_REASON =
  "You can write notes for this person once you're on their support team. Please contact the office.";
