import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { ChatMessage, getTranslation, listMessages, sendMessage } from '../../api/chats';
import { getMyProfile } from '../profile/profileApi';
import { useTheme } from '../../theme';
import { Button, MessageBubble, TextField } from '../../ui';

interface Props {
  api: ApiClient;
  conversationId: number;
  title?: string;
  onBack?: () => void;
}

export function ChatScreen({ api, conversationId, title, onBack }: Props) {
  const { colors, spacing } = useTheme();
  const [myId, setMyId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [translations, setTranslations] = useState<Record<number, string>>({});
  const [draft, setDraft] = useState('');
  const [failed, setFailed] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);

  const translate = (m: ChatMessage) => {
    getTranslation(api, m.id).then(
      (t) => setTranslations((cur) => ({ ...cur, [m.id]: t.isTranslated ? t.translated : m.body })),
      () => {},
    );
  };

  useEffect(() => {
    let live = true;
    Promise.all([getMyProfile(api), listMessages(api, conversationId)]).then(
      ([me, list]) => {
        if (!live) return;
        setMyId(me.id ?? null);
        setMessages(list);
        list.filter((m) => m.senderId !== me.id).forEach(translate);
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, conversationId]);

  const send = async () => {
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    setSendFailed(false);
    try {
      const sent = await sendMessage(api, conversationId, body);
      setMessages((cur) => [...cur, sent]);
    } catch {
      setDraft(body);
      setSendFailed(true);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={[styles.header, { padding: spacing.md }]}>
        {onBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack}>
            <Text style={{ color: colors.text, fontSize: 17 }}>Back</Text>
          </Pressable>
        ) : null}
        <Text style={{ color: colors.text, fontSize: 17, fontWeight: '600', marginLeft: spacing.md }}>{title ?? 'Chat'}</Text>
      </View>
      {failed ? <Text style={{ color: colors.danger, margin: spacing.md }}>Could not load messages.</Text> : null}
      <FlatList
        data={messages}
        keyExtractor={(m) => String(m.id)}
        contentContainerStyle={{ padding: spacing.md, gap: spacing.sm }}
        renderItem={({ item }) => (
          <MessageBubble text={item.body} mine={item.senderId === myId} translation={item.senderId === myId ? undefined : translations[item.id]} />
        )}
      />
      {sendFailed ? <Text style={{ color: colors.danger, marginHorizontal: spacing.md }}>Could not send. Try again.</Text> : null}
      <View style={[styles.composer, { padding: spacing.md, gap: spacing.sm }]}>
        <View style={styles.input}>
          <TextField label="Message" value={draft} onChangeText={setDraft} placeholder="Message" />
        </View>
        <Button title="Send" onPress={send} disabled={!draft.trim()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', paddingBottom: 90 },
  input: { flex: 1 },
});
