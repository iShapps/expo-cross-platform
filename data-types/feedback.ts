/**
 * Feedback: iShapps' short surveys on Home and Send feedback
 * (backend Mobile\FeedbackController; docs/feedback-design.md § API).
 */

export type FeedbackQuestionType =
  | "rating"
  | "effort"
  | "nps"
  | "thumbs"
  | "choice"
  | "text";

export interface IFeedbackQuestion {
  id: string;
  type: FeedbackQuestionType;
  prompt: string;
  options?: string[] | null;
  multiple?: boolean | null;
  required?: boolean | null;
  low_label?: string | null;
  high_label?: string | null;
}

export interface IFeedbackSurvey {
  id: number;
  key: string;
  questions: IFeedbackQuestion[];
  trigger: "general" | "moment" | "page";
  trigger_value: string | null;
  delay_seconds: number | null;
  anonymous: boolean;
  thank_you: string | null;
}

/** rating/effort 1–5, nps 0–10, thumbs 1/0, choice a string (or strings when `multiple`), text a string. */
export type FeedbackAnswer = number | string | string[];

export type FeedbackAnswers = Record<string, FeedbackAnswer>;

export type FeedbackEvent = "shown" | "snooze" | "dismiss";

export type FeedbackKind = "idea" | "problem" | "praise" | "question";

/** Sent with an answer or Send feedback so the team knows which app it came from. */
export interface IFeedbackAppContext {
  app_version?: string;
  platform?: string;
}

export interface IFeedbackSurveysResponse {
  status: boolean;
  message: string;
  data?: { surveys: IFeedbackSurvey[] } | null;
}

export interface IFeedbackResponse {
  status: boolean;
  message: string;
  data?: unknown;
}

export interface ISendFeedbackPayload extends IFeedbackAppContext {
  kind: FeedbackKind;
  message: string;
  rating?: number;
}
