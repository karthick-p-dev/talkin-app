import { Appearance, AppearanceStore, KEY, parseAppearance } from './appearanceStore.types';

export type { Appearance, AppearanceStore };
export { MemoryAppearanceStore } from './appearanceStore.types';

type KeyValue = Pick<Storage, 'getItem' | 'setItem'>;

// Web build only: expo-secure-store has no web version, so the choice lives in localStorage.
export class DeviceAppearanceStore implements AppearanceStore {
  constructor(private storage: KeyValue = globalThis.localStorage) {}
  async get() {
    return parseAppearance(this.storage.getItem(KEY));
  }
  async set(mode: Appearance) {
    this.storage.setItem(KEY, mode);
  }
}
