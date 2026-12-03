import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { getTranslationUsage, TranslationUsage } from '../../api/translate';
import { useTheme } from '../../theme';
import { Chip, Group, Icon } from '../../ui';
import { LANGUAGES } from '../profile/languages';
import { getMe, MyProfile, updateMe } from './meApi';
import { SwitchRow } from './NotificationsScreen';
import { SettingsPage } from './SettingsPage';

const APP_LANGUAGES = ['en', 'ta', 'hi', 'es'];
const name = (code: string) => LANGUAGES.find((l) => l.code === code)?.name ?? code;

export function LanguagesScreen({ api, onBack }: { api: ApiClient; onBack: () => void }) {
  const { colors, spacing } = useTheme();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState<TranslationUsage | null>(null);

  useEffect(() => {
    getMe(api).then(setMe, () => setError('Could not load your languages.'));
    getTranslationUsage(api).then(setUsage, () => {});
  }, [api]);

  // Saves run one after another on the latest profile, so quick taps do not overwrite each other.
  const latest = useRef<MyProfile | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const version = useRef(0);
  if (latest.current === null) latest.current = me;

  function save(patch: Parameters<typeof updateMe>[2]) {
    if (!latest.current) return;
    setError(null);
    latest.current = { ...latest.current, ...patch } as MyProfile;
    const v = ++version.current;
    setMe(latest.current);
    queue.current = queue.current.then(async () => {
      try {
        const cur = latest.current as MyProfile;
        const saved = await updateMe(api, cur, {
          appLanguage: cur.appLanguage ?? undefined,
          translateTo: cur.translateTo ?? undefined,
          autoTranslate: cur.autoTranslate ?? undefined,
        });
        // A newer tap is still waiting: keep its change instead of the older server copy.
        if (v === version.current) {
          latest.current = saved;
          setMe(saved);
        }
      } catch {
        setError('Could not save. Please try again.');
      }
    });
  }

  const heading = (t: string) => <Text style={{ color: colors.textMuted, fontSize: 13, textTransform: 'uppercase', marginLeft: spacing.sm }}>{t}</Text>;
  const chips = (label: string, selected: (c: string) => boolean, kind: 'speak' | 'learning', onPick: (c: string) => void, skip?: string) => (
    <View style={styles.chips}>
      {LANGUAGES.filter((l) => l.code !== skip).map((l) => (
        <Pressable key={l.code} accessibilityRole="button" accessibilityLabel={`${label} ${l.name}`} accessibilityState={{ selected: selected(l.code) }} onPress={() => onPick(l.code)}>
          <Chip label={l.name} kind={selected(l.code) ? kind : 'plain'} />
        </Pressable>
      ))}
    </View>
  );

  const appLang = me?.appLanguage ?? 'en';
  const translateTo = me?.translateTo || me?.nativeLang || 'en';
  const learning = me?.learningLangs ?? [];

  return (
    <SettingsPage title="Languages" onBack={onBack}>
      {error ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text> : null}
      {me ? (
        <>
          {heading('App language')}
          <Group>
            {APP_LANGUAGES.map((c) => (
              <Pressable key={c} accessibilityRole="radio" accessibilityLabel={`App language ${name(c)}`} accessibilityState={{ checked: appLang === c }} onPress={() => save({ appLanguage: c })} style={[styles.row, { padding: spacing.lg }]}>
                <Text style={{ color: colors.text, fontSize: 17, flex: 1 }}>{name(c)}</Text>
                {appLang === c ? <Icon name="checkmark" size={18} color={colors.text} /> : null}
              </Pressable>
            ))}
          </Group>
          <Text style={{ color: colors.textMuted, fontSize: 13 }}>Only English is available for now. Your choice is saved.</Text>
          {heading('I speak')}
          {chips('Speak', (c) => me.nativeLang === c, 'speak', (c) => save({ nativeLang: c, learningLangs: learning.filter((l) => l !== c) }))}
          {heading("I'm learning")}
          {chips('Learn', (c) => learning.includes(c), 'learning', (c) => save({ learningLangs: learning.includes(c) ? learning.filter((l) => l !== c) : [...learning, c] }), me.nativeLang ?? undefined)}
          {heading('Translate messages into')}
          {chips('Translate into', (c) => translateTo === c, 'speak', (c) => save({ translateTo: c }))}
          <Group>
            <SwitchRow label="Auto-translate" value={me.autoTranslate !== false} onChange={(v) => save({ autoTranslate: v })} />
          </Group>
          {usage ? <Text style={{ color: colors.textMuted, fontSize: 13 }}>Translated today: {usage.usedToday} of {usage.limit}</Text> : null}
        </>
      ) : null}
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
