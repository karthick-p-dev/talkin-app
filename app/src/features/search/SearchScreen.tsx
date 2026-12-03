import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { followUser, listFollowingIds, searchUsers, unfollowUser, UserSummary } from '../../api/people';
import { usePresence } from '../../realtime/presence';
import { useTheme } from '../../theme';
import { Avatar, Button, GenderAgeBadge, Icon, SearchField } from '../../ui';

export const SEARCH_DEBOUNCE_MS = 300;

interface Props {
  api: ApiClient;
  onOpenProfile?: (id: number) => void;
}

export function SearchScreen({ api, onOpenProfile }: Props) {
  const { colors, spacing } = useTheme();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<UserSummary[]>([]);
  const [failed, setFailed] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [following, setFollowing] = useState<number[]>([]);
  const [followError, setFollowError] = useState(false);

  const isOnline = usePresence(api, results.map((u) => u.id));

  useEffect(() => {
    listFollowingIds(api).then(setFollowing, () => undefined);
  }, [api]);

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

  async function toggleFollow(u: UserSummary) {
    setFollowError(false);
    const on = following.includes(u.id);
    try {
      if (on) await unfollowUser(api, u.id);
      else await followUser(api, u.id);
      setFollowing(on ? following.filter((id) => id !== u.id) : [...following, u.id]);
    } catch {
      setFollowError(true);
    }
  }

  function open(u: UserSummary) {
    setRecent((r) => [u.username, ...r.filter((x) => x !== u.username)].slice(0, 5));
    onOpenProfile?.(u.id);
  }

  const label = (t: string) => (
    <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: spacing.lg, marginBottom: spacing.sm }}>{t}</Text>
  );

  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: 100 }}>
      <Text style={[styles.title, { color: colors.text }]}>Search</Text>
      <View style={styles.bar}>
        <View style={{ flex: 1 }}>
          <SearchField label="Search people" placeholder="Username" value={q} onChangeText={setQ} autoCapitalize="none" />
        </View>
        {q ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={() => setQ('')}>
            <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>Cancel</Text>
          </Pressable>
        ) : null}
      </View>
      {!q.trim() && recent.length ? (
        <>
          {label('RECENT')}
          <View style={styles.chips}>
            {recent.map((r) => (
              <View key={r} style={[styles.pill, { backgroundColor: colors.chipBg }]}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Search ${r}`} onPress={() => setQ(r)}>
                  <Text style={{ color: colors.text, fontSize: 12, fontWeight: '500' }}>@{r}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${r}`} onPress={() => setRecent(recent.filter((x) => x !== r))}>
                  <Icon name="close" size={12} color={colors.textMuted} />
                </Pressable>
              </View>
            ))}
          </View>
        </>
      ) : null}
      {q.trim() ? label('PEOPLE') : null}
      {failed ? <Text style={{ color: colors.danger, marginTop: spacing.md }}>Could not search. Try again.</Text> : null}
      {followError ? <Text style={{ color: colors.danger, marginTop: spacing.md }}>Could not update follow. Try again.</Text> : null}
      {!failed && q.trim() && results.length === 0 ? (
        <Text style={{ color: colors.textMuted, marginTop: spacing.md }}>No one found.</Text>
      ) : null}
      {results.map((u) => {
        const on = following.includes(u.id);
        return (
          <View key={u.id} style={styles.row}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Open ${u.username}`} onPress={() => open(u)} style={styles.who}>
              <Avatar initials={(u.displayName || u.username).slice(0, 2).toUpperCase()} online={isOnline(u.id)} />
              <View style={{ marginLeft: spacing.md }}>
                <View style={styles.nameLine}>
                  <Text style={{ color: colors.text, fontWeight: '600', fontSize: 17 }}>{u.displayName || u.username}</Text>
                  <GenderAgeBadge gender={u.gender} age={u.age} />
                </View>
                <Text style={{ color: colors.textMuted, fontSize: 13 }}>@{u.username}</Text>
              </View>
            </Pressable>
            <Button size="sm" variant={on ? 'glass' : 'primary'} title={on ? 'Following' : 'Follow'} onPress={() => toggleFollow(u)} />
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 30, fontWeight: '700', marginBottom: 12 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 8 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  who: { flexDirection: 'row', alignItems: 'center', flex: 1 },
});
