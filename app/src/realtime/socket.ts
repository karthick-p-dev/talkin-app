import { ApiClient } from '../api/client';
import { encodeFrame, parseFrames } from './stomp';

export interface ChatSocketEvent {
  type: string;
  conversationId?: number | null;
  roomId?: number | null;
  actorId?: number | null;
  data?: Record<string, unknown>;
}

export interface SocketHandlers {
  onEvent: (e: ChatSocketEvent) => void;
  onConnected: () => void;
  onDisconnected: () => void;
}

// The server sends {type, conversationId, payload}; the app reads `data`. Accept both so typing and presence work.
export function normalizeEvent(raw: unknown): ChatSocketEvent {
  const r = (raw ?? {}) as Record<string, unknown>;
  const data = (r.data ?? r.payload ?? {}) as Record<string, unknown>;
  const actor = r.actorId ?? data.userId ?? null;
  const event: ChatSocketEvent = {
    type: String(r.type ?? ''),
    conversationId: r.conversationId == null ? null : Number(r.conversationId),
    actorId: actor == null ? null : Number(actor),
    data,
  };
  if (r.roomId != null) event.roomId = Number(r.roomId);
  return event;
}

export const BACKOFF_MIN_MS = 1000;
export const BACKOFF_MAX_MS = 30000;
export const HEARTBEAT_MS = 20000;
export const backoffMs = (attempt: number) => Math.min(BACKOFF_MAX_MS, BACKOFF_MIN_MS * 2 ** attempt);

// STOMP over WebSocket. Reconnects with back-off 1, 2, 4 ... 30 s and tells the caller to catch up each time it is back.
export class ChatSocket {
  private ws: WebSocket | null = null;
  private attempt = 0;
  private stopped = true;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private beat: ReturnType<typeof setInterval> | null = null;
  private up = false;

  constructor(private api: ApiClient, private h: SocketHandlers, private factory: (url: string) => WebSocket = (u) => new WebSocket(u)) {}

  get connected() {
    return this.up;
  }

  start() {
    if (!this.stopped) return;
    this.stopped = false;
    void this.open();
  }

  stop() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.teardown();
  }

  send(destination: string, body: unknown): boolean {
    if (!this.up || !this.ws || this.ws.readyState !== 1) return false;
    this.ws.send(encodeFrame('SEND', { destination, 'content-type': 'application/json' }, JSON.stringify(body)));
    return true;
  }

  private async open() {
    if (this.stopped) return;
    const token = await this.api.accessToken();
    if (this.stopped) return;
    if (!token || typeof WebSocket === 'undefined') return this.retry();
    let ws: WebSocket;
    try {
      ws = this.factory(this.api.socketUrl());
    } catch {
      return this.retry();
    }
    this.ws = ws;
    ws.onopen = () => ws.send(encodeFrame('CONNECT', { 'accept-version': '1.2', 'heart-beat': `${HEARTBEAT_MS},0`, Authorization: `Bearer ${token}` }));
    ws.onmessage = (m) => {
      for (const f of parseFrames(String(m.data))) {
        if (f.command === 'CONNECTED') {
          this.up = true;
          this.attempt = 0;
          ws.send(encodeFrame('SUBSCRIBE', { id: 'sub-0', destination: '/user/queue/events' }));
          ws.send(encodeFrame('SUBSCRIBE', { id: 'sub-1', destination: '/user/queue/rooms' }));
          this.beat = setInterval(() => ws.readyState === 1 && ws.send('\n'), HEARTBEAT_MS);
          this.h.onConnected();
        } else if (f.command === 'MESSAGE') {
          try {
            this.h.onEvent(normalizeEvent(JSON.parse(f.body)));
          } catch {
            // a broken event is skipped; the next catch-up repairs the state
          }
        } else if (f.command === 'ERROR') {
          ws.close();
        }
      }
    };
    ws.onerror = () => {};
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.teardown();
      this.retry();
    };
  }

  private teardown() {
    if (this.beat) clearInterval(this.beat);
    this.beat = null;
    const was = this.up;
    this.up = false;
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      ws.onclose = null;
      ws.onmessage = null;
      try {
        ws.close();
      } catch {
        // already closed
      }
    }
    if (was) this.h.onDisconnected();
  }

  private retry() {
    if (this.stopped) return;
    const wait = backoffMs(this.attempt++);
    this.timer = setTimeout(() => void this.open(), wait);
  }
}
