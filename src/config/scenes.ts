import type { SceneKind } from '../sim/types';
import type { Cond } from './plot';

/**
 * Street scenes: what your decisions look like from the outside. You run the business from a
 * laptop, but the city is real: a sting ends with patrol cars round the venue, an unpaid debt with
 * glass on the pavement, a favor with two men in long coats at the door. Each one is played out in
 * the 3D streets (render/scenes/), marked on the City plan (ui/cityMap.ts), and has a small card
 * that says what you see and what you did that led to it.
 *
 * Scenes are there to be seen. They never change money, heat or bookings: the event that started
 * them already did.
 *
 * Where they come from (sim/scenes.ts):
 *   • events: a sting, a raid, a violent client, smashed windows… add one as they happen;
 *   • the state of things: patrols while heat is high, a checkpoint while a police operation runs,
 *     borrowed muscle for as long as the favor lasts. They end when their reason does;
 *   • the story: BEATS below, each once per save.
 *
 * Writing them:
 *   • `text` is what you'd see from across the street, one or two short sentences. `why` is the
 *     decision behind it, as plainly as possible: it's the point of the whole thing.
 *   • Placeholders come from the scene: {venue}, {city}, {name} (a companion), {client}, {who}
 *     (whoever sent them).
 *   • A scene with versions (`look`) has a text for each.
 *   • Nobody in the streets ever recognises you, and no text here says who has or hasn't seen you.
 */

export interface SceneSpec {
  title: string;
  /** What you see. With versions: one text per `look`. */
  text: string | Record<string, string>;
  /** What you did that led to it (a scene can bring its own instead). */
  why?: string | Record<string, string>;
  /** How it bears on you, for its colours. */
  tone: 'bad' | 'warn' | 'good' | 'info';
  /** How long it lasts, in game hours. Without: for as long as what's behind it does. */
  hours?: number;
}

export const SCENES: Record<SceneKind, SceneSpec> = {
  // ------------------------------------------------------------------ the police
  sting: {
    title: 'Sting operation',
    text: 'Patrol cars ring {venue}, lights turning. Two officers are walking {name} out.',
    tone: 'bad',
    hours: 5,
  },
  raid: {
    title: 'Police raid',
    text: 'Patrol cars, a wagon, and tape across the door of {venue}. The whole street has come out to watch.',
    tone: 'bad',
    hours: 6,
  },
  posted: {
    title: 'Closed by the police',
    text: 'One patrol car, one bored officer, and tape across the door of {venue}.',
    tone: 'bad',
  },
  spotted: {
    title: 'Called off',
    text: 'An unmarked car pulls away from {venue}. Nobody in it looks back.',
    why: 'Your security spotted the sting team before it reached the door.',
    tone: 'good',
    hours: 1,
  },
  stakeout: {
    title: 'Somebody’s watching',
    text: 'A dark sedan across the street from {venue}. Two men, one cigarette. It hasn’t moved all day.',
    why: '{who} warned you: Vice means to raid {venue}, unless you lay low.',
    tone: 'warn',
  },
  patrol: {
    title: 'Patrol cars on your street',
    text: 'A black-and-white rolls past your door, slows down, and goes round again.',
    why: 'Heat in {city} is at {heat}. From {n} up, the police start kicking doors in.',
    tone: 'warn',
  },
  checkpoint: {
    title: 'Police checkpoint',
    text: 'Sawhorses, a flashlight, and a question for every driver.',
    why: 'More police in {city}: {label}',
    tone: 'warn',
  },

  // ------------------------------------------------------------------ at your door
  assault: {
    title: 'Ambulance outside',
    text: 'An ambulance and a patrol car outside {venue}. Every window on the street has somebody in it.',
    tone: 'bad',
    hours: 2,
  },
  ejected: {
    title: 'Shown the door',
    text: '{client} is out on the pavement, looking for his hat.',
    tone: 'good',
    hours: 1,
  },
  glass: {
    title: 'Broken windows',
    text: 'Glass all over the pavement outside {venue}. The neighbours saw nothing, and said so twice.',
    tone: 'bad',
    hours: 24,
  },
  guards: {
    title: 'Borrowed muscle',
    text: 'Two of {who}’s men at the door of {venue}. Nobody argues with the coats.',
    why: 'You asked {who} for a favor.',
    tone: 'good',
  },
  muscle: {
    title: 'Sorrel’s men',
    text: 'Two very large men and a black car outside {venue}. They have nowhere else to be.',
    why: 'You didn’t pay Sorrel what he asked for.',
    tone: 'bad',
    hours: 96,
  },
  press: {
    title: 'Photographers',
    text: 'Flashbulbs outside {venue}. Anyone who goes in tonight comes out famous.',
    tone: 'warn',
    hours: 20,
  },
  flowers: {
    title: 'White roses',
    text: 'The delivery boy can’t find the door of {venue} behind all the flowers.',
    why: 'You warned the Countess. The card says “C.”',
    tone: 'good',
    hours: 30,
  },

  // ------------------------------------------------------------------ around town
  coffee: {
    title: 'Coffee at nine',
    text: {
      you: 'Detective Calloway at a table outside the Blue Anchor, with two cups. One of them is yours.',
      ruby: 'Detective Calloway and Ruby at a table outside the Blue Anchor. Ruby is doing the smiling.',
      phone: 'Detective Calloway outside the Blue Anchor, talking to an empty chair.',
      alone: 'Detective Calloway outside the Blue Anchor, with two cups and no company. She keeps checking her watch.',
    },
    why: {
      you: 'You said you’d be there.',
      ruby: 'You sent Ruby.',
      phone: 'You told her she could call.',
      alone: 'You never answered her.',
    },
    tone: 'info',
    hours: 1.5,
  },
  sprinklers: {
    title: 'Trouble with the sprinklers',
    text: 'A fire engine on Mill Street, and a competitor of yours with very wet carpets.',
    why: 'You paid Sorrel. This is how he says thank you.',
    tone: 'info',
    hours: 4,
  },
  arrest: {
    title: 'Arrest on Ferry Street',
    text: 'Two patrol cars have a black sedan boxed in. Three of Sorrel’s men, hands on the roof.',
    why: 'You asked Detective Calloway for help.',
    tone: 'good',
    hours: 5,
  },
  scandal: {
    title: 'Shouting at City Hall',
    text: 'Reporters on the steps of City Hall, all calling for the Councilman. He’s using the side door.',
    why: 'You sent his page of Velma’s book to the Herald.',
    tone: 'info',
    hours: 22,
  },
  pier: {
    title: 'Pier Nine, midnight',
    text: {
      sorrel: 'A black car on the pier with its headlamps on. Three men, waiting for somebody.',
      friday: 'A black car on the pier with its headlamps on, an oil drum, and three men waiting for a book.',
      calloway: 'An unmarked car on the pier, headlamps on the water. Detective Calloway waits. Nobody else comes.',
    },
    why: {
      sorrel: 'You turned down Sorrel’s invitation.',
      friday: 'Sorrel gave you until midnight on Friday.',
      calloway: 'You told Sorrel you’d bring her.',
    },
    tone: 'warn',
    hours: 2,
  },
  gala: {
    title: 'The Countess’s gala',
    text: 'Long cars outside Salon Lumière, and a doorman with a list.',
    why: 'You accepted. Your name is on it.',
    tone: 'info',
    hours: 5,
  },
  salon: {
    title: 'Away for her health',
    text: 'Salon Lumière is shut. Movers carry out the good chairs while the press waits on the steps.',
    why: 'You gave Nina the names.',
    tone: 'info',
    hours: 36,
  },
};

/** When the state of things shows in the streets. */
export const SCENE_RULES = {
  /** Heat from which a patrol car circles your venues, and a second one joins it. */
  patrolHeat: 60,
  patrolHeat2: 75,
  /** A `press` scene is over sooner for a visit than for a celebrity who works there. */
  visitHours: 8,
};

export interface SceneBeat {
  id: string;
  kind: SceneKind;
  /** Starts the first time this holds. Without: started by a `scene` effect (config/story.ts). */
  when?: Cond;
  /** Default: Rustport. */
  city?: string;
  /**
   * Where: `venues` (outside every venue you have there), `venue` (one of them), a landmark's id
   * (plan/maps), or `street:`, a street's name and how far along it (`street:Mill Street@0.25`).
   */
  place: string;
  /** Only starts between these hours of the day (it waits for them): a meeting at nine, a car at midnight. */
  between?: [number, number];
  look?: string;
  /** Default: the kind's own. */
  hours?: number;
}

/**
 * The scenes of the story: keep the two in step. (The kinds `gala`, `salon` and `flowers` are the
 * Countess's, in Lumen City; nothing starts them until her story is written.)
 */
export const BEATS: SceneBeat[] = [
  // Calloway's coffee (Day 4, 09:00), however you answered. Sent to your lawyers, she stays home.
  { id: 'coffee-you', kind: 'coffee', look: 'you', place: 'blueanchor', when: { all: [{ flag: 'seen-calloway' }, { day: 4, hour: 9 }, { not: { day: 4, hour: 11 } }] } },
  { id: 'coffee-ruby', kind: 'coffee', look: 'ruby', place: 'blueanchor', when: { all: [{ flag: 'sent-ruby-calloway' }, { day: 4, hour: 9 }, { not: { day: 4, hour: 11 } }] } },
  { id: 'coffee-phone', kind: 'coffee', look: 'phone', place: 'blueanchor', when: { all: [{ flag: 'phoned-calloway' }, { day: 4, hour: 9 }, { not: { day: 4, hour: 11 } }] } },
  {
    id: 'coffee-alone',
    kind: 'coffee',
    look: 'alone',
    place: 'blueanchor',
    when: { all: [{ received: 'calloway' }, { not: { flag: 'met-calloway' } }, { not: { flag: 'lawyered-calloway' } }, { day: 4, hour: 9 }, { not: { day: 4, hour: 11 } }] },
  },

  // Sorrel says thank you, or sends somebody.
  { id: 'sprinklers', kind: 'sprinklers', place: 'street:Mill Street@0.25', when: { received: 'sorrel-thanks' } },
  { id: 'sorrel-men', kind: 'muscle', place: 'venues', when: { any: [{ received: 'sorrel-war' }, { received: 'sorrel-knock' }] } },
  { id: 'sorrel-arrest', kind: 'arrest', place: 'street:Ferry Street@0.75', when: { flag: 'sorrel-arrested' } },
  {
    id: 'pier-sorrel',
    kind: 'pier',
    look: 'sorrel',
    place: 'sorrel',
    between: [23, 3],
    when: { any: [{ called: 'sorrel-pier', choice: 2 }, { called: 'sorrel-pier', choice: -1 }] },
  },
  { id: 'pier-calloway', kind: 'pier', look: 'calloway', place: 'sorrel', between: [23, 3], when: { called: 'sorrel-pier', choice: 1 } },

  // Friday, from an hour before midnight, whether or not you're coming.
  {
    id: 'pier-friday',
    kind: 'pier',
    look: 'friday',
    place: 'sorrel',
    between: [23, 3],
    when: { all: [{ chapter: 'ch3' }, { flag: 'sorrel-friday' }, { deadline: 1 }] },
  },

  // The councilman's email makes the front page.
  { id: 'purdy-press', kind: 'scandal', place: 'cityhall', when: { flag: 'exposed-purdy' } },
];
