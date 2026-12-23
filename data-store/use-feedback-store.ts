import type { IFeedbackSurvey } from "@/data-types/feedback";
import { create } from "zustand";

/**
 * The Home survey, once per app session (in memory only: a fresh launch asks
 * the server again, which decides whether a survey is still due).
 *
 * idle → loading → waiting (delay_seconds) → visible → closed.
 * `key` is the organisation + user it was fetched for, so switching either
 * starts over.
 */
export type HomeSurveyPhase = "idle" | "loading" | "waiting" | "visible" | "closed";

interface FeedbackSessionState {
  key: string | null;
  phase: HomeSurveyPhase;
  survey: IFeedbackSurvey | null;
  /** When the card may appear (ms since epoch). */
  showAt: number;
  reset: (key: string) => void;
  set: (patch: Partial<Omit<FeedbackSessionState, "reset" | "set">>) => void;
}

export const useFeedbackStore = create<FeedbackSessionState>((set) => ({
  key: null,
  phase: "idle",
  survey: null,
  showAt: 0,
  reset: (key) => set({ key, phase: "idle", survey: null, showAt: 0 }),
  set: (patch) => set(patch),
}));
