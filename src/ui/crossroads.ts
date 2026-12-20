import { EPIGRAPHS, ROUTES } from '../config/endings';
import { epigraph } from './cards';
import { WIFE } from '../config/home';
import { t } from '../i18n';
import { closedExits, earnedExits } from '../sim/plot';
import { act, esc } from './html';
import type { Ctx } from './state';

/**
 * The Crossroads (config/endings.ts): the last chapter is done, and the ways out you've earned are
 * laid out like a choice at the end of a film. Picking one takes two clicks; it plays out at dusk
 * the next day (the pier: at Friday's midnight). “Decide later” closes it — the Casebook opens it again.
 */
export function crossroadsHtml({ game, ui }: Ctx): string {
  if (!ui.xrOpen) return '';
  const exits = earnedExits(game);
  const closed = closedExits(game);
  const route = (id: string) => t(ROUTES.find((r) => r.id === id)?.name ?? '');
  const cards = exits
    .map((x, i) => {
      const key = `xr:${x.id}`;
      const armed = ui.confirm === key;
      return `<div class="xr-card${armed ? ' armed' : ''}" style="--i:${i}">
        <small>${esc(route(x.route))}</small>
        <b>${esc(t(x.label))}</b>
        <p>${esc(t(x.blurb, { company: WIFE.company }))}</p>
        <button class="xr-go"${act('xr-choose', { id: x.id })} data-confirm="${key}">${esc(armed ? t('Click again: there’s no going back') : t('Choose this way out'))}</button>
      </div>`;
    })
    .join('');
  return `<div class="xr">
    <div class="xr-box">
      <small class="xr-k">${esc(t('The story is done'))}</small>
      <h1>${esc(t('The Crossroads'))}</h1>
      ${epigraph(EPIGRAPHS.crossroads, 'xr-epi')}
      <p class="xr-lead">${esc(t('Come a little closer and listen to the bay. Every way out of this life has a price; these are the ones you’ve earned. Choose one, and it plays out tomorrow at dusk, unless it names an hour of its own.'))}</p>
      <div class="xr-cards">${cards}</div>
      ${closed ? `<p class="xr-closed">${esc(t('{n, plural, one {# other way out stays closed: you didn’t earn it.} other {# other ways out stay closed: you didn’t earn them.}}', { n: closed }))}</p>` : ''}
      <button class="xr-later"${act('xr-later')}>${esc(t('Decide later'))}</button>
    </div>
  </div>`;
}
