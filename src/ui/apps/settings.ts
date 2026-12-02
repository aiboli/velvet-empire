import { GAME_TITLE } from '../../config/game';
import { getLocale, t } from '../../i18n';
import { LOCALES, type LocaleInfo } from '../../i18n/locales';
import stats from '../../i18n/stats.json';
import { act, esc } from '../html';
import { I } from '../icons';
import type { Ctx, UIState } from '../state';

/** Share of the game's text translated into `code` (from `npm run i18n -- check`), or null if unknown. */
function coverage(code: string): number | null {
  if (code === 'en') return 1;
  const s = stats as { total: number; locales: Record<string, { translated: number }> };
  const done = s.locales[code]?.translated;
  return s.total > 0 && done !== undefined ? done / s.total : null;
}

/** VelvetOS Settings — for now the display language and an About page. */
export function renderSettings({ ui }: Ctx): string {
  const nav = (id: UIState['setPage'], icon: string, label: string) =>
    `<button class="st-nav${ui.setPage === id ? ' on' : ''}"${act('set-page', { p: id })}>${icon}<span>${label}</span></button>`;
  return `<div class="st">
    <aside class="st-side">
      <div class="st-user"><span class="st-av">M</span><div><b>${t('Manager')}</b><small>${t('Local account')}</small></div></div>
      <div class="st-search">${I.search}<span>${t('Find a setting')}</span></div>
      <nav>
        ${nav('language', I.globe, t('Time & language'))}
        ${nav('about', I.info, t('About'))}
      </nav>
      <button class="st-help"${act('help', { app: 'settings' })}>${I.help}<span>${t('Get help')}</span></button>
    </aside>
    <main class="st-main">${ui.setPage === 'about' ? about() : language()}</main>
  </div>`;
}

function language(): string {
  const cur = getLocale();
  const row = (l: LocaleInfo) => {
    const c = coverage(l.code);
    const on = l.code === cur;
    const sub = l.dev
      ? t('Developer tool — wraps every translatable string in [brackets] and accents, so untranslatable text stands out')
      : l.code === 'en'
        ? t('Source language')
        : c === null
          ? t('Translation in progress')
          : t('{pct} translated', { pct: `${Math.floor(c * 100)}%` });
    // A language is always listed in its own name, so anyone can find theirs.
    return `<button class="st-lang${on ? ' on' : ''}"${act('set-locale', { code: l.code })} aria-pressed="${on}">
      <span class="st-radio"></span>
      <span class="st-lang-t"><b lang="${l.htmlLang}">${esc(l.name)}</b><small>${esc(t(l.english))} · ${esc(sub)}</small></span>
      ${on ? `<em class="st-badge">${t('In use')}</em>` : ''}
    </button>`;
  };
  const list = LOCALES.filter((l) => !l.dev || import.meta.env.DEV)
    .map(row)
    .join('');
  return `<h1 class="st-h1">${t('Time & language')}<span>›</span>${t('Language & region')}</h1>
    <section class="st-group">
      <div class="st-card st-head">${I.globe}<div><b>${t('VelvetOS display language')}</b><small>${t('Apps, the Start menu, the story and the news appear in this language')}</small></div></div>
      <div class="st-card st-langs">${list}</div>
    </section>
    <section class="st-group">
      <h3>${t('Good to know')}</h3>
      <div class="st-card st-note">${I.user}<div><b>${t('Names stay as they are')}</b><small>${t('People’s names and client handles are never translated.')}</small></div></div>
      <div class="st-card st-note">${I.info}<div><b>${t('Missing translations show in English')}</b><small>${t('A language that is still being translated mixes in English text until it’s finished.')}</small></div></div>
      <div class="st-card st-note">${I.dollar}<div><b>${t('Money and time')}</b><small>${t('Prices stay in dollars and the clock uses 24-hour time in every language.')}</small></div></div>
    </section>`;
}

function about(): string {
  return `<h1 class="st-h1">${t('About')}</h1>
    <section class="st-group">
      <div class="st-card st-about"><span class="st-logo">${I.logo}</span><div><b>VelvetOS</b><small>${t('Version {v}', { v: '24H2' })}</small></div></div>
      <div class="st-card st-specs">
        <div><span>${t('Game')}</span><b>${esc(GAME_TITLE)}</b></div>
        <div><span>${t('Display language')}</span><b>${esc(LOCALES.find((l) => l.code === getLocale())?.name ?? '')}</b></div>
        <div><span>${t('Installed languages')}</span><b>${LOCALES.filter((l) => !l.dev).length}</b></div>
      </div>
    </section>`;
}
