import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { ApiClient } from './src/api/client';
import { SecureTokenStore } from './src/api/secureTokenStore';
import { TokenStore } from './src/api/tokenStore';
import { AuthProvider, EmailAuthProvider, ProviderName, UnconfiguredAuthProvider } from './src/auth/AuthProvider';
import { SignInScreen } from './src/features/auth/SignInScreen';
import { ProfileSetupScreen } from './src/features/profile/ProfileSetupScreen';
import { getMyProfile, needsProfileSetup, Profile } from './src/features/profile/profileApi';
import { Button } from './src/ui';
import { MainTabs } from './src/navigation/MainTabs';
import { DevicePrefsStore, PrefsProvider, PrefsStore, usePrefs } from './src/prefs';
import { deviceLanguage, PSEUDO, resolveLanguage, setAppLanguage, useT } from './src/i18n';
import { AppearanceProvider, AppearanceStore, DeviceAppearanceStore, useTheme } from './src/theme';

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
  prefsStore?: PrefsStore;
}

export default function App({ prefsStore, ...rest }: Props) {
  const prefs = useMemo(() => prefsStore ?? new DevicePrefsStore(), [prefsStore]);
  return (
    <PrefsProvider store={prefs}>
      <AppBody {...rest} />
    </PrefsProvider>
  );
}

function Welcome({ kind, onClose }: { kind: 'hibernate' | 'delete'; onClose: () => void }) {
  const t = useT();
  const { colors, spacing } = useTheme();
  return (
    <View testID="welcome-sheet" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }}>
      <View style={{ backgroundColor: colors.surface, padding: spacing.xl, paddingBottom: spacing.xl + 16, borderTopLeftRadius: 24, borderTopRightRadius: 24, gap: spacing.md }}>
        <Text style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>{kind === 'delete' ? t('welcome.deletionCancelled') : t('welcome.back')}</Text>
        <Text style={{ color: colors.textMuted, fontSize: 15 }}>{t('welcome.active')}</Text>
        <Button title={t('common.continue')} onPress={onClose} />
      </View>
    </View>
  );
}

function AppBody({ store: given, api: givenApi, providers = defaultProviders, appearanceStore }: Omit<Props, 'prefsStore'>) {
  const { prefs, update } = usePrefs();
  const [welcome, setWelcome] = useState<'hibernate' | 'delete' | null>(null);
  const appearance = useMemo(() => appearanceStore ?? new DeviceAppearanceStore(), [appearanceStore]);
  const store = useMemo(() => given ?? new SecureTokenStore(), [given]);
  const api = useMemo(() => givenApi ?? new ApiClient(store), [givenApi, store]);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [profile, setProfile] = useState<Profile | undefined>();

  useEffect(() => {
    setAppLanguage(resolveLanguage({ saved: prefs.appLanguage, device: deviceLanguage() }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    getMyProfile(api).then(
      (p) => {
        setProfile(p);
        setNeedsSetup(needsProfileSetup(p));
        if (p.appLanguage && p.appLanguage !== prefs.appLanguage && prefs.appLanguage !== PSEUDO) update({ appLanguage: p.appLanguage });
        setAppLanguage(resolveLanguage({ profile: p.appLanguage, saved: prefs.appLanguage, device: deviceLanguage() }));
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
        <SignInScreen
          api={api}
          store={store}
          providers={providers}
          onSignedIn={(info) => {
            update({ account: { method: info.method, email: info.email } });
            setWelcome(info.reactivated ?? null);
            setSignedIn(true);
          }}
        />
      )}
      {signedIn && welcome ? <Welcome kind={welcome} onClose={() => setWelcome(null)} /> : null}
    </AppearanceProvider>
  );
}
