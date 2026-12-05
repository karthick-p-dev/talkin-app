import { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useT } from '../i18n';
import { useTheme } from '../theme';
import { Icon } from './Icon';

export type Tick = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

interface Props {
  text: string | null;
  /** A voice note's player; replaces the text. */
  voice?: ReactNode;
  /** A photo; the bubble keeps its shape and is at most 70 percent wide. Tap opens it full screen. */
  image?: { uri: string; width: number; height: number; onPress?: () => void };
  mine?: boolean;
  translation?: string;
  /** Open translation block, shown inside the bubble instead of `translation`. */
  extra?: ReactNode;
  /** Small button beside the bubble, e.g. translate. */
  side?: ReactNode;
  /** What I typed before it was translated. */
  youWrote?: string;
  reactions?: { glyph: string; count: number; mine: boolean }[];
  quote?: { name: string; body: string | null; deleted: boolean; imageUri?: string } | null;
  edited?: boolean;
  /** Short time shown in the corner, e.g. "14:05". */
  time?: string;
  deleted?: boolean;
  tick?: Tick;
  highlighted?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  onQuotePress?: () => void;
  onTickPress?: () => void;
}

export function MessageBubble({ text, voice, image, mine, translation, extra, side, youWrote, reactions, quote, edited, deleted, tick, time, highlighted, onPress, onLongPress, onQuotePress, onTickPress }: Props) {
  const { colors, radius, spacing, typography } = useTheme();
  const t = useT();
  const win = useWindowDimensions();
  const photo = image && !deleted ? image : null;
  const photoW = Math.min(win.width * 0.7, 360);
  const ratio = photo && photo.width > 0 && photo.height > 0 ? Math.min(1.5, Math.max(0.5, photo.height / photo.width)) : 0.75;
  const fg = mine ? colors.onAccent : colors.text;
  const sub = mine ? colors.onAccent : colors.textMuted;
  const shown = deleted ? t('chat.deleted') : text ?? '';
  return (
    <View style={[styles.base, { alignSelf: mine ? 'flex-end' : 'flex-start' }]}>
    <View style={side ? styles.sideRow : undefined}>
    <Pressable
      testID={mine ? 'bubble-mine' : 'bubble-theirs'}
      accessibilityLabel={photo ? t('chat.photo') : voice && !deleted ? t('chat.voiceMessage') : t('chat.bubbleLabel', { text: shown })}
      onPress={onPress ?? photo?.onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={[
        side ? { flexShrink: 1 } : null,
        {
          backgroundColor: mine ? colors.accent : colors.bubbleTheirs,
          paddingVertical: photo ? 4 : spacing.sm + 1,
          borderRadius: radius.bubble,
          padding: photo ? 4 : spacing.md,
          borderWidth: highlighted ? 2 : 0,
          borderColor: colors.tickRead,
        },
        mine ? { borderBottomRightRadius: radius.bubbleTail } : { borderBottomLeftRadius: radius.bubbleTail },
      ]}
    >
      {quote ? (
        <Pressable
          testID="bubble-quote"
          accessibilityRole="button"
          accessibilityLabel={t('chat.goToQuoted')}
          onPress={onQuotePress}
          style={[styles.quote, { borderLeftColor: mine ? colors.onAccent : colors.text, backgroundColor: mine ? 'rgba(255,255,255,0.12)' : colors.fill }]}
        >
          <Text numberOfLines={1} style={{ color: fg, fontSize: 12, fontWeight: '600' }}>{quote.name}</Text>
          <Text numberOfLines={2} style={{ color: sub, opacity: 0.8, fontSize: 12, fontStyle: quote.deleted ? 'italic' : 'normal' }}>
            {quote.deleted ? t('chat.deleted') : quote.body ?? (quote.imageUri ? t('chat.photo') : t('chat.voiceMessage'))}
          </Text>
          {quote.imageUri && !quote.deleted ? <Image testID="quote-thumb" source={{ uri: quote.imageUri }} style={styles.thumb} /> : null}
        </Pressable>
      ) : null}
      {photo ? (
        <Image testID="bubble-photo" source={{ uri: photo.uri }} style={{ width: photoW, height: photoW * ratio, borderRadius: radius.bubble - 4 }} resizeMode="cover" />
      ) : voice && !deleted ? voice : (
        <Text style={{ color: fg, fontSize: typography.body.fontSize, fontStyle: deleted ? 'italic' : 'normal', opacity: deleted ? 0.7 : 1 }}>{shown}</Text>
      )}
      {extra && !deleted ? extra : null}
      {translation && !extra && !deleted ? (
        <View testID="bubble-translation" style={[styles.tr, { borderTopColor: mine ? 'rgba(255,255,255,0.25)' : colors.glassBorder, marginTop: spacing.xs, paddingTop: spacing.xs }]}>
          <Icon name="globe-outline" size={11} color={sub} />
          <Text style={{ color: sub, opacity: 0.8, fontSize: 12, marginLeft: 4, flexShrink: 1 }}>{translation}</Text>
        </View>
      ) : null}
      {youWrote && !deleted ? (
        <Text testID="you-wrote" style={{ color: sub, opacity: 0.65, fontSize: 11, marginTop: 5 }}>{t('chat.youWrote', { text: youWrote })}</Text>
      ) : null}
      {(edited && !deleted) || tick || time ? (
        <View style={[styles.meta, photo ? { paddingHorizontal: 6, paddingBottom: 2 } : null]}>
          {edited && !deleted ? <Text style={{ color: sub, opacity: 0.7, fontSize: 11 }}>{t('chat.edited')}</Text> : null}
          {time ? <Text testID="bubble-time" style={{ color: sub, opacity: 0.7, fontSize: 11 }}>{time}</Text> : null}
          {tick ? <TickIcon tick={tick} onPress={onTickPress} /> : null}
        </View>
      ) : null}
    </Pressable>
    {side && !deleted ? side : null}
    </View>
    {reactions && reactions.length > 0 ? (
      <View testID="reaction-pills" style={[styles.pills, { justifyContent: mine ? 'flex-end' : 'flex-start' }]}>
        {reactions.map((r) => (
          <View
            key={r.glyph}
            style={[styles.pill, { backgroundColor: colors.fill, borderColor: r.mine ? colors.text : colors.glassBorder }]}
          >
            <Text style={{ fontSize: 12, color: colors.text }}>{r.glyph}</Text>
            {r.count > 1 ? <Text style={{ color: colors.textMuted, fontSize: 11, marginLeft: 3 }}>{r.count}</Text> : null}
          </View>
        ))}
      </View>
    ) : null}
    </View>
  );
}

function TickIcon({ tick, onPress }: { tick: Tick; onPress?: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  const grey = colors.onAccent;
  const spec = {
    sending: { name: 'time-outline', color: grey, opacity: 0.6, label: t('chat.tick.sending') },
    sent: { name: 'checkmark', color: grey, opacity: 0.6, label: t('chat.tick.sent') },
    delivered: { name: 'checkmark-done', color: grey, opacity: 0.6, label: t('chat.tick.delivered') },
    read: { name: 'checkmark-done', color: colors.tickRead, opacity: 1, label: t('chat.tick.read') },
    failed: { name: 'alert-circle', color: colors.danger, opacity: 1, label: t('chat.tick.failed') },
  } as const;
  const s = spec[tick];
  return (
    <Pressable testID={`tick-${tick}`} accessibilityRole={tick === 'failed' ? 'button' : 'image'} accessibilityLabel={s.label} disabled={tick !== 'failed'} onPress={onPress} hitSlop={8} style={{ opacity: s.opacity }}>
      <Icon name={s.name} size={14} color={s.color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { maxWidth: '78%' },
  sideRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  thumb: { width: 44, height: 44, borderRadius: 6, marginTop: 4 },
  quote: { borderLeftWidth: 3, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, marginBottom: 6 },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 2 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: -6, paddingHorizontal: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', borderRadius: 999, borderWidth: 1, paddingHorizontal: 7, paddingVertical: 2 },
  tr: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth },
});
