import * as SecureStore from 'expo-secure-store';
import { TokenStore, Tokens } from './tokenStore';

const KEY = 'talkin.tokens';

export class SecureTokenStore implements TokenStore {
  async get(): Promise<Tokens | null> {
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? (JSON.parse(raw) as Tokens) : null;
  }
  async set(tokens: Tokens) {
    await SecureStore.setItemAsync(KEY, JSON.stringify(tokens));
  }
  async clear() {
    await SecureStore.deleteItemAsync(KEY);
  }
}
