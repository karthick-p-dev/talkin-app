import { ApiClient } from '../api/client';
import { TokenStore } from '../api/tokenStore';
import { AuthProvider } from './AuthProvider';

interface LoginResponse {
  token: string;
  refreshToken: string;
  reactivated?: 'hibernate' | 'delete';
}

export async function signIn(
  api: ApiClient,
  store: TokenStore,
  provider: AuthProvider,
  input?: { email: string; password: string },
): Promise<LoginResponse['reactivated']> {
  const { identifier, credential } = await provider.getCredential(input);
  const res = await api.post<LoginResponse>('/api/auth/login', {
    provider: provider.name,
    identifier: identifier ?? '',
    credential,
  });
  await store.set({ accessToken: res.token, refreshToken: res.refreshToken });
  return res.reactivated;
}
