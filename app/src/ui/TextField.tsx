import { StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { useTheme } from '../theme';

interface Props extends Omit<TextInputProps, 'style'> {
  label?: string;
  error?: string;
}

export function TextField({ label, error, ...input }: Props) {
  const { colors, radius, spacing, typography } = useTheme();
  return (
    <View>
      {label ? (
        <Text style={{ color: colors.textMuted, fontSize: typography.small.fontSize, marginBottom: spacing.xs }}>{label}</Text>
      ) : null}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        {...input}
        style={[
          styles.input,
          {
            color: colors.text,
            backgroundColor: colors.glass,
            borderColor: error ? colors.danger : colors.glassBorder,
            borderRadius: radius.input,
            padding: spacing.md,
            fontSize: typography.body.fontSize,
          },
        ]}
      />
      {error ? (
        <Text style={{ color: colors.danger, fontSize: typography.small.fontSize, marginTop: spacing.xs }}>{error}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ input: { borderWidth: StyleSheet.hairlineWidth } });
