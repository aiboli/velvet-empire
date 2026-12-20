import * as THREE from 'three';
import { CITY_ORDER } from '../config/cities';
import { FAVORS } from '../config/favors';
import { SCENES } from '../config/scenes';
import { t, tx } from '../i18n';
import { whereIs } from '../plan/places';
import type { Cover } from '../render/scenes/viewpoint';
import type { World } from '../render/world';
import { nameOf } from '../sim/favors';
import type { Game } from '../sim/game';
import { isMet } from '../sim/relations';
import { scenesIn, sceneText, type LiveScene } from '../sim/scenes';
import type { SceneKind } from '../sim/types';
import { fmtMoney, fmtWhen } from '../util/format';
import { cityName } from './apps/common';
import { act, btn, esc } from './html';
import { I } from './icons';
import { sceneIcon } from './sceneIcons';

/**
 * What's going on in the streets because of you (sim/scenes.ts), over the streets: a small tag at
 * each place, above the venue's own label, and a caption for the one you've gone down to look at,
 * which says what you see, what you did that led to it, and what you can do about it.
 *
 * A scene you haven't seen yet has a pulsing tag, and one that's out of the picture waits at the
 * edge of the screen with an arrow pointing to it.
 */

/** Room left at the edges of the screen. */
const EDGE = 14;
/** The venue's own label stands between its roof and the tags. */
const LABEL = 46;
/** From this far up, only what's new still says what it is. */
const FAR = 150;
/** Seconds a new tag has to have been in plain sight before it stops asking for attention (three times that at the edge of the screen). */
const NOTICED = 6;
/** Seconds between looks at what the player can see. */
const GLANCE = 0.5;
/** Began this many game minutes ago or less: news, even in a city you've only just arrived in. */
const JUST = 3;

/** Only a drawing: the venue's label says the rest, or it never stands still. */
const QUIET = new Set<SceneKind>(['posted', 'patrol']);
/** It's worth knowing when it's over. */
const LASTS = new Set<SceneKind>(['posted', 'guards', 'checkpoint', 'muscle', 'press']);
/** What the tag is about has lights on its roof. */
const SIRENS = new Set<SceneKind>(['sting', 'raid']);

interface Group {
  el: HTMLElement;
  html: string;
  lot?: number;
  scenes: LiveScene[];
  size: { w: number; h: number } | null;
}

export class SceneTags {
  /** Something happened: have another look before the next game minute. */
  stale = true;
  /** The scene the caption is about, while it's up. */
  private shown: LiveScene | null = null;
  private over = false;
  private readonly card = document.createElement('section');
  private cardHtml = '';
  private readonly groups = new Map<string, Group>();
  private live: LiveScene[] = [];
  /** New scenes, and how long each has been in sight. */
  private readonly fresh = new Map<string, number>();
  private known = new Set<string>();
  private of: object | null = null;
  private city = '';
  private minute = -1;
  private glance = 0;
  private taken = { left: 0, foot: 0 };
  private readonly v = new THREE.Vector3();

  constructor(
    private readonly layer: HTMLElement,
    private readonly world: World,
    private readonly game: Game,
    /** What else is on the screen, in pixels: the desktop's icons on the left, and the taskbar and subtitles at the bottom. */
    private readonly room: () => { left: number; foot: number },
  ) {
    this.card.className = 'sc-card';
    layer.append(this.card);
  }

  // ------------------------------------------------------------------ the caption

  get open(): LiveScene | null {
    return this.shown;
  }

  /** Puts up the caption for a scene. */
  show(x: LiveScene) {
    this.shown = x;
    this.over = false;
    if (this.fresh.delete(x.key)) this.sort();
    this.write();
    this.card.classList.add('on');
  }

  close() {
    this.shown = null;
    this.card.classList.remove('on');
  }

  /** How much of the screen the caption takes: from the bottom up, or from the left where it's at the side (a phone held sideways). */
  get cover(): Cover {
    const { offsetLeft: x, offsetTop: y, offsetWidth: w } = this.card, W = window.innerWidth;
    if (!this.shown) return { left: 0, bottom: 0 };
    return x < W * 0.1 && w < W * 0.6 ? { left: (x + w) / W, bottom: 0 } : { left: 0, bottom: Math.max(0, 1 - y / window.innerHeight) };
  }

  /** The scene after (or before) the one being looked at. */
  step(by: number): LiveScene | null {
    const i = this.live.findIndex((x) => x.key === this.shown?.key), n = this.live.length;
    return n ? this.live[(i < 0 ? 0 : i + by + n) % n] : null;
  }

  private write() {
    const x = this.shown;
    if (!x) return;
    const { title, text, why } = sceneText(x), tone = SCENES[x.kind].tone, now = this.game.state.minute;
    const i = this.live.findIndex((l) => l.key === x.key), n = this.live.length;
    const facts = [this.whereabouts(x)];
    if (x.at !== undefined) facts.push(t('since {when}', { when: fmtWhen(x.at, now) }));
    if (x.until !== undefined && LASTS.has(x.kind)) facts.push(t('until {when}', { when: fmtWhen(x.until, now) }));
    const pages = n > 1 && i >= 0
      ? `<nav>${btn(I.chevL, 'scene-step', { by: -1 }, { title: t('Previous scene') })}<span>${i + 1}/${n}</span>${btn(I.chevR, 'scene-step', { by: 1 }, { title: t('Next scene') })}</nav>`
      : '';
    const html = `<header><span class="sc-ic">${sceneIcon(x.kind)}</span><div><h3>${esc(tx(title))}</h3><small>${esc(facts.join(' · '))}</small></div>${pages}</header>
      <p>${esc(this.over ? t('It’s over. The street goes back to minding its own business.') : tx(text))}</p>
      ${why ? `<div class="sc-why"><b>${esc(t('What led to it'))}</b><p>${esc(tx(why))}</p></div>` : ''}
      <footer>${this.over ? '' : this.action(x)}${btn(esc(t('Back')), 'scene-back', {}, { cls: 'sc-back' })}</footer>`;
    this.card.className = `sc-card on ${tone}`;
    if (html !== this.cardHtml) this.card.innerHTML = this.cardHtml = html;
  }

  /** Where it is, the way people would say it. */
  private whereabouts(x: LiveScene): string {
    if (x.lot !== undefined) return this.game.venueAt(x.city, x.lot)?.name ?? cityName(x.city);
    if (x.place?.startsWith('street:')) return x.place.slice(7).split('@')[0];
    const l = this.world.view.plan.landmarks.find((m) => m.id === x.place);
    return l ? t(l.name) : cityName(x.city);
  }

  /** The one thing you could do about it from here. */
  private action(x: LiveScene): string {
    const g = this.game, v = x.lot === undefined ? undefined : g.venueAt(x.city, x.lot);
    switch (x.kind) {
      case 'stakeout':
      case 'patrol':
      case 'checkpoint':
        return g.state.cities[x.city].layLow ? `<span class="sc-note">${I.moon}${esc(t('Laying low'))}</span>` : btn(esc(t('Lay low')), 'laylow', { city: x.city });
      case 'glass':
        return v ? btn(esc(t('Clean · {cost}', { cost: fmtMoney(g.cleanCost(v)) })), 'clean', { id: v.id }, { disabled: g.state.cash < g.cleanCost(v) }) : '';
      case 'sting':
      case 'raid':
      case 'posted': {
        // Somebody you know may be able to get the door open again.
        const f = FAVORS.find((f) => isMet(g, f.from) && f.effects?.some((e) => e.kind === 'reopen' && e.city === x.city));
        return f ? btn(esc(t('Ask {name}', { name: nameOf(f.from) })), 'rel-open', { id: f.from }) : '';
      }
      case 'assault':
        return v && !g.staffAt(v.id).some((s) => s.role === 'security') ? btn(esc(t('Hire security')), 'open-app', { app: 'hirewire', tab: 'staff' }) : '';
      case 'press':
      case 'scandal':
      case 'salon':
        return btn(esc(t('Read the Herald')), 'open-app', { app: 'news' });
      case 'spotted':
      case 'ejected':
      case 'guards':
        return '';
      default:
        return btn(esc(t('Open Casebook')), 'open-app', { app: 'casebook' });
    }
  }

  // ------------------------------------------------------------------ the tags

  /** A new language: write everything again. */
  relabel() {
    for (const g of this.groups.values()) g.html = '';
    this.cardHtml = '';
    this.stale = true;
  }

  /** What's going on now, and what of it is new. */
  private look() {
    const { game: g, world: w } = this, city = w.view.id;
    const arrived = this.of !== g.state || this.city !== city;
    this.of = g.state;
    this.city = city;
    this.minute = g.state.minute;
    this.stale = false;
    this.live = scenesIn(g, city);
    if (arrived) this.fresh.clear();
    for (const x of this.live) {
      const news = arrived ? x.at !== undefined && this.minute - x.at <= JUST : !this.known.has(x.key);
      // The car they leave behind isn't news: you've just had the rest of them.
      if (news && x.kind !== 'posted' && x.key !== this.shown?.key) this.fresh.set(x.key, 0);
    }
    this.known = new Set(this.live.map((x) => x.key));
    for (const key of this.fresh.keys()) if (!this.known.has(key)) this.fresh.delete(key);
    this.sort();
    if (!this.shown) return;
    const still = this.live.find((x) => x.key === this.shown!.key);
    this.over = !still;
    if (still) this.shown = still;
    this.write();
  }

  /** One stack of tags for each place. */
  private sort() {
    const wanted = new Map<string, LiveScene[]>();
    for (const x of this.live) {
      const id = x.lot !== undefined ? `lot:${x.lot}` : x.key, list = wanted.get(id);
      if (list) list.push(x);
      else wanted.set(id, [x]);
    }
    for (const [id, g] of this.groups) {
      if (wanted.has(id)) continue;
      g.el.remove();
      this.groups.delete(id);
    }
    for (const [id, scenes] of wanted) {
      let g = this.groups.get(id);
      if (!g) {
        const el = document.createElement('div');
        el.className = 'sc-group';
        this.layer.prepend(el);
        this.groups.set(id, (g = { el, html: '', lot: scenes[0].lot, scenes, size: null }));
      }
      g.scenes = scenes;
      const html = scenes.map((x) => this.tag(x)).join('');
      if (html === g.html) continue;
      g.el.innerHTML = g.html = html;
      g.size = null;
    }
  }

  private tag(x: LiveScene): string {
    const title = tx(sceneText(x).title), fresh = this.fresh.has(x.key);
    const cls = ['sc-tag', SCENES[x.kind].tone, QUIET.has(x.kind) && 'quiet', SIRENS.has(x.kind) && 'siren', fresh && 'fresh'].filter(Boolean).join(' ');
    return `<button class="${cls}"${act('scene', { key: x.key, city: x.city })} title="${esc(title)}"><i class="sc-way">${I.chevR}</i>${sceneIcon(x.kind)}<span>${esc(title)}</span><small>${esc(this.whereabouts(x))}</small></button>`;
  }

  /** Where a stack goes: on top of the venue's or landmark's label, or over the street. */
  private anchor(g: Group): boolean {
    const { view, stage } = this.world, x = g.scenes[0];
    if (g.lot !== undefined) {
      const lot = view.lots[g.lot];
      this.v.set(lot.center.x, lot.center.y + lot.height + 1.4, lot.center.z);
      return true;
    }
    if (x.kind === 'patrol') {
      const car = stage.find(x.key)?.lead;
      if (!car?.visible) return false;
      this.v.set(car.position.x, car.position.y + 2.4, car.position.z);
      return true;
    }
    const at = whereIs(view.plan, x);
    if (!at) return false;
    this.v.set(at.x, view.landmarks.find((l) => l.landmark.id === x.place)?.labelY ?? 5, at.y);
    return true;
  }

  /** `quiet`: something's in front of the streets, so nothing on them has been seen. */
  update(dt: number, quiet: boolean) {
    const { world: w, game: g } = this;
    if (w.paused || !w.view) return;
    if (this.stale || this.of !== g.state || this.minute !== g.state.minute || this.city !== w.view.id) this.look();
    this.glance -= dt;
    const look = this.glance <= 0;
    if (look) {
      this.glance = GLANCE;
      this.taken = this.room();
    }
    const { left, foot } = this.taken, W = window.innerWidth, H = window.innerHeight - foot;
    this.layer.classList.toggle('far', w.camera.position.distanceTo(w.controls.target) > FAR);
    this.layer.classList.toggle('held', !!this.shown && w.attending);
    let noticed = false;
    for (const grp of this.groups.values()) {
      const news = grp.scenes.some((x) => this.fresh.has(x.key));
      if (!this.anchor(grp)) {
        grp.el.style.display = 'none';
        continue;
      }
      const up = grp.lot !== undefined ? LABEL : grp.scenes[0].place && !grp.scenes[0].place.startsWith('street:') ? 18 : 8;
      const p = this.v.project(w.camera), behind = p.z > 1;
      let x = (p.x * 0.5 + 0.5) * W, y = (-p.y * 0.5 + 0.5) * (H + foot) - up;
      const out = behind || x < -20 || x > W + 20 || y < 0 || y > H;
      if (out && !news) {
        grp.el.style.display = 'none';
        continue;
      }
      grp.el.style.display = '';
      if (grp.el.classList.contains('edge') !== out) {
        grp.el.classList.toggle('edge', out);
        grp.size = null;
      }
      grp.size ??= { w: grp.el.offsetWidth, h: grp.el.offsetHeight };
      const { w: gw, h: gh } = grp.size;
      if (out) {
        // Straight at it from the middle of the screen, as far as there's room.
        const dx = (x - W / 2) * (behind ? -1 : 1), dy = behind ? H : y - gh / 2 - H / 2;
        const k = Math.min(1, (W / 2 - EDGE - gw / 2 - (dx < 0 ? left : 0)) / Math.max(1, Math.abs(dx)), (H / 2 - EDGE - gh / 2) / Math.max(1, Math.abs(dy)));
        x = W / 2 + dx * k;
        y = H / 2 + dy * k + gh / 2;
        grp.el.style.setProperty('--way', `${Math.atan2(dy, dx).toFixed(2)}rad`);
      } else if (news) {
        x = Math.max(left + EDGE + gw / 2, Math.min(W - EDGE - gw / 2, x));
        y = Math.max(EDGE + gh, y);
      }
      grp.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      // In plain sight? Windows and the rest of the desktop lie over the streets.
      if (look && news && !quiet && document.elementFromPoint(x, y - gh / 2)?.closest('.sc-group') === grp.el) {
        for (const s of grp.scenes) {
          const seen = this.fresh.get(s.key);
          if (seen === undefined) continue;
          if (seen > NOTICED) noticed = this.fresh.delete(s.key);
          else this.fresh.set(s.key, seen + (out ? GLANCE / 3 : GLANCE));
        }
      }
    }
    if (noticed) this.sort();
  }
}

/** The city a scene is in. */
export const cityOf = (game: Game, key: string) => CITY_ORDER.find((id) => scenesIn(game, id).some((x) => x.key === key));
