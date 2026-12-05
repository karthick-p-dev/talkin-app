import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { formatNumber, useT } from '../../../i18n';
import { useTheme } from '../../../theme';
import { Icon } from '../../../ui';
import { Entry } from './useIncomingTranslate';
import { WriteState } from './useWriteTranslate';
import { chipCode, langOf } from './TranslateLanguagePage';

export function LangChip({ code, onPress, label }: { code: string | null; onPress: () => void; label?: string }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <Pressable testID="lang-chip" accessibilityRole="button" accessibilityLabel={label ?? t('chat.changeLanguage')} onPress={onPress} hitSlop={6} style={[styles.chip, { backgroundColor: colors.fill }]}>
      <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>{chipCode(code) || '--'}</Text>
      <Icon name="swap-horizontal" size={12} color={colors.text} />
    </Pressable>
  );
}

export function TranslateButton({ onPress, label, small }: { onPress: () => void; label?: string; small?: boolean }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? t('chat.translateKind.message')} onPress={onPress} hitSlop={6} style={[styles.tbtn, small ? styles.tsmall : null, { backgroundColor: colors.fill }]}>
      <Icon name="language-outline" size={small ? 12 : 14} color={colors.textMuted} />
    </Pressable>
  );
}

function Shimmer({ widths }: { widths: number[] }) {
  const { colors } = useTheme();
  const v = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 700, useNativeDriver: false }),
        Animated.timing(v, { toValue: 0.45, duration: 700, useNativeDriver: false }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View testID="shimmer">
      {widths.map((w, i) => (
        <Animated.View key={i} style={[styles.bar, { width: `${w}%`, backgroundColor: colors.glassBorder, opacity: v }]} />
      ))}
    </View>
  );
}

export function LimitCard({ limit }: { limit?: number }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <View testID="limit-card" style={[styles.card, { backgroundColor: colors.fill }]}>
      <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '700' }}>{t('chat.limitCard.title')}</Text>
      <Text style={{ color: colors.textMuted, fontSize: 12.5 }}>
        {limit ? t('chat.limitCard.used', { amount: formatNumber(limit) }) : t('chat.limitCard.usedAll')} {t('chat.limitCard.reset')}
      </Text>
    </View>
  );
}

export function ErrorCard({ onRetry }: { onRetry: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <View testID="error-card" style={[styles.card, { backgroundColor: 'rgba(255,59,48,0.10)' }]}>
      <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '700' }}>{t('chat.errorCard.title')}</Text>
      <Text style={{ color: colors.textMuted, fontSize: 12.5 }}>
        {t('chat.errorCard.body')}{' '}
        <Text accessibilityRole="button" accessibilityLabel={t('chat.tryAgain')} onPress={onRetry} style={{ color: colors.text, textDecorationLine: 'underline' }}>{t('chat.tryAgain')}</Text>
      </Text>
    </View>
  );
}

// Inside an incoming bubble: a line, the translation, then who did it and the language chip.
export function TranslationBlock({ entry, code, onChip, onFold, onRetry }: { entry: Entry; code: string | null; onChip: () => void; onFold: () => void; onRetry: () => void }) {
  const t = useT();
  const { colors, spacing } = useTheme();
  return (
    <View testID="translation-block" style={{ marginTop: spacing.xs + 2 }}>
      <View style={[styles.hr, { backgroundColor: colors.glassBorder }]} />
      {entry.status === 'loading' ? <Shimmer widths={[90, 55]} /> : null}
      {entry.status === 'ok' ? <Text selectable style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>{entry.text}</Text> : null}
      {entry.status === 'unavailable' ? <ErrorCard onRetry={onRetry} /> : null}
      {entry.status === 'limit' ? <LimitCard limit={entry.limit} /> : null}
      <View style={styles.meta}>
        <Text style={{ color: colors.textMuted, fontSize: 10 }}>{entry.status === 'loading' ? t('chat.translating') : t('chat.translatedByAi')}</Text>
        <LangChip code={code} onPress={onChip} />
        <View style={{ flex: 1 }} />
        <Pressable accessibilityRole="button" accessibilityLabel={t('chat.hideTranslation')} onPress={onFold} hitSlop={8} style={[styles.fold, { backgroundColor: colors.fill }]}>
          <Icon name="chevron-up" size={13} color={colors.textMuted} />
        </Pressable>
      </View>
    </View>
  );
}

// The line above the input while write mode is on.
export function WriteLine({ code, state, canSend, onChip, onSend, onRetry }: { code: string | null; state: WriteState; canSend: boolean; onChip: () => void; onSend: () => void; onRetry: () => void }) {
  const t = useT();
  const { colors, spacing } = useTheme();
  const hint = !code ? t('chat.write.pick') : state.status === 'idle' ? t('chat.write.typeBelow', { language: langOf(code)?.english ?? chipCode(code) }) : null;
  return (
    <View testID="write-line" style={{ gap: 6 }}>
      {state.status === 'limit' ? <LimitCard limit={state.limit} /> : null}
      {state.status === 'unavailable' ? <ErrorCard onRetry={onRetry} /> : null}
      <View style={[styles.prev, { paddingHorizontal: spacing.xs }]}>
        <LangChip code={code} onPress={onChip} label={t('chat.write.changeLanguage')} />
        <View style={{ flex: 1 }}>
          {state.status === 'loading' ? <Shimmer widths={[70]} /> : null}
          {state.status === 'ok' ? <Text testID="write-preview" numberOfLines={3} style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>{state.text}</Text> : null}
          {state.status === 'unavailable' || state.status === 'limit' ? <Text style={{ color: colors.textMuted, fontSize: 13 }}>{t('chat.write.unavailable')}</Text> : null}
          {hint ? <Text style={{ color: colors.textMuted, fontSize: 13 }}>{hint}</Text> : null}
        </View>
        {state.status === 'ok' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('chat.write.sendTranslation')}
            accessibilityState={{ disabled: !canSend }}
            disabled={!canSend}
            onPress={onSend}
            style={[styles.send, { backgroundColor: colors.translate, opacity: canSend ? 1 : 0.4 }]}
          >
            <Icon name="arrow-up" size={18} color="#FFFFFF" />
          </Pressable>
        ) : null}
      </View>
      {state.status === 'ok' ? <Text style={{ color: colors.textMuted, fontSize: 9.5, textAlign: 'right', marginRight: 4 }}>{t('chat.write.sendThis')}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  tbtn: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tsmall: { width: 20, height: 20, borderRadius: 10 },
  bar: { height: 9, borderRadius: 5, marginVertical: 5 },
  card: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
  hr: { height: StyleSheet.hairlineWidth, marginBottom: 6 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 7 },
  fold: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  prev: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  send: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
