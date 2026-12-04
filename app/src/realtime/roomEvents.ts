export interface RoomEvent {
  type: string;
  roomId?: number | null;
  data?: Record<string, unknown>;
}

type Listener = (e: RoomEvent) => void;
const listeners = new Set<Listener>();

// MainTabs owns the app socket and feeds its room.* events here; the open room screen listens.
export const publishRoomEvent = (e: RoomEvent) => listeners.forEach((l) => l(e));

export function onRoomEvent(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// Sent after a socket reconnect, so a room screen reloads what it missed.
export const ROOM_RESYNC = 'room.resync';
