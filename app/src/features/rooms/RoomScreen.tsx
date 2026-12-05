import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { blockUser } from '../../api/people';
import {
  endRoom, errorCode, errorText, getRoom, initialsOfFace, leaveRoom, lowerHand, MemberAction, memberAction, MESSAGE_MAX, nameOfFace,
  muteMember, raiseHand, reportRoom, RoomDetail, RoomMember, RoomMessage, roomMessages, SEATS, sendRoomMessage, setAutoAccept, WATCHERS,
} from '../../api/rooms';
import { onRoomEvent, ROOM_RESYNC } from '../../realtime/roomEvents';
import { useT } from '../../i18n';
import { useTheme } from '../../theme';
import { Avatar, Icon } from '../../ui';
import { defaultRtc } from '../calls/rtc';
import { BlockSheet, ReportSheet } from '../moments/Sheets';
import { usePrefs } from '../../prefs';
import { TranslatableText } from '../chat/translate/TranslatableText';
import { TranslateLanguagePage } from '../chat/translate/TranslateLanguagePage';
import { WriteLine } from '../chat/translate/TranslateParts';
import { useWriteTranslate } from '../chat/translate/useWriteTranslate';
import { getMe, MyProfile } from '../me/meApi';
import { PartyRulesSheet, PersonAction, ProfileDrawer, RulesCard, WaitingRow } from './PartyParts';
import { EndRoomSheet } from './RoomSheets';
import { RoomEndState } from './RoomStates';
import { EXPIRY_WARNING_MS, remainingMs, roomSubtitle, timeLeftText } from './roomText';
import { RoomVoice } from './voice/RoomVoice';
import { useRoomVoice } from './voice/useRoomVoice';
import { MicButton, openSettings, StatusCard } from './voice/VoiceParts';

type Line = { key: string; msg: RoomMessage } | { key: string; sys: string };
type Sheet = { kind: 'person' | 'report' | 'block'; member: RoomMember } | { kind: 'end' } | { kind: 'rules' } | null;

interface Props {
  api: ApiClient;
  roomId: number;
  myId: number | null;
  topic?: string;
  onBack: () => void;
  onOpenProfile?: (id: number) => void;
  voice?: RoomVoice;
  onMinimize?: () => void;
  onGone?: () => void;
}

let sendCounter = 0;

export function RoomScreen({ api, roomId, myId, topic, onBack, voice, onMinimize, onGone }: Props) {
  const t = useT();
  const { colors, spacing } = useTheme();
  const [roomData, setRoom] = useState<RoomDetail | null>(null);
  const rv = useMemo(() => voice ?? new RoomVoice({ api, rtc: defaultRtc(), send: () => false }), [voice, api]);
  const vs = useRoomVoice(rv);
  const room = vs.room && roomData && vs.room.id === roomData.id ? vs.room : roomData;
  const [gone, setGone] = useState<'removed' | 'ended' | 'time_up' | null>(null);
  const [failed, setFailed] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [older, setOlder] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [expiring, setExpiring] = useState(false);
  const [endsAtLive, setEndsAtLive] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const { prefs, update: updatePrefs } = usePrefs();
  const [meP, setMeP] = useState<MyProfile | null>(null);
  const [writeOn, setWriteOn] = useState(false);
  const [writeLang, setWriteLang] = useState<string | null>(null);
  const [writePage, setWritePage] = useState(false);
  const [wrote, setWrote] = useState<Record<number, string>>({});
  const rulesAsked = useRef(false);
  const roomRef = useRef<RoomDetail | null>(null);
  const list = useRef<FlatList<Line>>(null);

  const refresh = useCallback(async () => {
    try {
      const d = await getRoom(api, roomId);
      roomRef.current = d;
      setRoom(d);
      setFailed(false);
      if (d.state === 'ENDED') setGone('ended');
    } catch (e) {
      const code = errorCode(e);
      if (code === 'REMOVED') setGone('removed');
      else if (code === 'NOT_FOUND') setGone('ended');
      else setFailed(true);
    }
  }, [api, roomId]);

  const loadMessages = useCallback(async () => {
    try {
      const p = await roomMessages(api, roomId);
      setOlder(p.nextBefore);
      setLines((cur) => {
        const have = new Set(p.items.map((m) => m.id));
        const keep = cur.filter((l) => !('msg' in l) || !have.has(l.msg.id));
        return [...p.items.map((m) => ({ key: `m${m.id}`, msg: m })), ...keep.filter((l) => 'sys' in l || !p.items.length || l.msg.id > p.items[p.items.length - 1].id)];
      });
    } catch {
      // not a member yet, or gone: the room load decides what to show
    }
  }, [api, roomId]);

  useEffect(() => {
    void refresh();
    void loadMessages();
  }, [refresh, loadMessages]);

  useEffect(() => {
    getMe(api).then(setMeP, () => {});
  }, [api]);

  useEffect(() => {
    rv.open(roomId);
    return () => rv.end();
  }, [rv, roomId]);

  useEffect(() => {
    if (roomData) rv.sync(roomData, myId);
  }, [rv, roomData, myId]);

  useEffect(() => {
    if (!gone) return;
    rv.end();
    onGone?.();
  }, [gone, rv, onGone]);

  useEffect(() => {
    const addLine = (l: Line) => setLines((cur) => (cur.some((x) => x.key === l.key) ? cur : [...cur, l]));
    return onRoomEvent((e) => {
      if (e.type === ROOM_RESYNC) {
        void refresh();
        void loadMessages();
        return;
      }
      if (e.roomId !== roomId) return;
      if (e.type === 'room.message') {
        const m = e.data?.message as RoomMessage | undefined;
        if (m) addLine({ key: `m${m.id}`, msg: m });
        return;
      }
      if (e.type === 'room.ended') {
        setGone(e.data?.reason === 'time_up' ? 'time_up' : 'ended');
        return;
      }
      if (e.type === 'room.expiring') {
        setExpiring(true);
        if (typeof e.data?.endsAt === 'string') setEndsAtLive(e.data.endsAt);
        return;
      }
      if (e.type === 'room.removed') {
        setGone('removed');
        return;
      }
      if (e.type === 'room.member_joined') {
        const who = (e.data?.member as RoomMember | undefined)?.user;
        const joined = e.data?.member as RoomMember | undefined;
        if (who) addLine({ key: `j${who.userId}-${Date.now()}`, sys: t(roomRef.current?.voice && joined?.role === 'WATCHER' ? 'rooms.sys.joinedWaiting' : 'rooms.sys.joined', { name: nameOfFace(who) }) });
      }
      if (e.type === 'room.member_left') {
        const id = Number(e.data?.userId);
        const who = roomRef.current?.members.find((m) => m.user.userId === id)?.user;
        if (who) addLine({ key: `l${id}-${Date.now()}`, sys: t('rooms.sys.left', { name: nameOfFace(who) }) });
      }
      void refresh();
    });
  }, [roomId, refresh, loadMessages, t]);

  useEffect(() => {
    list.current?.scrollToEnd({ animated: false });
  }, [lines.length]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);

  const mine = room?.myRole ?? null;
  const left = remainingMs(endsAtLive ?? room?.endsAt, now);
  const warn = expiring || (left != null && left <= EXPIRY_WARNING_MS);

  useEffect(() => {
    if (mine == null || gone || rulesAsked.current || prefs.partyRulesSeen) return;
    rulesAsked.current = true;
    setSheet({ kind: 'rules' });
  }, [mine, gone, prefs.partyRulesSeen]);
  const isManager = mine === 'HOST' || mine === 'COHOST';
  const watching = mine === 'WATCHER';
  const isVoice = room?.voice === true;
  const me = (room?.members ?? []).find((m) => m.user.userId === myId);
  const silenced = !isVoice && !!me?.muted;
  const canType = mine != null && !watching && room?.state === 'LIVE' && !silenced;
  const myLang = meP ? meP.translateTo || meP.nativeLang || null : null;
  const effectiveWriteLang = writeLang ?? room?.language ?? null;
  const write = useWriteTranslate(api, draft, effectiveWriteLang, writeOn && canType);
  const seated = (room?.members ?? []).filter((m) => m.role !== 'WATCHER');
  const watchers = (room?.members ?? []).filter((m) => m.role === 'WATCHER');
  const failedLinks = isVoice ? seated.filter((m) => vs.links[m.user.userId] === 'failed') : [];
  const myWatchIndex = watchers.findIndex((m) => m.user.userId === myId);
  const iRaised = myWatchIndex >= 0 && watchers[myWatchIndex].handRaised;

  async function act(fn: () => Promise<unknown>, fallback: string) {
    setNote(null);
    try {
      await fn();
      await refresh();
    } catch (e) {
      setNote(errorText(e, fallback));
      void refresh();
    }
  }

  async function leave() {
    try {
      await leaveRoom(api, roomId);
    } catch {
      // already out: closing the screen is still right
    }
    onBack();
  }

  async function send() {
    const body = draft.trim();
    if (!body || !canType) return;
    setDraft('');
    setNote(null);
    try {
      const m = await sendRoomMessage(api, roomId, body, `c${Date.now()}-${sendCounter++}`);
      setLines((cur) => (cur.some((x) => x.key === `m${m.id}`) ? cur : [...cur, { key: `m${m.id}`, msg: m }]));
    } catch (e) {
      setDraft(body);
      setNote(errorText(e, t('rooms.errors.send')));
    }
  }

  async function sendTranslation() {
    const typed = draft.trim();
    if (!canType || write.state.status !== 'ok' || write.state.source !== typed || !write.state.text.trim() || !typed) return;
    setDraft('');
    setNote(null);
    try {
      const m = await sendRoomMessage(api, roomId, write.state.text, `c${Date.now()}-${sendCounter++}`);
      setWrote((cur) => ({ ...cur, [m.id]: typed }));
      setLines((cur) => (cur.some((x) => x.key === `m${m.id}`) ? cur : [...cur, { key: `m${m.id}`, msg: m }]));
    } catch (e) {
      setDraft(typed);
      setNote(errorText(e, t('rooms.errors.send')));
    }
  }

  async function showOlder() {
    if (older == null) return;
    try {
      const p = await roomMessages(api, roomId, older);
      setOlder(p.nextBefore);
      setLines((cur) => [...p.items.map((m) => ({ key: `m${m.id}`, msg: m })), ...cur.filter((l) => !('msg' in l) || !p.items.some((m) => m.id === l.msg.id))]);
    } catch {
      setNote(t('rooms.errors.older'));
    }
  }

  async function pick(a: PersonAction, member: RoomMember) {
    const id = member.user.userId;
    setSheet(null);
    if (a === 'report') setSheet({ kind: 'report', member });
    else if (a === 'block') setSheet({ kind: 'block', member });
    else if (a === 'mute' || a === 'mute_lock') await act(() => muteMember(api, roomId, id, a === 'mute_lock'), t('rooms.errors.mute'));
    else if (a === 'accept' || a === 'decline') await act(() => memberAction(api, roomId, id, a), a === 'accept' ? t('rooms.errors.accept') : t('rooms.errors.decline'));
    else if (a === 'unmute') await act(() => memberAction(api, roomId, id, 'unmute'), t('rooms.errors.unmute'));
    else await act(() => memberAction(api, roomId, id, a as MemberAction), t('rooms.errors.generic'));
  }

  async function report(member: RoomMember, reason: string) {
    setSheet(null);
    try {
      await reportRoom(api, roomId, reason, member.user.userId);
      setNote(t('rooms.report.thanks'));
    } catch (e) {
      setNote(errorText(e, t('rooms.errors.report')));
    }
  }

  async function block(member: RoomMember) {
    setSheet(null);
    try {
      await blockUser(api, member.user.userId);
      setNote(t('rooms.blocked', { name: nameOfFace(member.user) }));
      void refresh();
    } catch {
      setNote(t('rooms.errors.block'));
    }
  }

  if (gone) return <RoomEndState kind={gone} topic={room?.topic ?? topic} onBack={onBack} />;
  if (!room) {
    return (
      <View style={[styles.fill, { backgroundColor: colors.surface, padding: spacing.xl, paddingTop: 60 }]}>
        <Text style={{ color: failed ? colors.danger : colors.textMuted }}>{failed ? t('rooms.errors.load') : t('rooms.loading')}</Text>
        {failed ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('rooms.backToParty')} onPress={onBack} style={{ marginTop: spacing.md }}>
            <Text style={{ color: colors.text, fontWeight: '600' }}>{t('rooms.backToParty')}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }
  const slots = Array.from({ length: SEATS }, (_, i) => seated[i] ?? null);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.fill, { backgroundColor: colors.surface }]} testID="room-screen">
      <View style={[styles.head, { paddingHorizontal: spacing.md }]}>
        {onMinimize ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('rooms.minimise')} onPress={onMinimize} hitSlop={8}>
            <Icon name="chevron-down" size={22} />
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>
          <TranslatableText api={api} text={room.topic} kind="topic" small mine={mine === 'HOST'} myLang={myLang} numberOfLines={1} style={{ color: colors.text, fontWeight: '700', fontSize: 15 }} />
          {left != null ? (
            <Text testID="party-time" style={{ color: warn ? colors.danger : colors.textMuted, fontSize: 11, fontWeight: warn ? '700' : '400' }}>{timeLeftText(left)}</Text>
          ) : null}
          <Text testID="room-subtitle" style={{ color: colors.textMuted, fontSize: 11 }}>{roomSubtitle(room, watching)}</Text>
        </View>
        {mine === 'HOST' ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('rooms.endParty')} onPress={() => setSheet({ kind: 'end' })} style={[styles.pill, { backgroundColor: colors.fill }]}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>{t('rooms.endParty')}</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel={t('rooms.leave')} onPress={leave} style={[styles.pill, { backgroundColor: 'rgba(255,59,48,0.12)' }]}>
          <Text style={{ color: colors.danger, fontWeight: '700', fontSize: 12 }}>{t('rooms.leave')}</Text>
        </Pressable>
      </View>

      <View testID="seats" style={[styles.stage, { borderBottomColor: colors.glassBorder }]}>
        {slots.map((m, i) =>
          m ? (
            <Pressable
              key={m.user.userId}
              testID="seat"
              accessibilityRole="button"
              accessibilityLabel={t('rooms.seat', { name: nameOfFace(m.user) })}
              onPress={() => setSheet({ kind: 'person', member: m })}
              style={styles.seat}
            >
              <View style={[styles.ring, vs.talking.includes(m.user.userId) && !m.muted ? { borderColor: colors.onlineDot } : null]} testID={vs.talking.includes(m.user.userId) && !m.muted ? 'talking-ring' : undefined}>
                <Avatar size={42} initials={initialsOfFace(m.user)} color={m.user.avatar?.color} />
                {m.role === 'HOST' ? <Text testID="crown" style={styles.crown}>👑</Text> : null}
                {isVoice && (m.user.userId === myId ? vs.muted : !!m.muted) ? (
                  <View testID="mic-off-badge" style={[styles.badge, { backgroundColor: colors.danger, right: -2, bottom: -2 }]}>
                    <Icon name="mic-off" size={10} color="#FFFFFF" />
                  </View>
                ) : null}
                {vs.links[m.user.userId] === 'failed' ? (
                  <View testID="link-failed-badge" style={[styles.badge, { backgroundColor: '#FF9500', right: -2, top: -2 }]}>
                    <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 10 }}>!</Text>
                  </View>
                ) : null}
              </View>
              <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 10 }}>{m.user.userId === myId ? t('rooms.you') : nameOfFace(m.user)}</Text>
            </Pressable>
          ) : (
            <View key={`free${i}`} testID="seat-free" style={styles.seat}>
              <View style={[styles.empty, { borderColor: colors.textMuted, backgroundColor: colors.fill }]}>
                <Text style={{ color: colors.textMuted, fontSize: 16 }}>+</Text>
              </View>
              <Text style={{ color: colors.textMuted, fontSize: 10 }}>{t('rooms.free')}</Text>
            </View>
          ),
        )}
      </View>

      {failedLinks.map((m) => (
        <StatusCard
          key={`fail${m.user.userId}`}
          testID="link-failed-card"
          icon="warning-outline"
          title={t('rooms.link.title', { name: nameOfFace(m.user) })}
          text={t('rooms.link.text')}
          action={t('rooms.link.retry')}
          onAction={() => rv.retry(m.user.userId)}
        />
      ))}

      {isVoice && vs.mutedBy && !vs.locked && !watching ? (
        <StatusCard testID="muted-card" icon="mic-off-outline" tone="danger" title={t('rooms.mutedCard.title', { name: vs.mutedBy.name })} text={t('rooms.mutedCard.text')} action={t('rooms.mic.unmute')} onAction={() => void rv.toggleMute()} />
      ) : null}

      {isVoice && vs.askingMic && !watching ? (
        <StatusCard testID="mic-ask-card" icon="mic-outline" title={t('rooms.micAsk.title')} text={t('rooms.micAsk.text')} />
      ) : null}

      {isVoice && vs.micDenied && !vs.askingMic && !watching ? (
        <StatusCard
          testID="mic-denied-card"
          icon="mic-off-outline"
          tone="danger"
          title={t('rooms.micDenied.title')}
          text={t('rooms.micDenied.text')}
          action={t('rooms.micDenied.action')}
          onAction={openSettings}
        />
      ) : null}

      {warn ? <StatusCard testID="expiring-card" icon="time-outline" tone="danger" title={t('rooms.expiring')} /> : null}

      <WaitingRow
        watchers={watchers}
        canManage={isManager}
        isHost={mine === 'HOST'}
        voice={isVoice}
        autoAccept={room.autoAccept}
        onOpen={(m) => setSheet({ kind: 'person', member: m })}
        onAccept={(m) => act(() => memberAction(api, roomId, m.user.userId, 'accept'), t('rooms.errors.accept'))}
        onAuto={(on) => act(() => setAutoAccept(api, roomId, on), t('rooms.errors.auto'))}
      />

      {watching && isVoice ? (
        <StatusCard testID="waiting-card" icon="time-outline" title={t('rooms.waitingHost.title')} text={t('rooms.waitingHost.text', { name: nameOfFace(room.host) })} />
      ) : null}

      {watching && !isVoice ? (
        <View testID="watch-strip" style={[styles.banner, { backgroundColor: colors.surface, borderColor: colors.glassBorder }]}>
          <Text style={{ color: colors.text, fontSize: 12.5, flex: 1 }}>
            {t('rooms.watchStrip', { fill: `${watchers.length}/${WATCHERS}`, place: myWatchIndex + 1 })}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={iRaised ? t('rooms.hand.lower') : t('rooms.hand.raise')}
            onPress={() => act(() => (iRaised ? lowerHand(api, roomId) : raiseHand(api, roomId)), t('rooms.errors.hand'))}
            style={[styles.ok, { backgroundColor: colors.accent, flexDirection: 'row', gap: 4 }]}
          >
            <Text style={{ fontSize: 12 }}>✋</Text>
            <Text style={{ color: colors.onAccent, fontWeight: '700', fontSize: 12 }}>{iRaised ? t('rooms.hand.lower') : t('rooms.hand.raise')}</Text>
          </Pressable>
        </View>
      ) : null}

      <RulesCard onOpen={() => setSheet({ kind: 'rules' })} />

      <FlatList
        ref={list}
        testID="room-chat"
        style={styles.fill}
        contentContainerStyle={{ padding: spacing.md, gap: 7, flexGrow: 1, justifyContent: 'flex-end' }}
        data={lines}
        keyExtractor={(l) => l.key}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
        ListHeaderComponent={
          <>
            {older != null ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('rooms.earlier')} onPress={showOlder} style={{ alignSelf: 'center', padding: 6 }}>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>{t('rooms.earlier')}</Text>
              </Pressable>
            ) : null}
            {watching && !isVoice ? (
              <Text style={[styles.sys, { color: colors.textMuted }]}>{t('rooms.watchNote')}</Text>
            ) : null}
          </>
        }
        renderItem={({ item }) =>
          'sys' in item ? (
            <Text style={[styles.sys, { color: colors.textMuted }]}>{item.sys}</Text>
          ) : (
            <View style={styles.msg}>
              <Avatar size={22} initials={initialsOfFace(item.msg.sender)} color={item.msg.sender.avatar?.color} />
              <View style={[styles.bub, { backgroundColor: colors.fill }]}>
                <TranslatableText
                  api={api}
                  text={item.msg.body}
                  kind="message"
                  mine={item.msg.senderId === myId}
                  myLang={myLang}
                  theirLang={room.language}
                  auto={meP != null && meP.autoTranslate !== false}
                  style={{ color: colors.text, fontSize: 12.5 }}
                  prefix={<Text style={{ fontWeight: '700', fontSize: 11.5 }}>{`${item.msg.senderId === myId ? t('rooms.you') : nameOfFace(item.msg.sender)}  `}</Text>}
                />
                {prefs.showYouWrote && wrote[item.msg.id] ? (
                  <Text testID="you-wrote" style={{ color: colors.textMuted, opacity: 0.8, fontSize: 11, marginTop: 3 }}>{t('rooms.youWrote', { text: wrote[item.msg.id] })}</Text>
                ) : null}
              </View>
            </View>
          )
        }
      />

      {note ? <Text accessibilityRole="alert" style={{ color: colors.textMuted, fontSize: 12, paddingHorizontal: spacing.lg, paddingBottom: 4 }}>{note}</Text> : null}

      {isVoice && vs.locked && !watching ? (
        <Text testID="muted-by-host" style={{ color: colors.textMuted, fontSize: 11, textAlign: 'right', paddingHorizontal: spacing.lg }}>{t('rooms.mic.lockedByHost')}</Text>
      ) : null}

      {writeOn && canType ? (
        <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.sm }}>
          <WriteLine
            code={effectiveWriteLang}
            state={write.state}
            canSend={write.state.source === draft.trim()}
            onChip={() => setWritePage(true)}
            onSend={() => void sendTranslation()}
            onRetry={write.retry}
          />
        </View>
      ) : null}

      <View style={[styles.bar, { borderTopColor: colors.glassBorder, paddingHorizontal: spacing.md }]}>
        {canType ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('rooms.translateWrite')}
            accessibilityState={{ selected: writeOn }}
            onPress={() => setWriteOn((on) => !on)}
            style={[styles.send, { backgroundColor: writeOn ? colors.translateBg : colors.fill }]}
          >
            <Icon name="language-outline" size={20} color={writeOn ? colors.translate : colors.textMuted} />
          </Pressable>
        ) : null}
        <TextInput
          accessibilityLabel={t('rooms.message')}
          placeholder={canType ? t('rooms.ph.say') : silenced ? t('rooms.ph.muted') : isVoice && watching ? t('rooms.ph.waiting') : t('rooms.ph.watchers')}
          placeholderTextColor={colors.textMuted}
          editable={!!canType}
          maxLength={MESSAGE_MAX}
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={send}
          style={[styles.field, { backgroundColor: colors.fill, color: colors.text, opacity: canType ? 1 : 0.7 }]}
        />
        {canType ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('rooms.send')}
            accessibilityState={{ disabled: !draft.trim() }}
            disabled={!draft.trim()}
            onPress={send}
            style={[styles.send, { backgroundColor: colors.accent, opacity: draft.trim() ? 1 : 0.4 }]}
          >
            <Icon name="arrow-up" size={18} color={colors.onAccent} />
          </Pressable>
        ) : null}
        {isVoice && !watching && mine != null ? <MicButton muted={vs.muted} locked={vs.locked} onPress={() => void rv.toggleMute()} /> : null}
      </View>

      {writePage ? (
        <Modal visible animationType="slide" onRequestClose={() => setWritePage(false)}>
          <View style={{ flex: 1, paddingTop: spacing.lg }}>
            <TranslateLanguagePage
              selected={effectiveWriteLang}
              mine={meP?.nativeLang ?? null}
              theirs={room.language}
              allSwitch={false}
              onPick={(code) => {
                setWriteLang(code);
                setWritePage(false);
              }}
              onBack={() => setWritePage(false)}
            />
          </View>
        </Modal>
      ) : null}
      {sheet?.kind === 'person' ? (
        <ProfileDrawer api={api} member={sheet.member} myId={myId} myRole={mine} voice={isVoice} onPick={(a) => pick(a, sheet.member)} onClose={() => setSheet(null)} />
      ) : null}
      {sheet?.kind === 'rules' ? (
        <PartyRulesSheet
          onClose={() => {
            setSheet(null);
            updatePrefs({ partyRulesSeen: true });
          }}
        />
      ) : null}
      {sheet?.kind === 'report' ? (
        <ReportSheet
          name={nameOfFace(sheet.member.user)}
          title={t('rooms.report.title', { name: nameOfFace(sheet.member.user) })}
          note={t('rooms.report.note')}
          onReport={(r) => report(sheet.member, r)}
          onCancel={() => setSheet(null)}
        />
      ) : null}
      {sheet?.kind === 'block' ? <BlockSheet name={nameOfFace(sheet.member.user)} onBlock={() => block(sheet.member)} onCancel={() => setSheet(null)} /> : null}
      {sheet?.kind === 'end' ? (
        <EndRoomSheet
          onEnd={async () => {
            setSheet(null);
            await act(() => endRoom(api, roomId), t('rooms.errors.end'));
          }}
          onCancel={() => setSheet(null)}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 44, paddingBottom: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, height: 32, borderRadius: 16 },
  stage: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, paddingTop: 6, paddingBottom: 10, rowGap: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  seat: { width: '20%', alignItems: 'center', gap: 3 },
  ring: { borderWidth: 2.5, borderColor: 'transparent', borderRadius: 30, padding: 1 },
  badge: { position: 'absolute', width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  crown: { position: 'absolute', left: -2, top: -8, fontSize: 12 },
  empty: { width: 42, height: 42, borderRadius: 21, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, marginTop: 8, padding: 10, borderRadius: 14, borderWidth: 1 },
  ok: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, alignItems: 'center' },
  sys: { alignSelf: 'center', fontSize: 11, textAlign: 'center' },
  msg: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
  bub: { borderRadius: 12, paddingHorizontal: 9, paddingVertical: 5, maxWidth: '85%' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8, paddingBottom: 22, borderTopWidth: StyleSheet.hairlineWidth },
  field: { flex: 1, height: 36, borderRadius: 18, paddingHorizontal: 12, fontSize: 13 },
  send: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
