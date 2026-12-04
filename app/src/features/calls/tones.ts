import { Platform } from 'react-native';

export type Tone = 'ringback' | 'ringtone';

interface Beep {
  hz: number;
  ms: number;
}

// One cycle of each pattern, in milliseconds. Silence is hz 0.
const PATTERNS: Record<Tone, { beeps: Beep[]; cycle: number }> = {
  ringback: { beeps: [{ hz: 425, ms: 1000 }, { hz: 0, ms: 3000 }], cycle: 4000 },
  ringtone: { beeps: [{ hz: 880, ms: 250 }, { hz: 660, ms: 250 }, { hz: 880, ms: 250 }, { hz: 660, ms: 250 }, { hz: 0, ms: 2000 }], cycle: 3000 },
};

/* eslint-disable @typescript-eslint/no-explicit-any */
let ctx: any = null;
const audioCtx = () => {
  const g = globalThis as any;
  if (!ctx && (g.AudioContext || g.webkitAudioContext)) ctx = new (g.AudioContext || g.webkitAudioContext)();
  return ctx;
};

function beepWeb(hz: number, ms: number, gain = 0.12) {
  const c = audioCtx();
  if (!c || !hz) return;
  c.resume?.().catch(() => {});
  const o = c.createOscillator();
  const g = c.createGain();
  o.frequency.value = hz;
  g.gain.value = gain;
  o.connect(g);
  g.connect(c.destination);
  o.start();
  o.stop(c.currentTime + ms / 1000);
}

// A small WAV, built in code, so phones need no sound file in the bundle.
function wavUri(beeps: Beep[]): string {
  const rate = 8000;
  const total = beeps.reduce((n, b) => n + Math.round((b.ms / 1000) * rate), 0);
  const bytes = new Uint8Array(44 + total * 2);
  const v = new DataView(bytes.buffer);
  const str = (o: number, s: string) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + total * 2, true);
  str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, total * 2, true);
  let at = 0;
  for (const b of beeps) {
    const n = Math.round((b.ms / 1000) * rate);
    for (let i = 0; i < n; i++) v.setInt16(44 + (at + i) * 2, b.hz ? Math.round(Math.sin((2 * Math.PI * b.hz * i) / rate) * 3000) : 0, true);
    at += n;
  }
  let bin = '';
  bytes.forEach((x) => (bin += String.fromCharCode(x)));
  return `data:audio/wav;base64,${(globalThis as any).btoa(bin)}`;
}

function playNative(beeps: Beep[], loop: boolean): () => void {
  try {
    const { createAudioPlayer } = require('expo-audio');
    const p = createAudioPlayer({ uri: wavUri(beeps) });
    p.loop = loop;
    p.play();
    return () => {
      try {
        p.pause();
        p.remove?.();
      } catch {
        // player already gone
      }
    };
  } catch {
    return () => {};
  }
}

// Starts a repeating tone. The returned function stops it.
export function startTone(tone: Tone): () => void {
  const pat = PATTERNS[tone];
  if (Platform.OS !== 'web') return playNative(pat.beeps, true);
  let stopped = false;
  const timers: ReturnType<typeof setTimeout>[] = [];
  const cycle = () => {
    if (stopped) return;
    let at = 0;
    for (const b of pat.beeps) {
      const when = at;
      timers.push(setTimeout(() => !stopped && beepWeb(b.hz, b.ms), when));
      at += b.ms;
    }
    timers.push(setTimeout(cycle, pat.cycle));
  };
  cycle();
  return () => {
    stopped = true;
    timers.forEach(clearTimeout);
  };
}

const END: Beep[] = [{ hz: 480, ms: 160 }, { hz: 0, ms: 80 }, { hz: 380, ms: 220 }];

export function playEndTone() {
  if (Platform.OS !== 'web') {
    const stop = playNative(END, false);
    setTimeout(stop, 700);
    return;
  }
  beepWeb(480, 160);
  setTimeout(() => beepWeb(380, 220), 240);
}
