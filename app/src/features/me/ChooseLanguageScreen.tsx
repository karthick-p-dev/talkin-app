import { useRef, useState } from 'react';
import { LayoutChangeEvent, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme';
import { Icon } from '../../ui';
import { APP_LANGUAGES, isAvailable, PSEUDO, pseudoEnabled, useT } from '../../i18n';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const LIST = pseudoEnabled() ? [...APP_LANGUAGES, { code: PSEUDO, english: 'Pseudo (dev only)', native: 'en-XA' }] : APP_LANGUAGES;
const SORTED = [...LIST].sort((a, b) => a.english.localeCompare(b.english, 'en'));

interface Props {
  current: string;
  onBack: () => void;
  onConfirm: (code: string) => void | Promise<void>;
}

export function ChooseLanguageScreen({ current, onBack, onConfirm }: Props) {
  const t = useT();
  const { colors, spacing } = useTheme();
  const [picked, setPicked] = useState(current);
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const ys = useRef<Record<string, number>>({});

  function jump(letter: string) {
    const from = LETTERS.indexOf(letter);
    const target = LETTERS.slice(from).find((l) => ys.current[l] !== undefined);
    if (target !== undefined) scroll.current?.scrollTo({ y: ys.current[target], animated: false });
  }

  async function confirm() {
    setBusy(true);
    try {
      await onConfirm(picked);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View testID="choose-language" style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={[styles.bar, { padding: spacing.lg, paddingTop: spacing.xl }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={onBack} style={styles.side}>
          <Icon name="chevron-back" size={20} />
        </Pressable>
        <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 17, fontWeight: '600', flex: 1, textAlign: 'center' }}>{t('language.choose.title')}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('language.choose.confirm')}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={confirm}
          style={[styles.confirm, { backgroundColor: colors.translate, opacity: busy ? 0.6 : 1 }]}
        >
          <Text style={{ color: '#FFFFFF', fontWeight: '600', fontSize: 14 }}>{t('language.choose.confirm')}</Text>
        </Pressable>
      </View>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 100 }}>
          {SORTED.map((l, i) => {
            const ok = isAvailable(l.code) || l.code === PSEUDO;
            const letter = l.english[0].toUpperCase();
            const first = i === 0 || SORTED[i - 1].english[0].toUpperCase() !== letter;
            const chosen = picked === l.code;
            return (
              <Pressable
                key={l.code}
                accessibilityRole="radio"
                accessibilityLabel={`${l.native} ${l.english}`}
                accessibilityState={{ checked: chosen, disabled: !ok }}
                disabled={!ok}
                onPress={() => setPicked(l.code)}
                onLayout={(e: LayoutChangeEvent) => {
                  if (first) ys.current[letter] = e.nativeEvent.layout.y;
                }}
                style={[styles.row, { paddingHorizontal: spacing.lg, borderBottomColor: colors.glassBorder, opacity: ok ? 1 : 0.55 }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: 18, textAlign: 'left', alignSelf: 'flex-start' }}>{l.native}</Text>
                  <Text style={{ color: colors.textMuted, fontSize: 13 }}>{l.english}</Text>
                </View>
                {!ok ? (
                  <View style={[styles.soon, { backgroundColor: colors.chipBg }]}>
                    <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '600' }}>{t('language.choose.soon')}</Text>
                  </View>
                ) : (
                  <View testID={chosen ? 'language-tick' : undefined} style={[styles.tick, { borderColor: chosen ? colors.translate : colors.glassBorder, backgroundColor: chosen ? colors.translate : 'transparent' }]}>
                    {chosen ? <Icon name="checkmark" size={14} color="#FFFFFF" /> : null}
                  </View>
                )}
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={styles.index} accessibilityRole="toolbar">
          {LETTERS.map((l) => (
            <Pressable key={l} accessibilityRole="button" accessibilityLabel={t('language.choose.jump', { letter: l })} onPress={() => jump(l)} hitSlop={{ left: 8, right: 8 }}>
              <Text style={{ color: colors.translate, fontSize: 11, fontWeight: '600', paddingVertical: 1, paddingHorizontal: 6 }}>{l}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  side: { width: 32, height: 32, justifyContent: 'center' },
  confirm: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  soon: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  tick: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  index: { width: 24, justifyContent: 'center', alignItems: 'center', paddingVertical: 4 },
});
