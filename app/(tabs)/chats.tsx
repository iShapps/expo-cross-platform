import { openOfficeChat } from "@/api-queries/chat";
import { ChatThread, timeOf } from "@/components/chat/chat-thread";
import { AppButton, AppText, Avatar, Card, EmptyState, Icon } from "@/components/design";
import TabsHeader from "@/components/shared/tabs-header";
import { FontFamily, Radius, Space } from "@/constants/design";
import type { ChatConversation } from "@/data-types/chat";
import { useAppTheme } from "@/hooks/use-app-theme";
import { CHAT_KEYS, useChatEnabled, useChatList } from "@/hooks/use-chat";
import { useTerms } from "@/hooks/use-tenant-config";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/**
 * Chats (module chat; backend docs/chat-design.md). The office is one contact: any of its admins replies, under
 * their name. While the organisation doesn't let workers chat with each other, Chats is the office chat itself;
 * otherwise a list with the office pinned at the top and other workers below.
 */
export default function ChatsTab() {
  const enabled = useChatEnabled();
  const terms = useTerms();
  const { colors } = useAppTheme();
  const qc = useQueryClient();
  const list = useChatList();
  const tabBar = useBottomTabBarHeight();
  const office = list.data?.items.find((c) => c.party.type === "office") ?? null;
  const others = list.data?.items.filter((c) => c.party.type !== "office") ?? [];
  const [officeId, setOfficeId] = useState<number | null>(null);
  const [openError, setOpenError] = useState(false);

  // The office chat exists from the first open, so it can be written in straight away.
  useEffect(() => {
    if (!list.data) return;
    if (office?.id) { setOfficeId(office.id); return; }
    openOfficeChat()
      .then((c) => { setOfficeId(c.id); qc.invalidateQueries({ queryKey: CHAT_KEYS.list }); })
      .catch(() => setOpenError(true));
  }, [list.data, office?.id, qc]);

  if (!enabled) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]} edges={["top"]}>
        <TabsHeader title="Chats" />
        <EmptyState icon="chatbubble-ellipses-outline" title="Chat isn't on" message="Your organisation hasn't switched on chat yet." />
      </SafeAreaView>
    );
  }

  // The office chat, right here (no list, no back button).
  if (list.data && !list.data.worker_to_worker) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: colors.surface }]} edges={["top"]}>
        <OfficeHeader subtitle={office?.party.subtitle ?? null} />
        {officeId ? (
          <ChatThread conversationId={officeId} placeholder="Message the office" showNames otherReadUpTo={office?.other_read_up_to ?? null} bottomInset={Platform.OS === "ios" ? tabBar : 0} />
        ) : openError ? (
          <EmptyState icon="cloud-offline-outline" title="Chat isn't available" message="Check your connection and try again." actionLabel="Try again" onAction={() => { setOpenError(false); void list.refetch(); }} />
        ) : (
          <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
        )}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]} edges={["top"]}>
      <TabsHeader title="Chats" />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: tabBar + Space.lg }]}
        refreshControl={<RefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} />}
      >
        {list.isLoading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: Space.xl }} />
        ) : list.isError ? (
          <EmptyState icon="cloud-offline-outline" title="Chats aren't available" message="Check your connection and try again." actionLabel="Try again" onAction={() => void list.refetch()} />
        ) : (
          <>
            <Card padding={0} radius={Radius.xl} raised>
              <Row c={office ?? officeFallback()} onPress={() => officeId && router.push(`/chat/${officeId}` as never)} office />
            </Card>
            <View style={styles.sectionRow}>
              <AppText variant="headline" style={styles.flex}>{terms.worker.plural}</AppText>
              <AppButton title="New chat" variant="outline" onPress={() => router.push("/chat/new" as never)} style={styles.newButton} />
            </View>
            {others.length > 0 ? (
              <Card padding={0} radius={Radius.xl}>
                {others.map((c, i) => (
                  <Row key={c.id ?? i} c={c} last={i === others.length - 1} onPress={() => c.id && router.push(`/chat/${c.id}` as never)} />
                ))}
              </Card>
            ) : (
              <AppText variant="footnote" color="textSecondary" style={styles.hint}>
                {`Message other ${terms.worker.plural.toLowerCase()} who share one of your professions. These chats are private unless one of you reports it.`}
              </AppText>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function OfficeHeader({ subtitle }: { subtitle: string | null }) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.officeHeader, { borderBottomColor: colors.border }]}>
      <View style={[styles.officeIcon, { backgroundColor: colors.primarySoft }]}>
        <Icon name="headset-outline" size={24} color={colors.primaryStrong} />
      </View>
      <View style={styles.flex}>
        <AppText variant="title3" accessibilityRole="header">The office</AppText>
        {!!subtitle && <AppText variant="footnote" color="textSecondary" numberOfLines={1}>{subtitle}</AppText>}
      </View>
    </View>
  );
}

function officeFallback(): ChatConversation {
  return { id: null, type: "office", party: { type: "office", id: null, name: "The office", subtitle: null, avatar_url: null }, last_message: null, unread_count: 0 };
}

function Row({ c, onPress, office = false, last = true }: { c: ChatConversation; onPress: () => void; office?: boolean; last?: boolean }) {
  const { colors } = useAppTheme();
  const m = c.last_message;
  const preview = !m ? "Message the office any time" : m.deleted ? "Message deleted" : `${m.from_me ? "You: " : office && m.sender_name ? `${m.sender_name.split(" ")[0]}: ` : ""}${m.body ?? ""}`;
  const unread = c.unread_count > 0;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${c.party.name}${unread ? `, ${c.unread_count} unread` : ""}`}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
      {office ? (
        <View style={[styles.officeIcon, { backgroundColor: colors.primarySoft }]}>
          <Icon name="headset-outline" size={24} color={colors.primaryStrong} />
        </View>
      ) : (
        <Avatar name={c.party.name} uri={c.party.avatar_url} size={48} />
      )}
      <View style={styles.flex}>
        <View style={styles.rowTop}>
          <AppText variant="headline" numberOfLines={1} style={styles.flex}>{c.party.name}</AppText>
          <AppText variant="caption" style={{ color: unread ? colors.primaryStrong : colors.textTertiary }}>{timeOf(m?.created_at ?? null)}</AppText>
        </View>
        <View style={styles.rowTop}>
          <AppText variant="footnote" color={unread ? "text" : "textSecondary"} numberOfLines={1} style={[styles.flex, m?.deleted && { fontStyle: "italic" }]}>{preview}</AppText>
          {unread && (
            <View style={[styles.badge, { backgroundColor: colors.primaryStrong }]}>
              <AppText variant="caption" style={{ color: colors.textOnPrimary, fontFamily: FontFamily.semibold }}>{c.unread_count > 99 ? "99+" : c.unread_count}</AppText>
            </View>
          )}
        </View>
      </View>
      {!last && <View style={[styles.divider, { backgroundColor: colors.border }]} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { paddingHorizontal: Space.md, gap: Space.sm },
  sectionRow: { flexDirection: "row", alignItems: "center", gap: Space.sm, marginTop: Space.lg, marginBottom: Space.xs, marginLeft: Space.xs },
  newButton: { minWidth: 120 },
  hint: { marginHorizontal: Space.xs },
  officeHeader: { flexDirection: "row", alignItems: "center", gap: Space.md, paddingHorizontal: Space.md, paddingVertical: Space.md, borderBottomWidth: StyleSheet.hairlineWidth },
  officeIcon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: Space.md, paddingHorizontal: Space.md, paddingVertical: Space.md },
  rowTop: { flexDirection: "row", alignItems: "center", gap: Space.sm },
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
  divider: { position: "absolute", bottom: 0, right: 0, left: Space.md + 48 + Space.md, height: StyleSheet.hairlineWidth },
});
