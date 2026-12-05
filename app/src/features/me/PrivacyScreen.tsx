import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { ApiClient } from '../../api/client';
import { LastSeenVisibility } from '../profile/profileApi';
import { useT } from '../../i18n';
import { useTheme } from '../../theme';
import { Group, Icon } from '../../ui';
import { getMe, MyProfile, updateMe } from './meApi';
import { SwitchRow } from './NotificationsScreen';
import { SettingsPage } from './SettingsPage';

const CHOICES: { key: LastSeenVisibility; label: string }[] = [
  { key: 'everyone', label: 'me.privacy.everyone' },
  { key: 'following', label: 'me.privacy.following' },
  { key: 'nobody', label: 'me.privacy.nobody' },
];

export function PrivacyScreen({ api, onBack }: { api: ApiClient; onBack: () => void }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef<MyProfile | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    getMe(api).then((m) => {
      latest.current = m;
      setMe(m);
    }, () => setError(t('me.privacy.loadFailed')));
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
        setError(t('me.common.saveFailed'));
      }
    });
  }

  const visibility = me?.lastSeenVisibility ?? 'everyone';
  return (
    <SettingsPage title={t('me.privacy.title')} onBack={onBack}>
      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
      {me ? (
        <>
          <Group>
            <SwitchRow label={t('me.privacy.readReceipts')} value={me.showReadReceipts !== false} onChange={(v) => save({ showReadReceipts: v })} />
          </Group>
          <Text style={{ color: colors.textMuted, fontSize: 13, marginHorizontal: spacing.sm }}>
            {t('me.privacy.readReceiptsInfo')}
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: 13, textTransform: 'uppercase', marginLeft: spacing.sm }}>{t('me.privacy.lastSeen')}</Text>
          <Group>
            {CHOICES.map((c) => (
              <Pressable
                key={c.key}
                accessibilityRole="radio"
                accessibilityLabel={t(c.label)}
                accessibilityState={{ checked: visibility === c.key }}
                onPress={() => save({ lastSeenVisibility: c.key })}
                style={[styles.row, { padding: spacing.lg }]}
              >
                <Text style={{ color: colors.text, fontSize: 17, flex: 1 }}>{t(c.label)}</Text>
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
