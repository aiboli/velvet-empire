import './ui/css/index.css';
import { Game } from './sim/game';
import { deleteSave, loadGame } from './sim/save';
import { World } from './render/world';
import { UI } from './ui/ui';
import { rollStory } from './sim/news';
import { initialLocale, setLocale } from './i18n/loader';
import { t } from './i18n';
import { TitleScreen } from './title/titleScreen';
import { sound } from './audio/engine';
import { music } from './ui/music';
import { MUSIC } from './config/music';
import { SoundMonitor } from './audio/monitor';
import { initMobile } from './ui/mobile';

// A phone gets VelvetOS laid out for its screen (see ui/mobile.ts); set before anything is drawn.
initMobile();

// The language loads first so the very first frame is already translated.
await setLocale(initialLocale(), false);
// Development: Settings › Sound can list sound cues on screen as they fire.
if (import.meta.env.DEV) new SoundMonitor();

// The title screen first: the game is set up once the player has chosen, under the boot screen.
const saved = loadGame();
const title = new TitleScreen(saved);
const choice = await title.run();
if (choice === 'new') deleteSave();

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui') as HTMLElement;

const game = new Game(choice === 'load' ? saved : null);
const world = new World(canvas);
world.setCity(game.state.currentCityId);
world.syncLots(game);
const ui = new UI(uiRoot, game, world);

// One frame now, while the boot screen still covers the page, so the city's shaders are compiled
// before the desktop shows.
world.update(0, game);
ui.frame(0);
world.render();

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  game.update(dt);
  if (!world.paused) world.update(dt, game);
  ui.frame(dt);
  if (!world.paused) world.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// Once the desktop is up and the startup sound has played, the background music fades in.
void title.finish().then(() => setTimeout(() => music.startBackground(), MUSIC.backgroundDelay * 1000));

// Handy for debugging from the browser console during development.
if (import.meta.env.DEV) {
  // e.g. debug.rollStory('police-op') publishes a specific news story (ids in config/news.ts).
  // debug.storyMap() saves and opens the story map dev tool (tools/story-map.html) on this save.
  const debug = {
    rollStory: (id?: string) => rollStory(game, id),
    storyMap: () => (game.save(), window.open('/tools/story-map.html', 'story-map')),
    setLocale,
    t,
  };
  // sound.play('phone.message') plays a cue (ids in config/sounds.ts).
  Object.assign(window, { game, world, ui, debug, sound });
}
