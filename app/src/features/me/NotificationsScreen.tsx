import { Switch, Text, View } from 'react-native';
import { usePrefs } from '../../prefs';
import { useTheme } from '../../theme';
import { Group } from '../../ui';
import { useT } from '../../i18n';
import { SettingsPage } from './SettingsPage';

export function SwitchRow({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', padding: spacing.lg }}>
      <Text style={{ color: colors.text, fontSize: 17, flex: 1 }}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        // iOS green track, white thumb, as in design/apple.html.
        trackColor={{ false: colors.fill, true: colors.onlineDot }}
        thumbColor="#FFFFFF"
        {...({ activeThumbColor: '#FFFFFF' } as object)}
      />
    </View>
  );
}

export function NotificationsScreen({ onBack }: { onBack: () => void }) {
  const { prefs, update } = usePrefs();
  const t = useT();
  return (
    <SettingsPage title={t('me.notifications.title')} onBack={onBack}>
      <Group>
        <SwitchRow label={t('me.notifications.messages')} value={prefs.notifyMessages} onChange={(v) => update({ notifyMessages: v })} />
        <SwitchRow label={t('me.notifications.followers')} value={prefs.notifyFollowers} onChange={(v) => update({ notifyFollowers: v })} />
      </Group>
    </SettingsPage>
  );
}
