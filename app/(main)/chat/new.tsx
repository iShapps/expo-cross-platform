import { getChatContacts, openDirectChat } from "@/api-queries/chat";
import { AppText, Avatar, Card, EmptyState, ScreenHeader, TextField } from "@/components/design";
import { Radius, Space } from "@/constants/design";
import type { ChatContact } from "@/data-types/chat";
import { useAppTheme } from "@/hooks/use-app-theme";
import { CHAT_KEYS } from "@/hooks/use-chat";
import { useTerms } from "@/hooks/use-tenant-config";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/**
 * New chat with another worker (when the organisation allows it; backend docs/chat-design.md): approved workers who
 * share one of your professions, searchable by name. Someone you've chatted with opens that chat.
 */
export default function NewChatScreen() {
  const { colors } = useAppTheme();
  const terms = useTerms();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [opening, setOpening] = useState<number | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const contacts = useQuery({ queryKey: [...CHAT_KEYS.all, "contacts", q], queryFn: () => getChatContacts(q), staleTime: 60_000 });
  const items = contacts.data?.items ?? [];
  const back = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/chats" as never));

  const open = async (c: ChatContact) => {
    if (c.conversation_id) { router.replace(`/chat/${c.conversation_id}` as never); return; }
    setOpening(c.user_id);
    try {
      const chat = await openDirectChat(c.user_id);
      qc.invalidateQueries({ queryKey: CHAT_KEYS.list });
      if (chat.id) router.replace(`/chat/${chat.id}` as never);
    } catch (e) {
      Alert.alert("Chat isn't available", e instanceof Error ? e.message : "Try again in a moment.");
    } finally {
      setOpening(null);
    }
  };

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]} edges={["top", "bottom"]}>
      <ScreenHeader title="New chat" onBack={back} />
      <View style={styles.top}>
        <TextField icon="search-outline" placeholder={`Search ${terms.worker.plural.toLowerCase()}`} value={search} onChangeText={setSearch}
          autoCorrect={false} autoCapitalize="words" returnKeyType="search" accessibilityLabel={`Search ${terms.worker.plural.toLowerCase()}`} />
        <AppText variant="footnote" color="textSecondary" style={styles.note}>
          {`You can message ${terms.worker.plural.toLowerCase()} who share one of your professions. These chats are private. If you report one, your office can read it.`}
        </AppText>
      </View>
      <FlatList
        data={items}
        keyExtractor={(c) => String(c.user_id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        ListEmptyComponent={contacts.isLoading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: Space.xl }} />
        ) : contacts.isError ? (
          <EmptyState icon="cloud-offline-outline" title="Couldn't load" message="Check your connection and try again." actionLabel="Try again" onAction={() => void contacts.refetch()} />
        ) : (
          <EmptyState icon="people-outline" title={q ? "No one found" : "No one to message yet"}
            message={q ? `No ${terms.worker.plural.toLowerCase()} called "${q}" share a profession with you.` : `When other approved ${terms.worker.plural.toLowerCase()} share one of your professions, you'll find them here.`} />
        )}
        renderItem={({ item, index }) => (
          <Card padding={0} radius={Radius.xl} style={index > 0 ? styles.gap : undefined}>
            <Pressable onPress={() => void open(item)} disabled={opening !== null} accessibilityRole="button" accessibilityLabel={`Message ${item.name}`}
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
              <Avatar name={item.name} uri={item.avatar_url} size={44} />
              <View style={styles.flex}>
                <AppText variant="headline" numberOfLines={1}>{item.name}</AppText>
                {!!item.subtitle && <AppText variant="footnote" color="textSecondary" numberOfLines={1}>{item.subtitle}</AppText>}
              </View>
              {opening === item.user_id && <ActivityIndicator color={colors.primary} />}
            </Pressable>
          </Card>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { paddingHorizontal: Space.md, paddingBottom: Space.sm, gap: Space.sm },
  note: { marginHorizontal: Space.xs },
  list: { paddingHorizontal: Space.md, paddingBottom: Space.xl, flexGrow: 1 },
  gap: { marginTop: Space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: Space.md, paddingHorizontal: Space.md, paddingVertical: Space.md },
});
