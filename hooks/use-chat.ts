import { getChatUnread, getChats } from "@/api-queries/chat";
import { useProfileData } from "@/data-store/use-account-store";
import { useTenantStore } from "@/data-store/use-tenant-store";
import { useModule, useTenantConfig } from "@/hooks/use-tenant-config";
import { TokenStorage } from "@/utils/auth-api";
import { LiveSocket, liveUrls, type LiveStatus } from "@/utils/live-socket";
import { getTenantHeaders } from "@/utils/tenant-header";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

/** Query keys the chat screens share (all start with "chat"). */
export const CHAT_KEYS = {
  all: ["chat"] as const,
  list: ["chat", "list"] as const,
  unread: ["chat", "unread"] as const,
};

export interface ChatSignal {
  event: "chat.message" | "chat.read";
  conversation_id: number;
  message_id?: number;
  kind?: "sent" | "deleted";
}

// ── The one live socket (per signed-in organisation) ───────────────────

let live: { key: string; socket: LiveSocket } | null = null;
const signalListeners = new Set<(s: ChatSignal) => void>();
const resyncListeners = new Set<() => void>();

/** Listen to chat signals for the signed-in worker (an open conversation catches up on its own id). */
export function onChatSignal(fn: (s: ChatSignal) => void): () => void {
  signalListeners.add(fn);
  return () => signalListeners.delete(fn);
}

/** Called after the app comes back or reconnects: fetch what might have been missed. */
export function onChatResync(fn: () => void): () => void {
  resyncListeners.add(fn);
  return () => resyncListeners.delete(fn);
}

/** Whether chat is on for this organisation (module chat). */
export function useChatEnabled(): boolean {
  return useModule("chat");
}

/**
 * Mounted once (the tab layout): keeps the worker's chat channel open while the app is in the foreground, and the
 * Chats badge current. Background: closed. Foreground, reconnect, another organisation or sign-out: everything chat
 * is refetched (or cleared) so nothing missed stays missed.
 */
export function useChatConnection() {
  const qc = useQueryClient();
  const enabled = useChatEnabled();
  const config = useTenantConfig();
  const tenantId = useTenantStore((s) => s.tenant?.tenantId ?? null);
  const userId = useProfileData((s) => s.userDetails?.id ?? null);
  const realtime = config?.realtime ?? null;

  useEffect(() => {
    if (!enabled || !tenantId || !userId || !realtime?.key) {
      live?.socket.stop();
      live = null;
      return;
    }

    const key = `${tenantId}:${userId}:${realtime.key}`;
    if (live?.key !== key) {
      live?.socket.stop();
      const urls = liveUrls(realtime);
      live = {
        key,
        socket: new LiveSocket({
          ...urls,
          headers: async () => {
            const token = await TokenStorage.getToken();
            return { ...(getTenantHeaders() as Record<string, string>), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
          },
        }),
      };
    }
    const socket = live.socket;

    const refreshAll = () => {
      qc.invalidateQueries({ queryKey: CHAT_KEYS.all });
      resyncListeners.forEach((fn) => fn());
    };

    const unsubscribe = socket.subscribe(`private-tenant.${tenantId}.chat.user.${userId}`, (event, data) => {
      if (event !== "chat.message" && event !== "chat.read") return;
      qc.invalidateQueries({ queryKey: CHAT_KEYS.all });
      const d = (data ?? {}) as Partial<ChatSignal>;
      if (typeof d.conversation_id === "number") {
        signalListeners.forEach((fn) => fn({ event, conversation_id: d.conversation_id!, message_id: d.message_id, kind: d.kind }));
      }
    });
    const offResync = socket.onResync(refreshAll);

    if (AppState.currentState === "active") socket.start();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        socket.start();
        refreshAll();
      } else if (state === "background") {
        socket.stop();
      }
    });

    return () => {
      sub.remove();
      offResync();
      unsubscribe();
    };
  }, [enabled, tenantId, userId, realtime, qc]);

  // Another organisation or signed out: drop what we knew.
  const lastTenant = useRef(tenantId);
  useEffect(() => {
    if (lastTenant.current !== tenantId) {
      qc.removeQueries({ queryKey: CHAT_KEYS.all });
      lastTenant.current = tenantId;
    }
  }, [tenantId, qc]);
}

export function useLiveChatStatus(): LiveStatus {
  const [status, setStatus] = useState<LiveStatus>("off");
  useEffect(() => live?.socket.onStatus(setStatus), []);
  return status;
}

/** Chats with unread messages (the Chats tab's badge). */
export function useChatUnread(): number {
  const enabled = useChatEnabled();
  const q = useQuery({ queryKey: CHAT_KEYS.unread, queryFn: getChatUnread, enabled, staleTime: 20_000, refetchInterval: 5 * 60_000 });
  return enabled ? q.data?.total ?? 0 : 0;
}

export function useChatList() {
  const enabled = useChatEnabled();
  return useQuery({ queryKey: CHAT_KEYS.list, queryFn: getChats, enabled, staleTime: 10_000 });
}
