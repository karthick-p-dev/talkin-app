import { t } from '../i18n';

export type ProviderName = 'google' | 'meta' | 'email';

export interface Credential {
  identifier?: string;
  credential: string;
}

// Each sign-in method gets a credential (SDK ID token or password) for the backend.
export interface AuthProvider {
  name: ProviderName;
  getCredential(input?: { email: string; password: string }): Promise<Credential>;
}

export class EmailAuthProvider implements AuthProvider {
  name = 'email' as const;
  async getCredential(input?: { email: string; password: string }): Promise<Credential> {
    if (!input) throw new Error(t('auth.emailPasswordRequired'));
    return { identifier: input.email, credential: input.password };
  }
}

// Placeholder until the real Google and Meta SDK wiring lands.
export class UnconfiguredAuthProvider implements AuthProvider {
  constructor(public name: ProviderName) {}
  async getCredential(): Promise<Credential> {
    throw new Error(t('auth.notSetUp', { name: this.name }));
  }
}
