import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { ApiClient } from '../../api/client';
import { LastSeenVisibility } from '../profile/profileApi';
import { useTheme } from '../../theme';
import { Group, Icon } from '../../ui';
import { getMe, MyProfile, updateMe } from './meApi';
import { SwitchRow } from './NotificationsScreen';
import { SettingsPage } from './SettingsPage';

const CHOICES: { key: LastSeenVisibility; label: string }[] = [
  { key: 'everyone', label: 'Everyone' },
  { key: 'following', label: 'People I follow' },
  { key: 'nobody', label: 'Nobody' },
];

export function PrivacyScreen({ api, onBack }: { api: ApiClient; onBack: () => void }) {
  const { colors, spacing } = useTheme();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef<MyProfile | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    getMe(api).then((m) => {
      latest.current = m;
      setMe(m);
    }, () => setError('Could not load your privacy settings.'));
  }, [api]);

  function save(patch: { showReadReceipts?: boolean; lastSeenVisibility?: LastSeenVisibility }) {
    if (!latest.current) return;
    setError(null);
    latest.current = { ...latest.current, ...patch };
    setMe(latest.current);
    queue.current = queue.current.then(async () => {
      try {
        const cur = latest.current as MyProfile;
        await updateMe(api, cur, { showReadReceipts: cur.showReadReceipts, lastSeenVisibility: cur.lastSeenVisibility });
      } catch {
        setError('Could not save. Please try again.');
      }
    });
  }

  const visibility = me?.lastSeenVisibility ?? 'everyone';
  return (
    <SettingsPage title="Privacy" onBack={onBack}>
      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
      {me ? (
        <>
          <Group>
            <SwitchRow label="Read receipts" value={me.showReadReceipts !== false} onChange={(v) => save({ showReadReceipts: v })} />
          </Group>
          <Text style={{ color: colors.textMuted, fontSize: 13, marginHorizontal: spacing.sm }}>
            When off, people do not see blue ticks from you, and you do not see theirs.
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: 13, textTransform: 'uppercase', marginLeft: spacing.sm }}>Last seen and online</Text>
          <Group>
            {CHOICES.map((c) => (
              <Pressable
                key={c.key}
                accessibilityRole="radio"
                accessibilityLabel={c.label}
                accessibilityState={{ checked: visibility === c.key }}
                onPress={() => save({ lastSeenVisibility: c.key })}
                style={[styles.row, { padding: spacing.lg }]}
              >
                <Text style={{ color: colors.text, fontSize: 17, flex: 1 }}>{c.label}</Text>
                {visibility === c.key ? <Icon name="checkmark" size={18} color={colors.text} /> : null}
              </Pressable>
            ))}
          </Group>
        </>
      ) : null}
    </SettingsPage>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 12 } });
