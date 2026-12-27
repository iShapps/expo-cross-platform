import AsyncStorage from "@react-native-async-storage/async-storage";

import { postShiftOpened } from "@/api-queries/shifts";
import { useTenantStore } from "@/data-store/use-tenant-store";
import { warn } from "@/utils/logger";

/**
 * The office's live broadcast feed: tell iShapps, once, that this worker opened a shift from its notification.
 * Remembered on the phone per organisation, so closing and reopening the shift (or tapping the notification again)
 * never reports it twice; the server counts it once anyway. Only kept after the server said ok, so a failed report is
 * tried again the next time it's opened from the notification.
 */
const KEY = "shift-opened-reported";
const KEEP = 300;

type Reported = Record<string, number[]>;

let inFlight = new Set<string>();

export async function reportShiftOpenedOnce(shiftId: string | number): Promise<void> {
  const tenantId = useTenantStore.getState().tenant?.tenantId;
  const id = Number(shiftId);
  if (!tenantId || !Number.isFinite(id)) return;

  const flight = `${tenantId}:${id}`;
  if (inFlight.has(flight)) return;
  inFlight.add(flight);

  try {
    const reported: Reported = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "{}");
    const mine = reported[tenantId] ?? [];
    if (mine.includes(id)) return;

    const res = await postShiftOpened(id);
    if (!res?.status) return;

    reported[tenantId] = [...mine, id].slice(-KEEP);
    await AsyncStorage.setItem(KEY, JSON.stringify(reported));
  } catch (e) {
    warn("Couldn't report the shift as opened", e);
  } finally {
    inFlight.delete(flight);
  }
}
