/** iShappsAI asks the worker something (backend AgentQuestionController, docs/ishapps-ai-design.md). */
export interface AgentQuestionChoice {
  key: string;
  label: string;
}

export interface AgentQuestion {
  id: number;
  run_id: number | null;
  audience: "worker";
  title: string;
  question: string;
  choices: AgentQuestionChoice[];
  allow_text: boolean;
  expires_at: string | null;
  answered_at: string | null;
  choice: string | null;
  text: string | null;
  pending: boolean;
}

export interface IAgentQuestionsResponse {
  status: boolean;
  message: string;
  data?: { questions: AgentQuestion[] };
}

export interface IAgentAnswerPayload {
  choice?: string;
  text?: string;
}

export interface IAgentAnswerResponse {
  status: boolean;
  message: string;
  data?: unknown;
}
