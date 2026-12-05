import { isAuthError } from "@/api-actions/error-utils";
import { postSaveShiftNote, postShiftNotes } from "@/api-queries/shift-notes";
import {
  AppButton,
  AppText,
  Avatar,
  Card,
  Chip,
  EmptyState,
  Icon,
  IconButton,
  ScreenHeader,
  TextField,
} from "@/components/design";
import { Radius, Space, Touch } from "@/constants/design";
import type {
  IShiftNotePrompt,
  IShiftNotesPerson,
  ISaveShiftNotePayload,
} from "@/data-types/shift-notes";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useTerms } from "@/hooks/use-tenant-config";
import {
  formatDob,
  noteStatusChip,
  shiftNotesQueryKey,
} from "@/utils/shift-notes";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type GoalDraft = { worked_on: boolean | null; comment: string };

type NoteDraft = {
  answers: Record<string, string>;
  goals: Record<number, GoalDraft>;
  happened: boolean | null;
  at: string;
  what: string;
  injuries: string;
  actions: string;
  personSafe: boolean | null;
  dirty: boolean;
};

/** The person's saved note (or an empty one) as an editable draft. */
function draftFromPerson(person: IShiftNotesPerson): NoteDraft {
  const note = person.note;
  const answers: Record<string, string> = {};
  (note?.answers ?? []).forEach((a) => {
    if (a?.key) answers[a.key] = a.answer ?? "";
  });
  const goals: Record<number, GoalDraft> = {};
  (note?.goals ?? []).forEach((g) => {
    if (g?.goal_id) {
      goals[g.goal_id] = { worked_on: !!g.worked_on, comment: g.comment ?? "" };
    }
  });
  const incident = note?.incident ?? null;
  return {
    answers,
    goals,
    happened: incident ? !!incident.happened : null,
    at: incident?.at ?? "",
    what: incident?.what ?? "",
    injuries: incident?.injuries ?? "",
    actions: incident?.actions ?? "",
    personSafe: note?.person_safe ?? null,
    dirty: false,
  };
}

function payloadFor(
  shiftId: number,
  person: IShiftNotesPerson,
  prompts: IShiftNotePrompt[],
  draft: NoteDraft,
  submit: boolean,
): ISaveShiftNotePayload {
  const answers: Record<string, string> = {};
  prompts.forEach((p) => {
    answers[p.key] = draft.answers[p.key] ?? "";
  });
  const goals = person.goals
    .filter((g) => draft.goals[g.id]?.worked_on != null)
    .map((g) => ({
      goal_id: g.id,
      worked_on: !!draft.goals[g.id]?.worked_on,
      comment: draft.goals[g.id]?.comment?.trim() || null,
    }));
  const incident =
    draft.happened === null
      ? null
      : draft.happened
      ? {
          happened: true,
          at: draft.at.trim() || null,
          what: draft.what,
          injuries: draft.injuries,
          actions: draft.actions,
        }
      : { happened: false };
  return {
    shift_id: shiftId,
    client_id: person.id,
    submit,
    answers,
    goals,
    incident,
    person_safe: draft.happened ? draft.personSafe : null,
  };
}

/** Two large choices (≥ 44pt), e.g. Yes / No. */
function ChoicePair({
  value,
  onChange,
  options,
  disabled,
  accessibilityLabel,
}: {
  value: boolean | null;
  onChange: (value: boolean) => void;
  options: [{ label: string; value: boolean }, { label: string; value: boolean }];
  disabled?: boolean;
  accessibilityLabel: string;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.choiceRow} accessibilityLabel={accessibilityLabel} accessibilityRole="radiogroup">
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <Pressable
            key={String(option.value)}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled }}
            style={({ pressed }) => [
              styles.choice,
              {
                borderColor: selected ? colors.primary : colors.border,
                backgroundColor: selected ? colors.primarySoft : colors.surfaceMuted,
                opacity: disabled ? 0.6 : pressed ? 0.8 : 1,
              },
            ]}
          >
            <Icon
              name={selected ? "radio-button-on" : "radio-button-off"}
              size={18}
              color={selected ? colors.primaryStrong : colors.textTertiary}
            />
            <AppText
              variant="subhead"
              color={selected ? "primaryStrong" : "text"}
              style={styles.flex}
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

function NoteField(props: React.ComponentProps<typeof TextField>) {
  return (
    <TextField
      multiline
      numberOfLines={4}
      textAlignVertical="top"
      scrollEnabled={false}
      {...props}
    />
  );
}

/**
 * Notes on the people a worker supported on one shift. A left–right person
 * selector moves between them; each person's note has the organisation's
 * prompts, their goals, the incident question and, after an incident, whether
 * they're safe now. Save draft / Submit go to the server, which validates.
 */
export default function ShiftNotesScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const queryClient = useQueryClient();
  const { colors } = useAppTheme();
  const terms = useTerms();
  const personWord = terms.participant.singular.toLowerCase();
  const params = useLocalSearchParams<{ shiftId?: string; clientId?: string }>();
  const shiftId = Number(params.shiftId);
  const initialClientId = params.clientId ? Number(params.clientId) : null;

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: shiftNotesQueryKey(shiftId),
    queryFn: () => postShiftNotes(shiftId),
    enabled: Number.isFinite(shiftId) && shiftId > 0,
    staleTime: 0,
    refetchOnMount: "always",
  });
  const notes = data?.status ? data.data ?? null : null;
  const people = useMemo(() => notes?.participants ?? [], [notes]);

  const [index, setIndex] = useState(0);
  const [drafts, setDrafts] = useState<Record<number, NoteDraft>>({});
  const [pagerWidth, setPagerWidth] = useState(0);
  const pagerRef = useRef<ScrollView>(null);
  const scrollRef = useRef<ScrollView>(null);
  const placedInitial = useRef(false);

  // Start on the person the worker tapped, or the first one still needing a note.
  useEffect(() => {
    if (placedInitial.current || people.length === 0) return;
    placedInitial.current = true;
    let start = initialClientId
      ? people.findIndex((p) => p.id === initialClientId)
      : people.findIndex((p) => p.can_write && p.note_status !== "submitted");
    if (start < 0) start = 0;
    setIndex(start);
  }, [people, initialClientId]);

  // Keep the pager on the selected person (arrows, initial placement, resize).
  useEffect(() => {
    if (!pagerWidth) return;
    pagerRef.current?.scrollTo({ x: index * pagerWidth, animated: true });
  }, [index, pagerWidth]);

  const person = people[Math.min(index, Math.max(people.length - 1, 0))];
  const draft: NoteDraft | null = person
    ? drafts[person.id] ?? draftFromPerson(person)
    : null;
  const editable = !!person?.can_write && !!notes?.can_write;
  const anyDirty = Object.values(drafts).some((d) => d.dirty);

  const update = useCallback(
    (patch: Partial<NoteDraft>) => {
      if (!person) return;
      setDrafts((current) => ({
        ...current,
        [person.id]: {
          ...(current[person.id] ?? draftFromPerson(person)),
          ...patch,
          dirty: true,
        },
      }));
    },
    [person],
  );

  const updateGoal = (goalId: number, patch: Partial<GoalDraft>) => {
    if (!draft) return;
    const currentGoal = draft.goals[goalId] ?? { worked_on: null, comment: "" };
    update({ goals: { ...draft.goals, [goalId]: { ...currentGoal, ...patch } } });
  };

  // Unsaved changes: ask before leaving the screen (header back, gesture, hardware back).
  const allowLeave = useRef(false);
  useEffect(() => {
    const unsubscribe = navigation.addListener("beforeRemove", (e) => {
      if (!anyDirty || allowLeave.current) return;
      e.preventDefault();
      Alert.alert(
        "Leave without saving?",
        "Your changes to these notes haven't been saved. Save a draft first to keep them.",
        [
          { text: "Stay", style: "cancel" },
          {
            text: "Leave",
            style: "destructive",
            onPress: () => {
              allowLeave.current = true;
              navigation.dispatch(e.data.action);
            },
          },
        ],
      );
    });
    return unsubscribe;
  }, [navigation, anyDirty]);

  const saveMutation = useMutation({ mutationFn: postSaveShiftNote });

  const save = async (submit: boolean) => {
    if (!person || !draft || !notes) return;
    try {
      const response = await saveMutation.mutateAsync(
        payloadFor(shiftId, person, notes.prompts, draft, submit),
      );
      if (!response.status) {
        Alert.alert(submit ? "Notes not sent" : "Draft not saved", response.message);
        return;
      }
      setDrafts((current) => {
        const next = { ...current };
        delete next[person.id];
        return next;
      });
      const fresh = await refetch();
      // The shift's participants[].note_status (shift details, the Notes card).
      void queryClient.invalidateQueries({ queryKey: ["shift-details"] });

      if (!submit) {
        Alert.alert("Draft saved", response.message);
        return;
      }
      // Sent: never leave the note open with a Save button (pressing it again saved an edit, which read as a second
      // note). On to the next person still owed a note, else back to where the worker came from.
      const nextPeople = fresh.data?.status ? fresh.data.data?.participants ?? people : people;
      const nextIndex = nextPeople.findIndex(
        (p, i) => i !== index && p.can_write && p.note_status !== "submitted",
      );
      if (nextIndex >= 0) {
        setIndex(nextIndex);
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        Alert.alert("Notes sent", `Now ${nextPeople[nextIndex].name}'s notes.`);
      } else {
        if (router.canGoBack()) router.back();
        else router.replace("/(tabs)");
        Alert.alert("Notes sent", response.message);
      }
    } catch (err) {
      if (isAuthError(err)) return;
      Alert.alert(
        submit ? "Notes not sent" : "Draft not saved",
        err instanceof Error ? err.message : "Something went wrong. Please try again.",
      );
    }
  };

  const goTo = (next: number) => {
    if (next < 0 || next >= people.length) return;
    setIndex(next);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const onPagerEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!pagerWidth) return;
    const next = Math.round(e.nativeEvent.contentOffset.x / pagerWidth);
    if (next !== index) goTo(next);
  };

  const totalLength = notes && draft
    ? notes.prompts.reduce((sum, p) => sum + (draft.answers[p.key] ?? "").trim().length, 0)
    : 0;
  const minLength = notes?.min_length ?? 0;
  const isSubmitted = person?.note_status === "submitted";

  const header = (
    <ScreenHeader
      title="Shift notes"
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))}
    />
  );

  if (isLoading) {
    return (
      <SafeAreaView edges={["top"]} style={[styles.safeArea, { backgroundColor: colors.background }]}>
        {header}
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!notes || notes.mode === "off" || people.length === 0) {
    const message = !notes
      ? data?.message ??
        (isError && error instanceof Error
          ? error.message
          : "We couldn't load the notes for this shift.")
      : notes.mode === "off"
      ? "Notes are switched off for your organisation."
      : `There are no ${terms.participant.plural.toLowerCase()} on this shift.`;
    return (
      <SafeAreaView edges={["top"]} style={[styles.safeArea, { backgroundColor: colors.background }]}>
        {header}
        <EmptyState
          icon="document-text-outline"
          tone={notes ? "primary" : "warning"}
          title={notes ? "No notes to write" : "Notes aren't available"}
          message={message}
          actionLabel={notes ? undefined : "Try again"}
          onAction={notes ? undefined : () => void refetch()}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={["top"]} style={[styles.safeArea, { backgroundColor: colors.background }]}>
      {header}
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Person selector: swipe, or the arrows */}
          <Card radius={Radius.xl} padding={Space.sm} raised>
            <View style={styles.selectorRow}>
              <IconButton
                icon="chevron-back"
                variant="plain"
                accessibilityLabel={`Previous ${personWord}`}
                disabled={index === 0}
                style={index === 0 ? styles.arrowDisabled : undefined}
                onPress={() => goTo(index - 1)}
              />
              <View
                style={styles.flex}
                onLayout={(e) => setPagerWidth(e.nativeEvent.layout.width)}
              >
                <ScrollView
                  ref={pagerRef}
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  onMomentumScrollEnd={onPagerEnd}
                  scrollEnabled={people.length > 1}
                >
                  {people.map((p) => {
                    const chip = noteStatusChip(p.note_status);
                    const dob = formatDob(p.date_of_birth);
                    return (
                      <View
                        key={p.id}
                        style={[styles.personPage, { width: pagerWidth || undefined }]}
                        accessible
                        accessibilityLabel={`${p.name}${dob ? `, born ${dob}` : ""}, ${chip.label}`}
                      >
                        <Avatar name={p.name} uri={p.photo_url} size={64} />
                        <AppText variant="title3" align="center" numberOfLines={1}>
                          {p.name}
                        </AppText>
                        {(!!p.preferred_name || !!dob) && (
                          <AppText variant="footnote" color="textSecondary" align="center" numberOfLines={1}>
                            {[p.preferred_name ? `Prefers ${p.preferred_name}` : null, dob ? `Born ${dob}` : null]
                              .filter(Boolean)
                              .join(" · ")}
                          </AppText>
                        )}
                        <Chip label={chip.label} tone={chip.tone} />
                      </View>
                    );
                  })}
                </ScrollView>
              </View>
              <IconButton
                icon="chevron-forward"
                variant="plain"
                accessibilityLabel={`Next ${personWord}`}
                disabled={index >= people.length - 1}
                style={index >= people.length - 1 ? styles.arrowDisabled : undefined}
                onPress={() => goTo(index + 1)}
              />
            </View>
            {people.length > 1 && (
              <View style={styles.dots}>
                {people.map((p, i) => (
                  <View
                    key={p.id}
                    style={[
                      styles.dot,
                      { backgroundColor: i === index ? colors.primary : colors.borderStrong },
                    ]}
                  />
                ))}
              </View>
            )}
          </Card>

          {!!notes.locked_reason && !notes.can_write ? (
            <Notice icon="lock-closed-outline" text={notes.locked_reason} />
          ) : !!person && !person.can_write && !!person.reason ? (
            <Notice icon="information-circle-outline" text={person.reason} />
          ) : notes.mode === "optional" ? (
            <Notice icon="information-circle-outline" text="Notes are optional for this shift." tone="info" />
          ) : null}

          {person && draft && (
            <>
              {/* Prompts */}
              <Card radius={Radius.xl} padding={Space.md} style={styles.section}>
                <AppText variant="overline" color="textTertiary">
                  About the shift
                </AppText>
                {notes.prompts.map((prompt) => (
                  <NoteField
                    key={prompt.key}
                    label={prompt.text}
                    value={draft.answers[prompt.key] ?? ""}
                    editable={editable}
                    maxLength={5000}
                    onChangeText={(text) =>
                      update({ answers: { ...draft.answers, [prompt.key]: text } })
                    }
                  />
                ))}
                {minLength > 0 && editable && (
                  <AppText
                    variant="footnote"
                    color={totalLength >= minLength ? "success" : "textTertiary"}
                  >
                    {totalLength} of at least {minLength} characters
                  </AppText>
                )}
              </Card>

              {/* Goals */}
              {person.goals.length > 0 && (
                <Card radius={Radius.xl} padding={Space.md} style={styles.section}>
                  <AppText variant="overline" color="textTertiary">
                    Goals
                  </AppText>
                  {person.goals.map((goal, i) => {
                    const g = draft.goals[goal.id] ?? { worked_on: null, comment: "" };
                    return (
                      <View
                        key={goal.id}
                        style={[
                          styles.goal,
                          i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                        ]}
                      >
                        {!!goal.domain && (
                          <AppText variant="caption" color="textTertiary">
                            {goal.domain}
                          </AppText>
                        )}
                        <AppText variant="bodyMedium">{goal.statement}</AppText>
                        <AppText variant="footnote" color="textSecondary">
                          Did you work on this goal?
                        </AppText>
                        <ChoicePair
                          accessibilityLabel={`Worked on: ${goal.statement}`}
                          value={g.worked_on}
                          disabled={!editable}
                          onChange={(value) => updateGoal(goal.id, { worked_on: value })}
                          options={[
                            { label: "Yes", value: true },
                            { label: "No", value: false },
                          ]}
                        />
                        <TextField
                          placeholder="Comment (optional)"
                          value={g.comment}
                          editable={editable}
                          maxLength={1000}
                          multiline
                          onChangeText={(text) => updateGoal(goal.id, { comment: text })}
                        />
                      </View>
                    );
                  })}
                </Card>
              )}

              {/* Incident */}
              <Card radius={Radius.xl} padding={Space.md} style={styles.section}>
                <AppText variant="overline" color="textTertiary">
                  Anything happen?
                </AppText>
                <AppText variant="bodyMedium">
                  Was there an incident, injury or concern on this shift?
                </AppText>
                <ChoicePair
                  accessibilityLabel="Did anything happen on this shift"
                  value={draft.happened}
                  disabled={!editable}
                  onChange={(value) => update({ happened: value })}
                  options={[
                    { label: "No incidents, injuries or concerns", value: false },
                    { label: "Yes, there was an incident or concern", value: true },
                  ]}
                />
                {draft.happened === true && (
                  <>
                    <TextField
                      label="When did it happen?"
                      placeholder="e.g. 2:30 pm"
                      value={draft.at}
                      editable={editable}
                      maxLength={30}
                      onChangeText={(text) => update({ at: text })}
                    />
                    <NoteField
                      label="What happened?"
                      value={draft.what}
                      editable={editable}
                      maxLength={5000}
                      onChangeText={(text) => update({ what: text })}
                    />
                    <NoteField
                      label="Any injuries?"
                      value={draft.injuries}
                      editable={editable}
                      maxLength={2000}
                      onChangeText={(text) => update({ injuries: text })}
                    />
                    <NoteField
                      label="What did you do?"
                      value={draft.actions}
                      editable={editable}
                      maxLength={2000}
                      onChangeText={(text) => update({ actions: text })}
                    />
                    <AppText variant="bodyMedium">Is the person safe now?</AppText>
                    <ChoicePair
                      accessibilityLabel="Is the person safe now"
                      value={draft.personSafe}
                      disabled={!editable}
                      onChange={(value) => update({ personSafe: value })}
                      options={[
                        { label: "Yes, they're safe", value: true },
                        { label: "No, not safe", value: false },
                      ]}
                    />
                  </>
                )}
              </Card>

              {editable && (
                <View style={styles.actions}>
                  {isSubmitted ? (
                    <AppButton
                      title="Save changes"
                      icon="checkmark"
                      fullWidth
                      loading={saveMutation.isPending}
                      // Only once something's changed: a sent note isn't sent twice.
                      disabled={saveMutation.isPending || !drafts[person.id]}
                      onPress={() => void save(true)}
                    />
                  ) : (
                    <>
                      <AppButton
                        title="Save draft"
                        variant="outline"
                        icon="save-outline"
                        style={styles.flex}
                        disabled={saveMutation.isPending}
                        onPress={() => void save(false)}
                      />
                      <AppButton
                        title="Submit"
                        icon="send"
                        iconPosition="right"
                        style={styles.flex}
                        loading={saveMutation.isPending}
                        disabled={saveMutation.isPending}
                        onPress={() => void save(true)}
                      />
                    </>
                  )}
                </View>
              )}
              {isSubmitted && editable && (
                <AppText variant="footnote" color="textTertiary" align="center">
                  Sent to the office. Changes you save now are kept as an edit the office can see.
                </AppText>
              )}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Notice({
  icon,
  text,
  tone = "warning",
}: {
  icon: React.ComponentProps<typeof Icon>["name"];
  text: string;
  tone?: "warning" | "info";
}) {
  const { colors } = useAppTheme();
  const fg = tone === "info" ? colors.info : colors.warning;
  const bg = tone === "info" ? colors.infoSoft : colors.warningSoft;
  return (
    <View style={[styles.notice, { backgroundColor: bg }]}>
      <Icon name={icon} size={18} color={fg} />
      <AppText variant="footnote" style={[styles.flex, { color: fg }]}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    paddingHorizontal: Space.gutter,
    paddingTop: Space.xs,
    paddingBottom: Space.xxl * 2,
    gap: Space.md,
  },
  selectorRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  arrowDisabled: {
    opacity: 0.3,
  },
  personPage: {
    alignItems: "center",
    gap: Space.xxs,
    paddingVertical: Space.xs,
    paddingHorizontal: Space.xxs,
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    paddingTop: Space.xs,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: Radius.full,
  },
  section: {
    gap: Space.sm,
  },
  goal: {
    gap: Space.xs,
    paddingTop: Space.sm,
  },
  choiceRow: {
    gap: Space.xs,
  },
  choice: {
    minHeight: Touch.min,
    flexDirection: "row",
    alignItems: "center",
    gap: Space.xs,
    paddingHorizontal: Space.md,
    paddingVertical: Space.xs,
    borderRadius: Radius.md,
    borderWidth: 1.5,
  },
  actions: {
    flexDirection: "row",
    gap: Space.sm,
  },
  notice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Space.xs,
    padding: Space.sm,
    borderRadius: Radius.md,
  },
});
