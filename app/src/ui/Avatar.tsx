import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';

interface Props {
  initials: string;
  size?: number;
  color?: string;
  storyRing?: boolean;
  online?: boolean;
  /** Country flag emoji, shown as a small round badge at the bottom-left. */
  flag?: string;
}

export function Avatar({ initials, size = 44, color, storyRing, online, flag }: Props) {
  const { colors } = useTheme();
  const ring = storyRing ? 2 : 0;
  const total = size + ring * 4;
  return (
    <View style={{ width: total, height: total }}>
      <View
        testID="avatar-ring"
        style={[
          styles.center,
          {
            width: total,
            height: total,
            borderRadius: total / 2,
            borderWidth: ring,
            borderColor: storyRing ? colors.accent : 'transparent',
          },
        ]}
      >
        <View
          style={[
            styles.center,
            { width: size, height: size, borderRadius: size / 2, backgroundColor: color ?? colors.avatarFrom },
          ]}
        >
          <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: size * 0.38 }}>{initials}</Text>
        </View>
      </View>
      {flag ? (
        <View
          testID="avatar-flag"
          style={[styles.flag, { width: Math.max(16, size * 0.36), height: Math.max(16, size * 0.36), borderRadius: Math.max(8, size * 0.18), backgroundColor: colors.surface, borderColor: colors.surface }]}
        >
          <Text style={{ fontSize: Math.max(9, size * 0.22) }}>{flag}</Text>
        </View>
      ) : null}
      {online ? (
        <View
          testID="avatar-online"
          style={[
            styles.dot,
            // The dot grows with the avatar, so it stays visible on a big profile picture.
            size >= 64
              ? { width: 22, height: 22, borderRadius: 11, borderWidth: 3, right: ring * 2 + 2, bottom: ring * 2 + 2 }
              : null,
            { backgroundColor: colors.onlineDot, borderColor: colors.surface },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  flag: { position: 'absolute', left: -2, bottom: -2, borderWidth: 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  dot: { position: 'absolute', right: 0, bottom: 0, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
});
