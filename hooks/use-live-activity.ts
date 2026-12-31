import { IShift } from "@/data-types/shifts";
import { buildVariants } from "@/utils/live-activity-variants";
import { useCallback, useEffect, useRef } from "react";
import {
  startLiveActivity,
  stopLiveActivity,
  updateLiveActivity,
} from "voltra/client";

const activeActivities = new Map<string, string>();

// A forced or voluntary sign-out while on shift leaves this screen's own
// `stop()` unreachable (its unmount effect only clears the update interval,
// not the activity itself) — the native widget would otherwise keep
// counting down a shift the signed-out user can no longer see. Call this
// from the sign-out path to end whatever's still running.
export async function stopAllLiveActivities(): Promise<void> {
  const entries = Array.from(activeActivities.entries());
  activeActivities.clear();

  await Promise.all(
    entries.map(async ([, activityId]) => {
      try {
        await stopLiveActivity(activityId, { dismissalPolicy: { after: 0 } });
      } catch (err) {
        console.warn("Failed to stop live activity:", err);
      }
    }),
  );
}

export function useLiveActivity() {
  const activityIdRef = useRef<string | null>(null);
  const currentShiftIdRef = useRef<string | null>(null);
  const updateIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isStartingRef = useRef<boolean>(false);

  const stopRef = useRef<() => Promise<void>>(async () => {});

  const stop = useCallback(async () => {
    if (updateIntervalRef.current) {
      clearInterval(updateIntervalRef.current);
      updateIntervalRef.current = null;
    }

    const activityId = activityIdRef.current;

    if (activityId) {
      try {
        await stopLiveActivity(activityId, {
          dismissalPolicy: { after: 2 },
        });
        console.log("Live activity stopped:", activityId);
      } catch (err) {
        console.warn("Failed to stop live activity:", err);
      }
    }

    if (currentShiftIdRef.current) {
      activeActivities.delete(currentShiftIdRef.current);
    }

    activityIdRef.current = null;
    currentShiftIdRef.current = null;
    isStartingRef.current = false;
  }, []);

  useEffect(() => {
    stopRef.current = stop;
  }, [stop]);

  useEffect(() => {
    return () => {
      if (updateIntervalRef.current) {
        clearInterval(updateIntervalRef.current);
        updateIntervalRef.current = null;
      }
    };
  }, []);

  const start = useCallback(
    async (shift: IShift) => {
      if (!shift?.id) {
        console.warn("No valid shift provided");
        return;
      }

      const shiftId = shift.id.toString();

      if (isStartingRef.current) {
        console.log("Already starting a live activity");
        return;
      }

      const existingActivityId = activeActivities.get(shiftId);
      if (existingActivityId) {
        console.log("Live activity already exists for this shift:", shiftId);
        activityIdRef.current = existingActivityId;
        currentShiftIdRef.current = shiftId;
        return;
      }

      if (activityIdRef.current && currentShiftIdRef.current === shiftId) {
        console.log("Live activity already running for this shift");
        return;
      }

      if (activityIdRef.current && currentShiftIdRef.current !== shiftId) {
        console.log("Stopping previous live activity");
        await stop();
      }

      isStartingRef.current = true;

      try {
        const now = new Date();
        const shiftEnd = new Date(shift.end_time);

        if (now.getTime() >= shiftEnd.getTime()) {
          console.log("Shift already ended, not starting live activity");
          isStartingRef.current = false;
          return;
        }

        console.log("Starting new live activity for shift:", shiftId);
        const activityId = await startLiveActivity(buildVariants(shift, now));

        activityIdRef.current = activityId;
        currentShiftIdRef.current = shiftId;
        activeActivities.set(shiftId, activityId);

        updateIntervalRef.current = setInterval(async () => {
          const tick = new Date();
          const id = activityIdRef.current;

          if (!id) {
            clearInterval(updateIntervalRef.current!);
            updateIntervalRef.current = null;
            return;
          }

          if (tick.getTime() >= shiftEnd.getTime()) {
            console.log("Shift ended, stopping live activity");
            await stopRef.current();
            return;
          }

          try {
            await updateLiveActivity(id, buildVariants(shift, tick));
          } catch (err) {
            console.warn("updateLiveActivity failed:", err);
          }
        }, 1000);

        isStartingRef.current = false;
      } catch (err) {
        console.error("Failed to start live activity:", err);
        isStartingRef.current = false;

        if (currentShiftIdRef.current) {
          activeActivities.delete(currentShiftIdRef.current);
        }
        activityIdRef.current = null;
        currentShiftIdRef.current = null;

        throw err;
      }
    },
    [stop],
  );

  return {
    start,
    stop,
    isActive: () => activityIdRef.current !== null,
  };
}
