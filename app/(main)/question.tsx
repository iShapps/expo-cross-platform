import { isAuthError } from "@/api-actions/error-utils";
import { postAgentAnswer, postAgentQuestions } from "@/api-queries/agent-questions";
import { AppButton, AppText, BusyOverlay, Card, Icon, TextField } from "@/components/design";
import { FeedbackOption } from "@/components/feedback-questions";
import { Radius, Space } from "@/constants/design";
import type { AgentQuestion } from "@/data-types/agent-questions";
import { AGENT_QUESTIONS_KEY, markQuestionOpened } from "@/hooks/use-agent-questions";
import { useAppTheme } from "@/hooks/use-app-theme";
import { fieldErrorsFrom } from "@/hooks/use-feedback";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const MAX_TEXT = 1000;

const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

/**
 * iShappsAI's question, full screen (docs/ishapps-ai-design.md): e.g. "Will you make it on time for your shift?". Opened
 * from the push (notification_type agent_question) or from Home while one is waiting. Pick an answer, add a message if
 * you like, and send; the office is told.
 */
export default function AgentQuestionScreen() {
  const { colors } = useAppTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const wantedId = params.id ? Number(params.id) : null;
  const queryClient = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: AGENT_QUESTIONS_KEY,
    queryFn: postAgentQuestions,
  });
  const questions = useMemo(() => (data?.data?.questions ?? []).filter((q) => q.pending), [data]);
  const [answeredIds, setAnsweredIds] = useState<number[]>([]);
  const remaining = questions.filter((q) => !answeredIds.includes(q.id));
  const question: AgentQuestion | undefined =
    remaining.find((q) => q.id === wantedId) ?? remaining[0];

  useEffect(() => {
    if (question) markQuestionOpened(question.id);
  }, [question]);

  const [choice, setChoice] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  useEffect(() => {
    setChoice(null);
    setText("");
    setErrors({});
    setFormError(null);
  }, [question?.id]);

  const mutation = useMutation({
    mutationFn: (q: AgentQuestion) =>
      postAgentAnswer(q.id, { ...(choice ? { choice } : {}), ...(text.trim() ? { text: text.trim() } : {}) }),
    onSuccess: (response, q) => {
      if (!response.status) {
        // Already answered or closed: move on.
        setFormError(response.message || "We couldn't send your answer. Please try again.");
        void queryClient.invalidateQueries({ queryKey: AGENT_QUESTIONS_KEY });
        return;
      }
      setAnsweredIds((ids) => [...ids, q.id]);
      void queryClient.invalidateQueries({ queryKey: AGENT_QUESTIONS_KEY });
      if (remaining.length <= 1) {
        Alert.alert("Thank you", response.message || "We have let the office know.", [{ text: "OK", onPress: close }]);
      }
    },
    onError: (error) => {
      if (isAuthError(error)) return;
      const fields = fieldErrorsFrom(error);
      if (Object.keys(fields).length > 0) {
        setErrors(fields);
        setFormError("Please check the highlighted fields.");
        return;
      }
      setFormError(error instanceof Error && error.message ? error.message : "We couldn't send your answer. Please try again.");
    },
  });

  const canSend = !!question && (!!choice || (question.allow_text && text.trim().length > 0)) && !mutation.isPending;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={["top", "bottom"]}>
      <View style={styles.top}>
        <View style={[styles.badge, { backgroundColor: colors.primarySoft }]}>
          <Icon name="sparkles-outline" size={16} color={colors.primaryStrong} />
          <AppText variant="footnote" color="primaryStrong">
            iShappsAI
          </AppText>
        </View>
        <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close" hitSlop={12}>
          <Icon name="close" size={26} color={colors.textSecondary} />
        </Pressable>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {isLoading ? (
            <ActivityIndicator style={styles.loading} />
          ) : isError ? (
            <View style={styles.center}>
              <AppText variant="headline" align="center">
                We couldn&apos;t load your question.
              </AppText>
              <AppButton title="Try again" variant="outline" onPress={() => void refetch()} />
            </View>
          ) : !question ? (
            <View style={styles.center}>
              <Icon name="checkmark-circle-outline" size={48} color={colors.primaryStrong} />
              <AppText variant="headline" align="center">
                Nothing to answer right now.
              </AppText>
              <AppText variant="callout" color="textSecondary" align="center">
                The office may already have what it needs.
              </AppText>
              <AppButton title="Close" variant="outline" onPress={close} />
            </View>
          ) : (
            <>
              <AppText variant="subhead" color="textSecondary">
                {question.title}
              </AppText>
              <AppText variant="title1">{question.question}</AppText>

              <View style={styles.choices} accessibilityRole="radiogroup">
                {question.choices.map((c) => (
                  <FeedbackOption
                    key={c.key}
                    selected={choice === c.key}
                    flex={false}
                    onPress={() => {
                      setChoice((cur) => (cur === c.key ? null : c.key));
                      setErrors({});
                      setFormError(null);
                    }}
                    accessibilityLabel={c.label}
                  >
                    <View style={styles.choiceInner}>
                      <AppText variant="headline" color={choice === c.key ? "primaryStrong" : "text"}>
                        {c.label}
                      </AppText>
                    </View>
                  </FeedbackOption>
                ))}
              </View>

              {question.allow_text && (
                <Card radius={Radius.xl} padding={Space.lg}>
                  <TextField
                    label="Add a message (optional)"
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                    scrollEnabled={false}
                    maxLength={MAX_TEXT}
                    placeholder="For example: my bus is running 15 minutes late."
                    value={text}
                    onChangeText={(v) => {
                      setText(v);
                      setErrors({});
                      setFormError(null);
                    }}
                    error={errors.text ?? errors.choice}
                  />
                </Card>
              )}

              {formError && (
                <View style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}>
                  <Icon name="alert-circle-outline" size={18} color={colors.danger} />
                  <AppText variant="footnote" color="danger" style={styles.flex}>
                    {formError}
                  </AppText>
                </View>
              )}

              <AppButton
                title="Send"
                icon="send-outline"
                onPress={() => question && mutation.mutate(question)}
                disabled={!canSend}
                loading={mutation.isPending}
                loadingTitle="Sending…"
                fullWidth
              />
              {remaining.length > 1 && (
                <AppText variant="footnote" color="textTertiary" align="center">
                  {remaining.length - 1} more question{remaining.length > 2 ? "s" : ""} after this one.
                </AppText>
              )}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      {mutation.isPending && <BusyOverlay message="Sending your answer..." />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Space.gutter,
    paddingVertical: Space.sm,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: Space.xxs,
    paddingHorizontal: Space.sm,
    paddingVertical: Space.xxs,
    borderRadius: Radius.full,
  },
  content: {
    paddingHorizontal: Space.gutter,
    paddingTop: Space.lg,
    paddingBottom: Space.xxl,
    gap: Space.lg,
  },
  loading: { marginTop: Space.xxl },
  center: { alignItems: "center", gap: Space.md, marginTop: Space.xxl },
  choices: { gap: Space.sm },
  choiceInner: { paddingVertical: Space.sm, paddingHorizontal: Space.md },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: Space.xs,
    padding: Space.sm,
    borderRadius: Radius.sm,
  },
});
