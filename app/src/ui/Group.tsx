import { Children, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { Icon, IconName } from './Icon';

export function Group({ children, testID }: { children: ReactNode; testID?: string }) {
  const { colors } = useTheme();
  const items = Children.toArray(children);
  return (
    <View testID={testID ?? 'group'} style={[styles.group, { backgroundColor: colors.fill }]}>
      {items.map((c, i) => (
        <View key={i} style={i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.glassBorder } : undefined}>
          {c}
        </View>
      ))}
    </View>
  );
}

interface CellProps {
  label: string;
  icon?: IconName;
  value?: string;
  chevron?: boolean;
  destructive?: boolean;
  onPress?: () => void;
}

export function Cell({ label, icon, value, chevron, destructive, onPress }: CellProps) {
  const { colors, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={!onPress}
      onPress={onPress}
      style={[styles.cell, { padding: spacing.lg, justifyContent: destructive ? 'center' : 'flex-start' }]}
    >
      {icon ? <Icon name={icon} size={18} /> : null}
      <Text style={[styles.label, { color: destructive ? colors.danger : colors.text, flex: 1, textAlign: destructive ? 'center' : 'left', fontWeight: destructive ? '500' : '400' }]}>
        {label}
      </Text>
      {value ? <Text style={{ color: colors.textMuted, fontSize: 15 }}>{value}</Text> : null}
      {chevron ? <Icon name="chevron-forward" size={14} color={colors.textMuted} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { borderRadius: 14, overflow: 'hidden' },
  cell: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { fontSize: 17 },
});
