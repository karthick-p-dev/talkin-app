import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '../../../i18n';
import { useTheme } from '../../../theme';
import { Icon } from '../../../ui';
import { cycleRate, seekTo, togglePlay, usePlayback } from './playback';
import { formatClock, rateLabel } from './voiceUtil';
import { Wave } from './Wave';

interface Props {
  /** Stable key for "only one plays at a time": the message id, or the clientId while sending. */
  id: string;
  uri: string;
  durationMs: number;
  bars: number[];
  mine?: boolean;
}

// The inside of a voice bubble: play or pause, wave, countdown, speed chip.
export function VoiceBubble({ id, uri, durationMs, bars, mine }: Props) {
  const t = useT();
  const { colors } = useTheme();
  const pb = usePlayback(id);
  const fg = mine ? colors.onAccent : colors.text;
  const progress = pb.active && durationMs > 0 ? pb.positionMs / durationMs : 0;
  const shown = pb.active ? Math.max(0, durationMs - pb.positionMs) : durationMs;
  return (
    <View testID="voice-bubble" style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={pb.playing ? t('chat.pauseVoice') : t('chat.playVoice')}
        onPress={() => togglePlay(id, uri, durationMs)}
        style={[styles.play, { backgroundColor: mine ? colors.onAccent : colors.accent }]}
      >
        <Icon name={pb.playing ? 'pause' : 'play'} size={14} color={mine ? colors.accent : colors.onAccent} />
      </Pressable>
      <Wave bars={bars} progress={progress} color={fg} onSeek={(f) => seekTo(id, uri, durationMs, f)} />
      <Text testID="voice-duration" style={{ color: fg, opacity: 0.8, fontSize: 11, fontVariant: ['tabular-nums'] }}>{formatClock(shown)}</Text>
      {pb.active ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('chat.playbackSpeed', { rate: pb.rate })} onPress={() => cycleRate(id)} hitSlop={6} style={styles.speed}>
          <Text style={{ color: fg, fontSize: 10, fontWeight: '800' }}>{rateLabel(pb.rate)}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 200 },
  play: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  speed: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(127,127,127,0.25)' },
});
