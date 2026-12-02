import { TokenStore, Tokens } from './tokenStore';

// Web build only (Metro picks this file for web). expo-secure-store has no web version.
// sessionStorage: tokens are gone when the tab closes. Web is for dev preview and admin only.
const KEY = 'talkin.tokens';

type KeyValue = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export class SecureTokenStore implements TokenStore {
  constructor(private storage: KeyValue = globalThis.sessionStorage) {}

  async get(): Promise<Tokens | null> {
    const raw = this.storage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Tokens) : null;
  }
  async set(tokens: Tokens) {
    this.storage.setItem(KEY, JSON.stringify(tokens));
  }
  async clear() {
    this.storage.removeItem(KEY);
  }
}
