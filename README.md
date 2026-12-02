# Velvet Empire (working title)

A small single-player, low-poly management sim for the web. You run a discreet companionship
business across four cities: lease venues, hire companions and support staff, advertise on
in-game platforms, and screen every client — most are genuine, but some are time-wasters,
some are aggressive, and some are undercover police.

Built with **TypeScript + Three.js + Vite**. There are no art assets: every building, car,
person and venue is generated procedurally, so the whole game is code — apart from the
soundtrack in `src/music/`.

The interface is **VelvetOS**, a parody desktop: the 3D city is the wallpaper, and every
management screen is an "app" in a draggable, resizable window that looks like a real-world tool.

| App | Looks like | What it does |
|---|---|---|
| Phone | iPhone Messages | Client inquiries as chats — read, ask for ID or a deposit, accept or decline. Your wife's chat is always pinned on top: she thinks you still work in tech |
| Vmail | Gmail | The story arrives by email; you decide by choosing a reply. Staff requests arrive here too |
| Casebook | A notes workspace | The main story: chapter, objectives, the people in it and how far they trust you, every decision |
| Liberty Crest Bank | Online banking | Balance, every transaction, payment requests and transfers. A red dot on its icon means new activity |
| The Nightly Herald | A newspaper site | Random news that changes the game: police sweeps (announced ahead), celebrities, conventions, storms |
| Calendar | Google / Outlook Calendar | Bookings in a column per companion (a "day" runs 08:00–08:00) |
| Keyring | Property listings | Venues you lease, and vacant lots with floor plans |
| Synergy HCM | Corporate HR suite | Companions, staff and compliance in very formal HR-speak, plus the drivers' fleet & dispatch board |
| Hirewire | Professional network | Recruit companions and support staff (receptionists, security, cleaners, drivers) |
| AdPilot | Ads manager | Advertising campaigns per platform |
| Ledger.xlsx | Spreadsheet | Daily P&L with a working formula bar |
| Event Viewer | Admin console | Everything that happened |
| Encore | Music-streaming app | The game's soundtrack. *Welcome to Rustport* plays from the start; the other songs unlock as the story moves on. Keeps playing in the background; Quick settings has media controls |
| Settings | Windows Settings | Language (English, 简体中文) — Start menu → gear icon |

**Drivers** are city-wide staff: when a companion's own room is taken (or their venue is closed), a
driver takes them to a free room at another venue in the city so the booking still happens. Rides show
up in the phone's booking sheet, the calendar and Synergy HCM's dispatch board.

**Encore** plays the soundtrack. The songs unlock with the story (Chapter 2 and Chapter 3), and a
notification lets you play a new song straight away. Locked songs say which chapter unlocks them.

![Encore on the VelvetOS desktop: “Welcome to Rustport” playing, “Perfectly Legal” just unlocked and tagged New, and the last song still locked until Chapter 3](docs/screenshots/encore.jpg)

The music keeps going when Encore is closed; Quick settings shows what's playing, with controls.

![The Quick settings flyout with a media card for “Welcome to Rustport” above the Lay low, Auto-screen and Lawyer tiles](docs/screenshots/encore-quick-settings.png)

The game is **localized** (English and Simplified Chinese; names are never translated). See
[docs/LOCALIZATION.md](docs/LOCALIZATION.md) for the system and the rules for writing new text.

The taskbar holds Start, Task view (each city is a "desktop"), the apps, game speed, cash,
heat/reputation (quick settings: lay low, auto-screen, lawyer) and the notification center.
Widgets (bottom-left) is the city overview. Game over is a blue screen. Every morning at 06:00
a closing report pops up as a sticky note with rolling numbers; the clock waits for **Next day**.
The clock also stops while you read a client's conversation.

Every app has **Help**, opened from its own control (Gmail's “?”, Excel's Help tab, the HR suite's
help icon, an iOS “?” on the phone…) or with `F1`. The pane explains each part of the app and the
rules behind it, with search, **What's this?** (click anything in the app to read about it) and
**Show me** (highlights what a topic describes).

## Run it

Requires Node 18+.

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # type-check + static build in dist/ (relative paths — host it anywhere)
npm run simulate     # headless balance sim: 30 days, seed 1
npm run simulate -- 60 7   # 60 days, seed 7
npm run i18n -- extract    # collect every translatable string (then: export / import / check)
npm run test:rides         # driver & ride scenario checks
npm run test:home          # the wife chat (Home sub-plot) checks
npm run test:music         # soundtrack unlock checks
npm run stress:rides       # ride invariants over thousands of bookings (seeds 1–8, 25 days)
```

## Controls

| Input | Action |
|---|---|
| Left-drag / right-drag / wheel | Pan / rotate / zoom the city |
| Click a lot or its label | Open it in Keyring (manage the venue, or lease the lot) |
| Taskbar / double-click desktop icons | Open apps; drag title bars, resize from edges, double-click to maximise, drag to a screen edge to snap |
| `Space` | Pause / resume |
| `1`–`4` | Speed 1× / 2× / 4× / 8× |
| `I` | Show / hide the phone |
| `F1` | Help for the app in front |
| `Esc` | Back / close a flyout or the help pane |
| `Enter` | Press a dialog's main button (e.g. **Next day ›**) |

The game autosaves to `localStorage` every morning at 06:00 and when the tab is hidden.
Window positions persist separately in `localStorage`. In dev builds, `game`, `world`, `ui` and
`debug.rollStory(id?)` (publish a news story; ids in `config/news.ts`) are exposed on `window`.

## Project layout

```
src/
  config/        All tunable rules and numbers — start here to change the game
    game.ts        Time, economy, heat, energy, client tiers, demand curve
    cities.ts      The four cities: costs, prices, police, danger, visual theme
    venues.ts      Venue types: rooms, cost, rent, class, visibility
    platforms.ts   Ad platforms + free inquiry sources
    staff.ts       Support staff roles, and the driving rules (DRIVING)
    screening.ts   Client-screening odds (verification, deposits, receptionist accuracy)
    text.ts        Names and client message templates (the screening "tells")
    news.ts        The Nightly Herald: story templates, their effects and how often they drop
    plot.ts        Main story structure: chapters, objectives, branches, endings, characters, conditions (demo story)
    story.ts       Story emails: triggers, reply decisions, payment requests (demo story)
    home.ts        The Home sub-plot: your wife's texts, story beats and small talk (demo content)
    music.ts       The soundtrack: songs, their files and what unlocks each one
  sim/           Simulation — plain TypeScript, no DOM, JSON-serialisable state
    game.ts        Game class: minute-by-minute loop, daily cycle, player actions
    inquiries.ts   Inquiry generation, screening checks, receptionist auto-screening
    bookings.ts    Booking outcomes: service, no-shows, stings, violent clients, raids
    schedule.ts    Who can work where and when: rooms, companions' time, drivers and rides
    people.ts      Hiring pools, morale, quitting
    events.ts      Random daily events (raise requests, inspections) and goals
    news.ts        News stories: publishing, effects, celebrity candidates
    mail.ts        Vmail: delivering story emails, replies, deadlines, payment requests, staff requests
    plot.ts        Story progress: conditions, effects, objectives, chapter changes, endings, trust, journal
    home.ts        The wife chat: typing, questions and deadlines, story beats, small talk
    report.ts      The daily closing report
    bank.ts        Payees and transfers (every money movement is also a bank transaction)
  i18n/          Localization: t()/msg() API, message format, locales, catalogs per language
  music/         Soundtrack audio files (listed in config/music.ts)
  render/        Three.js low-poly world: procedural cities, venue models, actors, day/night
  ui/            VelvetOS: window manager (wm.ts), shell (taskbar, Start, flyouts), the closing
                 report and story cards (cards.ts), one module per app in ui/apps/, styles in ui/css/
    help/          In-game help: content.ts (topics per app, numbers read from config) and the pane
    music.ts       The audio player behind Encore (one <audio> element for the whole page)
tools/simulate.ts  Balance simulator that plays the real rules with a scripted manager
tools/i18n.ts      Localization tool: extract, check, export / import for translators
docs/GAME_DESIGN.md  Current rules, where each lives, and open design questions
docs/LOCALIZATION.md How localization works and the rules for player-facing text
docs/screenshots/    Images used in this README
```

## Content note

Adult theme, non-explicit: services are abstracted as timed bookings and nothing sexual is
depicted. All characters are adults (21+). Companions are hired staff with morale who can
quit; the systems reward keeping them paid, rested and safe.
