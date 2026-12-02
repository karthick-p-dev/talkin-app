import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { Icon } from './Icon';

interface Props {
  text: string;
  mine?: boolean;
  translation?: string;
}

export function MessageBubble({ text, mine, translation }: Props) {
  const { colors, radius, spacing, typography } = useTheme();
  const fg = mine ? colors.onAccent : colors.text;
  const sub = mine ? colors.onAccent : colors.textMuted;
  return (
    <View
      testID={mine ? 'bubble-mine' : 'bubble-theirs'}
      style={[
        styles.base,
        {
          alignSelf: mine ? 'flex-end' : 'flex-start',
          backgroundColor: mine ? colors.accent : colors.bubbleTheirs,
          paddingVertical: spacing.sm + 1,
          borderRadius: radius.bubble,
          padding: spacing.md,
        },
        mine ? { borderBottomRightRadius: radius.bubbleTail } : { borderBottomLeftRadius: radius.bubbleTail },
      ]}
    >
      <Text style={{ color: fg, fontSize: typography.body.fontSize }}>{text}</Text>
      {translation ? (
        <View testID="bubble-translation" style={[styles.tr, { borderTopColor: mine ? 'rgba(255,255,255,0.25)' : colors.glassBorder, marginTop: spacing.xs, paddingTop: spacing.xs }]}>
          <Icon name="globe-outline" size={11} color={sub} />
          <Text style={{ color: sub, opacity: 0.8, fontSize: 12, marginLeft: 4, flexShrink: 1 }}>{translation}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { maxWidth: '78%' },
  tr: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth },
});
