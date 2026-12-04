import { GAME_TITLE } from '../../config/game';
import { TRACKS, TRACK_BY_ID, type Track } from '../../config/music';
import { t } from '../../i18n';
import type { Game } from '../../sim/game';
import { act, esc } from '../html';
import { I } from '../icons';
import { fmtClock, music, trackUrl } from '../music';
import type { Ctx } from '../state';

/** Unlocked track ids, in album order. */
export function unlockedTracks(game: Game): string[] {
  const have = game.state.tracks ?? [];
  return TRACKS.filter((tr) => have.includes(tr.id)).map((tr) => tr.id);
}

/** Album art in the track's colour; a grey padlock for a locked track. */
export function trackArt(tr: Track | null, cls = ''): string {
  return tr ? `<span class="mu-art ${cls}" style="--h:${tr.hue}">${I.music}</span>` : `<span class="mu-art locked ${cls}">${I.lock}</span>`;
}

/** Play/pause, previous and next: the same three buttons in the player bar and in Quick settings. */
export function transport(cls: string, disabled: boolean): string {
  const off = disabled ? ' disabled' : '';
  return `<button class="${cls}"${act('music-prev')}${off} title="${esc(t('Previous'))}">${I.prev}</button>
    <button class="${cls} pp"${act('music-toggle')}${off} title="${esc(music.playing ? t('Pause') : t('Play'))}">${music.playing ? I.pause : I.play}</button>
    <button class="${cls}"${act('music-next')}${off} title="${esc(t('Next'))}">${I.next}</button>`;
}

const REPEAT_TITLE = {
  all: () => t('Repeat: all songs'),
  one: () => t('Repeat: this song'),
  off: () => t('Repeat: off'),
};

/** Encore: a music-streaming app with the game's soundtrack. Tracks unlock as the story moves on. */
export function renderMusic({ game, ui }: Ctx): string {
  music.probe();
  const open = unlockedTracks(game);
  const locked = TRACKS.length - open.length;
  const cur = music.current ? (TRACK_BY_ID.get(music.current) ?? null) : null;
  const total = open.reduce((sum, id) => sum + music.duration(id), 0);

  const rows = TRACKS.map((tr, i) => row(tr, i, open.includes(tr.id), ui.musicNew.includes(tr.id))).join('');
  const meta = [
    t('Original soundtrack'),
    t('{n, plural, one {# song} other {# songs}}', { n: TRACKS.length }),
    ...(total ? [t('{n} min', { n: Math.round(total / 60) })] : []),
  ].join(' · ');

  const pos = ui.musicSeek ?? music.time;
  const dur = music.duration();
  const vol = music.muted ? 0 : music.volume;
  const pct = (x: number) => `${(Math.max(0, Math.min(1, x)) * 100).toFixed(2)}%`;

  return `<div class="mu">
    <div class="mu-top">
      <aside class="mu-side">
        <div class="mu-brand">${I.music}<b>Encore</b></div>
        <nav class="mu-nav">
          <span class="on">${I.home}${t('Home')}</span>
          <span>${I.search}${t('Search')}</span>
        </nav>
        <div class="mu-lib">
          <div class="mu-lib-h">${I.grid}<b>${t('Your Library')}</b></div>
          <div class="mu-pl on"><span class="mu-cover sm">${I.logo}</span><span><b>${esc(GAME_TITLE)}</b><small>${esc(t('Album · {n, plural, one {# song} other {# songs}}', { n: TRACKS.length }))}</small></span></div>
        </div>
      </aside>
      <main class="mu-main">
        <button class="mu-help"${act('help', { app: 'music' })} title="${esc(t('Help (F1)'))}">${I.help}</button>
        <header class="mu-hero">
          <span class="mu-cover">${I.logo}</span>
          <div class="mu-hero-t">
            <small>${t('Album')}</small>
            <h1>${esc(GAME_TITLE)}</h1>
            <p>${esc(meta)}</p>
          </div>
        </header>
        <div class="mu-acts">
          <button class="mu-big"${act('music-toggle')}${open.length ? '' : ' disabled'} title="${esc(music.playing ? t('Pause') : t('Play'))}">${music.playing ? I.pause : I.play}</button>
          <span>${esc(t('{n} of {total} unlocked', { n: open.length, total: TRACKS.length }))}</span>
        </div>
        <div class="mu-list">
          <div class="mu-row mu-head"><span class="mu-n">#</span><span class="mu-t">${t('Title')}</span><span class="mu-d">${I.clock}</span></div>
          ${rows}
        </div>
        ${
          locked
            ? `<div class="mu-tip">${I.lock}<p>${esc(t('{n, plural, one {# more song unlocks} other {# more songs unlock}} as your story moves on.', { n: locked }))}</p><button${act('open-app', { app: 'casebook' })}>${t('Open Casebook')}</button></div>`
            : `<div class="mu-tip all">${I.star}<p>${esc(t('You’ve unlocked the whole soundtrack.'))}</p></div>`
        }
      </main>
    </div>
    <footer class="mu-bar">
      <div class="mu-now">${
        cur
          ? `${trackArt(cur, 'md')}<span><b>${esc(cur.title)}</b><small>${esc(music.background ? t('Background music') : GAME_TITLE)}</small>${versionPicker(cur)}</span>`
          : `<span class="mu-idle">${esc(t('Pick a song to start listening'))}</span>`
      }</div>
      <div class="mu-ctl">
        <div class="mu-btns">
          <span class="mu-sp"></span>
          ${transport('mu-ib', !open.length)}
          <button class="mu-ib mu-rep ${music.repeat}"${act('music-repeat')} title="${esc(REPEAT_TITLE[music.repeat]())}">${I.repeat}</button>
        </div>
        <div class="mu-seek">
          <span>${fmtClock(pos)}</span>
          <input type="range" min="0" max="${(dur || 1).toFixed(2)}" step="0.1" value="${pos.toFixed(2)}" style="--p:${pct(dur ? pos / dur : 0)}" data-input="music-seek" data-change="music-seek"${cur && dur ? '' : ' disabled'} aria-label="${esc(t('Seek'))}"/>
          <span>${fmtClock(dur)}</span>
        </div>
      </div>
      <div class="mu-vol">
        <button class="mu-ib"${act('music-mute')} title="${esc(music.muted ? t('Unmute') : t('Mute'))}">${vol ? I.volume : I.mute}</button>
        <input type="range" min="0" max="1" step="0.01" value="${vol.toFixed(2)}" style="--p:${pct(vol)}" data-input="music-vol" aria-label="${esc(t('Volume'))}"/>
      </div>
    </footer>
  </div>`;
}

/** The chosen recording of a song with several. */
function versionLabel(tr: Track): string {
  const v = tr.versions?.find((x) => x.id === music.versions[tr.id]);
  return v ? t(v.label) : t('Original');
}

/** Buttons to switch recordings, for the song in the player. */
function versionPicker(tr: Track): string {
  if (!tr.versions) return '';
  const chosen = music.versions[tr.id] ?? '';
  const b = (id: string, label: string) => `<button class="mu-ver${chosen === id ? ' on' : ''}"${act('music-ver', { id: tr.id, v: id })} aria-pressed="${chosen === id}">${esc(label)}</button>`;
  return `<span class="mu-vers" role="group" aria-label="${esc(t('Version'))}">${b('', t('Original'))}${tr.versions.map((v) => b(v.id, t(v.label))).join('')}</span>`;
}

function row(tr: Track, i: number, unlocked: boolean, isNew: boolean): string {
  if (!unlocked) {
    return `<div class="mu-row locked">
      <span class="mu-n">${I.lock}</span>
      <span class="mu-t">${trackArt(null, 'sm')}<span><b>${t('Locked song')}</b><small>${esc(tr.hint ? t(tr.hint) : t('Keep playing the story to unlock it'))}</small></span></span>
      <span class="mu-d">–:––</span>
    </div>`;
  }
  const cur = music.current === tr.id;
  const playing = cur && music.playing;
  const missing = !trackUrl(tr.id);
  const num = playing ? `<span class="mu-eq"><i></i><i></i><i></i></span>` : `<em>${i + 1}</em>${I.play}`;
  const dur = music.duration(tr.id);
  return `<button class="mu-row${cur ? ' cur' : ''}"${missing ? ' disabled' : act('music-play', { id: tr.id })} title="${esc(
    missing ? t('The audio file is missing') : playing ? t('Pause') : t('Play “{title}”', { title: tr.title }),
  )}">
    <span class="mu-n">${num}</span>
    <span class="mu-t">${trackArt(tr, 'sm')}<span><b>${esc(tr.title)}${isNew ? `<em class="mu-new">${t('New')}</em>` : ''}</b><small>${esc(missing ? t('The audio file is missing') : tr.versions ? `${t('{n} versions', { n: tr.versions.length + 1 })} · ${versionLabel(tr)}` : GAME_TITLE)}</small></span></span>
    <span class="mu-d">${dur ? fmtClock(dur) : '–:––'}</span>
  </button>`;
}
