import { ApiMutationError } from "@/api-actions/mutations";
import {
  postFeedbackSurveyEvent,
  postFeedbackSurveys,
} from "@/api-queries/feedback";
import { useProfileData } from "@/data-store/use-account-store";
import { useFeedbackStore } from "@/data-store/use-feedback-store";
import { useTenantStore } from "@/data-store/use-tenant-store";
import type {
  FeedbackAnswer,
  FeedbackEvent,
  IFeedbackAppContext,
  IFeedbackQuestion,
} from "@/data-types/feedback";
import * as Application from "expo-application";
import { useCallback, useEffect } from "react";
import { Platform } from "react-native";

/** The app's version and platform, sent with answers and Send feedback. */
export function feedbackAppContext(): IFeedbackAppContext {
  const version = Application.nativeApplicationVersion;
  return {
    app_version: version ? version.slice(0, 20) : undefined,
    platform: Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : undefined,
  };
}

/** A 422's field errors (`{"answers.q1": ["…"], "message": ["…"]}`) as one message per field. */
export function fieldErrorsFrom(error: unknown): Record<string, string> {
  if (!(error instanceof ApiMutationError) || error.statusCode !== 422) return {};
  const details = error.details;
  if (typeof details !== "object" || details === null) return {};
  const errors = (details as { errors?: unknown }).errors;
  if (typeof errors !== "object" || errors === null) return {};

  const out: Record<string, string> = {};
  Object.entries(errors as Record<string, unknown>).forEach(([field, value]) => {
    const first = Array.isArray(value) ? value[0] : value;
    if (typeof first === "string" && first.trim()) out[field] = first;
  });
  return out;
}

/** Whether a question has an answer worth sending. */
export function hasAnswer(question: IFeedbackQuestion, value: FeedbackAnswer | undefined): boolean {
  if (value === undefined || value === null) return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "string") return value.trim().length > 0;
  return question.type !== "text";
}

/** Best effort: a survey event never gets in the worker's way. */
export function recordSurveyEvent(surveyId: number, event: FeedbackEvent) {
  postFeedbackSurveyEvent(surveyId, event).catch(() => undefined);
}

/**
 * The survey to show on Home, at most one per app session. Fetched once after
 * Home loads; it appears `delay_seconds` later, only while Home is on screen,
 * and `shown` is recorded when it does. Any failure just means no survey.
 */
export function useHomeSurvey(isFocused: boolean) {
  const userId = useProfileData((state) => state.userDetails?.id);
  const hasHcp = useProfileData((state) => !!state.userDetails?.hcp?.id);
  const tenantId = useTenantStore((state) => state.tenant?.tenantId);
  const sessionKey = userId && hasHcp ? `${tenantId ?? ""}:${userId}` : null;

  const key = useFeedbackStore((state) => state.key);
  const phase = useFeedbackStore((state) => state.phase);
  const survey = useFeedbackStore((state) => state.survey);
  const showAt = useFeedbackStore((state) => state.showAt);

  // Fetch once per session (and again only for another user or organisation).
  useEffect(() => {
    if (!sessionKey) return;
    const store = useFeedbackStore.getState();
    if (store.key !== sessionKey) store.reset(sessionKey);
    if (useFeedbackStore.getState().phase !== "idle") return;

    useFeedbackStore.getState().set({ phase: "loading" });
    postFeedbackSurveys()
      .then((response) => {
        if (useFeedbackStore.getState().key !== sessionKey) return;
        const first = response.status
          ? (response.data?.surveys ?? []).find((s) => (s.questions ?? []).length > 0)
          : undefined;
        useFeedbackStore.getState().set(
          first
            ? {
                phase: "waiting",
                survey: first,
                showAt: Date.now() + Math.max(0, first.delay_seconds ?? 0) * 1000,
              }
            : { phase: "closed" },
        );
      })
      .catch(() => {
        if (useFeedbackStore.getState().key === sessionKey) {
          useFeedbackStore.getState().set({ phase: "closed" });
        }
      });
  }, [sessionKey]);

  // Reveal after the delay, but only while Home is the screen in front.
  useEffect(() => {
    if (phase !== "waiting" || !isFocused || !survey || key !== sessionKey) return;
    const timer = setTimeout(() => {
      const state = useFeedbackStore.getState();
      if (state.phase !== "waiting" || state.survey?.id !== survey.id) return;
      state.set({ phase: "visible" });
      recordSurveyEvent(survey.id, "shown");
    }, Math.max(0, showAt - Date.now()));
    return () => clearTimeout(timer);
  }, [phase, isFocused, survey, showAt, key, sessionKey]);

  /** Hide the card for the rest of the session, recording Not now / ✕ when given. */
  const close = useCallback((event?: Extract<FeedbackEvent, "snooze" | "dismiss">) => {
    const state = useFeedbackStore.getState();
    if (event && state.survey) recordSurveyEvent(state.survey.id, event);
    state.set({ phase: "closed" });
  }, []);

  return {
    survey: phase === "visible" && key === sessionKey ? survey : null,
    close,
  };
}
