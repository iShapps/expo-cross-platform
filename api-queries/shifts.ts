import { postResource } from "@/api-actions/mutations";
import { IShiftDetailResponse } from "@/data-types/shifts";

export async function postShiftDetails(
  id: string,
): Promise<IShiftDetailResponse> {
  return postResource<{ shift_id: string }, IShiftDetailResponse>(
    "/shift/details",
    {
      shift_id: id,
    },
  );
}

/** The worker opened this shift from its notification (once; utils/shift-opened.ts). */
export async function postShiftOpened(
  id: number,
): Promise<{ status: boolean; message?: string }> {
  return postResource<{ shift_id: number }, { status: boolean; message?: string }>(
    "/shift/opened",
    { shift_id: id },
  );
}
