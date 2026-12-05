export interface Prefs {
  notifyMessages: boolean;
  notifyFollowers: boolean;
  writeTo: 'their' | 'ask';
  showYouWrote: boolean;
  account?: { method: string; email?: string };
  partyRulesSeen?: boolean;
  appLanguage?: string;
}

export interface PrefsStore {
  get(): Promise<Prefs>;
  set(p: Prefs): Promise<void>;
}

export const KEY = 'talkin.prefs';
export const DEFAULT_PREFS: Prefs = { notifyMessages: true, notifyFollowers: true, writeTo: 'their', showYouWrote: true };

export function parsePrefs(raw: string | null | undefined): Prefs {
  try {
    const o = raw ? JSON.parse(raw) : {};
    return {
      notifyMessages: o.notifyMessages !== false,
      notifyFollowers: o.notifyFollowers !== false,
      writeTo: o.writeTo === 'ask' ? 'ask' : 'their',
      showYouWrote: o.showYouWrote !== false,
      partyRulesSeen: o.partyRulesSeen === true ? true : undefined,
      appLanguage: typeof o.appLanguage === 'string' ? o.appLanguage : undefined,
      account: o.account && typeof o.account.method === 'string' ? o.account : undefined,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export class MemoryPrefsStore implements PrefsStore {
  constructor(private prefs: Prefs = DEFAULT_PREFS) {}
  async get() {
    return this.prefs;
  }
  async set(p: Prefs) {
    this.prefs = p;
  }
}
