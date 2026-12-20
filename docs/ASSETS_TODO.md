# Assets to-do

Assets the game still needs, written so another model (or a sound designer) can pick a task up
with no other context. Tick items off as they land, and keep this list in step with the code: if a
cue is added to `src/config/sounds.ts`, add it here too.

## Sound effects: 106 sounds, 52 done (made in code), 54 to go

The sound system itself is finished (`src/audio/`). Every sound below is already played by the game
at the right moment; it is silent only because its file doesn't exist yet. **Adding a sound needs no
code change:** save the file in `src/sfx/` under the sound's name and it plays.

**The P1 sounds are made in code** (`src/audio/synth/`: `recipes.ts` says how each is built,
`catalog.ts` lists them). The game builds them in a background worker when the audio starts, so they
cost no download. They are good placeholders with the right timing, character and level, and a
real recording can replace any of them: a file in `src/sfx/` always wins over a sound made in code.
Sounds that would most benefit from a recording: `os.boot`, `story.chapter` (real horns and a real
upright bass), `amb.day`, `amb.night`, `amb.harbor` and `city.door`.

### The game, for context

*Velvet Empire* is a single-player management sim that runs in the browser. You run a discreet
companionship business across four cities from **VelvetOS**, a parody desktop operating system: the
apps, taskbar, notifications and dialogs look like a modern OS, and the wallpaper is a live
low-poly 3D city. The cities are drawn like 1980s *city pop* illustration: white and pastel hotels,
palms, neon, deep blue sky, the sea at sunset. The story on top is **noir**: the title screen is a
dark study at dusk with red neon through the blinds and a cigarette smoking in the ashtray, the
chapters open on title cards, police stings and raids threaten the business, and your wife keeps
texting. The soundtrack is three songs in `src/music/`; listen to them before starting.

### Sound direction

- **Two families of sound.**
  1. **VelvetOS** (clicks, windows, panels, notifications): one coherent, designed set, like a
     premium operating system with a little velvet warmth. Soft, rounded, short, never shrill:
     felt, soft mallets, muted plucks, gentle low-pass. Same palette throughout. These play
     hundreds of times an hour, so they must never tire.
  2. **The noir world** (startup sound, chapter and ending stingers, the title screen, the morning
     report, achievements): warm and analogue, late-night jazz noir (muted trumpet, tenor sax,
     Rhodes, upright bass, brushed drums), with a touch of 80s city-pop colour (Rhodes chords,
     a hint of gated reverb) to tie it to the picture. `os.boot` is the game's sonic logo; ideally
     `story.chapter` and `story.ending` share its motif.
- **Things in the world** (stamps, paper, keys, cash register, doors, sirens, trains, the city):
  realistic foley, slightly stylised, dry.
- **Tone:** stylish, cool, a little wry. Never cartoonish, never horror. Bad news should have weight
  without sounding like an alarm; `alert.security` is the one real alarm.

### Technical spec

- **Format:** Ogg Vorbis (`.ogg`), 48 kHz (44.1 kHz is fine), quality about q5. The game also reads
  `.mp3 .wav .m4a .webm`, but use `.ogg`.
- **Channels:** as listed. Anything placed in the city is **mono** (the game pans it by where it is
  on screen); ambience beds and stingers are stereo.
- **Levels:** peaks no higher than −1 dBFS. Deliver every sound at a full, healthy level: the mix is
  balanced in code (`vol` in `src/config/sounds.ts`), not in the files. Keep loudness consistent
  within a family (for example the four `notify.*` sounds).
- **One-shots:** start at once (trim leading silence to under 5 ms), keep tails short and natural,
  and fade the last few milliseconds so nothing clicks.
- **Loops:** must loop seamlessly (no clicks, no fades at the ends). The game starts each loop at a
  random point and fades volumes itself. Avoid memorable events that give the loop away, or keep
  them rare in a long loop.
- **Size:** one-shots ideally under 100 KB, loops under 1.5 MB.
- **Variations:** where the list asks for them, name them `<id>-2.ogg`, `<id>-3.ogg`… (for example
  `ui.click.ogg`, `ui.click-2.ogg`, `ui.click-3.ogg`). Same length, loudness and character,
  different detail. The game picks one at random, never the same twice in a row, and adds its own
  slight random pitch to some cues (`pitch` in the config).
- **Lengths** in the list are targets, not hard limits.

### Licensing

Every file must be original (made for this game: synthesised, recorded, or composed) or come from a
source that allows commercial use in a game (CC0, public domain, or a royalty-free licence that
covers it). List the source and licence of every file that isn't made from scratch in
`src/sfx/CREDITS.md` (create it). Nothing taken from other games, films or real operating systems:
VelvetOS is a parody, so its sounds must be its own (no Windows, macOS or iPhone sounds, and no
recognisable trademark tones).

### How to deliver and check

1. Read `src/config/sounds.ts` (each cue's channel, `vol`, `pitch`, `gap`, `loop` and `brief`) and
   `src/sfx/README.md`.
2. Save the files in `src/sfx/`, named exactly after the cue. Never rename a cue. A file whose name
   matches no cue is ignored, with a warning in the browser console.
3. Run `npm run dev` and open the game. **Settings › Sound › Developer** counts the cues that have a
   file ("N of 97 sounds have an audio file"). Turn on **Sound monitor** to see cues as they fire:
   `▶` played a file, `·` still has no file.
4. To hear one sound on demand: click the page once (browsers need it), then run
   `sound.play('phone.message')` in the dev console. To find where a sound plays, search the code
   for `sound.play('<id>'` or `sound.loop('<id>'`.
5. Balance by changing `vol` in `src/config/sounds.ts`, not by re-exporting files, unless a file is
   clearly off.
6. `npm run build` must pass. Per the project's `CLAUDE.md`: don't add test files or test scripts.
7. Tick the item here, and update the count in the heading.

### Priorities

- **P1 (43 sounds):** heard constantly, or they define the game's identity. Make these first, as one
  batch, so the families match.
- **P2 (48):** story beats, your actions, less frequent events.
- **P3 (13):** rare or subtle.

117 files in all, counting variations.

### The list

Each line: priority · file (and how many variations) · target length · mono or stereo · mixer
channel — what it should sound like (the `brief` from `src/config/sounds.ts`). *Notes in italics.*

### Interface (9)

- [x] **P1** *(made in code)* `ui.click.ogg` + 2 variations · 20–60 ms · mono · `ui` — Default button press: a soft, dry trackpad click. Neutral, never musical — it plays a lot.
- [x] **P1** *(made in code)* `ui.tab.ogg` + 1 variation · 40–80 ms · mono · `ui` — Switching a tab or page inside an app: lighter than ui.click, slightly papery.
- [x] **P1** *(made in code)* `ui.select.ogg` + 1 variation · 20–50 ms · mono · `ui` — Selecting an item (desktop icon, list row, a booking, a person on the map): a tiny soft tick.
- [x] **P1** *(made in code)* `ui.toggle.on.ogg` · 80–150 ms · mono · `ui` — A switch or Quick settings tile turning on: short rising two-step click.
- [x] **P1** *(made in code)* `ui.toggle.off.ogg` · 80–150 ms · mono · `ui` — A switch turning off: the falling answer to ui.toggle.on.
- [ ] **P2** `ui.confirm.ogg` · 150–250 ms · mono · `ui` — “Click again to confirm”: a short questioning two-note blip.
- [x] **P1** *(made in code)* `ui.error.ogg` · 150–300 ms · mono · `ui` — An action that didn’t work: a muted, dull thunk. Disappointing, not alarming.
- [ ] **P2** `ui.type.ogg` + 3 variations · 20–50 ms · mono · `ui` — A key pressed in a text field: one soft laptop key. *Plays on every key in a text field.*
- [ ] **P3** `ui.slider.ogg` · 15–40 ms · mono · `ui` — A slider moving a notch (game speed, volume): a tiny detent tick.

### VelvetOS (21)

- [x] **P1** *(made in code)* `os.boot.ogg` · 2–3 s · stereo · `ui` — VelvetOS startup, as the desktop appears after the boot screen: a warm 2–3 s chime with a noir colour (muted trumpet or Rhodes over a soft pad). The game’s sonic logo. *Plays as the boot screen fades into the desktop after the title screen. The most important sound in the game: it sets the tone.*
- [ ] **P2** `os.signout.ogg` · 1–1.5 s · stereo · `ui` — Signing out to the title screen: the startup chime’s falling answer, about 1.5 s. *The page reloads when it ends (cut off at 1.6 s).*
- [ ] **P2** `os.load.ogg` · 0.6–1 s · mono · `ui` — A save loaded, or a new game started, from inside the game: a short tape-rewind whirr into a click.
- [ ] **P2** `os.save.ogg` · 0.3–0.6 s · mono · `ui` — Game saved: a small reassuring click-chime.
- [x] **P1** *(made in code)* `os.start.open.ogg` · 150–300 ms · mono · `ui` — The Start menu sliding up: a soft airy swish.
- [x] **P1** *(made in code)* `os.start.close.ogg` · 100–250 ms · mono · `ui` — The Start menu closing: a shorter, falling swish.
- [x] **P1** *(made in code)* `os.flyout.open.ogg` · 120–250 ms · mono · `ui` — A panel sliding out (Quick settings, Widgets, Notifications, Task view, help pane): a light swish.
- [x] **P1** *(made in code)* `os.flyout.close.ogg` · 100–200 ms · mono · `ui` — A panel tucking away.
- [x] **P1** *(made in code)* `os.window.open.ogg` · 150–250 ms · mono · `ui` — A window opening: a quick soft whoosh-pop.
- [x] **P1** *(made in code)* `os.window.close.ogg` · 100–200 ms · mono · `ui` — A window closing: shorter and falling.
- [ ] **P2** `os.window.min.ogg` · 150–250 ms · mono · `ui` — Minimising into the taskbar: a downward swish.
- [ ] **P2** `os.window.restore.ogg` · 150–250 ms · mono · `ui` — Coming back from the taskbar: an upward swish.
- [ ] **P2** `os.window.max.ogg` · 150–250 ms · mono · `ui` — Maximise or restore down: a soft expanding swish.
- [ ] **P3** `os.window.snap.ogg` · 80–150 ms · mono · `ui` — A dragged window snapping to half or full screen: a solid little clunk.
- [x] **P1** *(made in code)* `os.dialog.ogg` · 0.4–0.8 s · mono · `ui` — A dialog asking for attention: a gentle system “bong”.
- [ ] **P2** `os.desktop.ogg` · 0.8–1.2 s · stereo · `ui` — Switching city (Task view desktops): a longer whoosh with a faint wash of a different city.
- [ ] **P2** `os.pause.ogg` · 0.2–0.4 s · mono · `ui` — Time paused: a soft tape-stop thunk.
- [ ] **P2** `os.resume.ogg` · 0.2–0.4 s · mono · `ui` — Time running again: a soft tape-start.
- [ ] **P2** `os.speed.ogg` · 60–120 ms · mono · `ui` — Game speed changed: a clock ratchet tick (pitched up for faster speeds by the code). *The game plays it faster for higher speeds, so keep it pitch-neutral.*
- [ ] **P3** `os.highlight.ogg` · 0.4–0.8 s · mono · `ui` — Help’s “Show me” outlining part of an app: a soft shimmer.
- [ ] **P2** `os.bsod.ogg` · 0.5–1 s · mono · `ui` — The blue screen (bankruptcy): a hard digital buzz cut straight to silence. Everything else goes quiet with it. *Everything else is muted while it plays: end on a hard cut, not a fade.*

### Your actions (22)

- [ ] **P2** `biz.lease.ogg` · 0.6–1 s · mono · `ui` — A venue leased: a key ring jingle and a pen signature.
- [ ] **P3** `biz.giveup.ogg` · 0.6–1 s · mono · `ui` — A lease given up: a shutter rolling down.
- [ ] **P3** `biz.decor.ogg` · 0.6–1 s · mono · `ui` — Redecorated: a few quick hammer taps and a sparkle.
- [ ] **P3** `biz.clean.ogg` · 0.5–0.9 s · mono · `ui` — Deep clean: a spray bottle and a squeaky wipe.
- [ ] **P2** `biz.hire.ogg` + 1 variation · 0.4–0.8 s · mono · `ui` — Someone hired: a firm pen signature on paper.
- [ ] **P2** `biz.fire.ogg` · 0.4–0.7 s · mono · `ui` — Someone let go: a door closing firmly.
- [ ] **P2** `biz.bonus.ogg` · 0.5–0.9 s · mono · `ui` — A bonus paid: a few banknotes counted out.
- [ ] **P3** `biz.refresh.ogg` · 0.4–0.7 s · mono · `ui` — New candidates: a stack of résumés shuffled.
- [ ] **P2** `biz.ad.ogg` · 0.5–0.9 s · mono · `ui` — An ad campaign started: a printing-press thump and a short megaphone blip.
- [ ] **P2** `biz.laylow.ogg` · 0.6–1 s · mono · `ui` — Laying low: blinds drawn shut and the neon clicking off.
- [ ] **P3** `biz.lawyer.ogg` · 0.3–0.6 s · mono · `ui` — A lawyer on retainer: a leather briefcase latch snapping shut.
- [ ] **P2** `biz.expand.ogg` · ~2 s · stereo · `ui` — Expanding into a new city: a big, satisfying moment — keys, a car door, a swell of a new city (2 s). *Plays together with os.desktop (the view moves to the new city).*
- [x] **P1** *(made in code)* `phone.send.ogg` · 0.2–0.4 s · mono · `ui` — Your message going out (asking for ID or a deposit, replying to your wife): an outgoing-message whoosh.
- [x] **P1** *(made in code)* `phone.accept.ogg` · 0.4–0.7 s · mono · `ui` — A booking accepted: a rubber stamp “ka-chunk” and a tiny confirming chime.
- [x] **P1** *(made in code)* `phone.pickup.ogg` · 0.2–0.3 s · mono · `ui` — Answering a call: a soft click and the line opening (a hint of room tone).
- [x] **P1** *(made in code)* `phone.hangup.ogg` · 0.3–0.45 s · mono · `ui` — A call ending: two soft falling tones and the line going quiet.
- [ ] **P2** `phone.decline.ogg` · 0.3–0.6 s · mono · `ui` — An inquiry declined: the conversation shredded — a quick paper shred.
- [ ] **P2** `mail.send.ogg` · 0.3–0.5 s · mono · `ui` — A mail reply sent: a paper whoosh.
- [ ] **P2** `bank.sent.ogg` · 0.6–1 s · mono · `ui` — A bank transfer made: a cash drawer sliding shut and a receipt printing.
- [ ] **P2** `news.page.ogg` + 1 variation · 0.3–0.6 s · mono · `ui` — Opening a Herald article: a newspaper page turned.
- [ ] **P2** `map.open.ogg` · 0.6–0.8 s · stereo · `ui` — The paper City plan unfolding as the camera lifts off: a big paper sheet rustle (0.7 s).
- [ ] **P2** `map.close.ogg` · 0.5–0.8 s · stereo · `ui` — The City plan folding away as the camera drops back to the streets.

### Notifications and story (27)

- [x] **P1** *(made in code)* `notify.info.ogg` · 0.3–0.6 s · mono · `alerts` — A plain notification toast: a soft, clear “pling”. *The four notify sounds are one family: the same instrument, different shapes.*
- [x] **P1** *(made in code)* `notify.good.ogg` · 0.3–0.6 s · mono · `alerts` — A good-news toast: the notification sound, brighter and rising.
- [x] **P1** *(made in code)* `notify.warn.ogg` · 0.4–0.7 s · mono · `alerts` — A warning toast: the notification sound with a questioning second note.
- [x] **P1** *(made in code)* `notify.bad.ogg` · 0.4–0.8 s · mono · `alerts` — A bad-news toast: lower, minor, with weight. Not an alarm.
- [ ] **P2** `notify.achievement.ogg` · 0.8–1.2 s · stereo · `alerts` — Achievement unlocked: a bright three-note flourish. Satisfying.
- [x] **P1** *(made in code)* `phone.message.ogg` · 0.4–0.8 s · mono · `alerts` — A client texting while the phone is away: a short buzz and a ding. The most frequent alert, so it must not tire. *One file, not variations: players learn to recognise it.*
- [x] **P1** *(made in code)* `phone.banner.ogg` · 0.1–0.3 s · mono · `alerts` — A message arriving while the phone is open: a soft in-app pop, no buzz.
- [x] **P1** *(made in code)* `phone.wife.ogg` · 0.8–1.5 s · mono · `alerts` — A text from your wife: her own tone — personal, warmer, a little guilt-inducing. Instantly told apart from clients.
- [x] **P1** *(made in code)* `phone.ring.ogg` · loop 2–3 s · stereo · `alerts` — Someone phoning you: the phone’s ringtone, a short glassy figure repeating with a pause. Loop; stops when you answer.
- [x] **P1** *(made in code)* `mail.new.ogg` · 0.4–0.8 s · mono · `alerts` — New mail: a soft envelope swish and a low chime.
- [ ] **P2** `news.breaking.ogg` · 1–1.5 s · mono · `alerts` — Breaking news (bad for business): a short urgent teletype burst, about 1.5 s.
- [ ] **P2** `news.new.ogg` · 0.4–0.8 s · mono · `alerts` — News that changes things (good or mixed): a newspaper slapped onto a doorstep.
- [ ] **P2** `music.unlock.ogg` · ~1 s · stereo · `alerts` — A new song unlocked: vinyl crackle and a needle drop (1 s).
- [ ] **P2** `story.contact.ogg` · 0.3–0.6 s · mono · `alerts` — A new contact on the Relationships map: a photo pinned to a corkboard.
- [ ] **P2** `story.tie.ogg` · 0.3–0.6 s · mono · `alerts` — A new connection between two people: red string pulled tight between pins — a short taut “thwip”.
- [ ] **P2** `story.done.ogg` · 0.6–1 s · mono · `alerts` — An objective completed: a pen tick on paper and a soft positive note.
- [ ] **P2** `story.failed.ogg` · 0.6–1 s · mono · `alerts` — An objective failed: a pen scratching it out, and a low minor note.
- [ ] **P2** `story.choice.ogg` · 0.3–0.6 s · mono · `alerts` — A decision made in a story dialog: a heavy rubber stamp.
- [x] **P1** *(made in code)* `story.chapter.ogg` · 3–4 s · stereo · `alerts` — A chapter title card: the game’s noir stinger — brass or sax over brushed drums, 3–4 s. *Plays over a full-screen chapter title card. Should share its mood with the soundtrack in src/music/.*
- [ ] **P2** `story.ending.ogg` · 6–8 s · stereo · `alerts` — An ending card: a longer final stinger, 6–8 s, that resolves.
- [ ] **P3** `story.thought.ogg` + 1 variation · 0.3–0.6 s · mono · `alerts` — A thought appearing as a caption: barely there — a breath, or a lighter’s flick far away.
- [x] **P1** *(made in code)* `report.open.ogg` · 0.6–1 s · mono · `alerts` — The 06:00 closing report: paper sliding across a desk, a faint early-morning bell. *Every in-game morning at 06:00: heard often, keep it gentle.*
- [x] **P1** *(made in code)* `report.reels.ogg` · ~1.5 s · mono · `alerts` — The report’s odometer reels spinning to the day’s total: a mechanical counter whirr, about 1.5 s. *The odometer spins for 1.5 s, then its digits stop one after another 110 ms apart; report.profit or report.loss lands right after.*
- [x] **P1** *(made in code)* `report.profit.ogg` · 0.5–1 s · mono · `alerts` — A day in profit landing on the reels: a cash register “ka-ching”.
- [x] **P1** *(made in code)* `report.loss.ogg` · 0.5–1 s · mono · `alerts` — A day at a loss landing: a dull register thunk and one coin dropping.
- [ ] **P2** `report.record.ogg` · 0.8–1.2 s · stereo · `alerts` — “Best day yet!” stamped on the report: a rubber stamp and a short cheer of brass. *Plays 0.35 s after report.profit.*
- [x] **P1** *(made in code)* `alert.security.ogg` · ~1.5 s · mono · `alerts` — A security threat report (police sting, raid, violent client): an urgent two-tone alarm, about 1.5 s, like a security app.

### The city (13)

- [x] **P1** *(made in code)* `city.payout.ogg` + 2 variations · 0.3–0.6 s · mono · `world` — A booking paying out: coins and notes bursting from a venue roof — a small coin jingle. *Placed in the city by the game (panned, quieter with distance): deliver dry and mono.*
- [x] **P1** *(made in code)* `city.payout.big.ogg` + 1 variation · 0.8–1.2 s · mono · `world` — A big payout ($1,000 or more): a fuller jingle with a register bell.
- [x] **P1** *(made in code)* `city.door.ogg` + 2 variations · 0.5–0.9 s · mono · `world` — A client reaching a venue’s door: two footsteps and a door buzzer, heard from the street.
- [x] **P2** *(made in code)* `city.siren.ogg` · loop 8–12 s · mono · `world` — Patrol cars on their way to a bust: an old motor-driven siren rising and falling, with the engines under it. It follows the first car. *The cars take 5–10 s to arrive; the loop fades out over 1.6 s as they pull up.*
- [x] **P2** *(made in code)* `city.glass.ogg` + 1 variation · 1.5–2 s · mono · `world` — A brick through a shop window at night: one crash, then the pieces landing on the pavement.
- [x] **P3** *(made in code)* `city.flash.ogg` + 2 variations · 0.3–0.5 s · mono · `world` — A press photographer’s flashbulb going off: a soft pop and a crackle. *Several photographers, one every few seconds.*
- [x] **P2** *(made in code)* `city.train.ogg` · loop 6–10 s · mono · `world` — A train passing: rails clatter and wheel squeal, loop. It follows the train. *Fades out over 1.5 s as the train leaves; in Rustport its volume follows the speed.*
- [x] **P2** *(made in code)* `city.steam.ogg` + 1 variation · 2.5–3 s · mono · `world` — Rustport’s steam train letting off steam as it stops or starts: a long soft hiss that sighs away.
- [x] **P2** *(made in code)* `city.chuff.ogg` + 3 variations · 0.3–0.5 s · mono · `world` — One heavy breath of the steam engine pulling away. *Played faster and faster as the train gathers speed.*
- [x] **P2** *(made in code)* `city.whistle.ogg` + 1 variation · 2–3.5 s · mono · `world` — The steam train’s whistle, coming in and leaving: a three-note chime, one long and one short, with the town’s echo.
- [x] **P2** *(made in code)* `city.station.ogg` · loop 30–60 s · mono · `world` — Union Station’s crowd: voices and footsteps under a big roof, a loudspeaker nobody understands, a bell. *Louder at rush hour.*
- [ ] **P3** `map.money.ogg` + 1 variation · 0.2–0.4 s · mono · `world` — Money on the paper City plan: a pencil tick and a faint coin.
- [x] **P3** *(made in code)* `map.police.ogg` · 1.5–2.5 s · mono · `world` — Police on the paper City plan: a far-off siren, muffled as if through paper.

### Ambience (7)

- [x] **P1** *(made in code)* `amb.day.ogg` · loop 30–60 s · stereo · `ambience` — Daytime city bed: traffic hum, distant horns, footsteps, a few birds. A seamless 30–60 s loop.
- [x] **P1** *(made in code)* `amb.night.ogg` · loop 30–60 s · stereo · `ambience` — Night city bed: thinner traffic, music leaking from bars, a dog, a far siren now and then. A seamless loop.
- [x] **P1** *(made in code)* `amb.harbor.ogg` · loop 30–60 s · stereo · `ambience` — Harbour layer (Rustport): water lapping, ropes creaking, gulls by day, a foghorn rarely. Loop. *Rustport, the starting city, has the harbour, so this is heard from the first minute.*
- [ ] **P3** `amb.beach.ogg` · loop 30–60 s · stereo · `ambience` — Beach layer (seaside cities): surf and onshore wind. Loop.
- [ ] **P2** `amb.high.ogg` · loop 20–40 s · stereo · `ambience` — High above the city (zoomed out, or on the paper map): wind, with the city reduced to a wash. Loop.
- [ ] **P2** `amb.tension.ogg` · loop 20–40 s · stereo · `ambience` — Heat close to a raid: a low pulsing drone that creeps in under everything. Loop. *No melody and no obvious rhythm that would clash with the music.*
- [x] **P1** *(made in code)* `amb.room.ogg` · loop 30–60 s · stereo · `ambience` — The title screen’s study at dusk: room tone, the city muffled through the window, the neon’s hum, a clock. Loop.

### Title screen (7)

- [x] **P1** *(made in code)* `title.hover.ogg` + 1 variation · 20–50 ms · mono · `ui` — Title menu item under the pointer or keys: a barely-there tick, like resting on a typewriter key.
- [x] **P1** *(made in code)* `title.select.ogg` · 0.2–0.4 s · mono · `ui` — Choosing a title menu item: a deeper, deliberate click.
- [ ] **P2** `title.back.ogg` · 0.15–0.3 s · mono · `ui` — Backing out of the title’s confirm box: a soft falling click.
- [x] **P1** *(made in code)* `title.dive.ogg` · ~2.8 s · stereo · `ui` — The camera pushing into the laptop: a rising whoosh as the room’s sound is sucked into the screen (2.8 s; a click hurries it). *A click hurries the camera (3× speed) but the sound plays on, so give it a tail that still works if the picture arrives early.*
- [ ] **P2** `title.car.ogg` · ~3.4 s · stereo · `ambience` — A car going by outside, muffled through the window, panning left to right over 3.4 s as its headlights sweep the room. *Put the left-to-right movement in the file itself.*
- [ ] **P2** `title.neon.ogg` · ~0.5 s · mono · `ambience` — The neon sign outside stuttering: an electrical buzz and crackle, 0.5 s.
- [ ] **P3** `title.laptop.ogg` · 0.3–0.6 s · mono · `ambience` — A notification on the laptop across the room: the VelvetOS notification, quiet and small. *Can be notify.info played small and roomy.*

