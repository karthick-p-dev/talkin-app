import { Pressable, StyleProp, StyleSheet, Text, ViewStyle } from 'react-native';
import { useTheme } from '../theme';

export type ButtonVariant = 'primary' | 'glass' | 'danger';

interface Props {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Button({ title, onPress, variant = 'primary', disabled, style }: Props) {
  const { colors, radius, spacing, typography } = useTheme();
  const palette = {
    primary: { bg: colors.accent, fg: colors.onAccent, border: 'transparent' },
    glass: { bg: colors.glass, fg: colors.text, border: colors.glassBorder },
    danger: { bg: colors.danger, fg: '#FFFFFF', border: 'transparent' },
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.base,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderRadius: radius.button,
          paddingVertical: spacing.md,
          paddingHorizontal: spacing.xl,
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
    >
      <Text style={{ color: palette.fg, fontSize: typography.body.fontSize, fontWeight: '600' }}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
});
