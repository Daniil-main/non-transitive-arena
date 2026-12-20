export interface LanguageOption {
  code: string;
  nativeName: string;
  englishName: string;
  rtl?: boolean;
}

export const RTL_PRIMARY_SUBTAGS = new Set([
  'ar', 'he', 'fa', 'ur', 'ps', 'sd', 'ug', 'yi', 'dv', 'ckb', 'ku',
]);

export function isRtlLanguageCode(code: string): boolean {
  const primary = code.trim().toLowerCase().split(/[-_]/)[0];
  return RTL_PRIMARY_SUBTAGS.has(primary);
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'en', nativeName: 'English', englishName: 'English' },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian' },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish' },
  { code: 'fr', nativeName: 'Français', englishName: 'French' },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German' },
  { code: 'it', nativeName: 'Italiano', englishName: 'Italian' },
  { code: 'pt-BR', nativeName: 'Português (Brasil)', englishName: 'Portuguese (Brazil)' },
  { code: 'pt-PT', nativeName: 'Português (Portugal)', englishName: 'Portuguese (Portugal)' },
  { code: 'nl', nativeName: 'Nederlands', englishName: 'Dutch' },
  { code: 'pl', nativeName: 'Polski', englishName: 'Polish' },
  { code: 'uk', nativeName: 'Українська', englishName: 'Ukrainian' },
  { code: 'tr', nativeName: 'Türkçe', englishName: 'Turkish' },
  { code: 'zh-CN', nativeName: '简体中文', englishName: 'Chinese (Simplified)' },
  { code: 'zh-TW', nativeName: '繁體中文', englishName: 'Chinese (Traditional)' },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese' },
  { code: 'ko', nativeName: '한국어', englishName: 'Korean' },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', rtl: true },
  { code: 'he', nativeName: 'עברית', englishName: 'Hebrew', rtl: true },
  { code: 'fa', nativeName: 'فارسی', englishName: 'Persian', rtl: true },
  { code: 'ur', nativeName: 'اردو', englishName: 'Urdu', rtl: true },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi' },
  { code: 'bn', nativeName: 'বাংলা', englishName: 'Bengali' },
  { code: 'vi', nativeName: 'Tiếng Việt', englishName: 'Vietnamese' },
  { code: 'th', nativeName: 'ไทย', englishName: 'Thai' },
  { code: 'id', nativeName: 'Bahasa Indonesia', englishName: 'Indonesian' },
  { code: 'ms', nativeName: 'Bahasa Melayu', englishName: 'Malay' },
  { code: 'sv', nativeName: 'Svenska', englishName: 'Swedish' },
  { code: 'nb', nativeName: 'Norsk Bokmål', englishName: 'Norwegian' },
  { code: 'da', nativeName: 'Dansk', englishName: 'Danish' },
  { code: 'fi', nativeName: 'Suomi', englishName: 'Finnish' },
  { code: 'el', nativeName: 'Ελληνικά', englishName: 'Greek' },
  { code: 'cs', nativeName: 'Čeština', englishName: 'Czech' },
  { code: 'sk', nativeName: 'Slovenčina', englishName: 'Slovak' },
  { code: 'ro', nativeName: 'Română', englishName: 'Romanian' },
  { code: 'hu', nativeName: 'Magyar', englishName: 'Hungarian' },
  { code: 'bg', nativeName: 'Български', englishName: 'Bulgarian' },
  { code: 'hr', nativeName: 'Hrvatski', englishName: 'Croatian' },
  { code: 'sr', nativeName: 'Српски', englishName: 'Serbian' },
  { code: 'ka', nativeName: 'ქართული', englishName: 'Georgian' },
  { code: 'az', nativeName: 'Azərbaycan', englishName: 'Azerbaijani' },
  { code: 'kk', nativeName: 'Қазақша', englishName: 'Kazakh' },
  { code: 'lv', nativeName: 'Latviešu', englishName: 'Latvian' },
  { code: 'lt', nativeName: 'Lietuvių', englishName: 'Lithuanian' },
  { code: 'et', nativeName: 'Eesti', englishName: 'Estonian' },
  { code: 'ca', nativeName: 'Català', englishName: 'Catalan' },
  { code: 'sw', nativeName: 'Kiswahili', englishName: 'Swahili' },
];

export const BCP47_PATTERN = /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8}){0,2}$/;

export function normalizeLanguageDisplay(code: string): string {
  const trimmed = code.trim();
  const match = LANGUAGE_OPTIONS.find((l) => l.code.toLowerCase() === trimmed.toLowerCase());
  return match ? match.nativeName : trimmed;
}
