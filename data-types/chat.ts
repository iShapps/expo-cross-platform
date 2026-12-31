/** In-app chat (backend docs/chat-design.md). Times are UTC instants ("…Z"). */

export interface ChatParty {
  type: "worker" | "facility" | "office";
  id: number | null;
  name: string;
  subtitle: string | null;
  avatar_url: string | null;
}

export interface ChatConversation {
  /** Null for the office before anyone has written (opened on first use). */
  id: number | null;
  type: "office" | "direct";
  party: ChatParty;
  last_message: {
    body: string | null;
    deleted: boolean;
    sender_name: string | null;
    from_me: boolean;
    created_at: string | null;
  } | null;
  unread_count: number;
  /** Read ticks: your messages up to this id have been read by the other side (null or missing: no ticks). */
  other_read_up_to?: number | null;
  /** A chat with another worker: whether you blocked them (never whether they blocked you). */
  blocked?: boolean;
  /** The office chat: iShappsAI answers first (you can ask for a person any time). */
  ai_helper?: boolean;
}

/** Someone you can start a chat with: an approved worker who shares one of your professions. */
export interface ChatContact {
  user_id: number;
  name: string;
  /** The professions you share. */
  subtitle: string | null;
  avatar_url: string | null;
  /** Your chat with them, if you've chatted before. */
  conversation_id: number | null;
}

export type ChatReportReason = "harassment" | "inappropriate" | "spam" | "other";

export interface ChatMessage {
  id: number;
  conversation_id: number;
  client_uuid: string;
  body: string | null;
  deleted: boolean;
  sender: { id: number; name: string | null; is_ai?: boolean };
  sender_side: "office" | "party" | null;
  from_me: boolean;
  from_my_side: boolean;
  created_at: string | null;
  /** The message this one replies to, as a short quote (a deleted one has no body). Missing on older servers. */
  reply_to?: ChatQuote | null;
}

export interface ChatQuote {
  id: number;
  sender_name: string | null;
  from_me: boolean;
  body: string | null;
  deleted: boolean;
}

export interface ChatListData {
  items: ChatConversation[];
  /** Whether the organisation lets workers chat with each other (else Chats is the office). */
  worker_to_worker: boolean;
}

export interface ChatEnvelope<T> {
  status: boolean;
  message?: string;
  data: T;
}
