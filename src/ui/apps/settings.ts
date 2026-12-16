import { GAME_TITLE } from '../../config/game';
import { getLocale, t, tc } from '../../i18n';
import { LOCALES, type LocaleInfo } from '../../i18n/locales';
import stats from '../../i18n/stats.json';
import { act, esc } from '../html';
import { I } from '../icons';
import type { Ctx, UIState } from '../state';
import type { SubSize } from '../subtitles';
import type { Bus } from '../../config/sounds';
import { sound, soundCoverage } from '../../audio/engine';
import { music } from '../music';
import { LOOKS, type Look } from '../../render/look';
import filmPic from '../looks/film.webp';
import inkedPic from '../looks/inked.webp';
import postcardPic from '../looks/postcard.webp';
import pulpPic from '../looks/pulp.webp';

/** Share of the game's text translated into `code` (from `npm run i18n -- check`), or null if unknown. */
function coverage(code: string): number | null {
  if (code === 'en') return 1;
  const s = stats as { total: number; locales: Record<string, { translated: number }> };
  const done = s.locales[code]?.translated;
  return s.total > 0 && done !== undefined ? done / s.total : null;
}

/** VelvetOS Settings — the display language, the city's look, sound, captions for your thoughts, and an About page. */
export function renderSettings({ ui }: Ctx): string {
  const nav = (id: UIState['setPage'], icon: string, label: string) =>
    `<button class="st-nav${ui.setPage === id ? ' on' : ''}"${act('set-page', { p: id })}>${icon}<span>${label}</span></button>`;
  return `<div class="st">
    <aside class="st-side">
      <div class="st-user"><span class="st-av">M</span><div><b>${t('Manager')}</b><small>${t('Local account')}</small></div></div>
      <div class="st-search">${I.search}<span>${t('Find a setting')}</span></div>
      <nav>
        ${nav('language', I.globe, t('Time & language'))}
        ${nav('look', I.brush, t('Personalization'))}
        ${nav('sound', I.volume, t('Sound'))}
        ${nav('captions', I.captions, t('Accessibility'))}
        ${nav('about', I.info, t('About'))}
      </nav>
      <button class="st-help"${act('help', { app: 'settings' })}>${I.help}<span>${t('Get help')}</span></button>
    </aside>
    <main class="st-main">${ui.setPage === 'about' ? about() : ui.setPage === 'captions' ? captions(ui) : ui.setPage === 'sound' ? soundPage() : ui.setPage === 'look' ? lookPage(ui) : language()}</main>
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

/** Personalization: the filter over the city (render/look.ts). It changes behind the window straight away. */
function lookPage(ui: UIState): string {
  const about: Record<Look, [pic: string, name: string, sub: string]> = {
    inked: [inkedPic, t('Inked film'), t('Harbor blue shadows, amber light and a fine ink line')],
    pulp: [pulpPic, t('Dime-store comic'), t('Bold ink, flat colors and dots on cheap paper')],
    film: [filmPic, t('Harbor film'), t('The same film without the ink')],
    postcard: [postcardPic, t('Faded postcard'), t('Washed-out dyes on cream paper')],
  };
  const card = (id: Look) => {
    const [pic, name, sub] = about[id], on = ui.look === id;
    return `<button class="st-look${on ? ' on' : ''}"${act('set-look', { look: id })} aria-pressed="${on}">
      <img src="${pic}" alt="" width="384" height="216"/>
      <span class="st-look-t"><span class="st-radio"></span><span><b>${name}</b><small>${sub}</small></span></span>
    </button>`;
  };
  return `<h1 class="st-h1">${t('Personalization')}<span>›</span>${t('City look')}</h1>
    <section class="st-group">
      <div class="st-card st-head">${I.brush}<div><b>${t('The city outside your window')}</b><small>${t('A filter over the streets, day and night. Apps and the paper map stay as they are.')}</small></div></div>
      <div class="st-looks">${LOOKS.map(card).join('')}</div>
    </section>
    <section class="st-group">
      <h3>${t('Good to know')}</h3>
      <div class="st-card st-note">${I.info}<div><b>${t('Saved on this computer')}</b><small>${t('Like the display language, these settings aren’t part of your save.')}</small></div></div>
    </section>`;
}

/** An on/off switch for a sound setting. */
function soundSwitch(key: 'bgMute' | 'tones' | 'monitor'): string {
  const on = sound.prefs[key];
  // i18n: State of an on/off switch in Settings.
  const label = on ? tc('switch', 'On') : tc('switch', 'Off');
  return `<button class="st-toggle${on ? ' on' : ''}"${act('snd-pref', { k: key })} role="switch" aria-checked="${on}"><span>${label}</span><i></i></button>`;
}

/** Sound: the master volume and one slider per mixer channel (audio/engine.ts, config/sounds.ts). */
function soundPage(): string {
  const p = sound.prefs;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const slider = (which: Bus | 'master' | 'music', v: number, label: string) =>
    `<input class="st-range" type="range" min="0" max="1" step="0.01" value="${v.toFixed(2)}" style="--p:${pct(v)}" data-input="snd-vol" data-bus="${which}" aria-label="${esc(label)}"/><span class="st-pct">${pct(v)}</span>`;
  const channel = (which: Bus | 'music', icon: string, label: string, sub: string, v: number) =>
    `<div class="st-card st-vol${sound.volume ? '' : ' muted'}">${icon}<div class="st-grow"><b>${label}</b><small>${sub}</small></div>${slider(which, v, label)}</div>`;
  const vol = sound.volume;
  const dev = import.meta.env.DEV
    ? `<section class="st-group">
      <h3>${t('Developer')}</h3>
      <div class="st-card st-note">${I.music}<div><b>${t('Sounds')}</b><small>${t('{files} of {total} sounds have an audio file and {synth} are made in code (src/audio/synth/). An audio file in src/sfx/ replaces a sound made in code; the list of sounds is in src/config/sounds.ts.', { files: soundCoverage.files, synth: soundCoverage.synth, total: soundCoverage.cues })}</small></div></div>
      <div class="st-card">${I.bell}<div class="st-grow"><b>${t('Placeholder tones')}</b><small>${t('A short beep for each sound that doesn’t exist yet')}</small></div>${soundSwitch('tones')}</div>
      <div class="st-card">${I.eventlog}<div class="st-grow"><b>${t('Sound monitor')}</b><small>${t('List sounds in a corner of the screen as they play')}</small></div>${soundSwitch('monitor')}</div>
    </section>`
    : '';
  return `<h1 class="st-h1">${t('Sound')}</h1>
    <section class="st-group">
      <div class="st-card st-vol st-master">
        <button class="st-mute"${act('snd-mute')} title="${esc(p.muted ? t('Unmute') : t('Mute'))}" aria-pressed="${p.muted}">${vol ? I.volume : I.mute}</button>
        <div class="st-grow"><b>${t('Volume')}</b><small>${t('Everything VelvetOS plays, music included')}</small></div>
        ${slider('master', vol, t('Volume'))}
      </div>
    </section>
    <section class="st-group">
      <h3>${t('Mixer')}</h3>
      ${channel('ui', I.pointer, t('Interface'), t('Clicks, windows and the things you do'), p.bus.ui)}
      ${channel('alerts', I.bell, t('Notifications'), t('Messages, mail, news and story moments'), p.bus.alerts)}
      ${channel('world', I.car, t('City'), t('Payouts, doors, sirens and trains in the streets'), p.bus.world)}
      ${channel('ambience', I.moon, t('Ambience'), t('The city around you: traffic, the harbor, wind, the night'), p.bus.ambience)}
      ${channel('music', I.music, t('Music'), t('Encore’s volume — the same slider as in the app'), music.volume)}
    </section>
    <section class="st-group">
      <div class="st-card">${I.music}<div class="st-grow"><b>${t('Music when the game starts')}</b><small>${t('The Welcome to Rustport songs play quietly on a loop; pick any song in Encore to take over')}</small></div>
        <button class="st-toggle${music.autoplay ? ' on' : ''}"${act('music-auto')} role="switch" aria-checked="${music.autoplay}"><span>${music.autoplay ? tc('switch', 'On') : tc('switch', 'Off')}</span><i></i></button>
      </div>
      <div class="st-card">${I.taskview}<div class="st-grow"><b>${t('Mute in the background')}</b><small>${t('Silence the game while you’re in another tab or window')}</small></div>${soundSwitch('bgMute')}</div>
    </section>
    ${dev}
    <section class="st-group">
      <h3>${t('Good to know')}</h3>
      <div class="st-card st-note">${I.map}<div><b>${t('City sounds come from where they happen')}</b><small>${t('Zoom in to hear the streets up close; what happens on the left of the screen is heard on the left.')}</small></div></div>
      <div class="st-card st-note">${I.info}<div><b>${t('Saved on this computer')}</b><small>${t('Like the display language, these settings aren’t part of your save.')}</small></div></div>
    </section>`;
}

/** Accessibility › Captions: the subtitles that show your thoughts (ui/subtitles.ts). */
function captions(ui: UIState): string {
  const p = ui.subs;
  // i18n: State of an on/off switch in Settings.
  const onOff = p.on ? tc('switch', 'On') : tc('switch', 'Off');
  const size = (id: SubSize, label: string) =>
    `<button class="st-seg-b${p.size === id ? ' on' : ''}"${act('subs-size', { size: id })} aria-pressed="${p.size === id}">${label}</button>`;
  return `<h1 class="st-h1">${t('Accessibility')}<span>›</span>${t('Captions')}</h1>
    <section class="st-group">
      <div class="st-cc${p.on ? '' : ' off'}" data-size="${p.size}" aria-hidden="true">
        <span class="st-cc-tag">${t('Preview')}</span>
        <p class="sub">${esc(t('This is how your thoughts appear on screen.'))}</p>
      </div>
    </section>
    <section class="st-group">
      <div class="st-card">${I.captions}<div class="st-grow"><b>${t('Thought captions')}</b><small>${t('Show what you’re thinking as captions above the taskbar')}</small></div>
        <button class="st-toggle${p.on ? ' on' : ''}"${act('subs-on', { on: p.on ? 0 : 1 })} role="switch" aria-checked="${p.on}">
          <span>${onOff}</span><i></i>
        </button>
      </div>
      <div class="st-card">${I.search}<div class="st-grow"><b>${t('Caption size')}</b><small>${t('Bigger text is easier to read on a large or distant screen')}</small></div>
        <div class="st-seg" role="group" aria-label="${esc(t('Caption size'))}">${size('small', tc('caption size', 'Small'))}${size('medium', tc('caption size', 'Medium'))}${size('large', tc('caption size', 'Large'))}</div>
      </div>
    </section>
    <section class="st-group">
      <h3>${t('Good to know')}</h3>
      <div class="st-card st-note">${I.clock}<div><b>${t('Captions never stop the clock')}</b><small>${t('They play in real time at any game speed. While a dialog is open they wait, so you don’t miss one.')}</small></div></div>
      <div class="st-card st-note">${I.info}<div><b>${t('Saved on this computer')}</b><small>${t('Like the display language, these settings aren’t part of your save.')}</small></div></div>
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
