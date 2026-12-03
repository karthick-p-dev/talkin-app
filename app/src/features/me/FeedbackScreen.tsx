import { useState } from 'react';
import { Text } from 'react-native';
import { ApiClient } from '../../api/client';
import { useTheme } from '../../theme';
import { Button, TextField } from '../../ui';
import { sendFeedback } from './meApi';
import { SettingsPage } from './SettingsPage';

export function FeedbackScreen({ api, onBack }: { api: ApiClient; onBack: () => void }) {
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setError(null);
    setBusy(true);
    try {
      await sendFeedback(api, text.trim());
      setSent(true);
    } catch {
      setError('Could not send. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsPage title="Feedback" onBack={onBack}>
      {sent ? (
        <Text style={{ color: colors.text, fontSize: 22, fontWeight: '600', textAlign: 'center', marginTop: 40 }}>Thanks</Text>
      ) : (
        <>
          <TextField label="Tell us what you think" value={text} onChangeText={setText} multiline maxLength={1000} />
          {error ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text> : null}
          <Button title="Send" disabled={busy || !text.trim()} onPress={send} />
        </>
      )}
    </SettingsPage>
  );
}
