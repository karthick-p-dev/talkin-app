import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useEffect, useMemo, useState } from 'react';
import { ApiClient } from './src/api/client';
import { SecureTokenStore } from './src/api/secureTokenStore';
import { TokenStore } from './src/api/tokenStore';
import { AuthProvider, EmailAuthProvider, ProviderName, UnconfiguredAuthProvider } from './src/auth/AuthProvider';
import { SignInScreen } from './src/features/auth/SignInScreen';
import HomeScreen from './src/screens/HomeScreen';
import { ThemeProvider } from './src/theme';

const Stack = createNativeStackNavigator();

const defaultProviders: Record<ProviderName, AuthProvider> = {
  google: new UnconfiguredAuthProvider('google'),
  meta: new UnconfiguredAuthProvider('meta'),
  email: new EmailAuthProvider(),
};

interface Props {
  store?: TokenStore;
  api?: ApiClient;
  providers?: Record<ProviderName, AuthProvider>;
}

export default function App({ store: given, api: givenApi, providers = defaultProviders }: Props) {
  const store = useMemo(() => given ?? new SecureTokenStore(), [given]);
  const api = useMemo(() => givenApi ?? new ApiClient(store), [givenApi, store]);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    store.get().then(
      (t) => setSignedIn(!!t),
      () => setSignedIn(false),
    );
  }, [store]);

  if (signedIn === null) return null;

  return (
    <ThemeProvider>
      {signedIn ? (
        <NavigationContainer>
          <Stack.Navigator>
            <Stack.Screen name="Home" component={HomeScreen} />
          </Stack.Navigator>
        </NavigationContainer>
      ) : (
        <SignInScreen api={api} store={store} providers={providers} onSignedIn={() => setSignedIn(true)} />
      )}
    </ThemeProvider>
  );
}
