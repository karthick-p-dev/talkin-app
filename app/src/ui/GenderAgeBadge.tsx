import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { Icon } from './Icon';

interface Props {
  gender?: string | null;
  age?: number | null;
}

// Solid pill: gender symbol (♂ / ♀) and age inside. Male blue, female rose (Karthick, 2026-12-03).
const ROSE = '#F43F5E';
const BLUE = '#0A84FF';

export function GenderAgeBadge({ gender, age }: Props) {
  const { colors } = useTheme();
  const g = gender?.toLowerCase();
  const icon = g === 'female' ? 'female' : g === 'male' ? 'male' : null;
  if (!icon && !age) return null;
  const bg = g === 'female' ? ROSE : g === 'male' ? BLUE : colors.chipBg;
  const fg = icon ? '#FFFFFF' : colors.textMuted;
  return (
    <View
      testID="gender-age-badge"
      accessibilityLabel={[g === 'female' ? 'Female' : g === 'male' ? 'Male' : '', age ? `${age}` : ''].filter(Boolean).join(', ')}
      style={[styles.pill, { backgroundColor: bg }]}
    >
      {icon ? <Icon name={icon} size={11} color={fg} /> : null}
      {age ? <Text style={{ color: fg, fontSize: 11, fontWeight: '700' }}>{age}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'center', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
});
