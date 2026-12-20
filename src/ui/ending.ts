import { DEFAULT_FATES, ENDINGS, EPIGRAPHS, FACES, ROUTES, WIFE_CODA, type Ending, type EndingScreen, type Fate } from '../config/endings';
import { epigraph } from './cards';
import { WIFE } from '../config/home';
import { KID } from '../config/family';
import { sound } from '../audio/engine';
import { t, type Params } from '../i18n';
import type { World } from '../render/world';
import type { Game } from '../sim/game';
import { endingAsPlayed, evalCond } from '../sim/plot';
import { isMet, PEOPLE, type Person } from '../sim/relations';
import { fmtMoney, fmtMoneyShort } from '../util/format';
import { personName } from './apps/relations';
import { recordEnding, reachedEndings } from './endingLog';
import { esc } from './html';
import { I } from './icons';
import { music } from './music';
import { readSeconds } from './subtitles';

/**
 * The closing sequence every ending shares (content in config/endings.ts):
 *
 *   night    the desktop falls away; the camera drifts over the city at dusk (or midnight); the title,
 *            then your last thoughts as subtitles, with The King of Rustport playing
 *   screen   the laptop's own end (shutdown, wipe, seizure…)
 *   herald   the next morning's front page, with a photo of the city
 *   fates    where everyone you met ended up, round you like the Relationships map, and who has
 *            ever seen your face
 *   gallery  every ending, the ones reached on this computer shown; keep playing or sign out
 *
 * It runs in real time over a held game. Click, Enter or Space moves on from a page; Esc skips
 * ahead.
 */

type Stage = 'night' | 'screen' | 'herald' | 'fates' | 'gallery';
const STAGES: Stage[] = ['night', 'screen', 'herald', 'fates', 'gallery'];

/** Seconds into the night: black, the city fades in, the title, the first thought. */
const NIGHT = { city: 1.1, reveal: 2.2, music: 3.2, titleOut: 7, lines: 8, gap: 0.8, after: 1.8 };
/** Seconds each laptop screen plays before the paper arrives. */
const SCREEN_SECONDS = 9;

export class EndingSequence {
  active = false;
  private el: HTMLElement;
  private ending: Ending | null = null;
  private stage: Stage = 'night';
  private t = 0;
  private lines: string[] = [];
  private line = -1;
  private lineEnd = 0;
  private photo = '';
  private firstTime = false;
  private fired = new Set<string>();
  private ringer: { stop: (fade?: number) => void } | null = null;

  constructor(
    private root: HTMLElement,
    private game: Game,
    private world: World,
    private hooks: { onFinish: () => void; onSignOut: () => void; onNewGame: () => void },
  ) {
    this.el = document.createElement('div');
    this.el.className = 'end';
    this.el.hidden = true;
    root.appendChild(this.el);
    this.el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-end]');
      if (!b) return;
      const a = b.dataset.end;
      if (a === 'next') this.next();
      else if (a === 'skip') this.skip();
      else if (a === 'keep') this.finish();
      else if (a === 'signout') this.hooks.onSignOut();
      else if (a === 'new') {
        this.finish();
        this.hooks.onNewGame();
      }
    });
  }

  /** Plays an ending's sequence. `replay`: watching it again from the Casebook. */
  play(id: string, replay = false) {
    const found = ENDINGS.find((x) => x.id === id);
    if (!found || this.active) return;
    const e = endingAsPlayed(found, this.game.state.plot?.endingVariant);
    this.ending = e;
    this.firstTime = replay ? false : recordEnding(id, this.game.day);
    this.active = true;
    this.fired.clear();
    this.lines = e.thoughts.map((x) => t(x, this.vars()));
    this.line = -1;
    this.root.classList.add('ending');
    sound.mix('ending', true);
    this.el.hidden = false;
    this.go('night');
  }

  /** Drops the sequence at once (a save loaded over it). */
  clear() {
    if (!this.active) return;
    this.teardown();
    this.el.hidden = true;
    this.el.innerHTML = '';
  }

  /** Keys while it plays: Esc skips ahead, Enter / Space move on from a page. Swallows the rest. */
  key(e: KeyboardEvent): boolean {
    if (!this.active) return false;
    if (e.key === 'Escape') this.skip();
    else if ((e.key === 'Enter' || e.key === ' ') && this.stage !== 'night' && this.stage !== 'screen') this.next();
    return true;
  }

  update(dt: number) {
    if (!this.active) return;
    this.t += dt;
    if (this.stage === 'night') this.night();
    else if (this.stage === 'screen' && this.t >= SCREEN_SECONDS) this.next();
  }

  // ------------------------------------------------------------ flow

  private once(key: string, at: number, fn: () => void) {
    if (this.t >= at && !this.fired.has(key)) {
      this.fired.add(key);
      fn();
    }
  }

  private night() {
    this.once('stinger', 0.15, () => sound.play('story.ending'));
    this.once('city', NIGHT.city, () => {
      this.world.timeOverride = this.hour();
      this.world.cinematic(true);
    });
    this.once('reveal', NIGHT.reveal, () => this.el.querySelector('.end-black')?.classList.add('out'));
    this.once('music', NIGHT.music, () => music.playEnding('king'));
    this.once('title-in', 0.9, () => this.el.querySelector('.end-title')?.classList.add('in'));
    this.once('title-out', NIGHT.titleOut, () => this.el.querySelector('.end-title')?.classList.remove('in'));
    if (this.t < NIGHT.lines) return;
    // Your last thoughts, one at a time.
    const sub = this.el.querySelector<HTMLElement>('.end-sub');
    if (this.t >= this.lineEnd) {
      if (this.line >= 0 && sub?.classList.contains('in')) {
        sub.classList.remove('in');
        this.lineEnd = this.t + NIGHT.gap;
        return;
      }
      this.line++;
      if (this.line < this.lines.length && sub) {
        sub.textContent = this.lines[this.line];
        sub.classList.add('in');
        this.lineEnd = this.t + readSeconds(this.lines[this.line]);
      } else if (this.line >= this.lines.length) {
        this.once('photo', this.lineEnd, () => this.takePhoto());
        this.once('fade', this.lineEnd + NIGHT.after - 1, () => this.el.querySelector('.end-black')?.classList.remove('out'));
        this.once('screen', this.lineEnd + NIGHT.after, () => this.go('screen'));
      }
    }
  }

  private next() {
    const i = STAGES.indexOf(this.stage);
    if (i < STAGES.length - 1) this.go(STAGES[i + 1]);
  }

  /** Esc: on to the next page (from the night, straight to the laptop). */
  private skip() {
    if (this.stage === 'night' && !this.photo) this.takePhoto();
    this.next();
  }

  private go(stage: Stage) {
    const e = this.ending!;
    this.stage = stage;
    this.t = 0;
    this.ringer?.stop(0.3);
    this.ringer = null;
    this.el.dataset.stage = stage;
    if (stage === 'night') {
      this.el.innerHTML = `<div class="end-black"></div>
        <div class="end-title"><small>${esc(t('Ending'))}</small><h1>${esc(t(e.title))}</h1>${epigraph(EPIGRAPHS.lastNight, 'end-epi')}</div>
        <p class="end-sub"></p>
        <button class="end-skip" data-end="skip">${esc(t('Skip'))} ›</button>`;
      requestAnimationFrame(() => this.el.classList.add('in'));
      return;
    }
    // From the laptop on, the city is behind black: stop flying round it.
    this.world.cinematic(false);
    this.world.timeOverride = null;
    if (stage === 'screen') this.el.innerHTML = `<div class="end-os ${e.screen.kind}">${this.screenHtml(e.screen)}</div><button class="end-skip" data-end="skip">${esc(t('Skip'))} ›</button>`;
    else if (stage === 'herald') this.el.innerHTML = this.heraldHtml(e);
    else if (stage === 'fates') this.el.innerHTML = this.fatesHtml(e);
    else this.el.innerHTML = this.galleryHtml(e);
    this.stageSounds(stage, e.screen);
  }

  private stageSounds(stage: Stage, sc: EndingScreen) {
    if (stage === 'screen') {
      if (sc.kind === 'ringing') this.ringer = sound.loop('phone.ring', { vol: 0.8 });
      if (sc.kind === 'seized') sound.play('alert.security');
      window.setTimeout(() => {
        if (this.stage !== 'screen') return;
        if (sc.kind === 'intake') sound.play('phone.accept');
        else if (sc.kind === 'reset') sound.play('os.boot');
        else if (sc.kind === 'sent') sound.play('os.save');
      }, 5600);
      window.setTimeout(() => {
        if (this.stage === 'screen' && sc.kind !== 'reset' && sc.kind !== 'intake') sound.play('os.signout');
      }, (SCREEN_SECONDS - 1.6) * 1000);
    } else if (stage === 'herald') sound.play('news.page');
    else if (stage === 'fates') {
      this.el.querySelectorAll<HTMLElement>('.end-fate').forEach((_, i) => window.setTimeout(() => this.stage === 'fates' && sound.play('story.contact'), 400 + i * 650));
    } else if (stage === 'gallery' && this.firstTime) sound.play('notify.achievement');
  }

  private takePhoto() {
    try {
      this.world.render();
      this.photo = this.world.renderer.domElement.toDataURL('image/jpeg', 0.82);
    } catch {
      this.photo = '';
    }
  }

  private finish() {
    this.teardown();
    this.el.classList.remove('in');
    window.setTimeout(() => {
      if (this.active) return;
      this.el.hidden = true;
      this.el.innerHTML = '';
    }, 900);
    this.hooks.onFinish();
  }

  private teardown() {
    this.active = false;
    this.ringer?.stop(0.3);
    this.ringer = null;
    this.world.cinematic(false);
    this.world.timeOverride = null;
    this.root.classList.remove('ending');
    sound.mix('ending', false);
  }

  /** The hour of the last night: dusk, unless the ending names its own. */
  private hour(): number {
    return this.ending?.hour ?? 19.3;
  }

  private vars(): Params {
    return { company: WIFE.company, kid: KID.name, cash: fmtMoney(this.game.state.cash), day: this.game.day };
  }

  // ------------------------------------------------------------ pages

  private screenHtml(sc: EndingScreen): string {
    switch (sc.kind) {
      case 'shutdown': {
        const blockers = sc.blockers ?? [];
        return `<div class="eo-spin"></div><p class="eo-big">${esc(t('Shutting down'))}</p>${
          blockers.length
            ? `<div class="eo-block"><b>${esc(t('{n, plural, one {# app is} other {# apps are}} preventing shutdown', { n: blockers.length }))}</b>${blockers
                .map((b) => `<div class="eo-app"><span>${I.logo}</span>${esc(t(b))}<small>${esc(t('Waiting for you'))}</small></div>`)
                .join('')}<div class="eo-btns"><span class="eo-btn hot">${esc(t('Shut down anyway'))}</span><span class="eo-btn">${esc(t('Cancel'))}</span></div></div>`
            : ''
        }`;
      }
      case 'wipe': {
        const files = ['Ledger.xlsx', 'Vmail · Inbox (2,318)', 'Casebook · Story', 'Liberty Crest · Statements', 'Messages', 'Calendar', 'Keyring · Leases', 'Synergy HCM · Staff', 'Photos', 'Browser history'];
        return `<p class="eo-mono">${esc(t('Secure erase'))} · DoD 5220.22-M</p><div class="eo-bar"><i></i></div><ul class="eo-files">${files.map((f, i) => `<li style="--i:${i}">${esc(t('Erased'))} · ${esc(f)}</li>`).join('')}</ul><p class="eo-mono eo-last">${esc(t('0 files remaining'))}</p>`;
      }
      case 'sent':
        return `<div class="eo-copy"><p>${esc(t('Copying {n} items to {to}', { n: '1,204', to: sc.to }))}</p><div class="eo-bar"><i></i></div><small>Ledger.xlsx · Vmail · Liberty Crest</small></div><div class="eo-toast">${I.check}<span>${esc(t('Safe to remove hardware'))}</span></div>`;
      case 'takeover':
        return `<div class="eo-spin"></div><p class="eo-big">${esc(t('Moving your account to {org}…', { org: sc.to }))}</p><p class="eo-small">${esc(t('Some settings are managed by your organisation.'))}</p>`;
      case 'seized':
        return `<div class="eo-police"><span class="eo-badge">${I.shield}</span><b>${esc(t('This device has been seized as evidence'))}</b><p>${esc(t('Rustport Police Department · Vice Division'))}</p><p class="eo-case">${esc(t('Case {n}', { n: `RPD-${this.game.day}-0${(this.game.day * 37) % 900}` }))}</p><p class="eo-small">${esc(t('Do not attempt to sign in.'))}</p></div>`;
      case 'intake':
        return `<div class="eo-form"><h2>${esc(t('Rustport County Jail · Intake'))}</h2>
          <dl>
            <dt>${esc(t('Inmate no.'))}</dt><dd>${4400 + ((this.game.day * 131) % 5500)}</dd>
            <dt>${esc(t('Charges'))}</dt><dd>${esc(t('Promoting prostitution; money laundering; conspiracy'))}</dd>
            <dt>${esc(t('Property'))}</dt><dd>${esc(t('1 laptop · 2 phones · 1 key ring · {cash} in cash', { cash: fmtMoney(Math.max(0, this.game.state.cash)) }))}</dd>
            <dt>${esc(t('Calls allowed'))}</dt><dd>1</dd>
          </dl><span class="eo-stamp">${esc(t('Processed'))}</span></div>`;
      case 'ringing':
        return `<div class="eo-phone"><b class="eo-time">03:12</b>${sc.messages
          .map((m, i) => `<div class="eo-note" style="--i:${i}"><span>${I.bubble}</span><div><b>${esc(this.personLabel(sc.from))}</b><p>${esc(t(m, this.vars()))}</p></div></div>`)
          .join('')}</div>`;
      case 'reset':
        return `<div class="eo-reset"><p class="eo-big">${esc(t('Resetting this PC'))}</p><div class="eo-bar"><i></i></div></div><div class="eo-hi"><h2>${esc(t('Hi there.'))}</h2><p>${esc(t('Let’s get you set up.'))}</p></div>`;
      case 'letter':
        return `<div class="eo-letter">${sc.lines.map((l, i) => `<p style="--i:${i}">${esc(t(l, this.vars()))}</p>`).join('')}</div>`;
    }
  }

  private personLabel(id: string): string {
    const p = PEOPLE.find((x) => x.id === id);
    return p ? personName(p) : id;
  }

  private heraldHtml(e: Ending): string {
    const h = e.herald;
    // The next morning's paper. After midnight, that's today's.
    const day = this.game.day + (this.game.hour < 5 ? 0 : 1);
    return `<div class="end-paper">
        <header class="hp-mast"><small>${esc(t('Rustport · Day {day} · Late edition', { day }))}</small><h1>The Nightly Herald</h1></header>
        <h2 class="hp-head">${esc(t(h.headline))}</h2>
        <p class="hp-deck">${esc(t(h.deck))}</p>
        <div class="hp-cols">
          ${this.pictureHtml(e)}
          <p class="hp-body">${esc(t(h.body))}</p>
        </div>
      </div>
      <button class="end-next" data-end="next">${esc(t('Continue'))} ›</button>`;
  }

  /** The front page's photograph: the city that night, or an empty frame where your face should be. */
  private pictureHtml(e: Ending): string {
    if (e.herald.faceless) return `<figure class="hp-photo blank"><div class="hp-blank"></div><figcaption>${esc(t('Nobody can describe him.'))}</figcaption></figure>`;
    if (!this.photo) return '';
    const h = this.hour();
    return `<figure class="hp-photo"><img src="${this.photo}" alt=""/><figcaption>${esc(h >= 22 || h < 5 ? t('Rustport at midnight. Photo: Herald staff') : t('Rustport at dusk. Photo: Herald staff'))}</figcaption></figure>`;
  }

  /** Who has ever seen your face (config/endings.ts FACES). */
  private facesHtml(): string {
    const seen = FACES.filter((x) => !x.if || evalCond(this.game, x.if));
    const names = seen.map((x) => this.personLabel(x.who)).join(' · ');
    return `<p class="ef-faces"><small>${esc(seen.length === 2 ? t('Only two people have ever seen your face') : t('{n} people have seen your face', { n: seen.length }))}</small>${esc(names)}</p>`;
  }

  private fatesHtml(e: Ending): string {
    // In the Relationships map's order round you, but evenly spaced so no two cards collide.
    const people = PEOPLE.filter((p) => isMet(this.game, p.id)).sort((a, b) => a.angle - b.angle);
    const start = people[0]?.angle ?? 0;
    const cards = people
      .map((p, i) => {
        const a = ((start + (i * 360) / people.length) * Math.PI) / 180;
        const pos = `left:${(50 + Math.sin(a) * 37).toFixed(1)}%;top:${(50 - Math.cos(a) * 37).toFixed(1)}%`;
        return `<div class="end-fate${p.id === 'wife' ? ' wife' : ''}" style="${pos};--h:${p.hue};--i:${i}">
          <span class="ef-av">${esc(initials(p))}</span>
          <div><b>${esc(personName(p))}</b><p>${esc(this.fateOf(e, p))}</p></div>
        </div>`;
      })
      .join('');
    return `<div class="end-fates">
        <div class="ef-center"><small>${esc(t('Where they are now'))}</small><b>${esc(t(e.title))}</b>${this.facesHtml()}</div>
        ${cards}
      </div>
      <button class="end-next" data-end="next">${esc(t('Continue'))} ›</button>`;
  }

  private fateOf(e: Ending, p: Person): string {
    const pick = (list: Fate[] | undefined) => list?.find((x) => !x.if || evalCond(this.game, x.if));
    const f = pick(e.fates?.[p.id]) ?? pick(p.id === 'wife' ? WIFE_CODA : DEFAULT_FATES[p.id]);
    return f ? t(f.text, this.vars()) : '';
  }

  private galleryHtml(e: Ending): string {
    const got = reachedEndings();
    const n = ENDINGS.filter((x) => got[x.id]).length;
    const cols = ROUTES.map((r) => {
      const list = ENDINGS.filter((x) => x.route === r.id);
      if (!list.length) return '';
      return `<section><h3>${esc(t(r.name))}</h3>${list
        .map((x) => {
          const cur = x.id === e.id;
          return got[x.id]
            ? `<div class="eg-card on${cur ? ' cur' : ''}"><b>${esc(t(x.title))}</b><small>${cur ? esc(t('This story')) : esc(t('Reached on Day {day}', { day: got[x.id].day }))}</small></div>`
            : `<div class="eg-card"><b>???</b><small>${esc(t(x.hint))}</small></div>`;
        })
        .join('')}</section>`;
    }).join('');
    return `<div class="end-gallery">
        <h2>${esc(t('Endings'))}</h2>
        <p>${esc(t('{n} of {total} endings reached on this computer', { n, total: ENDINGS.length }))}${this.firstTime ? ` · <em>${esc(t('New'))}</em>` : ''}</p>
        <div class="eg-stats">
          <span><b>${this.game.day}</b>${esc(t('days in business'))}</span>
          <span><b>${(this.game.state.plot?.journal ?? []).filter((j) => j.kind === 'decision').length}</b>${esc(t('decisions made'))}</span>
          <span><b>${fmtMoneyShort(this.game.state.stats.earnedTotal)}</b>${esc(t('house income'))}</span>
        </div>
        <div class="eg-routes">${cols}</div>
        <div class="eg-btns">
          ${
            e.final
              ? `<button class="end-btn primary" data-end="new">${esc(t('New game'))}</button>`
              : `<button class="end-btn primary" data-end="keep">${esc(t('Keep playing'))}</button>`
          }
          <button class="end-btn" data-end="signout">${esc(t('Sign out'))}</button>
        </div>
      </div>`;
  }
}

function initials(p: Person): string {
  if (p.isLabel) return p.emoji || t(p.name).slice(0, 1);
  const words = p.name.split(' ').filter((w) => !/^(det\.|the|mr\.|mrs\.|dr\.)$/i.test(w));
  return words.length > 1 ? `${words[0][0]}${words[words.length - 1][0]}` : (words[0]?.[0] ?? '?');
}
