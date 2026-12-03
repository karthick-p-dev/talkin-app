import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { FollowUser, listFollowers, listFollowingOf } from '../../api/people';
import { usePresence } from '../../realtime/presence';
import { useTheme } from '../../theme';
import { Avatar, GenderAgeBadge, Icon } from '../../ui';
import { flagOf } from '../profile/flag';

export type ListTab = 'Followers' | 'Following';

interface Props {
  api: ApiClient;
  userId: number;
  initialTab: ListTab;
  onClose: () => void;
  onOpenProfile: (id: number) => void;
}

export function UserListSheet({ api, userId, initialTab, onClose, onOpenProfile }: Props) {
  const { colors, spacing } = useTheme();
  const [tab, setTab] = useState<ListTab>(initialTab);
  const [rows, setRows] = useState<FollowUser[] | null>(null);
  const [failed, setFailed] = useState(false);

  const isOnline = usePresence(api, (rows ?? []).map((u) => u.id));

  useEffect(() => {
    let live = true;
    setRows(null);
    setFailed(false);
    (tab === 'Followers' ? listFollowers : listFollowingOf)(api, userId).then(
      (l) => live && setRows(l),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [api, userId, tab]);

  return (
    <View testID="user-list-sheet" style={[StyleSheet.absoluteFill, { backgroundColor: colors.surface, paddingTop: spacing.xl }]}>
      <View style={[styles.top, { paddingHorizontal: spacing.md }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close list" onPress={onClose} hitSlop={8}>
          <Icon name="chevron-back" size={24} />
        </Pressable>
        <View style={[styles.seg, { backgroundColor: colors.chipBg }]}>
          {(['Followers', 'Following'] as ListTab[]).map((t) => (
            <Pressable
              key={t}
              accessibilityRole="tab"
              accessibilityLabel={`${t} tab`}
              accessibilityState={{ selected: tab === t }}
              onPress={() => setTab(t)}
              style={[styles.segItem, tab === t && { backgroundColor: colors.surface }]}
            >
              <Text style={{ color: tab === t ? colors.text : colors.textMuted, fontSize: 13, fontWeight: '600' }}>{t}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ width: 24 }} />
      </View>
      {failed ? <Text style={{ color: colors.danger, margin: spacing.md }}>Could not load the list.</Text> : null}
      {rows && rows.length === 0 ? <Text style={{ color: colors.textMuted, margin: spacing.md }}>No one here yet.</Text> : null}
      <FlatList
        data={rows ?? []}
        keyExtractor={(u) => String(u.id)}
        renderItem={({ item }) => {
          const name = item.displayName || item.username;
          const flag = flagOf(item.country);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open ${name} profile`}
              testID="user-row"
              onPress={() => onOpenProfile(item.id)}
              style={[styles.row, { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }]}
            >
              <Avatar initials={item.avatar?.initials ?? name.slice(0, 2).toUpperCase()} color={item.avatar?.color} online={isOnline(item.id)} />
              <View style={{ marginLeft: spacing.md }}>
                <View style={styles.nameLine}>
                  <Text style={{ color: colors.text, fontWeight: '600', fontSize: 17 }}>{flag ? `${name} ${flag}` : name}</Text>
                  <GenderAgeBadge gender={item.gender} age={item.age} />
                </View>
                <Text style={{ color: colors.textMuted, fontSize: 13 }}>@{item.username}</Text>
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  seg: { flexDirection: 'row', borderRadius: 9, padding: 2 },
  segItem: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 7 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center' },
});
