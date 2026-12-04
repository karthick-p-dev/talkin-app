import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { deleteMoment, likeMoment, listUserMoments, Moment, reportMoment, setCommentsOff } from '../../api/moments';
import { useTheme } from '../../theme';
import { MomentMenu } from '../moments/MomentMenu';
import { MomentScreen } from '../moments/MomentScreen';
import { PhotoViewer } from '../moments/PhotoViewer';
import { getMyProfile } from '../profile/profileApi';

export const MOMENTS_STEP = 12;

interface Props {
  api: ApiClient;
  userId: number;
  onOpenProfile: (id: number) => void;
  onRemoved?: () => void;
}

// Moments grid for a profile, 3 per row, 12 shown at a time. Tapping a tile opens the moment with its comments.
export function ProfileMoments({ api, userId, onOpenProfile, onRemoved }: Props) {
  const { colors, spacing } = useTheme();
  const [items, setItems] = useState<Moment[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [shown, setShown] = useState(MOMENTS_STEP);
  const [failed, setFailed] = useState(false);
  const [width, setWidth] = useState(0);
  const [detail, setDetail] = useState<Moment | null>(null);
  const [menu, setMenu] = useState<Moment | null>(null);
  const [viewer, setViewer] = useState<{ m: Moment; index: number } | null>(null);
  const [myLang, setMyLang] = useState<string | null>(null);
  const busy = useRef(false);

  const load = useCallback(
    (cursor: string | null) => {
      busy.current = true;
      listUserMoments(api, userId, cursor).then(
        (p) => {
          const rows = Array.isArray(p?.items) ? p.items : [];
          setItems((cur) => (cursor == null ? rows : [...(cur ?? []), ...rows.filter((r) => !(cur ?? []).some((x) => x.id === r.id))]));
          setNext(p?.nextCursor ?? null);
          busy.current = false;
        },
        () => {
          setFailed(true);
          busy.current = false;
        },
      );
    },
    [api, userId],
  );
  useEffect(() => load(null), [load]);
  useEffect(() => {
    getMyProfile(api).then((p) => setMyLang(p.nativeLang ?? null), () => {});
  }, [api]);

  const showMore = () => {
    const want = shown + MOMENTS_STEP;
    setShown(want);
    if (next && !busy.current && (items?.length ?? 0) < want) load(next);
  };

  const patchAll = (id: number, f: (m: Moment) => Moment) => {
    setItems((cur) => (cur ? cur.map((m) => (m.id === id ? f(m) : m)) : cur));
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
  const drop = (m: Moment) => {
    setMenu(null);
    setDetail(null);
    setItems((cur) => (cur ? cur.filter((x) => x.id !== m.id) : cur));
    onRemoved?.();
  };
  async function remove(m: Moment) {
    try {
      await deleteMoment(api, m.id);
      drop(m);
    } catch {
      setMenu(null);
    }
  }
  async function toggleComments(m: Moment) {
    setMenu(null);
    try {
      await setCommentsOff(api, m.id, !m.commentsOff);
      patchAll(m.id, (x) => ({ ...x, commentsOff: !m.commentsOff }));
    } catch {}
  }
  async function report(m: Moment, reason: string) {
    try {
      await reportMoment(api, m.id, reason);
      drop(m);
    } catch {
      setMenu(null);
    }
  }

  const tile = Math.max(0, (width - 4) / 3);
  const list = items ?? [];
  const visible = list.slice(0, shown);
  const more = list.length > shown || (next != null && list.length >= shown);

  const detailView = detail ? (
    <Modal visible animationType="slide" onRequestClose={() => setDetail(null)}>
    <View style={{ flex: 1, backgroundColor: colors.surface }} testID="profile-moment-detail">
      <MomentScreen
        key={detail.id}
        api={api}
        moment={detail}
        myLang={myLang}
        onBack={() => setDetail(null)}
        onMenu={setMenu}
        onLike={like}
        onOpenProfile={onOpenProfile}
        onOpenPhoto={(m, index) => setViewer({ m, index })}
        onCount={(d) => patchAll(detail.id, (x) => ({ ...x, commentCount: Math.max(0, x.commentCount + d) }))}
        onBlocked={() => setDetail(null)}
      />
      {menu ? (
        <MomentMenu moment={menu} onClose={() => setMenu(null)} onReport={(r) => report(menu, r)} onDelete={() => remove(menu)} onToggleComments={() => toggleComments(menu)} />
      ) : null}
      {viewer ? <PhotoViewer api={api} photos={viewer.m.photos} start={viewer.index} onClose={() => setViewer(null)} /> : null}
    </View>
    </Modal>
  ) : null;

  return (
    <View testID="profile-moments" onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ gap: spacing.sm }}>
      {failed ? <Text style={{ color: colors.danger }}>Could not load moments.</Text> : null}
      {items && items.length === 0 && !failed ? (
        <Text testID="profile-moments-empty" style={{ color: colors.textMuted, textAlign: 'center', paddingVertical: 20 }}>No moments yet</Text>
      ) : null}
      <View style={styles.grid}>
        {visible.map((m) => (
          <Pressable
            key={m.id}
            testID="moment-tile"
            accessibilityRole="button"
            accessibilityLabel={m.photos.length ? 'Moment photo' : 'Moment text'}
            onPress={() => setDetail(m)}
            style={{ width: tile, height: tile, backgroundColor: colors.fill, overflow: 'hidden', padding: m.photos.length ? 0 : 6, justifyContent: 'center' }}
          >
            {m.photos.length ? (
              <Image source={{ uri: api.url(m.photos[0].url) }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            ) : (
              <Text numberOfLines={5} style={{ color: colors.text, fontSize: 11 }}>{m.text}</Text>
            )}
          </Pressable>
        ))}
      </View>
      {more ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Show more moments" onPress={showMore} style={{ alignItems: 'center', padding: 10 }}>
          <Text style={{ color: colors.accent, fontWeight: '600' }}>Show more</Text>
        </Pressable>
      ) : null}
      {detailView}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 2 },
});
