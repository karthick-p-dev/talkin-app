import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useTheme } from '../theme';

export interface TabItem {
  key: string;
  label: string;
}

interface Props {
  tabs: TabItem[];
  activeKey: string;
  onChange: (key: string) => void;
}

export function TabBar({ tabs, activeKey, onChange }: Props) {
  const { colors, spacing, typography, blur, scheme } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { borderTopColor: colors.glassBorder, backgroundColor: colors.glass }]}
    >
      <BlurView intensity={blur.intensity} tint={scheme} style={StyleSheet.absoluteFill} />
      {tabs.map((tab) => {
        const active = tab.key === activeKey;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(tab.key)}
            style={[styles.tab, { paddingVertical: spacing.md }]}
          >
            <Text
              style={{
                color: active ? colors.text : colors.textMuted,
                fontSize: typography.small.fontSize + 1,
                fontWeight: active ? '700' : '400',
              }}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  tab: { flex: 1, alignItems: 'center' },
});
