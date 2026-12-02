import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { useTheme } from '../../theme';
import { Button, Chip, TextField } from '../../ui';
import { INTERESTS, LANGUAGES } from './languages';
import { saveMyProfile } from './profileApi';

interface Props {
  api: ApiClient;
  onDone: () => void;
}

function toggle(list: string[], item: string) {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export function ProfileSetupScreen({ api, onDone }: Props) {
  const { colors, spacing, typography } = useTheme();
  const [step, setStep] = useState<1 | 2>(1);
  const [displayName, setDisplayName] = useState('');
  const [country, setCountry] = useState('');
  const [nativeLang, setNativeLang] = useState('');
  const [learningLangs, setLearningLangs] = useState<string[]>([]);
  const [interests, setInterests] = useState<string[]>([]);
  const [intro, setIntro] = useState('');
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
    <Text style={{ color: colors.text, fontSize: 30, fontWeight: '700', marginBottom: spacing.sm }}>{text}</Text>
  );
  const label = (text: string) => (
    <Text style={{ color: colors.textMuted, fontSize: typography.small.fontSize }}>{text}</Text>
  );
  const picker = (items: { key: string; name: string }[], selected: string[], onPick: (k: string) => void, kind: 'speak' | 'learning' | 'plain') => (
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

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.surface }} contentContainerStyle={{ padding: spacing.xl, gap: spacing.lg }}>
      {step === 1 ? (
        <>
          {heading('About you')}
          {label('Step 1 of 2')}
          <TextField label="Display name" value={displayName} onChangeText={setDisplayName} />
          <TextField label="Country" value={country} onChangeText={setCountry} />
          <Button title="Next" disabled={!displayName.trim()} onPress={() => setStep(2)} />
        </>
      ) : (
        <>
          {heading('Languages and interests')}
          {label('Step 2 of 2')}
          {label('I speak')}
          {picker(langItems, nativeLang ? [nativeLang] : [], setNativeLang, 'speak')}
          {label('I am learning')}
          {picker(langItems.filter((l) => l.key !== nativeLang), learningLangs, (k) => setLearningLangs(toggle(learningLangs, k)), 'learning')}
          {label('Interests')}
          {picker(INTERESTS.map((i) => ({ key: i, name: i })), interests, (k) => setInterests(toggle(interests, k)), 'plain')}
          <TextField label="Intro" value={intro} onChangeText={setIntro} multiline maxLength={300} />
          {error ? (
            <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: typography.small.fontSize }}>
              {error}
            </Text>
          ) : null}
          <Button title="Finish" disabled={busy || !nativeLang} onPress={finish} />
          <Button title="Back" variant="glass" disabled={busy} onPress={() => setStep(1)} />
        </>
      )}
    </ScrollView>
  );
}
