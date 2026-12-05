import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '../../i18n';
import { ApiClient } from '../../api/client';
import { Moment } from '../../api/moments';
import { countryName } from '../../data/countries';
import { useTheme } from '../../theme';
import { Avatar, GenderAgeBadge, Icon } from '../../ui';
import { TranslatableText } from '../chat/translate/TranslatableText';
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
  const t = useT();
  const [expanded, setExpanded] = useState(false);
  const a = m.author;
  const name = a.displayName || a.username;
  const country = a.country ? countryName(codeOf(a.country)) || a.country : '';
  const long = m.text.length > LONG || m.text.split('\n').length > 6;

  return (
    <View testID="moment-card" style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.glassBorder, marginHorizontal: spacing.md }]}>
      <View style={styles.head}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('moments.card.openProfile', { name })} onPress={() => onOpenProfile(a.id)} style={styles.who}>
          <Avatar size={38} initials={a.avatar?.initials ?? name.slice(0, 2).toUpperCase()} color={a.avatar?.color} online={online} flag={flagOf(a.country)} />
          <View style={{ flexShrink: 1 }}>
            <View style={styles.nameLine}>
              <Text numberOfLines={1} style={{ color: colors.text, fontWeight: '700', fontSize: 14, flexShrink: 1 }}>{name}</Text>
              <GenderAgeBadge gender={a.gender} age={a.age} />
            </View>
            <Text style={{ color: colors.textMuted, fontSize: 11 }}>{[country, timeAgo(m.createdAt)].filter(Boolean).join(' · ')}</Text>
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('moments.card.more')} onPress={() => onMenu(m)} style={[styles.round, { backgroundColor: colors.chipBg }]}>
          <Icon name="ellipsis-horizontal" size={16} />
        </Pressable>
      </View>
      {m.text ? (
        <Pressable accessibilityLabel={t('moments.card.open')} disabled={!onOpen} onPress={() => onOpen?.(m)}>
          <View style={{ marginTop: 8 }}>
            <TranslatableText api={api} text={m.text} kind="moment" mine={m.mine} myLang={myLang} textTestID="moment-text" numberOfLines={expanded ? undefined : 6} style={{ color: colors.text, fontSize: 14, lineHeight: 20 }} />
          </View>
          {long && !expanded ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('moments.card.showMore')} onPress={() => setExpanded(true)}>
              <Text style={{ color: colors.textMuted, fontSize: 13, fontWeight: '600', marginTop: 2 }}>{t('moments.card.moreText')}</Text>
            </Pressable>
          ) : null}
        </Pressable>
      ) : null}
      <PhotoGrid api={api} photos={m.photos} onOpen={(i) => onOpenPhoto(m, i)} />
      <View style={styles.acts}>
        <Pressable accessibilityRole="button" accessibilityLabel={m.likedByMe ? t('moments.card.unlike') : t('moments.card.like')} onPress={() => onLike(m)} style={styles.act}>
          <Icon name={m.likedByMe ? 'heart' : 'heart-outline'} size={20} color={m.likedByMe ? colors.danger : colors.textMuted} />
          <Text testID="like-count" style={{ color: m.likedByMe ? colors.danger : colors.textMuted, fontSize: 13 }}>{m.likeCount}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('moments.card.comments')} disabled={!onOpen} onPress={() => onOpen?.(m)} style={styles.act}>
          <Icon name="chatbubble-outline" size={18} color={colors.textMuted} />
          <Text testID="comment-count" style={{ color: colors.textMuted, fontSize: 13 }}>{m.commentCount}</Text>
        </Pressable>
      </View>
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
