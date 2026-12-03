import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance, AppearanceStore } from './appearanceStore';
import { ThemeProvider } from './ThemeProvider';

interface Value {
  mode: Appearance;
  setMode: (m: Appearance) => void;
}

const AppearanceContext = createContext<Value>({ mode: 'system', setMode: () => {} });

export function AppearanceProvider({ store, children }: { store: AppearanceStore; children: ReactNode }) {
  const [mode, setModeState] = useState<Appearance>('system');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    store.get().then(setModeState, () => {}).finally(() => setLoaded(true));
  }, [store]);

  const setMode = useCallback(
    (m: Appearance) => {
      setModeState(m);
      store.set(m).catch(() => {});
    },
    [store],
  );
  const value = useMemo(() => ({ mode, setMode }), [mode, setMode]);

  if (!loaded) return null;
  return (
    <AppearanceContext.Provider value={value}>
      <ThemeProvider scheme={mode === 'system' ? undefined : mode}>{children}</ThemeProvider>
    </AppearanceContext.Provider>
  );
}

export const useAppearance = () => useContext(AppearanceContext);
