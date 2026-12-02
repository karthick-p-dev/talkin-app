import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { ConversationItem, listConversations } from '../../api/chats';
import { useTheme } from '../../theme';
import { Avatar } from '../../ui';

export function initialsOf(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');
}

export function formatTime(iso: string, now = new Date()) {
  const d = new Date(iso);
  if (d.toDateString() === now.toDateString()) {
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function ChatsScreen({ api, onOpen }: { api: ApiClient; onOpen?: (c: ConversationItem, name: string) => void }) {
  const { colors, spacing } = useTheme();
  const [items, setItems] = useState<ConversationItem[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    listConversations(api).then(
      (list) => setItems([...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))),
      () => setFailed(true),
    );
  }, [api]);

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <Text style={[styles.title, { color: colors.text, margin: spacing.md }]}>Chats</Text>
      {failed ? <Text style={{ color: colors.danger, margin: spacing.md }}>Could not load chats.</Text> : null}
      {items && items.length === 0 ? (
        <Text style={{ color: colors.textMuted, margin: spacing.md }}>No chats yet. Find someone in Search.</Text>
      ) : null}
      <FlatList
        data={items ?? []}
        keyExtractor={(c) => String(c.id)}
        renderItem={({ item }) => {
          const name = item.otherUser?.displayName || item.otherUser?.username || 'Unknown';
          const unread = item.unreadCount ?? 0;
          return (
            <Pressable accessibilityRole="button" onPress={() => onOpen?.(item, name)} style={[styles.row, { padding: spacing.md }]} testID="chat-row">
              <Avatar initials={initialsOf(name)} />
              <View style={styles.mid}>
                <Text style={{ color: colors.text, fontWeight: '600', fontSize: 17 }}>{name}</Text>
                <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 14 }}>
                  {item.lastMessage?.body ?? 'No messages yet'}
                </Text>
              </View>
              <View style={styles.end}>
                <Text style={{ color: colors.textMuted, fontSize: 11 }}>{formatTime(item.lastMessage?.sentAt ?? item.updatedAt)}</Text>
                {unread > 0 ? (
                  <View testID="unread-badge" style={[styles.badge, { backgroundColor: colors.accent }]}>
                    <Text style={{ color: colors.onAccent, fontSize: 11, fontWeight: '700' }}>{unread}</Text>
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  title: { fontSize: 30, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center' },
  mid: { flex: 1, marginHorizontal: 12 },
  end: { alignItems: 'flex-end', gap: 4 },
  badge: { minWidth: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
});
