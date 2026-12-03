import { N_, t } from '../../i18n';
import { esc, act } from '../html';
import { I, appIcon } from '../icons';
import type { AppId, Ctx } from '../state';
import { HELP, HELP_PARAMS, type HelpTopic } from './content';

/**
 * The help pane every app opens from its own Help / "?" control (or F1). It docks inside the
 * app's window (on the phone it's an iOS sheet), lists searchable topics, and offers
 * "What's this?" — click anything in the app to read about it — and "Show me" highlights.
 * Topic text is English source translated here with t(…, HELP_PARAMS).
 */

/** Header colour per app, so the pane feels like part of the tool it helps with. */
const ACCENT: Record<AppId, string> = {
  phone: '#007aff',
  mail: '#0b57d0',
  casebook: '#37352f',
  relations: '#3b3a8f',
  news: '#1a1a1a',
  calendar: '#1a73e8',
  properties: '#e8590c',
  people: '#13203d',
  hirewire: '#0a66c2',
  adpilot: '#d4224a',
  bank: '#0b2a5b',
  cells: '#107c41',
  events: '#4a586d',
  music: '#5c1d40',
  settings: '#0067c0',
};

/** App names for the "Related apps" buttons (kept here to avoid an import cycle with apps/index). */
const RELATED_NAME: Record<AppId, string> = {
  phone: N_('Phone'),
  mail: 'Vmail',
  casebook: 'Casebook',
  relations: N_('Relationships'),
  news: 'Herald',
  calendar: N_('Calendar'),
  properties: 'Keyring',
  people: 'Synergy HCM',
  hirewire: 'Hirewire',
  adpilot: 'AdPilot',
  bank: 'Liberty Crest',
  cells: 'Ledger.xlsx',
  events: N_('Event Viewer'),
  music: 'Encore',
  settings: N_('Settings'),
};

const strip = (html: string) => html.replace(/<[^>]+>/g, ' ');
const title = (tp: HelpTopic) => t(tp.title, HELP_PARAMS);
const body = (tp: HelpTopic) => t(tp.text, HELP_PARAMS);

/** Matches the translated text and the English source, so either language finds a topic. */
const matches = (tp: HelpTopic, q: string) => `${title(tp)} ${strip(body(tp))} ${tp.title} ${strip(tp.text)}`.toLowerCase().includes(q);

export function topicById(app: AppId, id: string): HelpTopic | undefined {
  for (const sec of HELP[app].sections) for (const tp of sec.topics) if (tp.id === id) return tp;
  return undefined;
}

/**
 * The topic explaining `target` (a clicked or hovered element inside the app's window): of all
 * topics whose selector matches the target or one of its ancestors, the closest match wins.
 */
export function findTopic(app: AppId, root: HTMLElement, target: Element): { topic: HelpTopic; el: Element } | null {
  let best: { topic: HelpTopic; el: Element } | null = null;
  let bestDepth = Infinity;
  for (const sec of HELP[app].sections) {
    for (const topic of sec.topics) {
      if (!topic.sel) continue;
      const el = target.closest(topic.sel);
      if (!el || !root.contains(el) || el.closest('.hp')) continue;
      let depth = 0;
      for (let n: Element | null = target; n && n !== el; n = n.parentElement) depth++;
      if (depth < bestDepth) {
        best = { topic, el };
        bestDepth = depth;
      }
    }
  }
  return best;
}

/** A topic's title in the current language (for the "What's this?" hover label). */
export const topicTitle = title;

function topicHtml(tp: HelpTopic, open: boolean, miss: boolean): string {
  const more = open
    ? `<div class="hp-ta">${body(tp)}${
        tp.sel ? `<button class="hp-show"${act('help-show', { t: tp.id })}>${I.search}<span>${t('Show me')}</span></button>` : ''
      }${miss ? `<p class="hp-miss">${I.info}<span>${t('Not on screen right now.')}${tp.where ? ` ${esc(t(tp.where))}` : ''}</span></p>` : ''}</div>`
    : '';
  return `<div class="hp-t${open ? ' open' : ''}" id="hpt-${tp.id}">
    <button class="hp-tq"${act('help-topic', { t: tp.id })} aria-expanded="${open}"><span>${esc(title(tp))}</span>${I.chevD}</button>${more}
  </div>`;
}

/** The help pane for `app` (`name` is already translated). `ios` renders it as a sheet inside the phone. */
export function helpPane({ ui }: Ctx, app: AppId, name: string, ios = false): string {
  const h = HELP[app];
  const q = ui.helpQ.trim().toLowerCase();
  const sections = h.sections
    .map((sec) => {
      const topics = sec.topics.filter((tp) => !q || matches(tp, q));
      if (!topics.length) return '';
      return `<section class="hp-sec"><h4>${esc(t(sec.title))}</h4>${topics
        .map((tp) => topicHtml(tp, !!q || ui.helpTopic === tp.id, ui.helpMiss === tp.id))
        .join('')}</section>`;
    })
    .join('');
  const related = h.related?.length
    ? `<div class="hp-rel"><h4>${t('Related apps')}</h4><div>${h.related
        .map((id) => `<button class="hp-app"${act('open-app', { app: id })}>${appIcon(id, 20)}<span>${esc(t(RELATED_NAME[id]))}</span></button>`)
        .join('')}</div></div>`
    : '';
  const how = ios ? t('Tap anything in {app} to see what it does.', { app: name }) : t('Click anything in {app} to see what it does.', { app: name });
  const pickBar = ui.helpPick
    ? `<div class="hp-pickbar">${I.pointer}<span>${esc(how)}</span><button${act('help-pick')}>${t('Cancel')}</button></div>`
    : '';
  const nothing = ui.helpMiss === '*' ? `<p class="hp-note">${I.info}<span>${esc(t('Nothing specific about that spot — here’s everything about {app}.', { app: name }))}</span></p>` : '';
  return `<aside class="hp${ios ? ' ios' : ''}${ui.helpPick ? ' picking' : ''}${ui.helpPeek ? ' peek' : ''}" style="--ha:${ACCENT[app]}" aria-label="${esc(t('Help'))}">
    ${ios ? '<div class="hp-grab"></div>' : ''}
    <header class="hp-h">
      <span class="hp-logo">${I.help}</span>
      <div class="hp-ht"><b>${ios ? t('Tips') : t('Help')}</b><small>${esc(name)}</small></div>
      <button class="hp-x"${act('help-close')} title="${esc(t('Close help (Esc)'))}">${I.x}</button>
    </header>
    <div class="hp-tools">
      <label class="hp-search">${I.search}<input type="text" placeholder="${esc(t('Search help'))}" value="${esc(ui.helpQ)}" data-input="help-q" spellcheck="false" autocomplete="off" aria-label="${esc(t('Search help'))}"></label>
      <button class="hp-pick${ui.helpPick ? ' on' : ''}"${act('help-pick')} title="${esc(how)}">${I.pointer}<span>${t('What’s this?')}</span></button>
    </div>
    ${pickBar}
    <div class="hp-scroll">
      ${nothing}
      ${q ? '' : `<p class="hp-intro">${t(h.intro, HELP_PARAMS)}</p>`}
      ${sections || `<p class="hp-none">${esc(t('No help topics match “{query}”.', { query: ui.helpQ.trim() }))}</p>`}
      ${q ? '' : related}
      <p class="hp-foot">${ios ? t('Tip: press <kbd>F1</kbd> in any app for its help.') : t('Press <kbd>F1</kbd> in any app for its help · <kbd>Esc</kbd> closes it.')}</p>
    </div>
  </aside>`;
}
