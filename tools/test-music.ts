/**
 * Soundtrack unlocks (Encore): checks against the real rules, no browser needed.
 *
 *   npm run test:music
 *
 * Covers the track list itself (files, ids), what a new game starts with, unlocking through
 * story progress (direct and on the hourly tick, and after an ending), unlocks being permanent
 * and announced once, old saves catching up silently, and save/load. Exits with code 1 when a
 * check fails.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { TRACKS } from '../src/config/music';
import { CHAPTERS } from '../src/config/plot';
import { Game, type GameEvent } from '../src/sim/game';
import { createNewState } from '../src/sim/newGame';
import { tickPlot } from '../src/sim/plot';
import type { GameState } from '../src/sim/types';

let failures = 0;
let checks = 0;
function check(name: string, ok: boolean, detail = '') {
  checks++;
  if (ok) console.log(`  ✓ ${name}`);
  else {
    failures++;
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const fresh = (seed: number) => {
  const g = new Game(createNewState(seed));
  g.setSpeed(0);
  return g;
};
const step = (g: Game) => (g as unknown as { step(): void }).step();
/** Collects the ids of 'track' events. */
const listen = (g: Game) => {
  const got: string[] = [];
  g.on((e: GameEvent) => {
    if (e.type === 'track') got.push(e.id);
  });
  return got;
};
const same = (a: string[] | undefined, b: string[]) => JSON.stringify(a ?? []) === JSON.stringify(b);
const ids = (...xs: string[]) => xs;
/** The songs you have from the start; then the one Chapter 1 unlocks, and the one an ending unlocks. */
const start = TRACKS.filter((tr) => !tr.unlock).map((tr) => tr.id);
const second = 'legal';
const third = 'king';

console.log('Track list');
// npm runs scripts from the project root.
const missing = TRACKS.filter((tr) => !existsSync(join(process.cwd(), 'src', 'music', tr.file)));
check('every track’s file is in src/music/', !missing.length, missing.map((tr) => tr.file).join(', '));
check('track ids are unique', new Set(TRACKS.map((tr) => tr.id)).size === TRACKS.length);
check('the first track is “Welcome to Rustport” and needs no unlock', TRACKS[0].title === 'Welcome to Rustport' && !TRACKS[0].unlock);
check('every locked track says how to unlock it', TRACKS.every((tr) => !tr.unlock || !!tr.hint));
check('chapters named in unlock rules exist', TRACKS.every((tr) => !tr.unlock || !('chapterDone' in tr.unlock) || CHAPTERS.some((c) => c.id === (tr.unlock as { chapterDone: string }).chapterDone)));

console.log('New game');
{
  const g = fresh(1);
  check('starts with only the starting tracks', same(g.state.tracks, ids(...start)), JSON.stringify(g.state.tracks));
}

console.log('Unlocking through the story');
{
  const g = fresh(2);
  const got = listen(g);
  tickPlot(g);
  check('nothing new while Chapter 1 is under way', got.length === 0 && same(g.state.tracks, ids(...start)));
  g.state.plot!.done.push('ch1');
  tickPlot(g);
  check('finishing Chapter 1 unlocks the second track', same(g.state.tracks, ids(...start, second)), JSON.stringify(g.state.tracks));
  check('…and announces it once', same(got, ids(second)), JSON.stringify(got));
  tickPlot(g);
  tickPlot(g);
  check('it isn’t announced again', got.length === 1);
  g.state.plot!.done.push('ch2');
  g.state.plot!.ending = 'lone-wolf';
  tickPlot(g);
  check('reaching an ending unlocks the third track', same(g.state.tracks, ids(...start, second, third)) && same(got, ids(second, third)), JSON.stringify(got));
  g.state.plot!.done = [];
  g.state.plot!.ending = undefined;
  tickPlot(g);
  check('unlocks are permanent', same(g.state.tracks, ids(...start, second, third)));
}

console.log('The hourly tick');
{
  const g = fresh(3);
  const got = listen(g);
  g.state.plot!.done.push('ch1');
  for (let i = 0; i < 61; i++) step(g);
  check('a track unlocks within the hour without anything else happening', got.includes(second), JSON.stringify(got));
}

console.log('After an ending');
{
  const g = fresh(4);
  const got = listen(g);
  const p = g.state.plot!;
  p.done = CHAPTERS.map((c) => c.id);
  p.ending = 'lone-wolf';
  tickPlot(g);
  check('tracks still unlock once the story is over', same(g.state.tracks, ids(...start, second, third)) && got.length === 2, JSON.stringify(got));
}

console.log('Old saves');
{
  // A save from before the soundtrack existed, already in Chapter 3.
  const old = createNewState(5);
  const seed = new Game(old);
  const p = seed.state.plot!;
  p.done = ['ch1', 'ch2'];
  p.chapter = 'ch3';
  delete (seed.state as Partial<GameState>).tracks;
  const g = fresh(6);
  const got = listen(g);
  g.load(JSON.parse(JSON.stringify(seed.state)));
  check('an old save catches up on load', same(g.state.tracks, ids(...start, second)), JSON.stringify(g.state.tracks));
  check('…without announcing anything', got.length === 0, JSON.stringify(got));
  const early = createNewState(7);
  delete (early as Partial<GameState>).tracks;
  early.plot = undefined;
  const g2 = new Game(early);
  check('an old save from before the story gets the starting tracks', same(g2.state.tracks, ids(...start)), JSON.stringify(g2.state.tracks));
}

console.log('Save and load');
{
  const g = fresh(8);
  g.state.plot!.done.push('ch1');
  tickPlot(g);
  const g2 = fresh(9);
  g2.load(JSON.parse(JSON.stringify(g.state)));
  check('unlocked tracks survive a save', same(g2.state.tracks, ids(...start, second)), JSON.stringify(g2.state.tracks));
  const fresh2 = fresh(10);
  fresh2.newGame();
  check('a new game locks them again', same(fresh2.state.tracks, ids(...start)), JSON.stringify(fresh2.state.tracks));
}

console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures) process.exit(1);
