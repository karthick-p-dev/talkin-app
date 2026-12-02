export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

export interface TokenStore {
  get(): Promise<Tokens | null>;
  set(tokens: Tokens): Promise<void>;
  clear(): Promise<void>;
}

export class MemoryTokenStore implements TokenStore {
  private tokens: Tokens | null = null;
  async get() {
    return this.tokens;
  }
  async set(tokens: Tokens) {
    this.tokens = tokens;
  }
  async clear() {
    this.tokens = null;
  }
}
