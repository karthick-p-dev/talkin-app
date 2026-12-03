import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { blockUser, followUser, openChatWith, reportUser, unfollowUser, UserSummary } from '../../api/people';
import { useTheme } from '../../theme';
import { Avatar, Button, TextField } from '../../ui';

interface Props {
  api: ApiClient;
  user: UserSummary;
  onBack: () => void;
  onOpenChat?: (conversationId: number, name: string, userId?: number) => void;
}

type Mode = 'profile' | 'menu' | 'report';

export function OtherProfileScreen({ api, user, onBack, onOpenChat }: Props) {
  const { colors, spacing } = useTheme();
  const name = user.displayName || user.username;
  const [following, setFollowing] = useState(false);
  const [mode, setMode] = useState<Mode>('profile');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function run(fn: () => Promise<void>, fail: string) {
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch {
      setError(fail);
    }
  }

  const sayHi = () =>
    run(async () => {
      const chat = await openChatWith(api, user.id);
      onOpenChat?.(chat.id, name, user.id);
    }, 'Could not open the chat. Try again.');

  const toggleFollow = () =>
    run(async () => {
      if (following) await unfollowUser(api, user.id);
      else await followUser(api, user.id);
      setFollowing(!following);
    }, 'Could not update follow. Try again.');

  const block = () =>
    run(async () => {
      await blockUser(api, user.id);
      setMode('profile');
      setNotice(`${name} is blocked.`);
    }, 'Could not block. Try again.');

  const sendReport = () =>
    run(async () => {
      await reportUser(api, user.id, reason.trim());
      setMode('profile');
      setReason('');
      setNotice('Report sent. Thank you.');
    }, 'Could not send the report. Try again.');

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface, padding: spacing.md }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={mode === 'report' ? () => setMode('profile') : onBack}>
          <Text style={{ color: colors.text, fontSize: 17 }}>Back</Text>
        </Pressable>
        {mode !== 'report' ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Menu" onPress={() => setMode(mode === 'menu' ? 'profile' : 'menu')}>
            <Text style={{ color: colors.text, fontSize: 17 }}>Menu</Text>
          </Pressable>
        ) : null}
      </View>

      {mode === 'report' ? (
        <View>
          <Text style={[styles.title, { color: colors.text }]}>Report {name}</Text>
          <TextField label="What happened?" value={reason} onChangeText={setReason} multiline />
          <View style={{ marginTop: spacing.md }}>
            <Button variant="danger" title="Send report" onPress={sendReport} />
          </View>
        </View>
      ) : (
        <View>
          <View style={styles.center}>
            <Avatar initials={name.slice(0, 2).toUpperCase()} size={88} />
            <Text style={[styles.title, { color: colors.text }]}>{name}</Text>
            <Text style={{ color: colors.textMuted }}>@{user.username}</Text>
          </View>
          {mode === 'menu' ? (
            <View style={{ gap: 8, marginVertical: spacing.md }}>
              <Button variant="glass" title="Report" onPress={() => setMode('report')} />
              <Button variant="danger" title="Block" onPress={block} />
            </View>
          ) : null}
          <View style={[styles.actions, { marginTop: spacing.md }]}>
            <Button title="Say Hi" onPress={sayHi} />
            <Button variant="glass" title={following ? 'Unfollow' : 'Follow'} onPress={toggleFollow} />
          </View>
        </View>
      )}
      {error ? <Text style={{ color: colors.danger, marginTop: spacing.md }}>{error}</Text> : null}
      {notice ? <Text style={{ color: colors.textMuted, marginTop: spacing.md }}>{notice}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between' },
  center: { alignItems: 'center', gap: 4, marginTop: 16 },
  title: { fontSize: 24, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 8 },
});
