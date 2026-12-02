import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';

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
          borderColor: colors.glassBorder,
          borderRadius: radius.bubble,
          padding: spacing.md,
        },
        mine ? { borderBottomRightRadius: radius.bubbleTail } : { borderBottomLeftRadius: radius.bubbleTail },
      ]}
    >
      <Text style={{ color: fg, fontSize: typography.body.fontSize }}>{text}</Text>
      {translation ? (
        <Text style={{ color: sub, opacity: 0.75, fontSize: typography.small.fontSize, marginTop: spacing.xs }}>{translation}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ base: { maxWidth: '80%', borderWidth: StyleSheet.hairlineWidth } });
