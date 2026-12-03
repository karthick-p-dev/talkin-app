import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';

export type ChipKind = 'speak' | 'learning' | 'plain' | 'on' | 'tag';

interface Props {
  label: string;
  kind?: ChipKind;
}

export function Chip({ label, kind = 'plain' }: Props) {
  const { colors, radius, spacing, typography } = useTheme();
  const palette = {
    speak: { bg: colors.speakBg, fg: colors.speakText, border: 'transparent' },
    learning: { bg: colors.learningBg, fg: colors.learningText, border: colors.learningBorder },
    on: { bg: colors.accent, fg: colors.onAccent, border: 'transparent' },
    plain: { bg: colors.chipBg, fg: colors.text, border: 'transparent' },
    // Interest tag: sits on a grey card, so it uses the screen colour to stand out.
    tag: { bg: colors.surface, fg: colors.text, border: colors.glassBorder },
  }[kind];
  return (
    <View
      testID={`chip-${kind}`}
      style={[styles.base, { backgroundColor: palette.bg, borderColor: palette.border, borderWidth: 1, borderRadius: radius.chip, paddingHorizontal: spacing.md, paddingVertical: spacing.xs }]}
    >
      <Text style={{ color: palette.fg, fontSize: 12, fontWeight: '500' }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ base: { alignSelf: 'flex-start' } });
