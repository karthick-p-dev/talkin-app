import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { getUser, openChatWith, OtherProfile, searchUsers } from '../../api/people';
import { usePresence } from '../../realtime/presence';
import { useTheme } from '../../theme';
import { Avatar, Icon, SearchField } from '../../ui';
import { flagOf } from '../profile/flag';
import { useT } from '../../i18n';

const DEBOUNCE_MS = 250;
const MAX_ROWS = 10;

const nameOf = (u: OtherProfile) => u.displayName || u.username;

export function NewChatSheet({ api, onClose, onOpenChat }: { api: ApiClient; onClose: () => void; onOpenChat: (conversationId: number, user: OtherProfile) => void }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<OtherProfile[]>([]);
  const [failed, setFailed] = useState(false);
  const isOnline = usePresence(api, results.map((u) => u.id));

  useEffect(() => {
    const term = q.trim();
    if (!term) {
      setResults([]);
      setFailed(false);
      return;
    }
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const found = (await searchUsers(api, term)) ?? [];
        const full = await Promise.all(
          found.slice(0, MAX_ROWS).map((u) => getUser(api, u.id).catch(() => ({ ...u, nativeLang: null }) as OtherProfile)),
        );
        if (!live) return;
        setFailed(false);
        setResults(full);
      } catch {
        if (live) setFailed(true);
      }
    }, DEBOUNCE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q, api]);

  async function pick(u: OtherProfile) {
    try {
      const c = await openChatWith(api, u.id);
      onOpenChat(c.id, u);
    } catch {
      setFailed(true);
    }
  }

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.surface }]} testID="new-chat-sheet">
      <View style={[styles.head, { margin: spacing.lg, marginTop: spacing.xl }]}>
        <Text style={[styles.title, { color: colors.text }]}>{t('chats.newChat')}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose} style={[styles.round, { backgroundColor: colors.chipBg }]}>
          <Icon name="close" size={18} />
        </Pressable>
      </View>
      <View style={{ marginHorizontal: spacing.lg, marginBottom: spacing.sm }}>
        <SearchField label={t('chats.username')} placeholder={t('chats.username')} value={q} onChangeText={setQ} autoCapitalize="none" autoFocus />
      </View>
      {failed ? <Text style={{ color: colors.danger, margin: spacing.md }}>{t('chats.searchFailed')}</Text> : null}
      {!failed && q.trim() && results.length === 0 ? <Text style={{ color: colors.textMuted, margin: spacing.md }}>{t('chats.noOneFound')}</Text> : null}
      <ScrollView>
        {results.map((u) => (
          <Pressable key={u.id} accessibilityRole="button" accessibilityLabel={t('chats.chatWith', { name: nameOf(u) })} onPress={() => pick(u)} style={[styles.row, { paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.lg }]}>
            <Avatar initials={u.avatar?.initials ?? nameOf(u).slice(0, 2).toUpperCase()} color={u.avatar?.color} online={isOnline(u.id)} flag={flagOf(u.country)} />
            <View style={{ marginLeft: 12 }}>
              <Text style={{ color: colors.text, fontWeight: '600', fontSize: 17 }}>{nameOf(u)}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 13 }}>@{u.username}</Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 30, fontWeight: '700' },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
});
