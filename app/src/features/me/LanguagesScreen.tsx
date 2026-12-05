import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { getTranslationUsage, TranslationUsage } from '../../api/translate';
import { useTheme } from '../../theme';
import { Chip, Group, Icon } from '../../ui';
import { APP_LANGUAGES, PSEUDO, setAppLanguage, useT } from '../../i18n';
import { usePrefs } from '../../prefs';
import { ChooseLanguageScreen } from './ChooseLanguageScreen';
import { LANGUAGES } from '../profile/languages';
import { languageName } from '../../i18n/region';
import { getMe, MyProfile, updateMe } from './meApi';
import { SwitchRow } from './NotificationsScreen';
import { SettingsPage } from './SettingsPage';

const nativeName = (code: string) => code === PSEUDO ? code : APP_LANGUAGES.find((l) => l.code === code)?.native ?? code;

export function LanguagesScreen({ api, onBack, onFullScreen }: { api: ApiClient; onBack: () => void; onFullScreen?: (full: boolean) => void }) {
  const t = useT();
  const { update } = usePrefs();
  const [choosing, setChoosing] = useState(false);
  // The Choose language page covers the whole screen, tab bar included.
  useEffect(() => {
    onFullScreen?.(choosing);
    return () => onFullScreen?.(false);
  }, [choosing, onFullScreen]);
  const { colors, spacing } = useTheme();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState<TranslationUsage | null>(null);

  useEffect(() => {
    getMe(api).then(setMe, () => setError(t('language.loadError')));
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
        setError(t('language.app.saveError'));
      }
    });
  }

  const heading = (text: string) => <Text style={{ color: colors.textMuted, fontSize: 13, textTransform: 'uppercase', marginLeft: spacing.sm }}>{text}</Text>;
  const chips = (label: string, selected: (c: string) => boolean, kind: 'speak' | 'learning', onPick: (c: string) => void, skip?: string) => (
    <View style={styles.chips}>
      {LANGUAGES.filter((l) => l.code !== skip).map((l) => (
        <Pressable key={l.code} accessibilityRole="button" accessibilityLabel={`${label} ${languageName(l.code, l.name)}`} accessibilityState={{ selected: selected(l.code) }} onPress={() => onPick(l.code)}>
          <Chip label={languageName(l.code, l.name)} kind={selected(l.code) ? kind : 'plain'} />
        </Pressable>
      ))}
    </View>
  );

  const appLang = me?.appLanguage ?? 'en';
  const translateTo = me?.translateTo || me?.nativeLang || 'en';
  const learning = me?.learningLangs ?? [];

  async function confirmLanguage(code: string) {
    update({ appLanguage: code });
    await setAppLanguage(code);
    if (code !== PSEUDO) save({ appLanguage: code });
    setChoosing(false);
  }

  if (choosing) return <ChooseLanguageScreen current={appLang} onBack={() => setChoosing(false)} onConfirm={confirmLanguage} />;

  return (
    <SettingsPage title={t('language.title')} onBack={onBack}>
      {error ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text> : null}
      {me ? (
        <>
          {heading(t('language.appLanguage'))}
          <Group>
            <Pressable accessibilityRole="button" accessibilityLabel={t('language.appLanguage')} onPress={() => setChoosing(true)} style={[styles.row, { padding: spacing.lg }]}>
              <Text style={{ color: colors.text, fontSize: 17, flex: 1 }}>{t('language.appLanguage')}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 15, marginRight: spacing.sm }}>{nativeName(appLang)}</Text>
              <Icon name="chevron-forward" size={16} color={colors.textMuted} />
            </Pressable>
          </Group>
          {heading(t('language.speak'))}
          {chips(t('language.chip.speak'), (c) => me.nativeLang === c, 'speak', (c) => save({ nativeLang: c, learningLangs: learning.filter((l) => l !== c) }))}
          {heading(t('language.learning'))}
          {chips(t('language.chip.learn'), (c) => learning.includes(c), 'learning', (c) => save({ learningLangs: learning.includes(c) ? learning.filter((l) => l !== c) : [...learning, c] }), me.nativeLang ?? undefined)}
          {heading(t('language.translateInto'))}
          {chips(t('language.chip.translate'), (c) => translateTo === c, 'speak', (c) => save({ translateTo: c }))}
          <Group>
            <SwitchRow label={t('language.autoTranslate')} value={me.autoTranslate !== false} onChange={(v) => save({ autoTranslate: v })} />
          </Group>
          {usage ? <Text style={{ color: colors.textMuted, fontSize: 13 }}>{t('language.usedToday', { used: usage.usedToday, limit: usage.limit })}</Text> : null}
        </>
      ) : null}
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
