import { createContext, ReactNode, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { buildTheme, Scheme, Theme } from './tokens';

const ThemeContext = createContext<Theme | null>(null);

interface Props {
  children: ReactNode;
  scheme?: Scheme;
  accent?: { accent: string; onAccent: string };
}

export function ThemeProvider({ children, scheme, accent }: Props) {
  const system = useColorScheme();
  const resolved: Scheme = scheme ?? (system === 'dark' ? 'dark' : 'light');
  const theme = useMemo(() => buildTheme(resolved, accent), [resolved, accent]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useTheme must be used inside ThemeProvider');
  return theme;
}
