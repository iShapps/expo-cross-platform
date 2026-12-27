import { getChat } from "@/api-queries/chat";
import { ChatThread } from "@/components/chat/chat-thread";
import { AppText, ScreenHeader } from "@/components/design";
import { Space } from "@/constants/design";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import React from "react";
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/**
 * One chat, full screen (no tab bar): the office, or another worker. Opened from the Chats list or a chat push;
 * Back goes to Chats (also from a cold start).
 */
export default function ChatScreen() {
  const { colors } = useAppTheme();
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();
  const id = Number(conversationId);
  const chat = useQuery({ queryKey: ["chat", "one", id], queryFn: () => getChat(id), enabled: id > 0 });
  const party = chat.data?.party;
  const office = party?.type === "office";

  const back = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/chats" as never));

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.surface }]} edges={["top", "bottom"]}>
      <ScreenHeader title={party?.name ?? "Chat"} onBack={back} />
      {office && party?.subtitle ? (
        <AppText variant="footnote" color="textSecondary" align="center" style={styles.subtitle}>{party.subtitle}</AppText>
      ) : null}
      {chat.isError ? (
        <View style={styles.center}>
          <AppText variant="body" color="textSecondary" align="center">This chat isn&apos;t available.</AppText>
        </View>
      ) : id > 0 ? (
        <ChatThread conversationId={id} placeholder={office ? "Message the office" : "Message"} showNames={office} />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  subtitle: { marginTop: -Space.xs, marginBottom: Space.sm },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: Space.lg },
});
