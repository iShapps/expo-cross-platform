import { postAgentQuestions } from "@/api-queries/agent-questions";
import { useModule } from "@/hooks/use-tenant-config";
import { useFocusEffect } from "@react-navigation/native";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useCallback } from "react";

export const AGENT_QUESTIONS_KEY = ["agent-questions"];

/** Questions already opened this session, so Home doesn't keep reopening one the worker closed. */
const opened = new Set<number>();

export function markQuestionOpened(id: number) {
  opened.add(id);
}

/**
 * Home: when iShappsAI is waiting on an answer (e.g. "Will you make it on time?"), open the question full screen. The
 * push opens it too; this covers a missed or dismissed push.
 */
export function useOpenPendingQuestion(enabled: boolean) {
  const on = useModule("ai");
  const queryClient = useQueryClient();

  useFocusEffect(
    useCallback(() => {
      if (!on || !enabled) return;
      let cancelled = false;
      queryClient
        .fetchQuery({ queryKey: AGENT_QUESTIONS_KEY, queryFn: postAgentQuestions, staleTime: 30_000 })
        .then((res) => {
          const next = res.data?.questions?.find((q) => q.pending && !opened.has(q.id));
          if (cancelled || !next) return;
          opened.add(next.id);
          router.push({ pathname: "/question" as never, params: { id: String(next.id) } });
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }, [on, enabled, queryClient]),
  );
}
