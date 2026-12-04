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
  learningBorder: string;
  fill: string;
  chipBg: string;
  onlineDot: string;
  tickRead: string;
  danger: string;
  bubbleTheirs: string;
  translate: string;
  translateBg: string;
}

export const lightColors: Colors = {
  bg: '#F5F5F7',
  surface: '#FFFFFF',
  glass: 'rgba(255,255,255,0.66)',
  glassBorder: 'rgba(0,0,0,0.06)',
  text: '#1D1D1F',
  textMuted: '#6E6E73',
  accent: '#1D1D1F',
  onAccent: '#FFFFFF',
  avatarFrom: '#A1A1A6',
  avatarTo: '#7C7C80',
  speakBg: 'rgba(52,199,89,0.14)',
  speakText: '#248A3D',
  learningBg: 'transparent',
  learningBorder: '#1D1D1F',
  fill: '#F2F2F7',
  learningText: '#1D1D1F',
  chipBg: '#F2F2F7',
  onlineDot: '#34C759',
  tickRead: '#0A84FF',
  danger: '#FF3B30',
  bubbleTheirs: '#E9E9EB',
  translate: '#5E5CE6',
  translateBg: 'rgba(94,92,230,0.16)',
};

export const darkColors: Colors = {
  bg: '#000000',
  surface: '#000000',
  glass: 'rgba(30,30,32,0.62)',
  glassBorder: 'rgba(255,255,255,0.12)',
  text: '#F5F5F7',
  textMuted: '#98989D',
  accent: '#F5F5F7',
  onAccent: '#1D1D1F',
  avatarFrom: '#A1A1A6',
  avatarTo: '#7C7C80',
  speakBg: 'rgba(48,209,88,0.16)',
  speakText: '#30D158',
  learningBg: 'transparent',
  learningBorder: '#F5F5F7',
  fill: 'rgba(118,118,128,0.24)',
  learningText: '#F5F5F7',
  chipBg: 'rgba(118,118,128,0.24)',
  onlineDot: '#30D158',
  tickRead: '#0A84FF',
  danger: '#FF453A',
  bubbleTheirs: 'rgba(118,118,128,0.24)',
  translate: '#7D7AFF',
  translateBg: 'rgba(125,122,255,0.22)',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const radius = { chip: 999, input: 12, button: 14, card: 22, bubble: 19, bubbleTail: 6, tabBar: 31 } as const;
export const typography = {
  largeTitle: { fontSize: 30, fontWeight: '700' as const },
  title: { fontSize: 17, fontWeight: '600' as const },
  body: { fontSize: 15, fontWeight: '400' as const },
  small: { fontSize: 11, fontWeight: '400' as const },
};
export const blur = { intensity: 40 } as const;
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
