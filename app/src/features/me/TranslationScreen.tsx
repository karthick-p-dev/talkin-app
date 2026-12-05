import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { getTranslationUsage, TranslationUsage } from '../../api/translate';
import { usePrefs } from '../../prefs';
import { useTheme } from '../../theme';
import { Group, Icon } from '../../ui';
import { langOf, TranslateLanguagePage } from '../chat/translate/TranslateLanguagePage';
import { getMe, MyProfile, updateMe } from './meApi';
import { SwitchRow } from './NotificationsScreen';
import { SettingsPage } from './SettingsPage';

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { key: T; text: string }[]; onChange: (v: T) => void }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={[styles.row, { padding: spacing.lg }]}>
      <Text style={{ color: colors.text, fontSize: 17, flex: 1 }}>{label}</Text>
      <View style={[styles.seg, { backgroundColor: colors.chipBg }]}>
        {options.map((o) => (
          <Pressable
            key={o.key}
            accessibilityRole="radio"
            accessibilityLabel={`${label} ${o.text}`}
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
      () => setError('Could not load your settings.'),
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
        setError('Could not save. Please try again.');
      }
    });
  }

  const mine = me?.translateTo || me?.nativeLang || 'en';
  if (picking) {
    return (
      <View style={{ flex: 1 }}>
        <TranslateLanguagePage
          title="My language"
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
    <SettingsPage title="Translation" onBack={onBack}>
      {error ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text> : null}
      {me ? (
        <>
          <Group>
            <Pressable accessibilityRole="button" accessibilityLabel="My language" onPress={() => setPicking(true)} style={[styles.row, { padding: spacing.lg }]}>
              <Text style={{ color: colors.text, fontSize: 17, flex: 1 }}>My language</Text>
              <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>{langOf(mine)?.english ?? mine}</Text>
              <Icon name="chevron-forward" size={14} color={colors.textMuted} />
            </Pressable>
            <Segmented
              label="Incoming messages"
              value={me.autoTranslate === false ? 'tap' : 'auto'}
              options={[{ key: 'tap', text: 'Tap' }, { key: 'auto', text: 'Auto' }]}
              onChange={(v) => save({ autoTranslate: v === 'auto' })}
            />
            <Segmented
              label="Write to people in"
              value={prefs.writeTo}
              options={[{ key: 'their', text: 'Their language' }, { key: 'ask', text: 'Ask each time' }]}
              onChange={(v) => update({ writeTo: v })}
            />
            <SwitchRow label={'Show "You wrote"'} value={prefs.showYouWrote} onChange={(v) => update({ showYouWrote: v })} />
          </Group>
          {usage ? (
            <Text testID="translation-usage" style={{ color: colors.textMuted, fontSize: 13 }}>
              Translated today {usage.usedToday.toLocaleString('en-US')} of {usage.limit.toLocaleString('en-US')}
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
