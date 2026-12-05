import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { formatNumber } from '../../i18n';
import { getTranslationUsage, TranslationUsage } from '../../api/translate';
import { usePrefs } from '../../prefs';
import { useT } from '../../i18n';
import { useTheme } from '../../theme';
import { Group, Icon } from '../../ui';
import { langOf, TranslateLanguagePage } from '../chat/translate/TranslateLanguagePage';
import { getMe, MyProfile, updateMe } from './meApi';
import { SwitchRow } from './NotificationsScreen';
import { SettingsPage } from './SettingsPage';

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { key: T; text: string }[]; onChange: (v: T) => void }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  return (
    <View style={[styles.row, { padding: spacing.lg }]}>
      <Text style={{ color: colors.text, fontSize: 17, flex: 1 }}>{label}</Text>
      <View style={[styles.seg, { backgroundColor: colors.chipBg }]}>
        {options.map((o) => (
          <Pressable
            key={o.key}
            accessibilityRole="radio"
            accessibilityLabel={t('me.translation.segmentLabel', { label, option: o.text })}
            accessibilityState={{ checked: value === o.key }}
            onPress={() => onChange(o.key)}
            style={[styles.segItem, value === o.key ? { backgroundColor: colors.surface } : null]}
          >
            <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '600' }}>{o.text}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function TranslationScreen({ api, onBack }: { api: ApiClient; onBack: () => void }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const { prefs, update } = usePrefs();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [usage, setUsage] = useState<TranslationUsage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const latest = useRef<MyProfile | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    getMe(api).then(
      (p) => {
        latest.current = p;
        setMe(p);
      },
      () => setError(t('me.translation.loadFailed')),
    );
    getTranslationUsage(api).then(setUsage, () => {});
  }, [api]);

  // Saves run one after another on the latest profile, so quick taps do not overwrite each other.
  function save(patch: { translateTo?: string; autoTranslate?: boolean }) {
    if (!latest.current) return;
    setError(null);
    latest.current = { ...latest.current, ...patch };
    setMe(latest.current);
    queue.current = queue.current.then(async () => {
      try {
        const cur = latest.current as MyProfile;
        await updateMe(api, cur, { appLanguage: cur.appLanguage ?? undefined, translateTo: cur.translateTo ?? undefined, autoTranslate: cur.autoTranslate ?? undefined });
      } catch {
        setError(t('me.common.saveFailed'));
      }
    });
  }

  const mine = me?.translateTo || me?.nativeLang || 'en';
  if (picking) {
    return (
      <View style={{ flex: 1 }}>
        <TranslateLanguagePage
          title={t('me.translation.myLanguage')}
          selected={mine}
          mine={me?.nativeLang ?? null}
          theirs={null}
          allSwitch={false}
          onPick={(code) => {
            save({ translateTo: code });
            setPicking(false);
          }}
          onBack={() => setPicking(false)}
        />
      </View>
    );
  }

  return (
    <SettingsPage title={t('me.translation.title')} onBack={onBack}>
      {error ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text> : null}
      {me ? (
        <>
          <Group>
            <Pressable accessibilityRole="button" accessibilityLabel={t('me.translation.myLanguage')} onPress={() => setPicking(true)} style={[styles.row, { padding: spacing.lg }]}>
              <Text style={{ color: colors.text, fontSize: 17, flex: 1 }}>{t('me.translation.myLanguage')}</Text>
              <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>{langOf(mine)?.english ?? mine}</Text>
              <Icon name="chevron-forward" size={14} color={colors.textMuted} />
            </Pressable>
            <Segmented
              label={t('me.translation.incoming')}
              value={me.autoTranslate === false ? 'tap' : 'auto'}
              options={[{ key: 'tap', text: t('me.translation.tap') }, { key: 'auto', text: t('me.translation.auto') }]}
              onChange={(v) => save({ autoTranslate: v === 'auto' })}
            />
            <Segmented
              label={t('me.translation.writeTo')}
              value={prefs.writeTo}
              options={[{ key: 'their', text: t('me.translation.theirLanguage') }, { key: 'ask', text: t('me.translation.askEachTime') }]}
              onChange={(v) => update({ writeTo: v })}
            />
            <SwitchRow label={t('me.translation.showYouWrote')} value={prefs.showYouWrote} onChange={(v) => update({ showYouWrote: v })} />
          </Group>
          {usage ? (
            <Text testID="translation-usage" style={{ color: colors.textMuted, fontSize: 13 }}>
              {t('me.translation.usage', { used: formatNumber(usage.usedToday), limit: formatNumber(usage.limit) })}
            </Text>
          ) : null}
        </>
      ) : null}
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  seg: { flexDirection: 'row', borderRadius: 9, padding: 2 },
  segItem: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 7 },
});
