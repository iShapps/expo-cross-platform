import { postResource } from "@/api-actions/mutations";
import type {
  IAgentAnswerPayload,
  IAgentAnswerResponse,
  IAgentQuestionsResponse,
} from "@/data-types/agent-questions";

/** POST hcp/questions: iShappsAI's questions waiting for this worker, oldest first. */
export async function postAgentQuestions(): Promise<IAgentQuestionsResponse> {
  return postResource<Record<string, never>, IAgentQuestionsResponse>("/hcp/questions", {});
}

/** POST hcp/questions/{id}/answer: a choice, a message, or both. */
export async function postAgentAnswer(id: number, payload: IAgentAnswerPayload): Promise<IAgentAnswerResponse> {
  return postResource<IAgentAnswerPayload, IAgentAnswerResponse>(`/hcp/questions/${id}/answer`, payload);
}
