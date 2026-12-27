import { deleteChatMessage, getChatMessages, markChatRead, sendChatMessage } from "@/api-queries/chat";
import { AppText, Icon } from "@/components/design";
import { FontFamily, Radius, Space } from "@/constants/design";
import type { ChatMessage } from "@/data-types/chat";
import { useAppTheme } from "@/hooks/use-app-theme";
import { CHAT_KEYS, onChatResync, onChatSignal } from "@/hooks/use-chat";
import { useIsFocused } from "@react-navigation/native";
import { useQueryClient } from "@tanstack/react-query";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";

const PAGE = 30;
const MAX = 4000;
/** Unsent drafts per conversation while the app is open. */
const drafts = new Map<number, string>();

interface Pending {
  client_uuid: string;
  body: string;
  status: "sending" | "failed";
  created_at: string;
}

type Row =
  | { kind: "message"; key: string; m: ChatMessage }
  | { kind: "pending"; key: string; p: Pending }
  | { kind: "day"; key: string; label: string };

interface Props {
  conversationId: number;
  placeholder: string;
  /** Names over bubbles: the office's admins in the office chat; none in a chat between two workers. */
  showNames: boolean;
  /** Space the screen keeps under the box (the tab bar when Chats is the office chat itself). */
  bottomInset?: number;
}

/**
 * One conversation, newest at the bottom (an inverted list): older messages load as you scroll up, a sent message
 * shows at once (Not sent · Tap to retry, with the same id), long-press your own to delete it. Read is marked only
 * while this screen is in front, the app is active and the newest message is on screen.
 */
export function ChatThread({ conversationId, placeholder, showNames, bottomInset = 0 }: Props) {
  const { colors } = useAppTheme();
  const qc = useQueryClient();
  const focused = useIsFocused();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [draft, setDraft] = useState(drafts.get(conversationId) ?? "");
  const [atBottom, setAtBottom] = useState(true);
  const [unseen, setUnseen] = useState(false);
  const [active, setActive] = useState(AppState.currentState === "active");
  const list = useRef<FlatList<Row>>(null);
  const held = useRef<ChatMessage[]>([]);
  held.current = messages;
  const lastRead = useRef(0);
  const catching = useRef(false);

  const merge = useCallback((incoming: ChatMessage[]) => {
    if (incoming.length === 0) return;
    setMessages((prev) => {
      const byId = new Map(prev.map((m) => [m.id, m]));
      incoming.forEach((m) => byId.set(m.id, m));
      return [...byId.values()].sort((a, b) => a.id - b.id);
    });
    const uuids = new Set(incoming.map((m) => m.client_uuid));
    setPending((prev) => prev.filter((p) => !uuids.has(p.client_uuid)));
  }, []);

  const loadNewest = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const page = await getChatMessages(conversationId, { limit: PAGE });
      setMessages(page.items);
      setHasOlder(page.has_more);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [conversationId]);

  useEffect(() => {
    setMessages([]);
    setPending([]);
    setDraft(drafts.get(conversationId) ?? "");
    lastRead.current = 0;
    void loadNewest();
  }, [conversationId, loadNewest]);

  const catchUp = useCallback(async () => {
    if (catching.current) return;
    catching.current = true;
    try {
      let after = held.current[held.current.length - 1]?.id ?? 0;
      for (let i = 0; i < 20; i++) {
        const page = await getChatMessages(conversationId, { after_id: after, limit: 100 });
        merge(page.items);
        if (!page.has_more || page.items.length === 0) break;
        after = page.items[page.items.length - 1].id;
      }
    } catch {
      /* the next signal or return to the app tries again */
    } finally {
      catching.current = false;
    }
  }, [conversationId, merge]);

  useEffect(() => onChatSignal((s) => {
    if (s.conversation_id !== conversationId || s.event !== "chat.message") return;
    if (s.kind === "deleted" && s.message_id) {
      getChatMessages(conversationId, { after_id: s.message_id - 1, limit: 1 }).then((p) => merge(p.items)).catch(() => undefined);
    } else {
      void catchUp();
    }
  }), [conversationId, catchUp, merge]);

  useEffect(() => onChatResync(() => void catchUp()), [catchUp]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => setActive(s === "active"));
    return () => sub.remove();
  }, []);

  const loadOlder = async () => {
    if (loadingOlder || !hasOlder || messages.length === 0) return;
    setLoadingOlder(true);
    try {
      const page = await getChatMessages(conversationId, { before_id: messages[0].id, limit: PAGE });
      merge(page.items);
      setHasOlder(page.has_more);
    } catch {
      /* try again on the next scroll */
    } finally {
      setLoadingOlder(false);
    }
  };

  // A new message from the other side while you've scrolled up: don't move you; offer "New messages".
  const lastId = messages[messages.length - 1]?.id ?? 0;
  const prevLast = useRef(0);
  useEffect(() => {
    if (lastId > prevLast.current && prevLast.current > 0 && !atBottom) {
      const newest = messages[messages.length - 1];
      if (newest && !newest.from_me) setUnseen(true);
    }
    prevLast.current = lastId;
  }, [lastId, messages, atBottom]);

  // Read: only in front, active, and at the newest message.
  useEffect(() => {
    if (!focused || !active || !atBottom || loading || lastId <= lastRead.current) return;
    lastRead.current = lastId;
    markChatRead(conversationId, lastId)
      .then(() => qc.invalidateQueries({ queryKey: CHAT_KEYS.all }))
      .catch(() => { lastRead.current = 0; });
  }, [focused, active, atBottom, loading, lastId, conversationId, qc]);

  const deliver = useCallback(async (p: Pending) => {
    try {
      merge([await sendChatMessage(conversationId, p.body, p.client_uuid)]);
      qc.invalidateQueries({ queryKey: CHAT_KEYS.all });
    } catch {
      setPending((prev) => prev.map((x) => (x.client_uuid === p.client_uuid ? { ...x, status: "failed" } : x)));
    }
  }, [conversationId, merge, qc]);

  const send = () => {
    const body = draft.trim();
    if (!body || body.length > MAX) return;
    const p: Pending = { client_uuid: newUuid(), body, status: "sending", created_at: new Date().toISOString() };
    setPending((prev) => [...prev, p]);
    setDraft("");
    drafts.delete(conversationId);
    list.current?.scrollToOffset({ offset: 0, animated: true });
    void deliver(p);
  };

  const retry = (p: Pending) => {
    setPending((prev) => prev.map((x) => (x.client_uuid === p.client_uuid ? { ...x, status: "sending" } : x)));
    void deliver({ ...p, status: "sending" });
  };

  const askDelete = (m: ChatMessage) => {
    Alert.alert("Delete this message?", 'Everyone in this chat will see "This message was deleted" instead.', [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          deleteChatMessage(conversationId, m.id)
            .then((u) => { merge([u]); qc.invalidateQueries({ queryKey: CHAT_KEYS.all }); })
            .catch(() => Alert.alert("Couldn't delete it", "Check your connection and try again."));
        },
      },
    ]);
  };

  // Inverted list: newest first, with a day label after (above) each day's oldest message.
  const rows = useMemo<Row[]>(() => {
    const all: { at: string | null; row: Row }[] = [
      ...messages.map((m) => ({ at: m.created_at, row: { kind: "message", key: `m${m.id}`, m } as Row })),
      ...pending.map((p) => ({ at: p.created_at, row: { kind: "pending", key: `p${p.client_uuid}`, p } as Row })),
    ];
    const out: Row[] = [];
    all.forEach((x, i) => {
      const prev = all[i - 1];
      if (!prev || dayKey(prev.at) !== dayKey(x.at)) out.push({ kind: "day", key: `d${dayKey(x.at)}`, label: dayLabel(x.at) });
      out.push(x.row);
    });
    return out.reverse();
  }, [messages, pending]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const bottom = e.nativeEvent.contentOffset.y < 40;
    if (bottom !== atBottom) setAtBottom(bottom);
    if (bottom) setUnseen(false);
  };

  const renderItem = ({ item, index }: { item: Row; index: number }) => {
    if (item.kind === "day") {
      return (
        <View style={styles.dayWrap}>
          <View style={[styles.dayPill, { backgroundColor: colors.surfaceSunken }]}>
            <AppText variant="caption" color="textSecondary">{item.label}</AppText>
          </View>
        </View>
      );
    }
    if (item.kind === "pending") {
      return (
        <View style={[styles.bubbleRow, styles.right]}>
          <View style={[styles.bubble, { backgroundColor: colors.primarySoft, opacity: item.p.status === "sending" ? 0.7 : 1 }]}>
            <AppText variant="body">{item.p.body}</AppText>
          </View>
          {item.p.status === "sending" ? (
            <AppText variant="caption" color="textTertiary" style={styles.time}>Sending…</AppText>
          ) : (
            <Pressable onPress={() => retry(item.p)} accessibilityRole="button" accessibilityLabel="Not sent. Tap to retry">
              <AppText variant="caption" color="danger" style={styles.time}>Not sent · Tap to retry</AppText>
            </Pressable>
          )}
        </View>
      );
    }
    const m = item.m;
    // In the inverted list the item after this one (index + 1) is the message above it.
    const above = rows[index + 1];
    const sameAsAbove = above?.kind === "message" && above.m.sender.id === m.sender.id;
    const right = m.from_my_side;
    return (
      <View style={[styles.bubbleRow, right ? styles.right : styles.left, { marginTop: sameAsAbove ? 4 : Space.md }]}>
        {showNames && !right && !sameAsAbove && !!m.sender.name && (
          <AppText variant="caption" style={[styles.name, { color: colors.primaryStrong }]}>{m.sender.name}</AppText>
        )}
        <Pressable
          onLongPress={m.from_me && !m.deleted ? () => askDelete(m) : undefined}
          delayLongPress={350}
          accessibilityHint={m.from_me && !m.deleted ? "Long-press to delete" : undefined}
          style={[styles.bubble, right ? { backgroundColor: colors.primarySoft } : { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth }]}
        >
          {m.deleted ? (
            <AppText variant="footnote" color="textSecondary" style={styles.deleted}>This message was deleted</AppText>
          ) : (
            <AppText variant="body" selectable>{m.body}</AppText>
          )}
        </Pressable>
        <AppText variant="caption" color="textTertiary" style={styles.time}>{timeOf(m.created_at)}</AppText>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={0}>
      <View style={[styles.flex, { backgroundColor: colors.background }]}>
        {loading ? (
          <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
        ) : error ? (
          <View style={styles.center}>
            <AppText variant="body" color="textSecondary" align="center">We couldn&apos;t load this chat.</AppText>
            <Pressable onPress={() => void loadNewest()} style={styles.retry} accessibilityRole="button">
              <AppText variant="bodyMedium" style={{ color: colors.primaryStrong }}>Try again</AppText>
            </Pressable>
          </View>
        ) : rows.length === 0 ? (
          <View style={styles.center}>
            <AppText variant="body" color="textSecondary" align="center">No messages yet. Write the first one below.</AppText>
          </View>
        ) : (
          <FlatList
            ref={list}
            inverted
            data={rows}
            keyExtractor={(r) => r.key}
            renderItem={renderItem}
            onScroll={onScroll}
            scrollEventThrottle={64}
            onEndReached={() => void loadOlder()}
            onEndReachedThreshold={0.3}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.listContent}
            ListFooterComponent={loadingOlder ? <ActivityIndicator style={styles.older} color={colors.primary} /> : null}
          />
        )}

        {unseen && (
          <Pressable
            onPress={() => { list.current?.scrollToOffset({ offset: 0, animated: true }); setUnseen(false); }}
            style={[styles.unseen, { backgroundColor: colors.primaryStrong }]}
            accessibilityRole="button"
          >
            <Icon name="arrow-down" size={16} color={colors.textOnPrimary} />
            <AppText variant="subhead" style={{ color: colors.textOnPrimary }}>New messages</AppText>
          </Pressable>
        )}

        <View style={[styles.composer, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: Space.sm + bottomInset }]}>
          <TextInput
            value={draft}
            onChangeText={(v) => { setDraft(v); drafts.set(conversationId, v); }}
            placeholder={placeholder}
            placeholderTextColor={colors.textTertiary}
            multiline
            maxLength={MAX}
            accessibilityLabel={placeholder}
            style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}
          />
          <Pressable
            onPress={send}
            disabled={!draft.trim()}
            accessibilityRole="button"
            accessibilityLabel="Send"
            style={[styles.send, { backgroundColor: draft.trim() ? colors.primaryStrong : colors.borderStrong }]}
          >
            <Icon name="send" size={20} color={colors.textOnPrimary} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function newUuid(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function dayKey(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function dayLabel(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const today = new Date();
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((start(today) - start(d)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
}

export function timeOf(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }).toLowerCase();
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: Space.lg, gap: Space.sm },
  retry: { paddingVertical: Space.sm, paddingHorizontal: Space.md },
  listContent: { paddingHorizontal: Space.md, paddingVertical: Space.md },
  older: { marginVertical: Space.md },
  dayWrap: { alignItems: "center", marginVertical: Space.md },
  dayPill: { paddingHorizontal: Space.md, paddingVertical: 4, borderRadius: Radius.full },
  bubbleRow: { maxWidth: "85%" },
  left: { alignSelf: "flex-start", alignItems: "flex-start" },
  right: { alignSelf: "flex-end", alignItems: "flex-end", marginTop: Space.md },
  name: { fontFamily: FontFamily.semibold, marginBottom: 4, marginLeft: 4 },
  bubble: { paddingHorizontal: Space.md, paddingVertical: Space.sm + 2, borderRadius: Radius.xl },
  deleted: { fontStyle: "italic" },
  time: { marginTop: 4, marginHorizontal: 4 },
  unseen: {
    position: "absolute", alignSelf: "center", bottom: 96, flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: Space.md, paddingVertical: Space.sm, borderRadius: Radius.full,
  },
  composer: {
    flexDirection: "row", alignItems: "flex-end", gap: Space.sm, paddingHorizontal: Space.md, paddingTop: Space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1, minHeight: 44, maxHeight: 140, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Space.md, paddingTop: 11, paddingBottom: 11, fontFamily: FontFamily.regular, fontSize: 16,
  },
  send: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
});
