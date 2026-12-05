import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { LANGUAGES } from '../../../data/languages';
import { useT } from '../../../i18n';
import { useTheme } from '../../../theme';
import { Icon, SearchField } from '../../../ui';

export const langOf = (code: string | null | undefined) => LANGUAGES.find((l) => l.code === (code ?? '').toLowerCase());
export const chipCode = (code: string | null | undefined) => (code ?? '').slice(0, 3).toUpperCase();

interface Props {
  title?: string;
  selected: string | null;
  mine: string | null;
  theirs: string | null;
  /** Shows the "Use for all my chats" switch. */
  allSwitch?: boolean;
  allLabel?: string;
  onPick: (code: string, useForAll: boolean) => void;
  onBack: () => void;
}

export function TranslateLanguagePage({ title, selected, mine, theirs, allSwitch = true, allLabel, onPick, onBack }: Props) {
  const t = useT();
  const titleText = title ?? t('chat.langPage.title');
  const allText = allLabel ?? t('chat.langPage.useForAll');
  const { colors, spacing } = useTheme();
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  const suggested = useMemo(() => {
    const out: { code: string; tag: string }[] = [];
    if (mine && langOf(mine)) out.push({ code: langOf(mine)!.code, tag: t('chat.langPage.myLanguage') });
    if (theirs && langOf(theirs) && langOf(theirs)!.code !== langOf(mine)?.code) out.push({ code: langOf(theirs)!.code, tag: t('chat.langPage.theirLanguage') });
    return out;
  }, [mine, theirs, t]);
  const text = q.trim().toLowerCase();
  const shown = useMemo(
    () => (text ? LANGUAGES.filter((l) => `${l.native} ${l.english} ${l.code}`.toLowerCase().includes(text)) : LANGUAGES),
    [text],
  );
  const row = (code: string, tag?: string) => {
    const l = langOf(code);
    if (!l) return null;
    const on = langOf(selected)?.code === l.code;
    const sub = [l.native === l.english ? '' : l.english, tag ?? ''].filter(Boolean).join(' · ');
    return (
      <Pressable
        key={`${tag ?? 'all'}-${l.code}`}
        accessibilityRole="button"
        accessibilityLabel={tag ? t('chat.langPage.rowTagged', { tag, language: l.english }) : l.english}
        accessibilityState={{ selected: on }}
        onPress={() => onPick(l.code, all)}
        style={[styles.row, { paddingHorizontal: spacing.lg, borderBottomColor: colors.glassBorder }]}
      >
        <Text style={{ color: colors.text, fontSize: 16, flex: 1, textAlign: 'left', writingDirection: 'ltr' }}>
          {l.native}
          {sub ? <Text style={{ color: colors.textMuted, fontSize: 12 }}>{`  ${sub}`}</Text> : null}
        </Text>
        {on ? <Icon name="checkmark" size={18} color={colors.translate} /> : null}
      </Pressable>
    );
  };
  const heading = (h: string) => <Text style={[styles.h2, { color: colors.textMuted, paddingHorizontal: spacing.lg }]}>{h}</Text>;
  return (
    <View testID="translate-language-page" style={[StyleSheet.absoluteFill, styles.page, { backgroundColor: colors.surface }]}>
      <View style={[styles.header, { padding: spacing.md }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('chat.back')} onPress={onBack} hitSlop={8} style={styles.side}>
          <Icon name="chevron-back" size={22} />
        </Pressable>
        <Text style={{ color: colors.text, fontSize: 17, fontWeight: '600' }}>{titleText}</Text>
        <View style={styles.side} />
      </View>
      <View style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.sm }}>
        <SearchField label={t('chat.langPage.search')} placeholder={t('chat.langPage.search')} value={q} onChangeText={setQ} autoCapitalize="none" autoCorrect={false} />
      </View>
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
        {!text && suggested.length > 0 ? (
          <>
            {heading(t('chat.langPage.suggested'))}
            {suggested.map((s) => row(s.code, s.tag))}
          </>
        ) : null}
        {heading(t('chat.langPage.all'))}
        {shown.map((l) => row(l.code))}
        {shown.length === 0 ? <Text style={{ color: colors.textMuted, margin: spacing.lg }}>{t('chat.langPage.noMatch')}</Text> : null}
      </ScrollView>
      {allSwitch ? (
        <View style={[styles.switchRow, { borderTopColor: colors.glassBorder, padding: spacing.lg }]}>
          <Text style={{ color: colors.text, fontSize: 16, flex: 1 }}>{allText}</Text>
          <Switch
            accessibilityLabel={allText}
            value={all}
            onValueChange={setAll}
            trackColor={{ false: colors.fill, true: colors.onlineDot }}
            thumbColor="#FFFFFF"
            {...({ activeThumbColor: '#FFFFFF' } as object)}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { zIndex: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  side: { width: 32, height: 32, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  h2: { fontSize: 11, fontWeight: '700', letterSpacing: 0.4, paddingTop: 12, paddingBottom: 4 },
  switchRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, paddingBottom: 30 },
});
