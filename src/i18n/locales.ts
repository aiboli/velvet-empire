/** Languages the game can be shown in. Add a locale here, then add its catalog folder. */

export type LocaleCode = 'en' | 'zh-CN' | 'pseudo';

export interface LocaleInfo {
  code: LocaleCode;
  /** The language's own name — always shown untranslated (“简体中文”, never “Chinese”). */
  name: string;
  /** English description for tools and the settings page subtitle. */
  english: string;
  /** Value for <html lang>; also picks the right CJK glyph variants. */
  htmlLang: string;
  /** Used for plural rules and number grouping. */
  intl: string;
  /**
   * Only ready locales are picked automatically from the browser's language. A locale that
   * is still being translated can always be chosen by hand in Settings.
   */
  ready: boolean;
  /** Developer-only (hidden in production builds). */
  dev?: boolean;
}

export const SOURCE_LOCALE: LocaleCode = 'en';

export const LOCALES: LocaleInfo[] = [
  { code: 'en', name: 'English', english: 'English (United States)', htmlLang: 'en', intl: 'en-US', ready: true },
  { code: 'zh-CN', name: '简体中文', english: 'Chinese (Simplified)', htmlLang: 'zh-CN', intl: 'zh-CN', ready: true },
  {
    code: 'pseudo',
    name: '[Ƥšéûđö]',
    english: 'Pseudo-localization — shows which text isn’t localizable yet',
    htmlLang: 'en',
    intl: 'en-US',
    ready: false,
    dev: true,
  },
];

export const localeInfo = (code: LocaleCode): LocaleInfo => LOCALES.find((l) => l.code === code) ?? LOCALES[0];

export function isLocale(code: unknown): code is LocaleCode {
  return typeof code === 'string' && LOCALES.some((l) => l.code === code);
}
