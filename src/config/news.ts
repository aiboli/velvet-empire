import type { NewsCategory } from '../sim/types';

/**
 * The Nightly Herald — random news stories that drop through the day. Many change the
 * game: police operations (announced ahead, so you can prepare), celebrity sightings and
 * hires, conventions, storms, price swings. Others are just local colour.
 *
 * Placeholders: {city} {celeb} {vip} {venue} {rival} {op} {team} {conv} {official}
 * {senator} {street} {day} (day the effect starts) {days} (how long it lasts).
 */

export const NEWS = {
  /** Chance per hour between 07:00 and 22:00 that a story drops (≈1.4 stories a day). */
  perHour: 0.09,
  maxPerDay: 3,
  /** Articles kept in the archive. */
  keep: 40,
  /** Share of stories set in a city where you run venues (the rest can be anywhere). */
  operatingBias: 0.75,
  /** How long a celebrity stays on the hiring market. */
  celebDays: 3,
  /** When a celebrity joins: reputation, heat and a demand boost for this many days. */
  celebHireRep: 8,
  celebHireHeat: 10,
  celebHireDemand: 1.3,
  celebHireDays: 4,
};

export type NewsEffect =
  | { kind: 'demand' | 'police' | 'price'; mult: number }
  | { kind: 'rep' | 'heat'; amount: number }
  | { kind: 'celebCandidate' };

export interface NewsTemplate {
  id: string;
  category: NewsCategory;
  weight: number;
  /**
   * Where the story is set: 'operating' — a city you run venues in (sometimes anywhere);
   * 'venue' — must name one of your venues; 'water' — a harbor or beach city you operate in;
   * 'any' — anywhere (no effects matter for locked cities).
   */
  where: 'operating' | 'venue' | 'water' | 'any';
  /** Days between the story and the effect starting (police operations are announced early). */
  leadDays?: [number, number];
  /** How long multiplier effects last, in days. */
  days?: [number, number];
  effects: NewsEffect[];
  /** Label for the active effect chip (city widget). */
  label?: string;
  headlines: string[];
  decks: string[];
  bodies: string[];
  art: string;
}

export const NEWS_TEMPLATES: NewsTemplate[] = [
  // ---------------------------------------------------------------- police
  {
    id: 'police-op',
    category: 'Police',
    weight: 6,
    where: 'operating',
    leadDays: [1, 2],
    days: [3, 4],
    effects: [{ kind: 'police', mult: 2.2 }],
    label: '🚓 {op}',
    headlines: ['Vice squad plans ‘{op}’ in {city}, starting Day {day}', 'Police confirm {days}-day vice sweep in {city} from Day {day}'],
    decks: [
      'Officials say undercover teams will “flood” nightlife listings for {days} days.',
      '{official} promises “zero tolerance” as {op} gets the green light.',
    ],
    bodies: [
      '{official} told reporters the operation would target online classifieds and “anyone who looks like they’re enjoying themselves”. Expect plain-clothes officers posing as first-time clients. Defence lawyers advise venues to verify every new client — or to simply close for a few days.',
    ],
    art: 'police',
  },
  {
    id: 'police-memo',
    category: 'Police',
    weight: 3,
    where: 'operating',
    days: [2, 3],
    effects: [{ kind: 'police', mult: 1.5 }],
    label: '🚓 Undercover push',
    headlines: ['Leaked memo: undercover officers told to pose as “nervous first-timers”', 'Herald obtains vice overtime roster for {city}'],
    decks: ['The memo approves extra undercover shifts in {city} this week.', 'Dozens of officers are booked for “online engagement” shifts.'],
    bodies: [
      'The internal memo, seen by the Herald, instructs officers to “ask a lot of questions about prices” and to “seem a little sweaty”. A police spokesperson said the force does not comment on operational matters, then commented on them at length.',
    ],
    art: 'police',
  },
  {
    id: 'police-election',
    category: 'Politics',
    weight: 3,
    where: 'operating',
    days: [3, 5],
    effects: [{ kind: 'police', mult: 1.6 }, { kind: 'heat', amount: 6 }],
    label: '🗳️ Election crackdown',
    headlines: ['Mayoral hopeful vows to “clean up” {city} nightlife', '{city} election turns into a morality contest'],
    decks: ['Police step up patrols as the campaign heats up.', 'Both candidates promise more vice raids. Neither promises to fix the potholes.'],
    bodies: [
      'With the vote days away, the candidates are competing to look tough on nightlife. The police chief, who reports to whoever wins, has quietly doubled vice patrols “just in case”.',
    ],
    art: 'politics',
  },
  {
    id: 'police-cuts',
    category: 'Police',
    weight: 4,
    where: 'operating',
    days: [3, 5],
    effects: [{ kind: 'police', mult: 0.6 }],
    label: '✂️ Vice budget cut',
    headlines: ['{city} council slashes vice squad budget', 'Overtime freeze grounds {city}’s undercover unit'],
    decks: ['Fewer undercover shifts this week, police union warns.', 'Officers told to “prioritise actual crime” until funds return.'],
    bodies: [
      'A budget shortfall means the vice unit will run with a skeleton crew for the rest of the week. The police union called the decision “reckless”; local bar owners called it “Tuesday”.',
    ],
    art: 'police',
  },
  {
    id: 'police-scandal',
    category: 'Police',
    weight: 3,
    where: 'operating',
    days: [3, 4],
    effects: [{ kind: 'police', mult: 0.5 }, { kind: 'heat', amount: -10 }],
    label: '🗞️ Police scandal',
    headlines: ['Vice captain arrested in bribery scandal', '{city} vice unit suspended after evidence-room “mix-up”'],
    decks: ['The unit is “in disarray”, sources say — stings paused pending review.', 'Internal affairs is now investigating the investigators.'],
    bodies: [
      'Prosecutors allege the captain accepted envelopes, holidays and “a very nice watch”. Until the review ends, undercover operations in {city} are effectively on hold.',
    ],
    art: 'police',
  },
  {
    id: 'rival-raided',
    category: 'Police',
    weight: 3,
    where: 'operating',
    days: [2, 3],
    effects: [{ kind: 'demand', mult: 1.3 }, { kind: 'police', mult: 1.2 }],
    label: '🚨 {rival} shut down',
    headlines: ['Police raid {rival} in {city}; owner charged', '{rival} padlocked after midnight raid'],
    decks: ['Its regulars are shopping around — but officers are still in the area.', 'Neighbours report “a lot of very surprised men in bathrobes”.'],
    bodies: [
      'Officers seized cash, ledgers and a karaoke machine. With {rival} closed, its clientele is looking for new places to go — and the vice squad, encouraged by its success, is still watching the neighbourhood.',
    ],
    art: 'police',
  },

  // ------------------------------------------------------------- celebrity
  {
    id: 'celeb-visit',
    category: 'Celebrity',
    weight: 4,
    where: 'venue',
    days: [2, 3],
    effects: [{ kind: 'demand', mult: 1.4 }, { kind: 'rep', amount: 5 }, { kind: 'heat', amount: 4 }],
    label: '⭐ Celebrity buzz',
    headlines: ['{vip} spotted leaving {venue} at 3 a.m.', 'Paparazzi catch {vip} outside {venue}'],
    decks: ['Fans flood social media — and the venue’s phone hasn’t stopped ringing.', 'A spokesperson says the star was “just asking for directions”.'],
    bodies: [
      'Grainy photos of {vip} ducking out of {venue} went viral overnight. Business is booming as curious clients ask for “whatever they had”. Not all the attention is welcome: a camera crew has been parked across the street since dawn.',
    ],
    art: 'celeb',
  },
  {
    id: 'celeb-rival',
    category: 'Celebrity',
    weight: 3,
    where: 'operating',
    days: [2, 3],
    effects: [{ kind: 'demand', mult: 0.85 }],
    label: '🥂 {rival} is hot',
    headlines: ['{vip} throws wild party at {rival}', '{rival} is suddenly the place to be in {city}'],
    decks: ['Half of {city} wants in — and isn’t calling anyone else this week.', 'The queue outside wraps around the block.'],
    bodies: ['After {vip} spent a night at {rival}, its booking line has been jammed. Competitors report a quiet week.'],
    art: 'celeb',
  },
  {
    id: 'celeb-join',
    category: 'Celebrity',
    weight: 3,
    where: 'operating',
    effects: [{ kind: 'celebCandidate' }],
    headlines: ['Reality star {celeb} “exploring a new career” in {city}', '{celeb} quits TV, says she wants to work “in hospitality”'],
    decks: ['Sources say the former TV star has been browsing jobs on Hirewire.', 'Her agent confirms she is “open to offers in {city}”.'],
    bodies: [
      '{celeb}, best known for crying on a yacht in season two, says she is tired of cameras and wants “a real job with real people”. Recruiters warn that a famous name brings crowds — and cameras, and police attention. She is expected to sign within days.',
    ],
    art: 'celeb',
  },
  {
    id: 'senator',
    category: 'Politics',
    weight: 2,
    where: 'venue',
    days: [2, 3],
    effects: [{ kind: 'price', mult: 1.15 }, { kind: 'rep', amount: 6 }, { kind: 'heat', amount: 8 }],
    label: '🏛️ Senator scandal',
    headlines: ['Senator {senator} photographed near {venue}', '“A wrong turn”: Senator {senator} explains {venue} photos'],
    decks: ['His office calls it a misunderstanding. High rollers call it an endorsement.', 'Opponents demand answers; wealthy clients demand appointments.'],
    bodies: [
      'Senator {senator} insists he was looking for a pharmacy. The photos have done wonders for {venue}’s standing with big spenders — and drawn the attention of journalists and the vice squad alike.',
    ],
    art: 'politics',
  },

  // -------------------------------------------------------------- business
  {
    id: 'convention',
    category: 'Business',
    weight: 4,
    where: 'operating',
    days: [2, 3],
    effects: [{ kind: 'demand', mult: 1.6 }],
    label: '🎉 Convention in town',
    headlines: ['{conv} brings 20,000 visitors to {city}', 'Hotels full as {conv} opens in {city}'],
    decks: ['Expense accounts are open and the conference dinner ends at 9 p.m.', 'Delegates have three days and very little supervision.'],
    bodies: ['Organisers expect record attendance. Local businesses expect record evenings — the official programme ends early and nobody goes home.'],
    art: 'city',
  },
  {
    id: 'rival-pricewar',
    category: 'Business',
    weight: 3,
    where: 'operating',
    days: [2, 3],
    effects: [{ kind: 'demand', mult: 0.75 }],
    label: '📉 {rival} price war',
    headlines: ['{rival} slashes prices in {city} price war', '“Half-price happy hour” at {rival} rattles rivals'],
    decks: ['Discount deals are pulling clients away from established venues.', 'Analysts give the promotion “about three days”.'],
    bodies: ['{rival} is undercutting the whole market. Expect fewer inquiries until the promotion runs out of money.'],
    art: 'money',
  },
  {
    id: 'yacht',
    category: 'Business',
    weight: 3,
    where: 'water',
    days: [2, 3],
    effects: [{ kind: 'price', mult: 1.3 }],
    label: '🛥️ Superyacht in port',
    headlines: ['Billionaire’s superyacht docks in {city}', 'A 90-metre yacht just parked in {city}. Its crew has shore leave.'],
    decks: ['Guests and crew “with money to burn” are ashore for a few nights.', 'The owner reportedly tipped the harbour master in gold coins.'],
    bodies: ['The vessel carries forty crew and an unknown number of very bored guests. Expect bigger offers than usual while it is in port.'],
    art: 'money',
  },
  {
    id: 'crash',
    category: 'Business',
    weight: 2,
    where: 'operating',
    days: [3, 4],
    effects: [{ kind: 'price', mult: 0.85 }, { kind: 'demand', mult: 0.9 }],
    label: '📉 Market slump',
    headlines: ['Markets slide; {city} tightens its belt', 'Stocks tumble — nightlife spending follows'],
    decks: ['Restaurants and bars report thinner wallets.', '“Everyone is suddenly very interested in coupons.”'],
    bodies: ['After a rough week on the markets, clients are spending less and haggling more.'],
    art: 'money',
  },
  {
    id: 'bonus-season',
    category: 'Business',
    weight: 2,
    where: 'operating',
    days: [2, 3],
    effects: [{ kind: 'price', mult: 1.2 }],
    label: '💰 Bonus season',
    headlines: ['Banks pay record bonuses; {city} braces for big spenders', 'Bonus day: {city}’s finance crowd is celebrating'],
    decks: ['Champagne sales are up 300%. So is everything else.', 'Traders have money, time and poor judgement.'],
    bodies: ['Annual bonuses landed this morning. Clients are offering more than usual — enjoy it while it lasts.'],
    art: 'money',
  },

  // ------------------------------------------------------------- nightlife
  {
    id: 'festival',
    category: 'Nightlife',
    weight: 3,
    where: 'operating',
    days: [2, 3],
    effects: [{ kind: 'demand', mult: 1.4 }],
    label: '🎆 Night festival',
    headlines: ['{city} Night Festival kicks off', 'Streets close for the {city} Night Festival'],
    decks: ['Three nights of music, lanterns and questionable decisions.', 'Organisers promise “the biggest one yet”.'],
    bodies: ['The festival draws visitors from all over the region, and the after-parties run until sunrise.'],
    art: 'party',
  },
  {
    id: 'sports',
    category: 'Nightlife',
    weight: 3,
    where: 'operating',
    days: [1, 1],
    effects: [{ kind: 'demand', mult: 1.5 }, { kind: 'price', mult: 1.1 }],
    label: '🏆 {team} celebrate',
    headlines: ['{team} win the championship — {city} parties until dawn', 'Champions! {team} lift the cup'],
    decks: ['Fans flood the streets; nobody plans to sleep tonight.', 'The mayor declared tomorrow “basically a holiday”.'],
    bodies: ['After a dramatic final, the {team} are champions and the whole city is celebrating — generously.'],
    art: 'party',
  },
  {
    id: 'viral',
    category: 'Nightlife',
    weight: 2,
    where: 'operating',
    days: [2, 2],
    effects: [{ kind: 'demand', mult: 1.25 }, { kind: 'heat', amount: 3 }],
    label: '📱 Viral moment',
    headlines: ['Viral video crowns {city} the “most fun city” online', '{city} is trending, and visitors are pouring in'],
    decks: ['Tourists are arriving with phones out and wallets open.', 'Nobody knows who posted it. Everybody has seen it.'],
    bodies: ['A thirty-second clip of {city} after midnight has been viewed forty million times. More visitors means more business — and more eyes.'],
    art: 'party',
  },

  // --------------------------------------------------------------- weather
  {
    id: 'storm',
    category: 'Weather',
    weight: 3,
    where: 'operating',
    days: [1, 2],
    effects: [{ kind: 'demand', mult: 0.65 }],
    label: '⛈️ Storm',
    headlines: ['Storm warning: {city} told to stay indoors', 'Gale-force winds batter {city}'],
    decks: ['Forecasters expect a quiet, soggy couple of nights.', 'Even the seagulls are staying home.'],
    bodies: ['Heavy rain and strong winds will keep most people at home. Expect a quiet phone.'],
    art: 'storm',
  },
  {
    id: 'heatwave',
    category: 'Weather',
    weight: 2,
    where: 'operating',
    days: [2, 3],
    effects: [{ kind: 'demand', mult: 0.85 }],
    label: '🌡️ Heatwave',
    headlines: ['Heatwave grips {city}; nightlife wilts', 'Hottest week on record leaves {city} exhausted'],
    decks: ['Air conditioners are sold out. So is patience.', 'Doctors advise “staying in and staying still”.'],
    bodies: ['Sweltering nights are keeping people at home in front of fans.'],
    art: 'storm',
  },

  // ------------------------------------------------------------- odd news
  {
    id: 'odd',
    category: 'Odd News',
    weight: 7,
    where: 'any',
    effects: [],
    headlines: [],
    decks: [],
    bodies: [],
    art: 'odd',
  },
];

/** Fluff: [headline, deck]. No effect on the game. */
export const ODD_NEWS: [string, string][] = [
  ['Raccoon in tiny hat spotted on {street}', 'Residents say they are “honestly not surprised”.'],
  ['Local man insists the {city} fog “has a personality”', 'Meteorologists decline to comment.'],
  ['Influencer apologises for apology video', 'A third video is “in the edit”.'],
  ['City installs 400 parking meters, zero parking spaces', 'Officials call it “phase one”.'],
  ['Survey: 9 in 10 residents too tired to finish surveys', 'The remaining respondent was “mostly just bored”.'],
  ['Psychic predicts “something will happen” this week', 'Her track record is described as “technically perfect”.'],
  ['Pigeons stage sit-in at {city} Square', 'Demands include “more bread, fewer hawks”.'],
  ['Neon shortage hits {city}; “OPEN” signs now read “OP N”', 'Suppliers blame “global vowel prices”.'],
  ['Mayor cuts ribbon, ribbon cuts back', 'Minor injuries; the ribbon is in custody.'],
  ['Man returns library book 41 years late, blames the plot', '“It had a twist I didn’t see coming,” he said.'],
  ['Seagull steals entire pizza, refuses to comment', 'Witnesses call the heist “weirdly professional”.'],
  ['Local cat elected honorary deputy mayor of {city}', 'Her first act: a nap.'],
  ['Karaoke bar bans the same song for the third time this year', 'Regulars say they will “find a way”.'],
  ['Escaped parrot has learned to say “Is anyone free tonight?”', 'Its owner says it picked that up “from the radio”.'],
];

export const CELEBS = ['Krystal Vane', 'Brandi Monroe', 'Sienna Starr', 'Tiffani Gold', 'Coco LaRue', 'Bianca Blaze', 'Mila Mirage', 'Jade Valentine', 'Roxie Royale', 'Dahlia Diamond'];
export const VIPS = [
  'action star Chad Steel',
  'pop icon Aurora Bliss',
  'tech mogul Bryce Kaldor',
  'star striker Marco Velli',
  'TV chef Remy Fontaine',
  'rapper Lil Ledger',
  'heir Winston Carrow III',
  'talk-show host Dana Glow',
];
export const SENATORS = ['Harold Pike', 'Vernon Ashby', 'Clifford Dunmore', 'Bertram Hale'];
export const OFFICIALS = ['Commissioner Hal Brandt', 'Deputy Chief Rosa Kline', 'Councilman Dale Purdy', 'Chief Inspector Ida Marsh'];
export const RIVALS = ['The Pink Flamingo', 'Club Satin', 'Madame Rouge’s', 'The Gilded Cage', 'Lucky Lotus', 'Velour House', 'The Red Lantern'];
export const OPERATIONS = ['Operation Nightfall', 'Operation Clean Sweep', 'Operation Red Lantern', 'Operation Velvet Hammer', 'Operation Sundown', 'Operation Last Call'];
export const CONVENTIONS = ['the Dental Supply Expo', 'the Crypto & Coffee Summit', 'the Pipe Fitters Congress', 'the Insurance Leaders Forum', 'the Golf Equipment Show', 'the Regional Sales Kickoff'];
export const TEAMS: Record<string, string> = {
  rustport: 'Rustport Dockers',
  lumen: 'Lumen Lightning',
  palmcove: 'Palm Cove Marlins',
  goldcrest: 'Goldcrest Royals',
};
export const AUTHORS: Record<NewsCategory, string[]> = {
  Police: ['Marla Quill, Crime Desk', 'Tom Reyes, Crime Desk'],
  Celebrity: ['Dex Hartley, Celebrity', 'Gigi Moss, Gossip'],
  Business: ['Priya Nand, Business', 'Owen Pratt, Markets'],
  Nightlife: ['Jules Okoro, Nightlife', 'Nina Sol, Culture'],
  Weather: ['Herald Weather Team'],
  Politics: ['Ben Archer, City Hall'],
  'Odd News': ['Staff Writer', 'Herald Wire'],
};
