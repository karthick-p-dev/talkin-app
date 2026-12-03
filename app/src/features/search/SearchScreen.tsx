import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { searchUsers, UserSummary } from '../../api/people';
import { useTheme } from '../../theme';
import { Avatar, TextField } from '../../ui';
import { OtherProfileScreen } from './OtherProfileScreen';

export const SEARCH_DEBOUNCE_MS = 300;

interface Props {
  api: ApiClient;
  onOpenChat?: (conversationId: number, name: string, userId?: number) => void;
}

export function SearchScreen({ api, onOpenChat }: Props) {
  const { colors, spacing } = useTheme();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<UserSummary[]>([]);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<UserSummary | null>(null);

  useEffect(() => {
    const term = q.trim();
    if (!term) {
      setResults([]);
      setFailed(false);
      return;
    }
    let live = true;
    const t = setTimeout(() => {
      searchUsers(api, term).then(
        (l) => {
          if (!live) return;
          setFailed(false);
          setResults(Array.isArray(l) ? l : []);
        },
        () => live && setFailed(true),
      );
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, api]);

  if (picked) {
    return <OtherProfileScreen api={api} user={picked} onBack={() => setPicked(null)} onOpenChat={onOpenChat} />;
  }

  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: spacing.md, paddingBottom: 100 }}>
      <Text style={[styles.title, { color: colors.text }]}>Search</Text>
      <TextField label="Search people" placeholder="Username" value={q} onChangeText={setQ} autoCapitalize="none" />
      {failed ? <Text style={{ color: colors.danger, marginTop: spacing.md }}>Could not search. Try again.</Text> : null}
      {!failed && q.trim() && results.length === 0 ? (
        <Text style={{ color: colors.textMuted, marginTop: spacing.md }}>No one found.</Text>
      ) : null}
      {results.map((u) => (
        <Pressable key={u.id} accessibilityRole="button" accessibilityLabel={`Open ${u.username}`} onPress={() => setPicked(u)} style={styles.row}>
          <Avatar initials={(u.displayName || u.username).slice(0, 2).toUpperCase()} />
          <View style={{ marginLeft: spacing.md }}>
            <Text style={{ color: colors.text, fontWeight: '600', fontSize: 17 }}>{u.displayName || u.username}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 11 }}>@{u.username}</Text>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 30, fontWeight: '700', marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
});
