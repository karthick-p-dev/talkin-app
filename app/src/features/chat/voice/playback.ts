import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { useSyncExternalStore } from 'react';
import { nextRate } from './voiceUtil';

export interface PlaybackState {
  id: string | null;
  playing: boolean;
  positionMs: number;
  rates: Record<string, number>;
}

let state: PlaybackState = { id: null, playing: false, positionMs: 0, rates: {} };
let durationMs = 0;
let player: AudioPlayer | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

const set = (patch: Partial<PlaybackState>) => {
  state = { ...state, ...patch };
  listeners.forEach((f) => f());
};

function ensure(): AudioPlayer {
  if (!player) {
    player = createAudioPlayer(null, 100);
    player.addListener('playbackStatusUpdate', (s) => {
      if (s.didJustFinish) finish();
    });
    setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {});
  }
  return player;
}

function stopTimer() {
  if (timer) clearInterval(timer);
  timer = null;
}

function finish() {
  stopTimer();
  player?.pause();
  void player?.seekTo(0);
  set({ playing: false, positionMs: 0 });
}

function startTimer() {
  stopTimer();
  timer = setInterval(() => {
    if (!player || !state.playing) return;
    const ms = Math.round(player.currentTime * 1000);
    if (ms >= durationMs - 50) finish();
    else set({ positionMs: ms });
  }, 100);
}

export const getPlayback = () => state;
export const subscribePlayback = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

// One note at a time: starting another resets the one that was playing.
export function togglePlay(id: string, uri: string, totalMs: number) {
  const p = ensure();
  if (state.id === id) {
    if (state.playing) {
      p.pause();
      stopTimer();
      set({ playing: false });
    } else {
      p.play();
      startTimer();
      set({ playing: true });
    }
    return;
  }
  p.pause();
  stopTimer();
  p.replace({ uri });
  durationMs = totalMs;
  p.setPlaybackRate(state.rates[id] ?? 1);
  p.play();
  set({ id, playing: true, positionMs: 0 });
  startTimer();
}

export function seekTo(id: string, uri: string, totalMs: number, fraction: number) {
  const p = ensure();
  const ms = Math.round(Math.min(1, Math.max(0, fraction)) * totalMs);
  if (state.id !== id) {
    p.pause();
    stopTimer();
    p.replace({ uri });
    durationMs = totalMs;
    p.setPlaybackRate(state.rates[id] ?? 1);
    set({ id, playing: false, positionMs: ms });
  } else {
    set({ positionMs: ms });
  }
  void p.seekTo(ms / 1000);
}

export function cycleRate(id: string) {
  const next = nextRate(state.rates[id] ?? 1);
  if (state.id === id) player?.setPlaybackRate(next);
  set({ rates: { ...state.rates, [id]: next } });
}

export function stopPlayback() {
  stopTimer();
  player?.pause();
  if (state.id) set({ id: null, playing: false, positionMs: 0 });
}

export function resetPlayback() {
  stopPlayback();
  player = null;
  state = { id: null, playing: false, positionMs: 0, rates: {} };
}

export function usePlayback(id: string) {
  const s = useSyncExternalStore(subscribePlayback, getPlayback);
  const active = s.id === id;
  return { active, playing: active && s.playing, positionMs: active ? s.positionMs : 0, rate: s.rates[id] ?? 1 };
}
