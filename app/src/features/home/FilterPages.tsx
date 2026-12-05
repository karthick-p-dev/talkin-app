import { ReactNode, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { COUNTRIES } from '../../data/countries';
import { regionName } from '../../i18n/region';
import { LANGUAGES } from '../../data/languages';
import { useTheme } from '../../theme';
import { Cell, Group, Icon, SearchField } from '../../ui';
import { PickerSheet } from '../profile/PickerSheet';
import { flagOf } from '../profile/flag';
import { t, useT } from '../../i18n';

export interface HomeFilters {
  gender: 'all' | 'female' | 'male' | 'other';
  lang: string;
  country: string;
  recent: boolean;
}

export const NO_FILTERS: HomeFilters = { gender: 'all', lang: '', country: '', recent: false };

function Page({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  return (
    <View testID="filter-page" style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={[styles.header, { padding: spacing.md }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={onBack} style={[styles.round, { backgroundColor: colors.chipBg }]}>
          <Icon name="chevron-back" size={18} />
        </Pressable>
        <Text style={{ color: colors.text, fontSize: 17, fontWeight: '600' }}>{title}</Text>
        <View style={styles.round} />
      </View>
      {children}
    </View>
  );
}

export const GENDER_OPTIONS: { key: HomeFilters['gender']; labelKey: string; symbol: string }[] = [
  { key: 'all', labelKey: 'home.gender.any', symbol: '⚥' },
  { key: 'female', labelKey: 'home.gender.female', symbol: '♀' },
  { key: 'male', labelKey: 'home.gender.male', symbol: '♂' },
  { key: 'other', labelKey: 'home.gender.other', symbol: '⚧' },
];

export const genderText = (g: HomeFilters['gender']) => {
  const o = GENDER_OPTIONS.find((x) => x.key === g) ?? GENDER_OPTIONS[0];
  return `${o.symbol} ${t(o.labelKey)}`;
};

export function GenderSheet({ selected, onPick, onBack }: { selected: HomeFilters['gender']; onPick: (g: HomeFilters['gender']) => void; onBack: () => void }) {
  const t = useT();
  return <PickerSheet title={t('home.gender.title')} items={GENDER_OPTIONS.map((o) => ({ key: o.key, label: t(o.labelKey), prefix: o.symbol }))} selected={selected} onPick={(k) => onPick(k as HomeFilters['gender'])} onClose={onBack} />;
}

interface FilterProps {
  value: HomeFilters;
  onChange: (f: HomeFilters) => void;
  onBack: () => void;
  onApply: () => void;
  onReset: () => void;
  onPickGender: () => void;
  onPickLanguage: () => void;
  onPickCountry: () => void;
}

export function FilterPage({ value, onChange, onBack, onApply, onReset, onPickGender, onPickLanguage, onPickCountry }: FilterProps) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const lang = LANGUAGES.find((l) => l.code === value.lang);
  const country = COUNTRIES.find((c) => c.code === value.country);
  return (
    <Page title={t('home.filters')} onBack={onBack}>
      <View style={{ padding: spacing.md, gap: spacing.md }}>
        <Group>
          <Cell label={t('home.gender.title')} value={genderText(value.gender)} chevron onPress={onPickGender} />
          <Cell label={t('home.language')} value={lang ? lang.english : t('home.any')} chevron onPress={onPickLanguage} />
          <Cell label={t('home.country')} value={country ? regionName(country.code, country.english) : t('home.any')} chevron onPress={onPickCountry} />
          <View style={[styles.toggle, { padding: spacing.lg }]}>
            <Text style={{ color: colors.text, fontSize: 17 }}>{t('home.recentOnly')}</Text>
            <Switch accessibilityLabel={t('home.recentOnly')} value={value.recent} onValueChange={(v) => onChange({ ...value, recent: v })} trackColor={{ false: colors.fill, true: colors.onlineDot }} thumbColor="#FFFFFF" {...({ activeThumbColor: '#FFFFFF' } as object)} />
          </View>
        </Group>
        <Pressable accessibilityRole="button" accessibilityLabel={t('home.showPeople')} onPress={onApply} style={[styles.show, { backgroundColor: colors.accent }]}>
          <Text style={{ color: colors.onAccent, fontWeight: '700', fontSize: 15 }}>{t('home.showPeople')}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('home.reset')} onPress={onReset} style={styles.reset}>
          <Text style={{ color: colors.textMuted, fontWeight: '600', fontSize: 15 }}>{t('home.reset')}</Text>
        </Pressable>
      </View>
    </Page>
  );
}

interface Row {
  key: string;
  primary: string;
  secondary?: string;
  leading?: string;
  trailing?: string;
}

function PickerPage({ title, searchLabel, anyLabel, rows, selected, onPick, onBack }: {
  title: string;
  searchLabel: string;
  anyLabel: string;
  rows: (Row & { search: string })[];
  selected: string;
  onPick: (key: string) => void;
  onBack: () => void;
}) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return term ? rows.filter((r) => r.search.includes(term)) : rows;
  }, [q, rows]);
  const renderRow = (r: Row) => (
    <Pressable key={r.key} accessibilityRole="button" accessibilityLabel={r.primary} accessibilityState={{ selected: selected === r.key }} onPress={() => onPick(r.key)} style={[styles.row, { paddingHorizontal: spacing.md, borderBottomColor: colors.glassBorder }]}>
      {r.leading ? <Text style={{ fontSize: 22, width: 30 }}>{r.leading}</Text> : null}
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '500', textAlign: 'left', writingDirection: 'ltr' }}>{r.primary}</Text>
        {r.secondary ? <Text style={{ color: colors.textMuted, fontSize: 12, textAlign: 'left', writingDirection: 'ltr' }}>{r.secondary}</Text> : null}
      </View>
      {r.trailing ? <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '700' }}>{r.trailing}</Text> : null}
      {selected === r.key ? <Icon name="checkmark" size={18} /> : null}
    </Pressable>
  );
  return (
    <Page title={title} onBack={onBack}>
      <View style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.sm }}>
        <SearchField label={searchLabel} placeholder={t('common.search')} value={q} onChangeText={setQ} autoCapitalize="none" autoCorrect={false} />
      </View>
      <FlatList
        data={shown}
        keyExtractor={(r) => r.key}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={q.trim() ? null : renderRow({ key: '', primary: anyLabel })}
        renderItem={({ item }) => renderRow(item)}
        ListEmptyComponent={<Text style={{ color: colors.textMuted, margin: spacing.md }}>{t('home.noMatch')}</Text>}
      />
    </Page>
  );
}

const LANG_ROWS = LANGUAGES.map((l) => ({
  key: l.code,
  primary: l.native,
  secondary: l.native === l.english ? undefined : l.english,
  trailing: l.code.toUpperCase(),
  search: `${l.native} ${l.english} ${l.code}`.toLowerCase(),
}));

const countryRows = () =>
  COUNTRIES.map((c) => {
    const shown = regionName(c.code, c.english);
    return {
      key: c.code,
      primary: shown,
      secondary: c.native === shown ? undefined : c.native,
      leading: flagOf(c.code),
      search: `${c.native} ${c.english} ${shown} ${c.code}`.toLowerCase(),
    };
  });

export function LanguagePage({ selected, onPick, onBack }: { selected: string; onPick: (code: string) => void; onBack: () => void }) {
  const t = useT();
  return <PickerPage title={t('home.language')} searchLabel={t('home.searchLanguages')} anyLabel={t('home.anyLanguage')} rows={LANG_ROWS} selected={selected} onPick={onPick} onBack={onBack} />;
}

export function CountryPage({ selected, onPick, onBack }: { selected: string; onPick: (code: string) => void; onBack: () => void }) {
  const t = useT();
  return <PickerPage title={t('home.country')} searchLabel={t('home.searchCountries')} anyLabel={t('home.anyCountry')} rows={countryRows()} selected={selected} onPick={onPick} onBack={onBack} />;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  toggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  show: { height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  reset: { alignItems: 'center', paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
});
