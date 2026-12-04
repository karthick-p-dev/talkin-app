import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { getRoom, listRooms, nameOfFace, initialsOfFace, RoomItem, SEATS, tryJoin } from '../../api/rooms';
import { useTheme } from '../../theme';
import { Avatar, Icon } from '../../ui';
import { joinKind, joinLabel, langLabel, policyText } from './roomText';

export type ChatsTab = 'chats' | 'rooms';

// Design screen 1: the "Chats | Rooms" switch.
export function RoomsSwitch({ tab, onChange }: { tab: ChatsTab; onChange: (t: ChatsTab) => void }) {
  const { colors, spacing } = useTheme();
  return (
    <View testID="rooms-switch" style={[styles.seg, { backgroundColor: colors.fill, marginHorizontal: spacing.lg, marginBottom: spacing.sm }]}>
      {(['chats', 'rooms'] as const).map((t) => (
        <Pressable
          key={t}
          accessibilityRole="tab"
          accessibilityLabel={t === 'chats' ? 'Chats tab' : 'Rooms tab'}
          accessibilityState={{ selected: tab === t }}
          onPress={() => onChange(t)}
          style={[styles.segItem, tab === t ? { backgroundColor: colors.surface } : null]}
        >
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>{t === 'chats' ? 'Chats' : 'Rooms'}</Text>
        </Pressable>
      ))}
    </View>
  );
}

interface Props {
  api: ApiClient;
  reloadKey?: number;
  onNewRoom?: () => void;
  onPreview?: (room: RoomItem) => void;
  onOpenRoom?: (id: number, topic?: string) => void;
}

export function RoomsList({ api, reloadKey = 0, onNewRoom, onPreview, onOpenRoom }: Props) {
  const { colors, spacing } = useTheme();
  const [items, setItems] = useState<RoomItem[] | null>(null);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const loadingMore = useRef(false);

  const reload = useCallback(() => {
    setFailed(false);
    listRooms(api, 0).then(
      (p) => {
        setItems(p.items);
        setPage(p.page);
        setHasMore(p.hasMore);
      },
      () => setFailed(true),
    );
  }, [api]);

  useEffect(reload, [reload, reloadKey]);

  function loadMore() {
    if (!hasMore || loadingMore.current) return;
    loadingMore.current = true;
    listRooms(api, page + 1).then(
      (p) => {
        setItems((cur) => {
          const have = new Set((cur ?? []).map((r) => r.id));
          return [...(cur ?? []), ...p.items.filter((r) => !have.has(r.id))];
        });
        setPage(p.page);
        setHasMore(p.hasMore);
        loadingMore.current = false;
      },
      () => {
        loadingMore.current = false;
      },
    );
  }

  // A room I am already in opens straight away; otherwise show the "before you join" page.
  async function openCard(r: RoomItem) {
    try {
      const d = await getRoom(api, r.id);
      if (d.myRole) return onOpenRoom?.(r.id, r.topic);
    } catch {
      // fall through to the preview
    }
    onPreview?.(r);
  }

  async function join(r: RoomItem) {
    setNotes((n) => ({ ...n, [r.id]: '' }));
    const res = await tryJoin(api, r.id);
    if (res.ok || res.code === 'REMOVED') onOpenRoom?.(r.id, r.topic);
    else setNotes((n) => ({ ...n, [r.id]: res.text }));
  }

  return (
    <View style={styles.fill} testID="rooms-list">
      {failed ? <Text style={{ color: colors.danger, margin: spacing.md }}>Could not load rooms.</Text> : null}
      {items && items.length === 0 ? <Text style={{ color: colors.textMuted, margin: spacing.lg }}>No live rooms right now. Start one.</Text> : null}
      <FlatList
        testID="rooms-flat"
        contentContainerStyle={{ paddingHorizontal: spacing.md, paddingBottom: 170 }}
        data={items ?? []}
        keyExtractor={(r) => String(r.id)}
        initialNumToRender={20}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        renderItem={({ item }) => <RoomCard room={item} note={notes[item.id]} onPress={() => openCard(item)} onJoin={() => join(item)} />}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Start a room"
        onPress={onNewRoom}
        style={[styles.fab, { backgroundColor: colors.accent }]}
      >
        <Icon name="add" size={20} color={colors.onAccent} />
        <Text style={{ color: colors.onAccent, fontWeight: '700', fontSize: 14 }}>Start a room</Text>
      </Pressable>
    </View>
  );
}

function RoomCard({ room, note, onPress, onJoin }: { room: RoomItem; note?: string; onPress: () => void; onJoin: () => void }) {
  const { colors } = useTheme();
  const kind = joinKind(room);
  return (
    <View testID="room-card" style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.glassBorder }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open room ${room.topic}`} onPress={onPress}>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{room.topic}</Text>
        <View style={styles.meta}>
          <View style={[styles.live, { backgroundColor: colors.danger }]}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>LIVE</Text>
          </View>
          <View style={[styles.pill, { backgroundColor: colors.fill }]}>
            <Text style={{ color: colors.text, fontSize: 10, fontWeight: '800' }}>{langLabel(room.language)}</Text>
          </View>
          <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 12, flexShrink: 1 }}>{`· host ${nameOfFace(room.host)}`}</Text>
          {room.joinPolicy !== 'EVERYONE' ? <Icon name="lock-closed-outline" size={12} color={colors.textMuted} /> : null}
        </View>
      </Pressable>
      <View style={styles.bottom}>
        <View style={styles.stack}>
          {room.firstFaces.map((f, i) => (
            <View key={f.userId} style={{ marginLeft: i === 0 ? 0 : -8 }}>
              <Avatar size={28} initials={initialsOfFace(f)} color={f.avatar?.color} />
            </View>
          ))}
        </View>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12, marginLeft: 8 }}>{`${room.seatCount}/${SEATS}`}</Text>
        <View style={{ flex: 1 }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${joinLabel(kind)} ${room.topic}`}
          accessibilityState={{ disabled: kind === 'full' }}
          disabled={kind === 'full'}
          onPress={onJoin}
          style={[styles.join, { backgroundColor: kind === 'join' ? colors.accent : colors.fill }]}
        >
          <Text style={{ color: kind === 'join' ? colors.onAccent : colors.textMuted, fontWeight: '700', fontSize: 13 }}>{joinLabel(kind)}</Text>
        </Pressable>
      </View>
      {room.joinPolicy !== 'EVERYONE' ? <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 6 }}>{policyText(room.joinPolicy, room.host)}</Text> : null}
      {note ? <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: 12, marginTop: 6 }}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  seg: { flexDirection: 'row', borderRadius: 10, padding: 2 },
  segItem: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 8 },
  card: { borderWidth: 1, borderRadius: 20, padding: 12, marginBottom: 10 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3, marginBottom: 8 },
  live: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFFFFF' },
  liveText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  pill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  bottom: { flexDirection: 'row', alignItems: 'center' },
  stack: { flexDirection: 'row', alignItems: 'center' },
  join: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999 },
  fab: { position: 'absolute', right: 20, bottom: 96, height: 46, paddingHorizontal: 16, borderRadius: 23, flexDirection: 'row', alignItems: 'center', gap: 6, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 18, shadowOffset: { width: 0, height: 6 } },
});
