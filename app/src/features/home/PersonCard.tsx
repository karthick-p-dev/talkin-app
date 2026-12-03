import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Person } from '../../api/people';
import { countryName } from '../../data/countries';
import { useTheme } from '../../theme';
import { Avatar, GenderAgeBadge, Icon } from '../../ui';
import { codeOf, flagOf } from '../profile/flag';

export const nameOf = (p: Person) => p.displayName || p.username;
const initialsOf = (p: Person) => p.avatar?.initials ?? nameOf(p).slice(0, 2).toUpperCase();

interface Props {
  person: Person;
  online: boolean;
  onOpenProfile: () => void;
  onHi: () => void;
}

export function PersonCard({ person: p, online, onOpenProfile, onHi }: Props) {
  const { colors, spacing } = useTheme();
  const cover = p.avatar?.color ?? colors.avatarFrom;
  const country = p.country ? countryName(codeOf(p.country)) || p.country : '';
  const langs = [p.nativeLang, ...(p.learningLangs ?? [])].filter(Boolean) as string[];
  return (
    <View testID="person-card" style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.glassBorder, marginHorizontal: spacing.md }]}>
      <Pressable accessible={false} onPress={onOpenProfile} style={[styles.cover, { backgroundColor: cover }]}>
        <View pointerEvents="none" style={styles.shade} />
        <View pointerEvents="none" style={styles.shade2} />
        <Text style={styles.initials}>{initialsOf(p)}</Text>
      </Pressable>
      <View style={styles.info}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Open ${nameOf(p)} profile`} onPress={onOpenProfile} style={styles.left}>
          <View style={[styles.avatar, { borderColor: colors.surface }]}>
            <Avatar initials={initialsOf(p)} color={p.avatar?.color} size={46} online={online} flag={flagOf(p.country)} />
          </View>
          <View style={styles.mid}>
            <View style={styles.nameLine}>
              <Text numberOfLines={1} style={{ color: colors.text, fontWeight: '700', fontSize: 16, flexShrink: 1 }}>{nameOf(p)}</Text>
              <GenderAgeBadge gender={p.gender} age={p.age} />
            </View>
            {country ? <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 1 }}>{country}</Text> : null}
            <View style={styles.tags}>
              {langs.length > 0 ? (
                <View testID="langs-tag" style={[styles.langs, { backgroundColor: colors.chipBg }]}>
                  {langs.map((l, i) => (
                    <Text key={`${l}${i}`} style={{ color: i === 0 && p.nativeLang ? colors.speakText : colors.text, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }}>
                      {l.toUpperCase()}
                    </Text>
                  ))}
                </View>
              ) : null}
              {online || p.recentActive ? (
                <View testID={online ? 'online-tag' : 'recent-tag'} style={[styles.recent, { backgroundColor: colors.speakBg }]}>
                  {online ? <View style={[styles.liveDot, { backgroundColor: colors.onlineDot }]} /> : null}
                  <Text style={{ color: colors.speakText, fontSize: 11, fontWeight: '700' }}>{online ? 'Online' : 'Recent active'}</Text>
                </View>
              ) : null}
            </View>
            {p.intro ? (
              <Text testID="card-intro" numberOfLines={2} style={{ color: colors.text, fontSize: 13, lineHeight: 18, marginTop: 8 }}>
                {p.intro}
              </Text>
            ) : null}
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Say Hi to ${nameOf(p)}`} onPress={onHi} style={[styles.hi, { backgroundColor: colors.accent }]}>
          <Text style={{ color: colors.onAccent, fontWeight: '800', fontSize: 14 }}>Hi</Text>
          <Icon name="paper-plane-outline" size={15} color={colors.onAccent} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', marginBottom: 12 },
  cover: { height: 132, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  // soft light circles instead of a hard two-tone band (no gradient library in the app)
  shade: { position: 'absolute', right: -40, top: -60, width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(255,255,255,0.14)' },
  shade2: { position: 'absolute', left: -50, bottom: -70, width: 170, height: 170, borderRadius: 85, backgroundColor: 'rgba(0,0,0,0.10)' },
  initials: { color: 'rgba(255,255,255,0.92)', fontSize: 40, fontWeight: '800', letterSpacing: 0.8 },
  info: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 12, paddingTop: 10, gap: 10 },
  left: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  avatar: { marginTop: -30, borderWidth: 3, borderRadius: 30 },
  mid: { flex: 1, minWidth: 0 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 6 },
  langs: { flexDirection: 'row', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  recent: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  hi: { flexDirection: 'row', gap: 6, paddingHorizontal: 16, height: 38, borderRadius: 999, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
});
