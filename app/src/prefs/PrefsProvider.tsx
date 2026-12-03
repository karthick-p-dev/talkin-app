import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_PREFS, Prefs, PrefsStore } from './prefsStore.types';

interface Value {
  prefs: Prefs;
  update: (patch: Partial<Prefs>) => void;
}

const PrefsContext = createContext<Value>({ prefs: DEFAULT_PREFS, update: () => {} });

export function PrefsProvider({ store, children }: { store: PrefsStore; children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [loaded, setLoaded] = useState(false);
  const latest = useRef(prefs);

  useEffect(() => {
    store.get().then(
      (p) => {
        latest.current = p;
        setPrefs(p);
      },
      () => {},
    ).finally(() => setLoaded(true));
  }, [store]);

  const update = useCallback(
    (patch: Partial<Prefs>) => {
      latest.current = { ...latest.current, ...patch };
      setPrefs(latest.current);
      store.set(latest.current).catch(() => {});
    },
    [store],
  );
  const value = useMemo(() => ({ prefs, update }), [prefs, update]);

  if (!loaded) return null;
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export const usePrefs = () => useContext(PrefsContext);
