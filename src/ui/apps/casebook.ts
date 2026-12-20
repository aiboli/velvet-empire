import { CHAPTERS, CHARACTERS, ENDINGS, ROUTES, STORY_TITLE, trustLabel } from '../../config/plot';
import { reachedEndings } from '../endingLog';
import { epigraph } from '../cards';
import { CROSSROADS } from '../../config/endings';
import { t, tx } from '../../i18n';
import { chapterNumber, endingAsPlayed } from '../../sim/plot';
import { isMet } from '../../sim/relations';
import type { Game } from '../../sim/game';
import type { JournalEntry } from '../../sim/types';
import { dayOf, fmtTime, initials } from '../../util/format';
import { act, esc } from '../html';
import { I } from '../icons';
import type { Ctx, UIState } from '../state';

const stamp = (m: number) => t('Day {day} · {time}', { day: dayOf(m), time: fmtTime(m) });

/** Characters you've met — the same people as on the Relationships map (mystery characters stay hidden until then). */
function knownCharacters(game: Game) {
  return CHARACTERS.filter((c) => isMet(game, c.id));
}

/** Casebook: a Notion-style notebook tracking the main story. */
export function renderCasebook({ game, ui }: Ctx): string {
  const nav = (id: UIState['nbPage'], icon: string, label: string) =>
    `<button class="nb-nav${ui.nbPage === id ? ' on' : ''}"${act('nb-page', { p: id })}><span class="nb-emoji">${icon}</span><span>${label}</span></button>`;
  const page =
    ui.nbPage === 'people'
      ? peoplePage(game)
      : ui.nbPage === 'decisions'
        ? decisionsPage(game)
        : ui.nbPage === 'chapters'
          ? chaptersPage(game)
          : ui.nbPage === 'endings'
            ? endingsPage(game)
            : storyPage(game);
  return `<div class="nb">
    <aside class="nb-side">
      <div class="nb-ws"><span class="nb-ws-i">${I.logo}</span><b>Velvet Empire</b>${I.chevD}</div>
      <div class="nb-search">${I.search}<span>${t('Search')}</span></div>
      <div class="nb-sec">${t('Private')}</div>
      ${nav('story', '📖', t('Story'))}
      ${nav('people', '👥', t('People'))}
      ${nav('decisions', '🧭', t('Decisions'))}
      ${nav('chapters', '📚', t('Chapters'))}
      ${nav('endings', '🏁', t('Endings'))}
      <div class="nb-side-f">${I.plus}<span>${t('New page')}</span></div>
    </aside>
    <main class="nb-main">${page}</main>
    <button class="nb-help"${act('help', { app: 'casebook' })} title="${esc(t('Help (F1)'))}">?</button>
  </div>`;
}

function header(icon: string, title: string, props: string, cover: string) {
  return `<div class="nb-cover ${cover}"></div><div class="nb-page"><div class="nb-icon">${icon}</div><h1 class="nb-title">${esc(title)}</h1>${props}`;
}

function storyPage(game: Game): string {
  const p = game.state.plot;
  if (!p) return `${header('📖', t(STORY_TITLE), '', 'c1')}<p>${t('The story hasn’t started yet.')}</p></div>`;
  const ch = CHAPTERS.find((c) => c.id === p.chapter)!;
  const n = chapterNumber(ch.id);
  const reached = p.ending ? ENDINGS.find((e) => e.id === p.ending) : undefined;
  const ending = reached && endingAsPlayed(reached, p.endingVariant);
  const required = ch.objectives.filter((o) => !o.optional);
  const doneReq = required.filter((o) => p.objectives[o.id]).length;
  const props = `<div class="nb-props">
    <div><span>${I.tag}${t('Status')}</span><b class="nb-pill ${ending ? 'done' : 'prog'}">${ending ? t('Completed') : t('In progress')}</b></div>
    <div><span>${I.note}${t('Chapter')}</span><b>${esc(t('{n} of {total} · {title}', { n, total: CHAPTERS.length, title: t(ch.title) }))}</b></div>
    <div><span>${I.clock}${t('Today')}</span><b>${esc(t('Day {day}', { day: game.day }))}</b></div>
  </div>`;
  const todo = ch.objectives
    .map((o) => {
      const st = p.objectives[o.id];
      return `<li class="${st ?? 'open'}"><span class="nb-box">${st === 'done' ? I.check : st === 'failed' ? I.x : ''}</span><span>${esc(t(o.text))}</span>${o.optional ? `<em>${t('Optional')}</em>` : ''}</li>`;
    })
    .join('');
  const so = p.journal
    .map((j) =>
      j.kind === 'chapter'
        ? `<li class="nb-j-ch">${esc(tx(j.text))}</li>`
        : `<li class="nb-j ${j.kind}"><span>${esc(tx(j.text))}</span><small>${esc(stamp(j.minute))}</small></li>`,
    )
    .join('');
  return `${header('📖', t(STORY_TITLE), props, `c${Math.min(3, n)}`)}
    ${
      ending
        ? `<div class="nb-callout end"><span class="nb-emoji">🏁</span><div><b>${esc(t('Ending: {title}', { title: t(ending.title) }))}</b><p>${esc(t(ending.text))}</p><p class="nb-muted">${t('That’s the end of the story. Your business keeps running.')}</p></div></div>`
        : p.exit
          ? `<div class="nb-callout cross"><span class="nb-emoji">🌆</span><div><b>${esc(t('Your last day: {way}', { way: t(CROSSROADS.find((x) => x.id === p.exit!.id)?.label ?? '') }))}</b><p>${esc(lastDay(p.exit))}</p></div></div>`
          : p.crossroads !== undefined
            ? `<div class="nb-callout cross"><span class="nb-emoji">🔀</span><div><b>${esc(t('The Crossroads'))}</b><p>${esc(t('The story is done. Every way out of this life has a price; choose the one you’ve earned.'))}</p><button class="nb-btn"${act('xr-open')}>${t('Choose your way out')}</button></div></div>`
            : `<div class="nb-callout"><span class="nb-emoji">💡</span><div><b>${esc(t('Chapter {n}: {title}', { n, title: t(ch.title) }))}</b>${ch.epigraph ? epigraph(ch.epigraph, 'nb-epi') : ''}<p>${esc(t(ch.blurb))}</p></div></div>`
    }
    <h2>${t('Objectives')}</h2>
    <div class="nb-prog"><span><i style="width:${required.length ? (doneReq / required.length) * 100 : 100}%"></i></span><small>${esc(t('{done} of {total} required done', { done: doneReq, total: required.length }))}</small></div>
    <ul class="nb-todo">${todo}</ul>
    <h2>${t('Story so far')}</h2>
    <div class="nb-journal">${so ? `<ul>${so}</ul>` : `<p class="nb-muted">${t('Nothing yet.')}</p>`}</div>
  </div>`;
}

/** When the way out you chose plays out: at dusk, or at the midnight it names. */
function lastDay(exit: { due: number }): string {
  return exit.due % 1440 === 0
    ? t('It plays out at midnight, at the end of Day {day}. Until then, anything can still happen.', { day: dayOf(exit.due - 1) })
    : t('It plays out at dusk, Day {day}, 19:00. Until then, anything can still happen.', { day: dayOf(exit.due) });
}

function peoplePage(game: Game): string {
  const p = game.state.plot;
  const known = knownCharacters(game);
  const cards = known
    .map((c) => {
      const trust = Math.round(p?.trust[c.id] ?? c.trust);
      const [label, cls] = trustLabel(trust);
      const left = trust < 0 ? 50 + trust / 2 : 50;
      const width = Math.abs(trust) / 2;
      return `<article class="nb-person">
        <div class="nb-person-h"><span class="nb-av" style="--h:${c.hue}">${esc(initials(c.name))}</span><div><b>${esc(c.name)}</b><small>${esc(t(c.role))}</small></div></div>
        <p>${esc(t(c.blurb))}</p>
        <div class="nb-trust"><span class="nb-trust-bar"><i class="${trust < 0 ? 'neg' : 'pos'}" style="left:${left}%;width:${width}%"></i><em></em></span><b class="nb-pill ${cls}">${esc(t(label))} · ${trust > 0 ? '+' : ''}${trust}</b></div>
      </article>`;
    })
    .join('');
  const hidden = CHARACTERS.length - known.length;
  return `${header('👥', t('People'), `<p class="nb-sub">${t('Everyone who matters in your story, and how much they trust you (−100 to +100). Your replies and payments change it.')}</p><button class="nb-link"${act('open-app', { app: 'relations' })}>${I.graph}<span>${t('See how they’re connected in Relationships')}</span></button>`, 'c2')}
    <div class="nb-people">${cards}</div>
    ${hidden ? `<p class="nb-muted">${esc(t('{n, plural, one {# more person hasn’t} other {# more people haven’t}} entered your story yet.', { n: hidden }))}</p>` : ''}
  </div>`;
}

function decisionsPage(game: Game): string {
  const entries: JournalEntry[] = (game.state.plot?.journal ?? []).filter((j) => j.kind === 'decision');
  const rows = entries
    .slice()
    .reverse()
    .map((j) => `<li><span class="nb-dot"></span><div><b>${esc(tx(j.text))}</b><small>${esc(stamp(j.minute))}</small></div></li>`)
    .join('');
  return `${header('🧭', t('Decisions'), `<p class="nb-sub">${t('Every choice you made by email, newest first.')}</p>`, 'c3')}
    ${rows ? `<ul class="nb-timeline">${rows}</ul>` : `<p class="nb-muted">${t('No decisions yet. Story emails with “Choose your reply” are where you decide.')}</p>`}
  </div>`;
}

function chaptersPage(game: Game): string {
  const p = game.state.plot;
  const rows = CHAPTERS.map((ch, i) => {
    const done = p?.done.includes(ch.id);
    const cur = p?.chapter === ch.id && !p.ending;
    const locked = !done && !cur;
    const name = t('Chapter {n}: {title}', { n: i + 1, title: locked ? '???' : t(ch.title) });
    return `<li class="${done ? 'done' : cur ? 'cur' : 'locked'}"><span class="nb-ch-n">${done ? I.check : locked ? I.lock : i + 1}</span><div><b>${esc(name)}</b><small>${
      done ? t('Completed') : cur ? t('In progress') : t('Locked')
    }</small></div></li>`;
  }).join('');
  const endings = ENDINGS.map((e) => {
    const got = p?.ending === e.id;
    return `<li class="${got ? 'done' : 'locked'}"><span class="nb-ch-n">${got ? '🏁' : I.lock}</span><div><b>${got ? esc(t(e.title)) : '???'}</b><small>${got ? t('Your ending') : t('Not reached')}</small></div></li>`;
  }).join('');
  return `${header('📚', t('Chapters'), `<p class="nb-sub">${esc(t('{story}: a story in {chapters} chapters, with {endings} endings.', { story: t(STORY_TITLE), chapters: CHAPTERS.length, endings: ENDINGS.length }))}</p>`, 'c1')}
    <h2>${t('Chapters')}</h2><ul class="nb-chapters">${rows}</ul>
    <h2>${t('Endings')}</h2><ul class="nb-chapters">${endings}</ul>
  </div>`;
}

/** Every ending, by route: the ones reached on this computer (in any save) and hints for the rest. */
function endingsPage(game: Game): string {
  const got = reachedEndings();
  const mine = game.state.plot?.ending;
  const n = ENDINGS.filter((e) => got[e.id] || e.id === mine).length;
  const routes = ROUTES.map((r) => {
    const list = ENDINGS.filter((e) => e.route === r.id);
    if (!list.length) return '';
    const items = list
      .map((e) => {
        const reached = !!got[e.id] || e.id === mine;
        const sub = e.id === mine ? t('Your ending in this story') : reached ? t('Reached on Day {day}', { day: got[e.id].day }) : t(e.hint);
        return `<li class="${reached ? 'done' : 'locked'}${e.id === mine ? ' cur' : ''}"><span class="nb-ch-n">${reached ? '🏁' : I.lock}</span><div><b>${reached ? esc(t(e.title)) : '???'}</b><small>${esc(sub)}</small>${
          reached ? `<p class="nb-end-t">${esc(t((e.id === mine ? endingAsPlayed(e, game.state.plot?.endingVariant) : e).text))}</p>` : ''
        }</div>${e.id === mine ? `<button class="nb-btn"${act('ending-replay')}>${t('Watch again')}</button>` : ''}</li>`;
      })
      .join('');
    return `<h2>${esc(t(r.name))}</h2><ul class="nb-chapters">${items}</ul>`;
  }).join('');
  return `${header('🏁', t('Endings'), `<p class="nb-sub">${esc(t('{n} of {total} endings reached on this computer. They stay here when you start a new game.', { n, total: ENDINGS.length }))}</p>`, 'c3')}
    ${routes}
  </div>`;
}
