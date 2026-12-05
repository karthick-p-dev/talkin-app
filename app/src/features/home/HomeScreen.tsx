import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { DISCOVER_PAGE_SIZE, discoverPeople, newDiscoverSeed, openChatWith, Person } from '../../api/people';
import { countryName } from '../../data/countries';
import { usePresence } from '../../realtime/presence';
import { useTheme } from '../../theme';
import { Icon } from '../../ui';
import { CountryPage, FilterPage, GenderSheet, genderText, HomeFilters, LanguagePage, NO_FILTERS } from './FilterPages';
import { nameOf, PersonCard } from './PersonCard';
import { useT } from '../../i18n';

interface Props {
  api: ApiClient;
  onOpenChat?: (conversationId: number, name: string, userId: number) => void;
  onOpenProfile?: (id: number) => void;
  onFullScreen?: (full: boolean) => void;
}

type Page = 'home' | 'filter' | 'gender' | 'language' | 'country';

export function HomeScreen({ api, onOpenChat, onOpenProfile, onFullScreen }: Props) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const [page, setPage] = useState<Page>('home');
  const [applied, setApplied] = useState<HomeFilters>(NO_FILTERS);
  const [draft, setDraft] = useState<HomeFilters>(NO_FILTERS);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [seed, setSeed] = useState(newDiscoverSeed);
  const [refreshing, setRefreshing] = useState(false);
  const next = useRef(0);
  const busy = useRef(false);
  const run = useRef(0);

  useEffect(() => {
    onFullScreen?.(page !== 'home');
  }, [page, onFullScreen]);

  useEffect(() => () => onFullScreen?.(false), [onFullScreen]);

  const fetchPage = useCallback(
    (f: HomeFilters, s: number, n: number, id: number) => {
      busy.current = true;
      discoverPeople(api, { gender: f.gender === 'all' ? undefined : f.gender, lang: f.lang, country: f.country, recentActive: f.recent, seed: s }, n).then(
        (l) => {
          if (id !== run.current) return;
          setRefreshing(false);
          const rows = Array.isArray(l) ? l.filter((x) => x && x.username) : [];
          setPeople((cur) => (n === 0 ? rows : [...(cur ?? []), ...rows.filter((r) => !(cur ?? []).some((c) => c.id === r.id))]));
          setMore(Array.isArray(l) && l.length >= DISCOVER_PAGE_SIZE);
          next.current = n + 1;
          busy.current = false;
        },
        () => {
          if (id !== run.current) return;
          setRefreshing(false);
          setFailed(true);
          busy.current = false;
        },
      );
    },
    [api],
  );

  useEffect(() => {
    run.current += 1;
    setPeople(null);
    setFailed(false);
    setMore(false);
    next.current = 0;
    fetchPage(applied, seed, 0, run.current);
  }, [applied, seed, fetchPage]);

  const loadMore = () => {
    if (!more || busy.current || people === null) return;
    fetchPage(applied, seed, next.current, run.current);
  };

  // Pull down: a new seed gives a new mix of people, from the top.
  const refresh = () => {
    setRefreshing(true);
    setSeed(newDiscoverSeed());
  };

  const isOnline = usePresence(api, (people ?? []).map((p) => p.id));

  async function sayHi(p: Person) {
    setActionError(null);
    try {
      const chat = await openChatWith(api, p.id);
      onOpenChat?.(chat.id, nameOf(p), p.id);
    } catch {
      setActionError(t('home.openChatFailed'));
    }
  }

  const chips: { key: string; label: string; clear: Partial<HomeFilters> }[] = [];
  if (applied.gender !== 'all') chips.push({ key: 'gender', label: genderText(applied.gender), clear: { gender: 'all' } });
  if (applied.lang) chips.push({ key: 'lang', label: applied.lang.toUpperCase(), clear: { lang: '' } });
  if (applied.country) chips.push({ key: 'country', label: countryName(applied.country) || applied.country, clear: { country: '' } });
  if (applied.recent) chips.push({ key: 'recent', label: t('home.recentActive'), clear: { recent: false } });

  const openFilter = () => {
    setDraft(applied);
    setPage('filter');
  };

  if (page === 'filter') {
    return (
      <FilterPage
        value={draft}
        onChange={setDraft}
        onBack={() => setPage('home')}
        onApply={() => {
          setApplied(draft);
          setPage('home');
        }}
        onReset={() => setDraft(NO_FILTERS)}
        onPickGender={() => setPage('gender')}
        onPickLanguage={() => setPage('language')}
        onPickCountry={() => setPage('country')}
      />
    );
  }
  if (page === 'gender') {
    return (
      <GenderSheet
        selected={draft.gender}
        onBack={() => setPage('filter')}
        onPick={(gender) => {
          setDraft((d) => ({ ...d, gender }));
          setPage('filter');
        }}
      />
    );
  }
  if (page === 'language') {
    return (
      <LanguagePage
        selected={draft.lang}
        onBack={() => setPage('filter')}
        onPick={(lang) => {
          setDraft((d) => ({ ...d, lang }));
          setPage('filter');
        }}
      />
    );
  }
  if (page === 'country') {
    return (
      <CountryPage
        selected={draft.country}
        onBack={() => setPage('filter')}
        onPick={(country) => {
          setDraft((d) => ({ ...d, country }));
          setPage('filter');
        }}
      />
    );
  }

  const header = (
    <View>
      <View style={[styles.bar, { margin: spacing.md }]}>
        <Text style={[styles.title, { color: colors.text }]}>{t('home.title')}</Text>
        <View style={styles.icons}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('home.filters')} onPress={openFilter} style={[styles.round, { backgroundColor: colors.chipBg }]}>
            <Icon name="filter-outline" size={18} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('home.notifications')} style={[styles.round, { backgroundColor: colors.chipBg }]}>
            <Icon name="notifications-outline" size={18} />
          </Pressable>
        </View>
      </View>
      {chips.length > 0 ? (
        <View testID="filter-chips" style={[styles.chips, { paddingHorizontal: spacing.md, paddingBottom: spacing.sm }]}>
          {chips.map((c) => (
            <Pressable key={c.key} accessibilityRole="button" accessibilityLabel={t('home.remove', { label: c.label })} onPress={() => setApplied((a) => ({ ...a, ...c.clear }))} style={[styles.chip, { backgroundColor: colors.chipBg }]}>
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>{c.label}</Text>
              <Icon name="close" size={12} color={colors.textMuted} />
            </Pressable>
          ))}
        </View>
      ) : null}
      {failed ? <Text style={{ color: colors.danger, margin: spacing.md }}>{t('home.loadFailed')}</Text> : null}
      {actionError ? <Text style={{ color: colors.danger, margin: spacing.md }}>{actionError}</Text> : null}
      {people && people.length === 0 ? (
        <Text style={{ color: colors.textMuted, margin: spacing.md }}>
          {chips.length > 0 ? t('home.noMatchFilters') : t('home.noPeople')}
        </Text>
      ) : null}
    </View>
  );

  return (
    <FlatList
      testID="people-list"
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={{ paddingBottom: 100 }}
      data={people ?? []}
      keyExtractor={(p) => String(p.id)}
      ListHeaderComponent={header}
      renderItem={({ item }) => (
        <PersonCard api={api} person={item} online={item.online === true || isOnline(item.id)} onOpenProfile={() => onOpenProfile?.(item.id)} onHi={() => sayHi(item)} />
      )}
      onEndReached={loadMore}
      onEndReachedThreshold={0.5}
      refreshControl={<RefreshControl testID="home-refresh" refreshing={refreshing} onRefresh={refresh} tintColor={colors.textMuted} colors={[colors.accent]} />}
    />
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 30, fontWeight: '700' },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  icons: { flexDirection: 'row', gap: 8 },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999 },
});
