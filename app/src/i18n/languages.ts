export interface AppLanguage {
  code: string;
  english: string;
  native: string;
}

// The 21 languages of the "Choose language" page. Names are never translated.
export const APP_LANGUAGES: AppLanguage[] = [
  { code: 'ar', english: 'Arabic', native: 'العربية' },
  { code: 'zh-Hans', english: 'Chinese Simplified', native: '简体中文' },
  { code: 'zh-Hant', english: 'Chinese Traditional', native: '繁體中文' },
  { code: 'nl', english: 'Dutch', native: 'Nederlands' },
  { code: 'en', english: 'English', native: 'English' },
  { code: 'fr', english: 'French', native: 'Français' },
  { code: 'de', english: 'German', native: 'Deutsch' },
  { code: 'hi', english: 'Hindi', native: 'हिन्दी' },
  { code: 'id', english: 'Indonesian', native: 'Bahasa Indonesia' },
  { code: 'it', english: 'Italian', native: 'Italiano' },
  { code: 'ja', english: 'Japanese', native: '日本語' },
  { code: 'ko', english: 'Korean', native: '한국어' },
  { code: 'pl', english: 'Polish', native: 'Polski' },
  { code: 'pt', english: 'Portuguese', native: 'Português' },
  { code: 'ru', english: 'Russian', native: 'Русский' },
  { code: 'es', english: 'Spanish', native: 'Español' },
  { code: 'sv', english: 'Swedish', native: 'Svenska' },
  { code: 'ta', english: 'Tamil', native: 'தமிழ்' },
  { code: 'th', english: 'Thai', native: 'ไทย' },
  { code: 'tr', english: 'Turkish', native: 'Türkçe' },
  { code: 'vi', english: 'Vietnamese', native: 'Tiếng Việt' },
];

export const PSEUDO = 'en-XA';
