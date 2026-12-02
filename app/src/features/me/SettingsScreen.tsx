import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { TokenStore } from '../../api/tokenStore';
import { useTheme } from '../../theme';
import { Button, GlassCard, Icon, IconName } from '../../ui';
import { BlockedUser, getBlocked } from './meApi';

interface Props {
  api: ApiClient;
  store: TokenStore;
  onBack: () => void;
  onLoggedOut: () => void;
}

const ROWS: { label: string; icon: IconName }[] = [
  { label: 'Edit profile', icon: 'create-outline' },
  { label: 'Notifications', icon: 'notifications-outline' },
  { label: 'Appearance', icon: 'color-palette-outline' },
  { label: 'Privacy', icon: 'lock-closed-outline' },
  { label: 'Help and about', icon: 'help-circle-outline' },
];

export function SettingsScreen({ api, store, onBack, onLoggedOut }: Props) {
  const { colors, spacing } = useTheme();
  const [blocked, setBlocked] = useState<BlockedUser[] | null>(null);
  const [blockedFailed, setBlockedFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getBlocked(api).then((l) => setBlocked(Array.isArray(l) ? l : []), () => setBlockedFailed(true));
  }, [api]);

  async function logOut() {
    setError(null);
    const tokens = await store.get();
    try {
      if (tokens) await api.post('/api/auth/logout', { refreshToken: tokens.refreshToken });
    } catch {
      setError('Could not reach the server. You are logged out on this phone.');
    }
    await store.clear();
    onLoggedOut();
  }

  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ paddingBottom: 100 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', margin: spacing.md, gap: 12 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack}>
          <Icon name="chevron-back" />
        </Pressable>
        <Text style={{ color: colors.text, fontSize: 30, fontWeight: '700' }}>Settings</Text>
      </View>
      <GlassCard style={{ margin: spacing.md }}>
        {ROWS.map((r) => (
          <View key={r.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: spacing.sm }}>
            <Icon name={r.icon} />
            <Text style={{ color: colors.text, fontSize: 17 }}>{r.label}</Text>
          </View>
        ))}
      </GlassCard>

      <Text style={{ color: colors.textMuted, fontSize: 11, marginHorizontal: spacing.md }}>Block list</Text>
      <GlassCard style={{ margin: spacing.md }}>
        {blockedFailed ? <Text style={{ color: colors.danger }}>Could not load the block list.</Text> : null}
        {blocked && blocked.length === 0 ? <Text style={{ color: colors.textMuted }}>No blocked people.</Text> : null}
        {(blocked ?? []).map((b) => (
          <Text key={b.id} testID="blocked-row" style={{ color: colors.text, paddingVertical: spacing.xs }}>
            {b.displayName || b.username}
          </Text>
        ))}
      </GlassCard>

      {error ? <Text style={{ color: colors.danger, margin: spacing.md }}>{error}</Text> : null}
      <View style={{ margin: spacing.md }}>
        <Button variant="danger" title="Log out" onPress={logOut} />
      </View>
    </ScrollView>
  );
}
