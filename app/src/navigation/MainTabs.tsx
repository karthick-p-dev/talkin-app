import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ApiClient } from '../api/client';
import { ChatsScreen } from '../features/chats/ChatsScreen';
import { HomeScreen } from '../features/home/HomeScreen';
import { TabBar, TabItem } from '../ui';

export const TABS: TabItem[] = [
  { key: 'home', label: 'Home', icon: 'home-outline' },
  { key: 'search', label: 'Search', icon: 'search-outline' },
  { key: 'chats', label: 'Chats', icon: 'chatbubbles-outline' },
  { key: 'me', label: 'Me', icon: 'person-outline' },
];

export function MainTabs({ api }: { api: ApiClient }) {
  const [active, setActive] = useState('home');
  return (
    <View style={styles.root}>
      <View style={styles.body}>
        {active === 'home' ? <HomeScreen api={api} onOpenChat={() => setActive('chats')} /> : null}
        {active === 'chats' ? <ChatsScreen api={api} /> : null}
      </View>
      <View style={styles.bar}>
        <TabBar tabs={TABS} activeKey={active} onChange={setActive} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { flex: 1 },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 14 },
});
