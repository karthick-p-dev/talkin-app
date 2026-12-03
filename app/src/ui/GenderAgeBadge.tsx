import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { Icon } from './Icon';

interface Props {
  gender?: string | null;
  age?: number | null;
}

// Solid pill: gender symbol and age inside. Male blue, female pink, other red (Karthick, 2026-12-03).
const PINK = '#FF4FA3';
const BLUE = '#0A84FF';
const RED = '#EF4444';

export function GenderAgeBadge({ gender, age }: Props) {
  const { colors } = useTheme();
  const g = gender?.toLowerCase();
  const icon = g === 'female' ? 'female' : g === 'male' ? 'male' : g === 'other' ? 'male-female' : null;
  if (!icon && !age) return null;
  const bg = g === 'female' ? PINK : g === 'male' ? BLUE : g === 'other' ? RED : colors.chipBg;
  const fg = icon ? '#FFFFFF' : colors.textMuted;
  return (
    <View
      testID="gender-age-badge"
      accessibilityLabel={[g === 'female' ? 'Female' : g === 'male' ? 'Male' : g === 'other' ? 'Other' : '', age ? `${age}` : ''].filter(Boolean).join(', ')}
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
