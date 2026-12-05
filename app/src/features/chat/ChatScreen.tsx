import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { ApiClient } from '../../api/client';
import { ChatMessage, getTranslation, markDelivered, markRead, ReactionKind, reactToMessage, removeReaction, sendTyping } from '../../api/chats';
import { getUser, OtherProfile } from '../../api/people';
import { startRealtime } from '../../realtime';
import { CallLogRow } from '../calls/CallLogRow';
import { useCalls } from '../calls/CallsProvider';
import { usePrefs } from '../../prefs';
import { updateMe } from '../me/meApi';
import { getMyProfile, Profile } from '../profile/profileApi';
import { LANGUAGES } from '../profile/languages';
import { formatDate, t as tr, useT } from '../../i18n';
import { useTheme } from '../../theme';
import { Avatar, Icon, MessageBubble, Tick } from '../../ui';
import { canDeleteNow, canEditNow, ChatStore, Pending } from './chatStore';
import { lastSeenLabel, shortDate } from './chatText';
import { DeleteSheet, MessageMenu, REACTIONS } from './MessageMenu';
import { SwipeToReply } from './SwipeToReply';
import { DeniedCard, HoldHint, LockedBar, LockHandle, MicSlot, RecordingBar } from './voice/VoiceComposer';
import { useVoiceRecorder } from './voice/useVoiceRecorder';
import { TranslateLanguagePage } from './translate/TranslateLanguagePage';
import { TranslateButton, TranslationBlock, WriteLine } from './translate/TranslateParts';
import { useIncomingTranslate } from './translate/useIncomingTranslate';
import { useWriteTranslate } from './translate/useWriteTranslate';
import { PhotoViewer } from '../moments/PhotoViewer';
import { PhotoSource, pickPhoto, PickedPhoto } from './photo/chatPhoto';
import { PhotoDeniedCard, PhotoPreview, PlusMenu } from './photo/PhotoParts';
import { VoiceBubble } from './voice/VoiceBubble';
import { hashBars, levelsToBars } from './voice/voiceUtil';

interface Props {
  api: ApiClient;
  conversationId: number;
  title?: string;
  userId?: number;
  onBack?: () => void;
  onOpenProfile?: (id: number) => void;
}

const initialsOf = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');
const glyphOf = (k: ReactionKind) => REACTIONS.find((r) => r.kind === k)?.glyph ?? '';

type Row = { key: string; date: string } | { key: string; msg: ChatMessage } | { key: string; pending: Pending };

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
export function dayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (dayKey(d) === dayKey(now)) return tr('chat.today');
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (dayKey(d) === dayKey(y)) return tr('chat.yesterday');
  return shortDate(d, d.getFullYear() !== now.getFullYear());
}

// Oldest first; the list is inverted, so the screen reverses this.
function withDateLines(msgs: ChatMessage[], pending: Pending[]): Row[] {
  const rows: Row[] = [];
  let last = '';
  const add = (iso: string, key: string, row: Row) => {
    const label = dayLabel(iso);
    if (label !== last) rows.push({ key: `d-${key}`, date: label });
    last = label;
    rows.push(row);
  };
  for (const m of msgs) add(m.sentAt, String(m.id), { key: String(m.id), msg: m });
  for (const p of pending) add(p.sentAt, p.clientId, { key: p.clientId, pending: p });
  return rows;
}

// Message time in the phone's own clock style, e.g. "14:05" or "2:05 PM".
export const clockTime = (iso?: string | null) => {
  if (!iso) return undefined;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? undefined : formatDate(d, { hour: '2-digit', minute: '2-digit' });
};

export function ChatScreen({ api, conversationId, title, userId, onBack, onOpenProfile }: Props) {
  const t = useT();
  const { colors, spacing, radius, blur, scheme } = useTheme();
  const [myId, setMyId] = useState<number | null>(null);
  const [myLang, setMyLang] = useState<string | null>(null);
  const [autoTranslate, setAutoTranslate] = useState(true);
  const [me, setMe] = useState<Profile | null>(null);
  const { prefs } = usePrefs();
  const [langPage, setLangPage] = useState<{ kind: 'incoming'; m: ChatMessage } | { kind: 'write' } | null>(null);
  const [writeOn, setWriteOn] = useState(false);
  const [writeLang, setWriteLang] = useState<string | null>(null);
  const [other, setOther] = useState<OtherProfile | null>(null);
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState('');
  const [menuFor, setMenuFor] = useState<ChatMessage | null>(null);
  const [deleting, setDeleting] = useState<ChatMessage | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const replyToRef = useRef<ChatMessage | null>(null);
  replyToRef.current = replyTo;
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [plusOpen, setPlusOpen] = useState(false);
  const [photoDenied, setPhotoDenied] = useState<PhotoSource | null>(null);
  const [preview, setPreview] = useState<PickedPhoto | null>(null);
  const [viewing, setViewing] = useState<{ id: string; url: string; width: number; height: number } | null>(null);
  const [flash, setFlash] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [tip, setTip] = useState(false);
  const calls = useCalls();
  const [active, setActive] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  const list = useRef<FlatList<Row>>(null);
  const myIdRef = useRef<number | null>(null);
  const asked = useRef(new Set<string>());
  const sentDelivered = useRef(0);
  const sentRead = useRef(0);
  const openRead = useRef(false);
  const typingOn = useRef(false);
  const lastTypingPing = useRef(0);
  const typingStop = useRef<ReturnType<typeof setTimeout> | null>(null);

  const store = useMemo(() => new ChatStore(api, conversationId, () => myIdRef.current, userId), [api, conversationId, userId]);
  const st = useSyncExternalStore(store.subscribe, store.getState);
  const rec = useVoiceRecorder((r) => {
    const reply = replyToRef.current;
    setReplyTo(null);
    void store.sendVoice(r, reply);
    setTimeout(toEnd, 0);
  });
  const inc = useIncomingTranslate(api, myLang);
  const theirLang = other?.nativeLang ?? null;
  const myNative = me?.nativeLang || myLang;
  const effectiveWriteLang = writeLang ?? (prefs.writeTo === 'their' ? theirLang : null);
  const write = useWriteTranslate(api, draft, effectiveWriteLang, writeOn && !editing);
  const rows = useMemo(() => withDateLines(st.messages, st.pending), [st.messages, st.pending]);
  const data = useMemo(() => [...rows].reverse(), [rows]);

  const name = other?.displayName || other?.username || title || t('chat.title');
  const inCall = userId != null && calls.state.otherId === userId && ['calling', 'connecting', 'active'].includes(calls.state.phase);
  const status = inCall
    ? t('chat.status.inCall')
    : st.typing
    ? t('chat.status.typing', { name: name.split(' ')[0] })
    : st.presence?.online
      ? t('chat.status.online')
      : st.presence?.lastSeenAt
        ? lastSeenLabel(st.presence.lastSeenAt, now)
        : null;

  useEffect(() => {
    let live = true;
    getMyProfile(api).then(
      (me) => {
        if (!live) return;
        setMe(me);
        setMyId(me.id ?? null);
        myIdRef.current = me.id ?? null;
        setMyLang(me.translateTo || me.nativeLang || null);
        setAutoTranslate(me.autoTranslate !== false);
      },
      () => {},
    );
    void store.load();
    if (userId != null) getUser(api, userId).then((u) => live && setOther(u), () => {});
    const stop = startRealtime(api, {
      onEvent: (e) => store.applyEvent(e),
      onCatchUp: () => {
        void store.sync(true);
        void store.loadPresence();
      },
      onPoll: (n) => store.poll(n),
    });
    const clock = setInterval(() => setNow(Date.now()), 30000);
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => {
      live = false;
      stop();
      clearInterval(clock);
      sub.remove();
      store.close();
      if (typingStop.current) clearTimeout(typingStop.current);
      if (typingOn.current) sendTyping(api, conversationId, false).catch(() => {});
    };
  }, [api, conversationId, userId, store]);

  useEffect(() => {
    if (myId == null || !autoTranslate) return;
    st.messages.forEach((m) => {
      const key = `${m.id}:${m.editedAt ?? ''}`;
      if (m.senderId === myId || m.deleted || !m.body || asked.current.has(key)) return;
      asked.current.add(key);
      getTranslation(api, m.id, myLang).then(
        (r) => setTranslations((cur) => ({ ...cur, [m.id]: r.isTranslated ? r.translated : m.body ?? '' })),
        () => asked.current.delete(key),
      );
    });
  }, [st.messages, myId, myLang, autoTranslate, api]);

  // Delivered as soon as their messages reach this screen; read only while the chat is on screen.
  useEffect(() => {
    if (myId == null) return;
    const theirs = st.messages.filter((m) => m.senderId !== myId).reduce((a, m) => Math.max(a, m.id), 0);
    if (theirs === 0) {
      if (st.loaded && active && !openRead.current) {
        openRead.current = true;
        markRead(api, conversationId).catch(() => (openRead.current = false));
      }
      return;
    }
    if (theirs > sentDelivered.current) {
      sentDelivered.current = theirs;
      markDelivered(api, conversationId, theirs).catch(() => (sentDelivered.current = 0));
    }
    if (active && theirs > sentRead.current) {
      sentRead.current = theirs;
      markRead(api, conversationId, st.messages.reduce((a, m) => Math.max(a, m.id), 0)).catch(() => (sentRead.current = 0));
    }
  }, [st.messages, st.loaded, myId, active, api, conversationId]);

  const typing = useCallback(
    (on: boolean) => {
      if (typingStop.current) clearTimeout(typingStop.current);
      typingStop.current = null;
      if (on) {
        const stamp = Date.now();
        if (!typingOn.current || stamp - lastTypingPing.current > 3000) {
          typingOn.current = true;
          lastTypingPing.current = stamp;
          sendTyping(api, conversationId, true).catch(() => {});
        }
        typingStop.current = setTimeout(() => typing(false), 4000);
      } else if (typingOn.current) {
        typingOn.current = false;
        sendTyping(api, conversationId, false).catch(() => {});
      }
    },
    [api, conversationId],
  );

  const onChange = (text: string) => {
    setDraft(text);
    typing(!editing && text.trim().length > 0);
  };

  const toEnd = () => list.current?.scrollToOffset({ offset: 0, animated: true });

  const send = async () => {
    const body = draft.trim();
    if (!body) return;
    typing(false);
    if (editing) {
      const target = editing;
      if (await store.edit(target, body)) {
        setEditing(null);
        setDraft('');
      }
      return;
    }
    const reply = replyTo;
    setDraft('');
    setReplyTo(null);
    void store.send(body, reply);
    setTimeout(toEnd, 0);
  };

  const choosePhoto = async (source: PhotoSource) => {
    setPlusOpen(false);
    setPhotoDenied(null);
    const r = await pickPhoto(source);
    if (r.status === 'ok') setPreview(r.photo);
    else if (r.status === 'denied') setPhotoDenied(source);
    else if (r.status === 'error') say(t('chat.error.openPhoto'));
  };

  const sendPhoto = () => {
    const photo = preview;
    if (!photo) return;
    const reply = replyTo;
    setPreview(null);
    setReplyTo(null);
    void store.sendImage(photo, reply);
    setTimeout(toEnd, 0);
  };

  const toggleWrite = () => {
    if (writeOn) {
      setWriteOn(false);
      return;
    }
    setWriteOn(true);
    if (prefs.writeTo === 'ask') {
      setWriteLang(null);
      setLangPage({ kind: 'write' });
    }
  };

  const sendTranslation = () => {
    const typed = draft.trim();
    if (write.state.status !== 'ok' || write.state.source !== typed || !write.state.text.trim() || !typed) return;
    typing(false);
    const reply = replyTo;
    const original = { body: typed, lang: myNative ?? 'en' };
    setDraft('');
    setReplyTo(null);
    void store.send(write.state.text, reply, undefined, original);
    setTimeout(toEnd, 0);
  };

  const pickLanguage = (code: string, all: boolean) => {
    const page = langPage;
    setLangPage(null);
    if (!page) return;
    if (page.kind === 'write') {
      setWriteLang(code);
      return;
    }
    inc.pick(page.m, code);
    if (all && me) {
      setMyLang(code);
      updateMe(api, me, { appLanguage: me.appLanguage ?? undefined, translateTo: code, autoTranslate: me.autoTranslate ?? undefined }).then(setMe, () => say(t('chat.error.saveLanguage')));
    }
  };

  const pick = (kind: ReactionKind) => {
    const m = menuFor;
    setMenuFor(null);
    if (!m || myId == null) return;
    const mine = m.reactions?.find((r) => r.userId === myId);
    const clear = mine?.kind === kind;
    const others = (m.reactions ?? []).filter((r) => r.userId !== myId);
    store.patch({ ...m, reactions: clear ? others : [...others, { userId: myId, kind }] });
    (clear ? removeReaction(api, m.id) : reactToMessage(api, m.id, kind)).catch(() => store.patch(m));
  };

  const pillsOf = (m: ChatMessage) => {
    const counts = new Map<ReactionKind, { count: number; mine: boolean }>();
    (m.reactions ?? []).forEach((r) => {
      const c = counts.get(r.kind) ?? { count: 0, mine: false };
      counts.set(r.kind, { count: c.count + 1, mine: c.mine || r.userId === myId });
    });
    return [...counts.entries()].map(([k, v]) => ({ glyph: glyphOf(k), ...v }));
  };

  const say = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2000);
  };

  const jumpTo = (id: number) => {
    const index = data.findIndex((r) => 'msg' in r && r.msg.id === id);
    if (index < 0) return say(t('chat.error.notLoaded'));
    list.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
    setFlash(id);
    setTimeout(() => setFlash(null), 1500);
  };

  const startReply = (m: ChatMessage) => {
    setMenuFor(null);
    setEditing(null);
    setReplyTo(m);
  };
  const startEdit = (m: ChatMessage) => {
    setMenuFor(null);
    setReplyTo(null);
    setEditing(m);
    setDraft(m.body ?? '');
  };
  const cancelEdit = () => {
    setEditing(null);
    setDraft('');
  };
  const copy = (m: ChatMessage) => {
    setMenuFor(null);
    if (m.body) Clipboard.setStringAsync(m.body).catch(() => {});
  };

  const placeCall = () => {
    if (userId == null) return;
    if (other?.canCall === false) {
      setTip(true);
      setTimeout(() => setTip(false), 4000);
      return;
    }
    if (calls.controller?.busy) return;
    void calls.controller?.start(userId, name, other?.avatar ? { initials: other.avatar.initials, color: other.avatar.color } : { initials: initialsOf(name), color: '#7986cb' });
  };

  const quoteOf = (r: ChatMessage['replyTo']) => {
    if (!r) return null;
    const img = st.messages.find((x) => x.id === r.id)?.image;
    return { name: r.senderId === myId ? t('chat.you') : r.senderName, body: r.body, deleted: r.deleted, ...(img && !r.deleted ? { imageUri: api.url(img.url) } : {}) };
  };

  const renderRow = ({ item }: { item: Row }) => {
    if ('date' in item) return <Text testID="date-line" style={[styles.date, { color: colors.textMuted }]}>{item.date}</Text>;
    if ('pending' in item) {
      const p = item.pending;
      return (
        <MessageBubble
          text={p.body}
          mine
          voice={p.voice ? <VoiceBubble id={p.clientId} uri={p.voice.uri} durationMs={p.voice.durationMs} mine bars={store.levels.has(p.clientId) ? levelsToBars(store.levels.get(p.clientId) ?? []) : hashBars(p.clientId)} /> : undefined}
          image={p.image ? { uri: p.image.uri, width: p.image.width, height: p.image.height } : undefined}
          quote={quoteOf(p.replyTo)}
          youWrote={prefs.showYouWrote ? p.original?.body : undefined}
          tick={p.state === 'failed' ? 'failed' : 'sending'}
          time={clockTime(p.sentAt)}
          onPress={p.state === 'failed' ? () => void store.retry(p.clientId) : undefined}
          onTickPress={() => void store.retry(p.clientId)}
        />
      );
    }
    const m = item.msg;
    const mine = m.senderId === myId;
    if (m.call) return <CallLogRow call={m.call} time={clockTime(m.sentAt)} onPress={placeCall} />;
    const entry = inc.entries[m.id];
    const canTranslate = !mine && !m.deleted && !!m.body && !m.voice;
    const tick: Tick | undefined = mine && !m.deleted ? (m.status ?? 'sent') : undefined;
    return (
      <SwipeToReply onReply={() => !m.deleted && startReply(m)}>
        <MessageBubble
          text={m.body}
          voice={m.voice && !m.deleted ? <VoiceBubble id={`m${m.id}`} uri={api.url(m.voice.url)} durationMs={m.voice.durationMs} mine={mine} bars={mine && m.clientId && store.levels.has(m.clientId) ? levelsToBars(store.levels.get(m.clientId) ?? []) : hashBars(m.voice.url.split('/').pop() ?? String(m.id))} /> : undefined}
          deleted={m.deleted}
          edited={!!m.editedAt}
          time={clockTime(m.sentAt)}
          mine={mine}
          translation={mine ? undefined : translations[m.id]}
          youWrote={mine && prefs.showYouWrote ? m.original?.body : undefined}
          extra={entry?.open ? <TranslationBlock entry={entry} code={entry.lang ?? myLang} onChip={() => setLangPage({ kind: 'incoming', m })} onFold={() => inc.toggle(m)} onRetry={() => inc.retry(m)} /> : undefined}
          side={canTranslate && !entry?.open ? <TranslateButton onPress={() => inc.toggle(m)} /> : undefined}
          reactions={pillsOf(m)}
          image={m.image && !m.deleted ? { uri: api.url(m.image.url), width: m.image.width, height: m.image.height, onPress: () => setViewing({ id: String(m.id), ...m.image! }) } : undefined}
          quote={quoteOf(m.replyTo)}
          tick={tick}
          highlighted={flash === m.id}
          onQuotePress={() => m.replyTo && jumpTo(m.replyTo.id)}
          onLongPress={() => setMenuFor(m)}
        />
      </SwipeToReply>
    );
  };

  const sending = st.pending.filter((p) => p.state === 'sending').length;
  const left = st.sendLimit == null ? null : Math.max(0, st.sendLimit - sending);
  const blocked = left === 0 && !editing;
  const first = name.split(' ')[0];
  const canSend = !!draft.trim() && !blocked;
  const menuMine = menuFor ? menuFor.senderId === myId : false;
  const quoteName = (m: ChatMessage) => (m.senderId === myId ? t('chat.you') : m.senderName || name);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View
        testID="chat-header"
        style={[styles.header, { borderColor: colors.glassBorder, backgroundColor: colors.glass, borderRadius: 24, margin: spacing.sm, padding: spacing.sm }]}
      >
        <BlurView intensity={blur.intensity} tint={scheme} style={StyleSheet.absoluteFill} />
        <Pressable accessibilityRole="button" accessibilityLabel={t('chat.back')} onPress={onBack} hitSlop={8} style={styles.iconBtn}>
          <Icon name="chevron-back" size={24} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('chat.openProfile', { name })}
          disabled={userId == null}
          onPress={() => userId != null && onOpenProfile?.(userId)}
          style={styles.who}
        >
          <Avatar initials={initialsOf(name)} color={other?.avatar?.color} size={36} online={!!st.presence?.online} />
          <View style={styles.mid}>
            <Text numberOfLines={1} style={{ color: colors.text, fontSize: 17, fontWeight: '600' }}>{name}</Text>
            {status ? (
              <Text testID="chat-status" numberOfLines={1} style={{ color: inCall || st.typing || st.presence?.online ? colors.onlineDot : colors.textMuted, fontSize: 12 }}>{status}</Text>
            ) : null}
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('chat.call')} accessibilityState={{ disabled: other?.canCall === false }} onPress={placeCall} style={[styles.iconBtn, other?.canCall === false ? { opacity: 0.35 } : null]}>
          <Icon name="call-outline" size={20} />
        </Pressable>
      </View>
      {tip ? (
        <Pressable testID="call-tip" onPress={() => setTip(false)} style={[styles.tip, { backgroundColor: colors.surface, borderColor: colors.glassBorder }]}>
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700', marginBottom: 2 }}>{t('chat.followToCall')}</Text>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>
            {other?.isFollowing ? t('chat.callTip.following', { name: first }) : t('chat.callTip.notFollowing', { name: first })}
          </Text>
        </Pressable>
      ) : null}
      {st.failed ? <Text style={{ color: colors.danger, margin: spacing.md }}>{t('chat.loadFailed')}</Text> : null}
      {st.loaded && st.messages.length === 0 && st.pending.length === 0 ? (
        <View style={styles.empty}>
          <Text style={{ color: colors.textMuted, fontSize: 17 }}>{t('chat.sayHi', { name })}</Text>
        </View>
      ) : (
        <FlatList
          ref={list}
          inverted
          style={styles.list}
          data={data}
          keyExtractor={(r) => r.key}
          onEndReached={() => void store.loadOlder()}
          onEndReachedThreshold={0.5}
          onScrollToIndexFailed={(info) => {
            list.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: true });
            setTimeout(() => list.current?.scrollToIndex({ index: info.index, animated: true, viewPosition: 0.5 }), 300);
          }}
          contentContainerStyle={{ padding: spacing.md, gap: spacing.sm }}
          renderItem={renderRow}
        />
      )}
      {menuFor ? (
        <MessageMenu
          canReact={!menuFor.deleted}
          canReply={!menuFor.deleted}
          canCopy={!menuFor.deleted && !!menuFor.body}
          canEdit={menuMine && canEditNow(menuFor)}
          onReact={pick}
          onReply={() => startReply(menuFor)}
          onCopy={() => copy(menuFor)}
          onEdit={() => startEdit(menuFor)}
          onDelete={() => {
            setDeleting(menuFor);
            setMenuFor(null);
          }}
          onClose={() => setMenuFor(null)}
        />
      ) : null}
      {deleting ? (
        <DeleteSheet
          canDeleteForEveryone={deleting.senderId === myId && canDeleteNow(deleting)}
          onEveryone={() => {
            void store.remove(deleting, 'everyone');
            setDeleting(null);
          }}
          onMe={() => {
            void store.remove(deleting, 'me');
            setDeleting(null);
          }}
          onClose={() => setDeleting(null)}
        />
      ) : null}
      {toast ? <Text testID="toast" style={[styles.toast, { color: colors.text, backgroundColor: colors.fill }]}>{toast}</Text> : null}
      {st.error ? <Text style={{ color: colors.danger, marginHorizontal: spacing.md }}>{st.error}</Text> : null}
      {replyTo ? (
        <View testID="reply-bar" style={[styles.strip, { backgroundColor: colors.fill, marginHorizontal: spacing.md }]}>
          <Icon name="arrow-undo-outline" size={16} color={colors.textMuted} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>{t('chat.replyingTo', { name: quoteName(replyTo) })}</Text>
            <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 12 }}>{replyTo.body ?? (replyTo.image ? t('chat.photo') : t('chat.voiceMessage'))}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('chat.cancelReply')} onPress={() => setReplyTo(null)} hitSlop={8}>
            <Icon name="close" size={18} />
          </Pressable>
        </View>
      ) : null}
      {editing ? (
        <View testID="edit-bar" style={[styles.strip, { backgroundColor: colors.fill, marginHorizontal: spacing.md }]}>
          <Icon name="create-outline" size={16} color={colors.textMuted} />
          <Text style={{ flex: 1, color: colors.text, fontSize: 12, fontWeight: '600' }}>{t('chat.editing')}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('chat.cancelEdit')} onPress={cancelEdit} hitSlop={8}>
            <Icon name="close" size={18} />
          </Pressable>
        </View>
      ) : null}
      {left != null && left > 0 && !editing ? (
        <Text testID="limit-note" style={[styles.limit, { color: colors.textMuted }]}>
          {t('chat.limitNote', { count: left, name: first })}
        </Text>
      ) : null}
      {blocked ? (
        <View testID="limit-wait" style={[styles.wait, { backgroundColor: colors.fill, marginHorizontal: spacing.md }]}>
          <Text style={{ color: colors.textMuted, fontSize: 14 }}>{t('chat.waitFor', { name: first })}</Text>
        </View>
      ) : null}
      {rec.denied ? <DeniedCard onClose={rec.dismissDenied} /> : null}
      {photoDenied ? <PhotoDeniedCard source={photoDenied} onClose={() => setPhotoDenied(null)} /> : null}
      {writeOn && !editing && !blocked && rec.phase === 'idle' ? (
        <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.sm }}>
          <WriteLine
            code={effectiveWriteLang}
            state={write.state}
            canSend={write.state.source === draft.trim()}
            onChip={() => setLangPage({ kind: 'write' })}
            onSend={sendTranslation}
            onRetry={write.retry}
          />
        </View>
      ) : null}
      {blocked ? null : (
      <View style={[styles.composer, { paddingHorizontal: spacing.md, paddingTop: spacing.sm, gap: spacing.sm }]}>
        {rec.phase === 'holding' ? <LockHandle /> : null}
        {rec.hint ? <HoldHint /> : null}
        {rec.phase === 'holding' ? (
          <RecordingBar rec={rec} />
        ) : rec.phase === 'locked' || rec.phase === 'ready' ? (
          <LockedBar rec={rec} />
        ) : (
          <>
            <Pressable accessibilityRole="button" accessibilityLabel={t('chat.addPhoto')} onPress={() => setPlusOpen(true)} style={[styles.round, { backgroundColor: colors.fill }]}>
              <Icon name="add" size={20} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('chat.translateWrite')}
              accessibilityState={{ selected: writeOn }}
              onPress={toggleWrite}
              style={[styles.round, { backgroundColor: writeOn ? colors.translateBg : colors.fill }]}
            >
              <Icon name="language-outline" size={20} color={writeOn ? colors.translate : colors.textMuted} />
            </Pressable>
            <TextInput
              accessibilityLabel={t('chat.message')}
              placeholder={t('chat.message')}
              placeholderTextColor={colors.textMuted}
              value={draft}
              onChangeText={onChange}
              onBlur={() => typing(false)}
              onSubmitEditing={send}
              style={[styles.field, { backgroundColor: colors.fill, color: colors.text, borderRadius: radius.input + 6 }]}
            />
          </>
        )}
        {draft.length === 0 && !editing ? (
          <MicSlot rec={rec} />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={editing ? t('chat.saveEdit') : t('chat.send')}
            accessibilityState={{ disabled: !canSend }}
            disabled={!canSend}
            onPress={send}
            style={[styles.round, { backgroundColor: colors.accent, opacity: canSend ? 1 : 0.4 }]}
          >
            <Icon name={editing ? 'checkmark' : 'arrow-up'} size={20} color={colors.onAccent} />
          </Pressable>
        )}
      </View>
      )}
      {plusOpen ? <PlusMenu onPick={(s) => void choosePhoto(s)} onClose={() => setPlusOpen(false)} /> : null}
      {preview ? <PhotoPreview photo={preview} onSend={sendPhoto} onCancel={() => setPreview(null)} /> : null}
      {viewing ? <PhotoViewer api={api} photos={[viewing]} start={0} onClose={() => setViewing(null)} /> : null}
      {langPage ? (
        <TranslateLanguagePage
          selected={langPage.kind === 'write' ? effectiveWriteLang : inc.entries[langPage.m.id]?.lang ?? myLang}
          mine={langPage.kind === 'write' ? myNative : myLang}
          theirs={theirLang}
          allSwitch={langPage.kind === 'incoming'}
          onPick={pickLanguage}
          onBack={() => setLangPage(null)}
        />
      ) : null}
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
  tip: { position: 'absolute', right: 18, top: 74, width: 220, zIndex: 5, borderRadius: 14, borderWidth: 1, padding: 10, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 16, elevation: 4 },
  date: { alignSelf: 'center', fontSize: 11, fontWeight: '600', marginVertical: 4 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6, marginTop: 6 },
  toast: { alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, fontSize: 13, overflow: 'hidden' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  limit: { fontSize: 12, textAlign: 'center', marginTop: 6 },
  wait: { alignItems: 'center', borderRadius: 999, paddingVertical: 12, marginTop: 6, marginBottom: 26 },
  composer: { flexDirection: 'row', alignItems: 'center', paddingBottom: 26 },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  field: { flex: 1, paddingHorizontal: 14, paddingVertical: 9, fontSize: 14 },
});
