import { useEffect, useMemo, useState } from 'react';
import { ApiClient } from './src/api/client';
import { SecureTokenStore } from './src/api/secureTokenStore';
import { TokenStore } from './src/api/tokenStore';
import { AuthProvider, EmailAuthProvider, ProviderName, UnconfiguredAuthProvider } from './src/auth/AuthProvider';
import { SignInScreen } from './src/features/auth/SignInScreen';
import { ProfileSetupScreen } from './src/features/profile/ProfileSetupScreen';
import { getMyProfile, needsProfileSetup, Profile } from './src/features/profile/profileApi';
import { MainTabs } from './src/navigation/MainTabs';
import { AppearanceProvider, AppearanceStore, DeviceAppearanceStore } from './src/theme';

const defaultProviders: Record<ProviderName, AuthProvider> = {
  google: new UnconfiguredAuthProvider('google'),
  meta: new UnconfiguredAuthProvider('meta'),
  email: new EmailAuthProvider(),
};

interface Props {
  store?: TokenStore;
  api?: ApiClient;
  providers?: Record<ProviderName, AuthProvider>;
  appearanceStore?: AppearanceStore;
}

export default function App({ store: given, api: givenApi, providers = defaultProviders, appearanceStore }: Props) {
  const appearance = useMemo(() => appearanceStore ?? new DeviceAppearanceStore(), [appearanceStore]);
  const store = useMemo(() => given ?? new SecureTokenStore(), [given]);
  const api = useMemo(() => givenApi ?? new ApiClient(store), [givenApi, store]);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [profile, setProfile] = useState<Profile | undefined>();

  useEffect(() => {
    if (!signedIn) return;
    getMyProfile(api).then(
      (p) => {
        setProfile(p);
        setNeedsSetup(needsProfileSetup(p));
      },
      () => setNeedsSetup(false),
    );
  }, [signedIn, api]);

  useEffect(() => {
    store.get().then(
      (t) => setSignedIn(!!t),
      () => setSignedIn(false),
    );
  }, [store]);

  if (signedIn === null || (signedIn && needsSetup === null)) return null;

  return (
    <AppearanceProvider store={appearance}>
      {signedIn && needsSetup ? (
        <ProfileSetupScreen api={api} initial={profile} onDone={() => setNeedsSetup(false)} />
      ) : signedIn ? (
        <MainTabs
          api={api}
          store={store}
          onLoggedOut={() => {
            setNeedsSetup(null);
            setSignedIn(false);
          }}
        />
      ) : (
        <SignInScreen api={api} store={store} providers={providers} onSignedIn={() => setSignedIn(true)} />
      )}
    </AppearanceProvider>
  );
}
