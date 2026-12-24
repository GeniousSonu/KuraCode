/**
 * Live updates: a small client for Supabase Realtime Broadcast.
 *
 * The API sends a content-free "something changed" ping to each account's private topic;
 * clients answer it with a normal sync. No code, title or id ever travels on this channel.
 * The topic is an HMAC only the API can compute, so it can't be guessed from a user id.
 *
 * Shared by the web app and the extension, which has no reason to bundle supabase-js for
 * forty lines of protocol. Polling stays on as a fallback, so losing the socket costs
 * freshness, never data.
 */

export interface RealtimeConfig {
  /** Complete wss:// URL, including the project's public key. */
  url: string;
  topic: string;
}

export interface RealtimeOptions {
  /** Another device changed something. `from` is the client id that caused it. */
  onChange: (from: string | null) => void;
  /** True once the channel is joined, false whenever it is lost. */
  onStatus?: (live: boolean) => void;
  WebSocketImpl?: typeof WebSocket;
}

const HEARTBEAT_MS = 25_000;
const MAX_BACKOFF_MS = 30_000;

export function connectRealtime(config: RealtimeConfig, { onChange, onStatus, WebSocketImpl = WebSocket }: RealtimeOptions): { close(): void } {
  const channel = `realtime:${config.topic}`;
  let socket: WebSocket | null = null;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let attempts = 0;
  let live = false;
  let closed = false;
  let ref = 0;

  const setLive = (next: boolean) => {
    if (live === next) return;
    live = next;
    onStatus?.(next);
  };

  const drop = () => {
    clearInterval(heartbeat);
    const old = socket;
    socket = null;
    if (old) {
      old.onopen = old.onmessage = old.onclose = old.onerror = null;
      try {
        old.close();
      } catch {
        // already closed
      }
    }
    setLive(false);
  };

  const reconnect = () => {
    drop();
    if (closed) return;
    clearTimeout(retry);
    // Full jitter, so a server restart doesn't bring every client back in the same second.
    const ceiling = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempts++);
    retry = setTimeout(open, ceiling / 2 + Math.random() * (ceiling / 2));
  };

  function open() {
    if (closed) return;
    try {
      socket = new WebSocketImpl(config.url);
    } catch {
      reconnect();
      return;
    }
    const ws = socket;
    const send = (topic: string, event: string, payload: unknown) => {
      const id = String(++ref);
      ws.send(JSON.stringify({ topic, event, payload, ref: id, join_ref: topic === channel ? id : null }));
      return id;
    };
    let joinRef = "";
    let awaitingBeat = "";

    ws.onopen = () => {
      joinRef = send(channel, "phx_join", {
        config: { broadcast: { self: false, ack: false }, presence: { key: "" }, private: false },
      });
      heartbeat = setInterval(() => {
        if (awaitingBeat) return reconnect(); // the last beat was never answered: the socket is dead
        awaitingBeat = send("phoenix", "heartbeat", {});
      }, HEARTBEAT_MS);
    };
    ws.onmessage = (event) => {
      let msg: { topic?: string; event?: string; ref?: string; payload?: any };
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (msg.event === "phx_reply" && msg.ref === awaitingBeat) awaitingBeat = "";
      if (msg.topic !== channel) return;
      if (msg.event === "phx_reply" && msg.ref === joinRef) {
        if (msg.payload?.status !== "ok") return reconnect();
        attempts = 0;
        setLive(true);
      } else if (msg.event === "broadcast" && msg.payload?.event === "changed") {
        const from = msg.payload.payload?.from;
        onChange(typeof from === "string" ? from : null);
      } else if (msg.event === "phx_error" || msg.event === "phx_close") {
        reconnect();
      }
    };
    ws.onclose = reconnect;
    ws.onerror = () => {}; // always followed by onclose
  }

  open();
  return {
    close() {
      closed = true;
      clearTimeout(retry);
      drop();
    },
  };
}
