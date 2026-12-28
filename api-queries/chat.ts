import { apiRequest, ApiRequestError } from "@/api-actions/api-client";
import { extractApiErrorMessage, isUnauthorizedStatus, notifyAuthExpired } from "@/api-actions/error-utils";
import type { ChatContact, ChatConversation, ChatEnvelope, ChatListData, ChatMessage, ChatReportReason } from "@/data-types/chat";
import { TokenStorage } from "@/utils/auth-api";
import { getTenantHeaders } from "@/utils/tenant-header";

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL;

export class ChatApiError extends Error {
  constructor(message: string, public statusCode?: number) {
    super(message);
    this.name = "ChatApiError";
  }
}

/** The chat routes (`chat/...`, new, not v2): the v2 envelope, failures as {status:false}. */
async function chatRequest<T>(method: "GET" | "POST" | "DELETE", endpoint: string, body?: unknown): Promise<T> {
  const token = await TokenStorage.getToken();
  const headers: Record<string, unknown> = { ...getTenantHeaders() };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  try {
    const { data } = await apiRequest<ChatEnvelope<T>>({
      url: `${API_BASE_URL}${endpoint}`,
      endpoint: endpoint.split("?")[0],
      method,
      headers,
      body,
      timeoutMs: 20000,
      retryOnAndroidNetworkError: method === "GET",
    });
    if (!data || data.status !== true) {
      throw new ChatApiError(data?.message || "Chat isn't available right now.");
    }
    return data.data;
  } catch (e) {
    if (e instanceof ChatApiError) throw e;
    if (e instanceof ApiRequestError) {
      const message = e.kind === "server" ? extractApiErrorMessage(e.details.data, "Chat isn't available right now.") : e.details.userMessage;
      if (e.kind === "server" && isUnauthorizedStatus(e.details.statusCode)) {
        await notifyAuthExpired({ message, statusCode: e.details.statusCode ?? 0 });
      }
      throw new ChatApiError(message, e.details.statusCode);
    }
    throw new ChatApiError(e instanceof Error ? e.message : "Chat isn't available right now.");
  }
}

const qs = (params: Record<string, number | undefined>) => {
  const parts = Object.entries(params).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${v}`);
  return parts.length ? `?${parts.join("&")}` : "";
};

export const getChats = () => chatRequest<ChatListData>("GET", "/chat/conversations");

/** The worker's own chat with the office (created if needed), or a direct chat with another worker. */
export const openOfficeChat = () => chatRequest<ChatConversation>("POST", "/chat/conversations", { type: "office" });
export const openDirectChat = (userId: number) => chatRequest<ChatConversation>("POST", "/chat/conversations", { type: "direct", user_id: userId });

export const getChat = (id: number) => chatRequest<ChatConversation>("GET", `/chat/conversations/${id}`);

export const getChatMessages = (id: number, params: { before_id?: number; after_id?: number; limit?: number }) =>
  chatRequest<{ items: ChatMessage[]; has_more: boolean }>("GET", `/chat/conversations/${id}/messages${qs(params)}`);

/** replyToId: the message this one answers (shown as a quote above it). */
export const sendChatMessage = (id: number, body: string, clientUuid: string, replyToId?: number | null) =>
  chatRequest<ChatMessage>("POST", `/chat/conversations/${id}/messages`, { body, client_uuid: clientUuid, ...(replyToId ? { reply_to_id: replyToId } : {}) });

export const markChatRead = (id: number, messageId: number) =>
  chatRequest<unknown>("POST", `/chat/conversations/${id}/read`, { message_id: messageId });

export const deleteChatMessage = (id: number, messageId: number) =>
  chatRequest<ChatMessage>("DELETE", `/chat/conversations/${id}/messages/${messageId}`);

export const getChatUnread = () => chatRequest<{ total: number }>("GET", "/chat/unread-count");

/** Workers you can start a chat with (approved, sharing one of your professions), by name. */
export const getChatContacts = (search: string) =>
  chatRequest<{ items: ChatContact[] }>("GET", `/chat/contacts${search ? `?search=${encodeURIComponent(search)}` : ""}`);

/** Blocks quietly: they can still write, but you never get those messages, and they aren't told. */
export const blockChat = (id: number) => chatRequest<ChatConversation>("POST", `/chat/conversations/${id}/block`);
export const unblockChat = (id: number) => chatRequest<ChatConversation>("DELETE", `/chat/conversations/${id}/block`);

/** Reports a chat with another worker: the office can then read it, and they're blocked. */
export const reportChat = (id: number, reason: ChatReportReason, note?: string) =>
  chatRequest<ChatConversation>("POST", `/chat/conversations/${id}/report`, { reason, note: note || undefined });
