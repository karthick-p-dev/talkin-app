import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { deleteMoment, likeMoment, listMoments, Moment, MomentTab, reportMoment, setCommentsOff } from '../../api/moments';
import { errorText } from '../../api/rooms';
import { useT } from '../../i18n';
import { usePresence } from '../../realtime/presence';
import { useTheme } from '../../theme';
import { Icon } from '../../ui';
import { getMyProfile } from '../profile/profileApi';
import { MomentCard } from './MomentCard';
import { MomentMenu } from './MomentMenu';
import { MomentScreen } from './MomentScreen';
import { NewMomentScreen } from './NewMomentScreen';
import { PhotoViewer } from './PhotoViewer';

interface Props {
  api: ApiClient;
  onOpenProfile?: (id: number) => void;
  onFullScreen?: (full: boolean) => void;
}

const TABS: MomentTab[] = ['for_you', 'following', 'lang'];
const newSeed = () => Math.floor(Math.random() * 2147483647) + 1;

export function MomentsScreen({ api, onOpenProfile, onFullScreen }: Props) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const [tab, setTab] = useState<MomentTab>('for_you');
  const [items, setItems] = useState<Moment[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [seed, setSeed] = useState(newSeed);
  const [composing, setComposing] = useState(false);
  const [menu, setMenu] = useState<Moment | null>(null);
  const [detail, setDetail] = useState<Moment | null>(null);
  const [viewer, setViewer] = useState<{ m: Moment; index: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [myLang, setMyLang] = useState<string | null>(null);
  const cursor = useRef<string | null>(null);
  const more = useRef(false);
  const busy = useRef(false);
  const run = useRef(0);

  useEffect(() => {
    getMyProfile(api).then((p) => setMyLang(p.nativeLang ?? null), () => {});
  }, [api]);

  useEffect(() => {
    onFullScreen?.(composing || detail != null);
  }, [composing, detail, onFullScreen]);
  useEffect(() => () => onFullScreen?.(false), [onFullScreen]);

  const fetchPage = useCallback(
    (tb: MomentTab, s: number, c: string | null, id: number) => {
      busy.current = true;
      listMoments(api, tb, c, s).then(
        (p) => {
          if (id !== run.current) return;
          const rows = Array.isArray(p?.items) ? p.items : [];
          setItems((cur) => (c == null ? rows : [...(cur ?? []), ...rows.filter((r) => !(cur ?? []).some((x) => x.id === r.id))]));
          cursor.current = p?.nextCursor ?? null;
          more.current = !!p?.nextCursor;
          busy.current = false;
          setRefreshing(false);
        },
        () => {
          if (id !== run.current) return;
          setFailed(true);
          busy.current = false;
          setRefreshing(false);
        },
      );
    },
    [api],
  );

  useEffect(() => {
    run.current += 1;
    setItems(null);
    setFailed(false);
    cursor.current = null;
    more.current = false;
    fetchPage(tab, seed, null, run.current);
  }, [tab, seed, fetchPage]);

  const loadMore = () => {
    if (!more.current || busy.current || items === null) return;
    fetchPage(tab, seed, cursor.current, run.current);
  };
  const refresh = () => {
    setRefreshing(true);
    setSeed(newSeed());
  };

  const patch = (id: number, f: (m: Moment) => Moment) => setItems((cur) => (cur ? cur.map((m) => (m.id === id ? f(m) : m)) : cur));

  const patchAll = (id: number, f: (m: Moment) => Moment) => {
    patch(id, f);
    setDetail((d) => (d && d.id === id ? f(d) : d));
  };

  async function like(m: Moment) {
    const want = !m.likedByMe;
    patchAll(m.id, (x) => ({ ...x, likedByMe: want, likeCount: Math.max(0, x.likeCount + (want ? 1 : -1)) }));
    try {
      const s = await likeMoment(api, m.id, want);
      if (s && typeof s.likeCount === 'number') patchAll(m.id, (x) => ({ ...x, likedByMe: s.likedByMe, likeCount: s.likeCount }));
    } catch {
      patchAll(m.id, (x) => ({ ...x, likedByMe: m.likedByMe, likeCount: m.likeCount }));
    }
  }

  async function remove(m: Moment) {
    setMenu(null);
    setDetail(null);
    try {
      await deleteMoment(api, m.id);
      setItems((cur) => (cur ? cur.filter((x) => x.id !== m.id) : cur));
    } catch (e) {
      setNote(errorText(e, t('moments.screen.deleteFailed')));
    }
  }
  async function toggleComments(m: Moment) {
    setMenu(null);
    try {
      await setCommentsOff(api, m.id, !m.commentsOff);
      patch(m.id, (x) => ({ ...x, commentsOff: !m.commentsOff }));
      setDetail((d) => (d && d.id === m.id ? { ...d, commentsOff: !m.commentsOff } : d));
    } catch (e) {
      setNote(errorText(e, t('moments.list.commentsFailed')));
    }
  }
  async function report(m: Moment, reason: string) {
    setMenu(null);
    setDetail(null);
    try {
      await reportMoment(api, m.id, reason);
      setItems((cur) => (cur ? cur.filter((x) => x.id !== m.id) : cur));
      setNote(t('moments.list.reported'));
    } catch (e) {
      setNote(errorText(e, t('moments.screen.reportFailed')));
    }
  }

  const dropAuthor = (uid: number) => {
    setItems((cur) => (cur ? cur.filter((x) => x.author.id !== uid) : cur));
    setDetail((d) => (d && d.author.id === uid ? null : d));
  };

  const isOnline = usePresence(api, (items ?? []).map((m) => m.author.id));

  if (composing) {
    return (
      <NewMomentScreen
        api={api}
        onClose={() => setComposing(false)}
        onPosted={(m) => {
          setComposing(false);
          setItems((cur) => (tab === 'lang' ? cur : [m, ...(cur ?? []).filter((x) => x.id !== m.id)]));
        }}
      />
    );
  }

  const header = (
    <View>
      <View style={[styles.bar, { margin: spacing.md }]}>
        <Text style={[styles.title, { color: colors.text }]}>{t('moments.list.title')}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('moments.list.notifications')} style={[styles.round, { backgroundColor: colors.chipBg }]}>
          <Icon name="notifications-outline" size={18} />
        </Pressable>
      </View>
      <View testID="moment-tabs" style={[styles.seg, { backgroundColor: colors.chipBg, marginHorizontal: spacing.md }]}>
        {TABS.map((k) => (
          <Pressable key={k} accessibilityRole="tab" accessibilityLabel={t(`moments.tabs.${k}`)} accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)} style={[styles.segItem, tab === k && { backgroundColor: colors.surface }]}>
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>{t(`moments.tabs.${k}`)}</Text>
          </Pressable>
        ))}
      </View>
      {failed ? <Text style={{ color: colors.danger, margin: spacing.md }}>{t('moments.list.loadFailed')}</Text> : null}
      {note ? <Text testID="moment-note" style={{ color: colors.textMuted, margin: spacing.md }}>{note}</Text> : null}
      {items && items.length === 0 && !failed ? (
        <Text testID="moments-empty" style={{ color: colors.textMuted, margin: spacing.md, textAlign: 'center' }}>{t('moments.list.empty')}</Text>
      ) : null}
    </View>
  );

  const photoViewer = viewer ? <PhotoViewer api={api} photos={viewer.m.photos} start={viewer.index} onClose={() => setViewer(null)} /> : null;
  const menuView = menu ? (
    <MomentMenu moment={menu} onClose={() => setMenu(null)} onReport={(r) => report(menu, r)} onDelete={() => remove(menu)} onToggleComments={() => toggleComments(menu)} />
  ) : null;

  if (detail) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.surface }}>
        <MomentScreen
          key={detail.id}
          api={api}
          moment={detail}
          myLang={myLang}
          onBack={() => setDetail(null)}
          onMenu={setMenu}
          onLike={like}
          onOpenProfile={(id) => onOpenProfile?.(id)}
          onOpenPhoto={(m, index) => setViewer({ m, index })}
          onCount={(d) => patchAll(detail.id, (x) => ({ ...x, commentCount: Math.max(0, x.commentCount + d) }))}
          onBlocked={dropAuthor}
        />
        {menuView}
        {photoViewer}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <FlatList
        testID="moments-list"
        contentContainerStyle={{ paddingBottom: 160, paddingTop: 4 }}
        data={items ?? []}
        keyExtractor={(m) => String(m.id)}
        ListHeaderComponent={header}
        renderItem={({ item }) => (
          <MomentCard
            api={api}
            moment={item}
            online={item.author.online === true || isOnline(item.author.id)}
            myLang={myLang}
            onOpenProfile={(id) => onOpenProfile?.(id)}
            onLike={like}
            onMenu={setMenu}
            onOpenPhoto={(m, index) => setViewer({ m, index })}
            onOpen={setDetail}
          />
        )}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        refreshControl={<RefreshControl testID="moments-refresh" refreshing={refreshing} onRefresh={refresh} tintColor={colors.textMuted} colors={[colors.accent]} />}
      />
      <Pressable accessibilityRole="button" accessibilityLabel={t('moments.new.title')} onPress={() => setComposing(true)} style={[styles.fab, { backgroundColor: colors.accent }]}>
        <Icon name="add" size={28} color={colors.onAccent} />
      </Pressable>
      {menuView}
      {photoViewer}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 30, fontWeight: '700' },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', borderRadius: 10, padding: 2, marginBottom: 12 },
  segItem: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 8 },
  fab: { position: 'absolute', right: 20, bottom: 96, width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
});
