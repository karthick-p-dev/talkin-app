import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { TokenStore } from '../../api/tokenStore';
import { usePrefs } from '../../prefs';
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

const METHODS: Record<string, string> = { email: 'Email', google: 'Google', meta: 'Meta' };

export function AccountScreen({ api, store, onBack, onLoggedOut }: Props) {
  const { colors, spacing } = useTheme();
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
      setError('Could not reach the server. Please try again.');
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
      <SettingsPage title={isDelete ? 'Delete account' : 'Hibernate account'} onBack={() => { setStep(null); setTyped(''); setError(null); }}>
        <Text style={muted}>
          {isDelete
            ? 'Your profile is hidden now and gone for good after 30 days. Sign in within 30 days to cancel the deletion.'
            : 'Your profile is hidden. Nobody can find or message you. Sign in again to wake it.'}
        </Text>
        {isDelete ? <TextField label="Type DELETE to confirm" value={typed} onChangeText={setTyped} autoCapitalize="characters" /> : null}
        {error ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text> : null}
        <Button
          variant="danger"
          title={isDelete ? 'Delete my account' : 'Hibernate my account'}
          disabled={busy || (isDelete && typed !== 'DELETE')}
          onPress={() => confirm(step)}
        />
        <Button variant="glass" title="Cancel" disabled={busy} onPress={() => { setStep(null); setTyped(''); setError(null); }} />
      </SettingsPage>
    );
  }

  return (
    <SettingsPage title="Account" onBack={onBack}>
      <Group>
        {row('Email', email ?? 'Not shown')}
        {row('Sign-in method', method ? (METHODS[method] ?? method) : 'Not shown')}
      </Group>
      <Text style={muted}>Hibernate hides your profile until you sign in again. Delete removes it for good after 30 days.</Text>
      <Button variant="glass" title="Hibernate account" onPress={() => setStep('hibernate')} />
      <Button variant="dangerText" title="Delete account" onPress={() => setStep('delete')} />
    </SettingsPage>
  );
}
