import { CITIES, CITY_ORDER } from '../config/cities';
import { LOT_ADDRESSES } from '../config/text';
import * as N from '../config/news';
import { SCENE_RULES } from '../config/scenes';
import { dayOf, pct } from '../util/format';
import { msg, type Msg, type ParamValue, type Text } from '../i18n';
import { randomLooks } from './people';
import { addScene } from './scenes';
import type { Game } from './game';
import type { Companion, ModifierKind, NewsArticle, Venue } from './types';

/** Stories are stored as messages (template + values) and rendered in the player's language. */
type Vars = Record<string, ParamValue>;
const signed = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);

function operatingCities(game: Game) {
  return CITY_ORDER.filter((id) => game.state.cities[id].unlocked && game.venuesIn(id).length > 0);
}

interface Place {
  cityId: string;
  venue?: Venue;
}

function pickPlace(game: Game, tpl: N.NewsTemplate): Place | null {
  const rng = game.rng;
  const ops = operatingCities(game);
  const needsBusiness = tpl.effects.some((e) => e.kind === 'celebCandidate');
  switch (tpl.where) {
    case 'venue': {
      if (!ops.length) return null;
      const cityId = rng.pick(ops);
      return { cityId, venue: rng.pick(game.venuesIn(cityId)) };
    }
    case 'water': {
      const wet = ops.filter((id) => CITIES[id].theme.water !== 'none');
      return wet.length ? { cityId: rng.pick(wet) } : null;
    }
    case 'operating':
      if (ops.length && (needsBusiness || rng.chance(N.NEWS.operatingBias))) return { cityId: rng.pick(ops) };
      return needsBusiness ? null : { cityId: rng.pick(CITY_ORDER) };
    default:
      return { cityId: rng.pick(CITY_ORDER) };
  }
}

function effectText(kind: ModifierKind, mult: number, city: Msg, range: Msg): Msg {
  const change = mult >= 1 ? `+${pct(mult - 1)}` : `−${pct(1 - mult)}`;
  switch (kind) {
    case 'police':
      return mult >= 1
        ? msg('Undercover stings ×{mult} in {city} · {range}', { mult: +mult.toFixed(1), city, range })
        : msg('Undercover stings {change} in {city} · {range}', { change, city, range });
    case 'price':
      return msg('Client budgets {change} in {city} · {range}', { change, city, range });
    default:
      return msg('Client demand {change} in {city} · {range}', { change, city, range });
  }
}

function pushArticle(game: Game, a: NewsArticle) {
  const s = game.state;
  const news = (s.news ??= []);
  news.push(a);
  if (news.length > N.NEWS.keep) news.splice(0, news.length - N.NEWS.keep);
  if (a.impact.length) game.log(a.tone === 'good' ? 'good' : a.tone === 'bad' ? 'warn' : 'info', msg('📰 {headline}', { headline: a.headline }), a.cityId);
  game.emit({ type: 'news', id: a.id });
  game.changed();
}

/** Publishes a hand-written story (used by the email storyline). No effects of its own. */
export function publishCustom(
  game: Game,
  a: { category: NewsArticle['category']; headline: Text; deck: Text; body: Text; cityId: string | null; front?: true; author?: string; art?: string },
) {
  const authors = N.AUTHORS[a.category];
  pushArticle(game, {
    id: game.nextId(),
    minute: game.state.minute,
    cityId: a.cityId,
    category: a.category,
    headline: a.headline,
    deck: a.deck,
    body: a.body,
    author: a.author ?? authors[0],
    impact: [],
    tone: 'none',
    art: a.art ?? (a.category === 'Politics' ? 'politics' : a.category === 'Police' ? 'police' : 'city'),
    read: false,
    ...(a.front && { front: true }),
  });
}

/** Writes a story from a template, applies its effects and publishes it. */
export function publishStory(game: Game, tpl: N.NewsTemplate, place: Place): NewsArticle {
  const s = game.state;
  const rng = game.rng;
  const cityId = place.cityId;
  const city = msg(CITIES[cityId].name);
  const lead = tpl.leadDays ? rng.int(tpl.leadDays[0], tpl.leadDays[1]) : 0;
  const days = tpl.days ? rng.int(tpl.days[0], tpl.days[1]) : 0;
  const startDay = game.day + lead;
  // Names (people, businesses, teams, streets) stay as they are; cities, police operations and conventions are translated.
  const vars: Vars = {
    city,
    celeb: rng.pick(N.CELEBS),
    vip: rng.pick(N.VIPS),
    venue: place.venue?.name ?? rng.pick(N.RIVALS),
    rival: rng.pick(N.RIVALS),
    op: msg(rng.pick(N.OPERATIONS)),
    team: N.TEAMS[cityId] ?? msg('the home team'),
    conv: msg(rng.pick(N.CONVENTIONS)),
    official: rng.pick(N.OFFICIALS),
    senator: rng.pick(N.SENATORS),
    street: rng.pick(LOT_ADDRESSES[cityId] ?? ['Main Street']).replace(/^\d+\s/, ''),
    day: startDay,
    days,
  };
  let headlineSrc: string;
  let headline: Msg;
  let deck: Msg;
  let body: Text = '';
  if (tpl.id === 'odd') {
    const [h, d] = rng.pick(N.ODD_NEWS);
    headlineSrc = h;
    deck = msg(d, vars);
  } else {
    headlineSrc = rng.pick(tpl.headlines);
    deck = msg(rng.pick(tpl.decks), vars);
    body = msg(rng.pick(tpl.bodies), vars);
  }
  headline = msg(headlineSrc, vars);

  const impact: Msg[] = [];
  let good = 0;
  let bad = 0;
  const from = lead ? (startDay - 1) * 1440 : s.minute;
  const until = from + days * 1440;
  const range = dayOf(from) === dayOf(until - 1) ? msg('Day {day}', { day: dayOf(from) }) : msg('Day {from}–{to}', { from: dayOf(from), to: dayOf(until - 1) });
  for (const e of tpl.effects) {
    switch (e.kind) {
      case 'demand':
      case 'police':
      case 'price': {
        game.addModifier(cityId, e.kind, e.mult, days, msg(tpl.label ?? headlineSrc, vars), from);
        impact.push(effectText(e.kind, e.mult, city, range));
        if (e.kind === 'police' ? e.mult < 1 : e.mult > 1) good++;
        else bad++;
        break;
      }
      case 'rep':
        game.addRep(cityId, e.amount);
        impact.push(msg('Reputation {n} in {city}', { n: signed(e.amount), city }));
        if (e.amount > 0) good++;
        else bad++;
        break;
      case 'heat':
        game.addHeat(cityId, e.amount);
        impact.push(msg('Heat {n} in {city}', { n: signed(e.amount), city }));
        if (e.amount < 0) good++;
        else bad++;
        break;
      case 'celebCandidate': {
        const celeb = vars.celeb as string;
        const leaves = addCelebCandidate(game, cityId, celeb);
        impact.push(msg('{celeb} is on Hirewire in {city} until Day {day} — fame brings clients and reputation, and heat', { celeb, city, day: dayOf(leaves) }));
        good++;
        break;
      }
    }
  }
  const article: NewsArticle = {
    id: game.nextId(),
    minute: s.minute,
    cityId,
    category: tpl.category,
    headline,
    deck,
    body,
    author: rng.pick(N.AUTHORS[tpl.category]),
    impact,
    tone: good && bad ? 'mixed' : good ? 'good' : bad ? 'bad' : 'none',
    art: tpl.art,
    read: false,
  };
  pushArticle(game, article);
  // Whoever was seen leaving one of your venues brings the photographers back to it.
  if (tpl.where === 'venue' && place.venue) {
    addScene(game, 'press', place.venue, { hours: SCENE_RULES.visitHours, why: msg('The Herald printed who was seen leaving {venue}.', { venue: place.venue.name }) });
  }
  return article;
}

/** Picks and publishes a random story (or a specific template, for testing). */
export function rollStory(game: Game, templateId?: string): NewsArticle | null {
  const rng = game.rng;
  for (let tries = 0; tries < 6; tries++) {
    const tpl = templateId ? N.NEWS_TEMPLATES.find((t) => t.id === templateId) : rng.weighted(N.NEWS_TEMPLATES, (t) => t.weight);
    if (!tpl) return null;
    const place = pickPlace(game, tpl);
    if (!place) {
      if (templateId) return null;
      continue;
    }
    return publishStory(game, tpl, place);
  }
  return null;
}

/** A new or old save gets an opening edition so the paper is never empty. */
export function ensureNews(game: Game) {
  const s = game.state;
  if (s.news?.length) return;
  s.news = [];
  const odd = N.NEWS_TEMPLATES.find((t) => t.id === 'odd')!;
  publishStory(game, odd, { cityId: s.currentCityId });
  publishStory(game, odd, { cityId: game.rng.pick(CITY_ORDER) });
}

/** Hourly: drop stories at random through the day, and retire celebrities nobody hired. */
export function tickNews(game: Game) {
  const s = game.state;
  for (const id of CITY_ORDER) {
    const cs = s.cities[id];
    if (cs.candidates.some((c) => c.until !== undefined && c.until <= s.minute)) {
      cs.candidates = cs.candidates.filter((c) => c.until === undefined || c.until > s.minute);
      game.changed();
    }
  }
  if (game.hour < 7 || game.hour > 22) return;
  if (s.newsDay !== game.day) {
    s.newsDay = game.day;
    s.newsToday = 0;
  }
  if ((s.newsToday ?? 0) >= N.NEWS.maxPerDay || !game.rng.chance(N.NEWS.perHour)) return;
  if (rollStory(game)) s.newsToday = (s.newsToday ?? 0) + 1;
}

function addCelebCandidate(game: Game, cityId: string, name: string): number {
  const s = game.state;
  const rng = game.rng;
  const cs = s.cities[cityId];
  const until = s.minute + N.NEWS.celebDays * 1440;
  const fee = Math.round((rng.int(70, 90) * 100 * CITIES[cityId].rentMult) / 100) * 100;
  cs.candidates = cs.candidates.filter((c) => !c.celeb);
  cs.candidates.unshift({
    id: game.nextId(),
    name,
    age: rng.int(24, 33),
    charm: rng.int(86, 96),
    skill: rng.int(50, 68),
    discretion: rng.int(20, 38),
    cut: 0.7,
    fee,
    looks: randomLooks(rng),
    celeb: true,
    until,
  });
  return until;
}

/** Called when a celebrity candidate signs: fame, a rush of clients — and attention. */
export function celebHired(game: Game, c: Companion, v: Venue) {
  const city = msg(CITIES[c.cityId].name);
  addScene(game, 'press', v, { why: msg('You hired {name}.', { name: c.name }) });
  game.addRep(c.cityId, N.NEWS.celebHireRep);
  game.addHeat(c.cityId, N.NEWS.celebHireHeat);
  game.addModifier(c.cityId, 'demand', N.NEWS.celebHireDemand, N.NEWS.celebHireDays, msg('⭐ {name} mania', { name: c.name }));
  pushArticle(game, {
    id: game.nextId(),
    minute: game.state.minute,
    cityId: c.cityId,
    category: 'Celebrity',
    headline: msg('It’s official: {name} joins {venue}', { name: c.name, venue: v.name }),
    deck: msg('The reality star’s new career starts tonight in {city}. Fans — and photographers — are already outside.', { city }),
    body: msg(
      'After days of rumours, {name} has signed with {venue}. Bookings are pouring in. So is attention: celebrities are not known for their discretion, and the vice squad reads the papers too.',
      { name: c.name, venue: v.name },
    ),
    author: 'Dex Hartley, Celebrity',
    impact: [
      msg('Client demand +{pct} in {city} for {days, plural, one {# day} other {# days}}', { pct: pct(N.NEWS.celebHireDemand - 1), city, days: N.NEWS.celebHireDays }),
      msg('Reputation +{rep} and heat +{heat} in {city}', { rep: N.NEWS.celebHireRep, heat: N.NEWS.celebHireHeat, city }),
    ],
    tone: 'mixed',
    art: 'celeb',
    read: false,
  });
}
