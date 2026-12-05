import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '../../../i18n';
import { useTheme } from '../../../theme';
import { Avatar, Icon, IconName } from '../../../ui';

// Design screens 10 and 12: the round mic button. Red slash = off, grey = the host locked it.
export function MicButton({ muted, locked, onPress, size = 38 }: { muted: boolean; locked: boolean; onPress: () => void; size?: number }) {
  const t = useT();
  const { colors } = useTheme();
  const bg = locked ? colors.fill : muted ? 'rgba(255,59,48,0.12)' : colors.accent;
  const fg = locked ? colors.textMuted : muted ? colors.danger : colors.onAccent;
  const label = locked ? t('rooms.mic.lockedByHost') : muted ? t('rooms.mic.unmute') : t('rooms.mic.mute');
  return (
    <Pressable
      testID="mic-button"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: locked }}
      disabled={locked}
      onPress={onPress}
      style={[styles.mic, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg }]}
    >
      <Icon name={muted || locked ? 'mic-off' : 'mic'} size={Math.round(size * 0.5)} color={fg} />
    </Pressable>
  );
}

export function StatusCard({ testID, icon, tone, title, text, action, onAction, extra }: {
  testID: string; icon: IconName; tone?: 'danger'; title: string; text?: string; action?: string; onAction?: () => void; extra?: string;
}) {
  const { colors } = useTheme();
  const color = tone === 'danger' ? colors.danger : colors.text;
  return (
    <View testID={testID} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.glassBorder }]}>
      <View style={[styles.dot, { backgroundColor: tone === 'danger' ? 'rgba(255,59,48,0.12)' : colors.fill }]}>
        <Icon name={icon} size={16} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{title}</Text>
        {text ? <Text style={{ color: colors.textMuted, fontSize: 12 }}>{text}</Text> : null}
        {extra ? <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>{extra}</Text> : null}
      </View>
      {action ? (
        <Pressable accessibilityRole="button" accessibilityLabel={action} onPress={onAction} style={[styles.act, { backgroundColor: colors.accent }]}>
          <Text style={{ color: colors.onAccent, fontWeight: '700', fontSize: 12 }}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export const openSettings = () => {
  if (Platform.OS !== 'web') void Linking.openSettings();
};

// Design screen 6: the bar that stays on every tab while I am in a room.
export function RoomBar({ topic, faces, line, voice, muted, locked, onOpen, onMic, onLeave }: {
  topic: string;
  faces: { initials: string; color?: string }[];
  line: string;
  voice: boolean;
  muted: boolean;
  locked: boolean;
  onOpen: () => void;
  onMic: () => void;
  onLeave: () => void;
}) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <View testID="room-bar" style={[styles.bar, { backgroundColor: colors.surface, borderColor: colors.glassBorder }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('rooms.bar.return', { topic })} onPress={onOpen} style={styles.barMain}>
        <View style={{ flexDirection: 'row' }}>
          {faces.slice(0, 3).map((f, i) => (
            <View key={i} style={{ marginLeft: i ? -8 : 0 }}>
              <Avatar size={26} initials={f.initials} color={f.color} />
            </View>
          ))}
        </View>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{topic}</Text>
          <Text numberOfLines={1} testID="room-bar-line" style={{ color: colors.textMuted, fontSize: 11 }}>{line}</Text>
        </View>
      </Pressable>
      {voice ? <MicButton muted={muted} locked={locked} onPress={onMic} size={34} /> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={t('rooms.bar.leaveParty')} onPress={onLeave} style={[styles.leave, { backgroundColor: 'rgba(255,59,48,0.12)' }]}>
        <Text style={{ color: colors.danger, fontWeight: '700', fontSize: 12 }}>{t('rooms.bar.leave')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  mic: { alignItems: 'center', justifyContent: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 12, marginTop: 8, padding: 10, borderRadius: 14, borderWidth: 1 },
  dot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  act: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, padding: 8, paddingLeft: 10, borderRadius: 20, borderWidth: 1 },
  barMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  leave: { paddingHorizontal: 12, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
