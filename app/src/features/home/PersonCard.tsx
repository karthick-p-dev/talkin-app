import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { Person } from '../../api/people';
import { countryName } from '../../data/countries';
import { useTheme } from '../../theme';
import { Avatar, GenderAgeBadge } from '../../ui';
import { codeOf, flagOf } from '../profile/flag';
import { useT } from '../../i18n';

export const nameOf = (p: Person) => p.displayName || p.username;
const initialsOf = (p: Person) => p.avatar?.initials ?? nameOf(p).slice(0, 2).toUpperCase();

interface Props {
  api?: ApiClient;
  person: Person;
  online: boolean;
  onOpenProfile: () => void;
  onHi: () => void;
}

export function PersonCard({ api, person: p, online, onOpenProfile, onHi }: Props) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const cover = p.avatar?.color ?? colors.avatarFrom;
  const country = p.country ? countryName(codeOf(p.country)) || p.country : '';
  const langs = [p.nativeLang, ...(p.learningLangs ?? [])].filter(Boolean) as string[];
  const photos = (p.coverPhotos ?? []).slice(0, 3);
  const more = Math.max(0, (p.coverPhotoTotal ?? 0) - photos.length);
  return (
    <View testID="person-card" style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.glassBorder, marginHorizontal: spacing.md }]}>
      <Pressable accessible={false} onPress={onOpenProfile} style={[styles.cover, { backgroundColor: cover }]}>
        {photos.length > 0 ? (
          <View testID="cover-photos" style={styles.grid}>
            {photos.map((u, i) => (
              <Image key={u} testID="cover-photo" source={{ uri: api ? api.url(u) : u }} resizeMode="cover"
                style={[{ backgroundColor: colors.fill }, photos.length === 1 ? styles.one : i === 0 ? styles.big : [styles.small, i === 1 ? { top: 0 } : { bottom: 0 }]]} />
            ))}
            {more > 0 ? <View style={styles.more}><Text testID="cover-more" style={styles.moreText}>{`+${more}`}</Text></View> : null}
          </View>
        ) : (
          <>
            <View pointerEvents="none" style={styles.shade} />
            <View pointerEvents="none" style={styles.shade2} />
            <Text style={styles.initials}>{initialsOf(p)}</Text>
          </>
        )}
      </Pressable>
      <View style={styles.info}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('home.openProfile', { name: nameOf(p) })} onPress={onOpenProfile} style={styles.left}>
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
                  <Text style={{ color: colors.speakText, fontSize: 11, fontWeight: '700' }}>{online ? t('home.online') : t('home.recentActive')}</Text>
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
        <Pressable accessibilityRole="button" accessibilityLabel={t('home.sayHiTo', { name: nameOf(p) })} onPress={onHi} style={[styles.hi, { backgroundColor: colors.accent }]}>
          <Text style={{ color: colors.onAccent, fontWeight: '800', fontSize: 14 }}>{t('home.sayHi')}</Text>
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
  grid: { ...StyleSheet.absoluteFillObject },
  one: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  big: { position: 'absolute', left: 0, top: 0, bottom: 0, width: '66%' },
  small: { position: 'absolute', right: 0, width: '33%', height: '49.5%' },
  more: { position: 'absolute', right: 8, bottom: 8, backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  moreText: { color: '#fff', fontSize: 11, fontWeight: '700' },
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
