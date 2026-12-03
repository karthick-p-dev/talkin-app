import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { Icon } from './Icon';

interface Props {
  gender?: string | null;
  age?: number | null;
}

const PINK = { bg: 'rgba(255,45,85,0.14)', fg: '#FF2D55' };
const BLUE = { bg: 'rgba(0,113,227,0.14)', fg: '#0A84FF' };

export function GenderAgeBadge({ gender, age }: Props) {
  const { colors } = useTheme();
  const g = gender?.toLowerCase();
  const icon = g === 'female' ? 'female-outline' : g === 'male' ? 'male-outline' : null;
  if (!icon && !age) return null;
  const tint = g === 'female' ? PINK : g === 'male' ? BLUE : { bg: colors.chipBg, fg: colors.textMuted };
  return (
    <View testID="gender-age-badge" style={[styles.pill, { backgroundColor: tint.bg }]}>
      {icon ? <Icon name={icon} size={12} color={tint.fg} /> : null}
      {age ? <Text style={{ color: tint.fg, fontSize: 12, fontWeight: '600' }}>{age}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 3, alignSelf: 'center', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
});
