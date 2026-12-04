import { AudioQuality, IOSOutputFormat, RecordingOptions } from 'expo-audio';

export const MAX_MS = 120000;
export const MIN_MS = 1000;
export const CANCEL_PX = 80;
export const LOCK_PX = 60;
export const BAR_COUNT = 30;
export const RATES = [1, 1.5, 2] as const;
export const PERMISSION_REASON = 'So you can send voice notes and practise how words sound.';
export const DENIED_TEXT = 'Turn on the microphone for Talkin in Settings';

// AAC (.m4a) mono 44.1 kHz 64 kbps on phones; the web recorder writes WebM/Opus by itself.
export const VOICE_OPTIONS: RecordingOptions = {
  extension: '.m4a',
  sampleRate: 44100,
  numberOfChannels: 1,
  bitRate: 64000,
  isMeteringEnabled: true,
  android: { outputFormat: 'mpeg4', audioEncoder: 'aac' },
  ios: {
    outputFormat: IOSOutputFormat.MPEG4AAC,
    audioQuality: AudioQuality.MEDIUM,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
  web: { mimeType: 'audio/webm;codecs=opus', bitsPerSecond: 64000 },
};

export function formatClock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const rateLabel = (r: number) => `${r}×`;
export const nextRate = (r: number) => RATES[(RATES.indexOf(r as (typeof RATES)[number]) + 1) % RATES.length];

export type Gesture = 'cancel' | 'lock' | 'hold';
export const gestureOf = (dx: number, dy: number): Gesture => (dx < -CANCEL_PX ? 'cancel' : dy < -LOCK_PX ? 'lock' : 'hold');

// Same id, same bars, on every phone: a small string hash drives a simple generator.
export function hashBars(seed: string, count = BAR_COUNT): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
  const bars: number[] = [];
  for (let i = 0; i < count; i++) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    bars.push(0.2 + 0.8 * (h / 4294967296));
  }
  return bars;
}

// Metering is in dB (about -60 quiet to 0 loud). Averages the samples into `count` bars of height 0.15 to 1.
export function levelsToBars(levels: number[], count = BAR_COUNT): number[] {
  if (levels.length === 0) return [];
  const bars: number[] = [];
  for (let i = 0; i < count; i++) {
    const from = Math.floor((i * levels.length) / count);
    const to = Math.max(from + 1, Math.floor(((i + 1) * levels.length) / count));
    const part = levels.slice(from, Math.min(to, levels.length));
    const db = part.reduce((a, b) => a + b, 0) / part.length;
    bars.push(0.15 + 0.85 * Math.min(1, Math.max(0, (db + 60) / 60)));
  }
  return bars;
}
