import { N_, t, tx } from '../../i18n';
import type { Game } from '../../sim/game';
import type { NewsArticle, NewsCategory } from '../../sim/types';
import { dayOf, fmtTime, hashHue } from '../../util/format';
import { act, esc } from '../html';
import { I } from '../icons';
import type { Ctx, UIState } from '../state';
import { cityName, dayLong, weekdayOf } from './common';

export const NEWS_SECTIONS: (NewsCategory | 'all')[] = ['all', 'Police', 'Celebrity', 'Business', 'Nightlife', 'Politics', 'Weather', 'Odd News'];
// Section names are English source text (NewsCategory values), shown with t().
const SECTION_NAMES = [N_('Police'), N_('Celebrity'), N_('Business'), N_('Nightlife'), N_('Politics'), N_('Weather'), N_('Odd News')];
void SECTION_NAMES;

/** Unread stories that actually affect the game (drives the taskbar badge). */
export function unreadNews(game: Game): number {
  return (game.state.news ?? []).filter((a) => !a.read && a.impact.length > 0).length;
}

const svg = (body: string) => `<svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;
const SKYLINE =
  '<g fill="#0b0d1a">' +
  [
    [0, 70, 34],
    [30, 50, 26],
    [54, 88, 40],
    [92, 60, 30],
    [120, 40, 22],
    [140, 76, 36],
    [174, 54, 28],
    [200, 92, 40],
    [238, 64, 30],
    [266, 46, 24],
    [288, 80, 36],
  ]
    .map(([x, h, w]) => `<rect x="${x}" y="${150 - h}" width="${w}" height="${h}"/>`)
    .join('') +
  '</g>';

/** Simple editorial illustrations per story type. */
const ART: Record<string, string> = {
  police: svg(
    `${SKYLINE}<rect y="150" width="320" height="30" fill="#14141c"/>
    <circle cx="150" cy="96" r="44" fill="#ff3b3b" opacity=".22"/><circle cx="176" cy="96" r="44" fill="#3b7bff" opacity=".22"/>
    <rect x="104" y="116" width="118" height="30" rx="9" fill="#eef1f7"/><rect x="124" y="99" width="76" height="24" rx="7" fill="#eef1f7"/>
    <rect x="130" y="103" width="30" height="14" rx="2" fill="#7f8db0"/><rect x="164" y="103" width="30" height="14" rx="2" fill="#7f8db0"/>
    <rect x="104" y="127" width="118" height="7" fill="#1d3fbf"/><rect x="141" y="93" width="20" height="7" rx="2" fill="#ff3b3b"/><rect x="163" y="93" width="20" height="7" rx="2" fill="#3b7bff"/>
    <circle cx="130" cy="148" r="10" fill="#111"/><circle cx="198" cy="148" r="10" fill="#111"/>
    <text x="163" y="143" font-size="7" font-family="Arial" font-weight="700" fill="#1d3fbf" text-anchor="middle">POLICE</text>`,
  ),
  celeb: svg(
    `<path d="M120 180 150 112h20l30 68z" fill="#b3122e"/><circle cx="160" cy="76" r="15" fill="#1a1a1a"/><path d="M140 112q20-26 40 0v28h-40z" fill="#1a1a1a"/>
    <rect x="150" y="72" width="22" height="6" rx="3" fill="#333"/>
    ${[
      [46, 40, 1],
      [270, 52, 1.2],
      [86, 110, 0.8],
      [236, 120, 0.9],
      [200, 28, 0.7],
      [30, 140, 0.7],
    ]
      .map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})"><circle r="16" fill="#fff" opacity=".25"/><path d="M0-22 4-4 22 0 4 4 0 22-4 4-22 0-4-4z" fill="#fff"/></g>`)
      .join('')}`,
  ),
  city: svg(
    `${SKYLINE}<rect y="150" width="320" height="30" fill="#2a2440"/>
    <path d="M0 40q80 26 160 0t160 0" stroke="#ffd34d" stroke-width="1.5" fill="none"/>
    ${Array.from({ length: 13 }, (_, i) => `<path d="M${10 + i * 24} ${46 + (i % 2) * 4}l8 14 8-14z" fill="${['#ff5c93', '#5ac8fa', '#ffd34d', '#6ccb5f'][i % 4]}"/>`).join('')}
    ${Array.from({ length: 30 }, (_, i) => `<circle cx="${6 + i * 11}" cy="${160 + (i % 3) * 5}" r="4" fill="#3a3358"/>`).join('')}`,
  ),
  money: svg(
    `<path d="M20 150h280" stroke="#2f3b55" stroke-width="2"/>${[40, 80, 120, 160, 200, 240]
      .map((x, i) => `<rect x="${x}" y="${150 - (30 + i * 14)}" width="26" height="${30 + i * 14}" fill="#2d5a3d"/>`)
      .join('')}
    <path d="M30 128 90 104l50 14 60-40 60-30" stroke="#7dffb8" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M262 40l18-6-4 18" stroke="#7dffb8" stroke-width="4" fill="none" stroke-linecap="round"/>
    <g fill="#ffcf4a" stroke="#b8860b" stroke-width="1.5"><ellipse cx="286" cy="150" rx="16" ry="5"/><ellipse cx="286" cy="144" rx="16" ry="5"/><ellipse cx="286" cy="138" rx="16" ry="5"/></g>`,
  ),
  party: svg(
    `${SKYLINE}${[
      [70, 50, '#ff5c93'],
      [170, 36, '#ffd34d'],
      [260, 60, '#5ac8fa'],
      [120, 80, '#9b5cff'],
    ]
      .map(
        ([x, y, c]) =>
          `<g transform="translate(${x} ${y})" stroke="${c}" stroke-width="2.5" stroke-linecap="round">${Array.from({ length: 12 }, (_, k) => {
            const a = (k / 12) * Math.PI * 2;
            return `<path d="M${(Math.cos(a) * 8).toFixed(1)} ${(Math.sin(a) * 8).toFixed(1)}L${(Math.cos(a) * 24).toFixed(1)} ${(Math.sin(a) * 24).toFixed(1)}"/>`;
          }).join('')}</g>`,
      )
      .join('')}`,
  ),
  storm: svg(
    `<g fill="#3c4257"><ellipse cx="120" cy="60" rx="60" ry="28"/><ellipse cx="180" cy="52" rx="56" ry="32"/><ellipse cx="230" cy="66" rx="44" ry="22"/></g>
    <path d="M176 82l-18 34h16l-10 30 30-42h-16l12-22z" fill="#ffd34d"/>
    ${Array.from({ length: 22 }, (_, i) => `<path d="M${20 + i * 14} ${96 + (i % 3) * 12}l-6 18" stroke="#8fb4ff" stroke-width="2" opacity=".7"/>`).join('')}`,
  ),
  politics: svg(
    `<rect x="0" y="20" width="320" height="10" fill="#b3122e" opacity=".8"/><rect x="0" y="30" width="320" height="10" fill="#f2f2f2" opacity=".8"/><rect x="0" y="40" width="320" height="10" fill="#1d3fbf" opacity=".8"/>
    <path d="M120 180l10-60h60l10 60z" fill="#5b3a29"/><rect x="118" y="112" width="84" height="12" rx="2" fill="#7a4f37"/>
    <circle cx="160" cy="70" r="14" fill="#1a1a1a"/><path d="M138 112q22-34 44 0z" fill="#1a1a1a"/>
    <path d="M150 104l-6-22M170 104l6-22M160 104v-24" stroke="#222" stroke-width="3"/><circle cx="144" cy="80" r="4" fill="#444"/><circle cx="176" cy="80" r="4" fill="#444"/><circle cx="160" cy="78" r="4" fill="#444"/>`,
  ),
  odd: svg(
    `<circle cx="160" cy="90" r="70" fill="#fff" opacity=".08"/>
    <path d="M136 70q0-28 26-28t26 24q0 14-16 22t-12 22" stroke="#1a1a1a" stroke-width="14" fill="none" stroke-linecap="round"/><circle cx="160" cy="138" r="9" fill="#1a1a1a"/>
    <path d="M128 44h64l-6-16h-52z" fill="#1a1a1a"/><rect x="122" y="42" width="76" height="6" rx="3" fill="#1a1a1a"/>`,
  ),
};

/** "Name, Desk" bylines: the reporter's name stays as it is, the desk is translated. */
const bylineOf = (author: string) => {
  const i = author.indexOf(', ');
  return i < 0 ? t(author) : `${author.slice(0, i)}, ${t(author.slice(i + 2))}`;
};

const kicker = (a: NewsArticle) => `${t(a.category)}${a.cityId ? ` · ${cityName(a.cityId)}` : ''}`;

function ago(now: number, m: number) {
  const d = now - m;
  if (d < 60) return t('{n} min ago', { n: Math.max(1, Math.round(d)) });
  if (d < 1440) return t('{n} h ago', { n: Math.floor(d / 60) });
  return t('Day {day}', { day: dayOf(m) });
}

function impactBox(a: NewsArticle, compact = false): string {
  if (!a.impact.length) return compact ? '' : `<aside class="nh-impact none"><b>${t('What this means for your business')}</b><p>${t('Nothing, probably. Enjoy it anyway.')}</p></aside>`;
  const items = (compact ? a.impact.slice(0, 2) : a.impact).map((x) => `<li>${esc(tx(x))}</li>`).join('');
  return `<aside class="nh-impact ${a.tone}"><b>${I.chart}${t('What this means for your business')}</b><ul>${items}</ul></aside>`;
}

function flag(a: NewsArticle) {
  if (!a.impact.length) return '';
  const label = a.tone === 'good' ? t('Good for business') : a.tone === 'bad' ? t('Bad for business') : t('Affects business');
  return `<span class="nh-flag ${a.tone}">${a.tone === 'bad' ? I.warn : I.chart}${label}</span>`;
}

/** The Nightly Herald: a newspaper site whose stories can change the game. */
export function renderNews({ game, ui }: Ctx): string {
  const s = game.state;
  const all = [...(s.news ?? [])].reverse();
  const list = all.filter(
    (a) => (ui.newsSection === 'all' || a.category === ui.newsSection) && (ui.newsCity === 'all' || a.cityId === s.currentCityId),
  );
  const sel = ui.newsSel !== null ? all.find((a) => a.id === ui.newsSel) : undefined;
  const unread = all.filter((a) => !a.read).length;
  const breaking = all.find((a) => (a.impact.length || a.front) && s.minute - a.minute < 6 * 60);
  const city = cityName(s.currentCityId);
  const day = game.hour >= 6 && game.hour < 19;
  const temp = 12 + (hashHue(`${s.currentCityId}${game.day}`) % 14);
  const nav = NEWS_SECTIONS.map(
    (sec) => `<button class="${ui.newsSection === sec ? 'on' : ''}"${act('news-section', { s: sec })}>${sec === 'all' ? t('Top stories') : t(sec)}</button>`,
  ).join('');
  const cityBtn = `<button class="nh-city${ui.newsCity === 'city' ? ' on' : ''}"${act('news-city')} title="${esc(t('Only show stories from {city}', { city }))}">${I.pin}${esc(
    ui.newsCity === 'city' ? city : t('All cities'),
  )}</button>`;
  const weather = t('{city} · {temp}° · {sky}', { city, temp, sky: day ? t('Sunny') : t('Clear night') });
  return `<div class="nh">
    <div class="nh-util"><span>${esc(t('{weekday}, Day {day}', { weekday: dayLong(game.weekday), day: game.day }))}</span><span>${esc(weather)}</span><span class="nh-sp"></span>${
      (unread ? `<button class="nh-link"${act('news-read-all')}>${esc(t('Mark all as read ({n})', { n: unread }))}</button>` : `<span>${t('You’re all caught up')}</span>`) +
      `<button class="nh-help"${act('help', { app: 'news' })}>${t('Help')}</button>`
    }</div>
    <header class="nh-mast"><h1>The Nightly Herald</h1><p>${esc(t('All the news that’s fit to whisper · Edition {n}', { n: game.day }))}</p></header>
    <nav class="nh-nav">${nav}<span class="nh-sp"></span>${cityBtn}</nav>
    ${
      breaking && !sel
        ? `<button class="nh-breaking"${act('news-open', { id: breaking.id })}><b>${t('BREAKING')}</b><span>${esc(tx(breaking.headline))}</span>${I.chevR}</button>`
        : ''
    }
    <div class="nh-scroll">${sel ? article(game, sel) : front(game, ui, list)}</div>
  </div>`;
}

function front(game: Game, _ui: UIState, list: NewsArticle[]): string {
  if (!list.length) return `<div class="nh-empty"><b>${t('No stories in this section yet.')}</b><span>${t('Check back later — the presses run all day.')}</span></div>`;
  const now = game.minute;
  const lead = list.find((a) => a.front && now - a.minute < 1440) ?? list.find((a) => a.impact.length) ?? list[0];
  const rest = list.filter((a) => a !== lead);
  const top = rest.slice(0, 4);
  const more = rest.slice(4);
  const card = (a: NewsArticle) => `<article class="nh-card${a.read ? '' : ' unread'}" id="news-${a.id}"${act('news-open', { id: a.id })}>
      <div class="nh-art sm art-${a.art}">${ART[a.art] ?? ''}</div>
      <span class="nh-kick">${esc(kicker(a))}</span>
      <h3>${esc(tx(a.headline))}</h3>
      <p>${esc(tx(a.deck))}</p>
      <div class="nh-card-f"><span>${esc(ago(now, a.minute))}</span>${flag(a)}</div>
    </article>`;
  return `<div class="nh-front">
    <article class="nh-lead${lead.read ? '' : ' unread'}" id="news-${lead.id}"${act('news-open', { id: lead.id })}>
      <div class="nh-art lg art-${lead.art}">${ART[lead.art] ?? ''}</div>
      <div class="nh-lead-t">
        <span class="nh-kick">${esc(kicker(lead))}</span>
        <h2>${esc(tx(lead.headline))}</h2>
        <p class="nh-deck">${esc(tx(lead.deck))}</p>
        <span class="nh-by">${esc(t('By {author} · {ago}', { author: bylineOf(lead.author), ago: ago(now, lead.minute) }))}</span>
        ${impactBox(lead, true)}
      </div>
    </article>
    ${top.length ? `<div class="nh-grid">${top.map(card).join('')}</div>` : ''}
    ${
      more.length
        ? `<section class="nh-more"><h3>${t('More stories')}</h3>${more
            .map(
              (a) =>
                `<button class="nh-row${a.read ? '' : ' unread'}" id="news-${a.id}"${act('news-open', { id: a.id })}><span class="nh-row-t">${esc(ago(now, a.minute))}</span><span class="nh-kick">${esc(kicker(a))}</span><b>${esc(tx(a.headline))}</b>${flag(a)}</button>`,
            )
            .join('')}</section>`
        : ''
    }
  </div>`;
}

function article(game: Game, a: NewsArticle): string {
  const d = dayOf(a.minute);
  const body = tx(a.body);
  const byline = t('By <b>{author}</b> · {weekday}, Day {day}, {time} · {ago}', {
    author: esc(bylineOf(a.author)),
    weekday: dayLong(weekdayOf(d)),
    day: d,
    time: fmtTime(a.minute),
    ago: ago(game.minute, a.minute),
  });
  return `<article class="nh-article">
    <button class="nh-back"${act('news-back')}>${I.chevL}${t('Front page')}</button>
    <span class="nh-kick">${esc(kicker(a))}</span>
    <h1>${esc(tx(a.headline))}</h1>
    <p class="nh-deck lg">${esc(tx(a.deck))}</p>
    <div class="nh-by">${byline}</div>
    <div class="nh-art xl art-${a.art}">${ART[a.art] ?? ''}</div>
    ${body ? `<p class="nh-text">${esc(body)}</p>` : `<p class="nh-text">${t('More on this story as it develops. Or doesn’t.')}</p>`}
    ${impactBox(a)}
    <p class="nh-end">■</p>
  </article>`;
}
