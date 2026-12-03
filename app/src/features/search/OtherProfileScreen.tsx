import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { blockUser, followUser, getUser, openChatWith, OtherProfile, reportUser, unfollowUser } from '../../api/people';
import { useTheme } from '../../theme';
import { Avatar, Button, Chip, Icon, TextField } from '../../ui';
import { ProfileSheets, SheetFrame, SheetState } from '../people/ProfileSheets';
import { ReviewsSection } from '../people/ReviewsSection';
import { flagOf } from '../profile/flag';
import { LANGUAGES } from '../profile/languages';

interface Props {
  api: ApiClient;
  userId: number;
  onBack: () => void;
  onOpenChat?: (conversationId: number, name: string, userId?: number) => void;
  onOpenProfile?: (id: number) => void;
}

type Mode = 'profile' | 'menu' | 'report' | 'confirmBlock';

const langName = (code: string) => LANGUAGES.find((l) => l.code === code)?.name ?? code;

export function OtherProfileScreen({ api, userId, onBack, onOpenChat, onOpenProfile }: Props) {
  const { colors, spacing, scheme } = useTheme();
  const [p, setP] = useState<OtherProfile | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [mode, setMode] = useState<Mode>('profile');
  const [sheet, setSheet] = useState<SheetState>(null);
  const [version, setVersion] = useState(0);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [translateNote, setTranslateNote] = useState(false);

  const load = useCallback(() => {
    getUser(api, userId).then(
      (u) => (setP(u), setLoadFailed(false)),
      () => setLoadFailed(true),
    );
  }, [api, userId]);

  useEffect(load, [load]);

  const name = p ? p.displayName || p.username : '';
  const following = !!p?.isFollowing;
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
        cur ? { ...cur, isFollowing: !following, followersCount: Math.max(0, (cur.followersCount ?? 0) + (following ? -1 : 1)) } : cur,
      );
    }, 'Could not update follow. Try again.');

  const block = () =>
    run(async () => {
      await blockUser(api, userId);
      setMode('profile');
      setP((cur) => (cur ? { ...cur, isBlockedByMe: true } : cur));
      setNotice(`${name} is blocked.`);
    }, 'Could not block. Try again.');

  const sendReport = () =>
    run(async () => {
      await reportUser(api, userId, reason.trim());
      setMode('profile');
      setReason('');
      setNotice('Reported');
    }, 'Could not send the report. Try again.');

  const hidden = mode === 'report' || sheet !== null;
  const where = p ? [flagOf(p.country), p.country].filter(Boolean).join(' ') : '';
  const sub = p ? [`@${p.username}`, where, p.age ? String(p.age) : ''].filter(Boolean).join(' · ') : '';

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]} testID="other-profile">
      <ScrollView style={hidden ? styles.none : undefined} contentContainerStyle={{ paddingBottom: spacing.xl * 2 }}>
        <View style={[styles.hero, { backgroundColor: scheme === 'dark' ? '#2C2C2E' : '#E8E8ED' }]} testID="profile-hero">
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={[styles.glassBtn, { backgroundColor: colors.glass, borderColor: colors.glassBorder }]}>
            <Icon name="chevron-back" size={20} />
          </Pressable>
          {p ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="More"
              onPress={() => setMode(mode === 'menu' ? 'profile' : 'menu')}
              style={[styles.glassBtn, { backgroundColor: colors.glass, borderColor: colors.glassBorder }]}
            >
              <Icon name="ellipsis-horizontal" size={20} />
            </Pressable>
          ) : null}
        </View>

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
          <View style={{ paddingHorizontal: spacing.lg, gap: spacing.lg }}>
            <View style={styles.center}>
              <View style={[styles.avRing, { borderColor: colors.surface }]}>
                <Avatar size={96} initials={p.avatar?.initials ?? name.slice(0, 2).toUpperCase()} color={p.avatar?.color} />
              </View>
              <Text style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>{name}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 13 }}>{sub}</Text>
            </View>

            <View style={styles.counts}>
              <Pressable accessibilityRole="button" accessibilityLabel="Following list" onPress={() => setSheet({ kind: 'list', tab: 'Following' })} style={styles.count}>
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 20 }}>{p.followingCount ?? 0}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 11 }}>Following</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Followers list" onPress={() => setSheet({ kind: 'list', tab: 'Followers' })} style={styles.count}>
                <Text testID="followers-count" style={{ color: colors.text, fontWeight: '700', fontSize: 20 }}>{p.followersCount ?? 0}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 11 }}>Followers</Text>
              </Pressable>
            </View>

            {p.intro ? (
              <View testID="about-card" style={[styles.about, { backgroundColor: colors.fill }]}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>About</Text>
                <Text style={{ color: colors.textMuted, fontSize: 13 }}>{p.intro}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Translate" onPress={() => setTranslateNote(true)}>
                  <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>Translate</Text>
                </Pressable>
                {translateNote ? <Text style={{ color: colors.textMuted, fontSize: 11 }}>Translation is not available yet.</Text> : null}
              </View>
            ) : null}

            <View style={styles.chips}>
              {p.nativeLang ? <Chip kind="speak" label={langName(p.nativeLang)} /> : null}
              {p.learningLangs?.map((l) => <Chip key={l} kind="learning" label={langName(l)} />)}
              {p.interests?.map((i) => <Chip key={i} kind="plain" label={i} />)}
            </View>

            <ReviewsSection
              api={api}
              userId={userId}
              version={version}
              summary={{ count: p.reviewCount ?? 0, average: p.averageStars ?? null, canReview: !!p.canReview, mine: p.myReview ?? null }}
              onSeeAll={() => setSheet({ kind: 'reviews' })}
              onWrite={() => setSheet({ kind: 'write' })}
              onOpenProfile={(id) => onOpenProfile?.(id)}
            />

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
                <Button style={styles.grow} variant="glass" title={following ? 'Following' : 'Follow'} onPress={toggleFollow} />
              </View>
            )}
          </View>
        ) : null}
      </ScrollView>

      {mode === 'report' ? (
        <SheetFrame testID="report-sheet" title={`Report ${name}`} onClose={() => setMode('profile')}>
          <View style={{ padding: spacing.lg, gap: spacing.md }}>
            <TextField label="What happened?" value={reason} onChangeText={setReason} multiline />
            {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
            <Button variant="danger" title="Submit" onPress={sendReport} />
          </View>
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
  none: { display: 'none' },
  hero: { height: 150, paddingTop: 52, paddingHorizontal: 14, flexDirection: 'row', justifyContent: 'space-between' },
  glassBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  menu: { position: 'absolute', right: 14, top: 96, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, zIndex: 5, minWidth: 140, overflow: 'hidden' },
  menuItem: { paddingVertical: 12, paddingHorizontal: 16 },
  center: { alignItems: 'center', gap: 4, marginTop: -60 },
  avRing: { borderWidth: 4, borderRadius: 60 },
  counts: { flexDirection: 'row', justifyContent: 'space-around' },
  count: { alignItems: 'center' },
  about: { borderRadius: 20, padding: 14, gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  actions: { flexDirection: 'row', gap: 8 },
  grow: { flex: 1 },
});
