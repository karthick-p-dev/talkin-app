import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { TokenStore } from '../../api/tokenStore';
import { useTheme } from '../../theme';
import { Avatar, Cell, Group, Icon } from '../../ui';
import { BlockedUser, getBlocked } from './meApi';

interface Props {
  api: ApiClient;
  store: TokenStore;
  onBack: () => void;
  onLoggedOut: () => void;
}

export function SettingsScreen({ api, store, onBack, onLoggedOut }: Props) {
  const { colors, spacing } = useTheme();
  const [blocked, setBlocked] = useState<BlockedUser[] | null>(null);
  const [blockedFailed, setBlockedFailed] = useState(false);
  const [showBlocked, setShowBlocked] = useState(false);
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

  const header = (title: string, back: () => void) => (
    <View style={styles.bar}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} style={styles.side}>
        <Icon name="chevron-back" size={20} />
      </Pressable>
      <Text style={{ color: colors.text, fontSize: 17, fontWeight: '600' }}>{title}</Text>
      <View style={styles.side} />
    </View>
  );

  if (showBlocked) {
    return (
      <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: 100, gap: spacing.lg }}>
        {header('Blocked', () => setShowBlocked(false))}
        {blockedFailed ? <Text style={{ color: colors.danger }}>Could not load the block list.</Text> : null}
        {blocked && blocked.length === 0 ? <Text style={{ color: colors.textMuted, textAlign: 'center' }}>No blocked people.</Text> : null}
        {blocked && blocked.length > 0 ? (
          <Group>
            {blocked.map((b) => {
              const name = b.displayName || b.username;
              return (
                <View key={b.id} testID="blocked-row" style={[styles.person, { padding: spacing.md }]}>
                  <Avatar size={36} initials={name.slice(0, 2).toUpperCase()} />
                  <View>
                    <Text style={{ color: colors.text, fontSize: 17 }}>{name}</Text>
                    <Text style={{ color: colors.textMuted, fontSize: 13 }}>@{b.username}</Text>
                  </View>
                </View>
              );
            })}
          </Group>
        ) : null}
      </ScrollView>
    );
  }

  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: 100, gap: spacing.lg }}>
      {header('Settings', onBack)}
      <Group>
        <Cell icon="person-outline" label="Basic information" chevron />
        <Cell icon="key-outline" label="Account" chevron />
        <Cell icon="globe-outline" label="Languages" chevron />
      </Group>
      <Group>
        <Cell icon="notifications-outline" label="Notifications" chevron />
        <Cell
          icon="ban-outline"
          label="Blocked"
          value={blocked ? String(blocked.length) : undefined}
          chevron
          onPress={() => setShowBlocked(true)}
        />
        <Cell icon="mail-outline" label="Feedback" chevron />
      </Group>
      <Group>
        <Cell label="Log Out" destructive onPress={logOut} />
      </Group>
      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  side: { width: 32, height: 32, justifyContent: 'center' },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
