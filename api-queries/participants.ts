import { postResource } from "@/api-actions/mutations";
import type {
  ApiEnvelope,
  NoteShift,
  ParticipantCard,
  ParticipantDetail,
  ParticipantNotesPage,
} from "@/data-types/participants";

/**
 * Business failures come back as HTTP 200 {status:false, message}: throw
 * them so screens show the message like any other error.
 */
export class ParticipantsQueryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ParticipantsQueryError";
  }
}

const unwrap = <T>(res: ApiEnvelope<T>, fallback: string): T => {
  if (!res?.status) {
    throw new ParticipantsQueryError(res?.message || fallback);
  }
  return res.data;
};

/** The people this worker supports (key workers first). */
export async function getParticipants(): Promise<ParticipantCard[]> {
  const res = await postResource<{}, ApiEnvelope<ParticipantCard[]>>(
    "/hcp/participants",
    {},
  );
  return unwrap(res, "Couldn't load the list. Please try again.") ?? [];
}

export async function getParticipant(id: number | string): Promise<ParticipantDetail> {
  const res = await postResource<{}, ApiEnvelope<ParticipantDetail>>(
    `/hcp/participants/${id}`,
    {},
  );
  return unwrap(res, "Couldn't load this person. Please try again.");
}

/** The worker's shifts with the person that can take a note now: running or completed, not yet approved. */
export async function getNoteShifts(id: number | string): Promise<NoteShift[]> {
  const res = await postResource<{}, ApiEnvelope<NoteShift[]>>(
    `/hcp/participants/${id}/note-shifts`,
    {},
  );
  return unwrap(res, "Couldn't load your shifts. Please try again.") ?? [];
}

/** This worker's own notes on the person, newest shift first (20 a page). */
export async function getParticipantNotes(
  id: number | string,
  page = 1,
): Promise<ParticipantNotesPage> {
  const res = await postResource<{ page: number }, ApiEnvelope<ParticipantNotesPage>>(
    `/hcp/participants/${id}/notes`,
    { page },
  );
  return unwrap(res, "Couldn't load your notes. Please try again.");
}
