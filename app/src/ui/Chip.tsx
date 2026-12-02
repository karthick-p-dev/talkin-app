import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';

export type ChipKind = 'speak' | 'learning' | 'plain';

interface Props {
  label: string;
  kind?: ChipKind;
}

export function Chip({ label, kind = 'plain' }: Props) {
  const { colors, radius, spacing, typography } = useTheme();
  const palette = {
    speak: { bg: colors.speakBg, fg: colors.speakText },
    learning: { bg: colors.learningBg, fg: colors.learningText },
    plain: { bg: colors.chipBg, fg: colors.textMuted },
  }[kind];
  return (
    <View
      testID={`chip-${kind}`}
      style={[styles.base, { backgroundColor: palette.bg, borderRadius: radius.chip, paddingHorizontal: spacing.md, paddingVertical: spacing.xs }]}
    >
      <Text style={{ color: palette.fg, fontSize: typography.small.fontSize, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ base: { alignSelf: 'flex-start' } });
