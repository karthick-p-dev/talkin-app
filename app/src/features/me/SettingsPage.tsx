import { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme';
import { Icon } from '../../ui';
import { useT } from '../../i18n';

export function SettingsPage({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  return (
    <ScrollView
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: 100, gap: spacing.lg }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('me.common.back')} onPress={onBack} style={styles.side}>
          <Icon name="chevron-back" size={20} />
        </Pressable>
        <Text style={{ color: colors.text, fontSize: 17, fontWeight: '600' }}>{title}</Text>
        <View style={styles.side} />
      </View>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  side: { width: 32, height: 32, justifyContent: 'center' },
});
