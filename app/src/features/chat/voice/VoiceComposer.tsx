import { useEffect, useRef } from 'react';
import { Animated, Linking, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '../../../i18n';
import { useTheme } from '../../../theme';
import { Icon } from '../../../ui';
import { togglePlay, usePlayback } from './playback';
import { VoiceRecorder } from './useVoiceRecorder';
import { BAR_COUNT, formatClock, hashBars, levelsToBars } from './voiceUtil';
import { Wave } from './Wave';

// Right-hand slot of the composer. One view stays mounted from press to release so the drag is not lost.
export function MicSlot({ rec }: { rec: VoiceRecorder }) {
  const t = useT();
  const { colors } = useTheme();
  const r = useRef(rec);
  r.current = rec;
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => r.current.phase === 'idle',
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => void r.current.begin(),
      onPanResponderMove: (_e, g) => r.current.drag(g.dx, g.dy),
      onPanResponderRelease: (_e, g) => r.current.release(g.dx, g.dy),
      onPanResponderTerminate: (_e, g) => r.current.release(g.dx, g.dy),
    }),
  ).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const holding = rec.phase === 'holding';
  useEffect(() => {
    if (!holding) return;
    const a = Animated.loop(Animated.sequence([Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: false }), Animated.timing(pulse, { toValue: 0, duration: 600, useNativeDriver: false })]));
    a.start();
    return () => a.stop();
  }, [holding, pulse]);

  if (rec.phase === 'locked' || rec.phase === 'ready') {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={t('chat.sendVoice')} onPress={() => void rec.sendLocked()} style={[styles.mic, { backgroundColor: colors.accent }]}>
        <Icon name="arrow-up" size={20} color={colors.onAccent} />
      </Pressable>
    );
  }
  return (
    <View {...pan.panHandlers} accessibilityRole="button" accessibilityLabel={t('chat.recordVoice')} accessible style={holding ? styles.bigWrap : undefined}>
      {holding ? (
        <Animated.View style={[styles.big, { backgroundColor: colors.danger, shadowColor: colors.danger, shadowOpacity: 0.4, shadowRadius: pulse.interpolate({ inputRange: [0, 1], outputRange: [6, 12] }) }]}>
          <Icon name="mic" size={26} color="#fff" />
        </Animated.View>
      ) : (
        <View style={[styles.mic, { backgroundColor: colors.accent }]}>
          <Icon name="mic-outline" size={20} color={colors.onAccent} />
        </View>
      )}
    </View>
  );
}

// Screen 2: red dot, timer and the "slide to cancel" line.
export function RecordingBar({ rec }: { rec: VoiceRecorder }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <View testID="recording-bar" style={[styles.bar, { backgroundColor: colors.fill }]}>
      <PulseDot />
      <Text testID="record-timer" style={{ color: colors.text, fontWeight: '700', fontSize: 14, fontVariant: ['tabular-nums'] }}>{formatClock(rec.elapsedMs)}</Text>
      <View style={styles.slide}>
        <Icon name="chevron-back" size={14} color={rec.willCancel ? colors.danger : colors.textMuted} />
        <Text style={{ color: rec.willCancel ? colors.danger : colors.textMuted, fontSize: 12 }}>{rec.willCancel ? t('chat.releaseCancel') : t('chat.slideCancel')}</Text>
      </View>
    </View>
  );
}

function PulseDot() {
  const { colors } = useTheme();
  const o = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([Animated.timing(o, { toValue: 0.25, duration: 500, useNativeDriver: false }), Animated.timing(o, { toValue: 1, duration: 500, useNativeDriver: false })]));
    a.start();
    return () => a.stop();
  }, [o]);
  return <Animated.View testID="record-dot" style={[styles.dot, { backgroundColor: colors.danger, opacity: o }]} />;
}

// The lock that sits above the mic while holding (screen 2).
export function LockHandle() {
  const { colors } = useTheme();
  return (
    <View testID="lock-handle" pointerEvents="none" style={[styles.lock, { backgroundColor: colors.surface, borderColor: colors.glassBorder }]}>
      <Icon name="lock-closed-outline" size={16} color={colors.textMuted} />
      <Icon name="chevron-up" size={12} color={colors.textMuted} />
    </View>
  );
}

// Screen 3: trash, a preview player and the send arrow (in MicSlot).
export function LockedBar({ rec }: { rec: VoiceRecorder }) {
  const t = useT();
  const { colors } = useTheme();
  const ready = rec.phase === 'ready' && rec.result;
  const pb = usePlayback('preview');
  const total = rec.result?.durationMs ?? rec.elapsedMs;
  const bars = rec.result
    ? rec.result.levels.length
      ? levelsToBars(rec.result.levels)
      : hashBars(rec.result.uri)
    : rec.levels.length
      ? levelsToBars(rec.levels)
      : hashBars('live', BAR_COUNT);
  const shown = ready && pb.active ? Math.max(0, total - pb.positionMs) : total;
  return (
    <View style={styles.lockedRow}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('chat.deleteRecording')} onPress={() => void rec.discard()} style={[styles.round, { backgroundColor: colors.fill }]}>
        <Icon name="trash-outline" size={18} color={colors.danger} />
      </Pressable>
      <View testID="voice-preview" style={[styles.prev, { backgroundColor: colors.fill }]}>
        {ready ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={pb.playing ? t('chat.pausePreview') : t('chat.playPreview')}
            onPress={() => rec.result && togglePlay('preview', rec.result.uri, rec.result.durationMs)}
            style={[styles.play, { backgroundColor: colors.accent }]}
          >
            <Icon name={pb.playing ? 'pause' : 'play'} size={12} color={colors.onAccent} />
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel={t('chat.stopRecording')} onPress={() => void rec.stopLocked()} style={[styles.play, { backgroundColor: colors.danger }]}>
            <Icon name="stop" size={12} color="#fff" />
          </Pressable>
        )}
        <Wave bars={bars} progress={ready && pb.active && total > 0 ? pb.positionMs / total : 0} color={colors.text} />
        <Text testID="preview-duration" style={{ color: colors.text, opacity: 0.8, fontSize: 11, fontVariant: ['tabular-nums'] }}>{formatClock(shown)}</Text>
      </View>
    </View>
  );
}

// Tiny tip above the mic after a tap that was too short (under 1 second).
export function HoldHint() {
  const t = useT();
  const { colors } = useTheme();
  return (
    <View testID="hold-hint" pointerEvents="none" style={[styles.hint, { backgroundColor: colors.fill }]}>
      <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>{t('chat.holdToRecord')}</Text>
    </View>
  );
}

// Shown when the microphone is refused.
export function DeniedCard({ onClose }: { onClose: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <View testID="mic-denied" style={[styles.denied, { backgroundColor: colors.surface, borderColor: colors.glassBorder }]}>
      <Icon name="mic-off-outline" size={20} color={colors.textMuted} />
      <Text style={{ color: colors.text, fontSize: 13, flex: 1 }}>{t('chat.micDenied')}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t('chat.openSettings')} onPress={() => Linking.openSettings().catch(() => {})} style={[styles.open, { backgroundColor: colors.accent }]}>
        <Text style={{ color: colors.onAccent, fontSize: 13, fontWeight: '600' }}>{t('chat.openSettings')}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t('chat.close')} onPress={onClose} hitSlop={8}>
        <Icon name="close" size={18} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  mic: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  bigWrap: { marginRight: -10 },
  big: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', shadowOffset: { width: 0, height: 0 } },
  bar: { flex: 1, height: 38, borderRadius: 19, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  slide: { flexDirection: 'row', alignItems: 'center', marginLeft: 'auto' },
  lock: { position: 'absolute', right: 18, bottom: 108, width: 38, height: 78, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'space-around' },
  lockedRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  prev: { flex: 1, height: 38, borderRadius: 19, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  play: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  hint: { position: 'absolute', right: 12, bottom: 64, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  denied: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, marginTop: 6, padding: 10, borderRadius: 16, borderWidth: 1 },
  open: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
});
