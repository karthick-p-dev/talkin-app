import { ApiClient } from '../api/client';
import { Poller } from './polling';
import { ChatSocket, ChatSocketEvent } from './socket';

export * from './socket';
export * from './polling';

export interface RealtimeHandlers {
  onEvent: (e: ChatSocketEvent) => void;
  onCatchUp: () => void;
  onPoll: (n: number) => void;
}

// Socket when it is up, polling while it is down. Returns the stop function.
export function startRealtime(api: ApiClient, h: RealtimeHandlers, pollMs = 3000): () => void {
  const poller = new Poller(h.onPoll, pollMs);
  const socket = new ChatSocket(api, {
    onEvent: h.onEvent,
    onConnected: () => {
      poller.stop();
      h.onCatchUp();
    },
    onDisconnected: () => poller.start(),
  });
  poller.start();
  socket.start();
  return () => {
    socket.stop();
    poller.stop();
  };
}
