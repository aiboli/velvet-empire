import './ui/css/index.css';
import { Game } from './sim/game';
import { loadGame } from './sim/save';
import { World } from './render/world';
import { UI } from './ui/ui';
import { rollStory } from './sim/news';
import { initialLocale, setLocale } from './i18n/loader';
import { t } from './i18n';

// The language loads first so the very first frame is already translated.
await setLocale(initialLocale(), false);

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui') as HTMLElement;

const game = new Game(loadGame());
const world = new World(canvas);
world.setCity(game.state.currentCityId);
world.syncLots(game);
const ui = new UI(uiRoot, game, world);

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
  Object.assign(window, { game, world, ui, debug });
}
