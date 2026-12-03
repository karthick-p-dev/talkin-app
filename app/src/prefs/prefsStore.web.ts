import { KEY, parsePrefs, Prefs, PrefsStore } from './prefsStore.types';

export type { Prefs, PrefsStore };
export { MemoryPrefsStore } from './prefsStore.types';

// Web build only: expo-secure-store has no web version, so prefs live in localStorage.
export class DevicePrefsStore implements PrefsStore {
  async get() {
    return parsePrefs(globalThis.localStorage.getItem(KEY));
  }
  async set(p: Prefs) {
    globalThis.localStorage.setItem(KEY, JSON.stringify(p));
  }
}
