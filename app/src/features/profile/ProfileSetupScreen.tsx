import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { useTheme } from '../../theme';
import { Avatar, Button, Chip, Icon, TextField } from '../../ui';
import { INTERESTS, LANGUAGES } from './languages';
import { MyProfile } from '../me/meApi';
import { saveMyProfile } from './profileApi';

interface Props {
  api: ApiClient;
  onDone: () => void;
  initial?: MyProfile;
  initialStep?: 1 | 2;
}

function toggle(list: string[], item: string) {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export function ProfileSetupScreen({ api, onDone, initial, initialStep = 1 }: Props) {
  const { colors, spacing, typography } = useTheme();
  const [step, setStep] = useState<1 | 2>(initialStep);
  const [displayName, setDisplayName] = useState(initial?.displayName ?? '');
  const [country, setCountry] = useState(initial?.country ?? '');
  const [nativeLang, setNativeLang] = useState(initial?.nativeLang ?? '');
  const [learningLangs, setLearningLangs] = useState<string[]>(initial?.learningLangs ?? []);
  const [interests, setInterests] = useState<string[]>(initial?.interests ?? []);
  const [intro, setIntro] = useState(initial?.intro ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function finish() {
    setError(null);
    setBusy(true);
    try {
      await saveMyProfile(api, { displayName: displayName.trim(), country: country.trim(), nativeLang, learningLangs, interests, intro: intro.trim() });
      onDone();
    } catch {
      setError('Could not save your profile. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const heading = (text: string) => (
    <Text style={{ color: colors.text, fontSize: 30, fontWeight: '700' }}>{text}</Text>
  );
  const label = (text: string) => (
    <Text style={{ color: colors.textMuted, fontSize: typography.small.fontSize, marginBottom: spacing.sm }}>{text}</Text>
  );
  const bar = (stepLabel: string, back?: () => void) => (
    <View style={styles.bar}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" disabled={!back || busy} onPress={back} style={styles.side}>
        {back ? <Icon name="chevron-back" size={20} /> : null}
      </Pressable>
      <Text style={{ color: colors.textMuted, fontSize: 13 }}>{stepLabel}</Text>
      <View style={styles.side} />
    </View>
  );
  const picker = (items: { key: string; name: string }[], selected: string[], onPick: (k: string) => void, kind: 'speak' | 'learning' | 'on') => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
      {items.map((i) => (
        <Pressable
          key={i.key}
          accessibilityRole="button"
          accessibilityLabel={i.name}
          accessibilityState={{ selected: selected.includes(i.key) }}
          onPress={() => onPick(i.key)}
        >
          <Chip label={i.name} kind={selected.includes(i.key) ? kind : 'plain'} />
        </Pressable>
      ))}
    </View>
  );
  const langItems = LANGUAGES.map((l) => ({ key: l.code, name: l.name }));
  const initials = displayName.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.surface }} contentContainerStyle={{ padding: spacing.xl, paddingTop: spacing.xl + spacing.lg, gap: spacing.lg }}>
      {step === 1 ? (
        <>
          {bar('Step 1 of 2')}
          {heading('Create profile')}
          <View style={{ alignItems: 'center' }}>
            <Avatar size={84} initials={initials || '?'} />
            <Text style={{ color: colors.textMuted, fontSize: 13, marginTop: spacing.sm }}>Picture made from your initials</Text>
          </View>
          <View style={{ gap: spacing.md }}>
            <TextField label="Display name" value={displayName} onChangeText={setDisplayName} />
            <TextField label="Country" value={country} onChangeText={setCountry} />
          </View>
          <Button title="Continue" disabled={!displayName.trim()} onPress={() => setStep(2)} />
        </>
      ) : (
        <>
          {bar('Step 2 of 2', () => setStep(1))}
          {heading('Languages')}
          <View>
            {label('I SPEAK')}
            {picker(langItems, nativeLang ? [nativeLang] : [], setNativeLang, 'speak')}
          </View>
          <View>
            {label('I WANT TO LEARN')}
            {picker(langItems.filter((l) => l.key !== nativeLang), learningLangs, (k) => setLearningLangs(toggle(learningLangs, k)), 'learning')}
          </View>
          <View>
            {label('INTERESTS')}
            {picker(INTERESTS.map((i) => ({ key: i, name: i })), interests, (k) => setInterests(toggle(interests, k)), 'on')}
          </View>
          <View>
            {label('ABOUT ME')}
            <TextInput
              accessibilityLabel="Intro"
              placeholder="Say something about you…"
              placeholderTextColor={colors.textMuted}
              value={intro}
              onChangeText={setIntro}
              multiline
              maxLength={300}
              style={{ color: colors.text, backgroundColor: colors.fill, borderRadius: 12, padding: spacing.md, minHeight: 70, fontSize: 15, textAlignVertical: 'top' }}
            />
          </View>
          {error ? (
            <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: typography.small.fontSize }}>
              {error}
            </Text>
          ) : null}
          <Button title="Done" disabled={busy || !nativeLang} onPress={finish} />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  side: { width: 32, height: 32, justifyContent: 'center' },
});
