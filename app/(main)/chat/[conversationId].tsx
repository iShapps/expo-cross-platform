import { blockChat, getChat, reportChat, unblockChat } from "@/api-queries/chat";
import { ChatThread } from "@/components/chat/chat-thread";
import { IshappsAiLogo } from "@/components/chat/ishappsai-logo";
import { AppButton, AppText, IconButton, ScreenHeader, TextField } from "@/components/design";
import { FontFamily, Radius, Space } from "@/constants/design";
import type { ChatReportReason } from "@/data-types/chat";
import { useAppTheme } from "@/hooks/use-app-theme";
import { CHAT_KEYS } from "@/hooks/use-chat";
import { useTerms } from "@/hooks/use-tenant-config";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const REASONS: { key: ChatReportReason; label: string }[] = [
  { key: "harassment", label: "Harassment or bullying" },
  { key: "inappropriate", label: "Inappropriate messages" },
  { key: "spam", label: "Spam or selling" },
  { key: "other", label: "Something else" },
];

/**
 * One chat, full screen (no tab bar): the office, or another worker. Opened from the Chats list or a chat push;
 * Back goes to Chats (also from a cold start). With another worker: ⋯ blocks (quietly) or reports the chat.
 */
export default function ChatScreen() {
  const { colors } = useAppTheme();
  const terms = useTerms();
  const qc = useQueryClient();
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();
  const id = Number(conversationId);
  const key = ["chat", "one", id];
  const chat = useQuery({ queryKey: key, queryFn: () => getChat(id), enabled: id > 0 });
  const party = chat.data?.party;
  const office = party?.type === "office";
  const direct = chat.data?.type === "direct";
  const blocked = chat.data?.blocked === true;
  const [reporting, setReporting] = useState(false);

  const back = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/chats" as never));
  const name = party?.name ?? "them";
  const first = name.split(" ")[0];

  const setBlocked = async (on: boolean) => {
    try {
      const next = on ? await blockChat(id) : await unblockChat(id);
      qc.setQueryData(key, next);
      qc.invalidateQueries({ queryKey: CHAT_KEYS.all });
    } catch (e) {
      Alert.alert("Something went wrong", e instanceof Error ? e.message : "Try again in a moment.");
    }
  };

  const menu = () => {
    Alert.alert(name, undefined, [
      blocked
        ? { text: `Unblock ${first}`, onPress: () => void setBlocked(false) }
        : {
            text: `Block ${first}`,
            onPress: () => Alert.alert(`Block ${first}?`, `You won't get their messages. They aren't told, and you can unblock them here later.`, [
              { text: "Cancel", style: "cancel" },
              { text: "Block", style: "destructive", onPress: () => void setBlocked(true) },
            ]),
          },
      { text: "Report", style: "destructive", onPress: () => setReporting(true) },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.surface }]} edges={["top", "bottom"]}>
      <ScreenHeader
        title={party?.name ?? "Chat"}
        onBack={back}
        right={direct ? <IconButton icon="ellipsis-horizontal" accessibilityLabel="Block or report" variant="plain" onPress={menu} /> : undefined}
      />
      {office && party?.subtitle ? (
        <AppText variant="footnote" color="textSecondary" align="center" style={styles.subtitle}>{party.subtitle}</AppText>
      ) : direct && party?.subtitle ? (
        <AppText variant="footnote" color="textSecondary" align="center" style={styles.subtitle}>{party.subtitle}</AppText>
      ) : null}
      {office && chat.data?.ai_helper && (
        <View style={[styles.banner, { backgroundColor: colors.surfaceMuted }]}>
          <IshappsAiLogo size={18} />
          <AppText variant="footnote" color="textSecondary" style={styles.flex}>iShappsAI answers first and the office can read this chat. Ask for a person any time.</AppText>
        </View>
      )}
      {direct && blocked && (
        <View style={[styles.banner, { backgroundColor: colors.surfaceMuted }]}>
          <AppText variant="footnote" color="textSecondary" style={styles.flex}>{`You blocked ${first}. You won't get their messages.`}</AppText>
          <Pressable onPress={() => void setBlocked(false)} accessibilityRole="button" hitSlop={8}>
            <AppText variant="footnote" style={{ color: colors.primaryStrong, fontFamily: FontFamily.semibold }}>Unblock</AppText>
          </Pressable>
        </View>
      )}
      {chat.isError ? (
        <View style={styles.center}>
          <AppText variant="body" color="textSecondary" align="center">This chat isn&apos;t available.</AppText>
        </View>
      ) : id > 0 ? (
        <ChatThread conversationId={id} placeholder={office ? "Message the office" : "Message"} showNames={office} otherReadUpTo={chat.data?.other_read_up_to ?? null} />
      ) : null}

      <ReportSheet
        visible={reporting} name={first} workers={terms.worker.plural.toLowerCase()}
        onClose={() => setReporting(false)}
        onSend={async (reason, note) => {
          const next = await reportChat(id, reason, note);
          qc.setQueryData(key, next);
          qc.invalidateQueries({ queryKey: CHAT_KEYS.all });
          setReporting(false);
          Alert.alert("Thanks for telling us", `Your office can now read this chat. ${first} is blocked, so you won't get their messages.`);
        }}
      />
    </SafeAreaView>
  );
}

/** Report: a reason, an optional note for the office, Send. Reporting also blocks. */
function ReportSheet({ visible, name, workers, onClose, onSend }: {
  visible: boolean; name: string; workers: string; onClose: () => void; onSend: (reason: ChatReportReason, note: string) => Promise<void>;
}) {
  const { colors } = useAppTheme();
  const [reason, setReason] = useState<ChatReportReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => { setReason(null); setNote(""); setError(null); onClose(); };
  const send = async () => {
    if (!reason) return;
    setBusy(true);
    setError(null);
    try {
      await onSend(reason, note.trim());
      setReason(null);
      setNote("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't send this. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={[styles.sheetBackdrop, { backgroundColor: colors.overlay }]}>
        <Pressable style={styles.flex} onPress={close} accessibilityLabel="Close" />
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetContent}>
            <AppText variant="title3">{`Report ${name}`}</AppText>
            <AppText variant="callout" color="textSecondary">
              {`Your office will be able to read this chat. ${name} isn't told, and they'll be blocked. Chats between ${workers} are otherwise private.`}
            </AppText>
            <View style={styles.reasons}>
              {REASONS.map((r) => {
                const on = reason === r.key;
                return (
                  <Pressable key={r.key} onPress={() => setReason(r.key)} accessibilityRole="radio" accessibilityState={{ checked: on }}
                    style={[styles.reason, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primarySoft : colors.surface }]}>
                    <View style={[styles.radio, { borderColor: on ? colors.primary : colors.textTertiary }]}>
                      {on && <View style={[styles.radioDot, { backgroundColor: colors.primary }]} />}
                    </View>
                    <AppText variant="body">{r.label}</AppText>
                  </Pressable>
                );
              })}
            </View>
            <TextField label="Anything else the office should know? (optional)" value={note} onChangeText={setNote} multiline maxLength={1000} error={error} />
            <View style={styles.actions}>
              <AppButton title="Cancel" variant="outline" onPress={close} style={styles.flex} />
              <AppButton title="Send report" onPress={() => void send()} disabled={!reason} loading={busy} style={styles.flex} />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  subtitle: { marginTop: -Space.xs, marginBottom: Space.sm },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: Space.lg },
  banner: { flexDirection: "row", alignItems: "center", gap: Space.md, marginHorizontal: Space.md, marginBottom: Space.sm, paddingHorizontal: Space.md, paddingVertical: Space.sm, borderRadius: Radius.lg },
  sheetBackdrop: { flex: 1, justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: Radius.xxl, borderTopRightRadius: Radius.xxl, maxHeight: "90%" },
  sheetContent: { padding: Space.xl, gap: Space.md },
  reasons: { gap: Space.sm },
  reason: { flexDirection: "row", alignItems: "center", gap: Space.md, padding: Space.md, borderRadius: Radius.lg, borderWidth: 1 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  actions: { flexDirection: "row", gap: Space.sm, marginTop: Space.sm },
});
