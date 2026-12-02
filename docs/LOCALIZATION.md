# Localization (i18n) — system and working rules

Velvet Empire ships in **English** (the source language) and **Simplified Chinese (zh-CN)**.
English is written in the code; every other language is a catalog of translations keyed by the English text.
Translation itself is done outside the code (by a person or a model) through the export / import
workflow below. This file is the policy: follow it whenever you add or change player-facing text.

---

## 1. How it works

| Piece | File | What it does |
|---|---|---|
| Runtime API | `src/i18n/index.ts` | `t`, `tc`, `N_`, `msg`, `msgc`, `tx`, `enText`, the `Text` / `Msg` types, locale switching hooks |
| Message format | `src/i18n/format.ts` | ICU-lite parser and formatter (placeholders, plural, select) |
| Locale list | `src/i18n/locales.ts` | Supported locales, their native names, `<html lang>`, and whether a locale is `ready` |
| Loader | `src/i18n/loader.ts` | Lazy-loads a locale's catalogs, remembers the choice, picks the first language |
| Pseudo-locale | `src/i18n/pseudo.ts` | Dev-only fake language that shows untranslatable text and layout overflow |
| Catalogs | `src/i18n/locales/<locale>/<domain>.json` | `{ "English source": "translation" }`, one file per domain |
| Source catalog | `src/i18n/source.json` | Every translatable string with its domain, code references and translator notes (generated) |
| Glossary | `src/i18n/glossary.json` | Words that are never translated, and fixed translations of recurring terms per locale |
| Coverage | `src/i18n/stats.json` | Translated counts per locale, shown in Settings (generated) |
| Tooling | `tools/i18n.ts`, `tools/i18n-data.ts` | Extract, check, export, import, stats |
| Settings app | `src/ui/apps/settings.ts` | Start menu → gear icon → **Time & language** |

**Source text is the key** (gettext style). `t('Hire')` looks up `"Hire"` in the active catalog and falls
back to the English text when there is no translation, so the game always runs, even half translated.
The same English text with a different meaning gets a **context**: `tc('weekday initial', 'S')` is stored
under the key `weekday initial|S`.

**Domains** split the catalogs so each loads on demand and a translator can work on one area at a time:

| Domain | Contents |
|---|---|
| `ui` | App chrome, buttons, labels, dialogs, toasts (strings in `src/ui/**`) |
| `help` | In-game help topics (`src/ui/help/content.ts`) |
| `story` | Main story: chapters, objectives, characters, endings, story emails (`config/plot.ts`, `config/story.ts`) |
| `news` | The Nightly Herald: headlines, decks, bodies, operation and convention names, desks |
| `world` | Cities, venue types, platforms, staff roles, client tiers |
| `clients` | Client messages and walk-in descriptions (`config/text.ts`) |
| `sim` | Log lines, notes and other text the simulation stores (strings in `src/sim/**`) |

**Choosing a language.** The player's choice is saved in `localStorage` under `velvet-empire.settings`
(a device setting, separate from the game save). Without a saved choice the game follows the browser
language, but only for locales marked `ready: true`. zh-CN is complete and marked `ready: true`.
New locales stay `ready: false` until their translations are complete and reviewed; players can still pick them in Settings. Switching language re-renders every app,
window title and map label at once; no reload needed.

---

## 2. Rules for writing code

### R1 — Every player-facing string goes through the API

| Situation | Use | Example |
|---|---|---|
| Text rendered now (UI, action errors, toasts) | `t()` | `t('No free room')` |
| Same English, different meaning | `tc(context, …)` | `tc('weekday initial', 'S')` |
| Text **stored in the save** (logs, notes, news, mail, memos, modifier labels, choices) | `msg()` / `msgc()` | `game.log('info', msg('{name} was let go.', { name }))` |
| A constant defined now, translated later | `N_()` then `t()` when shown | `const LEVEL = N_('Warning')` … `t(LEVEL)` |
| Showing stored text | `tx()` | `esc(tx(entry.text))` |

The extractor only sees **string literals** passed directly to these functions. It can't read
`t(variable)` or `` t(`Hello ${name}`) `` (it warns about the latter). Mark the strings where you
define them with `N_()`, or add your data table to `tools/i18n-data.ts` (see R8).

### R2 — Never store translated text

The save must not depend on the language it was played in. Store a `Msg`
(`{ m: source, c?: context, p?: params }`) and translate it when it's shown. Fields that hold text use
the type `Text = string | Msg`; a plain string is shown as it is (names, or text from saves made before
localization).

### R3 — Never branch on translated text

Logic and routing must use ids, kinds and flags. Where the game still recognises a message by its wording
(notification routing in `ui/shell.ts`, the Event Viewer's source column), use `enText(text)`, the English
rendering, which is the same in every language. A leading emoji is part of the source text and routes
notifications (`📰` → Herald, `🚗` → Dispatch, `🏆` → achievements); keep it at the start of the message.

### R4 — Whole sentences, with placeholders

Never build a sentence from pieces: word order changes between languages. Write the whole sentence with
named placeholders:

```ts
t('{driver} drives them to {venue} · {m} min each way', { driver: d.name, venue: v.name, m })
```

Don't concatenate translated fragments. Pass them as parameters to one message instead. A parameter can
itself be a `Msg`, which is translated inside the outer one:
`msg('🌅 Night report: {detail}', { detail: msg('{served, plural, …}', …) })`.

### R5 — Message syntax (ICU-lite)

| Form | Example |
|---|---|
| Placeholder | `{name}` |
| Number | `{n, number}` (grouped for the locale) |
| Plural | `{n, plural, =0 {nobody} one {# client} other {# clients}}`, where `#` is the number |
| Select | `{lawyer, select, yes { (halved by your lawyer)} other {}}` |

Apostrophes are ordinary characters (`It’s`, `don't`). Prefer typographic quotes and dashes (’ “ ” — …).
Write plurals for **every** countable noun, even if English could get away without one
("1 incidents" is a bug). zh-CN translations usually keep only the `other` branch.

### R6 — HTML in messages

Simple inline tags (`<b>`, `<i>`, `<small>`, `<p>`, `<ul>`, `<li>`) may appear inside a message when the
emphasis is part of the sentence. Translators keep them around the matching words. Values that come from
players or the world (names, memos) must be escaped: either escape the parameter value
(`{ name: esc(name) }`) when the whole result is inserted as HTML, or escape the whole result
(`esc(t(…))`) when the message has no markup.

### R7 — Notes for translators

Explain a string whose meaning isn't obvious with a comment on the line above the call. The extractor
copies it into `source.json` and the export files:

```ts
// i18n: Button on a candidate card; "Hire" as a verb.
btn(t('Hire'), …)
```

### R8 — Content tables

Strings in `src/config/*` (story, news templates, cities, venue types, platforms, staff roles, tiers,
client messages, help) are collected by `tools/i18n-data.ts`, because they aren't wrapped in `t()`. When you
add a new table of player-facing content, add it to `collectData()`, then show its entries with `t(entry)`
or store them with `msg(entry, vars)`.

### R9 — Changing English text

The English text **is** the key, so editing it orphans the existing translations. `check` lists them as
*stale* and the game falls back to English until they are re-translated. That is intended. Fixing a typo is
still worth it, but batch wording changes, and run `npm run i18n -- extract` afterwards.

---

## 3. What is translated and what isn't

| Never translated | Translated |
|---|---|
| People's names (companions, staff, story characters, reporters' names), song titles | All interface text, help, story, news, client messages |
| Client handles (`oliver_rustport`) | Walk-in client descriptions ("A nervous man in a raincoat") |
| Venue names you see on the map, business names, street names, sports teams | Venue **types** (Apartment, Spa parlor…), staff roles, client tiers |
| Brands: VelvetOS, Velvet Empire, Vmail, Casebook, Liberty Crest (Bank), The Nightly Herald, Keyring, Synergy HCM, Hirewire, AdPilot, Cells / Ledger.xlsx, Encore, NightPages, Flirtr, Velvet Rope, Whitfield & Associates LLP | Generic app names (Phone, Calendar, Event Viewer, Settings), newspaper desks ("Crime Desk") |
| Spreadsheet formulas (`=SUM(B2:B8)`) | City names (fictional; keep one form everywhere, set in the glossary) |

The list of brands lives in `glossary.json → doNotTranslate`. A brand name stays as written even inside a
translated sentence.

**Formats stay fixed in every language:** money is US dollars with US grouping (`$12,400`), times are 24-hour
(`21:00`), and dates are game days ("Day 12"). Translate the words around them ("Day {day}" → "第{day}天"),
not the numbers.

---

## 4. Layout and fonts

- Leave room for **+35 % longer text**. Don't put fixed widths on buttons or labels; let flex/grid wrap,
  and truncate with an ellipsis only where a real app would.
- Chinese, Japanese and Korean need their own fonts. `src/ui/css/settings.css` sets CJK font stacks under
  `:root:lang(zh)`, driven by `<html lang>`. A new script needs the same.
- Test with the **pseudo-locale** (Settings → Time & language, development builds only). It accents and
  pads every translated string and brackets it: `[Ĥîŕé ŵŵ]`. Any plain English left on screen isn't
  going through the API, and clipped brackets mean the layout can't take longer text.

---

## 5. Workflow

```bash
npm run i18n -- extract            # scan code + content → src/i18n/source.json, then report coverage
npm run i18n -- export zh-CN       # untranslated strings → i18n-work/zh-CN/<domain>.json
#   … translate the work files (person or model) …
npm run i18n -- import zh-CN       # validate and merge into src/i18n/locales/zh-CN/*.json
npm run i18n -- check              # syntax, placeholders, stale entries, coverage (exit code 1 on errors)
```

- **Export files** are self-describing. Each one carries the translator instructions, the
  `doNotTranslate` list and that locale's glossary, and every entry has its source, context, notes and code
  references. Translators fill in `"translation"` and leave anything unsure empty.
- **Import** rejects any translation that doesn't parse or doesn't use exactly the source's placeholders,
  and says why. Accepted ones are written sorted by key.
- **Check** is the gate. Run it before committing text changes. In CI, run `extract` and fail the job if
  `source.json` changed without being committed, then run `check`.
- Re-running `export` only includes strings that still need translating, so the loop can repeat as the
  game grows.

### Brief for the translator (also embedded in every export file)

1. Keep every `{placeholder}`, plural/select keyword and `#` exactly as written; translate only the words.
2. Keep HTML tags, entities, emoji and symbols (★ ⚡ ♥ → ·) in place.
3. Never translate names or anything in `doNotTranslate`; use the glossary for recurring game terms.
4. Tone: playful and a little wry, never explicit. Every app imitates real software, so use the wording
   that software uses in the target language (Windows, iOS, Gmail, LinkedIn, Excel…).
5. Synergy HCM is satire of corporate HR software: its job titles ("Mobility Logistics Coordinator" for a
   driver) should sound equally over-formal in translation.

---

## 6. Adding a language

1. Add an entry to `LOCALES` in `src/i18n/locales.ts` (code, native name, English name, `htmlLang`,
   `intl`, `ready: false`) and the code to the `LocaleCode` type.
2. Add its glossary block in `src/i18n/glossary.json` (`terms.<code>`), deciding the fixed terms and city
   names first.
3. Add fonts in `settings.css` if the script needs them.
4. `export` → translate → `import` → `check`. Missing strings fall back to English, so partial
   translations are safe to ship to testers.
5. Play through with the language on (story, news, every app's help) and fix layout issues.
6. Set `ready: true`. Only then does the game choose it automatically for players whose browser uses that
   language.

---

## 7. Current status and known gaps

- Every app, the shell, help, notifications, dialogs, the closing report and the simulation's stored text
  go through the API. The source catalog currently holds about 2,800 strings. Run `npm run i18n -- stats`
  for live coverage.
- zh-CN covers all current catalog entries and is marked `ready: true`; the browser can select it automatically.
- Catalog syntax, placeholders, markup, and app/help/story/news rendering are checked. Screenshot-level layout review is still pending because browser automation was unavailable during this translation pass.
- Saves made before localization keep their old log, news and mail entries in English (they were stored
  as plain text). New entries are translatable.
- The 3D city labels show venue names, which are proper names and stay untranslated.
