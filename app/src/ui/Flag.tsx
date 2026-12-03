import { StyleProp, Text, TextStyle } from 'react-native';
import { codeOf, flagOf } from '../features/profile/flag';

export function flagLabel(country?: string | null): string {
  if (!country?.trim()) return '';
  const code = codeOf(country);
  return code ? `${flagOf(country)} ${code}` : country.trim();
}

export function Flag({ country, style }: { country?: string | null; style?: StyleProp<TextStyle> }) {
  const label = flagLabel(country);
  return label ? (
    <Text testID="flag" style={style}>
      {label}
    </Text>
  ) : null;
}
