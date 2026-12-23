import { postResource } from "@/api-actions/mutations";
import type {
  FeedbackAnswers,
  FeedbackEvent,
  IFeedbackAppContext,
  IFeedbackResponse,
  IFeedbackSurveysResponse,
  ISendFeedbackPayload,
} from "@/data-types/feedback";

/** POST hcp/feedback/surveys: the surveys to ask on Home (the server already picks them). */
export async function postFeedbackSurveys(): Promise<IFeedbackSurveysResponse> {
  return postResource<Record<string, never>, IFeedbackSurveysResponse>(
    "/hcp/feedback/surveys",
    {},
  );
}

/** POST hcp/feedback/surveys/{id}/event: shown (once), snooze (Not now) or dismiss (✕). */
export async function postFeedbackSurveyEvent(
  surveyId: number,
  event: FeedbackEvent,
): Promise<IFeedbackResponse> {
  return postResource<{ event: FeedbackEvent }, IFeedbackResponse>(
    `/hcp/feedback/surveys/${surveyId}/event`,
    { event },
  );
}

/** POST hcp/feedback/surveys/{id}/respond: the answers, keyed by question id. */
export async function postFeedbackSurveyResponse(
  surveyId: number,
  answers: FeedbackAnswers,
  context: IFeedbackAppContext,
): Promise<IFeedbackResponse> {
  return postResource<
    { answers: FeedbackAnswers } & IFeedbackAppContext,
    IFeedbackResponse
  >(`/hcp/feedback/surveys/${surveyId}/respond`, { answers, ...context });
}

/** POST hcp/feedback/send: Send feedback (idea, problem, praise or question). */
export async function postSendFeedback(
  payload: ISendFeedbackPayload,
): Promise<IFeedbackResponse> {
  return postResource<ISendFeedbackPayload, IFeedbackResponse>(
    "/hcp/feedback/send",
    payload,
  );
}
