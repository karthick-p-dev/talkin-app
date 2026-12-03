import { useState } from 'react';
import { Text, View } from 'react-native';
import { ApiClient, ApiError } from '../../api/client';
import { TokenStore } from '../../api/tokenStore';
import { AuthProvider, ProviderName } from '../../auth/AuthProvider';
import { signIn } from '../../auth/signIn';
import { Avatar, Button, Icon, TextField } from '../../ui';
import { useTheme } from '../../theme';

interface Props {
  api: ApiClient;
  store: TokenStore;
  providers: Record<ProviderName, AuthProvider>;
  onSignedIn: (info: { method: ProviderName; email?: string; reactivated?: 'hibernate' | 'delete' }) => void;
}

export function SignInScreen({ api, store, providers, onSignedIn }: Props) {
  const { colors, spacing, typography } = useTheme();
  const [emailOpen, setEmailOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(name: ProviderName) {
    setError(null);
    setBusy(true);
    try {
      const reactivated = await signIn(api, store, providers[name], name === 'email' ? { email, password } : undefined);
      onSignedIn({ method: name, email: name === 'email' ? email : undefined, reactivated });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setError('Sign-in failed. Check your details and try again.');
      else if (e instanceof ApiError) setError('Something went wrong. Please try again.');
      else setError(e instanceof Error ? e.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: spacing.xl, backgroundColor: colors.surface }}>
      <View style={{ alignItems: 'center', marginBottom: spacing.xl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ marginRight: -10 }}><Avatar initials="MA" size={52} /></View>
          <View
            testID="logo-bubble"
            style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.surface, zIndex: 2 }}
          >
            <Icon name="chatbubble-outline" size={32} color={colors.onAccent} />
          </View>
          <View style={{ marginLeft: -10 }}><Avatar initials="KE" size={52} /></View>
        </View>
        <Text style={{ color: colors.text, fontSize: 34, fontWeight: '700', marginTop: spacing.lg }}>Talkin</Text>
        <Text style={{ color: colors.textMuted, fontSize: typography.body.fontSize, textAlign: 'center', marginTop: spacing.sm }}>
          {'Talk to the world.\nEvery message understood.'}
        </Text>
      </View>
      <View style={{ gap: spacing.md }}>
        <Button icon="logo-google" title="Continue with Google" disabled={busy} onPress={() => run('google')} />
        <Button icon="infinite-outline" title="Continue with Meta" variant="glass" disabled={busy} onPress={() => run('meta')} />
        {emailOpen ? (
          <>
            <TextField label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
            <TextField label="Password" value={password} onChangeText={setPassword} secureTextEntry />
            <Button title="Sign in" disabled={busy || !email || !password} onPress={() => run('email')} />
          </>
        ) : (
          <Button icon="mail-outline" title="Continue with email" variant="glass" disabled={busy} onPress={() => setEmailOpen(true)} />
        )}
        {error ? (
          <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: typography.small.fontSize, textAlign: 'center' }}>
            {error}
          </Text>
        ) : null}
        <Text style={{ color: colors.textMuted, fontSize: typography.small.fontSize, textAlign: 'center' }}>
          By continuing you agree to the Terms.
        </Text>
      </View>
    </View>
  );
}
