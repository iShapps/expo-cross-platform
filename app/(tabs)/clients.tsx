import { AppText, Avatar, Chip, EmptyState, Icon, PressableCard } from "@/components/design";
import TabsHeader from "@/components/shared/tabs-header";
import { SkeletonBase } from "@/components/skeletons";
import { Radius, Space } from "@/constants/design";
import type { ParticipantCard } from "@/data-types/participants";
import { useAppTheme } from "@/hooks/use-app-theme";
import { displayName, formatBirthDate, useParticipants } from "@/hooks/use-participants";
import { useShowsClients, useTerms } from "@/hooks/use-tenant-config";
import { router } from "expo-router";
import React from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/**
 * The people this worker supports (the organisation's term, e.g. "Clients").
 * Providers only: the tab is hidden unless broadcast is off and the
 * participants module is on.
 */
export default function ClientsScreen() {
  const { colors } = useAppTheme();
  const terms = useTerms();
  const showsClients = useShowsClients();
  const { data, isLoading, isError, error, refetch, isRefetching } = useParticipants(showsClients);
  const people = data ?? [];

  return (
    <SafeAreaView edges={["top"]} style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <TabsHeader title={terms.participant.plural} />
      <FlatList
        data={isLoading ? [] : people}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => <ClientRow person={item} />}
        ItemSeparatorComponent={Gap}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshing={isRefetching}
        onRefresh={() => void refetch()}
        ListHeaderComponent={isLoading ? <ListSkeleton /> : null}
        ListEmptyComponent={
          isLoading ? null : isError ? (
            <EmptyState
              icon="alert-circle-outline"
              tone="danger"
              title={`Couldn't load your ${terms.participant.plural.toLowerCase()}`}
              message={error instanceof Error ? error.message : "Please try again."}
              actionLabel="Try again"
              onAction={() => void refetch()}
            />
          ) : (
            <EmptyState
              icon="people-outline"
              title={`No ${terms.participant.plural.toLowerCase()} yet`}
              message="You're not on anyone's support team yet. The office adds you."
            />
          )
        }
      />
    </SafeAreaView>
  );
}

function ClientRow({ person }: { person: ParticipantCard }) {
  const { colors } = useAppTheme();
  const { name, preferred } = displayName(person.name, person.preferred_name);
  const birth = formatBirthDate(person.date_of_birth);

  return (
    <PressableCard
      accessibilityRole="button"
      accessibilityLabel={`${name}${person.key_worker ? ", key worker" : ""}`}
      onPress={() =>
        router.push({ pathname: "/(main)/client/[clientId]", params: { clientId: String(person.id) } })
      }
      radius={Radius.lg}
      padding={Space.md}
      style={styles.row}
    >
      <Avatar name={name} uri={person.photo_url} size={52} />
      <View style={styles.rowText}>
        <AppText variant="headline" numberOfLines={1}>
          {name}
        </AppText>
        {preferred && (
          <AppText variant="footnote" color="textSecondary" numberOfLines={1}>
            Prefers “{preferred}”
          </AppText>
        )}
        {birth && (
          <AppText variant="footnote" color="textSecondary" numberOfLines={1}>
            {birth}
          </AppText>
        )}
        {person.key_worker && <Chip label="Key worker" tone="primary" icon="star-outline" style={styles.pill} />}
      </View>
      <Icon name="chevron-forward" size={18} color={colors.textTertiary} />
    </PressableCard>
  );
}

function ListSkeleton() {
  return (
    <View style={styles.skeletons}>
      {[0, 1, 2, 3].map((i) => (
        <SkeletonBase key={i} height={88} borderRadius={Radius.lg} />
      ))}
    </View>
  );
}

const Gap = () => <View style={{ height: Space.sm }} />;

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  listContent: {
    flexGrow: 1,
    paddingHorizontal: Space.gutter,
    paddingTop: Space.xs,
    paddingBottom: 120,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Space.sm,
    minHeight: 72,
  },
  rowText: { flex: 1, gap: 2 },
  pill: { marginTop: Space.xxs },
  skeletons: { gap: Space.sm },
});
