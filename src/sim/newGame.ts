import { BALANCE, SAVE_VERSION } from '../config/game';
import { CITIES, CITY_ORDER, START_CITY } from '../config/cities';
import { msg } from '../i18n';
import { VENUE_TYPES } from '../config/venues';
import { Rng } from './rng';
import { fillPools, randomLooks } from './people';
import type { GameState } from './types';

export function createNewState(seed: number): GameState {
  const rng = new Rng(seed);
  const s: GameState = {
    version: SAVE_VERSION,
    minute: BALANCE.startMinute,
    cash: BALANCE.startCash,
    rngState: seed,
    nextId: 1,
    currentCityId: START_CITY,
    cities: {},
    venues: [],
    companions: [],
    staff: [],
    inquiries: [],
    bookings: [],
    lawyer: false,
    ledger: [{ day: 1, lines: {} }],
    log: [],
    modifiers: [],
    news: [],
    newsDay: 1,
    newsToday: 0,
    // Fresh, so the opening thought plays (ensureThoughts would skip it as an old save's past).
    thoughts: { played: [], queue: [] },
    relations: { met: {}, ties: {}, seen: 0 },
    favors: { asked: {}, perks: [], debts: [], raids: [] },
    choices: [],
    goalsDone: [],
    stats: { served: 0, busts: 0, incidents: 0, earnedTotal: 0, inquiries: 0 },
    night: { served: 0, income: 0, noShows: 0, busts: 0, incidents: 0, missed: 0 },
    negativeDays: 0,
    gameOver: false,
    seenIntro: false,
  };
  const nextId = () => s.nextId++;

  for (const id of CITY_ORDER) {
    const start = id === START_CITY;
    s.cities[id] = {
      id,
      unlocked: start,
      heat: start ? 5 : 0,
      rep: start ? 20 : 10,
      ads: {},
      autoScreen: false,
      layLow: false,
      candidates: [],
      staffCandidates: [],
      poolRefreshedDay: 1,
      regulars: [],
    };
  }

  // Starting setup: one small apartment and one companion.
  const venueId = nextId();
  const venueName = VENUE_TYPES.apartment.names[0];
  s.venues.push({
    id: venueId,
    cityId: START_CITY,
    lot: 0,
    typeId: 'apartment',
    name: venueName,
    decor: 0,
    condition: 90,
    closedUntil: 0,
    openedDay: 1,
  });
  s.companions.push({
    id: nextId(),
    name: 'Ruby',
    age: 27,
    cityId: START_CITY,
    venueId,
    charm: 58,
    skill: 46,
    discretion: 62,
    energy: 100,
    morale: 65,
    cut: 0.5,
    unavailableUntil: 0,
    unavailableReason: '',
    bookingsShift: 0,
    bookingsTotal: 0,
    earned: 0,
    hiredDay: 1,
    looks: randomLooks(rng),
    // Velma's best, and a story character (config/plot.ts CHARACTERS).
    storyId: 'ruby',
  });
  fillPools(rng, s.cities[START_CITY], nextId, new Set(['Ruby']));
  s.log.push({
    minute: s.minute,
    cityId: START_CITY,
    kind: 'info',
    text: msg('You signed the lease on {venue} in {city}. {name} is ready to work.', { venue: venueName, city: msg(CITIES[START_CITY].name), name: 'Ruby' }),
  });
  s.rngState = rng.state;
  return s;
}
