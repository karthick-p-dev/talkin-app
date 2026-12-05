import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { TokenStore } from '../../api/tokenStore';
import { usePrefs } from '../../prefs';
import { useT } from '../../i18n';
import { useTheme } from '../../theme';
import { Button, Group, TextField } from '../../ui';
import { deleteAccount, getMe, hibernateAccount, MyProfile } from './meApi';
import { SettingsPage } from './SettingsPage';

interface Props {
  api: ApiClient;
  store: TokenStore;
  onBack: () => void;
  onLoggedOut: () => void;
}

const METHODS: Record<string, string> = { email: 'me.account.methodEmail', google: 'me.account.methodGoogle', meta: 'me.account.methodMeta' };

export function AccountScreen({ api, store, onBack, onLoggedOut }: Props) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const { prefs } = usePrefs();
  const [step, setStep] = useState<'hibernate' | 'delete' | null>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [me, setMe] = useState<MyProfile | null>(null);
  useEffect(() => {
    getMe(api).then(setMe, () => {});
  }, [api]);
  // The server is the source of truth; the device copy from sign-in is only a fallback.
  const email = me?.email ?? prefs.account?.email ?? null;
  const method = me?.signInMethods?.[0] ?? prefs.account?.method ?? null;
  const muted = { color: colors.textMuted, fontSize: 15, lineHeight: 21 } as const;

  async function confirm(kind: 'hibernate' | 'delete') {
    setError(null);
    setBusy(true);
    try {
      await (kind === 'hibernate' ? hibernateAccount(api) : deleteAccount(api));
    } catch {
      setError(t('me.account.failed'));
      setBusy(false);
      return;
    }
    await store.clear();
    onLoggedOut();
  }

  const row = (label: string, value: string) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: spacing.lg }}>
      <Text style={{ color: colors.text, fontSize: 17 }}>{label}</Text>
      <Text style={{ color: colors.textMuted, fontSize: 17 }}>{value}</Text>
    </View>
  );

  if (step) {
    const isDelete = step === 'delete';
    return (
      <SettingsPage title={isDelete ? t('me.account.delete') : t('me.account.hibernate')} onBack={() => { setStep(null); setTyped(''); setError(null); }}>
        <Text style={muted}>
          {isDelete
            ? t('me.account.deleteInfoStep')
            : t('me.account.hibernateInfoStep')}
        </Text>
        {isDelete ? <TextField label={t('me.account.typeDelete')} value={typed} onChangeText={setTyped} autoCapitalize="characters" /> : null}
        {error ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text> : null}
        <Button
          variant="danger"
          title={isDelete ? t('me.account.deleteConfirm') : t('me.account.hibernateConfirm')}
          disabled={busy || (isDelete && typed !== 'DELETE')}
          onPress={() => confirm(step)}
        />
        <Button variant="glass" title={t('me.account.cancel')} disabled={busy} onPress={() => { setStep(null); setTyped(''); setError(null); }} />
      </SettingsPage>
    );
  }

  return (
    <SettingsPage title={t('me.account.title')} onBack={onBack}>
      <Group>
        {row(t('me.account.email'), email ?? t('me.account.notShown'))}
        {row(t('me.account.method'), method ? (METHODS[method] ? t(METHODS[method]) : method) : t('me.account.notShown'))}
      </Group>
      <Text style={muted}>{t('me.account.hibernateInfo')}</Text>
      <Button variant="glass" title={t('me.account.hibernate')} onPress={() => setStep('hibernate')} />
      <Button variant="dangerText" title={t('me.account.delete')} onPress={() => setStep('delete')} />
    </SettingsPage>
  );
}
