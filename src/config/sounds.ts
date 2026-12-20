/**
 * Every sound effect in the game, by name: the list the code plays from (audio/engine.ts).
 *
 * The code calls `sound.play('phone.message')` wherever something should make a noise. The cue
 * says which mixer channel it goes through, how loud it is and how often it may repeat. A cue
 * with no audio file yet is a placeholder: the call is in place and runs, but nothing is heard
 * (in development, Settings › Sound can play a short test tone for it, and the sound monitor
 * lists cues as they fire).
 *
 * To give a cue its sound: drop a file named after the cue into src/sfx/, e.g.
 * `src/sfx/phone.message.ogg`. Variations: `phone.message-2.ogg`, `phone.message-3.ogg`… (one is
 * picked at random each time, never the same twice in a row). Any of .ogg .mp3 .wav .m4a .webm.
 * Short sounds should be trimmed tight at the start; loops (`loop: true`) must loop seamlessly.
 *
 * `brief` is the note for whoever makes the sound. It's for developers, so it's never translated.
 */

/** Mixer channels. Each has its own volume in Settings › Sound (music is Encore's own volume). */
export type Bus = 'ui' | 'alerts' | 'world' | 'ambience';
export const BUSES: Bus[] = ['ui', 'alerts', 'world', 'ambience'];

export interface Cue {
  bus: Bus;
  /** What it should sound like. */
  brief: string;
  /** Loudness, 0–1 (default 1). Balance cues against each other here, not in the files. */
  vol?: number;
  /** Random detune per play, ± semitones (default 0), so repeated sounds don't feel canned. */
  pitch?: number;
  /** Milliseconds before the cue can play again; plays inside the gap are dropped (default 40). */
  gap?: number;
  /** How many copies can play at once (default 3). The oldest stops for a new one. */
  voices?: number;
  /** A continuous sound, started and stopped by the code (ambience, sirens, trains). */
  loop?: boolean;
}

export const CUES = {
  // ------------------------------------------------------------------ interface (ui)
  'ui.click': { bus: 'ui', brief: 'Default button press: a soft, dry trackpad click. Neutral, never musical — it plays a lot.', vol: 0.5, pitch: 1, gap: 30 },
  'ui.tab': { bus: 'ui', brief: 'Switching a tab or page inside an app: lighter than ui.click, slightly papery.', vol: 0.45, pitch: 1, gap: 40 },
  'ui.select': { bus: 'ui', brief: 'Selecting an item (desktop icon, list row, a booking, a person on the map): a tiny soft tick.', vol: 0.4, pitch: 1.5, gap: 40 },
  'ui.toggle.on': { bus: 'ui', brief: 'A switch or Quick settings tile turning on: short rising two-step click.', vol: 0.55 },
  'ui.toggle.off': { bus: 'ui', brief: 'A switch turning off: the falling answer to ui.toggle.on.', vol: 0.5 },
  'ui.confirm': { bus: 'ui', brief: '“Click again to confirm”: a short questioning two-note blip.', vol: 0.55 },
  'ui.error': { bus: 'ui', brief: 'An action that didn’t work: a muted, dull thunk. Disappointing, not alarming.', vol: 0.6, gap: 150 },
  'ui.type': { bus: 'ui', brief: 'A key pressed in a text field: one soft laptop key.', vol: 0.35, pitch: 2, gap: 30 },
  'ui.slider': { bus: 'ui', brief: 'A slider moving a notch (game speed, volume): a tiny detent tick.', vol: 0.4, gap: 70 },

  // ------------------------------------------------------------------ VelvetOS (ui)
  'os.boot': { bus: 'ui', brief: 'VelvetOS startup, as the desktop appears after the boot screen: a warm 2–3 s chime with a noir colour (muted trumpet or Rhodes over a soft pad). The game’s sonic logo.', vol: 0.8 },
  'os.signout': { bus: 'ui', brief: 'Signing out to the title screen: the startup chime’s falling answer, about 1.5 s.', vol: 0.75 },
  'os.load': { bus: 'ui', brief: 'A save loaded, or a new game started, from inside the game: a short tape-rewind whirr into a click.', vol: 0.6 },
  'os.save': { bus: 'ui', brief: 'Game saved: a small reassuring click-chime.', vol: 0.55 },
  'os.start.open': { bus: 'ui', brief: 'The Start menu sliding up: a soft airy swish.', vol: 0.5 },
  'os.start.close': { bus: 'ui', brief: 'The Start menu closing: a shorter, falling swish.', vol: 0.4 },
  'os.flyout.open': { bus: 'ui', brief: 'A panel sliding out (Quick settings, Widgets, Notifications, Task view, help pane): a light swish.', vol: 0.45 },
  'os.flyout.close': { bus: 'ui', brief: 'A panel tucking away.', vol: 0.35 },
  'os.window.open': { bus: 'ui', brief: 'A window opening: a quick soft whoosh-pop.', vol: 0.45, gap: 60 },
  'os.window.close': { bus: 'ui', brief: 'A window closing: shorter and falling.', vol: 0.4, gap: 60 },
  'os.window.min': { bus: 'ui', brief: 'Minimising into the taskbar: a downward swish.', vol: 0.4 },
  'os.window.restore': { bus: 'ui', brief: 'Coming back from the taskbar: an upward swish.', vol: 0.4 },
  'os.window.max': { bus: 'ui', brief: 'Maximise or restore down: a soft expanding swish.', vol: 0.4 },
  'os.window.snap': { bus: 'ui', brief: 'A dragged window snapping to half or full screen: a solid little clunk.', vol: 0.5 },
  'os.dialog': { bus: 'ui', brief: 'A dialog asking for attention: a gentle system “bong”.', vol: 0.6 },
  'os.desktop': { bus: 'ui', brief: 'Switching city (Task view desktops): a longer whoosh with a faint wash of a different city.', vol: 0.55 },
  'os.pause': { bus: 'ui', brief: 'Time paused: a soft tape-stop thunk.', vol: 0.5 },
  'os.resume': { bus: 'ui', brief: 'Time running again: a soft tape-start.', vol: 0.5 },
  'os.speed': { bus: 'ui', brief: 'Game speed changed: a clock ratchet tick (pitched up for faster speeds by the code).', vol: 0.45, gap: 60 },
  'os.highlight': { bus: 'ui', brief: 'Help’s “Show me” outlining part of an app: a soft shimmer.', vol: 0.45 },
  'os.bsod': { bus: 'ui', brief: 'The blue screen (bankruptcy): a hard digital buzz cut straight to silence. Everything else goes quiet with it.', vol: 0.8 },

  // ------------------------------------------------------------------ your actions (ui)
  'biz.lease': { bus: 'ui', brief: 'A venue leased: a key ring jingle and a pen signature.', vol: 0.7 },
  'biz.giveup': { bus: 'ui', brief: 'A lease given up: a shutter rolling down.', vol: 0.6 },
  'biz.decor': { bus: 'ui', brief: 'Redecorated: a few quick hammer taps and a sparkle.', vol: 0.6 },
  'biz.clean': { bus: 'ui', brief: 'Deep clean: a spray bottle and a squeaky wipe.', vol: 0.55 },
  'biz.hire': { bus: 'ui', brief: 'Someone hired: a firm pen signature on paper.', vol: 0.65 },
  'biz.fire': { bus: 'ui', brief: 'Someone let go: a door closing firmly.', vol: 0.6 },
  'biz.bonus': { bus: 'ui', brief: 'A bonus paid: a few banknotes counted out.', vol: 0.6 },
  'biz.refresh': { bus: 'ui', brief: 'New candidates: a stack of résumés shuffled.', vol: 0.5 },
  'biz.ad': { bus: 'ui', brief: 'An ad campaign started: a printing-press thump and a short megaphone blip.', vol: 0.55 },
  'biz.laylow': { bus: 'ui', brief: 'Laying low: blinds drawn shut and the neon clicking off.', vol: 0.6 },
  'biz.lawyer': { bus: 'ui', brief: 'A lawyer on retainer: a leather briefcase latch snapping shut.', vol: 0.6 },
  'biz.expand': { bus: 'ui', brief: 'Expanding into a new city: a big, satisfying moment — keys, a car door, a swell of a new city (2 s).', vol: 0.75 },
  'phone.send': { bus: 'ui', brief: 'Your message going out (asking for ID or a deposit, replying to your wife): an outgoing-message whoosh.', vol: 0.5 },
  'phone.accept': { bus: 'ui', brief: 'A booking accepted: a rubber stamp “ka-chunk” and a tiny confirming chime.', vol: 0.65 },
  'phone.pickup': { bus: 'ui', brief: 'Answering a call: a soft click and the line opening (a hint of room tone).', vol: 0.5 },
  'phone.hangup': { bus: 'ui', brief: 'A call ending: two soft falling tones and the line going quiet.', vol: 0.5 },
  'phone.decline': { bus: 'ui', brief: 'An inquiry declined: the conversation shredded — a quick paper shred.', vol: 0.55 },
  'mail.send': { bus: 'ui', brief: 'A mail reply sent: a paper whoosh.', vol: 0.5 },
  'bank.sent': { bus: 'ui', brief: 'A bank transfer made: a cash drawer sliding shut and a receipt printing.', vol: 0.6 },
  'news.page': { bus: 'ui', brief: 'Opening a Herald article: a newspaper page turned.', vol: 0.45 },
  'map.open': { bus: 'ui', brief: 'The paper City plan unfolding as the camera lifts off: a big paper sheet rustle (0.7 s).', vol: 0.6 },
  'map.close': { bus: 'ui', brief: 'The City plan folding away as the camera drops back to the streets.', vol: 0.5 },

  // ------------------------------------------------------------------ notifications and story (alerts)
  'notify.info': { bus: 'alerts', brief: 'A plain notification toast: a soft, clear “pling”.', vol: 0.55, gap: 250 },
  'notify.good': { bus: 'alerts', brief: 'A good-news toast: the notification sound, brighter and rising.', vol: 0.55, gap: 250 },
  'notify.warn': { bus: 'alerts', brief: 'A warning toast: the notification sound with a questioning second note.', vol: 0.6, gap: 250 },
  'notify.bad': { bus: 'alerts', brief: 'A bad-news toast: lower, minor, with weight. Not an alarm.', vol: 0.65, gap: 250 },
  'notify.achievement': { bus: 'alerts', brief: 'Achievement unlocked: a bright three-note flourish. Satisfying.', vol: 0.7, gap: 400 },
  'phone.message': { bus: 'alerts', brief: 'A client texting while the phone is away: a short buzz and a ding. The most frequent alert, so it must not tire.', vol: 0.6, gap: 350 },
  'phone.banner': { bus: 'alerts', brief: 'A message arriving while the phone is open: a soft in-app pop, no buzz.', vol: 0.45, gap: 300 },
  'phone.ring': { bus: 'alerts', brief: 'Someone phoning you: the phone’s ringtone, a short glassy figure repeating with a pause. Loop; stops when you answer.', vol: 0.55, loop: true },
  'phone.wife': { bus: 'alerts', brief: 'A text from your wife: her own tone — personal, warmer, a little guilt-inducing. Instantly told apart from clients.', vol: 0.65, gap: 600 },
  'mail.new': { bus: 'alerts', brief: 'New mail: a soft envelope swish and a low chime.', vol: 0.55, gap: 400 },
  'news.breaking': { bus: 'alerts', brief: 'Breaking news (bad for business): a short urgent teletype burst, about 1.5 s.', vol: 0.65, gap: 800 },
  'news.new': { bus: 'alerts', brief: 'News that changes things (good or mixed): a newspaper slapped onto a doorstep.', vol: 0.55, gap: 500 },
  'music.unlock': { bus: 'alerts', brief: 'A new song unlocked: vinyl crackle and a needle drop (1 s).', vol: 0.65 },
  'story.contact': { bus: 'alerts', brief: 'A new contact on the Relationships map: a photo pinned to a corkboard.', vol: 0.55, gap: 300 },
  'story.tie': { bus: 'alerts', brief: 'A new connection between two people: red string pulled tight between pins — a short taut “thwip”.', vol: 0.55, gap: 300 },
  'story.done': { bus: 'alerts', brief: 'An objective completed: a pen tick on paper and a soft positive note.', vol: 0.65 },
  'story.failed': { bus: 'alerts', brief: 'An objective failed: a pen scratching it out, and a low minor note.', vol: 0.65 },
  'story.choice': { bus: 'alerts', brief: 'A decision made in a story dialog: a heavy rubber stamp.', vol: 0.65 },
  'story.chapter': { bus: 'alerts', brief: 'A chapter title card: the game’s noir stinger — brass or sax over brushed drums, 3–4 s.', vol: 0.8 },
  'story.ending': { bus: 'alerts', brief: 'An ending card: a longer final stinger, 6–8 s, that resolves.', vol: 0.85 },
  'story.thought': { bus: 'alerts', brief: 'A thought appearing as a caption: barely there — a breath, or a lighter’s flick far away.', vol: 0.3, gap: 2000 },
  'report.open': { bus: 'alerts', brief: 'The 06:00 closing report: paper sliding across a desk, a faint early-morning bell.', vol: 0.6 },
  'report.reels': { bus: 'alerts', brief: 'The report’s odometer reels spinning to the day’s total: a mechanical counter whirr, about 1.5 s.', vol: 0.5 },
  'report.profit': { bus: 'alerts', brief: 'A day in profit landing on the reels: a cash register “ka-ching”.', vol: 0.65 },
  'report.loss': { bus: 'alerts', brief: 'A day at a loss landing: a dull register thunk and one coin dropping.', vol: 0.6 },
  'report.record': { bus: 'alerts', brief: '“Best day yet!” stamped on the report: a rubber stamp and a short cheer of brass.', vol: 0.65 },
  'alert.security': { bus: 'alerts', brief: 'A security threat report (police sting, raid, violent client): an urgent two-tone alarm, about 1.5 s, like a security app.', vol: 0.75, gap: 1000 },

  // ------------------------------------------------------------------ the city (world, placed where it happens)
  'city.payout': { bus: 'world', brief: 'A booking paying out: coins and notes bursting from a venue roof — a small coin jingle.', vol: 0.55, pitch: 2, gap: 120, voices: 4 },
  'city.payout.big': { bus: 'world', brief: 'A big payout ($1,000 or more): a fuller jingle with a register bell.', vol: 0.7, pitch: 1, gap: 200 },
  'city.door': { bus: 'world', brief: 'A client reaching a venue’s door: two footsteps and a door buzzer, heard from the street.', vol: 0.5, pitch: 1.5, gap: 200, voices: 3 },
  'city.siren': { bus: 'world', brief: 'Patrol cars on their way to a bust: an old motor-driven siren rising and falling, with the engines under it. Loop. It follows the first car, and winds down as they pull up.', vol: 0.6, loop: true },
  'city.glass': { bus: 'world', brief: 'A brick through a shop window at night: one crash, then the pieces landing on the pavement.', vol: 0.6, pitch: 0.5, gap: 1500 },
  'city.flash': { bus: 'world', brief: 'A press photographer’s flashbulb going off: a soft pop and a crackle.', vol: 0.4, pitch: 1.5, gap: 60, voices: 4 },
  'city.train': { bus: 'world', brief: 'A train passing: rails clatter and wheel squeal, loop. It follows the train.', vol: 0.55, loop: true },
  'city.steam': { bus: 'world', brief: 'Rustport’s steam train letting off steam as it stops or starts: a long soft hiss that sighs away.', vol: 0.5, pitch: 1, gap: 1500 },
  'city.chuff': { bus: 'world', brief: 'One heavy breath of the steam engine pulling away: played faster and faster as it gathers speed.', vol: 0.5, pitch: 1.5, gap: 90, voices: 5 },
  'city.whistle': { bus: 'world', brief: 'The steam train’s whistle, coming in and leaving: a three-note chime, one long and one short, with the town’s echo.', vol: 0.5, pitch: 0.5, gap: 3000 },
  'city.station': { bus: 'world', brief: 'Union Station’s crowd: voices and footsteps under a big roof, a loudspeaker nobody understands, a bell. Loop; louder at rush hour.', vol: 0.5, loop: true },
  'map.money': { bus: 'world', brief: 'Money on the paper City plan: a pencil tick and a faint coin.', vol: 0.45, pitch: 2, gap: 150 },
  'map.police': { bus: 'world', brief: 'Police on the paper City plan: a far-off siren, muffled as if through paper.', vol: 0.5, gap: 800 },

  // ------------------------------------------------------------------ ambience (loops, mixed by audio/ambience.ts)
  'amb.day': { bus: 'ambience', brief: 'Daytime city bed: traffic hum, distant horns, footsteps, a few birds. A seamless 30–60 s loop.', vol: 0.5, loop: true },
  'amb.night': { bus: 'ambience', brief: 'Night city bed: thinner traffic, music leaking from bars, a dog, a far siren now and then. A seamless loop.', vol: 0.5, loop: true },
  'amb.harbor': { bus: 'ambience', brief: 'Harbour layer (Rustport): water lapping, ropes creaking, gulls by day, a foghorn rarely. Loop.', vol: 0.45, loop: true },
  'amb.beach': { bus: 'ambience', brief: 'Beach layer (seaside cities): surf and onshore wind. Loop.', vol: 0.45, loop: true },
  'amb.high': { bus: 'ambience', brief: 'High above the city (zoomed out, or on the paper map): wind, with the city reduced to a wash. Loop.', vol: 0.4, loop: true },
  'amb.tension': { bus: 'ambience', brief: 'Heat close to a raid: a low pulsing drone that creeps in under everything. Loop.', vol: 0.45, loop: true },
  'amb.room': { bus: 'ambience', brief: 'The title screen’s study at dusk: room tone, the city muffled through the window, the neon’s hum, a clock. Loop.', vol: 0.55, loop: true },

  // ------------------------------------------------------------------ title screen
  'title.hover': { bus: 'ui', brief: 'Title menu item under the pointer or keys: a barely-there tick, like resting on a typewriter key.', vol: 0.3, gap: 50 },
  'title.select': { bus: 'ui', brief: 'Choosing a title menu item: a deeper, deliberate click.', vol: 0.6 },
  'title.back': { bus: 'ui', brief: 'Backing out of the title’s confirm box: a soft falling click.', vol: 0.45 },
  'title.dive': { bus: 'ui', brief: 'The camera pushing into the laptop: a rising whoosh as the room’s sound is sucked into the screen (2.8 s; a click hurries it).', vol: 0.7 },
  'title.car': { bus: 'ambience', brief: 'A car going by outside, muffled through the window, panning left to right over 3.4 s as its headlights sweep the room.', vol: 0.5 },
  'title.neon': { bus: 'ambience', brief: 'The neon sign outside stuttering: an electrical buzz and crackle, 0.5 s.', vol: 0.45 },
  'title.laptop': { bus: 'ambience', brief: 'A notification on the laptop across the room: the VelvetOS notification, quiet and small.', vol: 0.3 },
} satisfies Record<string, Cue>;

export type SoundId = keyof typeof CUES;

/**
 * Situations that turn channels down (multiplied together while they last). `music` is
 * Encore's player, `master` everything.
 */
export const MIX = {
  /** A dialog or card over the desktop. */
  dialog: { world: 0.5, ambience: 0.6, music: 0.75 },
  /** The paper City plan covers the streets. */
  map: { ambience: 0.55 },
  /** The blue screen: silence apart from the crash. */
  bsod: { alerts: 0, world: 0, ambience: 0, music: 0 },
  /** The ending sequence: the city recedes under the ending song. */
  ending: { world: 0.25, ambience: 0.55 },
  /** The tab is hidden and the player asked for silence in the background. */
  background: { master: 0 },
} satisfies Record<string, Partial<Record<Bus | 'music' | 'master', number>>>;

export type MixState = keyof typeof MIX;

export const SOUND = {
  /** Starting volumes, 0–1 (the player's own settings are remembered on this computer). */
  master: 1,
  bus: { ui: 0.7, alerts: 0.8, world: 0.8, ambience: 0.6 } satisfies Record<Bus, number>,
  /** Most sounds that can play at once. */
  maxVoices: 32,
  /** Seconds to slide a channel's volume when the mix changes. */
  mixFade: 0.25,
  /** One-shots whose file is still loading are dropped if it takes longer than this (ms). */
  lateMs: 250,
};
