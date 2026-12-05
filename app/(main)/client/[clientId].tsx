import { getNoteShifts, getParticipant, getParticipantNotes } from "@/api-queries/participants";
import {
  AppButton,
  AppText,
  Avatar,
  Card,
  Chip,
  EmptyState,
  Icon,
  IconBadge,
  InfoRow,
  PressableCard,
  ScreenHeader,
  SegmentedTabs,
  type IconName,
} from "@/components/design";
import { SkeletonBase } from "@/components/skeletons";
import { Radius, Space, toneColors, type Tone } from "@/constants/design";
import type {
  ParticipantAlert,
  ParticipantDetail,
  ParticipantWorkerNote,
  SupportPlanSection,
} from "@/data-types/participants";
import { useAppTheme } from "@/hooks/use-app-theme";
import { displayName, formatBirthDate } from "@/hooks/use-participants";
import { useTerms } from "@/hooks/use-tenant-config";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import { Modal, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

type Segment = "info" | "plan" | "notes";
const SEGMENTS: Segment[] = ["info", "plan", "notes"];
const SEGMENT_LABELS = ["Info", "Care plan", "Notes"] as const;

/** One person the worker supports: who they are, their care plan and the worker's own notes. */
export default function ClientDetailScreen() {
  const { clientId } = useLocalSearchParams<{ clientId: string }>();
  const { colors } = useAppTheme();
  const terms = useTerms();
  const [segment, setSegment] = useState<Segment>("info");
  // Add a note: choosing which shift it is for.
  const [picking, setPicking] = useState(false);

  const detail = useQuery({
    queryKey: ["participant", clientId],
    queryFn: () => getParticipant(clientId),
    enabled: !!clientId,
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });

  const notes = useInfiniteQuery({
    queryKey: ["participant-notes", clientId],
    queryFn: ({ pageParam }) => getParticipantNotes(clientId, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last && last.current_page < last.last_page ? last.current_page + 1 : undefined,
    // Loaded when the Notes tab is first opened.
    enabled: !!clientId && segment === "notes",
    staleTime: 1000 * 60,
    retry: 1,
  });

  const refreshing = detail.isRefetching || (segment === "notes" && notes.isRefetching && !notes.isFetchingNextPage);
  const onRefresh = () => {
    void detail.refetch();
    if (segment === "notes") void notes.refetch();
  };

  const person = detail.data;

  return (
    <SafeAreaView edges={["top"]} style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <ScreenHeader title={terms.participant.singular} onBack={() => router.back()} />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {detail.isLoading ? (
          <DetailSkeleton />
        ) : detail.isError || !person ? (
          <EmptyState
            icon="alert-circle-outline"
            tone="danger"
            title={`Couldn't open this ${terms.participant.singular.toLowerCase()}`}
            message={detail.error instanceof Error ? detail.error.message : "Please try again."}
            actionLabel="Try again"
            onAction={() => void detail.refetch()}
          />
        ) : (
          <>
            <PersonHeader person={person} />
            <SegmentedTabs
              tabs={SEGMENT_LABELS}
              activeIndex={SEGMENTS.indexOf(segment)}
              onTabPress={(index) => setSegment(SEGMENTS[index])}
            />
            {segment === "info" && <InfoTab person={person} />}
            {segment === "plan" && <CarePlanTab sections={person.support_plan ?? []} />}
            {segment === "notes" && (
              <AppButton title="Add a note" icon="create-outline" variant="secondary" fullWidth onPress={() => setPicking(true)} />
            )}
            {segment === "notes" && (
              <NotesTab
                notes={notes.data?.pages.flatMap((p) => p?.notes ?? []) ?? []}
                isLoading={notes.isLoading}
                error={notes.isError ? notes.error : null}
                hasMore={!!notes.hasNextPage}
                loadingMore={notes.isFetchingNextPage}
                onLoadMore={() => void notes.fetchNextPage()}
                onRetry={() => void notes.refetch()}
              />
            )}
          </>
        )}
      </ScrollView>
      {picking && !!clientId && <NoteShiftPicker clientId={clientId} onClose={() => setPicking(false)} />}
    </SafeAreaView>
  );
}

// ─── Add a note: which shift ──────────────────────────────────────────────

const NOTE_STATUS: Record<string, { label: string; tone: Tone }> = {
  none: { label: "Not written", tone: "warning" },
  draft: { label: "Draft", tone: "info" },
  submitted: { label: "Sent", tone: "success" },
};

/**
 * A note is always about a shift: pick one of the worker's shifts with this person that can take a note now (running,
 * or completed and not yet approved). Opens that shift's notes on this person.
 */
function NoteShiftPicker({ clientId, onClose }: { clientId: string; onClose: () => void }) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const shifts = useQuery({ queryKey: ["participant-note-shifts", clientId], queryFn: () => getNoteShifts(clientId), staleTime: 0, retry: 1 });

  const pick = (shiftId: number) => {
    onClose();
    router.push({ pathname: "/(main)/shift-notes", params: { shiftId: String(shiftId), clientId: String(clientId) } });
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[styles.sheetBackdrop, { backgroundColor: colors.overlay }]} onPress={onClose} accessibilityLabel="Close">
        <Pressable style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + Space.md }]} onPress={() => undefined}>
          <View style={[styles.sheetHandle, { backgroundColor: colors.border }]} />
          <AppText variant="title3">Which shift is it for?</AppText>
          <AppText variant="footnote" color="textSecondary" style={{ marginTop: 2, marginBottom: Space.sm }}>
            Notes are written from a shift&apos;s start until it&apos;s approved.
          </AppText>
          {shifts.isLoading ? (
            <View style={styles.stack}>
              {[0, 1].map((i) => <SkeletonBase key={i} height={56} borderRadius={Radius.md} />)}
            </View>
          ) : shifts.isError ? (
            <EmptyState
              icon="alert-circle-outline"
              tone="danger"
              title="Couldn't load your shifts"
              message={shifts.error instanceof Error ? shifts.error.message : "Please try again."}
              actionLabel="Try again"
              onAction={() => void shifts.refetch()}
            />
          ) : !shifts.data?.length ? (
            <EmptyState
              icon="time-outline"
              title="No shift to write notes for"
              message="Notes can be written on a shift with them once it has started, until it's approved."
            />
          ) : (
            <ScrollView>
              {shifts.data.map((s, i) => {
                const status = NOTE_STATUS[s.note_status] ?? NOTE_STATUS.none;
                return (
                  <Pressable
                    key={s.shift_id}
                    onPress={() => pick(s.shift_id)}
                    style={({ pressed }) => [styles.shiftRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }, pressed && { opacity: 0.7 }]}
                    accessibilityRole="button"
                  >
                    <View style={styles.flex}>
                      <AppText variant="headline">{shiftWhen(s.shift_start, s.shift_end) ?? s.shift}</AppText>
                      <AppText variant="caption" color="textSecondary">
                        {s.shift} · {s.state === "running" ? "On now" : "Completed"}
                      </AppText>
                    </View>
                    <Chip label={status.label} tone={status.tone} />
                    <Icon name="chevron-forward" size={18} color={colors.textTertiary} />
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ─── Header ────────────────────────────────────────────────────────────────

function PersonHeader({ person }: { person: ParticipantDetail }) {
  const { name, preferred } = displayName(person.name, person.preferred_name);
  const birth = formatBirthDate(person.date_of_birth);
  return (
    <View style={styles.header}>
      <Avatar name={name} uri={person.photo_url} size={72} />
      <View style={styles.headerText}>
        <AppText variant="title2">{name}</AppText>
        {preferred && (
          <AppText variant="callout" color="textSecondary">
            Prefers “{preferred}”
          </AppText>
        )}
        {birth && (
          <AppText variant="footnote" color="textSecondary">
            {birth}
          </AppText>
        )}
        {person.key_worker && <Chip label="Key worker" tone="primary" icon="star-outline" style={styles.headerPill} />}
      </View>
    </View>
  );
}

// ─── Info ──────────────────────────────────────────────────────────────────

const SEVERITY: Record<string, { tone: Tone; icon: IconName; label: string }> = {
  critical: { tone: "danger", icon: "warning-outline", label: "Critical" },
  important: { tone: "warning", icon: "alert-circle-outline", label: "Important" },
  info: { tone: "info", icon: "information-circle-outline", label: "Info" },
};

function InfoTab({ person }: { person: ParticipantDetail }) {
  const terms = useTerms();
  const alerts = person.alerts ?? [];
  const goals = person.goals ?? [];
  const livesAt = person.site?.name || person.address?.trim() || null;

  return (
    <View style={styles.tab}>
      {alerts.length > 0 && (
        <Section title="Must know">
          <Card padding={0}>
            {alerts.map((alert, i) => (
              <AlertRow key={`${alert.title}-${i}`} alert={alert} first={i === 0} />
            ))}
          </Card>
        </Section>
      )}

      <Section title="Communication">
        <Card padding={Space.md}>
          <InfoRow label="Language" value={person.preferred_language || "Not recorded"} />
          <InfoRow
            label="Interpreter"
            value={person.interpreter_required ? "Required" : "Not needed"}
            valueColor={person.interpreter_required ? "warning" : "text"}
            isLast={!person.communication_needs}
          />
          {!!person.communication_needs && (
            <View style={styles.stackedRow}>
              <AppText variant="subhead" color="textSecondary">
                Needs
              </AppText>
              <AppText variant="body">{person.communication_needs}</AppText>
            </View>
          )}
        </Card>
      </Section>

      <Section title="Where they live">
        <Card padding={Space.md}>
          <View style={styles.liveRow}>
            <IconBadge icon={person.site ? "home-outline" : "location-outline"} tone="blue" size={40} />
            <View style={styles.flex}>
              {person.site && (
                <AppText variant="caption" color="textSecondary">
                  {terms.site.singular}
                </AppText>
              )}
              <AppText variant="bodyMedium">{livesAt ?? "Not recorded"}</AppText>
              {person.site && !!person.address?.trim() && (
                <AppText variant="footnote" color="textSecondary">
                  {person.address}
                </AppText>
              )}
            </View>
          </View>
        </Card>
      </Section>

      <Section title="Goals">
        {goals.length === 0 ? (
          <AppText variant="callout" color="textSecondary">
            No goals shared yet.
          </AppText>
        ) : (
          <View style={styles.stack}>
            {goals.map((goal) => (
              <Card key={goal.id} padding={Space.md} style={styles.goalCard}>
                <IconBadge icon="flag-outline" tone="violet" size={36} />
                <View style={styles.flex}>
                  {!!goal.domain && (
                    <AppText variant="overline" color="textSecondary">
                      {goal.domain}
                    </AppText>
                  )}
                  <AppText variant="body">{goal.statement}</AppText>
                </View>
              </Card>
            ))}
          </View>
        )}
      </Section>
    </View>
  );
}

/**
 * One thing to know, as a row of the Must know card: a small dot in the severity's colour, the heading and what to
 * know. Only "Critical" is spelled out; the rest read calmly. Rows are split by hairlines, no coloured borders.
 */
function AlertRow({ alert, first }: { alert: ParticipantAlert; first: boolean }) {
  const { colors } = useAppTheme();
  const meta = SEVERITY[alert.severity] ?? SEVERITY.info;
  const { fg } = toneColors(colors, meta.tone);
  return (
    <View
      style={[styles.alertRow, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
      accessible
      accessibilityLabel={`${meta.label}: ${alert.title}. ${alert.details ?? ""}`}
    >
      <View style={[styles.alertDot, { backgroundColor: fg }]} />
      <View style={styles.flex}>
        {alert.severity === "critical" && (
          <AppText variant="caption" style={{ color: fg }}>
            Critical
          </AppText>
        )}
        <AppText variant="headline">{alert.title}</AppText>
        {!!alert.details && (
          <AppText variant="callout" color="textSecondary">
            {alert.details}
          </AppText>
        )}
      </View>
    </View>
  );
}

// ─── Care plan ─────────────────────────────────────────────────────────────

function CarePlanTab({ sections }: { sections: SupportPlanSection[] }) {
  if (sections.length === 0) {
    return (
      <EmptyState
        icon="clipboard-outline"
        title="No care plan yet"
        message="No support plan shared with workers yet."
      />
    );
  }

  return <CarePlanSections sections={sections} />;
}

/**
 * The plan's sections as one list of headings that open in place, one at a time (opening one closes the other), so
 * the worker finds a section without scrolling through the whole plan.
 */
function CarePlanSections({ sections }: { sections: SupportPlanSection[] }) {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState<number | null>(null);

  return (
    <Card padding={0}>
      {sections.map((section, s) => {
        const isOpen = open === s;
        const count = (section.rows ?? []).length + (section.tables ?? []).reduce((n, t) => n + t.rows.length, 0);
        return (
          <View key={`${section.title}-${s}`} style={s > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>
            <Pressable
              onPress={() => setOpen(isOpen ? null : s)}
              style={({ pressed }) => [styles.planHead, pressed && { opacity: 0.7 }]}
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              accessibilityLabel={section.title}
            >
              <View style={styles.flex}>
                <AppText variant="headline">{section.title}</AppText>
                {!isOpen && count > 0 && (
                  <AppText variant="caption" color="textSecondary">
                    {count === 1 ? "1 item" : `${count} items`}
                  </AppText>
                )}
              </View>
              <Icon name={isOpen ? "chevron-up" : "chevron-down"} size={20} color={colors.textTertiary} />
            </Pressable>
            {isOpen && (
              <View style={styles.planBody}>
                {(section.rows ?? []).map(([label, value], i) => (
                  <View key={`r-${i}`} style={styles.stackedRow}>
                    <AppText variant="subhead" color="textSecondary">
                      {label}
                    </AppText>
                    <AppText variant="body">{value || "—"}</AppText>
                  </View>
                ))}
                {(section.tables ?? []).map((table, t) => (
                  <View key={`t-${t}`} style={styles.planTable}>
                    {!!table.label && <AppText variant="headline">{table.label}</AppText>}
                    {table.rows.map((row, r) => (
                      <TableRowCard key={r} head={table.head} row={row} />
                    ))}
                  </View>
                ))}
              </View>
            )}
          </View>
        );
      })}
    </Card>
  );
}

/** A table row stacked for phones: each column's heading above its value. */
function TableRowCard({ head, row }: { head: string[]; row: string[] }) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.tableRow, { backgroundColor: colors.surfaceMuted }]}>
      {row.map((cell, c) => (
        <View key={c} style={styles.tableCell}>
          {!!head[c] && (
            <AppText variant="caption" color="textSecondary">
              {head[c]}
            </AppText>
          )}
          <AppText variant="callout">{cell || "—"}</AppText>
        </View>
      ))}
    </View>
  );
}

// ─── Notes ─────────────────────────────────────────────────────────────────

type NotesTabProps = {
  notes: ParticipantWorkerNote[];
  isLoading: boolean;
  error: unknown;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  onRetry: () => void;
};

function NotesTab({ notes, isLoading, error, hasMore, loadingMore, onLoadMore, onRetry }: NotesTabProps) {
  if (isLoading) {
    return (
      <View style={styles.stack}>
        {[0, 1, 2].map((i) => (
          <SkeletonBase key={i} height={120} borderRadius={Radius.lg} />
        ))}
      </View>
    );
  }
  if (error) {
    return (
      <EmptyState
        icon="alert-circle-outline"
        tone="danger"
        title="Couldn't load your notes"
        message={error instanceof Error ? error.message : "Please try again."}
        actionLabel="Try again"
        onAction={onRetry}
      />
    );
  }
  if (notes.length === 0) {
    return (
      <EmptyState
        icon="create-outline"
        title="No notes yet"
        message="The notes you write on your shifts with them show up here."
      />
    );
  }

  return (
    <View style={styles.stack}>
      {notes.map((note) => (
        <NoteCard key={note.id ?? `${note.shift_id}`} note={note} />
      ))}
      {hasMore && (
        <AppButton
          title="Load more"
          variant="secondary"
          size="compact"
          loading={loadingMore}
          onPress={onLoadMore}
          style={styles.loadMore}
        />
      )}
    </View>
  );
}

/** Shift-local wall clock ("YYYY-MM-DD HH:mm:ss"), shown as-is: no time-zone conversion. */
function parseWallClock(value?: string | null): Date | null {
  const m = value?.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (!m) return null;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  return Number.isNaN(date.getTime()) ? null : date;
}

function shiftWhen(start?: string | null, end?: string | null): string | null {
  const s = parseWallClock(start);
  if (!s) return null;
  const e = parseWallClock(end);
  const day = format(s, "EEE d MMM yyyy");
  const from = format(s, "h:mm a");
  return e ? `${day} · ${from} – ${format(e, "h:mm a")}` : `${day} · ${from}`;
}

function NoteCard({ note }: { note: ParticipantWorkerNote }) {
  const { colors } = useAppTheme();
  const submitted = note.status === "submitted";
  const when = shiftWhen(note.shift_start, note.shift_end);
  const answers = (note.answers ?? []).filter((a) => !!a?.answer?.trim());
  const goals = (note.goals ?? []).filter((g) => g.worked_on);

  return (
    <PressableCard
      accessibilityRole="button"
      accessibilityLabel={`Note for shift ${note.shift ?? note.shift_id}, ${submitted ? "submitted" : "draft"}. Opens the shift.`}
      onPress={() =>
        router.push({ pathname: "/(main)/[shiftId]", params: { shiftId: String(note.shift_id) } })
      }
      radius={Radius.lg}
      padding={Space.md}
      style={styles.note}
    >
      <View style={styles.noteTop}>
        <View style={styles.flex}>
          <AppText variant="headline">{note.shift ?? `Shift ${note.shift_id}`}</AppText>
          {when && (
            <AppText variant="footnote" color="textSecondary">
              {when}
            </AppText>
          )}
        </View>
        <Chip label={submitted ? "Submitted" : "Draft"} tone={submitted ? "success" : "warning"} />
      </View>

      {(note.incident?.happened || note.person_safe === false) && (
        <View style={styles.flagRow}>
          {note.incident?.happened && <Chip label="Incident" tone="danger" icon="warning-outline" />}
          {note.person_safe === false && <Chip label="Not safe" tone="danger" icon="alert-circle-outline" />}
        </View>
      )}

      {answers.map((a, i) => (
        <View key={a.key ?? i} style={styles.answer}>
          {!!a.prompt && (
            <AppText variant="caption" color="textSecondary">
              {a.prompt}
            </AppText>
          )}
          <AppText variant="callout">{a.answer}</AppText>
        </View>
      ))}

      {goals.length > 0 && (
        <View style={styles.answer}>
          <AppText variant="caption" color="textSecondary">
            Goals worked on
          </AppText>
          {goals.map((g) => (
            <View key={g.goal_id} style={styles.goalLine}>
              <Icon name="checkmark-circle-outline" size={16} color={colors.success} />
              <AppText variant="callout" style={styles.flex}>
                {g.statement}
                {g.comment ? ` — ${g.comment}` : ""}
              </AppText>
            </View>
          ))}
        </View>
      )}

      {answers.length === 0 && goals.length === 0 && (
        <AppText variant="footnote" color="textTertiary">
          Nothing written yet.
        </AppText>
      )}

      <View style={styles.openRow}>
        <AppText variant="caption" color="primaryStrong">
          Open shift
        </AppText>
        <Icon name="chevron-forward" size={14} color={colors.primaryStrong} />
      </View>
    </PressableCard>
  );
}

// ─── Shared ────────────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="subhead" color="textSecondary">
        {title}
      </AppText>
      {children}
    </View>
  );
}

function DetailSkeleton() {
  return (
    <View style={styles.stack}>
      <View style={styles.header}>
        <SkeletonBase width={72} height={72} borderRadius={36} />
        <View style={[styles.flex, styles.stack]}>
          <SkeletonBase width="70%" height={22} />
          <SkeletonBase width="40%" height={14} />
        </View>
      </View>
      <SkeletonBase height={48} borderRadius={Radius.full} />
      <SkeletonBase height={140} borderRadius={Radius.lg} />
      <SkeletonBase height={100} borderRadius={Radius.lg} />
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: {
    paddingHorizontal: Space.gutter,
    paddingTop: Space.xs,
    paddingBottom: 60,
    gap: Space.lg,
  },
  flex: { flex: 1 },
  stack: { gap: Space.sm },
  header: { flexDirection: "row", alignItems: "center", gap: Space.md },
  headerText: { flex: 1, gap: 2 },
  headerPill: { marginTop: Space.xxs },
  tab: { gap: Space.lg },
  section: { gap: Space.xs },
  stackedRow: { gap: 2, paddingVertical: Space.sm },
  liveRow: { flexDirection: "row", alignItems: "center", gap: Space.sm },
  goalCard: { flexDirection: "row", alignItems: "flex-start", gap: Space.sm },
  alertRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Space.sm,
    paddingHorizontal: Space.md,
    paddingVertical: Space.sm + 2,
  },
  // Lines the dot up with the heading's first line.
  alertDot: { width: 8, height: 8, borderRadius: 4, marginTop: 8 },
  planHead: { flexDirection: "row", alignItems: "center", gap: Space.sm, minHeight: 52, paddingHorizontal: Space.md },
  planBody: { paddingHorizontal: Space.md, paddingBottom: Space.md, gap: Space.xs },
  shiftRow: { flexDirection: "row", alignItems: "center", gap: Space.sm, minHeight: 60, paddingVertical: Space.sm },
  sheetBackdrop: { flex: 1, justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl, paddingHorizontal: Space.gutter, paddingTop: Space.md, maxHeight: "75%" },
  sheetHandle: { alignSelf: "center", width: 36, height: 4, borderRadius: 2, marginBottom: Space.sm },
  planCard: { gap: Space.xs },
  planTable: { gap: Space.xs, paddingTop: Space.xs },
  tableRow: { borderRadius: Radius.sm, padding: Space.sm, gap: Space.xs },
  tableCell: { gap: 2 },
  note: { gap: Space.sm },
  noteTop: { flexDirection: "row", alignItems: "flex-start", gap: Space.sm },
  flagRow: { flexDirection: "row", flexWrap: "wrap", gap: Space.xs },
  answer: { gap: 2 },
  goalLine: { flexDirection: "row", alignItems: "flex-start", gap: Space.xs },
  openRow: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 2, minHeight: 20 },
  loadMore: { alignSelf: "center", marginTop: Space.xs },
});
