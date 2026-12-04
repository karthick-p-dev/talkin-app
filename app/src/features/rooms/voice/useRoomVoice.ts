import { useSyncExternalStore } from 'react';
import { RoomVoice, RoomVoiceState } from './RoomVoice';

export function useRoomVoice(voice: RoomVoice | null): RoomVoiceState {
  const none = useSyncExternalStore(
    (fn) => (voice ? voice.subscribe(fn) : () => {}),
    () => (voice ? voice.getState() : EMPTY),
  );
  return none;
}

const EMPTY: RoomVoiceState = {
  room: null, myId: null, links: {}, talking: [], muted: false, locked: false, micDenied: false, askingMic: false, mutedBy: null,
};
