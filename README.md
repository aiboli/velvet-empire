# Velvet Empire (working title)

A small single-player, low-poly management sim for the web. You run a discreet companionship
business across four cities: lease venues, hire companions and support staff, advertise on
in-game platforms, and screen every client — most are genuine, but some are time-wasters,
some are aggressive, and some are undercover police.

Built with **TypeScript + Three.js + Vite**. There are no art assets: every building, car,
person and venue is generated procedurally, and so are the main sound effects, so the whole game is
code — apart from the soundtrack in `src/music/`.

The cities are drawn in the style of 1980s **city pop** illustration: white and pastel modernist
hotels with deep balconies, blue glass reflecting pink clouds, streamline corners, striped awnings,
palms, a deep blue sky and a sea that sets the sun. The buildings come from a procedural kit
(`src/render/kit/`) that you can browse in the city kit dev tool (below).

The interface is **VelvetOS**, a parody desktop: the 3D city is the wallpaper, and every
management screen is an "app" in a draggable, resizable window that looks like a real-world tool.

The game opens on a **title screen**: a low-poly study at dusk, red neon striped through the blinds,
smoke off a cigarette, a car's headlights now and then, and the camera drifting as if hand-held.
Choose **New game** or **Load game** and the camera pushes into the laptop on the desk, the room's
sound drawn in with it; its boot screen fills the view and becomes VelvetOS with its startup chime.
**Sign out** in Start's power menu saves and comes back here. A game that has reached a final ending
can't be loaded again — only a new game. The room is code like everything else (`src/title/`).

Each city is a real-looking town: a patchwork of districts, each with its own street grid, cut by
rivers, a railway and boulevards. Scroll all the way out (or press `M`) and the streets give way
to the **City plan**, the whole town printed like an old newspaper map, in one spot colour on
newsprint, with your venues and warnings marked in red pen. Both views are drawn from the same
city plan (`src/config/plans/`), so they always match.

**What you decide in the dark shows up in the street.** You never leave the laptop, but the city
notices: a sting ends with patrol cars ringed round the venue, lights turning, and somebody walked
out between two officers; rising heat brings a black-and-white round your block; an unpaid debt,
glass on the pavement; a favor, two men in long coats at the door; and the story plays its own
scenes, from a table outside the Blue Anchor to a black car on the pier at midnight. Each has a tag
over the streets and a mark on the City plan. Click it and the camera goes down for a look, with a
card that says what you see and what you did that led to it.

| App | Looks like | What it does |
|---|---|---|
| Phone | iPhone Messages | Client inquiries as chats — read, ask for ID or a deposit, accept or decline. Your wife's chat is always pinned on top: she thinks you still work in tech, and every Friday she asks for the household money (see **Home** below). Ruby texts too, under a cover name. People in the story also phone you (see **Phone calls** below) |
| Vmail | Gmail | The story arrives by email; you decide by choosing a reply. Staff requests and the household bills arrive here too |
| Casebook | A notes workspace | The main story: chapter (with its line from the theme song), objectives, the people in it and how far they trust you, every decision; the Crossroads and your last day; and the gallery of every ending, with *Watch again* |
| Relationships | A graph view | A map of everyone in your story: you in the middle, each person's line coloured by their trust in you and labelled with what they are to you, arrows for how they're connected to each other. People appear once you've dealt with them; click one for their profile and your history together. People who trust you do you **favors** — a police tip-off, a story killed, a loan, a lease pushed through — for trust, money or an IOU they'll call in later |
| Liberty Crest Bank | Online banking | Balance, every transaction, payment requests (your wife's asks and the bills included) and transfers — to your team, story contacts, and the household. A red dot on its icon means new activity |
| The Nightly Herald | A newspaper site | Random news that changes the game: police sweeps (announced ahead), celebrities, conventions, storms |
| Calendar | Google / Outlook Calendar | Bookings in a column per companion (a "day" runs 08:00–08:00) |
| Keyring | Property listings | Venues you lease, and vacant lots with floor plans |
| Synergy HCM | Corporate HR suite | Companions, staff and compliance in very formal HR-speak, plus the drivers' fleet & dispatch board |
| Hirewire | Professional network | Recruit companions and support staff (receptionists, security, cleaners, drivers) |
| AdPilot | Ads manager | Advertising campaigns per platform |
| Ledger.xlsx | Spreadsheet | Daily P&L with a working formula bar |
| Event Viewer | Admin console | Everything that happened |
| Encore | Music-streaming app | The game's soundtrack. Three versions of *Welcome to Rustport* from the start, playing quietly in the background once you're in; *Perfectly Legal* and *The King of Rustport* (two recordings) unlock with the story. Keeps playing when closed; Quick settings has media controls |
| Settings | Windows Settings | Language (English, 简体中文); Sound (master volume, a slider per channel, background music, mute in the background); captions for your thoughts (on/off, size; calls use the same size) under Accessibility — Start menu → gear icon |

**The story follows the theme song.** *The Rousseau Inheritance* (Velma's little black book, and everyone in Rustport who wants it) is built around
*Welcome to Rustport*, the song you hear first, as metaphor rather than plot: each chapter is a part
of the song and opens on one of its lines — *Your Name on Steel* (your name painted on the dockside
sign), *Torn Nets* (everyone casting a net; who takes the bait), *Pier Nine* (death knocks twice; let
him wait) — the Crossroads takes the bridge (“every broken thing here learns to keep time”) and
every ending's last night the final pre-chorus. Velma, who left you the business, is the song's
voice, and its images — the cranes, the tide, death knocking twice, finding yourself double — run
through her letters, your thoughts, the calls and the endings. The mapping is in `config/plot.ts`
and [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md).

**Your thoughts** show as subtitles at the bottom of the screen: a line or two from the main
character at the start of the game, when something happens and as the story moves on. They play in
real time at any game speed and wait while a dialog is open. Each one plays once per save; they're
written in `config/thoughts.ts` and can be started by a condition or by any story effect (`think`).

**Phone calls** use the same subtitles: someone rings (answer or decline; let it ring out and it's a
missed call), their lines play under their name, and you have ten seconds to choose what to say — or
say nothing, which is an answer too. The clock stands still during a call. `config/calls.ts`.

**Home.** The money can't all go into the business. You lost your tech job three months before the
game starts and your wife doesn't know; she's often ill, and your two-year-old son goes to daycare.
Every Friday she asks in the chat for the week's household money in the joint account, and now and
then for something extra (a refill, the pediatrician, a specialist). The mortgage, her health
insurance (still from the old job — addressed to a “former employee”), the car loan and the power
bill arrive monthly by Vmail. Send too little and home falls apart: notices and fees, the insurance
lapses and the pharmacy turns her away, the car is taken, the power goes off, and three unanswered
letters from the bank cost you the house — an ending of its own. Send too much and she starts asking
where it comes from. How she's doing is never shown as a number: you hear it in her texts, your
thoughts, and the endings. `config/family.ts`.

**Endings.** The last chapter ends at **the Crossroads**: every way out of this life you've earned —
give Velma's book to Sorrel, the police, the Herald or Ruby, keep it, burn it, go legit, sell up and go
home, tell your wife everything, take the last train — and you choose one. It plays out at dusk the next
day (Sorrel's, on Friday at midnight), and how you played decides exactly how. Some fates don't wait (too many raids, a midnight
meeting at the pier, a deal with the wrong detective, the bank taking the house), and you can walk away any time from Start ›
Power. Every ending plays the same closing sequence: the desktop falls away and the camera drifts over
the city at dusk to *The King of Rustport* with your last thoughts; then the laptop's own end (it shuts
down with apps refusing to close, wipes itself, gets seized, turns into a jail intake form…), the
Herald's front page with a photo of the city, where everyone you met ended up — your wife's coda
depends on how much she suspects — and who in this city has ever seen your face; and a gallery of all eighteen endings in five routes (double life,
empire, informant, legacy, noir fate) that remembers the ones you've reached on this computer.
Some endings let you play on; the final ones (jail, the harbour, a new name…) end the game.
`config/endings.ts`.

**Drivers** are city-wide staff: when a companion's own room is taken (or their venue is closed), a
driver takes them to a free room at another venue in the city so the booking still happens. Rides show
up in the phone's booking sheet, the calendar and Synergy HCM's dispatch board — and on the streets:
every driver has a car (a black saloon with a pink roof light) parked at one of your venues, and it
drives each ride there and back by road, in step with the clock. Your cars are the only traffic on
the streets for now; the train still runs.

**Encore** plays the soundtrack. Three versions of *Welcome to Rustport* are there from the start and
play by themselves, quietly and on a loop, once the desktop appears (Settings › Sound can switch that
off). The other songs unlock with the story: *Perfectly Legal* in Chapter 2, and *The King of
Rustport*, in two recordings to choose between, when the story reaches an ending. A notification lets
you play a new song straight away, and locked songs say what unlocks them.

![Encore on the VelvetOS desktop: “Welcome to Rustport (Piano Ver.)” playing as background music, the three versions of Welcome to Rustport, “Perfectly Legal” just unlocked and tagged New, and The King of Rustport still locked until the story reaches an ending](docs/screenshots/encore.jpg)

The music keeps going when Encore is closed; Quick settings shows what's playing, with controls.

![The Quick settings flyout with a media card for “Welcome to Rustport” above the Lay low, Auto-screen and Lawyer tiles](docs/screenshots/encore-quick-settings.png)

**Sound effects** run through a small mixer (`src/audio/`): every click, window, message, payout,
siren and city ambience already calls a named sound cue, listed with a short brief in
`src/config/sounds.ts`. The 52 most important ones are made in code like everything else
(`src/audio/synth/`: a vibraphone for VelvetOS, Rhodes and upright bass for the noir side, foley
and city ambience), built in a worker when the audio starts. The rest are silent placeholders for
now: drop a file named after the cue into `src/sfx/` (e.g. `phone.message.ogg`) and it plays, also in
place of a sound made in code. The full list to make, with specs, is [docs/ASSETS_TODO.md](docs/ASSETS_TODO.md). City sounds come from
where they happen (panned with the view, quieter when you zoom out), the city's background follows
day and night, water and height, and a drone creeps in as heat nears a raid. **Settings › Sound** has
the master volume and a slider per channel (Interface, Notifications, City, Ambience, Music); Quick
settings has the master volume. In development, the same page can beep a test tone for cues without
a file and list cues on screen as they fire.

The game is **localized** (English and Simplified Chinese; names are never translated). See
[docs/LOCALIZATION.md](docs/LOCALIZATION.md) for the system and the rules for writing new text.

The taskbar holds Start, Task view (each city is a "desktop"), the apps, game speed, cash,
heat/reputation (quick settings: lay low, auto-screen, lawyer, volume) and the notification center.
Widgets (bottom-left) is the city overview. Bankruptcy is a blue screen. Every morning at 06:00
a closing report pops up as a sticky note with rolling numbers; the clock waits for **Next day**.
The clock also stops while you read a client's conversation, during a phone call, and while the
Crossroads waits for your choice.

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
npm run story-map          # dev tool: the story map (see below)
npm run walk               # dev tool: a walk through the city (see below)
```

### Story map (dev tool)

A page for developers that draws every scripted storyline and what triggers each beat: the main
story (chapters, the Crossroads, endings and the fates that can end it early, story emails), side
plots, the wife's chat, your thoughts, phone calls, favors, soundtrack unlocks and system mail, one
swim lane each. Columns run cause → effect, so everything a beat needs is to its left, and
the arrows say why one beat leads to another (a chapter moving on, an effect sending an email, a
trigger reading a flag or a reply, a chapter gate, a chapter objective). Click a beat to see its
trigger, replies and effects and to light up everything upstream and downstream of it. Other tabs
cover the random and temporary events (Herald news odds and effects, daily events, goals, small
talk, junk mail), every flag, variable and trust value with who sets and who reads it, and problems
in the config (broken references, beats that can never happen, loose ends).

With a save in the same browser it overlays that game: what's done, what waits for the player,
what's scheduled and what fires at the next check, with ✓/✗ against each part of a trigger.

![The story map with a save loaded: the main story along the top, the side plots and the wife's chat below, and the details of one story email](docs/screenshots/story-map.jpg)

Open it at **/tools/story-map.html** on the dev server that runs the game. The save lives in that
origin's `localStorage`, so `npm run story-map` only sees a save when no other dev server is running
(otherwise it starts on another port). The game saves every morning and when its tab is hidden, and
the map picks the new save up by itself; in the game's console, `debug.storyMap()` saves and opens it.
It is never part of `npm run build`, which only builds `index.html`.

### City plan viewer (dev tool)

**/tools/city-plan.html** on the dev server draws a city's generated plan: districts, roads, blocks,
building plots, lots (with the paths clients and police take to them) and the road graph, with the
pointer's coordinates for editing the plans in `src/config/plans/`. It lists problems such as
districts that don't share a corner or a lot that doesn't fit on a street front. Not part of
`npm run build`.

### City kit (dev tool)

**/tools/city-kit.html** on the dev server shows every building archetype of the kit (hotel slab,
streamline, glass tower, walk-up, villa, harbour shed), the four venue models and the trees, in any
city's palette and at any hour. **New variants** rerolls them; **Export .glb** saves the whole set
as a glTF binary for use in other tools. Not part of `npm run build`.

### City walk (dev tool)

**/tools/walk.html** on the dev server (or `npm run walk`) lets you walk through any of the four
cities in the first person. It runs the game's own renderer, traffic, light and street sound at eye
level, so whatever is added to the city shows up there too; it doesn't read or write saves. The
panel (Chinese) picks the city, where to start, the hour and how fast it passes, the fog and the
filter, and whether venues stand on the lots; click its map to go to a street.

| | |
|---|---|
| **W A S D** / arrows, **Shift** | Walk, hurry |
| Mouse | Look round (drag where the pointer can't be locked) |
| Right mouse / **Z** | Look at something far off |
| **[** **]**, **F**, **L** | Half an hour back or on, fog, next filter |
| **H**, **Esc** | Hide the display, back to the panel |

On a touch screen the left thumb walks and the right one looks. Look at a poster from nearby to read
it. Walls, fences, people and cars stop you, and stairs take you up to the station platform and over
the footbridge. In the console, `walk.stand({ at: [x, z], toward: [x, z] })` puts you anywhere.
Not part of `npm run build`.

## Controls

| Input | Action |
|---|---|
| Title screen: click, `↑`/`↓` + `Enter` | New game / Load game (a click or key during the camera's push into the laptop hurries it) |
| Left-drag / right-drag / wheel | Pan / rotate / zoom the city |
| Wheel out past the furthest zoom, `M`, or the map button on the taskbar | The City plan (paper map); wheel back in over where you play to land on that street |
| Click a lot or its label | Open it in Keyring (manage the venue, or lease the lot) |
| Click a tag over the streets, or a red-pen note or a ring of police cars on the City plan | Go down and see what's going on there; `Esc` or **Back** returns you to where you were |
| Taskbar / double-click desktop icons | Open apps; drag title bars, resize from edges, double-click to maximise, drag to a screen edge to snap |
| `Space` | Pause / resume |
| `1`–`4` | Speed 1× / 2× / 4× / 8× |
| `I` | Show / hide the phone |
| `F1` | Help for the app in front |
| `Esc` | Back / close a flyout, the help pane or the Crossroads (decide later) |
| `Enter` | Press a dialog's main button (e.g. **Next day ›**) |
| Phone call: `Enter` / `Esc`, then `1`–`3` | Answer / decline, then choose what to say (number keys don't change the speed during a call) |
| The Crossroads | Click a way out twice to choose it |
| Ending sequence: `Esc` / `Enter` or `Space` | Skip ahead / next page |

**On a phone** (an iPhone in Safari, say) VelvetOS lays itself out for the screen (`ui/mobile.ts`,
`ui/css/mobile.css`): every app fills the screen, the taskbar becomes two rows (tray on top, apps
below; one row on its side), and a tap on a taskbar app opens it, a second tap goes back to the city.
One finger pans the city, two fingers pinch-zoom and turn it, and pinching out past the furthest zoom
opens the City plan (pinch the paper in to go back down). Added to the home screen it runs full
screen. `?mobile=1` / `?mobile=0` in the address forces the phone layout on or off.

The game autosaves to `localStorage` every morning at 06:00 and when the tab is hidden.
Window positions, sound and music settings, and the endings you've reached persist separately in
`localStorage` (they survive a new game). In dev builds, `game`, `world`, `ui`, `sound`
(`sound.play('phone.message')` plays a cue; ids in `config/sounds.ts`), `debug.rollStory(id?)`
(publish a news story; ids in `config/news.ts`) and `debug.storyMap()` (save and open the story map)
are exposed on `window`.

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
    plot.ts        Main story structure: chapters (with their lines from the theme song), objectives,
                   branches, deadlines, characters, conditions
    endings.ts     Endings: the Crossroads' ways out, fates, and each ending's closing sequence and variants
    calls.ts       Phone calls: who calls, when, what they say and what you can answer
    story.ts       Story emails: triggers, reply decisions, payment requests, paragraphs that depend on what you did
    home.ts        The Home sub-plot: your wife's texts, story beats and small talk
    ruby.ts        Ruby's texts: her own chat on your phone
    orders.ts      Story orders: booking requests the story sends to Messages
    family.ts      The family's money: her weekly ask, extras, the household bills and their notices, her health (draft content)
    thoughts.ts    Your thoughts: subtitle lines and what starts each one
    relationships.ts  The Relationships map: who's on it, what they are to you, how they're connected
    favors.ts      Favors people on the map do for you: costs, effects, their answers, debts they call in
    music.ts       The soundtrack: songs, their files, what unlocks each one, background music and versions
    sounds.ts      Every sound effect cue: its mixer channel, loudness, repeat limits and a brief for the sound
    scenes.ts      Street scenes: what your decisions look like from the outside, their texts, and the story's
  sim/           Simulation — plain TypeScript, no DOM, JSON-serialisable state
    game.ts        Game class: minute-by-minute loop, daily cycle, player actions
    inquiries.ts   Inquiry generation, screening checks, receptionist auto-screening
    bookings.ts    Booking outcomes: service, no-shows, stings, violent clients, raids
    favors.ts      Asking for favors, help that lasts a few days (tip-offs, guards, permits), debts and warned raids
    schedule.ts    Who can work where and when: rooms, companions' time, drivers and rides
    people.ts      Hiring pools, morale, quitting
    events.ts      Random daily events (raise requests, inspections) and goals
    news.ts        News stories: publishing, effects, celebrity candidates
    mail.ts        Vmail: delivering story emails, replies, deadlines, payment requests, staff requests
    plot.ts        Story progress: conditions, effects, objectives, chapter changes, endings, trust, journal
    home.ts        The chats with your wife and Ruby: typing, questions and deadlines, story beats, small talk
    chats.ts       Whose chat a beat belongs to, and where its thread is saved
    family.ts      The family's money: paydays, what she's waiting for, bill notices and cut-offs, her health
    thoughts.ts    Your thoughts: when each plays (once per save), delayed ones, old-save catch-up
    calls.ts       Phone calls: when they ring (one at a time), the answer and what it does
    relations.ts   Who you've met and which connections have come to light (and when)
    scenes.ts      What's going on in the streets because of you: where, until when, and why
    report.ts      The daily closing report
    bank.ts        Payees and transfers (every money movement is also a bank transaction)
  audio/         Sound effects: the engine and mixer (engine.ts), the city ambience (ambience.ts),
                 and the developer's sound monitor (monitor.ts)
    synth/         Sounds made in code: signal parts (dsp.ts), instruments (voices.ts), one recipe per
                   sound (recipes.ts), the list the engine reads (catalog.ts), the worker that builds them
  i18n/          Localization: t()/msg() API, message format, locales, catalogs per language
  music/         Soundtrack audio files (listed in config/music.ts)
  plan/          The city plan behind both views: build.ts turns a city's authored districts, water,
                 railway and avenues into streets, blocks, building plots, lots and a road graph;
                 places.ts says where the street scenes are
  sfx/           Sound effect files, named after their cue in config/sounds.ts
  render/        Three.js low-poly world: the city built from its plan (cityBuilder.ts, ground and
                 streets in planSurfaces.ts), your drivers' cars (fleet.ts) driving routes on the
                 road graph (routes.ts), the train (traffic.ts), day/night, sky
    kit/           The city-pop building kit: geometry writer, painted glass/sign textures,
                   shared materials, building archetypes + venue models (buildings.ts), trees
    scenes/        Street scenes, played out: the stage (stage.ts), who and what is in each one (sets.ts),
                   how they come, act and leave (set.ts), patrols (patrol.ts), where to watch from (viewpoint.ts)
  ui/            VelvetOS: window manager (wm.ts), shell (taskbar, Start, flyouts), the closing
                 report and story cards (cards.ts), one module per app in ui/apps/, styles in ui/css/
    help/          In-game help: content.ts (topics per app, numbers read from config) and the pane
    music.ts       The audio player behind Encore (one <audio> element for the whole page), background music
    subtitles.ts   The subtitle player: shows your thoughts line by line, timed to be read
    calls.ts       A phone call on screen: ringing, the caller's lines, the timed choice
    ending.ts      The closing sequence every ending shares; endingLog.ts keeps the gallery
    crossroads.ts  The Crossroads: choosing your way out
    cityMap.ts     The City plan: the paper map, its district cards and red-pen marks
    streetLabels.ts  District, street and landmark names over the 3D streets, by zoom
    sceneTags.ts   Street scenes over the 3D streets: tags, and the card of the one you're looking at;
                   on the City plan, sceneMarks.ts; their drawings, sceneIcons.ts
  title/         The title screen: the room (room.ts), its painted textures (textures.ts), and the menu
                 and the camera's dive into the laptop (titleScreen.ts)
  dev/cityKit/   The city kit showroom (tools/city-kit.html)
  dev/cityPlan/  The city plan viewer (tools/city-plan.html)
  dev/walk/      The city walk (tools/walk.html): what's solid, your feet, the map, places to start
  dev/storyMap/  The story map dev tool: model.ts reads the story config into a graph and lints it,
                 layout.ts places it, live.ts reads a save, main.ts draws the page
tools/simulate.ts  Balance simulator that plays the real rules with a scripted manager
tools/story-map.html  Entry page of the story map (dev server only)
tools/city-kit.html   Entry page of the city kit showroom (dev server only)
tools/city-plan.html  Entry page of the city plan viewer (dev server only)
tools/walk.html       Entry page of the city walk (dev server only)
tools/rustport.html   Rustport's streets up close, and any street scene played on demand (dev server only)
tools/i18n.ts      Localization tool: extract, check, export / import for translators
docs/GAME_DESIGN.md  Current rules, where each lives, and open design questions
docs/LOCALIZATION.md How localization works and the rules for player-facing text
docs/BACKLOG.md      Brainstormed mechanics and follow-ups, what's done, and decisions made
docs/ASSETS_TODO.md  Assets still to make (the sound effects), with specs and a checklist
docs/screenshots/    Images used in this README
```

## Content note

Adult theme, non-explicit: services are abstracted as timed bookings and nothing sexual is
depicted. All characters are adults (21+). Companions are hired staff with morale who can
quit; the systems reward keeping them paid, rested and safe.
