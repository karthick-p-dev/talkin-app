import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { getPresence } from '../../api/chats';
import { blockUser, deleteReview, followUser, getUser, likeUser, unlikeUser, openChatWith, OtherProfile, reportUser, unfollowUser } from '../../api/people';
import { listPins, pinUser, pinLimitNote, publishPinsChanged, unpinUser } from '../../api/pins';
import { useTheme } from '../../theme';
import { Button, Group, Icon, TextField } from '../../ui';
import { ProfileSheets, SheetFrame, SheetState } from '../people/ProfileSheets';
import { ReviewsSection } from '../people/ReviewsSection';
import { TranslatableText } from '../chat/translate/TranslatableText';
import { ProfileBody } from '../people/ProfileBody';
import { ProfileMoments } from '../people/ProfileMoments';
import { ProfileTab, ProfileTabs } from '../people/ProfileTabs';
import { useT } from '../../i18n';
import { errorText } from '../../api/rooms';

interface Props {
  api: ApiClient;
  userId: number;
  onBack: () => void;
  onOpenChat?: (conversationId: number, name: string, userId?: number) => void;
  onOpenProfile?: (id: number) => void;
}

// The English text is what the server stores; the label shown comes from the key.
const REASONS = [
  { id: 'Spam or scam', key: 'other.reason.spam' },
  { id: 'Harassment or abuse', key: 'other.reason.harassment' },
  { id: 'Inappropriate content', key: 'other.reason.inappropriate' },
  { id: 'Underage user', key: 'other.reason.underage' },
  { id: 'Something else', key: 'other.reason.other' },
];

type Mode = 'profile' | 'menu' | 'report' | 'confirmBlock' | 'confirmUnfollow';

export function OtherProfileScreen({ api, userId, onBack, onOpenChat, onOpenProfile }: Props) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  const [p, setP] = useState<OtherProfile | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [mode, setMode] = useState<Mode>('profile');
  const [sheet, setSheet] = useState<SheetState>(null);
  const [version, setVersion] = useState(0);
  const [details, setDetails] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<ProfileTab>('Moments');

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
    const timer = setInterval(check, 30000);
    return () => {
      live = false;
      clearInterval(timer);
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
        setNotice(pinLimitNote());
        return;
      } else setPinned(true);
      publishPinsChanged();
    }, t('other.pinFailed'));

  const name = p ? p.displayName || p.username : '';
  const following = !!p?.isFollowing;
  const followLabel = p?.mutual ? t('other.mutual') : following ? t('people.following') : p?.followsMe ? t('other.followBack') : t('other.follow');
  const blocked = !!p?.isBlockedByMe;

  async function run(fn: () => Promise<void>, fail: string) {
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch (e) {
      setError(errorText(e, fail));
    }
  }

  const sayHi = () =>
    run(async () => {
      const chat = await openChatWith(api, userId);
      onOpenChat?.(chat.id, name, userId);
    }, t('other.openChatFailed'));

  const toggleFollow = () =>
    run(async () => {
      if (following) await unfollowUser(api, userId);
      else await followUser(api, userId);
      setP((cur) =>
        cur ? { ...cur, isFollowing: !following, mutual: !following && !!cur.followsMe, followersCount: Math.max(0, (cur.followersCount ?? 0) + (following ? -1 : 1)) } : cur,
      );
    }, t('other.followFailed'));

  const toggleLike = () =>
    run(async () => {
      const r = await (p?.isLikedByMe ? unlikeUser : likeUser)(api, userId);
      setP((cur) => (cur ? { ...cur, isLikedByMe: r.isLikedByMe, likesCount: r.likesCount } : cur));
    }, t('other.likeFailed'));

  const removeReview = () =>
    run(async () => {
      await deleteReview(api, userId);
      load();
      setVersion((v) => v + 1);
    }, t('other.deleteReviewFailed'));

  const block = () =>
    run(async () => {
      await blockUser(api, userId);
      setMode('profile');
      setP((cur) => (cur ? { ...cur, isBlockedByMe: true } : cur));
      setNotice(t('other.blocked', { name }));
    }, t('other.blockFailed'));

  const sendReport = () =>
    run(async () => {
      if (!picked) throw new Error('no reason');
      await reportUser(api, userId, details.trim() ? `${picked}: ${details.trim()}` : picked);
      setMode('profile');
      setPicked(null);
      setDetails('');
      setNotice(t('other.reported'));
    }, picked ? t('other.reportFailed') : t('other.pickReason'));

  const hidden = mode === 'report' || sheet !== null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]} testID="other-profile">
      <ScrollView style={hidden ? styles.none : undefined} contentContainerStyle={{ paddingBottom: spacing.xl * 2 }}>

        {p ? (
          <ProfileBody
            p={p}
            online={online}
            left={
              <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={onBack} style={[styles.glassBtn, { backgroundColor: colors.glass, borderColor: colors.glassBorder }]}>
                <Icon name="chevron-back" size={20} />
              </Pressable>
            }
            right={
              <View style={styles.rightBtns}>
                {blocked ? null : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={pinned ? t('chats.unpin') : t('chats.pin')}
                    accessibilityState={{ selected: pinned }}
                    onPress={togglePin}
                    style={[styles.glassBtn, { backgroundColor: colors.glass, borderColor: colors.glassBorder }]}
                  >
                    <Icon name={pinned ? 'pin' : 'pin-outline'} size={20} />
                  </Pressable>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('other.more')}
                  onPress={() => setMode(mode === 'menu' ? 'profile' : 'menu')}
                  style={[styles.glassBtn, { backgroundColor: colors.glass, borderColor: colors.glassBorder }]}
                >
                  <Icon name="ellipsis-horizontal" size={20} />
                </Pressable>
              </View>
            }
            onFollowing={() => setSheet({ kind: 'list', tab: 'Following' })}
            onFollowers={() => setSheet({ kind: 'list', tab: 'Followers' })}
            aboutText={(text, style) => <TranslatableText api={api} text={text} kind="About" theirLang={p.nativeLang} style={style} />}
          />
        ) : (
          <View style={[styles.hero, { backgroundColor: scheme === 'dark' ? '#2C2C2E' : '#E8E8ED' }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={onBack} style={[styles.glassBtn, { backgroundColor: colors.glass, borderColor: colors.glassBorder }]}>
              <Icon name="chevron-back" size={20} />
            </Pressable>
          </View>
        )}

        {mode === 'menu' ? (
          <View style={[styles.menu, { backgroundColor: colors.surface, borderColor: colors.glassBorder }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('other.report')} onPress={() => setMode('report')} style={styles.menuItem}>
              <Text style={{ color: colors.text, fontSize: 17 }}>{t('other.report')}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t('other.block')} onPress={() => setMode('confirmBlock')} style={styles.menuItem}>
              <Text style={{ color: colors.danger, fontSize: 17 }}>{t('other.block')}</Text>
            </Pressable>
          </View>
        ) : null}

        {loadFailed && !p ? <Text style={{ color: colors.danger, margin: spacing.lg }}>{t('other.loadFailed')}</Text> : null}

        {p ? (
          <View style={{ paddingHorizontal: spacing.lg, gap: spacing.lg, marginTop: spacing.lg }}>
            <View style={{ gap: spacing.sm }}>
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
                <Text style={{ color: colors.text, fontWeight: '700' }}>{t('other.unfollowTitle')}</Text>
                <Text style={{ color: colors.textMuted }}>{t('other.unfollowBody', { name })}</Text>
                <Button variant="danger" title={t('other.unfollow')} onPress={async () => { setMode('profile'); await toggleFollow(); }} />
                <Button variant="glass" title={t('common.cancel')} onPress={() => setMode('profile')} />
              </View>
            ) : null}

            {mode === 'confirmBlock' ? (
              <View style={[styles.about, { backgroundColor: colors.fill }]}>
                <Text style={{ color: colors.text }}>{t('other.blockConfirm', { name })}</Text>
                <Button variant="danger" title={t('other.confirmBlock')} onPress={block} />
                <Button variant="glass" title={t('common.cancel')} onPress={() => setMode('profile')} />
              </View>
            ) : null}

            {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
            {notice ? <Text style={{ color: colors.textMuted }}>{notice}</Text> : null}

            {blocked ? null : (
              <View style={styles.actions}>
                <Button style={styles.grow} title={t('other.sayHi')} onPress={sayHi} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={p.isLikedByMe ? t('other.unlike') : t('other.like')}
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
        <SheetFrame testID="report-sheet" title={t('other.reportTitle', { name })} onClose={() => setMode('profile')}>
          <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>{t('other.reportWhy', { name }).toUpperCase()}</Text>
            <Group testID="reasons">
              {REASONS.map((r) => (
                <Pressable key={r.id} accessibilityRole="radio" accessibilityLabel={t(r.key)} accessibilityState={{ selected: picked === r.id }} onPress={() => setPicked(r.id)} style={styles.reason}>
                  <Text style={{ color: colors.text, fontSize: 17, flex: 1 }}>{t(r.key)}</Text>
                  {picked === r.id ? <Icon name="checkmark" size={18} /> : null}
                </Pressable>
              ))}
            </Group>
            <TextField label={t('other.details')} value={details} onChangeText={setDetails} multiline />
            {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
            <Button title={t('other.submitReport')} onPress={sendReport} />
            <Button variant="dangerText" title={t('other.blockName', { name })} onPress={() => setMode('confirmBlock')} />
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
