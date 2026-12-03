import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { ApiClient } from '../../api/client';
import { ChatMessage, getTranslation, listMessages, markRead, ReactionKind, reactToMessage, removeReaction, sendMessage } from '../../api/chats';
import { getUser, OtherProfile } from '../../api/people';
import { getMyProfile } from '../profile/profileApi';
import { LANGUAGES } from '../profile/languages';
import { useTheme } from '../../theme';
import { Avatar, Icon, MessageBubble } from '../../ui';

interface Props {
  api: ApiClient;
  conversationId: number;
  title?: string;
  userId?: number;
  onBack?: () => void;
  onOpenProfile?: (id: number) => void;
}

const langName = (code?: string | null) => LANGUAGES.find((l) => l.code === code)?.name ?? code ?? '';
const initialsOf = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');

const POLL_MS = 3000;
const REACTIONS: { kind: ReactionKind; glyph: string; label: string }[] = [
  { kind: 'heart', glyph: '❤️', label: 'Heart' },
  { kind: 'laugh', glyph: '😂', label: 'Laugh' },
  { kind: 'wow', glyph: '😮', label: 'Wow' },
  { kind: 'sad', glyph: '😢', label: 'Sad' },
  { kind: 'thumbs_up', glyph: '👍', label: 'Thumbs up' },
];
const glyphOf = (k: ReactionKind) => REACTIONS.find((r) => r.kind === k)?.glyph ?? '';

type Row = { key: string; date: string } | { key: string; msg: ChatMessage };

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
export function dayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (dayKey(d) === dayKey(now)) return 'Today';
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (dayKey(d) === dayKey(y)) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
}

function withDateLines(msgs: ChatMessage[]): Row[] {
  const rows: Row[] = [];
  let last = '';
  for (const m of msgs) {
    const label = dayLabel(m.sentAt);
    if (label !== last) rows.push({ key: `d-${m.id}`, date: label });
    last = label;
    rows.push({ key: String(m.id), msg: m });
  }
  return rows;
}

export function ChatScreen({ api, conversationId, title, userId, onBack, onOpenProfile }: Props) {
  const { colors, spacing, radius, blur, scheme } = useTheme();
  const [myId, setMyId] = useState<number | null>(null);
  const [myLang, setMyLang] = useState<string | null>(null);
  const [other, setOther] = useState<OtherProfile | null>(null);
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [translations, setTranslations] = useState<Record<number, string>>({});
  const [draft, setDraft] = useState('');
  const [failed, setFailed] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const [picking, setPicking] = useState<ChatMessage | null>(null);
  const list = useRef<FlatList<Row>>(null);
  const lastId = useRef(0);
  const myLangRef = useRef<string | null>(null);
  const stick = useRef(true);
  const myIdRef = useRef<number | null>(null);
  const rows = useMemo(() => withDateLines(messages ?? []), [messages]);

  const name = other?.displayName || other?.username || title || 'Chat';
  const langLine = other?.nativeLang && myLang ? `${langName(other.nativeLang)} ⇄ ${langName(myLang)}` : null;

  useEffect(() => {
    let live = true;
    const translate = (m: ChatMessage, lang: string | null) => {
      getTranslation(api, m.id, lang).then(
        (t) => live && setTranslations((cur) => ({ ...cur, [m.id]: t.isTranslated ? t.translated : m.body })),
        () => {},
      );
    };
    Promise.all([getMyProfile(api), listMessages(api, conversationId)]).then(
      ([me, msgs]) => {
        if (!live) return;
        setMyId(me.id ?? null);
        myIdRef.current = me.id ?? null;
        setMyLang(me.nativeLang ?? null);
        myLangRef.current = me.nativeLang ?? null;
        lastId.current = msgs.reduce((a, m) => Math.max(a, m.id), 0);
        setMessages(msgs);
        if (me.autoTranslate !== false) {
          msgs.filter((m) => m.senderId !== me.id).forEach((m) => translate(m, me.translateTo || me.nativeLang || null));
        }
      },
      () => live && setFailed(true),
    );
    markRead(api, conversationId).catch(() => {});
    if (userId != null) getUser(api, userId).then((u) => live && setOther(u), () => {});

    let tick = 0;
    const timer = setInterval(() => {
      if (!live) return;
      tick += 1;
      // New messages come from ?after; every second tick also syncs reactions on older ones.
      const full = tick % 2 === 0;
      listMessages(api, conversationId, full ? undefined : lastId.current).then(
        (fresh) => {
          if (!live) return;
          setMessages((cur) => {
            if (cur === null) return cur;
            const byId = new Map(cur.map((m) => [m.id, m]));
            const added = fresh.filter((m) => !byId.has(m.id));
            fresh.forEach((m) => byId.has(m.id) && byId.set(m.id, m));
            if (added.length === 0 && !full) return cur;
            added.forEach((m) => {
              byId.set(m.id, m);
              lastId.current = Math.max(lastId.current, m.id);
              if (m.senderId !== myIdRef.current) translate(m, myLangRef.current);
            });
            if (added.length > 0) {
              stick.current = true;
              markRead(api, conversationId).catch(() => {});
            }
            const next = [...byId.values()].sort((a, b) => a.sentAt.localeCompare(b.sentAt) || a.id - b.id);
            return JSON.stringify(next) === JSON.stringify(cur) ? cur : next;
          });
        },
        () => {},
      );
    }, POLL_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [api, conversationId, userId]);

  const send = async () => {
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    setSendFailed(false);
    try {
      const sent = await sendMessage(api, conversationId, body);
      lastId.current = Math.max(lastId.current, sent.id);
      stick.current = true;
      setMessages((cur) => [...(cur ?? []).filter((m) => m.id !== sent.id), sent]);
    } catch {
      setDraft(body);
      setSendFailed(true);
    }
  };

  const toEnd = () => {
    if (!stick.current) return;
    list.current?.scrollToEnd({ animated: true });
  };

  const pick = (kind: ReactionKind) => {
    const m = picking;
    setPicking(null);
    if (!m || myId == null) return;
    const mine = m.reactions?.find((r) => r.userId === myId);
    const clear = mine?.kind === kind;
    const apply = (rs: NonNullable<ChatMessage['reactions']>) =>
      setMessages((cur) => (cur ?? []).map((x) => (x.id === m.id ? { ...x, reactions: rs } : x)));
    const others = (m.reactions ?? []).filter((r) => r.userId !== myId);
    apply(clear ? others : [...others, { userId: myId, kind }]);
    (clear ? removeReaction(api, m.id) : reactToMessage(api, m.id, kind)).catch(() => apply(m.reactions ?? []));
  };

  const pillsOf = (m: ChatMessage) => {
    const counts = new Map<ReactionKind, { count: number; mine: boolean }>();
    (m.reactions ?? []).forEach((r) => {
      const c = counts.get(r.kind) ?? { count: 0, mine: false };
      counts.set(r.kind, { count: c.count + 1, mine: c.mine || r.userId === myId });
    });
    return [...counts.entries()].map(([k, v]) => ({ glyph: glyphOf(k), ...v }));
  };
  const canSend = !!draft.trim();

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View
        testID="chat-header"
        style={[styles.header, { borderColor: colors.glassBorder, backgroundColor: colors.glass, borderRadius: 24, margin: spacing.sm, padding: spacing.sm }]}
      >
        <BlurView intensity={blur.intensity} tint={scheme} style={StyleSheet.absoluteFill} />
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} hitSlop={8} style={styles.iconBtn}>
          <Icon name="chevron-back" size={24} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open ${name} profile`}
          disabled={userId == null}
          onPress={() => userId != null && onOpenProfile?.(userId)}
          style={styles.who}
        >
          <Avatar initials={initialsOf(name)} color={other?.avatar?.color} size={36} />
          <View style={styles.mid}>
            <Text numberOfLines={1} style={{ color: colors.text, fontSize: 17, fontWeight: '600' }}>{name}</Text>
            {langLine ? <Text style={{ color: colors.textMuted, fontSize: 11 }}>{langLine}</Text> : null}
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Call" style={styles.iconBtn}>
          <Icon name="call-outline" size={20} />
        </Pressable>
      </View>
      {failed ? <Text style={{ color: colors.danger, margin: spacing.md }}>Could not load messages.</Text> : null}
      {messages && messages.length === 0 ? (
        <View style={styles.empty}>
          <Text style={{ color: colors.textMuted, fontSize: 17 }}>Say hi to {name}</Text>
        </View>
      ) : (
        <FlatList
          ref={list}
          style={styles.list}
          data={rows}
          keyExtractor={(r) => r.key}
          onContentSizeChange={() => {
            toEnd();
            stick.current = false;
          }}
          contentContainerStyle={{ padding: spacing.md, gap: spacing.sm }}
          renderItem={({ item }) =>
            'date' in item ? (
              <Text testID="date-line" style={[styles.date, { color: colors.textMuted }]}>{item.date}</Text>
            ) : (
              <MessageBubble
                text={item.msg.body}
                mine={item.msg.senderId === myId}
                translation={item.msg.senderId === myId ? undefined : translations[item.msg.id]}
                reactions={pillsOf(item.msg)}
                onLongPress={() => setPicking(item.msg)}
              />
            )
          }
        />
      )}
      {picking ? (
        <Pressable accessibilityLabel="Close reactions" onPress={() => setPicking(null)} style={styles.backdrop}>
          <View testID="reaction-bar" style={[styles.bar, { backgroundColor: colors.surface, borderColor: colors.glassBorder }]}>
            {REACTIONS.map((r) => (
              <Pressable key={r.kind} accessibilityRole="button" accessibilityLabel={r.label} onPress={() => pick(r.kind)} style={styles.react}>
                <Text style={{ fontSize: 26, color: colors.text }}>{r.glyph}</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      ) : null}
      {sendFailed ? <Text style={{ color: colors.danger, marginHorizontal: spacing.md }}>Could not send. Try again.</Text> : null}
      <View style={[styles.composer, { paddingHorizontal: spacing.md, paddingTop: spacing.sm, gap: spacing.sm }]}>
        <View style={[styles.round, { backgroundColor: colors.fill }]}>
          <Icon name="add" size={20} />
        </View>
        <TextInput
          accessibilityLabel="Message"
          placeholder="Message"
          placeholderTextColor={colors.textMuted}
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={send}
          style={[styles.field, { backgroundColor: colors.fill, color: colors.text, borderRadius: radius.input + 6 }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send"
          accessibilityState={{ disabled: !canSend }}
          disabled={!canSend}
          onPress={send}
          style={[styles.round, { backgroundColor: colors.accent, opacity: canSend ? 1 : 0.4 }]}
        >
          <Icon name="arrow-up" size={20} color={colors.onAccent} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, gap: 8 },
  iconBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  mid: { flex: 1 },
  list: { flex: 1 },
  date: { alignSelf: 'center', fontSize: 11, fontWeight: '600', marginVertical: 4 },
  backdrop: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.25)' },
  bar: { flexDirection: 'row', borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6, gap: 4 },
  react: { padding: 6 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  composer: { flexDirection: 'row', alignItems: 'center', paddingBottom: 26 },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  field: { flex: 1, paddingHorizontal: 14, paddingVertical: 9, fontSize: 14 },
});
