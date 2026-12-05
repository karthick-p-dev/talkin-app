import { t } from '../../i18n';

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
  if (r === 'completed') return { label: t('calls.voiceCall'), missed: false, outgoing, duration: shortClock(call.durationMs) };
  if (outgoing) {
    const label = r === 'declined' ? t('calls.declined') : r === 'busy' ? t('calls.busy') : r === 'cancelled' ? t('calls.cancelled') : r === 'failed' ? t('calls.couldntConnect') : t('calls.noAnswer');
    return { label, missed: false, outgoing };
  }
  if (r === 'declined') return { label: t('calls.declinedVoiceCall'), missed: false, outgoing };
  if (r === 'failed') return { label: t('calls.couldntConnect'), missed: false, outgoing };
  return { label: t('calls.missedVoiceCall'), missed: true, outgoing };
}
