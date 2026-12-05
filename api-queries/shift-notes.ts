import { postResource } from "@/api-actions/mutations";
import type {
  ISaveShiftNotePayload,
  ISaveShiftNoteResponse,
  IShiftNotesResponse,
} from "@/data-types/shift-notes";

/** POST shift/notes {shift_id}: the notes screen for one of the worker's shifts. */
export async function postShiftNotes(
  shift_id: number,
): Promise<IShiftNotesResponse> {
  return postResource<{ shift_id: number }, IShiftNotesResponse>(
    "/shift/notes",
    { shift_id },
  );
}

/** POST shift/notes/save: a draft (submit false) or the finished note (submit true). */
export async function postSaveShiftNote(
  payload: ISaveShiftNotePayload,
): Promise<ISaveShiftNoteResponse> {
  return postResource<ISaveShiftNotePayload, ISaveShiftNoteResponse>(
    "/shift/notes/save",
    payload,
  );
}
