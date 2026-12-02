/**
 * Translatable text that lives in data (story, news, help, cities…) rather than in t() calls.
 * The extractor walks these structures; the UI translates the same strings with t() when it
 * shows them. Fields that hold names (people, handles, businesses, streets) are skipped on
 * purpose — names are never translated (docs/LOCALIZATION.md).
 *
 * When you add a new kind of content, add it here so `npm run i18n -- extract` picks it up.
 */
import { CHAPTERS, CHARACTERS, ENDINGS, STORY_TITLE } from '../src/config/plot';
import { PROMOS, STORY, type StoryEffect } from '../src/config/story';
import { AUTHORS, CONVENTIONS, NEWS_TEMPLATES, ODD_NEWS, OPERATIONS } from '../src/config/news';
import { BEATS, CHATTER } from '../src/config/home';
import { TRACKS } from '../src/config/music';
import { CITIES } from '../src/config/cities';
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
    else if (e.kind === 'article') {
      add(e.headline, 'news', `${ref}[${i}].headline`, 'Newspaper headline.');
      add(e.deck, 'news', `${ref}[${i}].deck`, 'Newspaper sub-headline.');
      add(e.body, 'news', `${ref}[${i}].body`);
    }
  }
}

export function collectData(add: Add) {
  // ---- Story: emails, chapters, characters, endings
  add(STORY_TITLE, 'story', 'config/plot.ts STORY_TITLE', 'Title of the main story.');
  for (const m of STORY) {
    const ref = `config/story.ts ${m.key}`;
    add(m.subject, 'story', `${ref}.subject`, 'Email subject line.');
    add(m.body, 'story', `${ref}.body`, 'Email body. Keep the line breaks and “• ” bullets.');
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
    for (const o of ch.objectives) add(o.text, 'story', `config/plot.ts ${ch.id}.${o.id}`, 'Story objective (a to-do item).');
    effects(add, ch.onStart, `config/plot.ts ${ch.id}.onStart`);
  }
  for (const c of CHARACTERS) {
    add(c.role, 'story', `config/plot.ts characters.${c.id}.role`, `Who ${c.name} is (their name stays untranslated).`);
    add(c.blurb, 'story', `config/plot.ts characters.${c.id}.blurb`);
  }
  for (const e of ENDINGS) {
    add(e.title, 'story', `config/plot.ts endings.${e.id}.title`, 'Ending title.');
    add(e.text, 'story', `config/plot.ts endings.${e.id}.text`);
  }

  // ---- Soundtrack (Encore). Song titles are names and stay as they are.
  for (const tr of TRACKS) {
    if (tr.hint) add(tr.hint, 'story', `config/music.ts ${tr.id}.hint`, 'Under a locked song in the music player: what unlocks it.');
  }

  // ---- Home: the chat with your wife (config/home.ts)
  const HER = 'Text message from your wife: casual and warm, like a real text. She thinks you still work at a tech company ({company}).';
  const ME = 'Your text message to your wife. You’re keeping up the cover story that you still work in tech.';
  for (const b of BEATS) {
    const ref = `config/home.ts ${b.id}`;
    for (const [i, x] of b.texts.entries()) add(x, 'story', `${ref}.texts[${i}]`, HER);
    for (const [i, r] of (b.replies ?? []).entries()) {
      add(r.label, 'story', `${ref}.replies[${i}].label`, 'Keyboard suggestion for your answer: two or three words.');
      add(r.text, 'story', `${ref}.replies[${i}].text`, ME);
      for (const [j, x] of (r.answer ?? []).entries()) add(x, 'story', `${ref}.replies[${i}].answer[${j}]`, HER);
      effects(add, r.effects, `${ref}.replies[${i}].effects`);
    }
    for (const [j, x] of (b.noReply?.answer ?? []).entries()) add(x, 'story', `${ref}.noReply.answer[${j}]`, `${HER} You didn’t answer her.`);
    effects(add, b.noReply?.effects, `${ref}.noReply.effects`);
    effects(add, b.onArrive, `${ref}.onArrive`);
  }
  for (const [i, lines] of CHATTER.entries()) {
    for (const [j, x] of lines.entries()) add(x, 'story', `config/home.ts CHATTER[${i}][${j}]`, `${HER} Small talk.`);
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
