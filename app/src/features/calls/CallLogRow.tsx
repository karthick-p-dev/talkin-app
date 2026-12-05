import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '../../i18n';
import { useTheme } from '../../theme';
import { Icon } from '../../ui';
import { callLog } from './callText';

// Screen 6: a centred pill in the chat. Tap to call back.
export function CallLogRow({ call, time, onPress }: { call: { endReason: string; durationMs: number; outgoing: boolean }; time?: string; onPress?: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  const info = callLog(call);
  const tint = info.missed ? colors.danger : colors.text;
  return (
    <Pressable testID="call-log" accessibilityRole="button" accessibilityLabel={t('calls.callBackLabel', { label: `${info.label}${info.duration ? ' ' + info.duration : ''}` })} onPress={onPress} style={[styles.pill, { backgroundColor: colors.fill }]}>
      <View style={[styles.ic, { backgroundColor: colors.surface }]}>
        <Icon name={info.outgoing ? 'arrow-up-outline' : 'arrow-down-outline'} size={13} color={tint} />
      </View>
      <Text style={{ color: tint, fontSize: 12.5 }}>
        {info.label}
        {info.duration ? ` ${info.duration}` : ''}
      </Text>
      {time ? <Text style={{ color: colors.textMuted, fontSize: 11, marginLeft: 2 }}>{time}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 14 },
  ic: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
