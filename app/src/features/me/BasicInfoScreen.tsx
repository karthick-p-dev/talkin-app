import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { useTheme } from '../../theme';
import { Button, Icon, TextField } from '../../ui';
import { useT } from '../../i18n';
import { genderToSend, useBasicFields, yearToSend } from '../profile/basicFields';
import { saveMyProfile } from '../profile/profileApi';
import { getMe, MyProfile } from './meApi';

interface Props {
  api: ApiClient;
  onBack: () => void;
}

export function BasicInfoScreen({ api, onBack }: Props) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [basic, setBasic] = useState({ gender: '', birthYear: '', country: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getMe(api).then(
      (m) => {
        setMe(m);
        setDisplayName(m.displayName ?? '');
        setBasic({ gender: m.gender ?? '', birthYear: m.birthYear ? String(m.birthYear) : '', country: m.country ?? '' });
      },
      () => setError(t('me.loadFailed')),
    );
  }, [api]);

  const fields = useBasicFields({
    username: me?.username,
    values: basic,
    onChange: (n) => setBasic((b) => ({ ...b, ...n })),
    locks: { gender: me?.canChangeGender === false, birthYear: me?.canChangeBirthYear === false, country: me?.canChangeCountry === false },
    hints: true,
    detectedCountry: me?.detectedCountry,
    detectedRegion: me?.detectedRegion,
  });
  if (fields.sheet) return <>{fields.sheet}</>;

  async function save() {
    if (!me) return;
    setError(null);
    setBusy(true);
    try {
      await saveMyProfile(api, {
        displayName: displayName.trim(),
        country: basic.country,
        nativeLang: me.nativeLang ?? '',
        learningLangs: me.learningLangs ?? [],
        interests: me.interests ?? [],
        intro: me.intro ?? '',
        gender: genderToSend(basic.gender),
        birthYear: yearToSend(basic.birthYear),
      });
      onBack();
    } catch {
      setError(t('me.common.saveFailed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: 100, gap: spacing.lg }}>
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('me.common.back')} onPress={onBack} style={styles.side}>
          <Icon name="chevron-back" size={20} />
        </Pressable>
        <Text style={{ color: colors.text, fontSize: 17, fontWeight: '600' }}>{t('me.basic.title')}</Text>
        <View style={styles.side} />
      </View>
      {me ? (
        <>
          <TextField label={t('me.basic.displayName')} value={displayName} onChangeText={setDisplayName} />
          {fields.group}
        </>
      ) : null}
      {error ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text> : null}
      <Button title={t('me.basic.save')} disabled={busy || !me || !displayName.trim()} onPress={save} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  side: { width: 32, height: 32, justifyContent: 'center' },
});
