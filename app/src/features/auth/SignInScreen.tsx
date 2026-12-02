import { useState } from 'react';
import { Text, View } from 'react-native';
import { ApiClient, ApiError } from '../../api/client';
import { TokenStore } from '../../api/tokenStore';
import { AuthProvider, ProviderName } from '../../auth/AuthProvider';
import { signIn } from '../../auth/signIn';
import { Avatar, Button, TextField } from '../../ui';
import { useTheme } from '../../theme';

interface Props {
  api: ApiClient;
  store: TokenStore;
  providers: Record<ProviderName, AuthProvider>;
  onSignedIn: () => void;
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
      await signIn(api, store, providers[name], name === 'email' ? { email, password } : undefined);
      onSignedIn();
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
        <Avatar initials="TK" size={72} />
        <Text style={{ color: colors.text, fontSize: 34, fontWeight: '700', marginTop: spacing.lg }}>Talkin</Text>
        <Text style={{ color: colors.textMuted, fontSize: typography.body.fontSize, textAlign: 'center', marginTop: spacing.sm }}>
          Talk to the world. Every message understood.
        </Text>
      </View>
      <View style={{ gap: spacing.md }}>
        <Button title="Continue with Google" disabled={busy} onPress={() => run('google')} />
        <Button title="Continue with Meta" variant="glass" disabled={busy} onPress={() => run('meta')} />
        {emailOpen ? (
          <>
            <TextField label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
            <TextField label="Password" value={password} onChangeText={setPassword} secureTextEntry />
            <Button title="Sign in" disabled={busy || !email || !password} onPress={() => run('email')} />
          </>
        ) : (
          <Button title="Continue with email" variant="glass" disabled={busy} onPress={() => setEmailOpen(true)} />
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
