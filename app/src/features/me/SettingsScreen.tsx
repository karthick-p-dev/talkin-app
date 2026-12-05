import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { TokenStore } from '../../api/tokenStore';
import { Appearance, useAppearance, useTheme } from '../../theme';
import { useT } from '../../i18n';
import { Avatar, Cell, Group, Icon } from '../../ui';
import { AccountScreen } from './AccountScreen';
import { BasicInfoScreen } from './BasicInfoScreen';
import { FeedbackScreen } from './FeedbackScreen';
import { LanguagesScreen } from './LanguagesScreen';
import { NotificationsScreen } from './NotificationsScreen';
import { PrivacyScreen } from './PrivacyScreen';
import { TranslationScreen } from './TranslationScreen';
import { BlockedUser, getBlocked } from './meApi';

interface Props {
  api: ApiClient;
  store: TokenStore;
  onBack: () => void;
  onLoggedOut: () => void;
  onFullScreen?: (full: boolean) => void;
}

export function SettingsScreen({ api, store, onBack, onLoggedOut, onFullScreen }: Props) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const [blocked, setBlocked] = useState<BlockedUser[] | null>(null);
  const [blockedFailed, setBlockedFailed] = useState(false);
  const [showBlocked, setShowBlocked] = useState(false);
  const [showAppearance, setShowAppearance] = useState(false);
  const [showBasic, setShowBasic] = useState(false);
  const [page, setPage] = useState<'account' | 'languages' | 'notifications' | 'privacy' | 'feedback' | 'translation' | null>(null);
  const { mode, setMode } = useAppearance();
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
      setError(t('me.settings.logoutFailed'));
    }
    await store.clear();
    onLoggedOut();
  }

  const header = (title: string, back: () => void) => (
    <View style={styles.bar}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('me.common.back')} onPress={back} style={styles.side}>
        <Icon name="chevron-back" size={20} />
      </Pressable>
      <Text style={{ color: colors.text, fontSize: 17, fontWeight: '600' }}>{title}</Text>
      <View style={styles.side} />
    </View>
  );

  const back = () => setPage(null);
  if (page === 'account') return <AccountScreen api={api} store={store} onBack={back} onLoggedOut={onLoggedOut} />;
  if (page === 'languages') return <LanguagesScreen api={api} onBack={back} onFullScreen={onFullScreen} />;
  if (page === 'notifications') return <NotificationsScreen onBack={back} />;
  if (page === 'privacy') return <PrivacyScreen api={api} onBack={back} />;
  if (page === 'translation') return <TranslationScreen api={api} onBack={back} />;
  if (page === 'feedback') return <FeedbackScreen api={api} onBack={back} />;
  if (showBasic) return <BasicInfoScreen api={api} onBack={() => setShowBasic(false)} />;

  if (showAppearance) {
    const options: { key: Appearance; label: string }[] = [
      { key: 'system', label: t('me.settings.appearanceSystem') },
      { key: 'light', label: t('me.settings.appearanceLight') },
      { key: 'dark', label: t('me.settings.appearanceDark') },
    ];
    return (
      <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: 100, gap: spacing.lg }}>
        {header(t('me.settings.appearance'), () => setShowAppearance(false))}
        <Group>
          {options.map((o) => (
            <Pressable
              key={o.key}
              accessibilityRole="radio"
              accessibilityLabel={o.label}
              accessibilityState={{ checked: mode === o.key }}
              onPress={() => setMode(o.key)}
              style={[styles.person, { padding: spacing.lg }]}
            >
              <Text style={{ color: colors.text, fontSize: 17, flex: 1 }}>{o.label}</Text>
              {mode === o.key ? <Icon name="checkmark" size={18} color={colors.text} /> : null}
            </Pressable>
          ))}
        </Group>
      </ScrollView>
    );
  }

  if (showBlocked) {
    return (
      <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: 100, gap: spacing.lg }}>
        {header(t('me.settings.blocked'), () => setShowBlocked(false))}
        {blockedFailed ? <Text style={{ color: colors.danger }}>{t('me.settings.blockListFailed')}</Text> : null}
        {blocked && blocked.length === 0 ? <Text style={{ color: colors.textMuted, textAlign: 'center' }}>{t('me.settings.noBlocked')}</Text> : null}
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
      {header(t('me.settings.title'), onBack)}
      <Group>
        <Cell icon="person-outline" label={t('me.settings.basic')} chevron onPress={() => setShowBasic(true)} />
        <Cell icon="key-outline" label={t('me.settings.account')} chevron onPress={() => setPage('account')} />
        <Cell icon="globe-outline" label={t('me.settings.languages')} chevron onPress={() => setPage('languages')} />
        <Cell icon="language-outline" label={t('me.settings.translation')} chevron onPress={() => setPage('translation')} />
      </Group>
      <Group>
        <Cell
          icon="contrast-outline"
          label={t('me.settings.appearance')}
          value={mode === 'system' ? t('me.settings.appearanceSystem') : mode === 'light' ? t('me.settings.appearanceLight') : t('me.settings.appearanceDark')}
          chevron
          onPress={() => setShowAppearance(true)}
        />
        <Cell icon="notifications-outline" label={t('me.settings.notifications')} chevron onPress={() => setPage('notifications')} />
        <Cell icon="lock-closed-outline" label={t('me.settings.privacy')} chevron onPress={() => setPage('privacy')} />
        <Cell
          icon="ban-outline"
          label={t('me.settings.blocked')}
          value={blocked ? String(blocked.length) : undefined}
          chevron
          onPress={() => setShowBlocked(true)}
        />
        <Cell icon="mail-outline" label={t('me.settings.feedback')} chevron onPress={() => setPage('feedback')} />
      </Group>
      <Group>
        <Cell label={t('me.settings.logOut')} destructive onPress={logOut} />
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
