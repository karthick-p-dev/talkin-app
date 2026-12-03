import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { Moment } from '../../api/moments';
import { translateText } from '../../api/translate';
import { countryName } from '../../data/countries';
import { useTheme } from '../../theme';
import { Avatar, GenderAgeBadge, Icon } from '../../ui';
import { codeOf, flagOf } from '../profile/flag';
import { PhotoGrid } from './PhotoGrid';
import { timeAgo } from './timeAgo';

interface Props {
  api: ApiClient;
  moment: Moment;
  online: boolean;
  myLang?: string | null;
  onOpenProfile: (id: number) => void;
  onLike: (m: Moment) => void;
  onMenu: (m: Moment) => void;
  onOpenPhoto: (m: Moment, index: number) => void;
  onOpen?: (m: Moment) => void;
}

const LONG = 240;

export function MomentCard({ api, moment: m, online, myLang, onOpenProfile, onLike, onMenu, onOpenPhoto, onOpen }: Props) {
  const { colors, spacing } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [tr, setTr] = useState<{ state: 'idle' | 'busy' | 'done' | 'error'; text?: string; shown?: boolean }>({ state: 'idle' });
  const a = m.author;
  const name = a.displayName || a.username;
  const country = a.country ? countryName(codeOf(a.country)) || a.country : '';
  const long = m.text.length > LONG || m.text.split('\n').length > 6;
  const body = tr.shown && tr.text != null ? tr.text : m.text;

  async function translate() {
    if (tr.state === 'done') {
      setTr({ ...tr, shown: !tr.shown });
      return;
    }
    if (!myLang) {
      setTr({ state: 'error' });
      return;
    }
    setTr({ state: 'busy' });
    try {
      const r = await translateText(api, m.text, myLang);
      setTr({ state: 'done', text: r.translated, shown: true });
    } catch {
      setTr({ state: 'error' });
    }
  }

  return (
    <View testID="moment-card" style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.glassBorder, marginHorizontal: spacing.md }]}>
      <View style={styles.head}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Open ${name} profile`} onPress={() => onOpenProfile(a.id)} style={styles.who}>
          <Avatar size={38} initials={a.avatar?.initials ?? name.slice(0, 2).toUpperCase()} color={a.avatar?.color} online={online} flag={flagOf(a.country)} />
          <View style={{ flexShrink: 1 }}>
            <View style={styles.nameLine}>
              <Text numberOfLines={1} style={{ color: colors.text, fontWeight: '700', fontSize: 14, flexShrink: 1 }}>{name}</Text>
              <GenderAgeBadge gender={a.gender} age={a.age} />
            </View>
            <Text style={{ color: colors.textMuted, fontSize: 11 }}>{[country, timeAgo(m.createdAt)].filter(Boolean).join(' · ')}</Text>
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="More options" onPress={() => onMenu(m)} style={[styles.round, { backgroundColor: colors.chipBg }]}>
          <Icon name="ellipsis-horizontal" size={16} />
        </Pressable>
      </View>
      {m.text ? (
        <Pressable accessibilityLabel="Open moment" disabled={!onOpen} onPress={() => onOpen?.(m)}>
          <Text testID="moment-text" numberOfLines={expanded ? undefined : 6} style={{ color: colors.text, fontSize: 14, lineHeight: 20, marginTop: 8 }}>{body}</Text>
          {long && !expanded ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Show more" onPress={() => setExpanded(true)}>
              <Text style={{ color: colors.textMuted, fontSize: 13, fontWeight: '600', marginTop: 2 }}>more</Text>
            </Pressable>
          ) : null}
        </Pressable>
      ) : null}
      <PhotoGrid api={api} photos={m.photos} onOpen={(i) => onOpenPhoto(m, i)} />
      <View style={styles.acts}>
        <Pressable accessibilityRole="button" accessibilityLabel={m.likedByMe ? 'Unlike' : 'Like'} onPress={() => onLike(m)} style={styles.act}>
          <Icon name={m.likedByMe ? 'heart' : 'heart-outline'} size={20} color={m.likedByMe ? colors.danger : colors.textMuted} />
          <Text testID="like-count" style={{ color: m.likedByMe ? colors.danger : colors.textMuted, fontSize: 13 }}>{m.likeCount}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Comments" disabled={!onOpen} onPress={() => onOpen?.(m)} style={styles.act}>
          <Icon name="chatbubble-outline" size={18} color={colors.textMuted} />
          <Text testID="comment-count" style={{ color: colors.textMuted, fontSize: 13 }}>{m.commentCount}</Text>
        </Pressable>
        {m.text ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Translate" onPress={translate} style={[styles.act, { marginLeft: 'auto' }]}>
            <Icon name="language-outline" size={18} color={colors.textMuted} />
            <Text style={{ color: colors.textMuted, fontSize: 13, fontWeight: '600' }}>
              {tr.state === 'busy' ? 'Translating' : tr.state === 'done' && tr.shown ? 'Original' : 'Translate'}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {tr.state === 'error' ? <Text style={{ color: colors.danger, fontSize: 12, marginTop: 4 }}>Could not translate.</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, padding: 12, marginBottom: 10 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  who: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  round: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  acts: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 10 },
  act: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
