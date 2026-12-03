import * as SecureStore from 'expo-secure-store';
import { Appearance, AppearanceStore, KEY, parseAppearance } from './appearanceStore.types';

export type { Appearance, AppearanceStore };
export { MemoryAppearanceStore } from './appearanceStore.types';

export class DeviceAppearanceStore implements AppearanceStore {
  async get() {
    return parseAppearance(await SecureStore.getItemAsync(KEY));
  }
  async set(mode: Appearance) {
    await SecureStore.setItemAsync(KEY, mode);
  }
}
