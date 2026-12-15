import { isAuthError } from "@/api-actions/error-utils";
import { postSendFeedback } from "@/api-queries/feedback";
import {
  AppButton,
  AppText,
  BusyOverlay,
  Card,
  Icon,
  type IconName,
  ScreenHeader,
  TextField,
} from "@/components/design";
import { FeedbackOption, RatingFaces } from "@/components/feedback-questions";
import { Radius, Space } from "@/constants/design";
import type { FeedbackKind } from "@/data-types/feedback";
import { useAppTheme } from "@/hooks/use-app-theme";
import { feedbackAppContext, fieldErrorsFrom } from "@/hooks/use-feedback";
import { useMutation } from "@tanstack/react-query";
import { router } from "expo-router";
import React, { useState } from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const KINDS: { kind: FeedbackKind; label: string; icon: IconName; placeholder: string }[] = [
  { kind: "idea", label: "Idea", icon: "bulb-outline", placeholder: "What would make the app better for you?" },
  { kind: "problem", label: "Problem", icon: "bug-outline", placeholder: "What went wrong, and what were you doing?" },
  { kind: "praise", label: "Praise", icon: "heart-outline", placeholder: "What do you like about the app?" },
  { kind: "question", label: "Question", icon: "help-circle-outline", placeholder: "What would you like to know?" },
];

const MAX_MESSAGE = 3000;

/** Send feedback: an idea, problem, praise or question straight to the iShapps team. */
export default function SendFeedbackScreen() {
  const { colors } = useAppTheme();
  const [kind, setKind] = useState<FeedbackKind | null>(null);
  const [message, setMessage] = useState("");
  const [rating, setRating] = useState<number | undefined>(undefined);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: postSendFeedback,
    onSuccess: (response) => {
      if (response.status) {
        Alert.alert("Feedback sent", response.message || "Thank you for your feedback.", [
          { text: "OK", onPress: () => router.back() },
        ]);
      } else {
        setFormError(response.message || "We couldn't send your feedback. Please try again.");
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
      setFormError(
        error instanceof Error && error.message
          ? error.message
          : "We couldn't send your feedback. Please try again.",
      );
    },
  });

  const clearError = (field: string) => {
    setFormError(null);
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const trimmed = message.trim();
  const canSend = !!kind && trimmed.length >= 3 && !mutation.isPending;
  const selected = KINDS.find((k) => k.kind === kind);

  const send = () => {
    if (!kind || !canSend) return;
    setErrors({});
    setFormError(null);
    mutation.mutate({
      kind,
      message: trimmed,
      ...(rating ? { rating } : {}),
      ...feedbackAppContext(),
    });
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={["top"]}>
      <ScreenHeader title="Send feedback" onBack={() => router.back()} />

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <AppText variant="callout" color="textSecondary">
          Tell the iShapps team what you think of the app. We read every message.
        </AppText>

        <Card radius={Radius.xl} padding={Space.lg} style={styles.form}>
          <View style={styles.field}>
            <AppText variant="subhead" color={errors.kind ? "danger" : "text"}>
              What&apos;s it about?
            </AppText>
            <View style={styles.kinds} accessibilityRole="radiogroup">
              {KINDS.map((option) => {
                const active = kind === option.kind;
                return (
                  <View key={option.kind} style={styles.kindCell}>
                    <FeedbackOption
                      selected={active}
                      onPress={() => {
                        setKind(option.kind);
                        clearError("kind");
                      }}
                      accessibilityLabel={option.label}
                    >
                      <View style={styles.kindInner}>
                        <Icon
                          name={option.icon}
                          size={20}
                          color={active ? colors.primaryStrong : colors.textSecondary}
                        />
                        <AppText variant="subhead" color={active ? "primaryStrong" : "text"}>
                          {option.label}
                        </AppText>
                      </View>
                    </FeedbackOption>
                  </View>
                );
              })}
            </View>
            {errors.kind ? (
              <AppText variant="footnote" color="danger">
                {errors.kind}
              </AppText>
            ) : null}
          </View>

          <TextField
            label="Your message"
            multiline
            numberOfLines={5}
            textAlignVertical="top"
            scrollEnabled={false}
            maxLength={MAX_MESSAGE}
            placeholder={selected?.placeholder ?? "Tell us what you think."}
            value={message}
            onChangeText={(text) => {
              setMessage(text);
              clearError("message");
            }}
            error={errors.message}
            hint={`${message.length}/${MAX_MESSAGE}`}
          />

          <View style={styles.field}>
            <AppText variant="subhead" color={errors.rating ? "danger" : "text"}>
              How do you rate the app?{" "}
              <AppText variant="footnote" color="textTertiary">
                Optional
              </AppText>
            </AppText>
            <RatingFaces
              value={rating}
              onChange={(value) => {
                setRating((current) => (current === value ? undefined : value));
                clearError("rating");
              }}
            />
            {errors.rating ? (
              <AppText variant="footnote" color="danger">
                {errors.rating}
              </AppText>
            ) : null}
          </View>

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
            onPress={send}
            disabled={!canSend}
            loading={mutation.isPending}
            loadingTitle="Sending…"
            fullWidth
          />
        </Card>
      </ScrollView>

      {mutation.isPending && <BusyOverlay message="Sending your feedback..." />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  content: {
    paddingHorizontal: Space.gutter,
    paddingTop: Space.xs,
    paddingBottom: Space.xxl,
    gap: Space.md,
  },
  form: { gap: Space.lg },
  field: { gap: Space.xs },
  kinds: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Space.xs,
  },
  kindCell: {
    flexBasis: "47%",
    flexGrow: 1,
    flexDirection: "row",
  },
  kindInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: Space.xs,
    paddingHorizontal: Space.sm,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: Space.xs,
    padding: Space.sm,
    borderRadius: Radius.sm,
  },
});
