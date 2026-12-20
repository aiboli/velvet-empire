/**
 * Translatable text that lives in data (story, news, help, cities…) rather than in t() calls.
 * The extractor walks these structures; the UI translates the same strings with t() when it
 * shows them. Fields that hold names (people, handles, businesses, streets) are skipped on
 * purpose — names are never translated (docs/LOCALIZATION.md).
 *
 * When you add a new kind of content, add it here so `npm run i18n -- extract` picks it up.
 */
import { CHAPTERS, CHARACTERS, ENDINGS, STORY_TITLE } from '../src/config/plot';
import { CROSSROADS, DEFAULT_FATES, EPIGRAPHS, ROUTES, WIFE_CODA, type Ending, type Fate } from '../src/config/endings';
import { mailParts, PROMOS, STORY, type StoryEffect } from '../src/config/story';
import { AUTHORS, CONVENTIONS, NEWS_TEMPLATES, ODD_NEWS, OPERATIONS } from '../src/config/news';
import { BEATS, CHATTER, type HomeBeat } from '../src/config/home';
import { RUBY_BEATS } from '../src/config/ruby';
import { BILLERS, EXTRAS, FAMILY, FAMILY_BEATS, FAMILY_MAIL, HEALTH_CHATTER } from '../src/config/family';
import { THOUGHTS } from '../src/config/thoughts';
import { CALLS } from '../src/config/calls';
import { CONTACTS, TIES } from '../src/config/relationships';
import { FAVORS, FAVOR_MAILS, PERKS } from '../src/config/favors';
import { ORDERS } from '../src/config/orders';
import { TRACKS } from '../src/config/music';
import { BILLS } from '../src/config/bills';
import { SCENES } from '../src/config/scenes';
import { CITIES } from '../src/config/cities';
import { PLAN_DEFS } from '../src/config/plans';
import { VENUE_TYPES } from '../src/config/venues';
import { PLATFORMS } from '../src/config/platforms';
import { STAFF_ROLES } from '../src/config/staff';
import { TIERS } from '../src/config/game';
import * as TXT from '../src/config/text';
import { GOALS } from '../src/sim/events';
import { HELP } from '../src/ui/help/content';
import { LOCALES } from '../src/i18n/locales';

/** Catalog files per locale, in this order. */
export const DOMAINS = ['ui', 'help', 'story', 'news', 'world', 'clients', 'sim'] as const;
export type Domain = (typeof DOMAINS)[number];

type Add = (source: string, domain: Domain, ref: string, note?: string, context?: string) => void;

/** Ad platforms whose names are brands (kept in English); the free sources are ordinary words. */
const BRAND_PLATFORMS = new Set(['nightpages', 'flirtr', 'velvet']);

function effects(add: Add, list: StoryEffect[] | undefined, ref: string) {
  for (const [i, e] of (list ?? []).entries()) {
    if (e.kind === 'journal') add(e.text, 'story', `${ref}[${i}]`, 'Line in the Casebook’s “Story so far”.');
    else if (e.kind === 'modifier') add(e.label, 'story', `${ref}[${i}]`, 'Short label of a temporary effect, shown on the city widget.');
    else if (e.kind === 'vandalism') add(e.why ?? '', 'world', `${ref}[${i}].why`, 'On the card over broken glass in the street: what the player did that led to it. One short, plain sentence.');
    else if (e.kind === 'clients') add(e.text, 'clients', `${ref}[${i}]`, 'A client’s message: someone the player knows sent them. Placeholders: {time} {dur} {budget} {platform} {city}.');
    else if (e.kind === 'article') {
      add(e.headline, 'news', `${ref}[${i}].headline`, 'Newspaper headline.');
      add(e.deck, 'news', `${ref}[${i}].deck`, 'Newspaper sub-headline.');
      add(e.body, 'news', `${ref}[${i}].body`);
    }
  }
}

/** Lines quoted from the game's theme song. */
const SONG = 'A line from the game’s theme song, “Welcome to Rustport” (sung in English), shown as an epigraph. Translate it so it still reads like a song lyric, or keep the English.';

export function collectData(add: Add) {
  // ---- Story: emails, chapters, characters, endings
  add(STORY_TITLE, 'story', 'config/plot.ts STORY_TITLE', 'Title of the main story.');
  for (const m of STORY) {
    const ref = `config/story.ts ${m.key}`;
    add(m.subject, 'story', `${ref}.subject`, 'Email subject line.');
    const parts = mailParts(m.body);
    parts.forEach((x, i) =>
      add(
        x.text,
        'story',
        `${ref}.body${parts.length > 1 ? `[${i}]` : ''}`,
        `Email body. Keep the line breaks and “• ” bullets. Placeholders: {city} {amount} {dueDay}, {friday} (a day number).${parts.length > 1 ? ' One paragraph of it; some are only there depending on how the player has played.' : ''}`,
      ),
    );
    for (const [i, r] of (m.replies ?? []).entries()) {
      add(r.label, 'story', `${ref}.replies[${i}].label`, 'Short reply button (Gmail smart-reply style).');
      if (r.text) add(r.text, 'story', `${ref}.replies[${i}].text`, 'The reply the player sends.');
      effects(add, r.effects, `${ref}.replies[${i}].effects`);
    }
    effects(add, m.onArrive, `${ref}.onArrive`);
    effects(add, m.payment?.onPaid, `${ref}.payment.onPaid`);
    effects(add, m.payment?.onMissed, `${ref}.payment.onMissed`);
  }
  for (const [i, [, , subject, body]] of PROMOS.entries()) {
    add(subject, 'story', `config/story.ts PROMOS[${i}].subject`, 'Junk mail subject.');
    add(body, 'story', `config/story.ts PROMOS[${i}].body`, 'Junk mail body.');
  }
  for (const ch of CHAPTERS) {
    add(ch.title, 'story', `config/plot.ts ${ch.id}.title`, 'Chapter title.');
    add(ch.blurb, 'story', `config/plot.ts ${ch.id}.blurb`);
    if (ch.epigraph) add(ch.epigraph, 'story', `config/plot.ts ${ch.id}.epigraph`, SONG);
    for (const o of ch.objectives) add(o.text, 'story', `config/plot.ts ${ch.id}.${o.id}`, 'Story objective (a to-do item).');
    effects(add, ch.onStart, `config/plot.ts ${ch.id}.onStart`);
  }
  for (const c of CHARACTERS) {
    add(c.role, 'story', `config/plot.ts characters.${c.id}.role`, `Who ${c.name} is (their name stays untranslated).`);
    add(c.blurb, 'story', `config/plot.ts characters.${c.id}.blurb`);
  }
  // ---- Endings (config/endings.ts) and their closing sequence
  const FATE = 'Epilogue line: where this person ended up after the story, shown under their name. One or two sentences, past or present tense. Placeholder: {company}.';
  const fates = (list: Fate[] | undefined, ref: string) => list?.forEach((f, i) => add(f.text, 'story', `${ref}[${i}]`, FATE));
  for (const [k, line] of Object.entries(EPIGRAPHS)) add(line, 'story', `config/endings.ts EPIGRAPHS.${k}`, SONG);
  for (const r of ROUTES) add(r.name, 'story', `config/endings.ts ROUTES.${r.id}`, 'A family of endings, a heading in the gallery of endings (e.g. “Empire”).');
  for (const e of ENDINGS) {
    const ref = `config/endings.ts ${e.id}`;
    add(e.title, 'story', `${ref}.title`, 'Ending title.');
    add(e.text, 'story', `${ref}.text`);
    add(e.hint, 'story', `${ref}.hint`, 'Hint for an ending the player hasn’t reached yet: vague, no spoilers.');
    endingParts(e, ref);
    for (const v of e.variants ?? []) {
      if (v.text) add(v.text, 'story', `${ref}.variants.${v.id}.text`);
      endingParts(v, `${ref}.variants.${v.id}`);
    }
  }
  function endingParts(e: Partial<Pick<Ending, 'thoughts' | 'herald' | 'screen' | 'fates'>>, ref: string) {
    for (const [i, x] of (e.thoughts ?? []).entries()) add(x, 'story', `${ref}.thoughts[${i}]`, 'Subtitle: the main character’s last thoughts over the city at dusk, first person. One short sentence. Placeholders: {company} {cash} {day}.');
    if (e.herald) {
      add(e.herald.headline, 'news', `${ref}.herald.headline`, 'Front-page newspaper headline, in capitals.');
      add(e.herald.deck, 'news', `${ref}.herald.deck`, 'Newspaper sub-headline.');
      add(e.herald.body, 'news', `${ref}.herald.body`);
    }
    const sc = e.screen;
    if (sc?.kind === 'shutdown') sc.blockers?.forEach((b, i) => add(b, 'story', `${ref}.screen.blockers[${i}]`, 'An app or company name that refuses to let the computer shut down.'));
    if (sc?.kind === 'ringing') sc.messages.forEach((m, i) => add(m, 'story', `${ref}.screen.messages[${i}]`, 'A text message on a phone nobody answers anymore.'));
    if (sc?.kind === 'letter') sc.lines.forEach((m, i) => add(m, 'story', `${ref}.screen.lines[${i}]`, 'A line of a farewell letter, typed out on screen.'));
    for (const [who, list] of Object.entries(e.fates ?? {})) fates(list, `${ref}.fates.${who}`);
  }
  for (const [who, list] of Object.entries(DEFAULT_FATES)) fates(list, `config/endings.ts DEFAULT_FATES.${who}`);
  for (const x of CROSSROADS) {
    const ref = `config/endings.ts CROSSROADS.${x.id}`;
    add(x.label, 'story', `${ref}.label`, 'A way out of the story the player can choose at the Crossroads, phrased as a decision (“Sell up and go home”).');
    add(x.blurb, 'story', `${ref}.blurb`, 'What this way out means, under its label. Placeholder: {company}.');
    effects(add, x.onChoose, `${ref}.onChoose`);
  }
  fates(WIFE_CODA, 'config/endings.ts WIFE_CODA');

  // ---- Soundtrack (Encore). Song titles are names and stay as they are.
  for (const tr of TRACKS) {
    if (tr.hint) add(tr.hint, 'story', `config/music.ts ${tr.id}.hint`, 'Under a locked song in the music player: what unlocks it.');
  }

  // ---- The chats: your wife's (config/home.ts) and Ruby's (config/ruby.ts)
  const HER0 = 'Text message from your wife: casual and warm, like a real text. She thinks you still work at a tech company ({company}).';
  const ME0 = 'Your text message to your wife. You’re keeping up the cover story that you still work in tech.';
  const MONEY = ' Placeholders: {amount}, {half} (dollar amounts), {kid} (your two-year-old son’s name).';
  const RUBY0 = 'Text message from Ruby, who works for you and is the only person in the business who knows your face: short, dry, no emoji. What’s in brackets is the part she really means; keep the brackets.';
  const MERUBY0 = 'Your text message to Ruby, who works for you: short and dry too.';
  const beats: [HomeBeat, string, string][] = [
    ...RUBY_BEATS.map((b): [HomeBeat, string, string] => [b, 'config/ruby.ts', '']),
    ...BEATS.map((b): [HomeBeat, string, string] => [b, 'config/home.ts', '']), ...FAMILY_BEATS.map((b): [HomeBeat, string, string] => [b, 'config/family.ts', MONEY])];
  for (const [b, file, extra] of beats) {
    const ref = `${file} ${b.id}`;
    const ruby = file === 'config/ruby.ts';
    const HER = ruby ? RUBY0 : `${HER0}${extra}`;
    const ME = ruby ? MERUBY0 : `${ME0}${extra}`;
    for (const [i, x] of b.texts.entries()) add(x, 'story', `${ref}.texts[${i}]`, HER);
    for (const [i, r] of (b.replies ?? []).entries()) {
      add(r.label, 'story', `${ref}.replies[${i}].label`, `Keyboard suggestion for your answer: two or three words.${extra}`);
      add(r.text, 'story', `${ref}.replies[${i}].text`, ME);
      for (const [j, x] of (r.answer ?? []).entries()) add(x, 'story', `${ref}.replies[${i}].answer[${j}]`, HER);
      effects(add, r.effects, `${ref}.replies[${i}].effects`);
    }
    for (const [j, x] of (b.noReply?.answer ?? []).entries()) add(x, 'story', `${ref}.noReply.answer[${j}]`, `${HER} You didn’t answer her.`);
    effects(add, b.noReply?.effects, `${ref}.noReply.effects`);
    effects(add, b.onArrive, `${ref}.onArrive`);
  }
  for (const [i, lines] of CHATTER.entries()) {
    for (const [j, x] of lines.entries()) add(x, 'story', `config/home.ts CHATTER[${i}][${j}]`, `${HER0} Small talk. Placeholder: {kid} (your two-year-old son’s name).`);
  }
  for (const [i, c] of HEALTH_CHATTER.entries()) {
    for (const [j, x] of c.texts.entries()) add(x, 'story', `config/family.ts HEALTH_CHATTER[${i}][${j}]`, `${HER0} Small talk; she’s often ill, and this shows how she’s doing. Placeholder: {kid} (your son).`);
  }

  // ---- The family's money (config/family.ts): household bills by email, what she asks for
  for (const m of FAMILY_MAIL) {
    const ref = `config/family.ts ${m.key}`;
    add(m.subject, 'story', `${ref}.subject`, 'Email subject line of a household bill or a notice about one.');
    add(m.body, 'story', `${ref}.body`, 'A household bill (or a notice about a missed payment), by email: plain and official. Keep the line breaks. Placeholders: {amount}, {fee} (dollar amounts), {dueDay}, {visitDay} (day numbers).');
  }
  add(FAMILY.weekLabel, 'story', 'config/family.ts FAMILY.weekLabel', 'What your wife’s weekly money request is for, in the bank’s list of payment requests.');
  for (const x of EXTRAS) add(x.label, 'story', `config/family.ts EXTRAS.${x.id}.label`, 'Something extra your wife needs money for, a few words, in the bank’s list of payment requests. Placeholder: {kid} (your son’s name).');
  for (const [id, b] of Object.entries(BILLERS)) add(b.bank, 'story', `config/family.ts BILLERS.${id}.bank`, 'Kind of account at a household biller (shown before the account number, e.g. “Loan ••••3307”). One or two words.');

  // ---- Thoughts: the main character's inner voice, shown as subtitles (config/thoughts.ts)
  const THINK = 'Subtitle: the main character thinking to himself (inner monologue), first person. One short sentence, read in a few seconds. Wry, never explicit. Placeholders: {city}, {company}.';
  for (const th of THOUGHTS) {
    for (const [i, x] of th.lines.entries()) add(x, 'story', `config/thoughts.ts ${th.id}.lines[${i}]`, THINK);
    effects(add, th.onPlay, `config/thoughts.ts ${th.id}.onPlay`);
  }

  // ---- Phone calls (config/calls.ts): subtitles under the caller's name, then your answer
  const CALLER = 'Subtitle: someone speaking on the phone to the main character. One short spoken sentence, read in a few seconds. Placeholders: {city}, {company}.';
  for (const c of CALLS) {
    const ref = `config/calls.ts ${c.id}`;
    for (const [i, x] of c.lines.entries()) add(x, 'story', `${ref}.lines[${i}]`, CALLER);
    for (const [i, ch] of c.choices.entries()) {
      add(ch.label, 'story', `${ref}.choices[${i}].label`, 'Button for what to say on the phone: two to five words. The player has a few seconds to choose.');
      add(ch.say, 'story', `${ref}.choices[${i}].say`, 'Subtitle: what the main character says on the phone. One short spoken sentence.');
      for (const [j, x] of (ch.reply ?? []).entries()) add(x, 'story', `${ref}.choices[${i}].reply[${j}]`, CALLER);
      effects(add, ch.effects, `${ref}.choices[${i}].effects`);
    }
    for (const [j, x] of (c.silence?.reply ?? []).entries()) add(x, 'story', `${ref}.silence.reply[${j}]`, `${CALLER} The player said nothing.`);
    effects(add, c.silence?.effects, `${ref}.silence.effects`);
    effects(add, c.missed?.effects, `${ref}.missed.effects`);
  }

  // ---- Relationships map (config/relationships.ts). Names are never translated; labels like “Wife” are marked in place.
  for (const c of CONTACTS) {
    const ref = `config/relationships.ts ${c.id}`;
    if (c.role) add(c.role, 'story', `${ref}.role`, 'Who this person is, under their name on the relationships map. Placeholder: {company}.');
    if (c.blurb) add(c.blurb, 'story', `${ref}.blurb`, 'A sentence or two about this person, in their profile. Placeholder: {company}.');
    for (const [i, b] of (c.bonds ?? []).entries()) add(b.label, 'story', `${ref}.bonds[${i}]`, 'What this person is to you right now, a few words on a small label (“Creditor”, “Business partner”).');
  }
  for (const x of TIES) add(x.label, 'story', `config/relationships.ts ties.${x.id}`, 'Short label on an arrow between two people on the relationships map, read “person A → label → person B”. A few words.');

  // ---- Story orders (config/orders.ts): booking requests the story sends
  for (const o of ORDERS) {
    const ref = `config/orders.ts ${o.id}`;
    add(o.text, 'story', `${ref}.text`, `A client’s text message asking for ${CHARACTERS.find((c) => c.id === o.wants)?.name ?? o.wants} by name. Placeholders: {time} {dur} {budget}. Names of people and hotels stay as they are.`);
    effects(add, o.onArrive, `${ref}.onArrive`);
    effects(add, o.onAccept, `${ref}.onAccept`);
    effects(add, o.onDecline, `${ref}.onDecline`);
    effects(add, o.onExpire, `${ref}.onExpire`);
  }

  // ---- Favors (config/favors.ts): what people on the relationships map do for you.
  for (const f of FAVORS) {
    const ref = `config/favors.ts ${f.id}`;
    add(f.title, 'story', `${ref}.title`, 'What you ask someone for, a few words (title of a card on the relationships map).');
    add(f.desc, 'story', `${ref}.desc`, 'What the favor does, in plain words. Placeholder: {city}.');
    if (f.memo) add(f.memo, 'story', `${ref}.memo`, 'Bank statement memo for what the favor costs.');
    add(f.reply.subject, 'story', `${ref}.reply.subject`, 'Email subject line.');
    const bodies = typeof f.reply.body === 'string' ? [f.reply.body] : f.reply.body.map((b) => b.text);
    bodies.forEach((b, i) => add(b, 'story', `${ref}.reply.body${bodies.length > 1 ? `[${i}]` : ''}`, 'Email body: their answer to your favor. Placeholders: {city} {hot} {amount} {dueDay}. Keep the line breaks.'));
    effects(add, f.effects, `${ref}.effects`);
    effects(add, f.reply.payment?.onPaid, `${ref}.reply.payment.onPaid`);
    effects(add, f.reply.payment?.onMissed, `${ref}.reply.payment.onMissed`);
  }
  for (const m of FAVOR_MAILS) {
    const ref = `config/favors.ts mails.${m.key}`;
    add(m.subject, 'story', `${ref}.subject`, 'Email subject line.');
    add(m.body, 'story', `${ref}.body`, 'Email body. Placeholders: {city} {venue} {amount} {dueDay}. Keep the line breaks.');
    for (const [i, r] of (m.replies ?? []).entries()) {
      add(r.label, 'story', `${ref}.replies[${i}].label`, 'Short reply button (Gmail smart-reply style).');
      if (r.text) add(r.text, 'story', `${ref}.replies[${i}].text`, 'The reply the player sends.');
      effects(add, r.effects, `${ref}.replies[${i}].effects`);
    }
    effects(add, m.payment?.onPaid, `${ref}.payment.onPaid`);
    effects(add, m.payment?.onMissed, `${ref}.payment.onMissed`);
  }
  for (const [id, p] of Object.entries(PERKS)) {
    add(p.name, 'story', `config/favors.ts PERKS.${id}.name`, 'Name of lasting help from a favor, a few words.');
    add(p.text, 'story', `config/favors.ts PERKS.${id}.text`, 'What that help does, one sentence.');
  }

  // ---- News
  for (const n of NEWS_TEMPLATES) {
    const ref = `config/news.ts ${n.id}`;
    for (const [i, h] of n.headlines.entries()) add(h, 'news', `${ref}.headlines[${i}]`, 'Newspaper headline.');
    for (const [i, d] of n.decks.entries()) add(d, 'news', `${ref}.decks[${i}]`, 'Newspaper sub-headline.');
    for (const [i, b] of n.bodies.entries()) add(b, 'news', `${ref}.bodies[${i}]`);
    if (n.label) add(n.label, 'news', `${ref}.label`, 'Short label of the story’s effect, shown on the city widget.');
  }
  for (const [i, [h, d]] of ODD_NEWS.entries()) {
    add(h, 'news', `config/news.ts ODD_NEWS[${i}][0]`, 'Funny local headline.');
    add(d, 'news', `config/news.ts ODD_NEWS[${i}][1]`, 'Its sub-headline.');
  }
  for (const [i, o] of OPERATIONS.entries()) add(o, 'news', `config/news.ts OPERATIONS[${i}]`, 'Code name of a police operation.');
  for (const [i, c] of CONVENTIONS.entries()) add(c, 'news', `config/news.ts CONVENTIONS[${i}]`, 'A trade convention, used inside sentences (“…in town for {conv}”).');
  // Bylines are "Name, Desk": only the desk is translated (or the whole byline when it has no name).
  for (const [cat, list] of Object.entries(AUTHORS)) {
    for (const a of list) {
      const i = a.indexOf(', ');
      add(i < 0 ? a : a.slice(i + 2), 'news', `config/news.ts AUTHORS.${cat}`, 'Newspaper desk (after a reporter’s name) or a byline.');
    }
  }

  // ---- World
  for (const [id, c] of Object.entries(CITIES)) {
    add(c.name, 'world', `config/cities.ts ${id}.name`, 'Fictional city. Translate or transliterate, and keep it the same everywhere (see glossary).');
    add(c.tagline, 'world', `config/cities.ts ${id}.tagline`);
    add(c.blurb, 'world', `config/cities.ts ${id}.blurb`);
  }
  // City plans (config/plans/): the districts, landmarks, parks and waters on the map. Street
  // names stay as they are, like addresses.
  for (const [id, p] of Object.entries(PLAN_DEFS)) {
    const ref = `config/plans/${id}.ts`;
    for (const d of p.districts) {
      add(d.name, 'world', `${ref} districts.${d.id}.name`, 'A district of a fictional city, printed on the city map. Keep it short.');
      add(d.blurb, 'world', `${ref} districts.${d.id}.blurb`, 'One line of flavour about a district (the map’s district card).');
    }
    for (const l of p.landmarks) add(l.name, 'world', `${ref} landmarks.${l.id}`, 'A landmark (station, hall, newspaper, club…) printed on the city map.');
    for (const a of p.areas) if (a.name) add(a.name, 'world', `${ref} areas`, 'A park, beach, square or quay on the city map.');
    for (const r of p.roads) for (const c of r.circles ?? []) if (c.name) add(c.name, 'world', `${ref} roads.circles`, 'A roundabout or plaza on the city map.');
    if (p.river) add(p.river.name, 'world', `${ref} river`, 'A river or canal on the city map.');
    if (p.rail) {
      add(p.rail.name, 'world', `${ref} rail`, 'A railway line on the city map.');
      if (p.rail.station) add(p.rail.station.name, 'world', `${ref} rail.station`, 'A railway station.');
    }
  }

  // ---- Street scenes (config/scenes.ts): what the player's decisions look like from the outside
  const SCENE = 'Placeholders: {venue} {client} {name} {who} {city} {label}.';
  for (const [id, x] of Object.entries(SCENES)) {
    const ref = `config/scenes.ts ${id}`;
    const each = (v: string | Record<string, string> | undefined, key: string, note: string) => {
      for (const [look, text] of typeof v === 'string' ? [['', v]] : Object.entries(v ?? {})) add(text, 'world', `${ref}.${key}${look && `.${look}`}`, note);
    };
    add(x.title, 'world', `${ref}.title`, 'Title of something going on in the street: a label over the 3D city, on the map and on its card. Two to four words.');
    each(x.text, 'text', `What you’d see from across the street, on its card. Dry, noir. One or two short sentences. ${SCENE}`);
    each(x.why, 'why', `On the same card: what the player did that led to it. One short, plain sentence. ${SCENE}`);
  }
  // ---- Posters, notices and small ads in Rustport's streets
  for (const [id, b] of Object.entries(BILLS)) {
    add(b.title, 'world', `config/bills.ts ${id}.title`, 'Heading on the close-up of a street poster. The picture beside it stays in English. Names of people and firms are not translated.');
    add(b.text, 'world', `config/bills.ts ${id}.text`, 'What a street poster says. Dry humour; keep it short.');
  }
  for (const [id, v] of Object.entries(VENUE_TYPES)) {
    add(v.name, 'world', `config/venues.ts ${id}.name`, 'Kind of venue.');
    add(v.desc, 'world', `config/venues.ts ${id}.desc`);
  }
  for (const [id, p] of Object.entries(PLATFORMS)) {
    if (!BRAND_PLATFORMS.has(id)) add(p.name, 'world', `config/platforms.ts ${id}.name`, 'Where an inquiry came from.');
    add(p.kind, 'world', `config/platforms.ts ${id}.kind`, 'Kind of advertising platform.');
    add(p.desc, 'world', `config/platforms.ts ${id}.desc`);
  }
  for (const [id, r] of Object.entries(STAFF_ROLES)) {
    add(r.name, 'world', `config/staff.ts ${id}.name`, 'Job title.');
    add(r.desc, 'world', `config/staff.ts ${id}.desc`);
  }
  for (const [i, tier] of TIERS.entries()) add(tier.name, 'world', `config/game.ts TIERS[${i}]`, 'How wealthy a client is.');
  for (const g of GOALS) add(g.text, 'world', `sim/events.ts goals.${g.id}`, 'A goal / achievement.');

  // ---- Clients: the messages you screen, check results, front-desk reads
  const pool = (list: readonly string[], ref: string, note?: string) => list.forEach((s, i) => add(s, 'clients', `${ref}[${i}]`, note));
  const MSG_NOTE = 'A client’s message. Placeholders: {time} {dur} {budget} {platform} {city}. Keep the tone — it is a screening clue.';
  pool(TXT.MSG_REAL, 'config/text.ts MSG_REAL', `${MSG_NOTE} Genuine client.`);
  pool(TXT.MSG_AWKWARD, 'config/text.ts MSG_AWKWARD', `${MSG_NOTE} Genuine but awkward client (sounds suspicious).`);
  pool(TXT.MSG_NEUTRAL, 'config/text.ts MSG_NEUTRAL', `${MSG_NOTE} Neutral — fits any kind of client.`);
  pool(TXT.MSG_TROLL, 'config/text.ts MSG_TROLL', `${MSG_NOTE} Time-waster.`);
  pool(TXT.MSG_COP, 'config/text.ts MSG_COP', `${MSG_NOTE} Undercover police officer (pushes to spell out prices).`);
  pool(TXT.MSG_DANGER, 'config/text.ts MSG_DANGER', `${MSG_NOTE} Aggressive client.`);
  pool(TXT.MSG_REGULAR, 'config/text.ts MSG_REGULAR', `${MSG_NOTE} Returning regular.`);
  for (const [type, list] of Object.entries(TXT.MSG_WALKIN)) pool(list, `config/text.ts MSG_WALKIN.${type}`, 'What the doorman reports about a walk-in, third person.');
  pool(TXT.MSG_WALKIN_NEUTRAL, 'config/text.ts MSG_WALKIN_NEUTRAL', 'What the doorman reports about a walk-in, third person.');
  pool(TXT.WALKIN_LOOKS, 'config/text.ts WALKIN_LOOKS', 'Description of a walk-in client.');
  const notes = TXT.NOTES as unknown as Record<string, string[] | Record<string, string[]>>;
  for (const [k, v] of Object.entries(notes)) {
    const note = k.endsWith('Withdraw') ? 'Appended after a client’s handle: “Handle withdrew …” — a lowercase verb phrase.' : 'Result of a screening check.';
    if (Array.isArray(v)) pool(v, `config/text.ts NOTES.${k}`, note);
    else for (const [type, list] of Object.entries(v)) pool(list, `config/text.ts NOTES.${k}.${type}`, note);
  }
  for (const [type, s] of Object.entries(TXT.HINT_TEXT)) add(s, 'clients', `config/text.ts HINT_TEXT.${type}`, 'The receptionist’s gut call about a client.');
  for (const [type, s] of Object.entries(TXT.HINT_SHORT)) add(s, 'clients', `config/text.ts HINT_SHORT.${type}`, 'Very short form of the receptionist’s read.');

  // ---- Help
  for (const [app, h] of Object.entries(HELP)) {
    add(h.intro, 'help', `ui/help/content.ts ${app}.intro`, 'Help pane introduction.');
    for (const sec of h.sections) {
      add(sec.title, 'help', `ui/help/content.ts ${app} section`, 'Help section heading.');
      for (const tp of sec.topics) {
        add(tp.title, 'help', `ui/help/content.ts ${app}.${tp.id}.title`, 'Help topic title.');
        add(tp.text, 'help', `ui/help/content.ts ${app}.${tp.id}.text`, 'Help text. Keep HTML tags and {placeholders}.');
        if (tp.where) add(tp.where, 'help', `ui/help/content.ts ${app}.${tp.id}.where`, 'Where to find something on screen.');
      }
    }
  }

  // ---- Language descriptions in Settings (each language's own name is never translated)
  for (const l of LOCALES) if (!l.dev) add(l.english, 'ui', `i18n/locales.ts ${l.code}`, 'Language description under its own name in Settings.');
}
