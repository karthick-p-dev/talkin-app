import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ApiClient } from '../api/client';
import { TokenStore } from '../api/tokenStore';
import { ChatScreen } from '../features/chat/ChatScreen';
import { ChatsScreen } from '../features/chats/ChatsScreen';
import { HomeScreen } from '../features/home/HomeScreen';
import { MeScreen } from '../features/me/MeScreen';
import { SettingsScreen } from '../features/me/SettingsScreen';
import { SearchScreen } from '../features/search/SearchScreen';
import { TabBar, TabItem } from '../ui';

export const TABS: TabItem[] = [
  { key: 'home', label: 'Home', icon: 'home-outline' },
  { key: 'search', label: 'Search', icon: 'search-outline' },
  { key: 'chats', label: 'Chats', icon: 'chatbubbles-outline' },
  { key: 'me', label: 'Me', icon: 'person-outline' },
];

export function MainTabs({ api, store, onLoggedOut }: { api: ApiClient; store: TokenStore; onLoggedOut: () => void }) {
  const [active, setActive] = useState('home');
  const [settings, setSettings] = useState(false);
  const [open, setOpen] = useState<{ id: number; name: string; userId?: number } | null>(null);
  return (
    <View style={styles.root}>
      <View style={styles.body}>
        {active === 'home' ? (
          <HomeScreen
            api={api}
            onOpenChat={(id, name, userId) => {
              setOpen({ id, name, userId });
              setActive('chats');
            }}
          />
        ) : null}
        {active === 'search' ? (
          <SearchScreen
            api={api}
            onOpenChat={(id, name, userId) => {
              setOpen({ id, name, userId });
              setActive('chats');
            }}
          />
        ) : null}
        {active === 'chats' && !open ? <ChatsScreen api={api} onOpen={(c, name) => setOpen({ id: c.id, name, userId: c.otherUser?.id })} /> : null}
        {active === 'chats' && open ? <ChatScreen api={api} conversationId={open.id} title={open.name} userId={open.userId} onBack={() => setOpen(null)} /> : null}
        {active === 'me' && !settings ? <MeScreen api={api} onOpenSettings={() => setSettings(true)} /> : null}
        {active === 'me' && settings ? (
          <SettingsScreen api={api} store={store} onBack={() => setSettings(false)} onLoggedOut={onLoggedOut} />
        ) : null}
      </View>
      {open ? null : (
        <View style={styles.bar}>
          <TabBar tabs={TABS} activeKey={active} onChange={setActive} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { flex: 1 },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 14 },
});
