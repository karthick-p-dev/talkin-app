import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme';
import { Avatar, Chip, GenderAgeBadge, Icon } from '../../ui';
import { flagLabel } from '../../ui/Flag';
import { interestLabel } from '../profile/interestEmoji';
import { LANGUAGES } from '../profile/languages';

// One layout for every profile (mine and other people's), matching design/apple.html screen 6.
export interface ProfileFacts {
  username: string;
  displayName?: string | null;
  avatar?: { initials: string; color: string } | null;
  country?: string | null;
  age?: number | null;
  gender?: string | null;
  intro?: string | null;
  nativeLang?: string | null;
  learningLangs?: string[] | null;
  interests?: string[] | null;
  followersCount?: number | null;
  followingCount?: number | null;
  momentCount?: number | null;
  reviewCount?: number | null;
  likesCount?: number | null;
  visitorsCount?: number | null;
}

interface Props {
  p: ProfileFacts;
  left: ReactNode;
  right?: ReactNode;
  onFollowing: () => void;
  onFollowers: () => void;
  onMoments?: () => void;
  onReviews?: () => void;
  onLikes?: () => void;
  onVisitors?: () => void;
  aboutFooter?: ReactNode;
  emptyAbout?: string;
  /** Green dot on the avatar while the person is online. */
  online?: boolean;
}

const langName = (code: string) => LANGUAGES.find((l) => l.code === code)?.name ?? code;

export function ProfileBody({ p, left, right, onFollowing, onFollowers, onMoments, onReviews, onLikes, onVisitors, aboutFooter, emptyAbout, online }: Props) {
  const { colors, spacing, scheme } = useTheme();
  const name = p.displayName || p.username;
  const place = flagLabel(p.country);
  const facts = [place].filter(Boolean);
  const learning = p.learningLangs ?? [];
  const interests = p.interests ?? [];

  return (
    <View>
      <View style={[styles.hero, { backgroundColor: scheme === 'dark' ? '#2C2C2E' : '#E8E8ED' }]} testID="profile-hero">
        {left}
        <View style={{ flex: 1 }} />
        {right}
      </View>
      <View style={{ paddingHorizontal: spacing.lg, gap: spacing.lg }}>
        <View style={styles.center}>
          <View style={[styles.avRing, { borderColor: colors.surface }]}>
            <Avatar size={96} initials={p.avatar?.initials ?? name.slice(0, 2).toUpperCase()} color={p.avatar?.color} online={online} />
          </View>
          <View style={styles.nameLine}>
            <Text style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>{name}</Text>
            <GenderAgeBadge gender={p.gender} age={p.age} />
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 13 }}>@{p.username}</Text>
          {facts.length ? (
            <Text testID="profile-facts" style={{ color: colors.textMuted, fontSize: 13 }}>
              {facts.join(' · ')}
            </Text>
          ) : null}
        </View>

        <View style={styles.counts}>
          <Pressable accessibilityRole="button" accessibilityLabel="Following list" onPress={onFollowing} style={styles.count}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 20 }}>{p.followingCount ?? 0}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 11 }}>Following</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Followers list" onPress={onFollowers} style={styles.count}>
            <Text testID="followers-count" style={{ color: colors.text, fontWeight: '700', fontSize: 20 }}>{p.followersCount ?? 0}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 11 }}>Followers</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Moments" onPress={onMoments} style={styles.count}>
            <Text testID="moments-count" style={{ color: colors.text, fontWeight: '700', fontSize: 20 }}>{p.momentCount ?? 0}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 11 }}>Moments</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Reviews" onPress={onReviews} style={styles.count}>
            <Text testID="reviews-count" style={{ color: colors.text, fontWeight: '700', fontSize: 20 }}>{p.reviewCount ?? 0}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 11 }}>Reviews</Text>
          </Pressable>
          {p.likesCount != null ? (
            <Pressable accessibilityRole={onLikes ? 'button' : 'text'} accessibilityLabel="Likes" disabled={!onLikes} onPress={onLikes} style={styles.count}>
              <Text testID="likes-count" style={{ color: colors.text, fontWeight: '700', fontSize: 20 }}>{p.likesCount}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 11 }}>Likes</Text>
            </Pressable>
          ) : null}
          {onVisitors ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Visitors" onPress={onVisitors} style={styles.count}>
              <Text testID="visitors-count" style={{ color: colors.text, fontWeight: '700', fontSize: 20 }}>{p.visitorsCount ?? 0}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 11 }}>Visitors</Text>
            </Pressable>
          ) : null}
        </View>

        {p.intro || emptyAbout ? (
          <View testID="about-card" style={[styles.card, { backgroundColor: colors.fill }]}>
            <Text style={{ color: colors.text, fontWeight: '700' }}>About</Text>
            <Text style={{ color: p.intro ? colors.text : colors.textMuted, fontSize: 14, lineHeight: 20 }}>{p.intro || emptyAbout}</Text>
            {aboutFooter}
          </View>
        ) : null}

        {p.nativeLang || learning.length ? (
          <View testID="languages-card" style={[styles.card, { backgroundColor: colors.fill }]}>
            <View style={styles.cardHead}>
              <Icon name="globe-outline" size={16} />
              <Text style={{ color: colors.text, fontWeight: '700' }}>Languages</Text>
            </View>
            {p.nativeLang ? (
              <View style={styles.line}>
                <Text style={[styles.label, { color: colors.textMuted }]}>Speaks</Text>
                <View style={styles.chips}>
                  <Chip kind="speak" label={langName(p.nativeLang)} />
                </View>
              </View>
            ) : null}
            {learning.length ? (
              <View style={styles.line}>
                <Text style={[styles.label, { color: colors.textMuted }]}>Learning</Text>
                <View style={styles.chips}>
                  {learning.map((l) => (
                    <Chip key={l} kind="learning" label={langName(l)} />
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        {interests.length ? (
          <View testID="interests-card" style={[styles.card, { backgroundColor: colors.fill }]}>
            <View style={styles.cardHead}>
              <Icon name="heart-outline" size={16} />
              <Text style={{ color: colors.text, fontWeight: '700' }}>Interests</Text>
            </View>
            <View style={styles.chips}>
              {interests.map((i) => (
                <Chip key={i} kind="tag" label={interestLabel(i)} />
              ))}
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { height: 150, paddingTop: 52, paddingHorizontal: 14, flexDirection: 'row' },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  center: { alignItems: 'center', gap: 2, marginTop: -60 },
  avRing: { borderWidth: 4, borderRadius: 60, marginBottom: 4 },
  counts: { flexDirection: 'row', justifyContent: 'space-around' },
  count: { alignItems: 'center' },
  card: { borderRadius: 20, padding: 14, gap: 10 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { width: 64, fontSize: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, flex: 1 },
});
