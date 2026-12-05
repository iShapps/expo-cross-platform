import { postShiftNotes } from "@/api-queries/shift-notes";
import {
  AppButton,
  AppText,
  Avatar,
  Card,
  Chip,
  Icon,
} from "@/components/design";
import { Radius, Space, Touch } from "@/constants/design";
import type { IShift } from "@/data-types/shifts";
import type { ShiftNoteStatus } from "@/data-types/shift-notes";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useTerms } from "@/hooks/use-tenant-config";
import {
  formatDob,
  NOT_ON_TEAM_REASON,
  noteStatusChip,
  shiftHasNotes,
  shiftNotesQueryKey,
  shiftParticipants,
} from "@/utils/shift-notes";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";

type Row = {
  id: number;
  name: string;
  preferredName?: string | null;
  photoUrl?: string | null;
  dob?: string | null;
  status: ShiftNoteStatus | null | undefined;
  reason?: string | null;
};

/**
 * Notes card on the shift details screen: each person on the shift with
 * their photo, name, date of birth and the worker's note status. People the
 * worker can't write for show the server's reason. Hidden on shifts without
 * people and when the organisation has notes switched off.
 */
export function ShiftNotesCard({ shift }: { shift: IShift }) {
  const { colors } = useAppTheme();
  const terms = useTerms();
  const participants = shiftParticipants(shift);
  const notesOn = shiftHasNotes(shift);

  const { data } = useQuery({
    queryKey: shiftNotesQueryKey(shift.id),
    queryFn: () => postShiftNotes(shift.id),
    enabled: notesOn,
    staleTime: 30 * 1000,
  });
  const notes = data?.status ? data.data ?? null : null;

  if (!notesOn || notes?.mode === "off") return null;

  const rows: Row[] = notes
    ? notes.participants.map((p) => ({
        id: p.id,
        name: p.name,
        preferredName: p.preferred_name,
        photoUrl: p.photo_url,
        dob: p.date_of_birth,
        status: p.note_status,
        reason: p.can_write ? null : p.reason,
      }))
    : participants.map((p) => ({
        id: p.id,
        name: p.name,
        preferredName: p.preferred_name,
        photoUrl: p.photo_url,
        dob: p.date_of_birth,
        status: p.note_status,
        reason: p.on_team === false ? NOT_ON_TEAM_REASON : null,
      }));

  if (rows.length === 0) return null;

  const openNotes = (clientId?: number) =>
    router.push({
      pathname: "/(main)/shift-notes",
      params: {
        shiftId: String(shift.id),
        ...(clientId ? { clientId: String(clientId) } : {}),
      },
    });

  const lockedReason = notes && !notes.can_write ? notes.locked_reason : null;

  return (
    <>
      <AppText variant="overline" color="textTertiary" style={styles.sectionLabel}>
        {`${terms.participant.singular} notes`}
      </AppText>
      <Card radius={Radius.xl} padding={0}>
        {rows.map((row, index) => {
          const chip = noteStatusChip(row.status);
          const dob = formatDob(row.dob);
          return (
            <Pressable
              key={row.id}
              onPress={() => openNotes(row.id)}
              accessibilityRole="button"
              accessibilityLabel={`${row.name}, ${chip.label}`}
              accessibilityHint="Opens the notes for this person"
              style={({ pressed }) => [
                styles.row,
                pressed && { backgroundColor: colors.surfaceMuted },
                index < rows.length - 1 && {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: colors.border,
                },
              ]}
            >
              <Avatar name={row.name} uri={row.photoUrl} size={44} />
              <View style={styles.text}>
                <AppText variant="bodyMedium" numberOfLines={1}>
                  {row.name}
                </AppText>
                {(!!row.preferredName || !!dob) && (
                  <AppText variant="footnote" color="textSecondary" numberOfLines={1}>
                    {[row.preferredName ? `Prefers ${row.preferredName}` : null, dob ? `Born ${dob}` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </AppText>
                )}
                {!!row.reason && (
                  <View style={styles.reasonRow}>
                    <Icon name="information-circle-outline" size={14} color={colors.warning} />
                    <AppText variant="caption" color="warning" style={styles.flex}>
                      {row.reason}
                    </AppText>
                  </View>
                )}
              </View>
              <Chip label={chip.label} tone={chip.tone} />
            </Pressable>
          );
        })}
        <View style={[styles.footer, { borderTopColor: colors.border }]}>
          {!!lockedReason && (
            <AppText variant="footnote" color="textSecondary">
              {lockedReason}
            </AppText>
          )}
          <AppButton
            title={notes && !notes.can_write ? "View notes" : "Write notes"}
            icon="create-outline"
            variant="secondary"
            size="compact"
            fullWidth
            onPress={() => openNotes()}
          />
        </View>
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  sectionLabel: {
    marginTop: Space.xs,
    marginBottom: -Space.xs,
    paddingHorizontal: Space.xxs,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Space.sm,
    paddingHorizontal: Space.md,
    paddingVertical: Space.sm,
    minHeight: Touch.min + Space.sm,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  reasonRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 4,
    marginTop: 2,
  },
  flex: {
    flex: 1,
  },
  footer: {
    padding: Space.md,
    gap: Space.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
