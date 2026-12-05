import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { addComment, COMMENT_MAX, deleteComment, likeComment, listComments, Moment, MomentComment, reportComment } from '../../api/moments';
import { blockUser } from '../../api/people';
import { errorText } from '../../api/rooms';
import { useT } from '../../i18n';
import { useTheme } from '../../theme';
import { Avatar, Icon } from '../../ui';
import { TranslatableText } from '../chat/translate/TranslatableText';
import { flagOf } from '../profile/flag';
import { MomentCard } from './MomentCard';
import { BlockSheet, CommentMenu, ConfirmDelete, ReportSheet } from './Sheets';
import { timeAgo } from './timeAgo';

interface Props {
  api: ApiClient;
  moment: Moment;
  myLang?: string | null;
  onBack: () => void;
  onMenu: (m: Moment) => void;
  onLike: (m: Moment) => void;
  onOpenProfile: (id: number) => void;
  onOpenPhoto: (m: Moment, index: number) => void;
  onCount: (delta: number) => void;
  onBlocked: (userId: number) => void;
}

type Sheet = { kind: 'menu' | 'report' | 'block' | 'delete'; c: MomentComment };
const nameOf = (c: MomentComment) => c.author.displayName || c.author.username;

export function MomentScreen({ api, moment, myLang, onBack, onMenu, onLike, onOpenProfile, onOpenPhoto, onCount, onBlocked }: Props) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const [items, setItems] = useState<MomentComment[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState('');
  const [reply, setReply] = useState<MomentComment | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [openTr, setOpenTr] = useState<Record<number, number>>({});
  const [sending, setSending] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const id = moment.id;

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const load = useCallback(
    (cursor: string | null) => {
      listComments(api, id, cursor).then(
        (p) => {
          const rows = Array.isArray(p?.items) ? p.items : [];
          setItems((cur) => (cursor == null ? rows : [...(cur ?? []), ...rows.filter((r) => !(cur ?? []).some((x) => x.id === r.id))]));
          setNext(p?.nextCursor ?? null);
        },
        () => setFailed(true),
      );
    },
    [api, id],
  );
  useEffect(() => {
    setItems(null);
    setFailed(false);
    load(null);
  }, [load]);

  const say = (msg: string) => {
    setToast(msg);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 2500);
  };
  const patch = (cid: number, f: (c: MomentComment) => MomentComment) => setItems((cur) => (cur ? cur.map((c) => (c.id === cid ? f(c) : c)) : cur));

  async function like(c: MomentComment) {
    const want = !c.likedByMe;
    patch(c.id, (x) => ({ ...x, likedByMe: want, likeCount: Math.max(0, x.likeCount + (want ? 1 : -1)) }));
    try {
      const s = await likeComment(api, c.id, want);
      if (s && typeof s.likeCount === 'number') patch(c.id, (x) => ({ ...x, likedByMe: s.likedByMe, likeCount: s.likeCount }));
    } catch {
      patch(c.id, (x) => ({ ...x, likedByMe: c.likedByMe, likeCount: c.likeCount }));
    }
  }

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const made = await addComment(api, id, body, reply?.id);
      setItems((cur) => [...(cur ?? []).filter((x) => x.id !== made.id), made]);
      onCount(1);
      setText('');
      setReply(null);
    } catch (e) {
      say(errorText(e, t('moments.screen.sendFailed')));
    }
    setSending(false);
  }

  async function remove(c: MomentComment) {
    setSheet(null);
    try {
      await deleteComment(api, c.id);
      setItems((cur) => (cur ? cur.filter((x) => x.id !== c.id) : cur));
      onCount(-1);
    } catch (e) {
      say(errorText(e, t('moments.screen.deleteFailed')));
    }
  }
  async function report(c: MomentComment, reason: string) {
    setSheet(null);
    try {
      await reportComment(api, c.id, reason);
      setItems((cur) => (cur ? cur.filter((x) => x.id !== c.id) : cur));
      onCount(-1);
      say(t('moments.screen.reported'));
    } catch (e) {
      say(errorText(e, t('moments.screen.reportFailed')));
    }
  }
  async function block(c: MomentComment) {
    setSheet(null);
    try {
      await blockUser(api, c.author.id);
      const gone = (items ?? []).filter((x) => x.author.id === c.author.id).length;
      setItems((cur) => (cur ? cur.filter((x) => x.author.id !== c.author.id) : cur));
      onCount(-gone);
      onBlocked(c.author.id);
      say(t('moments.screen.blocked', { name: nameOf(c) }));
    } catch (e) {
      say(errorText(e, t('moments.screen.blockFailed')));
    }
  }
  function translate(c: MomentComment) {
    setSheet(null);
    setOpenTr((cur) => ({ ...cur, [c.id]: (cur[c.id] ?? 0) + 1 }));
  }

  const header = (
    <View>
      <MomentCard api={api} moment={moment} online={moment.author.online === true} myLang={myLang} onOpenProfile={onOpenProfile} onLike={onLike} onMenu={onMenu} onOpenPhoto={onOpenPhoto} />
      {failed ? <Text style={{ color: colors.danger, margin: spacing.md }}>{t('moments.screen.loadFailed')}</Text> : null}
      {items && items.length === 0 && !failed ? (
        <Text testID="comments-empty" style={{ color: colors.textMuted, margin: spacing.md, textAlign: 'center' }}>{t('moments.screen.noComments')}</Text>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={[styles.top, { paddingHorizontal: spacing.md }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={onBack} style={[styles.round, { backgroundColor: colors.chipBg }]}>
          <Icon name="chevron-back" size={18} />
        </Pressable>
        <Text style={{ color: colors.text, fontSize: 17, fontWeight: '600' }}>{t('moments.screen.title')}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('moments.screen.options')} onPress={() => onMenu(moment)} style={[styles.round, { backgroundColor: colors.chipBg }]}>
          <Icon name="ellipsis-horizontal" size={16} />
        </Pressable>
      </View>
      <FlatList
        testID="comments-list"
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 16 }}
        data={items ?? []}
        keyExtractor={(c) => String(c.id)}
        ListHeaderComponent={header}
        ListFooterComponent={
          next ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('moments.screen.loadMore')} onPress={() => load(next)} style={{ alignItems: 'center', padding: 12 }}>
              <Text style={{ color: colors.textMuted, fontWeight: '600' }}>{t('moments.screen.loadMore')}</Text>
            </Pressable>
          ) : null
        }
        renderItem={({ item: c }) => (
          <Pressable
            testID="comment-row"
            accessibilityLabel={t('moments.screen.commentBy', { name: nameOf(c) })}
            delayLongPress={350}
            onLongPress={() => setSheet({ kind: 'menu', c })}
            style={[styles.cm, { marginHorizontal: spacing.md }]}
          >
            <Pressable accessibilityRole="button" accessibilityLabel={t('moments.card.openProfile', { name: nameOf(c) })} onPress={() => onOpenProfile(c.author.id)}>
              <Avatar size={28} initials={c.author.avatar?.initials ?? nameOf(c).slice(0, 2).toUpperCase()} color={c.author.avatar?.color} flag={flagOf(c.author.country)} />
            </Pressable>
            <View style={[styles.bub, { backgroundColor: colors.fill }]}>
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{nameOf(c)}</Text>
              {c.replyTo ? <Text style={{ color: colors.textMuted, fontSize: 11 }}>{t('moments.screen.replyingTo', { name: c.replyTo.authorName })}</Text> : null}
              <TranslatableText api={api} text={c.text} kind="comment" mine={c.mine} myLang={myLang} openSignal={openTr[c.id] ?? 0} style={{ color: colors.text, fontSize: 14, lineHeight: 19 }} />
              <View style={styles.meta}>
                <Text style={{ color: colors.textMuted, fontSize: 11 }}>{timeAgo(c.createdAt)}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel={t('moments.screen.replyTo', { name: nameOf(c) })} onPress={() => setReply(c)}>
                  <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '600' }}>{t('moments.sheets.reply')}</Text>
                </Pressable>
              </View>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={c.likedByMe ? t('moments.screen.unlikeComment') : t('moments.screen.likeComment')} onPress={() => like(c)} style={styles.heart}>
              <Icon name={c.likedByMe ? 'heart' : 'heart-outline'} size={18} color={c.likedByMe ? colors.danger : colors.textMuted} />
              <Text testID="comment-like-count" style={{ color: c.likedByMe ? colors.danger : colors.textMuted, fontSize: 11 }}>{c.likeCount}</Text>
            </Pressable>
          </Pressable>
        )}
      />
      {toast ? <Text testID="toast" style={[styles.toast, { color: colors.text, backgroundColor: colors.fill }]}>{toast}</Text> : null}
      {moment.commentsOff ? (
        <Text testID="comments-off" style={{ color: colors.textMuted, textAlign: 'center', padding: 16 }}>{t('moments.screen.commentsOff')}</Text>
      ) : (
        <View style={[styles.compose, { borderColor: colors.glassBorder, paddingHorizontal: spacing.md }]}>
          {reply ? (
            <View style={styles.replying}>
              <Text testID="replying-to" style={{ color: colors.textMuted, fontSize: 12, flex: 1 }}>{t('moments.screen.replyingTo', { name: nameOf(reply) })}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t('moments.screen.cancelReply')} onPress={() => setReply(null)}>
                <Icon name="close" size={16} color={colors.textMuted} />
              </Pressable>
            </View>
          ) : null}
          <View style={styles.inputRow}>
            <TextInput
              accessibilityLabel={t('moments.screen.addComment')}
              placeholder={t('moments.screen.addCommentPlaceholder')}
              placeholderTextColor={colors.textMuted}
              value={text}
              onChangeText={setText}
              maxLength={COMMENT_MAX}
              style={[styles.input, { backgroundColor: colors.fill, color: colors.text }]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('moments.screen.send')}
              disabled={!text.trim() || sending}
              onPress={send}
              style={[styles.send, { backgroundColor: colors.accent, opacity: text.trim() ? 1 : 0.4 }]}
            >
              <Icon name="arrow-up" size={18} color={colors.onAccent} />
            </Pressable>
          </View>
        </View>
      )}
      {sheet?.kind === 'menu' ? (
        <CommentMenu
          name={nameOf(sheet.c)}
          liked={sheet.c.likedByMe}
          mine={sheet.c.mine}
          canDelete={sheet.c.canDelete}
          onClose={() => setSheet(null)}
          onLike={() => { const c = sheet.c; setSheet(null); like(c); }}
          onReply={() => { setReply(sheet.c); setSheet(null); }}
          onCopy={() => { Clipboard.setStringAsync(sheet.c.text).catch(() => {}); setSheet(null); say(t('moments.screen.copied')); }}
          onTranslate={() => translate(sheet.c)}
          onReport={() => setSheet({ kind: 'report', c: sheet.c })}
          onBlock={() => setSheet({ kind: 'block', c: sheet.c })}
          onDelete={() => setSheet({ kind: 'delete', c: sheet.c })}
        />
      ) : null}
      {sheet?.kind === 'report' ? <ReportSheet name={nameOf(sheet.c)} onReport={(r) => report(sheet.c, r)} onCancel={() => setSheet(null)} /> : null}
      {sheet?.kind === 'block' ? <BlockSheet name={nameOf(sheet.c)} onBlock={() => block(sheet.c)} onCancel={() => setSheet(null)} /> : null}
      {sheet?.kind === 'delete' ? <ConfirmDelete what="comment" onConfirm={() => remove(sheet.c)} onCancel={() => setSheet(null)} /> : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12, paddingBottom: 8 },
  round: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  cm: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 10 },
  bub: { flex: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  meta: { flexDirection: 'row', gap: 12, marginTop: 2 },
  heart: { alignItems: 'center', paddingTop: 4, minWidth: 28 },
  toast: { alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, fontSize: 13, overflow: 'hidden', marginBottom: 6 },
  compose: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, paddingBottom: 14 },
  replying: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, height: 40, borderRadius: 14, paddingHorizontal: 12, fontSize: 14 },
  send: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
