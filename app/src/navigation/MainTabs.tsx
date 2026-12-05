import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../api/client';
import { TokenStore } from '../api/tokenStore';
import { listConversations } from '../api/chats';
import { publishNewMessage, publishPresence } from '../realtime/presence';
import { publishRoomEvent, ROOM_RESYNC } from '../realtime/roomEvents';
import { initialsOfFace, leaveRoom, RoomItem } from '../api/rooms';
import { ChatSocket } from '../realtime/socket';
import { CallController } from '../features/calls/callController';
import { barVisible, CallOverlay } from '../features/calls/CallOverlay';
import { CallsProvider, useCalls } from '../features/calls/CallsProvider';
import { defaultRtc } from '../features/calls/rtc';
import { ChatScreen } from '../features/chat/ChatScreen';
import { ChatsScreen } from '../features/chats/ChatsScreen';
import { HomeScreen } from '../features/home/HomeScreen';
import { MomentsScreen } from '../features/moments/MomentsScreen';
import { MeScreen } from '../features/me/MeScreen';
import { finishStep, MyProfile } from '../features/me/meApi';
import { getMyProfile } from '../features/profile/profileApi';
import { ProfileSetupScreen } from '../features/profile/ProfileSetupScreen';
import { SettingsScreen } from '../features/me/SettingsScreen';
import { NewRoomScreen } from '../features/rooms/NewRoomScreen';
import { RoomsList } from '../features/rooms/RoomsList';
import { RoomScreen } from '../features/rooms/RoomScreen';
import { RoomPreview } from '../features/rooms/RoomStates';
import { RoomVoice } from '../features/rooms/voice/RoomVoice';
import { useRoomVoice } from '../features/rooms/voice/useRoomVoice';
import { RoomBar } from '../features/rooms/voice/VoiceParts';
import { OtherProfileScreen } from '../features/search/OtherProfileScreen';
import { useT } from '../i18n';
import { useTheme } from '../theme';
import { TabBar, TabItem } from '../ui';

// Labels are i18n keys; MainTabs translates them when it renders the bar.
export const TABS: TabItem[] = [
  { key: 'home', label: 'tabs.home', icon: 'home-outline' },
  { key: 'moments', label: 'tabs.moments', icon: 'images-outline', activeIcon: 'images' },
  { key: 'rooms', label: 'tabs.rooms', icon: 'people-outline', activeIcon: 'people' },
  { key: 'chats', label: 'tabs.chats', icon: 'chatbubbles-outline' },
  { key: 'me', label: 'tabs.me', icon: 'person-outline' },
];

type Layer =
  | { kind: 'profile'; id: number }
  | { kind: 'chat'; id: number; name: string; userId?: number }
  | { kind: 'newroom' }
  | { kind: 'preview'; room: RoomItem };

export function MainTabs({ api, store, onLoggedOut }: { api: ApiClient; store: TokenStore; onLoggedOut: () => void }) {
  const t = useT();
  const [active, setActive] = useState('home');
  const [settings, setSettings] = useState(false);
  const [finishing, setFinishing] = useState<MyProfile | null>(null);
  const [open, setOpen] = useState<{ id: number; name: string; userId?: number } | null>(null);
  const [layers, setLayers] = useState<Layer[]>([]);
  const [myId, setMyId] = useState<number | null>(null);
  const [anyUnread, setAnyUnread] = useState(false);
  const [homeFull, setHomeFull] = useState(false);
  const [settingsFull, setSettingsFull] = useState(false);
  const [roomsKey, setRoomsKey] = useState(0);
  const [session, setSession] = useState<{ id: number; topic?: string } | null>(null);
  const [roomShown, setRoomShown] = useState(false);
  const socket = useRef<ChatSocket | null>(null);
  const rtc = useMemo(() => defaultRtc(), []);
  const roomVoice = useMemo(() => new RoomVoice({ api, rtc, send: (d, b) => socket.current?.send(d, b) ?? false }), [api, rtc]);
  const calls = useMemo(() => new CallController({ api, rtc, send: (d, b) => socket.current?.send(d, b) ?? false }), [api, rtc]);

  useEffect(() => {
    getMyProfile(api).then((m) => setMyId(m.id ?? null), () => {});
  }, [api]);

  // Keep one socket open while the app is open, so others see me online on every screen, not only inside a chat.
  // Skipped in Jest, where no real server listens.
  useEffect(() => {
    if (typeof WebSocket === 'undefined' || process.env.JEST_WORKER_ID) return;
    const presence = new ChatSocket(api, {
      onEvent: (e) => {
        if (e.type === 'message.new') publishNewMessage();
        if (e.type === 'presence' && e.data?.userId != null) publishPresence(Number(e.data.userId), e.data.online === true);
        if (e.type.startsWith('call.')) calls.handleEvent(e);
        if (e.type.startsWith('room.')) publishRoomEvent({ type: e.type, roomId: e.roomId, data: e.data });
      },
      onConnected: () => {
        void calls.reconcile();
        publishRoomEvent({ type: ROOM_RESYNC });
      },
      onDisconnected: () => {},
    });
    socket.current = presence;
    presence.start();
    return () => {
      presence.stop();
      socket.current = null;
    };
  }, [api, calls]);

  useEffect(() => {
    let live = true;
    listConversations(api).then(
      (l) => live && setAnyUnread(Array.isArray(l) && l.some((c) => (c.unreadCount ?? 0) > 0)),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [api, active, open, layers.length]);

  const top = layers[layers.length - 1];
  const pop = () => {
    setLayers((l) => l.slice(0, -1));
  };
  const openRoom = (id: number, topic?: string) => {
    setLayers((l) => {
      const t = l[l.length - 1];
      return t && (t.kind === 'preview' || t.kind === 'newroom') ? l.slice(0, -1) : l;
    });
    if (session && session.id !== id) void leaveRoom(api, session.id).catch(() => {});
    setSession({ id, topic });
    setRoomShown(true);
  };
  const closeRoom = () => {
    setSession(null);
    setRoomShown(false);
    setRoomsKey((k) => k + 1);
  };
  const openChatSheet = (id: number, name: string, userId?: number) => setLayers((l) => [...l, { kind: 'chat', id, name, userId }]);
  const openProfile = (id: number) => {
    if (myId != null && id === myId) {
      setLayers([]);
      setOpen(null);
      setSettings(false);
      setActive('me');
      return;
    }
    setLayers((l) => (l[l.length - 1]?.kind === 'profile' && (l[l.length - 1] as { id: number }).id === id ? l : [...l, { kind: 'profile', id }]));
  };

  if (finishing) {
    return (
      <ProfileSetupScreen
        api={api}
        initial={finishing}
        initialStep={finishStep(finishing)}
        onDone={() => setFinishing(null)}
      />
    );
  }
  return (
    <CallsProvider controller={calls}>
    <CallsShell speakerOk={rtc.supportsSpeaker}>
    <View style={styles.root}>
      <View style={[styles.body, top || roomShown ? styles.hidden : null]}>
        {active === 'home' ? <HomeScreen api={api} onOpenProfile={openProfile} onOpenChat={openChatSheet} onFullScreen={setHomeFull} /> : null}
        {active === 'moments' ? <MomentsScreen api={api} onOpenProfile={openProfile} onFullScreen={setHomeFull} /> : null}
        {active === 'rooms' ? (
          <View style={styles.body}>
            <RoomsTab api={api} roomsKey={roomsKey} onNewRoom={() => setLayers((l) => [...l, { kind: 'newroom' }])} onPreview={(room) => setLayers((l) => [...l, { kind: 'preview', room }])} onOpenRoom={openRoom} />
          </View>
        ) : null}
        {active === 'chats' && !open ? (
          <ChatsScreen
            api={api}
            onOpenProfile={openProfile}
            onOpen={(c, name) => setOpen({ id: c.id, name, userId: c.otherUser?.id })} />
        ) : null}
        {active === 'chats' && open ? (
          <ChatScreen api={api} conversationId={open.id} title={open.name} userId={open.userId} onOpenProfile={openProfile} onBack={() => setOpen(null)} />
        ) : null}
        {active === 'me' && !settings ? <MeScreen api={api} onOpenSettings={() => setSettings(true)} onOpenProfile={openProfile} onFinishProfile={setFinishing} /> : null}
        {active === 'me' && settings ? (
          <SettingsScreen api={api} store={store} onBack={() => setSettings(false)} onLoggedOut={onLoggedOut} onFullScreen={setSettingsFull} />
        ) : null}
      </View>
      {session ? (
        <View style={[StyleSheet.absoluteFill, roomShown && !top ? null : styles.hidden]} testID="room-sheet">
          <RoomScreen
            key={session.id}
            api={api}
            roomId={session.id}
            myId={myId}
            topic={session.topic}
            voice={roomVoice}
            onBack={closeRoom}
            onMinimize={() => setRoomShown(false)}
            onGone={() => setRoomShown(true)}
            onOpenProfile={openProfile}
          />
        </View>
      ) : null}
      {top?.kind === 'newroom' ? (
        <View style={StyleSheet.absoluteFill} testID="newroom-sheet">
          <NewRoomScreen api={api} onCancel={pop} onCreated={openRoom} />
        </View>
      ) : null}
      {top?.kind === 'preview' ? (
        <View style={StyleSheet.absoluteFill} testID="preview-sheet">
          <RoomPreview api={api} room={top.room} onBack={pop} onJoined={(id) => openRoom(id, top.room.topic)} />
        </View>
      ) : null}
      {top?.kind === 'profile' ? (
        <View style={StyleSheet.absoluteFill} testID="profile-sheet">
          <OtherProfileScreen key={`p${top.id}-${layers.length}`} api={api} userId={top.id} onBack={pop} onOpenChat={openChatSheet} onOpenProfile={openProfile} />
        </View>
      ) : null}
      {top?.kind === 'chat' ? (
        <View style={StyleSheet.absoluteFill} testID="chat-sheet">
          <ChatScreen api={api} conversationId={top.id} title={top.name} userId={top.userId} onOpenProfile={openProfile} onBack={pop} />
        </View>
      ) : null}
      {session && !roomShown && !top ? (
        <View style={[styles.roomBar, { bottom: open || settingsFull || ((active === 'home' || active === 'moments') && homeFull) ? 14 : 92 }]}>
          <RoomBarHost voice={roomVoice} topic={session.topic} onOpen={() => setRoomShown(true)} onLeave={async () => { await leaveRoom(api, session.id).catch(() => {}); closeRoom(); }} />
        </View>
      ) : null}
      {open || top || roomShown || settingsFull || ((active === 'home' || active === 'moments') && homeFull) ? null : (
        <View style={styles.bar}>
          <TabBar tabs={TABS.map((tab) => ({ ...tab, label: t(tab.label), ...(tab.key === 'chats' ? { dot: anyUnread } : {}) }))} activeKey={active} onChange={(k) => { setLayers([]); setActive(k); }} />
        </View>
      )}
    </View>
    </CallsShell>
    </CallsProvider>
  );
}

function RoomBarHost({ voice, topic, onOpen, onLeave }: { voice: RoomVoice; topic?: string; onOpen: () => void; onLeave: () => void }) {
  const t = useT();
  const vs = useRoomVoice(voice);
  const room = vs.room;
  const seated = (room?.members ?? []).filter((m) => m.role !== 'WATCHER');
  const names = voice.talkingNames;
  const talking = vs.talking.includes(vs.myId ?? -1) ? [t('nav.you'), ...names] : names;
  const line = talking.length ? t('nav.talking', { count: talking.length, names: talking.slice(0, 2).join(', ') }) : room?.voice && room.myRole === 'WATCHER' ? t('nav.waitingHost') : t('nav.inParty', { count: seated.length });
  return (
    <RoomBar
      topic={room?.topic ?? topic ?? t('tabs.rooms')}
      faces={seated.map((m) => ({ initials: initialsOfFace(m.user), color: m.user.avatar?.color }))}
      line={line}
      voice={room?.voice === true && room.myRole != null && room.myRole !== 'WATCHER'}
      muted={vs.muted}
      locked={vs.locked}
      onOpen={onOpen}
      onMic={() => void voice.toggleMute()}
      onLeave={onLeave}
    />
  );
}

function RoomsTab({ api, roomsKey, onNewRoom, onPreview, onOpenRoom }: { api: ApiClient; roomsKey: number; onNewRoom: () => void; onPreview: (room: RoomItem) => void; onOpenRoom: (id: number, topic?: string) => void }) {
  const t = useT();
  const { colors, spacing } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <Text style={[styles.title, { color: colors.text, marginHorizontal: spacing.lg, marginTop: spacing.xl }]}>{t('tabs.rooms')}</Text>
      <RoomsList api={api} reloadKey={roomsKey} onNewRoom={onNewRoom} onPreview={onPreview} onOpenRoom={onOpenRoom} />
    </View>
  );
}

// Pushes the app down under the green bar and draws the call screens above everything else.
function CallsShell({ speakerOk, children }: { speakerOk: boolean; children: ReactNode }) {
  const { state } = useCalls();
  return (
    <View style={styles.root}>
      <View style={[styles.root, barVisible(state) ? styles.underBar : null]}>{children}</View>
      <CallOverlay speakerOk={speakerOk} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  title: { fontSize: 30, fontWeight: '700' },
  body: { flex: 1 },
  hidden: { display: 'none' },
  underBar: { paddingTop: 54 },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 14 },
  roomBar: { position: 'absolute', left: 0, right: 0 },
});
