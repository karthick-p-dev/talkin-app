import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '../../i18n';
import { useTheme } from '../../theme';
import { Avatar, Icon, IconName } from '../../ui';
import { CallController, CallState } from './callController';
import { clock } from './callText';
import { useCalls } from './CallsProvider';

const GREEN = '#34C759';
const RED = '#FF3B30';

export const initialsOf = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');

// Same hue as the avatar, pulled toward black for the lower half of the screen.
export function shade(hex: string, keep: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#262b52';
  const n = parseInt(m[1], 16);
  const c = (s: number) => Math.round(((n >> s) & 255) * keep);
  return `rgb(${c(16)},${c(8)},${c(0)})`;
}

function useTick(on: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!on) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [on]);
  return now;
}

const elapsed = (s: CallState, now: number) => (s.answeredAt ? Math.max(0, now - new Date(s.answeredAt).getTime()) : 0);

function Ctrl({ icon, label, on, tone, onPress, rotate, testID }: { icon: IconName; label: string; on?: boolean; tone?: 'end' | 'ok'; onPress: () => void; rotate?: boolean; testID: string }) {
  const bg = tone === 'end' ? RED : tone === 'ok' ? GREEN : on ? '#fff' : 'rgba(255,255,255,0.18)';
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.ctrl}>
      <View style={[styles.ctrlCircle, { backgroundColor: bg }]}>
        <View style={rotate ? { transform: [{ rotate: '135deg' }] } : undefined}>
          <Icon name={icon} size={24} color={on ? '#1D1D1F' : '#fff'} />
        </View>
      </View>
      <Text style={styles.ctrlLabel}>{label}</Text>
    </Pressable>
  );
}

function Sheet({ title, text, button, onPress, onClose, testID }: { title: string; text: string; button: string; onPress: () => void; onClose: () => void; testID: string }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable accessibilityLabel={t('common.close')} onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.35)' }]} />
      <View testID={testID} style={[styles.sheet, { backgroundColor: colors.surface }]}>
        <View style={[styles.grab, { backgroundColor: colors.textMuted }]} />
        <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 4 }}>{title}</Text>
        <Text style={{ color: colors.textMuted, fontSize: 13 }}>{text}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={button} onPress={onPress} style={[styles.sheetBtn, { backgroundColor: colors.accent }]}>
          <Text style={{ color: colors.onAccent, fontWeight: '700', fontSize: 15 }}>{button}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const openSettings = () => Linking.openSettings().catch(() => {});

function CallScreen({ s, c, speakerOk }: { s: CallState; c: CallController; speakerOk: boolean }) {
  const t = useT();
  const now = useTick(s.phase === 'active');
  const base = s.avatar?.color ?? '#7986cb';
  const ringing = s.phase === 'calling' || s.phase === 'incoming';
  const status =
    s.phase === 'ended' ? s.endText ?? t('calls.ended')
    : s.phase === 'failed' || s.phase === 'nomic' ? s.phase === 'failed' ? t('calls.ended') : ''
    : s.phase === 'calling' ? t('calls.calling')
    : s.phase === 'incoming' ? t('calls.incomingTitle')
    : s.phase === 'connecting' ? t('calls.connecting')
    : clock(elapsed(s, now));
  const live = s.phase === 'calling' || s.phase === 'connecting' || s.phase === 'active';
  return (
    <LinearGradient colors={[shade(base, 1), shade(base, 0.32)]} style={styles.call} testID="call-screen">
      {live ? (
        <Pressable testID="call-minimise" accessibilityRole="button" accessibilityLabel={t('calls.minimise')} onPress={() => c.minimize(true)} hitSlop={10} style={styles.min}>
          <Icon name="chevron-down" size={26} color="#fff" />
        </Pressable>
      ) : null}
      <View style={ringing ? styles.ring2 : undefined}>
        <View style={ringing ? styles.ring1 : undefined}>
          <View style={styles.bigAvatar}>
            <Avatar initials={s.avatar?.initials ?? initialsOf(s.name)} color={s.avatar?.color} size={108} />
          </View>
        </View>
      </View>
      <Text testID="call-name" style={styles.name}>{s.name}</Text>
      <Text testID="call-status" style={styles.status}>{status}</Text>
      {s.phase === 'active' ? (
        <View style={styles.net}>
          <Icon name="cellular-outline" size={14} color="#fff" />
          <Text testID="call-net" style={styles.netText}>{s.weak ? t('calls.weak') : t('calls.good')}</Text>
        </View>
      ) : null}
      <View style={{ flex: 1 }} />
      {s.phase === 'incoming' ? (
        <View style={[styles.ctrls, { gap: 70 }]}>
          <Ctrl testID="call-decline" icon="call" label={t('calls.decline')} tone="end" rotate onPress={() => c.hangup()} />
          <Ctrl testID="call-accept" icon="call" label={t('calls.accept')} tone="ok" onPress={() => void c.accept()} />
        </View>
      ) : live ? (
        <View style={styles.ctrls}>
          <Ctrl testID="call-mute" icon={s.muted ? 'mic-off' : 'mic'} label={s.muted ? t('calls.muted') : t('calls.mute')} on={s.muted} onPress={() => c.mute()} />
          <Ctrl testID="call-end" icon="call" label={t('calls.end')} tone="end" rotate onPress={() => c.hangup()} />
          {speakerOk ? <Ctrl testID="call-speaker" icon="volume-high" label={t('calls.speaker')} on={s.speaker} onPress={() => c.speaker()} /> : null}
        </View>
      ) : null}
      {s.phase === 'failed' ? (
        <Sheet testID="call-failed" title={t('calls.failedTitle')} text={t('calls.failedText')} button={t('calls.tryAgain')} onPress={() => c.retry()} onClose={() => c.dismiss()} />
      ) : null}
      {s.phase === 'nomic' ? (
        <Sheet testID="call-nomic" title={t('calls.nomicTitle')} text={t('calls.nomicText')} button={t('calls.openSettings')} onPress={() => { openSettings(); c.dismiss(); }} onClose={() => c.dismiss()} />
      ) : null}
    </LinearGradient>
  );
}

// Screen 5: the green bar. The rest of the app stays usable under it.
export function CallBar({ s, c }: { s: CallState; c: CallController }) {
  const t = useT();
  const now = useTick(s.phase === 'active');
  return (
    <Pressable testID="call-bar" accessibilityRole="button" accessibilityLabel={t('calls.returnToCall')} onPress={() => c.minimize(false)} style={styles.bar}>
      <Icon name="call" size={15} color="#fff" />
      <Text numberOfLines={1} style={styles.barText}>{t('calls.tapToReturn', { name: s.name })}</Text>
      <Text style={styles.barTime}>{s.phase === 'active' ? clock(elapsed(s, now)) : t('calls.calling')}</Text>
    </Pressable>
  );
}

export const barVisible = (s: CallState) => s.minimized && (s.phase === 'calling' || s.phase === 'connecting' || s.phase === 'active');

export function CallOverlay({ speakerOk }: { speakerOk: boolean }) {
  const { controller, state } = useCalls();
  if (!controller || state.phase === 'idle') return null;
  if (state.minimized && barVisible(state)) return <CallBar s={state} c={controller} />;
  return (
    <View style={styles.full} testID="call-overlay">
      <CallScreen s={state} c={controller} speakerOk={speakerOk} />
    </View>
  );
}

const styles = StyleSheet.create({
  full: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 50 },
  call: { flex: 1, alignItems: 'center', paddingTop: 90, paddingHorizontal: 20, paddingBottom: 44 },
  min: { position: 'absolute', top: 48, left: 18 },
  bigAvatar: { borderRadius: 60, borderWidth: 3, borderColor: 'rgba(255,255,255,0.35)', padding: 0 },
  ring1: { padding: 16, borderRadius: 100, backgroundColor: 'rgba(255,255,255,0.12)' },
  ring2: { padding: 16, borderRadius: 120, backgroundColor: 'rgba(255,255,255,0.06)' },
  name: { color: '#fff', fontSize: 24, fontWeight: '700', marginTop: 16 },
  status: { color: 'rgba(255,255,255,0.8)', fontSize: 14, marginTop: 4 },
  net: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  netText: { color: 'rgba(255,255,255,0.8)', fontSize: 12 },
  ctrls: { flexDirection: 'row', gap: 22, justifyContent: 'center', width: '100%' },
  ctrl: { alignItems: 'center', gap: 6 },
  ctrlCircle: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  ctrlLabel: { color: '#fff', fontSize: 11 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingTop: 10, paddingBottom: 30 },
  grab: { width: 36, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 12, opacity: 0.6 },
  sheetBtn: { marginTop: 14, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  bar: { position: 'absolute', top: 10, left: 10, right: 10, zIndex: 60, borderRadius: 16, backgroundColor: GREEN, paddingVertical: 9, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  barText: { flex: 1, color: '#fff', fontSize: 13, fontWeight: '600' },
  barTime: { color: '#fff', fontSize: 13, fontWeight: '700' },
});
