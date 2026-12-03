import { StyleSheet, TextInput, TextInputProps, View } from 'react-native';
import { useTheme } from '../theme';
import { Icon } from './Icon';

type Props = Omit<TextInputProps, 'style'> & { label: string };

export function SearchField({ label, ...input }: Props) {
  const { colors, radius } = useTheme();
  return (
    <View style={[styles.wrap, { backgroundColor: colors.fill, borderRadius: radius.input }]}>
      <Icon name="search-outline" size={16} color={colors.textMuted} />
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        {...input}
        style={[styles.input, { color: colors.text }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  input: { flex: 1, fontSize: 15, padding: 0 },
});
