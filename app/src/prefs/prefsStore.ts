import * as SecureStore from 'expo-secure-store';
import { KEY, parsePrefs, Prefs, PrefsStore } from './prefsStore.types';

export type { Prefs, PrefsStore };
export { MemoryPrefsStore } from './prefsStore.types';

export class DevicePrefsStore implements PrefsStore {
  async get() {
    return parsePrefs(await SecureStore.getItemAsync(KEY));
  }
  async set(p: Prefs) {
    await SecureStore.setItemAsync(KEY, JSON.stringify(p));
  }
}
