import { AppText, Icon, TextField } from "@/components/design";
import { FontFamily, Radius, Space, Touch } from "@/constants/design";
import type { FeedbackAnswer, IFeedbackQuestion } from "@/data-types/feedback";
import { useAppTheme } from "@/hooks/use-app-theme";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

const FACES = ["😞", "🙁", "😐", "🙂", "😄"];
const FACE_LABELS = ["Very poor", "Poor", "Okay", "Good", "Great"];

/** One tappable step on a scale or a choice (≥ 44pt), green when picked. */
export function FeedbackOption({
  selected,
  onPress,
  accessibilityLabel,
  children,
  flex = true,
  role = "radio",
}: {
  selected: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  children: ReactNode;
  flex?: boolean;
  role?: "radio" | "checkbox";
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={role === "radio" ? { selected } : { checked: selected }}
      hitSlop={2}
      style={({ pressed }) => [
        styles.option,
        flex ? styles.optionFlex : styles.optionFit,
        {
          borderColor: selected ? colors.primary : colors.border,
          backgroundColor: selected ? colors.primarySoft : colors.surfaceMuted,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      {children}
    </Pressable>
  );
}

function ScaleLabels({ low, high }: { low?: string | null; high?: string | null }) {
  if (!low && !high) return null;
  return (
    <View style={styles.labels}>
      <AppText variant="caption" color="textTertiary" style={styles.flex}>
        {low ?? ""}
      </AppText>
      <AppText variant="caption" color="textTertiary" align="right" style={styles.flex}>
        {high ?? ""}
      </AppText>
    </View>
  );
}

function NumberText({ value, selected }: { value: number; selected: boolean }) {
  const { colors } = useAppTheme();
  return (
    <Text style={[styles.number, { color: selected ? colors.primaryStrong : colors.text }]}>{value}</Text>
  );
}

/** Rating: five faces, 1 (very poor) to 5 (great). */
export function RatingFaces({
  value,
  onChange,
  lowLabel,
  highLabel,
}: {
  value?: number;
  onChange: (value: number) => void;
  lowLabel?: string | null;
  highLabel?: string | null;
}) {
  return (
    <View style={styles.block}>
      <View style={styles.row} accessibilityRole="radiogroup">
        {FACES.map((face, index) => {
          const score = index + 1;
          return (
            <FeedbackOption
              key={score}
              selected={value === score}
              onPress={() => onChange(score)}
              accessibilityLabel={`${score} of 5, ${FACE_LABELS[index]}`}
            >
              <Text style={styles.face}>{face}</Text>
            </FeedbackOption>
          );
        })}
      </View>
      <ScaleLabels low={lowLabel} high={highLabel} />
    </View>
  );
}

/** A numbered scale from `min` to `max` (effort 1–5, NPS 0–10 in two rows). */
function NumberScale({
  min,
  max,
  value,
  onChange,
  lowLabel,
  highLabel,
  perRow,
}: {
  min: number;
  max: number;
  value?: number;
  onChange: (value: number) => void;
  lowLabel?: string | null;
  highLabel?: string | null;
  perRow: number;
}) {
  const steps = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const rows: number[][] = [];
  for (let i = 0; i < steps.length; i += perRow) rows.push(steps.slice(i, i + perRow));

  return (
    <View style={styles.block}>
      <View style={styles.block} accessibilityRole="radiogroup">
        {rows.map((row, index) => (
          <View key={index} style={styles.row}>
            {row.map((step) => (
              <FeedbackOption
                key={step}
                selected={value === step}
                onPress={() => onChange(step)}
                accessibilityLabel={`${step} of ${max}`}
              >
                <NumberText value={step} selected={value === step} />
              </FeedbackOption>
            ))}
            {/* Keep the last row's buttons the same width as the first's. */}
            {Array.from({ length: perRow - row.length }, (_, i) => (
              <View key={`pad-${i}`} style={styles.optionFlex} />
            ))}
          </View>
        ))}
      </View>
      <ScaleLabels low={lowLabel} high={highLabel} />
    </View>
  );
}

function Thumbs({ value, onChange }: { value?: number; onChange: (value: number) => void }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {[
        { score: 1, emoji: "👍", label: "Yes" },
        { score: 0, emoji: "👎", label: "No" },
      ].map((option) => (
        <FeedbackOption
          key={option.score}
          selected={value === option.score}
          onPress={() => onChange(option.score)}
          accessibilityLabel={option.score === 1 ? "Thumbs up" : "Thumbs down"}
        >
          <View style={styles.thumb}>
            <Text style={styles.face}>{option.emoji}</Text>
            <AppText variant="subhead" style={{ color: value === option.score ? colors.primaryStrong : colors.text }}>
              {option.label}
            </AppText>
          </View>
        </FeedbackOption>
      ))}
    </View>
  );
}

function Choices({
  options,
  multiple,
  value,
  onChange,
}: {
  options: string[];
  multiple: boolean;
  value?: FeedbackAnswer;
  onChange: (value: FeedbackAnswer) => void;
}) {
  const { colors } = useAppTheme();
  const picked = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];

  const toggle = (option: string) => {
    if (!multiple) {
      onChange(option);
      return;
    }
    onChange(picked.includes(option) ? picked.filter((o) => o !== option) : [...picked, option]);
  };

  return (
    <View style={styles.chips} accessibilityRole={multiple ? undefined : "radiogroup"}>
      {options.map((option) => {
        const selected = picked.includes(option);
        return (
          <FeedbackOption
            key={option}
            selected={selected}
            onPress={() => toggle(option)}
            accessibilityLabel={option}
            role={multiple ? "checkbox" : "radio"}
            flex={false}
          >
            <View style={styles.chip}>
              {selected && <Icon name="checkmark" size={16} color={colors.primaryStrong} />}
              <AppText variant="subhead" color={selected ? "primaryStrong" : "text"}>
                {option}
              </AppText>
            </View>
          </FeedbackOption>
        );
      })}
    </View>
  );
}

/** One survey question: the prompt, the right input for its type, and its error. */
export function FeedbackQuestionInput({
  question,
  value,
  onChange,
  error,
}: {
  question: IFeedbackQuestion;
  value?: FeedbackAnswer;
  onChange: (value: FeedbackAnswer) => void;
  error?: string | null;
}) {
  const numeric = typeof value === "number" ? value : undefined;

  let input: ReactNode = null;
  switch (question.type) {
    case "rating":
      input = (
        <RatingFaces value={numeric} onChange={onChange} lowLabel={question.low_label} highLabel={question.high_label} />
      );
      break;
    case "effort":
      input = (
        <NumberScale
          min={1}
          max={5}
          perRow={5}
          value={numeric}
          onChange={onChange}
          lowLabel={question.low_label}
          highLabel={question.high_label}
        />
      );
      break;
    case "nps":
      input = (
        <NumberScale
          min={0}
          max={10}
          perRow={6}
          value={numeric}
          onChange={onChange}
          lowLabel={question.low_label ?? "Not likely"}
          highLabel={question.high_label ?? "Very likely"}
        />
      );
      break;
    case "thumbs":
      input = <Thumbs value={numeric} onChange={onChange} />;
      break;
    case "choice":
      input = (
        <Choices options={question.options ?? []} multiple={!!question.multiple} value={value} onChange={onChange} />
      );
      break;
    case "text":
      input = (
        <TextField
          multiline
          numberOfLines={3}
          textAlignVertical="top"
          scrollEnabled={false}
          maxLength={2000}
          placeholder="Type here"
          value={typeof value === "string" ? value : ""}
          onChangeText={onChange}
          error={error}
        />
      );
      break;
  }

  return (
    <View style={styles.question}>
      <AppText variant="headline">
        {question.prompt}
        {question.required ? "" : <AppText variant="footnote" color="textTertiary">{"  "}Optional</AppText>}
      </AppText>
      {input}
      {/* The text field shows its own error. */}
      {error && question.type !== "text" ? (
        <AppText variant="footnote" color="danger">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  question: { gap: Space.xs },
  block: { gap: Space.xs },
  row: { flexDirection: "row", gap: Space.xs },
  labels: { flexDirection: "row", gap: Space.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: Space.xs },
  option: {
    minHeight: Touch.min,
    borderRadius: Radius.sm,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  optionFlex: { flex: 1 },
  optionFit: { minWidth: Touch.min },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: Space.xxs,
    paddingHorizontal: Space.sm,
  },
  thumb: { flexDirection: "row", alignItems: "center", gap: Space.xs },
  face: { fontSize: 24, lineHeight: 30 },
  number: { fontFamily: FontFamily.semibold, fontSize: 16, lineHeight: 20 },
});
