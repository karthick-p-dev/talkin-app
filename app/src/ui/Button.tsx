import { Pressable, StyleProp, StyleSheet, Text, ViewStyle } from 'react-native';
import { useTheme } from '../theme';
import { Icon, IconName } from './Icon';

export type ButtonVariant = 'primary' | 'glass' | 'danger' | 'dangerText';

interface Props {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  icon?: IconName;
  size?: 'md' | 'sm';
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Button({ title, onPress, variant = 'primary', disabled, icon, size = 'md', style, testID }: Props) {
  const { colors, radius, spacing, typography } = useTheme();
  const palette = {
    primary: { bg: colors.accent, fg: colors.onAccent, border: 'transparent' },
    glass: { bg: colors.glass, fg: colors.text, border: colors.glassBorder },
    danger: { bg: colors.danger, fg: '#FFFFFF', border: 'transparent' },
    dangerText: { bg: 'transparent', fg: colors.danger, border: 'transparent' },
  }[variant];
  return (
    <Pressable
      testID={testID}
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
          paddingVertical: size === 'sm' ? spacing.xs + 2 : spacing.md,
          paddingHorizontal: size === 'sm' ? spacing.lg : spacing.xl,
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={18} color={palette.fg} /> : null}
      <Text style={{ color: palette.fg, fontSize: size === 'sm' ? 13 : typography.body.fontSize, fontWeight: '600' }}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
});
