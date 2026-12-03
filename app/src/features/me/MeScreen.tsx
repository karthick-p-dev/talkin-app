import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { getUser, OtherProfile } from '../../api/people';
import { useTheme } from '../../theme';
import { Avatar, Button, Chip, Group, Icon } from '../../ui';
import { ProfileSheets, SheetState } from '../people/ProfileSheets';
import { ReviewsSection } from '../people/ReviewsSection';
import { flagOf } from '../profile/flag';
import { LANGUAGES } from '../profile/languages';
import { getMe, missingProfileItems, MyProfile, profileProgress } from './meApi';

interface Props {
  api: ApiClient;
  onOpenSettings: () => void;
  onOpenProfile?: (id: number) => void;
  onFinishProfile: (me: MyProfile) => void;
}

const langName = (code: string) => LANGUAGES.find((l) => l.code === code)?.name ?? code;

export function MeScreen({ api, onOpenSettings, onOpenProfile, onFinishProfile }: Props) {
  const { colors, spacing } = useTheme();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [failed, setFailed] = useState(false);
  const [stats, setStats] = useState<OtherProfile | null>(null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [version, setVersion] = useState(0);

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
  const name = me?.displayName || me?.username || '';
  const where = [flagOf(me?.country), me?.country].filter(Boolean).join(' ');

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
    <ScrollView style={sheet ? { display: 'none' } : { backgroundColor: colors.surface }} contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: 100, gap: spacing.lg }}>
      <View style={styles.row}>
        <Text style={[styles.title, { color: colors.text }]}>Me</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Settings"
          onPress={onOpenSettings}
          style={[styles.gear, { backgroundColor: colors.fill }]}
        >
          <Icon name="settings-outline" size={18} />
        </Pressable>
      </View>
      {failed ? <Text style={{ color: colors.danger }}>Could not load your profile.</Text> : null}
      {me ? (
        <>
          <View style={[styles.row, { justifyContent: 'flex-start', gap: 14 }]}>
            <Avatar size={64} initials={me.avatar?.initials ?? name.slice(0, 2).toUpperCase()} color={me.avatar?.color} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 18 }}>{name}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 13 }}>
                {[me.username ? `@${me.username}` : '', where].filter(Boolean).join(' · ')}
              </Text>
            </View>
          </View>
          {me.intro ? <Text style={{ color: colors.text }}>{me.intro}</Text> : null}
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
          <View style={styles.counts}>
            <Count label="Following" value={me.followingCount ?? 0} onPress={() => setSheet({ kind: 'list', tab: 'Following' })} />
            <Count label="Followers" value={me.followersCount ?? 0} onPress={() => setSheet({ kind: 'list', tab: 'Followers' })} />
          </View>
          <View style={styles.chips}>
            {me.nativeLang ? <Chip kind="speak" label={langName(me.nativeLang)} /> : null}
            {me.learningLangs?.map((l) => <Chip key={l} kind="learning" label={langName(l)} />)}
            {me.interests?.map((i) => <Chip key={i} kind="plain" label={i} />)}
          </View>
          {myId != null ? (
            <ReviewsSection
              api={api}
              userId={myId}
              version={version}
              summary={{ count: stats?.reviewCount ?? 0, average: stats?.averageStars ?? null, canReview: false, mine: null }}
              onSeeAll={() => setSheet({ kind: 'reviews' })}
              onWrite={() => {}}
              onOpenProfile={open}
            />
          ) : null}
          <Group>
            <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center', paddingVertical: 28 }}>
              Moments come in the next version
            </Text>
          </Group>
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

function Count({ label, value, onPress }: { label: string; value: number; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label} list`} onPress={onPress} style={{ alignItems: 'center' }}>
      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 20 }}>{value}</Text>
      <Text style={{ color: colors.textMuted, fontSize: 11 }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 30, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  gear: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  counts: { flexDirection: 'row', justifyContent: 'space-around' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
});
