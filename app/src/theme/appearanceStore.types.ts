export type Appearance = 'system' | 'light' | 'dark';

export interface AppearanceStore {
  get(): Promise<Appearance>;
  set(mode: Appearance): Promise<void>;
}

export const KEY = 'talkin.appearance';
export const parseAppearance = (raw: string | null | undefined): Appearance =>
  raw === 'light' || raw === 'dark' ? raw : 'system';

export class MemoryAppearanceStore implements AppearanceStore {
  constructor(private mode: Appearance = 'system') {}
  async get() {
    return this.mode;
  }
  async set(mode: Appearance) {
    this.mode = mode;
  }
}
