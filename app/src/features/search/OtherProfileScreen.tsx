import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { getPresence } from '../../api/chats';
import { blockUser, deleteReview, followUser, getUser, likeUser, unlikeUser, openChatWith, OtherProfile, reportUser, unfollowUser } from '../../api/people';
import { listPins, pinUser, PIN_LIMIT_NOTE, publishPinsChanged, unpinUser } from '../../api/pins';
import { useTheme } from '../../theme';
import { Button, Group, Icon, TextField } from '../../ui';
import { ProfileSheets, SheetFrame, SheetState } from '../people/ProfileSheets';
import { ReviewsSection } from '../people/ReviewsSection';
import { AboutTranslate } from '../people/AboutTranslate';
import { ProfileBody } from '../people/ProfileBody';
import { ProfileMoments } from '../people/ProfileMoments';
import { ProfileTab, ProfileTabs } from '../people/ProfileTabs';

interface Props {
  api: ApiClient;
  userId: number;
  onBack: () => void;
  onOpenChat?: (conversationId: number, name: string, userId?: number) => void;
  onOpenProfile?: (id: number) => void;
}

const REASONS = ['Spam or scam', 'Harassment or abuse', 'Inappropriate content', 'Underage user', 'Something else'];

type Mode = 'profile' | 'menu' | 'report' | 'confirmBlock' | 'confirmUnfollow';

export function OtherProfileScreen({ api, userId, onBack, onOpenChat, onOpenProfile }: Props) {
  const { colors, spacing, scheme } = useTheme();
  const [p, setP] = useState<OtherProfile | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [mode, setMode] = useState<Mode>('profile');
  const [sheet, setSheet] = useState<SheetState>(null);
  const [version, setVersion] = useState(0);
  const [details, setDetails] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const scroll = useRef<ScrollView>(null);
  const momentsY = useRef(0);
  const [tab, setTab] = useState<ProfileTab>('Moments');
  const wrapY = useRef(0);

  const load = useCallback(() => {
    getUser(api, userId).then(
      (u) => (setP(u), setLoadFailed(false)),
      () => setLoadFailed(true),
    );
  }, [api, userId]);

  // Online dot: ask once on open, then every 30 s while the profile is open.
  const [online, setOnline] = useState(false);
  useEffect(() => {
    let live = true;
    const check = () => getPresence(api, userId).then((r) => live && setOnline(!!r?.online), () => {});
    check();
    const t = setInterval(check, 30000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [api, userId]);

  useEffect(load, [load]);

  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    let live = true;
    listPins(api).then((l) => live && setPinned(l.some((x) => x.id === userId)), () => {});
    return () => {
      live = false;
    };
  }, [api, userId]);

  const togglePin = () =>
    run(async () => {
      if (pinned) {
        await unpinUser(api, userId);
        setPinned(false);
      } else if ((await pinUser(api, userId)) === 'limit') {
        setNotice(PIN_LIMIT_NOTE);
        return;
      } else setPinned(true);
      publishPinsChanged();
    }, 'Could not update pin. Try again.');

  const name = p ? p.displayName || p.username : '';
  const following = !!p?.isFollowing;
  const followLabel = p?.mutual ? 'Mutual' : following ? 'Following' : p?.followsMe ? 'Follow back' : 'Follow';
  const blocked = !!p?.isBlockedByMe;

  async function run(fn: () => Promise<void>, fail: string) {
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch {
      setError(fail);
    }
  }

  const sayHi = () =>
    run(async () => {
      const chat = await openChatWith(api, userId);
      onOpenChat?.(chat.id, name, userId);
    }, 'Could not open the chat. Try again.');

  const toggleFollow = () =>
    run(async () => {
      if (following) await unfollowUser(api, userId);
      else await followUser(api, userId);
      setP((cur) =>
        cur ? { ...cur, isFollowing: !following, mutual: !following && !!cur.followsMe, followersCount: Math.max(0, (cur.followersCount ?? 0) + (following ? -1 : 1)) } : cur,
      );
    }, 'Could not update follow. Try again.');

  const toggleLike = () =>
    run(async () => {
      const r = await (p?.isLikedByMe ? unlikeUser : likeUser)(api, userId);
      setP((cur) => (cur ? { ...cur, isLikedByMe: r.isLikedByMe, likesCount: r.likesCount } : cur));
    }, 'Could not update like. Try again.');

  const removeReview = () =>
    run(async () => {
      await deleteReview(api, userId);
      load();
      setVersion((v) => v + 1);
    }, 'Could not delete your review. Try again.');

  const block = () =>
    run(async () => {
      await blockUser(api, userId);
      setMode('profile');
      setP((cur) => (cur ? { ...cur, isBlockedByMe: true } : cur));
      setNotice(`${name} is blocked.`);
    }, 'Could not block. Try again.');

  const sendReport = () =>
    run(async () => {
      if (!picked) throw new Error('no reason');
      await reportUser(api, userId, details.trim() ? `${picked}: ${details.trim()}` : picked);
      setMode('profile');
      setPicked(null);
      setDetails('');
      setNotice('Reported');
    }, picked ? 'Could not send the report. Try again.' : 'Pick a reason first.');

  const hidden = mode === 'report' || sheet !== null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]} testID="other-profile">
      <ScrollView ref={scroll} style={hidden ? styles.none : undefined} contentContainerStyle={{ paddingBottom: spacing.xl * 2 }}>

        {p ? (
          <ProfileBody
            p={p}
            online={online}
            left={
              <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={[styles.glassBtn, { backgroundColor: colors.glass, borderColor: colors.glassBorder }]}>
                <Icon name="chevron-back" size={20} />
              </Pressable>
            }
            right={
              <View style={styles.rightBtns}>
                {blocked ? null : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={pinned ? 'Unpin' : 'Pin'}
                    accessibilityState={{ selected: pinned }}
                    onPress={togglePin}
                    style={[styles.glassBtn, { backgroundColor: colors.glass, borderColor: colors.glassBorder }]}
                  >
                    <Icon name={pinned ? 'pin' : 'pin-outline'} size={20} />
                  </Pressable>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="More"
                  onPress={() => setMode(mode === 'menu' ? 'profile' : 'menu')}
                  style={[styles.glassBtn, { backgroundColor: colors.glass, borderColor: colors.glassBorder }]}
                >
                  <Icon name="ellipsis-horizontal" size={20} />
                </Pressable>
              </View>
            }
            onFollowing={() => setSheet({ kind: 'list', tab: 'Following' })}
            onFollowers={() => setSheet({ kind: 'list', tab: 'Followers' })}
            onMoments={() => { setTab('Moments'); scroll.current?.scrollTo({ y: wrapY.current + momentsY.current, animated: true }); }}
            onReviews={() => { setTab('Reviews'); scroll.current?.scrollTo({ y: wrapY.current + momentsY.current, animated: true }); }}
            aboutFooter={p.intro ? <AboutTranslate api={api} text={p.intro} /> : null}
          />
        ) : (
          <View style={[styles.hero, { backgroundColor: scheme === 'dark' ? '#2C2C2E' : '#E8E8ED' }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={[styles.glassBtn, { backgroundColor: colors.glass, borderColor: colors.glassBorder }]}>
              <Icon name="chevron-back" size={20} />
            </Pressable>
          </View>
        )}

        {mode === 'menu' ? (
          <View style={[styles.menu, { backgroundColor: colors.surface, borderColor: colors.glassBorder }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Report" onPress={() => setMode('report')} style={styles.menuItem}>
              <Text style={{ color: colors.text, fontSize: 17 }}>Report</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Block" onPress={() => setMode('confirmBlock')} style={styles.menuItem}>
              <Text style={{ color: colors.danger, fontSize: 17 }}>Block</Text>
            </Pressable>
          </View>
        ) : null}

        {loadFailed && !p ? <Text style={{ color: colors.danger, margin: spacing.lg }}>Could not load this profile.</Text> : null}

        {p ? (
          <View onLayout={(e) => (wrapY.current = e.nativeEvent.layout.y)} style={{ paddingHorizontal: spacing.lg, gap: spacing.lg, marginTop: spacing.lg }}>
            <View onLayout={(e) => (momentsY.current = e.nativeEvent.layout.y)} style={{ gap: spacing.sm }}>
              <ProfileTabs tab={tab} onTab={setTab} moments={p.momentCount ?? 0} reviews={p.reviewCount ?? 0} />
              {tab === 'Reviews' ? (
              <ReviewsSection
              api={api}
              userId={userId}
              version={version}
              summary={{ count: p.reviewCount ?? 0, average: p.averageStars ?? null, canReview: !!p.canReview, mine: p.myReview ?? null }}
              onSeeAll={() => setSheet({ kind: 'reviews' })}
              onWrite={() => setSheet({ kind: 'write' })}
              onEdit={() => setSheet({ kind: 'write' })}
              onDelete={removeReview}
              onOpenProfile={(id) => onOpenProfile?.(id)}
            />

              ) : (
                <View testID="moments-section" style={{ gap: spacing.sm }}>
                  {blocked ? null : <ProfileMoments api={api} userId={userId} onOpenProfile={(id) => onOpenProfile?.(id)} />}
                </View>
              )}
            </View>

            {mode === 'confirmUnfollow' ? (
              <View testID="unfollow-confirm" style={[styles.about, { backgroundColor: colors.fill }]}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>Unfollow?</Text>
                <Text style={{ color: colors.textMuted }}>You will stop following {name}.</Text>
                <Button variant="danger" title="Unfollow" onPress={async () => { setMode('profile'); await toggleFollow(); }} />
                <Button variant="glass" title="Cancel" onPress={() => setMode('profile')} />
              </View>
            ) : null}

            {mode === 'confirmBlock' ? (
              <View style={[styles.about, { backgroundColor: colors.fill }]}>
                <Text style={{ color: colors.text }}>Block {name}? They will not be able to message you.</Text>
                <Button variant="danger" title="Confirm block" onPress={block} />
                <Button variant="glass" title="Cancel" onPress={() => setMode('profile')} />
              </View>
            ) : null}

            {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
            {notice ? <Text style={{ color: colors.textMuted }}>{notice}</Text> : null}

            {blocked ? null : (
              <View style={styles.actions}>
                <Button style={styles.grow} title="Say Hi" onPress={sayHi} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={p.isLikedByMe ? 'Unlike' : 'Like'}
                  accessibilityState={{ selected: !!p.isLikedByMe }}
                  onPress={toggleLike}
                  style={[styles.heart, { backgroundColor: colors.glass, borderColor: colors.glassBorder }]}
                >
                  <Icon name={p.isLikedByMe ? 'heart' : 'heart-outline'} size={22} color={p.isLikedByMe ? colors.danger : colors.text} />
                </Pressable>
                <Button testID="follow-button" style={styles.grow} variant="glass" title={followLabel} icon={p.mutual ? 'swap-horizontal' : undefined} onPress={following ? () => setMode('confirmUnfollow') : toggleFollow} />
              </View>
            )}
          </View>
        ) : null}
      </ScrollView>

      {mode === 'report' ? (
        <SheetFrame testID="report-sheet" title={`Report ${name}`} onClose={() => setMode('profile')}>
          <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>WHY ARE YOU REPORTING {name.toUpperCase()}?</Text>
            <Group testID="reasons">
              {REASONS.map((r) => (
                <Pressable key={r} accessibilityRole="radio" accessibilityLabel={r} accessibilityState={{ selected: picked === r }} onPress={() => setPicked(r)} style={styles.reason}>
                  <Text style={{ color: colors.text, fontSize: 17, flex: 1 }}>{r}</Text>
                  {picked === r ? <Icon name="checkmark" size={18} /> : null}
                </Pressable>
              ))}
            </Group>
            <TextField label="Add details (optional)" value={details} onChangeText={setDetails} multiline />
            {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
            <Button title="Submit Report" onPress={sendReport} />
            <Button variant="dangerText" title={`Block ${name}`} onPress={() => setMode('confirmBlock')} />
          </ScrollView>
        </SheetFrame>
      ) : null}

      <ProfileSheets
        api={api}
        userId={userId}
        sheet={sheet}
        mine={p?.myReview ?? null}
        onClose={() => setSheet(null)}
        onOpenProfile={(id) => onOpenProfile?.(id)}
        onReviewSaved={() => {
          load();
          setVersion((v) => v + 1);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  rightBtns: { flexDirection: 'row', gap: 8 },
  none: { display: 'none' },
  hero: { height: 150, paddingTop: 52, paddingHorizontal: 14, flexDirection: 'row', justifyContent: 'space-between' },
  glassBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  menu: { position: 'absolute', right: 14, top: 92, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, zIndex: 5, minWidth: 140, overflow: 'hidden' },
  reason: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16 },
  menuItem: { paddingVertical: 12, paddingHorizontal: 16 },
  center: { alignItems: 'center', gap: 4, marginTop: -60 },
  avRing: { borderWidth: 4, borderRadius: 60 },
  counts: { flexDirection: 'row', justifyContent: 'space-around' },
  count: { alignItems: 'center' },
  about: { borderRadius: 20, padding: 14, gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  actions: { flexDirection: 'row', gap: 8 },
  grow: { flex: 1 },
  heart: { width: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
});
