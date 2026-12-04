export const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

// Chat-log duration: 4:21, 0:07.
export const shortClock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export interface CallLogInfo {
  label: string;
  missed: boolean;
  outgoing: boolean;
  duration?: string;
}

export function callLog(call: { endReason: string; durationMs: number; outgoing: boolean }): CallLogInfo {
  const { endReason: r, outgoing } = call;
  if (r === 'completed') return { label: 'Voice call', missed: false, outgoing, duration: shortClock(call.durationMs) };
  if (outgoing) {
    const label = r === 'declined' ? 'Declined' : r === 'busy' ? 'Busy' : r === 'cancelled' ? 'Cancelled' : r === 'failed' ? "Couldn't connect" : 'No answer';
    return { label, missed: false, outgoing };
  }
  if (r === 'declined') return { label: 'Declined voice call', missed: false, outgoing };
  if (r === 'failed') return { label: "Couldn't connect", missed: false, outgoing };
  return { label: 'Missed voice call', missed: true, outgoing };
}
