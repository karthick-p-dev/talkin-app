import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '../theme';
import { Icon } from './Icon';

interface Props {
  value: number;
  size?: number;
  onChange?: (stars: number) => void;
}

export function Stars({ value, size = 14, onChange }: Props) {
  const { colors } = useTheme();
  const rounded = Math.round(value);
  return (
    <View style={styles.row} accessibilityLabel={`${value} stars`} testID="stars">
      {[1, 2, 3, 4, 5].map((n) => {
        const icon = <Icon name={n <= rounded ? 'star' : 'star-outline'} size={size} color={n <= rounded ? '#FF9F0A' : colors.textMuted} />;
        return onChange ? (
          <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n} ${n === 1 ? 'star' : 'stars'}`} onPress={() => onChange(n)}>
            {icon}
          </Pressable>
        ) : (
          <View key={n}>{icon}</View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: 2 } });
