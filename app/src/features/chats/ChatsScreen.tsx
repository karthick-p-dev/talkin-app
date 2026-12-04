import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { ConversationItem, ConversationPage, hideConversation, listConversationPage, listHiddenConversations, unhideConversation } from '../../api/chats';
import { listPins, onPinsChanged, PIN_LIMIT_NOTE, PinnedPerson, pinUser, publishPinsChanged, unpinUser } from '../../api/pins';
import { openChatWith } from '../../api/people';
import { PinnedRow } from './PinnedRow';
import { NewChatSheet } from './NewChatSheet';
import { onNewMessage, usePresence } from '../../realtime/presence';
import { useTheme } from '../../theme';
import { Avatar, Icon, SearchField } from '../../ui';
import { flagOf } from '../profile/flag';
import { RoomItem } from '../../api/rooms';
import { ChatsTab, RoomsList, RoomsSwitch } from '../rooms/RoomsList';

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

function nameOf(c: ConversationItem) {
  return c.otherUser?.displayName || c.otherUser?.username || 'Unknown';
}

export const unreadLabel = (n: number) => (n > 99 ? '99+' : String(n));

const byNewest = (a: ConversationItem, b: ConversationItem) => b.updatedAt.localeCompare(a.updatedAt);

interface Props {
  api: ApiClient;
  onOpen?: (c: ConversationItem, name: string) => void;
  onOpenProfile?: (id: number) => void;
  roomsKey?: number;
  onNewRoom?: () => void;
  onPreviewRoom?: (room: RoomItem) => void;
  onOpenRoom?: (id: number, topic?: string) => void;
}

export function ChatsScreen({ api, onOpen, onOpenProfile, roomsKey, onNewRoom, onPreviewRoom, onOpenRoom }: Props) {
  const { colors, spacing } = useTheme();
  const [items, setItems] = useState<ConversationItem[] | null>(null);
  const [cursor, setCursor] = useState<ConversationPage['nextCursor']>(null);
  const [hidden, setHidden] = useState<ConversationItem[]>([]);
  const [showHidden, setShowHidden] = useState(false);
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState('');
  const [searching, setSearching] = useState(false);
  const [newChat, setNewChat] = useState(false);
  const [pins, setPins] = useState<PinnedPerson[]>([]);
  const [pinMenu, setPinMenu] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [tab, setTab] = useState<ChatsTab>('chats');
  const loadingMore = useRef(false);

  const reload = useCallback(() => {
    listConversationPage(api).then(
      (p) => (setItems([...p.items].sort(byNewest)), setCursor(p.nextCursor)),
      () => setFailed(true),
    );
    listHiddenConversations(api).then(setHidden, () => {});
    listPins(api).then(setPins, () => {});
  }, [api]);

  useEffect(() => {
    reload();
    const off = onPinsChanged(() => listPins(api).then(setPins, () => {}));
    const offMsg = onNewMessage(reload);
    return () => {
      off();
      offMsg();
    };
  }, [reload, api]);

  useEffect(() => {
    if (!searching || !cursor) return;
    let live = true;
    (async () => {
      let next: ConversationPage['nextCursor'] = cursor;
      const more: ConversationItem[] = [];
      try {
        while (next && live) {
          const p = await listConversationPage(api, next);
          more.push(...p.items);
          next = p.nextCursor;
        }
      } catch {
        return;
      }
      if (!live) return;
      setItems((cur) => {
        const have = new Set((cur ?? []).map((c) => c.id));
        return [...(cur ?? []), ...more.filter((c) => !have.has(c.id))];
      });
      setCursor(null);
    })();
    return () => {
      live = false;
    };
  }, [searching, cursor, api]);

  const pinnedIds = new Set(pins.map((p) => p.id));

  async function togglePin(userId: number | undefined) {
    if (userId == null) return;
    setMenuFor(null);
    setPinMenu(null);
    setNote(null);
    try {
      if (pinnedIds.has(userId)) await unpinUser(api, userId);
      else if ((await pinUser(api, userId)) === 'limit') setNote(PIN_LIMIT_NOTE);
      setPins(await listPins(api));
      publishPinsChanged();
    } catch {
      setFailed(true);
    }
  }

  async function openPinned(p: PinnedPerson) {
    const name = p.displayName || 'Unknown';
    try {
      const id = p.conversationId ?? (await openChatWith(api, p.id)).id;
      onOpen?.({ id, otherUser: { id: p.id, username: '', displayName: p.displayName, country: p.country, avatar: p.avatar }, lastMessage: null, updatedAt: '' }, name);
    } catch {
      setFailed(true);
    }
  }

  function loadMore() {
    if (!cursor || loadingMore.current) return;
    loadingMore.current = true;
    listConversationPage(api, cursor).then(

      (p) => {
        setItems((cur) => {
          const have = new Set((cur ?? []).map((c) => c.id));
          return [...(cur ?? []), ...p.items.filter((c) => !have.has(c.id))];
        });
        setCursor(p.nextCursor);
        loadingMore.current = false;
      },
      () => {
        loadingMore.current = false;
      },
    );
  }

  async function hide(c: ConversationItem) {
    setMenuFor(null);
    try {
      await hideConversation(api, c.id);
      setItems((cur) => (cur ?? []).filter((x) => x.id !== c.id));
      setHidden((h) => [c, ...h]);
    } catch {
      setFailed(true);
    }
  }

  async function unhide(c: ConversationItem) {
    try {
      await unhideConversation(api, c.id);
      setHidden((h) => h.filter((x) => x.id !== c.id));
      setItems((cur) => [...(cur ?? []), c].sort(byNewest));
    } catch {
      setFailed(true);
    }
  }

  const shown = showHidden ? hidden : items ?? [];
  const term = searching ? filter.trim().toLowerCase() : '';
  const visible = shown.filter((c) => !term || nameOf(c).toLowerCase().includes(term) || (c.otherUser?.username ?? '').toLowerCase().includes(term));
  const stopSearch = () => {
    setSearching(false);
    setFilter('');
  };
  const isOnline = usePresence(api, [...visible.map((c) => c.otherUser?.id), ...pins.map((p) => p.id)]);

  if (tab === 'rooms') {
    return (
      <View style={[styles.screen, { backgroundColor: colors.surface }]}>
        <View style={[styles.titleRow, { marginHorizontal: spacing.lg, marginTop: spacing.xl }]}>
          <Text style={[styles.title, { color: colors.text, flex: 1 }]}>Chats</Text>
        </View>
        <RoomsSwitch tab={tab} onChange={setTab} />
        <RoomsList api={api} reloadKey={roomsKey} onNewRoom={onNewRoom} onPreview={onPreviewRoom} onOpenRoom={onOpenRoom} />
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={[styles.titleRow, { marginHorizontal: spacing.lg, marginTop: spacing.xl }]}>
        {showHidden ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back to chats" onPress={() => setShowHidden(false)} hitSlop={8}>
            <Icon name="chevron-back" size={24} />
          </Pressable>
        ) : null}
        <Text style={[styles.title, { color: colors.text, flex: 1 }]}>{showHidden ? 'Hidden chats' : 'Chats'}</Text>
        {!showHidden ? (
          <>
            <Pressable accessibilityRole="button" accessibilityLabel="Search chats" onPress={() => setSearching(true)} style={[styles.round, { backgroundColor: colors.chipBg }]}>
              <Icon name="search-outline" size={18} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="New chat" onPress={() => setNewChat(true)} style={[styles.round, { backgroundColor: colors.chipBg }]}>
              <Icon name="person-add-outline" size={18} />
            </Pressable>
          </>
        ) : null}
      </View>
      {!showHidden && !searching ? <RoomsSwitch tab={tab} onChange={setTab} /> : null}
      {searching && !showHidden ? (
        <View style={[styles.searchBar, { marginHorizontal: spacing.lg, marginBottom: spacing.sm }]}>
          <View style={{ flex: 1 }}>
            <SearchField label="Chat search field" placeholder="Search" value={filter} onChangeText={setFilter} autoCapitalize="none" autoFocus />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={stopSearch}>
            <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>Cancel</Text>
          </Pressable>
        </View>
      ) : null}
      {!showHidden && !searching ? (
        <PinnedRow pins={pins} isOnline={isOnline} onOpen={openPinned} onLongPress={(p) => setPinMenu(pinMenu === p.id ? null : p.id)} />
      ) : null}
      {pinMenu != null ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Unpin" onPress={() => togglePin(pinMenu)} style={[styles.hideBtn, { backgroundColor: colors.fill, marginHorizontal: spacing.lg }]}>
          <Icon name="pin-outline" size={16} />
          <Text style={{ color: colors.text, fontWeight: '600', fontSize: 14 }}>Unpin</Text>
        </Pressable>
      ) : null}
      {note ? <Text accessibilityRole="alert" style={{ color: colors.textMuted, marginHorizontal: spacing.lg, marginBottom: spacing.sm, fontSize: 13 }}>{note}</Text> : null}
      {failed ? <Text style={{ color: colors.danger, margin: spacing.md }}>Could not load chats.</Text> : null}
      {!showHidden && !searching && items && items.length === 0 && hidden.length === 0 ? (
        <Text style={{ color: colors.textMuted, margin: spacing.md }}>No chats yet. Find someone in Search.</Text>
      ) : null}
      {searching && term && items && visible.length === 0 ? <Text style={{ color: colors.textMuted, margin: spacing.md }}>No chats found</Text> : null}
      {showHidden && hidden.length === 0 ? <Text style={{ color: colors.textMuted, margin: spacing.md }}>No hidden chats.</Text> : null}
      <FlatList
        contentContainerStyle={{ paddingBottom: 100 }}
        testID="chats-list"
        initialNumToRender={20}
        data={visible}
        keyExtractor={(c) => String(c.id)}
        onEndReached={showHidden ? undefined : loadMore}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          !showHidden && !searching && hidden.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Hidden chats (${hidden.length})`}
              onPress={() => setShowHidden(true)}
              style={[styles.row, { paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.lg }]}
            >
              <Icon name="eye-off-outline" size={20} color={colors.textMuted} />
              <Text style={{ color: colors.text, fontSize: 15, flex: 1, marginLeft: 12 }}>{`Hidden chats (${hidden.length})`}</Text>
              <Icon name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>
          ) : null
        }
        renderItem={({ item }) => {
          const name = nameOf(item);
          const flag = flagOf(item.otherUser?.country);
          const unread = item.unreadCount ?? 0;
          return (
            <View>
              <Pressable
                accessibilityRole="button"
                onPress={() => (menuFor === item.id ? setMenuFor(null) : showHidden ? undefined : onOpen?.(item, name))}
                onLongPress={() => !showHidden && setMenuFor(item.id)}
                style={[styles.row, { paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.lg }]}
                testID="chat-row"
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${name} profile`}
                  disabled={!item.otherUser}
                  onPress={() => item.otherUser && onOpenProfile?.(item.otherUser.id)}
                >
                  <Avatar initials={item.otherUser?.avatar?.initials ?? initialsOf(name)} color={item.otherUser?.avatar?.color} online={isOnline(item.otherUser?.id)} flag={flag} />
                </Pressable>
                <View style={styles.mid}>
                  <Text style={{ color: colors.text, fontWeight: '600', fontSize: 17 }}>{name}</Text>
                  <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 14 }}>
                    {item.lastMessage?.body ?? 'No messages yet'}
                  </Text>
                </View>
                {showHidden ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Unhide ${name}`} onPress={() => unhide(item)} hitSlop={8}>
                    <Text style={{ color: colors.accent, fontWeight: '600', fontSize: 15 }}>Unhide</Text>
                  </Pressable>
                ) : (
                  <View style={styles.end}>
                    <Text style={{ color: colors.textMuted, fontSize: 11 }}>{formatTime(item.lastMessage?.sentAt ?? item.updatedAt)}</Text>
                    {unread > 0 ? (
                      <View testID="unread-badge" style={[styles.badge, { backgroundColor: colors.accent }]}>
                        <Text style={{ color: colors.onAccent, fontSize: 11, fontWeight: '700' }}>{unreadLabel(unread)}</Text>
                      </View>
                    ) : null}
                  </View>
                )}
              </Pressable>
              {menuFor === item.id && item.otherUser ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={pinnedIds.has(item.otherUser.id) ? 'Unpin' : 'Pin'}
                  onPress={() => togglePin(item.otherUser?.id)}
                  style={[styles.hideBtn, { backgroundColor: colors.fill, marginHorizontal: spacing.lg }]}
                >
                  <Icon name={pinnedIds.has(item.otherUser.id) ? 'pin' : 'pin-outline'} size={16} />
                  <Text style={{ color: colors.text, fontWeight: '600', fontSize: 14 }}>{pinnedIds.has(item.otherUser.id) ? 'Unpin' : 'Pin'}</Text>
                </Pressable>
              ) : null}
              {menuFor === item.id ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Hide chat"
                  onPress={() => hide(item)}
                  style={[styles.hideBtn, { backgroundColor: colors.fill, marginHorizontal: spacing.lg }]}
                >
                  <Icon name="eye-off-outline" size={16} />
                  <Text style={{ color: colors.text, fontWeight: '600', fontSize: 14 }}>Hide chat</Text>
                </Pressable>
              ) : null}
            </View>
          );
        }}
      />
      {newChat ? (
        <NewChatSheet
          api={api}
          onClose={() => setNewChat(false)}
          onOpenChat={(id, u) => {
            setNewChat(false);
            onOpen?.({ id, otherUser: { id: u.id, username: u.username, displayName: u.displayName, country: u.country, avatar: u.avatar }, lastMessage: null, updatedAt: '' }, u.displayName || u.username);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 30, fontWeight: '700' },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  hideBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center' },
  mid: { flex: 1, marginHorizontal: 12 },
  end: { alignItems: 'flex-end', gap: 4 },
  badge: { minWidth: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
});
