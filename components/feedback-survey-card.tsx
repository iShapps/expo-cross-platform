import { isAuthError } from "@/api-actions/error-utils";
import { postFeedbackSurveyResponse } from "@/api-queries/feedback";
import { AppButton, AppText, Card, Icon, IconBadge, IconButton } from "@/components/design";
import { FeedbackQuestionInput } from "@/components/feedback-questions";
import { Radius, Space } from "@/constants/design";
import type { FeedbackAnswer, FeedbackAnswers, IFeedbackSurvey } from "@/data-types/feedback";
import { useAppTheme } from "@/hooks/use-app-theme";
import { feedbackAppContext, fieldErrorsFrom, hasAnswer, useHomeSurvey } from "@/hooks/use-feedback";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

const THANKS_MS = 3500;

/**
 * A short survey from the iShapps team on Home: fetched once per app session,
 * shown after its delay, never in the way (an inline card the worker can
 * answer, put off with Not now, or close with ✕).
 */
export function FeedbackSurveyCard({ isFocused, style }: { isFocused: boolean; style?: StyleProp<ViewStyle> }) {
  const { survey, close } = useHomeSurvey(isFocused);
  const [note, setNote] = useState<string | null>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (noteTimer.current) clearTimeout(noteTimer.current);
  }, []);

  const finish = (message: string) => {
    close();
    setNote(message);
    noteTimer.current = setTimeout(() => setNote(null), THANKS_MS);
  };

  if (note) return <ThanksCard message={note} style={style} />;
  if (!survey) return null;

  return <SurveyForm key={survey.id} survey={survey} onClose={close} onFinished={finish} style={style} />;
}

function ThanksCard({ message, style }: { message: string; style?: StyleProp<ViewStyle> }) {
  return (
    <Card radius={Radius.xl} padding={Space.md} raised style={[styles.thanks, style]} accessibilityLiveRegion="polite">
      <IconBadge icon="heart-outline" tone="primary" size={40} />
      <AppText variant="headline" style={styles.flex}>
        {message}
      </AppText>
    </Card>
  );
}

function SurveyForm({
  survey,
  onClose,
  onFinished,
  style,
}: {
  survey: IFeedbackSurvey;
  onClose: (event: "snooze" | "dismiss") => void;
  onFinished: (message: string) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useAppTheme();
  const questions = survey.questions.slice(0, 3);
  const [answers, setAnswers] = useState<FeedbackAnswers>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const answered = questions.filter((q) => hasAnswer(q, answers[q.id]));
  const canSend =
    answered.length > 0 && questions.every((q) => !q.required || hasAnswer(q, answers[q.id]));

  const mutation = useMutation({
    mutationFn: (payload: FeedbackAnswers) =>
      postFeedbackSurveyResponse(survey.id, payload, feedbackAppContext()),
    onSuccess: (response) => {
      if (response.status) {
        onFinished(survey.thank_you?.trim() || "Thank you for your feedback.");
      } else {
        // e.g. already answered, or the survey has ended: nothing left to do here.
        onFinished(response.message || "Thank you for your feedback.");
      }
    },
    onError: (error) => {
      if (isAuthError(error)) return;
      const fields = fieldErrorsFrom(error);
      if (Object.keys(fields).length > 0) {
        setErrors(fields);
        setFormError(
          Object.keys(fields).some((k) => k.startsWith("answers."))
            ? "Please check the highlighted answers."
            : Object.values(fields)[0],
        );
        return;
      }
      setFormError(
        error instanceof Error && error.message
          ? error.message
          : "We couldn't send your answers. Please try again.",
      );
    },
  });

  const setAnswer = (id: string, value: FeedbackAnswer) => {
    setAnswers((prev) => ({ ...prev, [id]: value }));
    setErrors((prev) => {
      if (!prev[`answers.${id}`]) return prev;
      const next = { ...prev };
      delete next[`answers.${id}`];
      return next;
    });
    setFormError(null);
  };

  const send = () => {
    if (!canSend || mutation.isPending) return;
    setFormError(null);
    setErrors({});
    const payload: FeedbackAnswers = {};
    answered.forEach((q) => {
      const value = answers[q.id];
      payload[q.id] = typeof value === "string" ? value.trim() : value;
    });
    mutation.mutate(payload);
  };

  return (
    <Card radius={Radius.xl} padding={Space.md} raised style={[styles.card, style]}>
      <View style={styles.header}>
        <IconBadge icon="chatbubbles-outline" tone="primary" size={40} />
        <View style={styles.flex}>
          <AppText variant="headline">
            {questions.length === 1 ? "A quick question" : "A few quick questions"}
          </AppText>
          <AppText variant="footnote" color="textSecondary">
            {survey.anonymous
              ? "Help us make the app better. Your answers are anonymous."
              : "Help us make the app better. It only takes a moment."}
          </AppText>
        </View>
        <IconButton
          icon="close"
          variant="plain"
          accessibilityLabel="Close survey"
          onPress={() => onClose("dismiss")}
          disabled={mutation.isPending}
        />
      </View>

      {questions.map((question) => (
        <FeedbackQuestionInput
          key={question.id}
          question={question}
          value={answers[question.id]}
          onChange={(value) => setAnswer(question.id, value)}
          error={errors[`answers.${question.id}`]}
        />
      ))}

      {formError && (
        <View style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}>
          <Icon name="alert-circle-outline" size={18} color={colors.danger} />
          <AppText variant="footnote" color="danger" style={styles.flex}>
            {formError}
          </AppText>
        </View>
      )}

      <View style={styles.actions}>
        <AppButton
          title="Not now"
          variant="ghost"
          size="compact"
          onPress={() => onClose("snooze")}
          disabled={mutation.isPending}
        />
        <AppButton
          title="Send"
          size="compact"
          icon="send-outline"
          onPress={send}
          disabled={!canSend}
          loading={mutation.isPending}
          style={styles.send}
        />
      </View>
    </Card>
  );
}

export default FeedbackSurveyCard;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Space.md },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Space.sm,
  },
  thanks: {
    flexDirection: "row",
    alignItems: "center",
    gap: Space.sm,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: Space.xs,
    padding: Space.sm,
    borderRadius: Radius.sm,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: Space.xs,
  },
  send: { minWidth: 120 },
});
