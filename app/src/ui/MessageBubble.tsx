import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { Icon } from './Icon';

interface Props {
  text: string;
  mine?: boolean;
  translation?: string;
  reactions?: { glyph: string; count: number; mine: boolean }[];
  onLongPress?: () => void;
}

export function MessageBubble({ text, mine, translation, reactions, onLongPress }: Props) {
  const { colors, radius, spacing, typography } = useTheme();
  const fg = mine ? colors.onAccent : colors.text;
  const sub = mine ? colors.onAccent : colors.textMuted;
  return (
    <View style={[styles.base, { alignSelf: mine ? 'flex-end' : 'flex-start' }]}>
    <Pressable
      testID={mine ? 'bubble-mine' : 'bubble-theirs'}
      accessibilityLabel={`Message: ${text}`}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={[
        {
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
    </Pressable>
    {reactions && reactions.length > 0 ? (
      <View testID="reaction-pills" style={[styles.pills, { justifyContent: mine ? 'flex-end' : 'flex-start' }]}>
        {reactions.map((r) => (
          <View
            key={r.glyph}
            style={[styles.pill, { backgroundColor: colors.fill, borderColor: r.mine ? colors.text : colors.glassBorder }]}
          >
            <Text style={{ fontSize: 12, color: colors.text }}>{r.glyph}</Text>
            {r.count > 1 ? <Text style={{ color: colors.textMuted, fontSize: 11, marginLeft: 3 }}>{r.count}</Text> : null}
          </View>
        ))}
      </View>
    ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { maxWidth: '78%' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: -6, paddingHorizontal: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', borderRadius: 999, borderWidth: 1, paddingHorizontal: 7, paddingVertical: 2 },
  tr: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth },
});
