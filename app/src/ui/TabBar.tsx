import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useTheme } from '../theme';
import { Icon, IconName } from './Icon';

export interface TabItem {
  key: string;
  label: string;
  icon: IconName;
  activeIcon?: IconName;
  dot?: boolean;
}

interface Props {
  tabs: TabItem[];
  activeKey: string;
  onChange: (key: string) => void;
}

export function TabBar({ tabs, activeKey, onChange }: Props) {
  const { colors, spacing, radius, blur, scheme, shadow } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      testID="tab-bar"
      style={[
        styles.bar,
        shadow,
        { borderColor: colors.glassBorder, backgroundColor: colors.glass, borderRadius: radius.tabBar, marginHorizontal: spacing.md + 2 },
      ]}
    >
      <BlurView intensity={blur.intensity} tint={scheme} style={StyleSheet.absoluteFill} />
      {tabs.map((tab) => {
        const active = tab.key === activeKey;
        const tint = active ? colors.text : colors.textMuted;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: active }}
            onPress={() => onChange(tab.key)}
            style={[styles.tab, active && { backgroundColor: colors.fill }, { borderRadius: radius.tabBar - 6 }]}
          >
            <View>
              <Icon name={active && tab.activeIcon ? tab.activeIcon : tab.icon} size={22} color={tint} />
              {tab.dot ? <View testID={`tab-dot-${tab.key}`} style={[styles.dot, { backgroundColor: colors.danger, borderColor: colors.surface }]} /> : null}
            </View>
            <Text style={{ color: tint, fontSize: 10, fontWeight: active ? '600' : '500', marginTop: 2 }}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', height: 62, paddingHorizontal: 6, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  dot: { position: 'absolute', top: -2, right: -4, width: 9, height: 9, borderRadius: 5, borderWidth: 1.5 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 6, marginHorizontal: 2 },
});
