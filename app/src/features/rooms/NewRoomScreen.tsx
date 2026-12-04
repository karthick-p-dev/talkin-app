import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { createRoom, errorText, JoinPolicy, SEATS, TOPIC_MAX, WATCHERS } from '../../api/rooms';
import { LANGUAGES, languageByCode } from '../../data/languages';
import { useTheme } from '../../theme';
import { getMyProfile } from '../profile/profileApi';
import { PickerSheet } from '../profile/PickerSheet';

const WHO: [JoinPolicy, string][] = [
  ['EVERYONE', 'Everyone'],
  ['FOLLOWING', 'People I follow'],
  ['INVITE', 'Invite only'],
];

const nameOfLang = (code: string) => languageByCode(code)?.english ?? code.toUpperCase();

// Design screen 2, chat-only: topic, language, who can join.
export function NewRoomScreen({ api, onCancel, onCreated }: { api: ApiClient; onCancel: () => void; onCreated: (id: number, topic: string) => void }) {
  const { colors, spacing } = useTheme();
  const [topic, setTopic] = useState('');
  const [lang, setLang] = useState('en');
  const [mine, setMine] = useState<string[]>(['en', 'es']);
  const [policy, setPolicy] = useState<JoinPolicy>('EVERYONE');
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getMyProfile(api).then(
      (p) => {
        if (!live) return;
        const codes = [...(p.learningLangs ?? []), p.nativeLang ?? ''].map((c) => c.toLowerCase()).filter(Boolean);
        const uniq = [...new Set(codes)].slice(0, 3);
        if (uniq.length) {
          setMine(uniq);
          setLang(uniq[0]);
        }
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [api]);

  const chips = mine.includes(lang) ? mine : [...mine, lang];
  const ready = topic.trim().length > 0 && !busy;

  async function start() {
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const room = await createRoom(api, topic.trim(), lang, policy);
      onCreated(room.id, room.topic);
    } catch (e) {
      setError(errorText(e, 'Could not start the room. Try again.'));
      setBusy(false);
    }
  }

  if (picker) {
    return (
      <PickerSheet
        title="Language"
        items={LANGUAGES.map((l) => ({ key: l.code, label: `${l.english} · ${l.native}` }))}
        selected={lang}
        searchable
        onPick={(k) => {
          setLang(k);
          setPicker(false);
        }}
        onClose={() => setPicker(false)}
      />
    );
  }

  return (
    <View testID="new-room" style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={[styles.bar, { paddingHorizontal: spacing.lg }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={onCancel} hitSlop={8} style={styles.side}>
          <Text style={{ color: colors.text, fontSize: 14 }}>Cancel</Text>
        </Pressable>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>New room</Text>
        <View style={styles.side} />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xl }} keyboardShouldPersistTaps="handled">
        <Label text="TOPIC" />
        <TextInput
          accessibilityLabel="Topic"
          placeholder="What do you want to talk about?"
          placeholderTextColor={colors.textMuted}
          value={topic}
          maxLength={TOPIC_MAX}
          onChangeText={setTopic}
          style={[styles.input, { backgroundColor: colors.fill, color: colors.text }]}
        />
        <Label text="LANGUAGE" />
        <View style={styles.chips}>
          {chips.map((c) => (
            <Choice key={c} label={nameOfLang(c)} on={lang === c} onPress={() => setLang(c)} />
          ))}
          <Choice label="+ More" on={false} onPress={() => setPicker(true)} />
        </View>
        <Label text="WHO CAN JOIN" />
        <View style={styles.chips}>
          {WHO.map(([k, label]) => (
            <Choice key={k} label={label} on={policy === k} onPress={() => setPolicy(k)} />
          ))}
        </View>
        <Line left="Max people" right={String(SEATS)} />
        <Line left="Waiting list" right={String(WATCHERS)} />
        {error ? <Text accessibilityRole="alert" style={{ color: colors.danger, marginTop: spacing.md, fontSize: 13 }}>{error}</Text> : null}
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Start room"
        accessibilityState={{ disabled: !ready }}
        disabled={!ready}
        onPress={start}
        style={[styles.cta, { backgroundColor: colors.accent, margin: spacing.lg, marginBottom: spacing.xl + 8, opacity: ready ? 1 : 0.4 }]}
      >
        <Text style={{ color: colors.onAccent, fontWeight: '700' }}>Start room</Text>
      </Pressable>
    </View>
  );
}

function Label({ text }: { text: string }) {
  const { colors } = useTheme();
  return <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 0.5, marginTop: 14, marginBottom: 6 }}>{text}</Text>;
}

function Choice({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: on ? colors.accent : colors.fill }]}
    >
      <Text style={{ color: on ? colors.onAccent : colors.text, fontSize: 12, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

function Line({ left, right }: { left: string; right: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.line, { borderBottomColor: colors.glassBorder }]}>
      <Text style={{ color: colors.text, fontSize: 14 }}>{left}</Text>
      <Text style={{ color: colors.text, fontSize: 14, fontWeight: '700' }}>{right}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 44, paddingBottom: 8 },
  side: { width: 56 },
  input: { height: 40, borderRadius: 12, paddingHorizontal: 12, fontSize: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999 },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, marginTop: 4 },
  cta: { height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
