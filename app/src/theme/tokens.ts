export type Scheme = 'light' | 'dark';

export interface Colors {
  bg: string;
  surface: string;
  glass: string;
  glassBorder: string;
  text: string;
  textMuted: string;
  accent: string;
  onAccent: string;
  avatarFrom: string;
  avatarTo: string;
  speakBg: string;
  speakText: string;
  learningBg: string;
  learningText: string;
  chipBg: string;
  onlineDot: string;
  danger: string;
  bubbleTheirs: string;
}

export const lightColors: Colors = {
  bg: '#F5F5F7',
  surface: '#FBFBFD',
  glass: 'rgba(255,255,255,0.62)',
  glassBorder: 'rgba(0,0,0,0.06)',
  text: '#1D1D1F',
  textMuted: '#6E6E73',
  accent: '#1D1D1F',
  onAccent: '#FFFFFF',
  avatarFrom: '#A1A1A6',
  avatarTo: '#7C7C80',
  speakBg: '#E8F8EC',
  speakText: '#1E7A3A',
  learningBg: '#EDEDF0',
  learningText: '#1D1D1F',
  chipBg: '#EDEDF0',
  onlineDot: '#22C55E',
  danger: '#FF3B30',
  bubbleTheirs: '#FFFFFF',
};

export const darkColors: Colors = {
  bg: '#000000',
  surface: '#0C0C0E',
  glass: 'rgba(255,255,255,0.08)',
  glassBorder: 'rgba(255,255,255,0.16)',
  text: '#F5F5F7',
  textMuted: '#A1A1A6',
  accent: '#F5F5F7',
  onAccent: '#1D1D1F',
  avatarFrom: '#A1A1A6',
  avatarTo: '#7C7C80',
  speakBg: 'rgba(34,197,94,0.16)',
  speakText: '#4ADE80',
  learningBg: 'rgba(255,255,255,0.12)',
  learningText: '#F5F5F7',
  chipBg: 'rgba(255,255,255,0.12)',
  onlineDot: '#22C55E',
  danger: '#FF453A',
  bubbleTheirs: 'rgba(255,255,255,0.1)',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const radius = { chip: 10, input: 14, button: 16, card: 20, bubble: 18, bubbleTail: 5 } as const;
export const typography = {
  title: { fontSize: 20, fontWeight: '800' as const },
  body: { fontSize: 14, fontWeight: '400' as const },
  small: { fontSize: 11, fontWeight: '400' as const },
};
export const blur = { intensity: 20 } as const;
export const shadow = {
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.06,
  shadowRadius: 24,
  elevation: 2,
};

export interface Theme {
  scheme: Scheme;
  colors: Colors;
  spacing: typeof spacing;
  radius: typeof radius;
  typography: typeof typography;
  blur: typeof blur;
  shadow: typeof shadow;
}

export function buildTheme(scheme: Scheme, accent?: { accent: string; onAccent: string }): Theme {
  const base = scheme === 'dark' ? darkColors : lightColors;
  return {
    scheme,
    colors: accent ? { ...base, ...accent } : base,
    spacing,
    radius,
    typography,
    blur,
    shadow,
  };
}
