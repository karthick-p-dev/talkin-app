import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { createRoom, errorText, setAutoAccept, JoinPolicy, SEATS, TOPIC_MAX, WATCHERS } from '../../api/rooms';
import { LANGUAGES, languageByCode } from '../../data/languages';
import { languageName } from '../../i18n/region';
import { useT } from '../../i18n';
import { useTheme } from '../../theme';
import { Icon } from '../../ui';
import { getMyProfile } from '../profile/profileApi';
import { PickerSheet } from '../profile/PickerSheet';

const WHO: [JoinPolicy, string][] = [
  ['EVERYONE', 'rooms.policy.everyone'],
  ['FOLLOWING', 'rooms.new.policyFollowing'],
  ['INVITE', 'rooms.policy.invite'],
];

const nameOfLang = (code: string) => languageName(code, languageByCode(code)?.english ?? code.toUpperCase());

// Design screen 2, chat-only: topic, language, who can join.
export function NewRoomScreen({ api, onCancel, onCreated }: { api: ApiClient; onCancel: () => void; onCreated: (id: number, topic: string) => void }) {
  const t = useT();
  const { colors, spacing } = useTheme();
  const [topic, setTopic] = useState('');
  const [lang, setLang] = useState('en');
  const [mine, setMine] = useState<string[]>(['en', 'es']);
  const [policy, setPolicy] = useState<JoinPolicy>('FOLLOWING');
  const [voice, setVoice] = useState(true);
  const [auto, setAuto] = useState(false);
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
  const openToAll = voice && policy === 'EVERYONE';

  async function start() {
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const room = await createRoom(api, topic.trim(), lang, policy, voice);
      if (voice && auto && policy !== 'EVERYONE') await setAutoAccept(api, room.id, true).catch(() => {});
      onCreated(room.id, room.topic);
    } catch (e) {
      setError(errorText(e, t('rooms.errors.start')));
      setBusy(false);
    }
  }

  if (picker) {
    return (
      <PickerSheet
        title={t('rooms.new.language')}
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
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.cancel')} onPress={onCancel} hitSlop={8} style={styles.side}>
          <Text numberOfLines={1} style={{ color: colors.text, fontSize: 14 }}>{t('common.cancel')}</Text>
        </Pressable>
        <Text numberOfLines={1} style={{ color: colors.text, fontSize: 16, fontWeight: '700', flex: 2, textAlign: 'center' }}>{t('rooms.new.title')}</Text>
        <View style={styles.side} />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xl }} keyboardShouldPersistTaps="handled">
        <Label text={t('rooms.new.topicLabel')} />
        <TextInput
          accessibilityLabel={t('rooms.new.topic')}
          placeholder={t('rooms.new.topicPlaceholder')}
          placeholderTextColor={colors.textMuted}
          value={topic}
          maxLength={TOPIC_MAX}
          onChangeText={setTopic}
          style={[styles.input, { backgroundColor: colors.fill, color: colors.text }]}
        />
        <Label text={t('rooms.new.languageLabel')} />
        <View style={styles.chips}>
          {chips.map((c) => (
            <Choice key={c} label={nameOfLang(c)} on={lang === c} onPress={() => setLang(c)} />
          ))}
          <Choice label={t('rooms.new.more')} on={false} onPress={() => setPicker(true)} />
        </View>
        <Label text={t('rooms.new.typeLabel')} />
        <View style={styles.chips}>
          <Choice label={t('rooms.new.voiceChat')} on={voice} onPress={() => setVoice(true)} />
          <Choice label={t('rooms.new.chatOnly')} on={!voice} onPress={() => setVoice(false)} />
        </View>
        <Label text={t('rooms.new.whoLabel')} />
        <View style={styles.chips}>
          {WHO.map(([k, label]) => (
            <Choice key={k} label={t(label)} on={policy === k} onPress={() => { setPolicy(k); if (k === 'EVERYONE') setAuto(false); }} />
          ))}
        </View>
        <Line left={t('rooms.new.maxPeople')} right={String(SEATS)} />
        {voice ? <Line left={t('rooms.new.canTalk')} right={t('rooms.new.upTo', { max: SEATS })} /> : null}
        {voice ? (
          <View style={[styles.line, { borderBottomColor: colors.glassBorder, alignItems: 'center' }]}>
            <Text style={{ color: openToAll ? colors.textMuted : colors.text, fontSize: 14 }}>{t('rooms.autoAccept')}</Text>
            <Switch accessibilityLabel={t('rooms.autoAccept')} value={auto && !openToAll} disabled={openToAll} onValueChange={setAuto} trackColor={{ true: colors.onlineDot }} />
          </View>
        ) : null}
        <Line left={t('rooms.new.waitingList')} right={String(WATCHERS)} />
        <Text testID="party-limit" style={{ color: colors.textMuted, fontSize: 12, marginTop: 10 }}>{t('rooms.new.limit')}</Text>
        {voice ? (
          <View testID="network-note" style={[styles.note, { backgroundColor: colors.fill }]}>
            <Icon name="lock-closed-outline" size={14} color={colors.textMuted} />
            <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 17, flex: 1 }}>
              {openToAll
                ? t('rooms.new.openNote')
                : t('rooms.new.voiceNote')}
            </Text>
          </View>
        ) : null}
        {error ? <Text accessibilityRole="alert" style={{ color: colors.danger, marginTop: spacing.md, fontSize: 13 }}>{error}</Text> : null}
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('rooms.new.start')}
        accessibilityState={{ disabled: !ready }}
        disabled={!ready}
        onPress={start}
        style={[styles.cta, { backgroundColor: colors.accent, margin: spacing.lg, marginBottom: spacing.xl + 8, opacity: ready ? 1 : 0.4 }]}
      >
        <Text style={{ color: colors.onAccent, fontWeight: '700' }}>{t('rooms.new.start')}</Text>
      </Pressable>
    </View>
  );
}

function Label({ text }: { text: string }) {
  const { colors } = useTheme();
  return <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 0.5, marginTop: 14, marginBottom: 6 }}>{text}</Text>;
}

function Choice({ label, on, onPress, disabled }: { label: string; on: boolean; onPress: () => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: on ? colors.accent : colors.fill, opacity: disabled ? 0.4 : 1 }]}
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
  side: { flex: 1, minWidth: 56 },
  input: { height: 40, borderRadius: 12, paddingHorizontal: 12, fontSize: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999 },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, marginTop: 4 },
  note: { flexDirection: 'row', gap: 8, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, marginTop: 14, alignItems: 'flex-start' },
  cta: { height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
