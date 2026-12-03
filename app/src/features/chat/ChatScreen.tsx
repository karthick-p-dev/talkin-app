import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { ApiClient } from '../../api/client';
import { ChatMessage, getTranslation, listMessages, markRead, sendMessage } from '../../api/chats';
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
  const list = useRef<FlatList<ChatMessage>>(null);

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
        setMyLang(me.nativeLang ?? null);
        setMessages(msgs);
        if (me.autoTranslate !== false) {
          msgs.filter((m) => m.senderId !== me.id).forEach((m) => translate(m, me.translateTo || me.nativeLang || null));
        }
      },
      () => live && setFailed(true),
    );
    markRead(api, conversationId).catch(() => {});
    if (userId != null) getUser(api, userId).then((u) => live && setOther(u), () => {});
    return () => {
      live = false;
    };
  }, [api, conversationId, userId]);

  const send = async () => {
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    setSendFailed(false);
    try {
      const sent = await sendMessage(api, conversationId, body);
      setMessages((cur) => [...(cur ?? []), sent]);
    } catch {
      setDraft(body);
      setSendFailed(true);
    }
  };

  const toEnd = () => list.current?.scrollToEnd({ animated: true });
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
          data={messages ?? []}
          keyExtractor={(m) => String(m.id)}
          onContentSizeChange={toEnd}
          contentContainerStyle={{ padding: spacing.md, gap: spacing.sm }}
          renderItem={({ item }) => (
            <MessageBubble text={item.body} mine={item.senderId === myId} translation={item.senderId === myId ? undefined : translations[item.id]} />
          )}
        />
      )}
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
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  composer: { flexDirection: 'row', alignItems: 'center', paddingBottom: 26 },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  field: { flex: 1, paddingHorizontal: 14, paddingVertical: 9, fontSize: 14 },
});
