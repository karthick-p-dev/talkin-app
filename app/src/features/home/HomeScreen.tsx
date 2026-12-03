import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { discoverPeople, followUser, listFollowing, openChatWith, Person, unfollowUser } from '../../api/people';
import { usePresence } from '../../realtime/presence';
import { flagOf } from '../profile/flag';
import { useTheme } from '../../theme';
import { Avatar, Button, Chip, Flag, GenderAgeBadge, GlassCard, Icon } from '../../ui';

interface Props {
  api: ApiClient;
  onOpenChat?: (conversationId: number, name: string, userId: number) => void;
  onOpenProfile?: (id: number) => void;
}

const initialsOf = (p: Person) => p.avatar?.initials ?? nameOf(p).slice(0, 2).toUpperCase();
const SEGMENTS = ['Language swap', 'Interests', 'Random'];
const nameOf = (p: Person) => p.displayName || p.username;

export function HomeScreen({ api, onOpenChat, onOpenProfile }: Props) {
  const { colors, spacing } = useTheme();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [followed, setFollowed] = useState<Person[]>([]);
  const [failed, setFailed] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    discoverPeople(api).then((l) => setPeople(Array.isArray(l) ? l.filter((x) => x && x.username) : []), () => setFailed(true));
    listFollowing(api).then(setFollowed, () => {});
  }, [api]);

  const isOnline = usePresence(api, [...(people ?? []).map((p) => p.id), ...followed.map((p) => p.id)]);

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
      <View style={[styles.bar, { margin: spacing.md }]}>
        <Text style={[styles.title, { color: colors.text }]}>Home</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Notifications" style={[styles.bell, { backgroundColor: colors.chipBg }]}>
          <Icon name="notifications-outline" size={18} />
        </Pressable>
      </View>

      {followed.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} testID="stories-row" contentContainerStyle={{ paddingHorizontal: spacing.md, gap: spacing.md }}>
          {followed.map((p) => (
            <Pressable key={p.id} style={styles.story} testID="story" accessibilityRole="button" accessibilityLabel={`${nameOf(p)} story`} onPress={() => onOpenProfile?.(p.id)}>
              <Avatar initials={initialsOf(p)} color={p.avatar?.color} size={52} storyRing online={isOnline(p.id)} />
              <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 11, maxWidth: 64 }}>{nameOf(p)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <View style={[styles.seg, { backgroundColor: colors.chipBg, margin: spacing.md }]} testID="segmented">
        {SEGMENTS.map((label, i) => (
          <View key={label} style={[styles.segItem, i === 0 && { backgroundColor: colors.surface }]} accessibilityState={{ selected: i === 0 }}>
            <Text style={{ color: i === 0 ? colors.text : colors.textMuted, fontSize: 12, fontWeight: '600' }}>{label}</Text>
          </View>
        ))}
      </View>

      {failed ? <Text style={{ color: colors.danger, margin: spacing.md }}>Could not load people.</Text> : null}
      {actionError ? <Text style={{ color: colors.danger, margin: spacing.md }}>{actionError}</Text> : null}
      {people && people.length === 0 ? (
        <Text style={{ color: colors.textMuted, margin: spacing.md }}>No people to show yet. Add a language you are learning.</Text>
      ) : null}

      {(people ?? []).map((p) => (
        <GlassCard key={p.id} style={{ margin: spacing.md, padding: spacing.md }}>
          <View testID="person-card">
            <Pressable accessibilityRole="button" accessibilityLabel={`Open ${nameOf(p)} profile`} onPress={() => onOpenProfile?.(p.id)} style={styles.head}>
              <Avatar initials={initialsOf(p)} color={p.avatar?.color} online={isOnline(p.id)} flag={flagOf(p.country)} />
              <View style={styles.mid}>
                <View style={styles.nameLine}>
                  <Text style={{ color: colors.text, fontWeight: '600', fontSize: 17 }}>{nameOf(p)}</Text>
                  <GenderAgeBadge gender={p.gender} age={p.age} />
                </View>
                <Flag country={p.country} style={{ color: colors.textMuted, fontSize: 11 }} />
              </View>
            </Pressable>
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
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bell: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', borderRadius: 9, padding: 2 },
  segItem: { flex: 1, alignItems: 'center', paddingVertical: 5, borderRadius: 7 },
  story: { alignItems: 'center', gap: 4 },
  head: { flexDirection: 'row', alignItems: 'center' },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  mid: { flex: 1, marginLeft: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  actions: { flexDirection: 'row', gap: 8 },
});
