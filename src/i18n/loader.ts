import { useCatalog, type LocaleCode } from './index';
import { LOCALES, SOURCE_LOCALE, isLocale, localeInfo } from './locales';
import { pseudoize } from './pseudo';

/**
 * Browser side of localization: loads a locale's catalogs on demand (one JSON file per domain,
 * bundled by Vite as separate chunks), remembers the player's choice and sets <html lang>.
 * The language is a device setting, so it's stored apart from the game save.
 */

const SETTINGS_KEY = 'velvet-empire.settings';

const catalogs = import.meta.glob<Record<string, string>>('./locales/*/*.json', { import: 'default' });

/** Locales a player can pick (the pseudo-locale only in development builds). */
export const pickableLocales = () => LOCALES.filter((l) => !l.dev || import.meta.env.DEV);

function readSettings(): { locale?: string } {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

/** The saved choice; otherwise the browser's language if a finished translation exists; otherwise English. */
export function initialLocale(): LocaleCode {
  const saved = readSettings().locale;
  if (isLocale(saved) && pickableLocales().some((l) => l.code === saved)) return saved;
  for (const lang of navigator.languages ?? [navigator.language]) {
    const hit = LOCALES.find((l) => l.ready && !l.dev && (l.htmlLang.toLowerCase() === lang.toLowerCase() || l.htmlLang.split('-')[0] === lang.split('-')[0].toLowerCase()));
    if (hit) return hit.code;
  }
  return SOURCE_LOCALE;
}

/** Loads and switches to `code` (the UI re-renders through onLocaleChange). */
export async function setLocale(code: LocaleCode, remember = true): Promise<void> {
  let table: Record<string, string> = {};
  if (code !== SOURCE_LOCALE && code !== 'pseudo') {
    const files = Object.entries(catalogs).filter(([path]) => path.startsWith(`./locales/${code}/`));
    const parts = await Promise.all(files.map(([, load]) => load()));
    table = Object.assign({}, ...parts);
  }
  document.documentElement.lang = localeInfo(code).htmlLang;
  useCatalog(code, table, code === 'pseudo' ? pseudoize : null);
  if (remember) {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...readSettings(), locale: code }));
    } catch {
      // Storage unavailable — the choice lasts for this session only.
    }
  }
}
