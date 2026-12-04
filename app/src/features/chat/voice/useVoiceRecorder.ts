import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { stopPlayback } from './playback';
import { gestureOf, MAX_MS, MIN_MS, VOICE_OPTIONS } from './voiceUtil';

export type Phase = 'idle' | 'holding' | 'locked' | 'ready';

export interface Recorded {
  uri: string;
  durationMs: number;
  levels: number[];
}

// Hold-to-record state: idle -> holding -> (locked -> ready) -> sent or thrown away.
export function useVoiceRecorder(onDone: (r: Recorded) => void) {
  const recorder = useAudioRecorder(VOICE_OPTIONS);
  const [phase, setPhaseState] = useState<Phase>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);
  const [result, setResult] = useState<Recorded | null>(null);
  const [willCancel, setWillCancel] = useState(false);
  const [denied, setDenied] = useState(false);
  const [hint, setHint] = useState(false);

  const phaseRef = useRef<Phase>('idle');
  const pressed = useRef(false);
  const busy = useRef(false);
  const startAt = useRef(0);
  const levelsRef = useRef<number[]>([]);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const done = useRef(onDone);
  done.current = onDone;

  const setPhase = (p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  };
  const stopTick = () => {
    if (tick.current) clearInterval(tick.current);
    tick.current = null;
  };
  const reset = () => {
    stopTick();
    levelsRef.current = [];
    setPhase('idle');
    setElapsedMs(0);
    setLevels([]);
    setResult(null);
    setWillCancel(false);
  };
  const showHint = () => {
    setHint(true);
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHint(false), 1800);
  };

  // Stops the recorder and returns what it captured; the screen goes back to idle only when the caller says so.
  const halt = async (): Promise<Recorded | null> => {
    stopTick();
    const ms = Math.min(MAX_MS, Math.max(0, Date.now() - startAt.current));
    try {
      await recorder.stop();
    } catch {
      return null;
    }
    const uri = recorder.uri;
    return uri ? { uri, durationMs: Math.round(ms), levels: levelsRef.current.slice() } : null;
  };

  const finish = async (kind: 'send' | 'cancel' | 'short') => {
    if (phaseRef.current === 'idle') return;
    phaseRef.current = 'idle';
    const rec = await halt();
    reset();
    if (kind === 'short') showHint();
    else if (kind === 'send' && rec && rec.durationMs >= MIN_MS) done.current(rec);
  };

  const begin = useCallback(async () => {
    if (phaseRef.current !== 'idle' || busy.current) return;
    busy.current = true;
    pressed.current = true;
    try {
      let perm = await getRecordingPermissionsAsync();
      if (!perm.granted && perm.canAskAgain) {
        perm = await requestRecordingPermissionsAsync();
        // The system dialog takes the touch away, so the first ask only grants; the next hold records.
        if (!perm.granted) setDenied(true);
        return;
      }
      if (!perm.granted) {
        setDenied(true);
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      stopPlayback();
      await recorder.prepareToRecordAsync();
      recorder.record();
      startAt.current = Date.now();
      levelsRef.current = [];
      setElapsedMs(0);
      setPhase('holding');
      tick.current = setInterval(() => {
        const ms = Date.now() - startAt.current;
        setElapsedMs(Math.min(ms, MAX_MS));
        const m = recorder.getStatus().metering;
        if (typeof m === 'number') {
          levelsRef.current.push(m);
          setLevels(levelsRef.current.slice());
        }
        if (ms >= MAX_MS) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          void finish('send');
        }
      }, 100);
      if (!pressed.current && (phaseRef.current as Phase) === 'holding') void finish('short');
    } catch {
      setDenied(true);
    } finally {
      busy.current = false;
    }
  }, [recorder]);

  const drag = useCallback((dx: number, dy: number) => {
    if (phaseRef.current !== 'holding') return;
    const g = gestureOf(dx, dy);
    setWillCancel(g === 'cancel');
    if (g === 'lock') {
      setWillCancel(false);
      setPhase('locked');
    }
  }, []);

  const release = useCallback((dx: number, dy: number) => {
    pressed.current = false;
    if (phaseRef.current !== 'holding') return;
    if (gestureOf(dx, dy) === 'cancel') void finish('cancel');
    else if (Date.now() - startAt.current < MIN_MS) void finish('short');
    else void finish('send');
  }, [recorder]);

  const stopLocked = async () => {
    if (phaseRef.current !== 'locked') return;
    const rec = await halt();
    if (!rec) return reset();
    setResult(rec);
    setElapsedMs(rec.durationMs);
    setPhase('ready');
  };

  const discard = async () => {
    stopPlayback();
    if (phaseRef.current === 'locked') {
      phaseRef.current = 'idle';
      await halt();
    }
    reset();
  };

  const sendLocked = async () => {
    stopPlayback();
    let rec = result;
    if (phaseRef.current === 'locked') {
      phaseRef.current = 'idle';
      rec = await halt();
    }
    reset();
    if (rec && rec.durationMs >= MIN_MS) done.current(rec);
    else if (rec) showHint();
  };

  useEffect(
    () => () => {
      stopTick();
      if (hintTimer.current) clearTimeout(hintTimer.current);
      if (phaseRef.current === 'holding' || phaseRef.current === 'locked') recorder.stop().catch(() => {});
      stopPlayback();
    },
    [recorder],
  );

  return { phase, elapsedMs, levels, result, willCancel, denied, hint, begin, drag, release, stopLocked, discard, sendLocked, dismissDenied: () => setDenied(false) };
}

export type VoiceRecorder = ReturnType<typeof useVoiceRecorder>;
