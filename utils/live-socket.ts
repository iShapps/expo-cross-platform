/**
 * Live updates for the app (in-app chat; backend docs/chat-design.md, docs/realtime-design.md).
 *
 * A small client for Reverb's Pusher protocol over React Native's own WebSocket, so it needs no native module and
 * ships by OTA. Messages are signals ("chat 12 has a new message"); screens refetch through the API, which stays the
 * truth. Private channels are signed by the API (POST /broadcasting/auth with the worker's token and tenant).
 *
 * One socket per signed-in organisation. Closed when the app goes to the background; reopened (and everything
 * refreshed) when it comes back, so a missed signal is never a missed message.
 */
import { warn } from "@/utils/logger";

type Handler = (event: string, data: unknown) => void;

export type LiveStatus = "off" | "connecting" | "live";

interface Options {
  url: string;
  origin: string;
  authUrl: string;
  headers: () => Promise<Record<string, string>>;
}

const BACKOFF_MS = [1000, 2000, 5000, 10000, 30000];
/** Reverb pings every 30 s through Cloudflare; silence this long means the line is dead. */
const SILENCE_MS = 75000;

export class LiveSocket {
  private ws: WebSocket | null = null;
  private socketId: string | null = null;
  private readonly handlers = new Map<string, Set<Handler>>();
  private readonly joined = new Set<string>();
  private readonly resyncs = new Set<() => void>();
  private readonly statuses = new Set<(s: LiveStatus) => void>();
  private status: LiveStatus = "off";
  private attempt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private silenceTimer: ReturnType<typeof setTimeout> | null = null;
  private running = false;
  private connectedOnce = false;

  constructor(private readonly opts: Options) {}

  start() {
    if (this.running) return;
    this.running = true;
    this.open();
  }

  /** Background, logout or another organisation: close and forget the socket (handlers stay for the next start). */
  stop() {
    this.running = false;
    this.clearTimers();
    this.joined.clear();
    this.socketId = null;
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      ws.onclose = null;
      try { ws.close(); } catch { /* already closed */ }
    }
    this.setStatus("off");
  }

  subscribe(channel: string, handler: Handler): () => void {
    let set = this.handlers.get(channel);
    if (!set) this.handlers.set(channel, (set = new Set()));
    set.add(handler);
    if (this.socketId) void this.join(channel);

    return () => {
      const s = this.handlers.get(channel);
      s?.delete(handler);
      if (s && s.size === 0) {
        this.handlers.delete(channel);
        if (this.joined.delete(channel)) this.send("pusher:unsubscribe", { channel });
      }
    };
  }

  /** Called after a reconnect: whatever was missed while away should be fetched again. */
  onResync(fn: () => void): () => void {
    this.resyncs.add(fn);
    return () => this.resyncs.delete(fn);
  }

  onStatus(fn: (s: LiveStatus) => void): () => void {
    this.statuses.add(fn);
    fn(this.status);
    return () => this.statuses.delete(fn);
  }

  private open() {
    if (!this.running) return;
    this.setStatus("connecting");
    let ws: WebSocket;
    try {
      // Reverb checks the Origin against its allowed list; a phone sends none unless told.
      const RNWebSocket = WebSocket as unknown as new (url: string, protocols?: string[] | null, options?: { headers: Record<string, string> }) => WebSocket;
      ws = new RNWebSocket(this.opts.url, null, { headers: { Origin: this.opts.origin } });
    } catch (e) {
      warn("[live] could not open the socket", e);
      this.retry();
      return;
    }
    this.ws = ws;
    ws.onmessage = (m) => this.receive(String(m.data));
    ws.onclose = () => {
      if (this.ws === ws) {
        this.ws = null;
        this.socketId = null;
        this.joined.clear();
        this.retry();
      }
    };
    ws.onerror = () => { /* onclose follows */ };
  }

  private retry() {
    this.clearTimers();
    if (!this.running) return;
    this.setStatus("connecting");
    const delay = BACKOFF_MS[Math.min(this.attempt, BACKOFF_MS.length - 1)];
    this.attempt += 1;
    this.retryTimer = setTimeout(() => this.open(), delay);
  }

  private receive(raw: string) {
    this.heard();
    let msg: { event?: string; channel?: string; data?: unknown };
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    const data = typeof msg.data === "string" ? safeJson(msg.data) : msg.data;

    switch (msg.event) {
      case "pusher:connection_established": {
        this.socketId = (data as { socket_id?: string })?.socket_id ?? null;
        this.attempt = 0;
        this.setStatus("live");
        this.handlers.forEach((_, channel) => void this.join(channel));
        if (this.connectedOnce) this.resyncs.forEach((fn) => fn());
        this.connectedOnce = true;
        return;
      }
      case "pusher:ping":
        this.send("pusher:pong", {});
        return;
      case "pusher:error":
        warn("[live] server error", data);
        return;
      default:
        if (msg.channel && msg.event && !msg.event.startsWith("pusher")) {
          this.handlers.get(msg.channel)?.forEach((h) => h(msg.event!, data));
        }
    }
  }

  private async join(channel: string) {
    if (this.joined.has(channel) || !this.socketId) return;
    this.joined.add(channel);
    try {
      const res = await fetch(this.opts.authUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", ...(await this.opts.headers()) },
        body: JSON.stringify({ socket_id: this.socketId, channel_name: channel }),
      });
      if (!res.ok) throw new Error(`auth ${res.status}`);
      const { auth } = (await res.json()) as { auth?: string };
      if (!auth) throw new Error("no signature");
      this.send("pusher:subscribe", { channel, auth });
    } catch (e) {
      this.joined.delete(channel);
      warn(`[live] could not join ${channel}`, e);
    }
  }

  private send(event: string, data: unknown) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify({ event, data }));
  }

  private heard() {
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    this.silenceTimer = setTimeout(() => {
      // Nothing for too long: drop the line and reconnect (onclose retries).
      try { this.ws?.close(); } catch { /* closing anyway */ }
    }, SILENCE_MS);
  }

  private clearTimers() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    this.retryTimer = null;
    this.silenceTimer = null;
  }

  private setStatus(s: LiveStatus) {
    if (this.status === s) return;
    this.status = s;
    this.statuses.forEach((fn) => fn(s));
  }
}

function safeJson(s: string): unknown {
  try { return JSON.parse(s); } catch { return s; }
}

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? "";

/** Where to connect: the API's own host over wss (production), or what tenant_config.realtime says (local testing). */
export function liveUrls(realtime: { key: string; host?: string; port?: number; scheme?: "ws" | "wss" }) {
  const api = API_BASE_URL.match(/^(https?):\/\/([^/:]+)(?::(\d+))?/);
  const apiScheme = api?.[1] ?? "https";
  const apiHost = api?.[2] ?? "";
  const scheme = realtime.scheme ?? (apiScheme === "https" ? "wss" : "ws");
  const host = realtime.host ?? apiHost;
  const port = realtime.port ? `:${realtime.port}` : "";
  return {
    url: `${scheme}://${host}${port}/app/${realtime.key}?protocol=7&client=js&version=8.4.0&flash=false`,
    origin: `${apiScheme}://${apiHost}`,
    authUrl: `${API_BASE_URL}/broadcasting/auth`,
  };
}
