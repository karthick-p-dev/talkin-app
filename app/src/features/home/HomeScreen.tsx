import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { discoverPeople, followUser, openChatWith, Person, unfollowUser } from '../../api/people';
import { useTheme } from '../../theme';
import { Avatar, Button, Chip, GlassCard } from '../../ui';

interface Props {
  api: ApiClient;
  onOpenChat?: (conversationId: number, name: string, userId: number) => void;
}

const initialsOf = (p: Person) => p.avatar?.initials ?? nameOf(p).slice(0, 2).toUpperCase();
const nameOf = (p: Person) => p.displayName || p.username;

export function HomeScreen({ api, onOpenChat }: Props) {
  const { colors, spacing } = useTheme();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [followed, setFollowed] = useState<Person[]>([]);
  const [failed, setFailed] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    discoverPeople(api).then((l) => setPeople(Array.isArray(l) ? l.filter((x) => x && x.username) : []), () => setFailed(true));
  }, [api]);

  const isFollowed = (id: number) => followed.some((p) => p.id === id);

  async function toggleFollow(p: Person) {
    setActionError(null);
    try {
      if (isFollowed(p.id)) {
        await unfollowUser(api, p.id);
        setFollowed((f) => f.filter((x) => x.id !== p.id));
      } else {
        await followUser(api, p.id);
        setFollowed((f) => [...f, p]);
      }
    } catch {
      setActionError('Could not update follow. Try again.');
    }
  }

  async function sayHi(p: Person) {
    setActionError(null);
    try {
      const chat = await openChatWith(api, p.id);
      onOpenChat?.(chat.id, nameOf(p), p.id);
    } catch {
      setActionError('Could not open the chat. Try again.');
    }
  }

  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ paddingBottom: 100 }}>
      <Text style={[styles.title, { color: colors.text, margin: spacing.md }]}>Talkin</Text>

      {followed.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} testID="stories-row" contentContainerStyle={{ paddingHorizontal: spacing.md, gap: spacing.md }}>
          {followed.map((p) => (
            <View key={p.id} style={styles.story} testID="story">
              <Avatar initials={initialsOf(p)} color={p.avatar?.color} size={56} storyRing />
              <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 11, maxWidth: 64 }}>{nameOf(p)}</Text>
            </View>
          ))}
        </ScrollView>
      ) : null}

      {failed ? <Text style={{ color: colors.danger, margin: spacing.md }}>Could not load people.</Text> : null}
      {actionError ? <Text style={{ color: colors.danger, margin: spacing.md }}>{actionError}</Text> : null}
      {people && people.length === 0 ? (
        <Text style={{ color: colors.textMuted, margin: spacing.md }}>No people to show yet. Add a language you are learning.</Text>
      ) : null}

      {(people ?? []).map((p) => (
        <GlassCard key={p.id} style={{ margin: spacing.md, padding: spacing.md }}>
          <View testID="person-card">
            <View style={styles.head}>
              <Avatar initials={initialsOf(p)} color={p.avatar?.color} />
              <View style={styles.mid}>
                <Text style={{ color: colors.text, fontWeight: '600', fontSize: 17 }}>{nameOf(p)}</Text>
                {p.country ? <Text style={{ color: colors.textMuted, fontSize: 11 }}>{p.country}</Text> : null}
              </View>
            </View>
            {p.intro ? <Text style={{ color: colors.text, fontSize: 14, marginVertical: spacing.sm }}>{p.intro}</Text> : null}
            <View style={styles.chips}>
              {p.nativeLang ? <Chip kind="speak" label={p.nativeLang} /> : null}
              {p.learningLangs?.map((l) => <Chip key={l} kind="learning" label={l} />)}
            </View>
            <View style={[styles.actions, { marginTop: spacing.sm }]}>
              <Button title="Say Hi" onPress={() => sayHi(p)} />
              <Button variant="glass" title={isFollowed(p.id) ? 'Following' : 'Follow'} onPress={() => toggleFollow(p)} />
            </View>
          </View>
        </GlassCard>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 30, fontWeight: '700' },
  story: { alignItems: 'center', gap: 4 },
  head: { flexDirection: 'row', alignItems: 'center' },
  mid: { flex: 1, marginLeft: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  actions: { flexDirection: 'row', gap: 8 },
});
