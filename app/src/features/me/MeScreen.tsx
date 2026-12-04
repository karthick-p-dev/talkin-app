import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { getUser, hideReview, OtherProfile, unhideReview } from '../../api/people';
import { useTheme } from '../../theme';
import { Button, Group, Icon } from '../../ui';
import { ProfileMoments } from '../people/ProfileMoments';
import { ProfileTab, ProfileTabs } from '../people/ProfileTabs';
import { ProfileBody } from '../people/ProfileBody';
import { ProfileSheets, SheetState } from '../people/ProfileSheets';
import { ReviewsSection } from '../people/ReviewsSection';
import { getMe, missingProfileItems, MyProfile, profileProgress } from './meApi';

interface Props {
  api: ApiClient;
  onOpenSettings: () => void;
  onOpenProfile?: (id: number) => void;
  onFinishProfile: (me: MyProfile) => void;
}

export function MeScreen({ api, onOpenSettings, onOpenProfile, onFinishProfile }: Props) {
  const { colors, spacing } = useTheme();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [failed, setFailed] = useState(false);
  const [stats, setStats] = useState<OtherProfile | null>(null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [version, setVersion] = useState(0);
  const scroll = useRef<ScrollView>(null);
  const momentsY = useRef(0);
  const [tab, setTab] = useState<ProfileTab>('Moments');
  const wrapY = useRef(0);

  useEffect(() => {
    getMe(api).then(setMe, () => setFailed(true));
  }, [api]);

  const myId = me?.id;
  const loadStats = useCallback(() => {
    if (myId != null) getUser(api, myId).then(setStats, () => {});
  }, [api, myId]);
  useEffect(loadStats, [loadStats]);
  const open = (id: number) => onOpenProfile?.(id);

  const progress = me ? profileProgress(me) : 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
    <ScrollView ref={scroll} style={sheet ? { display: 'none' } : { backgroundColor: colors.surface }} contentContainerStyle={{ paddingBottom: 100 }}>
      {failed ? <Text style={{ color: colors.danger, margin: spacing.lg, marginTop: 60 }}>Could not load your profile.</Text> : null}
      {me ? (
        <>
          <ProfileBody
            p={{ ...me, username: me.username ?? "", followersCount: stats?.followersCount ?? me.followersCount, followingCount: stats?.followingCount ?? me.followingCount, age: me.age ?? stats?.age ?? null, gender: me.gender ?? stats?.gender ?? null, momentCount: stats?.momentCount ?? 0, reviewCount: stats?.reviewCount ?? 0, likesCount: stats?.likesCount ?? me.likesCount ?? 0, visitorsCount: me.visitorsCount ?? 0 }}
            left={<Text style={[styles.title, { color: colors.text }]}>Me</Text>}
            right={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Settings"
                onPress={onOpenSettings}
                style={[styles.gear, { backgroundColor: colors.glass, borderColor: colors.glassBorder }]}
              >
                <Icon name="settings-outline" size={18} />
              </Pressable>
            }
            onFollowing={() => setSheet({ kind: 'list', tab: 'Following' })}
            onFollowers={() => setSheet({ kind: 'list', tab: 'Followers' })}
            onMoments={() => { setTab('Moments'); scroll.current?.scrollTo({ y: wrapY.current + momentsY.current, animated: true }); }}
            onReviews={() => { setTab('Reviews'); scroll.current?.scrollTo({ y: wrapY.current + momentsY.current, animated: true }); }}
            onLikes={() => setSheet({ kind: 'likes' })}
            onVisitors={() => setSheet({ kind: 'visits' })}
            emptyAbout="Tell people about yourself."
          />
          <View onLayout={(e) => (wrapY.current = e.nativeEvent.layout.y)} style={{ paddingHorizontal: spacing.lg, gap: spacing.lg, marginTop: spacing.lg }}>
          {progress < 100 ? (
          <Group>
            <View style={{ padding: spacing.lg }}>
              <View style={[styles.row, { marginBottom: spacing.sm }]}>
                <Text style={{ color: colors.text, fontSize: 13 }}>Profile {progress}% complete</Text>
              </View>
              <View style={[styles.track, { backgroundColor: colors.glassBorder }]}>
                <View
                  testID="progress-fill"
                  accessibilityValue={{ min: 0, max: 100, now: progress }}
                  style={{ width: `${progress}%`, height: 6, borderRadius: 3, backgroundColor: colors.accent }}
                />
              </View>
              <Text style={{ color: colors.textMuted, fontSize: 13, marginTop: spacing.sm }}>
                {missingProfileItems(me).join(' · ')}
              </Text>
              <View style={{ marginTop: spacing.md }}>
                <Button title="Finish" onPress={() => onFinishProfile(me)} />
              </View>
            </View>
          </Group>
          ) : null}
          <View testID="moments-section" onLayout={(e) => (momentsY.current = e.nativeEvent.layout.y)} style={{ gap: spacing.sm }}>
            <ProfileTabs tab={tab} onTab={setTab} moments={stats?.momentCount ?? 0} reviews={stats?.reviewCount ?? 0} />
            {tab === 'Reviews' ? (
              myId != null ? (
              <ReviewsSection
                api={api}
                userId={myId}
                version={version}
                summary={{ count: stats?.reviewCount ?? 0, average: stats?.averageStars ?? null, canReview: false, mine: null }}
                onSeeAll={() => setSheet({ kind: 'reviews' })}
                onWrite={() => {}}
                onHide={async (r, hide) => {
                  try {
                    await (hide ? hideReview : unhideReview)(api, r.id);
                    loadStats();
                    setVersion((v) => v + 1);
                  } catch {}
                }}
                onOpenProfile={open}
              />
              ) : null
            ) : (
              myId != null ? <ProfileMoments api={api} userId={myId} onOpenProfile={open} onRemoved={loadStats} /> : null
            )}
          </View>
          </View>
        </>
      ) : null}
    </ScrollView>
    {myId != null ? (
      <ProfileSheets
        api={api}
        userId={myId}
        sheet={sheet}
        mine={null}
        onClose={() => setSheet(null)}
        onOpenProfile={open}
        onReviewSaved={() => setVersion((v) => v + 1)}
      />
    ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 30, fontWeight: '700', marginTop: -2 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  gear: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  counts: { flexDirection: 'row', justifyContent: 'space-around' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
});
