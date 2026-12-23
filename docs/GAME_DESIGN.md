# Velvet Empire — Game Design (v0.1, placeholder rules)

The current rules are a playable first pass, tuned only with the balance simulator
(`npm run simulate`). Every number below lives in `src/config/` unless noted otherwise, so
the rules can be changed without touching systems code.

The in-game help (`src/ui/help/content.ts`) explains these rules to players and reads its
numbers from the same config, so most tuning needs no text change. When a rule changes how
something *works*, update its help topic too.

## Core loop

1. **Inquiries arrive** as chats on the Phone (more in the evening, more on Fri/Sat). A client
   waits 3–6 game hours for an answer (54–108 s at 1×), never past 10 minutes before the
   requested start, which is 2.5–8 hours ahead. After an ID or deposit reply they wait at
   least another 45 minutes (`config/game.ts`: `inquiryLifetime`, `leadTime`, `replyGraceMinutes`).
2. **Screen** each one: read the profile and message, optionally verify ID or ask for a
   deposit, then decline or accept. **The clock stops while a conversation is open** on the
   phone (a bubble over the speed buttons says so); it runs again while an ID check, deposit
   or front-desk screening is under way, so the answer can arrive.
3. **Accept** → pick a companion → a timed booking at their venue.
4. **Outcome** when the booking starts: a paying client, a no-show (troll), an aggressive
   client (incident), or an undercover cop (bust).
5. **Grow**: reinvest in venues, people, ads and new cities while managing heat, reputation
   and morale.

Time: 3 real seconds = 10 game minutes at 1× (a day ≈ 7.2 min); speeds 1/2/4/8×.
Day 1 is a Friday at 15:00. Daily costs are charged at midnight; morale, cleaning, hiring
pools, autosave and the closing report run at 06:00; random events at 09:00; heat raids at 21:00; news stories
drop at random between 07:00 and 22:00.

## Client screening — the core mechanic

Every inquiry has a hidden type. Odds depend on the city, the source platform and heat:

| Type | Share of inquiries | What goes wrong if accepted |
|---|---|---|
| Genuine | the rest (min 15%) | — pays the booking |
| Troll | platform `trollRate` (3–38%) | no-show; 30% chance of a fake bad review (−1.5 rep) |
| Undercover cop | `city.police × platform.copFactor × (1 + heat/60)`, max 45% | bust: fine, venue closed 3 days, companion detained 2 days, +18 heat, −5 rep |
| Aggressive | `city.danger` (2–5%) | incident: companion injured 2 days unless security stops it |

**Visible clues** (`sim/inquiries.ts`, `config/text.ts`): account age, verified badge,
provider references, handle style, offered budget and the message itself. Each type has its
own message pool, but every type sometimes writes a neutral message, and genuine clients
sometimes sound suspicious ("what does $X include exactly?").

**Player tools** (`config/screening.ts`):

| Action | Cost | Effect |
|---|---|---|
| Verify ID & refs | 30 min | Cops fail 80%, aggressive fail 60%, trolls mostly ghost — but 12% of genuine clients leave |
| Ask 25% deposit | 20 min | Trolls vanish 90%; a paid deposit is kept on a no-show; cops refuse 75%; 15% of genuine clients leave |
| Receptionist read | staff wage | Hint with accuracy 55% + skill×0.4%; unlocks auto-screening |
| Security guard | staff wage | Per guard: 12%+ chance to spot a sting team, 35%+ to stop an aggressive client |
| Lawyer | $250/day | Halves fines; closures and detentions 2 days shorter |

## Economy

- Start: $8,000, one Discreet Apartment (1 room) in Rustport and one companion (Ruby).
- Client rates per hour: Budget $180–280, Mid-range $350–550, High-roller $700–1,300,
  × city price multiplier. Overnight (8h) is discounted to 60% per hour.
- Each companion keeps their **cut** (30–80%, default ~50%); the house keeps the rest.
- Costs: venue rent, staff wages, ads and the lawyer (all × city rent multiplier).
- Home costs money too: $1,100 a week for the household and four monthly bills (see “The family's
  money” below) — about a quarter of a growing business's profit in the first month.
- Lose: end 3 midnights in a row with negative cash → bankrupt.
- Goals (`sim/events.ts`): a 10-step checklist ending at $1M total house income.

## Cities (`config/cities.ts`)

| City | Unlock | Costs | Prices | Demand | Police | Danger | Clientele |
|---|---|---|---|---|---|---|---|
| Rustport | start | ×0.7 | ×0.85 | ×1.0 | 5% | 5% | mostly budget |
| Lumen City | $15k | ×1.0 | ×1.0 | ×1.35 | 8.5% | 4.5% | mid-range |
| Palm Cove | $40k | ×1.25 | ×1.15 | ×1.5 (weekends ×1.5) | 7% | 3% | mixed, tourists |
| Goldcrest | $100k | ×1.8 | ×1.5 | ×1.0 | 13% | 2% | 50% high-rollers |

### City plans (`config/plans/`, `plan/build.ts`)

Every city is authored as a set of **districts**, each an outline with its own street grid (angle,
spacing), building plots and character (which building styles, how tall), plus the sea, a river,
a railway with its station, named avenues and boulevards with roundabouts, parks, quays and
beaches. `plan/build.ts` turns that into streets (grid streets, roads where districts meet, the
avenues), blocks with sidewalks, building plots facing their streets, the 5 venue lots and a road
graph. Blocks thin out towards the edge of town. Both the 3D streets and the paper City plan are
drawn from it.

- **Where you play:** each plan has a zone. The camera stays inside it and the lots are in it; the
  districts beyond are town to look at. Districts are flavour for now (a name and a line), but
  every block knows its district, so rules (heat by district, turf) can attach to them later.
- **Lots** are points beside a street; the generator puts a lot there facing the street, and
  works out where clients walk in and police pull up. The lot order matches the addresses in
  `config/text.ts`, and lot numbers are what saves store.
- **City plan (paper map):** scroll out past the furthest zoom, press `M` or use the taskbar button.
  The streets fade to the Nightly Herald's map of the town, printed in the city's spot colour.
  Pointing at a district shows its card (your venues there, lots to lease, people you know);
  venues are in red with how busy they are; police closures are stamped, warned raids circled,
  payouts written in, and whatever is going on in the streets because of you is noted in red pen
  (see *Street scenes*). Clicking a venue opens Properties (or, while it's ringed by police cars,
  takes you down to the street), clicking someone's initials opens their
  profile, and clicking a scene takes you down to it. Scrolling back in over the zone lands the
  camera on that spot.
- Rides between venues still take time by lot number, not by road distance.

## Venues (`config/venues.ts`) — 5 lots per city

| Type | Rooms | Setup | Rent/day | Class | Visibility | Walk-ins/day |
|---|---|---|---|---|---|---|
| Discreet Apartment | 1 | $2,500 | $90 | ★ | low | 0 |
| Massage Parlor | 3 | $7,000 | $260 | ★★ | medium | 2.5 |
| Velvet Lounge | 5 | $22,000 | $650 | ★★ | high | 6 |
| Private Villa | 3 | $50,000 | $1,400 | ★★★ | low | 0 |

Decor (0–3) raises satisfaction and effective class; condition drops 2.5 per booking and is
restored by cleaners or a paid deep clean. Clients richer than the venue's class are less
satisfied.

## Advertising (`config/platforms.ts`)

| Platform | Cost/day | Inquiries/day | Trolls | Stings | Clients | Heat/day | Needs rep |
|---|---|---|---|---|---|---|---|
| NightPages (classifieds) | $60 | 8 | high | high | budget | +1.5 | — |
| Flirtr (social app) | $140 | 7 × rep | high | medium | mixed | +1.0 | 15 |
| Velvet Rope (verified directory) | $420 | 4 | low | low | wealthy | +0.3 | 40 |
| Word of mouth (free) | — | 4 × rep | low | low | — | — | — |

## People

- **Companions**: charm, skill (grows with work), discretion (less heat), energy (−12/h
  working, +6/h resting), morale. Morale drifts each morning toward a target set by their cut,
  decor, security presence and workload. Below 25 they may quit. Bonus (+15), day off (+6) and
  raising their cut (+4) help; lowering it (−6) hurts.
- **Staff**: receptionist, security, cleaner — hired per venue with a daily wage — and drivers,
  who work for the whole city (below).

## Drivers & rides (`config/staff.ts` DRIVING, `sim/schedule.ts`)

A driver isn't tied to a venue: up to 3 per city, each serving every venue there. When a client
asks for a time when the companion's own room is taken (or their venue is closed), a free driver
takes the companion to a free room at another venue and the booking happens there. Accepting a
client (or the receptionist's auto-screening) plans this automatically; the phone's booking sheet
shows who drives where before you confirm.

- **Timing** (m = drive time each way, 10–40 min: shorter for skilled drivers and nearby lots):
  the companion is busy from start − m to end + m, the driver only for the two drives (free during
  the booking), the destination room from start to end. A ride must be able to leave now or later.
- **Wealthy clients**: if a free room at a classier venue would please a high-tier client clearly
  more than the companion's own (6 satisfaction points), the driver takes them there.
- **Cost & risk**: fuel ($20 × the city's rent multiplier) is charged when the booking starts. A
  ride can run late (22% − skill ÷ 4 %, 2–40%, higher during police operations), costing 12
  client satisfaction.
- **Police closures**: bookings at a closed venue are rerouted (another venue with a driver, or
  back to the companion's own) instead of cancelled, if they can still be reached in time.
- **Early ends**: after a no-show, incident, called-off sting or a closure mid-booking, the
  companion heads back at once — with their driver if free, otherwise by taxi (half a taxi fare).
  After a sting there's no ride back: the companion is detained. A car already on its way to a
  venue that closes turns around.
- **Leaving drivers**: a drive in progress is finished; later drives pass to a free driver in
  the city, otherwise they go by taxi (3× the cost, late 15% of the time).
- **On the streets** (`render/fleet.ts`, `render/routes.ts`): each driver's car is parked at a
  venue's kerb (facing along the street, clear of the junctions). A ride's two drives follow the
  shortest way by road in the right-hand lane, taking exactly the ride's minutes; a car that leaves
  or arrives on the far side turns round in the street. Between drives the car makes its own way:
  home to the companion's venue after a drop-off when there's time, and out again in time for the
  pick-up or its next ride. These trips are only seen, not simulated (no cost, no lateness). There's
  no other traffic and there are no traffic lights yet; the drive *time* still comes from the lots
  (backlog C5).
- Rides appear as hatched blocks in the calendar, on Synergy HCM's fleet & dispatch board, in the
  closing report and as "Rides & taxis" in the books. Invariants (no room over capacity, no
  companion in two places, no driver in two cars) are checked by a stress test over thousands of
  bookings.

## Heat & reputation (per city)

- Heat: + per booking (venue visibility × companion discretion), + ads, + busts and
  incidents; −4/day (−12/day while laying low). At 70+ a raid can happen at 21:00.
  Heat also raises the share of undercover cops.
- Reputation: + satisfied clients (with diminishing returns near 100), − busts, incidents,
  fake reviews. Drives word of mouth, Flirtr volume, Velvet Rope access and richer clients.
  Satisfied clients may become ★ regulars (always genuine).

## Street scenes (`config/scenes.ts`, `sim/scenes.ts`, `render/scenes/`, `ui/sceneTags.ts`)

You run the business from a laptop, in the dark. Street scenes are what that looks like from the
outside: every decision with consequences leaves something to be seen in the city. They are there to
be seen and never change money, heat or bookings; the event that started them already did.

| Scene | Starts when | Lasts |
|---|---|---|
| Sting operation | An undercover client is served: five patrol cars in a ring, lights turning, your companion walked out between two officers, tape, onlookers | 5 h |
| Police raid | The 21:00 raid: the same ring with a wagon in it, and the street shut at both ends | 6 h |
| Closed by the police | After either: one car and one officer at the door | Until it reopens |
| Called off | Security spots the sting team in time: an unmarked car drives away | 1 h |
| Somebody's watching | Calloway warned you of a raid: a dark sedan across the street, two men, one cigarette | Until the raid, or it's called off |
| Patrol cars on your street | Heat 60 or more: a patrol car makes the round of your venues (two from 75) | While heat is up |
| Police checkpoint | A police operation is on in that city (Herald stories, campaign promises) | While it is |
| Ambulance outside | A violent client hurt somebody | 2 h |
| Shown the door | Security, or borrowed muscle, threw a violent client out | 1 h |
| Broken windows | Vandalism | 24 h, or until you clean |
| Borrowed muscle | A favor: two men in long coats at every door you have in that city | While the favor lasts |
| Sorrel's men | You didn't pay Sorrel | 4 days |
| Photographers | The Herald printed who was seen leaving a venue, or you hired a celebrity | 8 h / 20 h |
| White roses, Coffee at nine, Trouble with the sprinklers, Arrest on Ferry Street, Shouting at City Hall, Pier Nine at midnight (and again on Sorrel's Friday, with a fire in a drum), Away for her health | The story (`BEATS`), each once per save; several have versions that depend on what you answered | 1.5–36 h |

- **Three sources.** Events call `addScene` as they happen and the scene is kept in the save. Scenes
  that follow from the state of things (patrols, checkpoints, stakeouts, muscle, the car at a closed
  door) aren't stored: `scenesIn(game, city)` reads them off the state, so they end when their reason
  does. The story's are in `BEATS`, each with a condition, or started by a `scene` effect.
- **The card** says what you'd see from across the street, then **what led to it**: the decision, in
  one plain sentence (“nightowl_77 was never asked for ID”). That line is the point of it all. It also has the one
  thing you could do about it from there, if there is one: lay low, clean up, ask someone for a favor.
- **In the streets** a tag stands over each scene. One you haven't seen yet pulses, and waits at the
  edge of the screen with an arrow when it's out of the picture. Clicking it flies the camera to a
  clear view. Dialogs and notifications about something you can see have a **See the street** button.
  Windows step aside for the visit, the clock stands still until you take the camera back, and *Back*
  (or `Esc`) puts camera, city, map and windows back as they were.
- **On the City plan** a bust is a ring of little patrol cars, a warned raid is circled, a patrol goes
  round its dotted line, and the rest are a drawing and a word in red pen.
- **Timing.** A scene that begins while you're in town plays from the start: the cars drive up. Nobody
  drives up behind a dialog; they wait round the corner (you hear the siren) until you can see them.
  One that was already going on when you arrive, or load a save, is simply there. It's played in real
  seconds, whatever the game speed.
- **Nobody out there recognises you.** No scene and no card says who has or hasn't seen your face.
- **Adding one:** a `SceneKind`, its texts in `SCENES`, a drawing in `ui/sceneIcons.ts`, its set in
  `render/scenes/sets.ts` (cars, people, things and what each does, laid out from a door so it fits
  every lot in every city), and whatever starts it. `/tools/rustport.html` on the dev server plays any
  of them on any lot.

## Random events (`sim/events.ts`, 25% chance each morning)

Companion asks for a raise (arrives as an email; unanswered after 2 days = refused) · Health inspection.

## The Nightly Herald — news that changes the game (`config/news.ts`, `sim/news.ts`)

Stories drop at random through the day (9% chance per hour 07:00–22:00, max 3 a day, ≈1.4/day).
75% are set in a city where you run venues. Each story is a template with effects:

| Story | Effect (in that city) |
|---|---|
| Police operation announced | Undercover stings ×2.2 for 3–4 days, **starting 1–2 days later** — time to lay low |
| Leaked vice memo | Stings ×1.5 now, 2–3 days |
| Election crackdown | Stings ×1.6 for 3–5 days, heat +6 |
| Vice budget cut / police scandal | Stings ×0.6 or ×0.5 (scandal also heat −10) |
| Rival raided | Demand +30% but stings ×1.2 |
| Celebrity spotted at your venue | Demand +40%, reputation +5, heat +4 |
| Celebrity party at a rival / rival price war | Demand −15% / −25% |
| Reality star looking for work | A ★ celebrity candidate on Hirewire for 3 days (charm ~90, low discretion, 70% cut, big fee). Hiring her: reputation +8, heat +10, demand +30% for 4 days, and a follow-up story |
| Senator photographed near your venue | Client budgets +15%, reputation +6, heat +8 |
| Convention / festival / championship / viral video | Demand +25% to +60% (some also raise budgets) |
| Superyacht in port (harbor/beach cities) / bonus season | Client budgets +30% / +20% |
| Market slump | Budgets −15%, demand −10% |
| Storm / heatwave | Demand −35% / −15% |
| Odd news (raccoons, pigeons, parrots…) | Nothing — local colour |

Effects are temporary multipliers (`modifiers` with an optional future start), shown as chips
on the city widget. Stories that matter raise a breaking-news toast and a badge on the app.

## Main story & plot system (`config/plot.ts`, `config/story.ts`, `sim/plot.ts`)

The story is data. **Chapters** hold **objectives**; when every required objective is done (or
failed), the chapter's `next` rules pick the following chapter or an **ending** — the first rule
whose condition holds wins, so branches are just ordered rules. **Story emails** are the beats
inside chapters: each arrives once, the first time its `when` condition holds, and its replies
are the decisions. Everything branches on the same **conditions** (`Cond`):

| Condition | Holds when |
|---|---|
| `all` / `any` / `not` | Combine other conditions |
| `flag` | A story flag was set by a reply, payment or event |
| `day` (+ `hour`) | The clock has reached that day/hour |
| `time` (+ `weekday`) | It's between these two hours (`[20, 23]`, also past midnight: `[23, 4]`), on a weekday only if you like |
| `chapter`, `chapterDone`, `hoursInChapter` | Story progress |
| `cash`, `served`, `venues`, `unlocked`, `rep`, `goal` | Business progress |
| `heat` (+ `city`) | Police heat has reached that much in the city (or, without `city`, in any city) |
| `met` | You've met that person: they're on the Relationships map |
| `trust` (`atLeast` / `below`) | A character's trust is in range |
| `replied` (+ `choice`), `received`, `paid`, `missed` | What happened to a story email |
| `called` (+ `choice`) | A phone call happened (and what you said; −1 = nothing) |
| `objective` | An objective is done |
| `ended` | The story has reached an ending |
| `morale` | Your companions' average morale is at least this |
| `works` | That story character still works for you (Ruby: she hasn't quit or been let go) |
| `deadline` | The chapter's deadline is `n` hours away or less (0: it has passed; −24: it passed a day ago) |
| `exit` | You chose this way out at the Crossroads and it hasn't played out yet: your last day |

**Characters** have trust from −100 (enemy) to +100 (ally), shown in the Casebook; replies and
payments change it, and replies can require it (`if: { trust: 'calloway', atLeast: 15 }` only
offers that reply to a player Calloway trusts).

**Ruby** is both your first companion and a story character (`storyId` on her companion). Her trust
(starts at 25) follows how you treat her (`COMPANION_TRUST` in `config/plot.ts`): each morning +2 if
her morale is 70 or more, −3 if it's 35 or less; a bonus (or a bank transfer at least as big) +5, a
raise +2, a lower cut −8, a night in a cell −5. Old saves find her as the companion named Ruby you
started with.

Story email fields:

| Field | Meaning |
|---|---|
| `when` | Arrives the first time this condition holds. Omit for follow-ups sent by an `email` effect |
| `replies` | Decision buttons (Gmail-style smart replies): the text you send, effects, and an optional `if` |
| `replyDays` | Optional deadline — when it passes, the last reply is chosen for you |
| `payment` | A payment request (payee, amount, days to pay) with `onPaid` / `onMissed` effects. Paying through the bank answers the email |
| `onArrive` | Effects applied the moment it lands |

Effects: cash, reputation, heat, demand/police/price multipliers, flags, trust, a Casebook
journal line, schedule another email, vandalise a venue (with a `why` for the card over the broken
glass), start a street scene (`scene`), publish a Herald article (`front`: it leads the paper for a day; `by`: whose byline; `art`:
which picture), a companion's `morale`, turn down a story order (`declineOrder`), withdraw a
payment request, start a beat in your wife's chat or Ruby's (`text`), play one of your thoughts (`think`), phone you (`call`), meet someone
(`meet` — they join the Relationships map), and the help favors give: a few days of `perk`
(police tip-off, guards, a cheap lease), `reopen` police-closed venues, `endMods` (end a
crackdown), `clients` (genuine clients get in touch at once). Effects with a `city` take a city id,
`'here'` for the city you're in, or nothing for Rustport.

**Presentation**: a new chapter opens with a full-screen title card (chapter number, title,
blurb, objectives); objectives toast as they complete or fail; an ending plays its closing sequence
(below). The **Casebook** app (a notes workspace) has the chapter, an objective checklist and the
story so far, everyone you've met with a trust meter, every decision, the chapter map, and the
gallery of endings.

**The story — "The Rousseau Inheritance".** Velma's little black book, and everyone in Rustport who
wants it: three chapters, the Crossroads and eighteen endings, written from
[STORY_RUSTPORT.md](STORY_RUSTPORT.md), which says where the game differs from the outline. The demo
third chapter it replaced (Lumen and the Countess) is in git, `0e45930`.

It follows the theme song, **“Welcome to Rustport”** (`src/music/`), as metaphor rather than plot:
each chapter is a part of the song and opens on one of its lines (`epigraph`, shown on the chapter
card and in the Casebook), and the writing — Velma's letters, thoughts, calls, endings — carries its
images. Velma is the song's voice: she had your name painted on the dockside sign before you said
yes, and signs off “Stay for the weather”.

| The song | In the story |
|---|---|
| Verse 1 — your name painted on steel; the cranes that know your plan; the tide that takes your hand | Chapter 1, *Your Name on Steel*: arriving, the sign, Ruby, the first night |
| Verse 2 — torn nets, who'll take the bait; the arrow that's flown; cheating death with a midnight laugh | Chapter 2, *Torn Nets*: Sorrel, Calloway and the Herald cast their nets; Calloway's arrow; surviving Sorrel's midnight at Pier Nine |
| Bridge — every broken thing here learns to keep time | The Crossroads (and the staff who keep time when treated well) |
| Pre-chorus 3 — death knocks twice, we let him wait; another borrowed night | Chapter 3, *Pier Nine*: Sorrel names a midnight, and knocks again if you let him wait. Two warning thoughts (“the first knock”, “the second knock”) before Busted; every ending's last night |
| Chorus — stay for the weather, stay for the trouble; lose your way here, you'll find me double | The double life: “two of me”, the second phone, the wife's codas |

1. *Your Name on Steel* (real) — you called Velma Rousseau, whom you've never met, for a loan, and she
   gave you the business instead, because Ruby put in a word for you. Answer her letter, serve your first client, get Velma's book from
   Ruby after that first night (her email) and go through it, deal with Sorrel's $1,500 (“this
   month's interest on Madame Rousseau's account”: pay or don't), optionally come to terms with
   Detective Calloway: go yourself, send Ruby or only talk on the phone (snub her or lawyer up and
   that objective fails). Ruby texts you too, and your wife wonders where your coat went. The chapter ends on the torn pages 41–48: found
   when Calloway asks for Velma's “notes”, or else on the evening of Day 4.
2. *Torn Nets* (real) — run two venues, reach 40 reputation, and find out what Velma owed Sorrel: $40,000, or
   the book. Become his partner, say there is no book, stall, or pay it all (a favor); don't pay even the
   interest, or talk to the police as his partner, and it's war, with a phone call from the pier. Calloway wants the book for her case,
   Nina finds out Velma never left by any ship or train, and Councilman Purdy offers $8,000 for his page. Optionally
   answer the Herald, and get pages 41–48 back from Ruby, who has to trust you first: a client signed “S.” offers
   $5,000 for her, and she says no. The chapter ends on the Herald's front page, *WHERE IS VELMA ROUSSEAU?*, on the
   morning of Day 16 at the earliest, once the other objectives are done.
3. *Pier Nine* (real) — the whole harbour knows you have the book. Sorrel names a day: Friday, midnight, at the
   pier, or else he'll discuss your street (if his sons or the Herald have seen your face, or his men found the card in
   your coat at Unit 4B) or Ruby. Until then
   everybody is very reasonable: Calloway offers her word by telephone (tell her you've read pages 41–48 and she
   has to keep it, and you find out who gave her Danny's name), Nina wants to print all of it, Purdy has a vote
   for sale, and Velma rings from a payphone at Ferry Point, where she's been the whole time, wanting $15,000
   for a boat. Never found out who gave Calloway Danny's name? Then Velma spends her second dime on telling you
   herself. What you answer Ruby when she asks about Velma is up to you. On Thursday
   evening everybody has been heard, and the Crossroads opens: who gets the book.

**Deadlines.** A chapter can run up to a midnight (`Chapter.deadline`: the first Friday at least so many hours in).
`{ deadline: n }` holds once `n` hours or fewer are left (0: it has passed; a negative `n`, that long ago), and `{friday}` in an email names its day.
Let Pier Nine's go by without choosing and Sorrel's men come for your windows; that way out is shut. That was his second
knock. There is no third: still holding the book when Sunday is over, you get *The Harbor* anyway (a fate rule).

**The last day.** Between choosing a way out and seeing it play out, the people it hurts get a word in (`{ exit: id }`):
Sorrel rings when you've ordered Calloway's car, Calloway when it's Nina's front page, Ruby when you sell up or take
pages 41–48 to the pier, your wife on the day you mean to tell her everything.

**Emails that remember.** An email's `body` can be a list of paragraphs, some with an `if`: the same letter reads
differently depending on what you did. It's settled once, when the letter is sent.

**Story orders** (`config/orders.ts`, `sim/orders.ts`) are booking requests the story sends to your Messages. They
look like any client's and are answered the same way, but they ask for one person by name, for a place that
isn't yours (the card's *Where* row; no room needed), can't be asked for ID or a deposit, and the front desk and
auto-assign leave them to you. Each comes once, and accepting, declining or ignoring it has effects. So far there's
one: `that-client`.

The last chapter ends at the **Crossroads** (below). After an ending the business keeps running
as a sandbox — unless the ending is `final` (jail, the harbour, walking away…): then the game is over
and saved that way, so only a new game is left.

## Endings (`config/endings.ts`, `sim/plot.ts`, `ui/ending.ts`, `ui/crossroads.ts`)

Eighteen endings in five families (**routes**): double life, empire, informant, legacy and
noir fate. Decided 2026-12-03: gameplay opens the ways out and the player chooses among them;
prison can be shown, death is only hinted at; the wife gets a coda in every ending.

- **The Crossroads.** The last chapter's `next` rule is `{ crossroads: true }`. Every way out
  (`CROSSROADS`) whose `earned` condition holds is offered. Most are somebody who wants the book
  (Sorrel, Calloway, Nina, Ruby, yourself, the sink at Unit 4B); the others depend on your cash and
  venues, your staff's morale, a promise. The player picks one (two clicks); it plays out
  at the first dusk at least 12 game hours later, or at the chapter's deadline (`at: 'deadline'`:
  the pier, Friday at midnight), and the way out's ordered `endings` rules decide
  how (sell up while she suspects nothing → *Clean Hands*; while she does → *The Second Phone*).
- **Variants.** An ending can have `variants`, the first whose `if` holds (kept in the save): the same
  ending with other words, another front page or screen, other fates. Give Calloway the book when she
  has never seen you, and it's Ruby who takes the fall.
- **Who has seen your face** (`FACES`) is the last line of every ending. It starts at two. Keep it at
  two and the King of Rustport's front page has an empty frame: “Nobody can describe him.”
- **Fates** (`FATE_RULES`) can end the story in any chapter, even on your last day: *Busted* (four
  busts and heat 90+), *The Harbor* (you went to Sorrel's midnight meeting — a phone call — or let
  Sunday go by after his second knock), *Fall
  Guy* (a deal with a detective who never trusted you, then the heat). Never on a silent load.
- **Walk Away** is always open from Start › Power. **Bankrupt** is the blue screen, recorded in the
  gallery.
- **The closing sequence** (same for every ending): the desktop falls away and the camera drifts
  over the city at dusk (or midnight, `hour`) to *The King of Rustport* (the ending unlocks it) with the ending's title
  and last thoughts; the laptop's own end (`screen`: shutdown with apps refusing to close, secure
  wipe, files copied to someone, account taken over, police lock screen, jail intake form, a phone
  ringing unanswered, factory reset, a typed letter); the Herald's front page with a halftone
  photo of the city; where everyone you met ended up, laid out round you like the Relationships map
  (`fates`, else `DEFAULT_FATES`; the wife's coda by suspicion, `WIFE_CODA`); and the gallery.
- **Gallery.** Endings reached are kept on the computer (localStorage), across saves; locked ones
  show a hint. The Casebook's Endings page has the same, with *Watch again*.

## Phone calls (`config/calls.ts`, `sim/calls.ts`, `ui/calls.ts`)

Someone in the story calls: it rings (Answer / Decline, unless `mustAnswer`; it rings out after
14 s), their lines play as subtitles under their name, then 2–3 options appear with a 10-second
timer (keys 1–3). Saying nothing is an answer (`silence`); declining or missing it is `missed`.
The clock stands still during a call, and an ending reached mid-call waits for the call to end.
A call starts once per save, on its `when` condition or a `call` effect; `{ called, choice }` reads
the answer. So far: your wife at dinner time, Calloway about the coffee, Sorrel's “understanding”, her
courtesy call when heat is high, Sorrel's invitation to the pier, and in Chapter 3 Calloway's deal,
Velma from a payphone and Sorrel about a voice his son can't place.

Mail is split into Primary (story, staff), Updates (bank alerts, Hirewire digests) and
Promotions (junk). Only Primary mail and bank alerts raise a toast.

## Soundtrack — the Encore app (`config/music.ts`, `ui/music.ts`, `ui/apps/music.ts`)

Encore is a music-streaming app that plays the game's soundtrack (audio files in `src/music/`).
You start with one song; the others unlock as the story moves on, which makes the soundtrack a
small reward for progress.

| Song | Unlocks |
|---|---|
| Welcome to Rustport | From the start |
| Perfectly Legal | Chapter 1 done (Chapter 2 begins) |
| The King of Rustport | Chapter 2 done (Rustport is yours, Chapter 3 begins) |

- `unlock` takes the same conditions as the story (`Cond`, see above), checked whenever the plot
  ticks (hourly and after decisions and payments), including after an ending. Unlocks are
  permanent and saved with the game (`state.tracks`); a new game starts over. Old saves catch up
  silently on load.
- An unlock raises a toast that plays the song, tags it **New** in Encore, and puts a dot on
  Encore's icon until it has been played. Locked songs show their `hint` instead of a title.
- Playback is independent of the game: it continues while paused, when the window is closed or
  minimised, and across loads (it stops only if the loaded save hasn't unlocked that song).
  Quick settings shows a media card while a song is loaded; keyboard media keys work.
- Volume, mute and repeat (all / one / off) are device settings in `localStorage`, not the save.
- To add a song: put the file in `src/music/` and add an entry to `TRACKS`. `npm run test:music`
  checks that every listed file exists.

## Home — the chat with your wife (`config/home.ts`, `sim/home.ts`)

A sub-plot on the phone. **Wife ❤️** is always pinned first in Messages. She texts while she's
awake (07:00–23:00) about home and her day, and she believes you still work at a tech company
(Nimbus Labs). Some beats belong to the main story (the coat, the man at the daycare gate, the girl on
the bench); a sub-plot of her own is still to be written.

- **Beats** are the story: each starts once, the first time its `when` condition holds while she's
  awake (beats without `when` are follow-ups, started by a `text` effect). She types each message
  (1–4 game minutes per bubble); a question shows your possible answers as keyboard suggestions.
  No answer within the deadline (3 hours by default) triggers the beat's `noReply` branch.
- **Small talk** fills the gaps: about 9% a waking hour, at least 3 hours after her last
  conversation, without repeating recent lines.
- **One conversation at a time:** nothing new starts while she's typing or waiting for an answer;
  story beats wait 45 minutes after the last conversation.
- **Shared with the main story:** beats use the same conditions and effects as story emails, so
  either plot can react to the other — e.g. a raid (`{ busts: 1 }`), hiring a driver
  (`{ hired: 'driver' }`), money (`{ cash }`), or a story email's `text` effect starting a beat.
  New for both: `{ texted }`, `{ answered, choice }` (−1 = no answer), and story variables
  (`{ kind: 'var' }` effect, `{ var, atLeast, below }` condition). The story keeps `suspicion`
  (how much she doubts your cover story); nothing shows it on screen yet.
- Reading her chat stops the clock like a client conversation (except while she's typing).
  Her texts raise a banner on the phone, or a toast when the phone is hidden, and count in the
  phone's badge. They never appear in the Event Viewer — it's your private phone.
- Checked by `npm run test:home`.

### Ruby's chat (`config/ruby.ts`, `sim/chats.ts`)

Ruby has a chat of her own, pinned next to your wife's once she has written: **R.** at first, then
**R. Plumbing 🔧**, the cover name she gives you. Same engine as your wife's chat (`sim/home.ts` runs
both; her thread is `state.chats.ruby`), with these differences:

- She's up from 11:00 to 05:00, never texts while she's with a client or in a cell, and waits 6 hours
  for an answer (or a beat's own `replyHours`). No small talk and no money: every conversation is written.
- If she quits or is let go, the thread stays but nothing more arrives.
- Beat ids are shared by both chats, so `{ texted }`, `{ answered }` and the `text` effect work for
  her without saying whose beat it is. To add someone else: a config like `config/ruby.ts`, their id
  in `ChatId` and `CHAT_IDS`, and their name and colour in `ui/apps/phone.ts`.

**Who has seen your face.** A hidden side line: only Ruby and your wife know what you look like. When
someone wants to meet you, going yourself earns the most trust but sets `seen-<who>` for good;
sending Ruby costs some of hers; the phone earns the least. The game never points this out (no
objective, no meter). Calloway's coffee, Sorrel's dinner, Nina's interview and Purdy's office use it (docs/STORY_RUSTPORT.md, section 1b).

## The family's money (`config/family.ts`, `sim/family.ts`)

Why the money can't all go into the business. You lost the job at Nimbus Labs three months before
Day 1 and she doesn't know: every week you move money from the docks into the joint account and call
it a paycheck. She's often ill (never named) and your son Theo (2, a placeholder name) goes to
Little Anchors Daycare; home is 14 Gull Lane on Harbor Hill. Money sent home keeps the family
going, and it can also give you away: send too little and home falls apart; send too much and she
asks where it's coming from.

- **The week.** Every Friday at 10:00 (the first one on Day 1 in the evening, $550 — her mother paid
  for the groceries) she asks in the chat for the household money: $1,100 in the joint account.
  Her suggestions: **Send $1,100** (it moves from the business account at once — not if the
  account can't cover it), **Half ($550)**, or **Payroll's late** (suspicion +2). Or send it any
  time from Liberty Crest (Pay & Transfer › Household › Joint checking); her open asks also show
  in the bank's payment requests. If the money is already there when she'd ask, she just thanks
  you. Three days later what's there counts: below 85% is a short week (her health −3, “Joint came
  up short”); two short weeks in a row and she takes Theo out of daycare (daily strain on her
  until a full week brings him back). More than $600 beyond everything she asked that week and she
  notices: “way more than usual”, then every other week “Nimbus has never paid like this”, and at
  $8,000 beyond in all she asks straight out where the money comes from — after that she stops
  asking, and suspicion keeps climbing quietly (“She's stopped asking. That's worse.”). A week
  with more than enough helps her (+3).
- **Extras.** Some Wednesdays at noon (60%) something comes up: her refill ($90, or $640
  uninsured), Theo's ear infection, new shoes, the water heater ($1,150, once), her sister's
  wedding gift, the specialist (when she's not doing well), and in chapter 3 a trial at Lumen
  General ($12,000 / $26,000 uninsured — her health and its ceiling rise a lot). Four days to
  pay; unpaid, she goes without.
- **Bills, by Vmail** (label **Bills**). A 28-day month: mortgage $2,100 (Harbor Hill Savings &
  Loan, due day 12), health insurance $1,150 (the Nimbus Labs continuation plan — addressed to a
  “former employee”, the secret in plain sight, due day 18), car loan $450 (Rustport Auto Credit,
  day 23), power $350 (Rustport Power & Light, day 27). The statement arrives three days before,
  at 09:00; pay it like any payment request (the billers are payees under **Household**). A
  missed payment brings notices, each due a week later, with fees; ignore those and:
  the insurance **lapses** (the pharmacy turns her away — the cover story cracks; reinstating
  costs a second premium, offered again every month), the car is **repossessed** (redeem it
  within 10 days or it's sold), the power is **cut off** (reconnection fee). The mortgage has no
  way back: statement, past-due notice, Notice of Default (also posted to the house — she opens
  it), then foreclosure: the ending **The House on Harbor Hill** (a fate rule, any chapter).
- **Her health** (hidden story variable `health`, 0–100, starts at 62, ceiling 80 — 92 after the
  trial). Every morning +1.5, minus what's missing at home: Theo home −2, no power −2, no car −1,
  no insurance −2, your suspicion ≥ 50 −1. Below 45 a bad day can end at St. Brigid's (half the
  mornings, at most every 5 days): the first time she phones you from the hospital, later she
  texts; a hospital bill follows two days later ($1,800, or $6,500 uninsured), and unpaid it goes
  to collections (a debt collector calls the house). It shows only in her texts (some small talk
  depends on it), your thoughts and the ending codas — she never dies; at worst, it's hinted.
- **In the story:** condition `{ family: 'behind' | 'uninsured' | 'kidHome' | 'carGone' |
  'powerOff' | 'foreclosed' }`, effect `{ kind: 'sendHome', share? }`. Selling up at the
  Crossroads only ends clean if she suspects little *and* you're not behind on the bills. Theo is
  on the Relationships map (from her first payday text), with a fate in every ending; her coda
  also reflects her health.
- Ledger: everything sent home or paid to a biller is booked as **Household**.
- Balance (`npm run simulate`, 20 seeds, 30 days, a sensible scripted player): with the family,
  bankruptcies stay at the base game's rate (2 of 20) and day-30 cash drops from about $24k to
  $18k. At $1,400 a week, a quarter of runs went bankrupt.

## Relationships — the map of your story's people (`config/relationships.ts`, `sim/relations.ts`, `ui/apps/relations.ts`)

A graph view of everyone the story is about (never companions, staff or clients, except Ruby, who is
also a story character): you in the
middle, the people you've met on a ring around you, each at a fixed spot so the map fills in as the
story goes.

- **Meeting people:** someone joins the map the first time you deal with them — their first story
  email arrives (sender id = contact id), your wife's first text lands, a `meet` effect names them,
  or their own `met` condition holds. Conditions can ask `{ met: id }`. Every story character is a
  contact automatically; `CONTACTS` adds people who aren't (your wife) and sets map positions.
- **Your line to someone** is coloured by their trust in you (ally → enemy; family is pink) and
  gets thicker the stronger it is. Its label is their current **bond** — what they are to you
  ("Creditor", "Business partner", "Married") — the first of their bonds whose condition holds,
  followed by the trust tier.
- **Ties** are dashed arrows between two other people ("Velma → owed money to → Sorrel"), shown
  once you know both and the tie's condition holds; their colour says how they get on.
- **Profile:** click someone for their role, trust meter, when you met, their connections, and your
  history together (every story email with what you answered or paid; your wife's chat and Ruby's).
- **Faces:** everyone is drawn as initials until you know what they look like. Ruby is the first with a
  portrait (`ui/portraits.ts`, 256×256 webp).
- **News:** a toast when you meet someone or learn a connection, "New" marks on the map, and a dot
  on the app icon until you've looked. Old saves catch up quietly from the mailbox and the chat.
- The Casebook's People page lists the same people; the story map counts the map's labels as
  readers of the flags they use and checks every id.

### Favors (`config/favors.ts`, `sim/favors.ts`)

Trust is something you spend. Each story character offers a few favors, asked from their profile
on the map.

| Who | Favor | Costs | What it does |
|---|---|---|---|
| Velma | Ask for advice | free, once a day | Her email reads your situation (in the red, heat, an unpaid debt, the chapter's goal…) and says what she'd do |
| Calloway | Ask for a heads-up | trust −10 (−4 if you bargained over the book) | 3 days in Rustport: undercover officers who contact you are pointed out; a raid is announced a day ahead and called off if you lay low in time |
| Nina | Kill a story | IOU | Ends a police crackdown where you are, heat −12. She later asks you to be her source |
| Nina | A good write-up | trust −10 | Herald nightlife piece, reputation +6, 25% more clients for 3 days |
| Purdy | Reopen a closed venue | $2,000 | Police-closed venues in Rustport open again |
| Purdy | Fast-track a lease | IOU | The next Rustport lease within 3 days costs half; he asks for a $3,000 donation later |
| Sorrel | Borrow $10,000 | a loan | $12,500 back within 5 days, by wire; miss it and your windows pay for it |
| Sorrel | Pay off Velma's debt | $40,000 | The whole principal, any time after he's told you about it. The business is nobody's security after that; he still wants the book |
| Sorrel | Borrow some muscle | $1,500 | 3 days of his men at your Rustport doors: violent clients are thrown out. Heat +4 |
| Sorrel | Pay off what's left | $20,000 | Instead of the $40,000, once he has taken half of it off for telling him where Velma is |
| Calloway | Tell her what you've read | trust −5, once | Pages 41–48, if you didn't say so on the telephone: she has to keep her word after that (`secret`: the map doesn't show it before you can) |

- **When you can ask:** you've met them, the favor's `when` holds, their trust is at least
  `minTrust`, you don't owe them, it isn't on cooldown, and it would do something (a closed venue to
  reopen, an open venue for guests, the money to pay).
- **Costs:** trust, money, or an **IOU**. An IOU is called in by email (`FAVOR_MAILS`) after a
  delay; a loan's IOU is the payment in their answer. Doing what they ask raises their trust;
  refusing, ignoring or missing the payment costs a lot more. While you owe someone they won't do
  anything else for you.
- **Rivals:** everyone joined to that person by a hostile arrow you know about loses 5 trust, and
  the card warns you first. Helping Calloway cools Sorrel.
- **Their answer** lands in Vmail (label *Favor*) the moment you ask, and the help starts at once.
  The first favor you ask plays a thought.
- **On the map:** a gold star on someone who'd do you a favor now, an orange IOU tag on someone you
  owe, dots on the trust bar where each favor opens up. The overview lists warned raids (with a
  button to lay low), debts, help in effect and favors ready to ask.
- Favor emails can arrive more than once; once dealt with they're trimmed from a full mailbox
  first. The story map has a Favors lane and checks favors, their emails and payees.

## Your thoughts — subtitles (`config/thoughts.ts`, `sim/thoughts.ts`, `ui/subtitles.ts`)

The main character thinking to himself, shown one line at a time at the bottom of the screen,
above the taskbar. For the intro, reactions, and detail the story wouldn't otherwise give.

- **Triggers:** each thought plays once per save, the first time its `when` condition holds
  (checked every game minute) or when a `think` effect starts it — from a story email reply, a
  payment, a chapter's `onStart`, a wife beat… (optionally after `delayHours`). Code can also call
  `think(game, id)`, or `say(game, lines)` for one-off lines that aren't in config.
- **Timing:** real time, whatever the game speed. Each line stays up 2.6–8 s depending on its
  length (CJK characters count for more); thoughts that arrive together play one after another.
  While a dialog or the blue screen is up they wait, and the interrupted line starts again.
  They never stop the clock.
- **Old saves** skip every thought whose condition already holds when they're first loaded; a
  thought tied to a moment should say when that moment is over (`{ not: { served: 5 } }`) so it
  can't play late.
- **Settings › Accessibility › Captions:** on/off and size (small, medium, large), kept on the
  device with the language, not in the save.

## Closing report (`sim/report.ts`, `ui/cards.ts`)

At 06:00 a note pops up (styled like a Sticky Notes note: yellow for a profit, pink for a loss,
green for a record) and the clock stays stopped until **Next day ›** (or `Enter`). It shows
the day's net profit on rolling odometer digits, income and expenses counting up, the money by
category, clients served, new regulars, no-shows, missed messages, busts and incidents, the star
companion, rides to other venues, achievements (goals plus story objectives), each city's reputation and heat change,
the current chapter's progress and cash on hand — with a stamp and confetti on a best-ever day.
The business day runs 06:00 → 06:00, read from the bank's transaction log.

## Bank (`sim/bank.ts`, Liberty Crest app)

Every money movement is recorded as a transaction (date, description, category, amount,
balance after); the spreadsheet keeps its daily P&L. A red dot on the bank's icon marks
activity you haven't looked at. Transfers: to a companion (counts as a bonus: morale up to
+25), to staff (a tip, no effect), to story contacts (settles their payment requests), or to
**Household** — the joint account (fills what your wife is waiting for) and the household's
billers (pays their bills). Payment requests list her open asks and every open bill. No
overdraft on transfers.

## Open questions — rules to decide together

1. **Tone & terminology**: keep "companions" and fully abstract services, or go grittier? Art
   direction beyond the current neon low-poly look?
2. **After Rustport**: the main story is complete. Is Lumen City (the “C.” in Velma's book) a fourth
   chapter, or a story of its own?
3. **Screening depth**: more tell types (photos, chat back-and-forth, client history across
   platforms)? Time now stops while a conversation is open — should other apps pause it too?
   (Inquiry expiry was lengthened to 3–6 game hours after playtesting.)
4. **Worker agency**: should companions accept or refuse specific clients, set their own
   limits, sign contracts, have health and safety needs?
5. **Police & legal**: bribes, informants, court cases, a lawyer skill tree? Legal status per
   city (some cities licensed, some not)?
6. **Competition**: rival businesses, territory, price wars as a system rather than an event?
7. **Progression pacing**: target session length, and how many days per city unlock?
8. **Ads**: budget sliders, ad copy/photo quality, platform bans and account suspensions?
9. **More content**: cities, venue types, staff roles (manager, bodyguard), events. Drivers
   could do more: accidents, traffic stops during police sweeps, cars as an upgrade, driving
   clients to the companion instead (outcalls);
   more news stories (and should players be able to *cause* news — e.g. PR stunts, leaks?).
10. **Platforms**: web first — later desktop (Electron/Tauri) or mobile? Monetisation and
    age-gating requirements for wherever it ships.
11. **The Home sub-plot**: what's her story, and how does it meet the main one? What happens when
    her suspicion runs high — does she find out, and can that end the game? Should the player be
    able to text her first (an excuse before she asks), and should home life cost anything
    (time at home, gifts, missed dinners hurting morale)?
