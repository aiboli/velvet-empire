import type { Cond } from './plot';
import type { StoryEffect } from './story';

/**
 * Endings, and how each one is shown (ui/ending.ts). Every ending plays the same sequence:
 *
 *   1. the last night: the desktop falls away, the camera drifts over the city at dusk (or at
 *      `hour`), The King of Rustport plays and your last `thoughts` run as subtitles;
 *   2. the computer's own end: `screen` (it shuts down, wipes itself, gets seized…);
 *   3. the Herald's front page the morning after (`herald`);
 *   4. where everyone on your Relationships map ends up (`fates`, then DEFAULT_FATES; for your wife
 *      WIFE_CODA, by how much she suspects), and who has ever seen your face (FACES);
 *   5. the Casebook's gallery of endings (kept on this computer, across saves).
 *
 * How an ending is reached:
 *   • the CROSSROADS — when the last chapter is done, you decide who gets Velma's book (or how
 *     you get out without giving it to anyone), from the ways out your play has earned; the next
 *     evening at dusk it plays out (the pier: at Friday's midnight), and the way you played decides
 *     exactly how (selling up while she suspects you is not the same as while she doesn't);
 *   • a FATE_RULES line (checked all the time, whatever the chapter — even on your last day);
 *   • a chapter's `next` rule naming an ending directly (config/plot.ts);
 *   • walking away (Start › Power), or going bankrupt.
 *
 * What you do with the book decides what happens to Ruby's brother too (pages 41 to 48 can get him
 * out: docs/STORY_RUSTPORT.md, section 6), and what you did about Velma's boat decides where she is.
 *
 * An ending that can go more than one way has `variants`: the first whose `if` holds as the story
 * ends replaces the parts it names.
 *
 * Every ending's last night opens on a line of the theme song (EPIGRAPHS), and their last thoughts
 * answer it: the name on the steel, cheating death with a midnight laugh, death knocking twice,
 * finding yourself double, the broken things that learn to keep time.
 *
 * Text placeholders: {company} (your cover job), {kid} (your son), {cash}, {day}.
 */

/** The families of endings (the Casebook's gallery groups by them). */
export type Route = 'double' | 'empire' | 'informant' | 'legacy' | 'fate';

export const ROUTES: { id: Route; name: string }[] = [
  { id: 'double', name: 'Double life' },
  { id: 'empire', name: 'Empire' },
  { id: 'informant', name: 'Informant' },
  { id: 'legacy', name: 'Legacy' },
  { id: 'fate', name: 'Noir fate' },
];

/**
 * What the laptop does at the very end.
 *   shutdown  “Shutting down”; `blockers` are apps that refuse to close (Windows-style)
 *   wipe      a secure erase running through your files
 *   sent      files copied out to someone (`to`)
 *   takeover  your account moved under someone else's organisation (`to`)
 *   seized    a police lock screen: the device is evidence
 *   intake    a prison intake form instead of a desktop
 *   ringing   the dark desktop, the phone ringing and ringing, messages piling up unread
 *   reset     “Resetting this PC”, then a fresh “Hi there”
 *   letter    a letter typed out on screen (`lines`), then the lid closes
 */
export type EndingScreen =
  | { kind: 'shutdown'; blockers?: string[] }
  | { kind: 'wipe' }
  | { kind: 'sent'; to: string }
  | { kind: 'takeover'; to: string }
  | { kind: 'seized' }
  | { kind: 'intake' }
  | { kind: 'ringing'; from: string; messages: string[] }
  | { kind: 'reset' }
  | { kind: 'letter'; lines: string[] };

/** One possible fate line for someone; the first whose `if` holds is used. */
export interface Fate {
  text: string;
  if?: Cond;
}

export interface Ending {
  id: string;
  title: string;
  /** The summary in the Casebook. */
  text: string;
  route: Route;
  /** Shown in the gallery while it's locked: a hint, not a spoiler. */
  hint: string;
  /** Story email sent when the ending is reached. */
  email?: string;
  /** Your last thoughts over the city at dusk: one short sentence per line. */
  thoughts: string[];
  screen: EndingScreen;
  /** The Nightly Herald's front page the morning after. `faceless`: an empty frame instead of a photograph. */
  herald: { headline: string; deck: string; body: string; faceless?: true };
  /** Where people end up, by person (config/relationships.ts ids). If none of someone's lines holds: DEFAULT_FATES. */
  fates?: Record<string, Fate[]>;
  /** The hour of the last night (default: dusk). */
  hour?: number;
  /** Other ways it can have gone: the first whose `if` holds replaces the parts it names. */
  variants?: EndingVariant[];
  /** The game is over after it (jail, worse, gone): no playing on, only a new game. */
  final?: boolean;
  /** Reached another way than the story's rules: walking away (Start › Power), or the blue screen. */
  via?: 'walk-away' | 'bankrupt';
}

export interface EndingVariant extends Partial<Pick<Ending, 'text' | 'thoughts' | 'screen' | 'herald' | 'fates'>> {
  id: string;
  if: Cond;
}

/** The torn pages are part of what you give away (or keep): they can get Danny Tierney out. */
const PAGES: Cond = { flag: 'has-pages' };
const DANNY: Cond = { all: [PAGES, { flag: 'knows-danny' }] };
/** Nobody but Ruby and your wife has ever seen you. */
const FACELESS: Cond = {
  not: { any: [{ flag: 'seen-calloway' }, { flag: 'seen-sorrel' }, { flag: 'seen-nina' }, { flag: 'seen-purdy' }, { flag: 'seen-velma' }] },
};
/** You sold up, and the book is at the bottom of the harbour. */
const NET: Fate = { text: 'Sorrel has had a man with a net at the end of Pier Nine ever since. He isn’t angry. He would only like to be sure.' };
/** Velma is out there somewhere, with nobody's hand on her shoulder. */
const VELMA_FREE: Cond = { not: { any: [{ flag: 'velma-sold' }, { flag: 'velma-witness' }] } };

export const ENDINGS: Ending[] = [
  {
    id: 'whistleblower',
    title: 'The Whistleblower',
    route: 'informant',
    hint: 'Trust someone with a printing press.',
    text: 'Nina ran all of it, five front pages in five days: THE RUSTPORT LEDGER. Sorrel went down, and Purdy, and half of everybody else. You still have your business, and a reputation as someone who talks. That cuts both ways.',
    email: 'end-whistleblower',
    thoughts: [
      'Page one at six. By seven, the whole harbour was reading itself.',
      'Velma kept this town quiet for twenty years. It took Nina five days.',
      'In this business, a man who talks is worth more alive than dead. For now.',
    ],
    screen: { kind: 'sent', to: 'NINA_SOL (USB)' },
    herald: {
      headline: 'THE RUSTPORT LEDGER',
      deck: 'Twenty years and one small black book: who paid, who was paid, and who looked away',
      body: 'The Herald begins today the publication of a private ledger kept for two decades by Velma Rousseau. By breakfast, Mr. Aurelio Sorrel had been arrested. By lunch, Councilman Dale Purdy had resigned. Eight pages of the book are missing, torn out close to the spine. The Herald would very much like to hear from anyone who has them, and so, it seems, would a number of people at the police department.',
    },
    fates: {
      nina: [{ text: 'Nina Sol won the Harlan Prize for the story and framed the front page. She still owes you a drink, and she knows it.' }],
      sorrel: [{ text: 'Sorrel is awaiting trial in a cell with a view of the harbour. He has written to the judge, the warden and the cook. He’s very polite about it.' }],
      purdy: [{ text: 'Councilman Purdy resigned before lunch. He still calls the book a forgery, and he still knows exactly which page he’s on.' }],
      calloway: [{ text: 'Calloway made the arrests with somebody else’s evidence. She asks Nina about the missing pages once a week, as if it had only just occurred to her.' }],
      wife: [{ if: { not: { flag: 'tore-own-page' } }, text: 'She read it over breakfast. Page 211: “Married, one boy, Harbor Hill.” She read that line twice, and then she went and stood in front of your wardrobe.' }],
    },
    variants: [
      {
        // Pages 41 to 48 are in it: Calloway's envelopes, and the night at Pier Nine they paid for.
        id: 'pages',
        if: PAGES,
        text: 'Nina ran all of it, five front pages in five days: THE RUSTPORT LEDGER. Sorrel went down, and Purdy, and Calloway with her seventy-two envelopes, and a man called Danny Tierney came home. You still have your business, and a reputation as someone who talks. That cuts both ways.',
        herald: {
          headline: 'THE RUSTPORT LEDGER',
          deck: 'Twenty years and one small black book: who paid, who was paid, and who looked away',
          body: 'The Herald begins today the publication of a private ledger kept for two decades by Velma Rousseau. By breakfast, Mr. Aurelio Sorrel had been arrested. By lunch, Councilman Dale Purdy had resigned. By dinner Detective Rhea Calloway, whose initials appear beside seventy-two monthly envelopes, had been asked for her badge. The first of them is dated the day D. Tierney was arrested for a robbery at Pier Nine. His case will be heard again on Monday.',
        },
        fates: {
          calloway: [{ text: 'Calloway put her badge on the desk before anyone could ask for it. The envelopes came to more than her pension would have.' }],
          ruby: [{ text: 'Danny Tierney walked out of the front gate with six years in a paper bag. Ruby was there at nine in the morning. She’d been there since seven.' }],
        },
      },
    ],
  },
  {
    // You went to Pier Nine, and he had no reason to mind you (docs/STORY_RUSTPORT.md, section 6).
    id: 'sons',
    title: '& Sons',
    route: 'empire',
    hint: 'Bring a gift, be on time, and never have lied to your host.',
    text: 'Sorrel burned the book in an oil drum on Pier Nine and warmed his hands at it. Velma’s debt is gone, your windows are safe, and he calls you “son”. So does the sign down by the docks: there’s a new line on it, under your name.',
    email: 'end-sons',
    hour: 0.2,
    thoughts: [
      'Twenty years of Rustport burn for about eleven minutes.',
      'He put his hand on my shoulder. “I have always wanted one who was quick,” he said.',
      'A man like that doesn’t take one thing. He takes the first thing.',
    ],
    screen: { kind: 'takeover', to: 'SORREL & SONS' },
    herald: {
      headline: 'FIRE ON PIER NINE “PURELY SENTIMENTAL”',
      deck: 'Lending firm burns “a few old papers” at midnight, and welcomes a new partner on Dockside Row',
      body: 'A small fire at the end of Pier Nine on Friday night was out before the engine arrived. Mr. Aurelio Sorrel, who was warming his hands at it, told the Herald he was putting an old friend’s affairs in order. His firm has since announced a partnership with a well-known business on Dockside Row. Asked about the whereabouts of a certain black book, Mr. Sorrel looked at the water for some time. “What book?” he said.',
    },
    fates: {
      sorrel: [{ text: 'Sorrel keeps a chair for you, between the fish and the youngest. He tells people you came to him of your own accord. It’s nearly true.' }],
      calloway: [
        { if: PAGES, text: 'Calloway heard about the fire and slept through the night for the first time in six years. The envelopes still come.' },
        { text: 'Calloway drove out to Pier Nine on the Monday and looked into an oil drum for a long time. That was her case.' },
      ],
      nina: [{ text: 'Nina Sol got an empty oil drum and two words. She has “What book?” pinned up over her desk.' }],
      purdy: [{ text: 'Councilman Purdy sent Sorrel a case of wine and a card that said only “Thank you”. Sorrel kept the card.' }],
      ruby: [
        { if: DANNY, text: 'Ruby said she doesn’t blame you, and none of it was in brackets. Danny has two years left. She doesn’t use brackets any more.' },
        { if: { works: 'ruby' }, text: 'Ruby still works the late shift at Unit 4B. She won’t come to the Sunday dinners. You haven’t asked her why, and you should.' },
      ],
    },
  },
  {
    id: 'lone-wolf',
    title: 'Lone Wolf',
    route: 'fate',
    hint: 'Refuse to take a side.',
    text: 'You burned the book in the sink at Unit 4B, page by page, with the window open. Nobody got it, and nobody believes you. You still have your business and your freedom, and a whole harbour that thinks you’re bluffing.',
    email: 'end-lone-wolf',
    thoughts: [
      'It took forty minutes. Velma pressed hard when she wrote.',
      'Sorrel doesn’t believe me. Calloway doesn’t believe me. The one time I tell the truth.',
      'Stay for the weather, not the trouble. Turns out you can. They just never stop asking.',
    ],
    screen: { kind: 'shutdown', blockers: ['Sorrel & Sons', 'Rustport PD · Vice', 'The Nightly Herald'] },
    herald: {
      headline: 'THE BOOK THAT ISN’T THERE',
      deck: 'Owner of Dockside Row business says Velma Rousseau’s ledger is ashes; nobody agrees',
      body: '“I burned it,” he told the Herald, by telephone. Detective Rhea Calloway called this convenient. Mr. Aurelio Sorrel called it a pity, if true. Councilman Dale Purdy called it wonderful news, and then asked how one could be certain. A locksmith on Mill Street reports his best week in nine years.',
    },
    fates: {
      sorrel: [{ text: 'Sorrel doesn’t believe you burned it. He asks after it every birthday, yours and his. He’s a patient man. That’s the worst part.' }],
      calloway: [{ text: 'Calloway doesn’t believe you burned it. She’s had a warrant typed up, with the date left blank.' }],
      purdy: [{ text: 'Councilman Purdy desperately wants to believe you burned it. He sends you a very polite card every Christmas, to find out.' }],
      nina: [{ text: 'Nina Sol doesn’t believe you burned it. She’s rather hoping you didn’t.' }],
      ruby: [
        { if: DANNY, text: 'Ruby asked whether pages 41 to 48 were in the sink too. You said yes. Danny has two years left, and she doesn’t use brackets any more.' },
        { if: { works: 'ruby' }, text: 'Ruby helped you wash out the sink. She believes you. She says it’s the saddest thing she’s ever seen anybody do right.' },
      ],
    },
  },
  {
    id: 'walk-away',
    title: 'Walk Away',
    route: 'fate',
    hint: 'Sometimes the only winning move is the last train.',
    via: 'walk-away',
    final: true,
    text: 'You wiped everything, left the keys on the desk and took the last train out with what you could carry. No goodbyes, no forwarding address, no book with your name in it.',
    thoughts: [
      'Everything’s wiped. The ledger, the mail, Velma’s little black book.',
      'Down by the docks my name’s still on the sign. Let the rust have it.',
      'The last train leaves at 11:52. One bag. {cash}. No forwarding address.',
    ],
    screen: { kind: 'wipe' },
    herald: {
      headline: 'THE VANISHING ACT OF DOCKSIDE ROW',
      deck: 'Staff arrive to find doors locked, wages paid in full and a note: “Thanks for everything”',
      body: 'Neighbours say the lights went off on a Tuesday and never came back on. The landlord has been paid to the end of the year. Nobody seems to know where the owner went, and the few who might are not, it is fair to say, the kind who talk to newspapers.',
    },
    fates: {
      velma: [{ if: VELMA_FREE, text: 'Velma got a postcard from you, from nowhere in particular. She laughed for a week.' }],
      wife: [
        { if: { var: 'suspicion', atLeast: 60 }, text: 'She came home to an empty wardrobe and a note. She kept the note. She burned everything else.' },
        { text: 'She thinks it’s a long work trip for {company}. It’s been a very long work trip.' },
      ],
    },
    variants: [
      {
        id: 'faceless',
        if: FACELESS,
        herald: {
          headline: 'THE VANISHING ACT OF DOCKSIDE ROW',
          deck: 'Staff arrive to find doors locked, wages paid in full and a note: “Thanks for everything”',
          body: 'Police would like to speak to the owner, and have asked the public to look out for him. They cannot say what for. Eleven people who did business with him were asked to describe him, and none of them had ever seen his face. “Polite,” said one. A detective wrote that down, and then crossed it out.',
          faceless: true,
        },
      },
    ],
  },
  {
    id: 'busted',
    title: 'Busted',
    route: 'fate',
    hint: 'The fifth raid doesn’t knock.',
    final: true,
    text: 'Four raids were warnings. The fifth came at dawn with a warrant in your name. The business is evidence now, and so are you.',
    thoughts: [
      'They came at six, the way Velma always said they would.',
      'Death knocked twice. The third time, he brought a warrant.',
      'Somewhere a clerk is typing my name onto a form. In capitals.',
    ],
    screen: { kind: 'intake' },
    herald: {
      headline: 'DAWN RAIDS BREAK RUSTPORT VICE RING',
      deck: 'Operator held without bail as detectives carry boxes of ledgers from four addresses',
      body: 'Officers from the Vice Division moved on several properties at first light. A spokesperson called it “the end of a long and patient operation”. The suspect’s lawyer said only that his client “looks forward to his day in court”, which, observers note, is what they all say.',
    },
    fates: {
      calloway: [{ text: 'Calloway signed the arrest report herself. She didn’t look happy about it. She didn’t look sad, either.' }],
      wife: [
        { if: { var: 'suspicion', atLeast: 60 }, text: 'She wasn’t surprised, and that was the worst part. She visits on Sundays with a book and doesn’t ask.' },
        { text: 'She found out from the six o’clock news. She hasn’t visited yet. She hasn’t filed, either.' },
      ],
    },
  },
  {
    id: 'harbor',
    title: 'The Harbor',
    route: 'fate',
    hint: 'Some debts are settled at midnight, at the water’s edge.',
    final: true,
    hour: 0.2,
    text: 'Sorrel offered to settle things like gentlemen, at the pier, at midnight. You went. Your car was found there the next morning, keys still in it.',
    thoughts: [
      'Sorrel’s nephew says the boat ride only takes a minute.',
      'Every other time, I cheated death with a midnight laugh. Nobody’s laughing out on the water.',
      'I should have paid him. I should have called her back.',
    ],
    screen: { kind: 'ringing', from: 'wife', messages: ['Where are you??', 'You said you’d be home by nine', 'I called the hospitals', 'Please just call me back'] },
    herald: {
      headline: 'LOCAL BUSINESSMAN MISSING',
      deck: 'Car found at Pier Nine with the keys in the ignition; family appeals for information',
      body: 'Harbour police found the vehicle shortly after dawn. There were no signs of a struggle, a detective said, and no witnesses, “which on Pier Nine is less unusual than you’d hope”. Anyone with information is asked to call the Rustport Police Department.',
    },
    fates: {
      sorrel: [{ text: 'Sorrel bought your business at auction for a dollar. He kept the name. He’s sentimental like that.' }],
      calloway: [{ text: 'Calloway has your file open on her desk. She drives out to Pier Nine some nights and just looks at the water.' }],
      wife: [
        { if: { var: 'suspicion', atLeast: 60 }, text: 'She knew it would end like this, somehow. She still calls your number to hear the voicemail.' },
        { text: 'She still calls your number some nights, just to hear the voicemail. {company} sent flowers.' },
      ],
    },
    variants: [
      {
        // You brought him the book, but he had a reason not to let you leave (CROSSROADS `pier`).
        id: 'book',
        if: { flag: 'to-sorrel' },
        text: 'You brought Sorrel the book on Friday, at midnight, the way he asked. He thanked you for it. Then he brought up the other matter. Your car was found at Pier Nine the next morning, keys still in it.',
        thoughts: [
          'He read the first page by the headlamps, and burned the rest.',
          '“And now,” he said, “the part I only ever settle in person.” He’d told me so. In writing.',
          'His youngest says the boat ride only takes a minute. I should have called her back.',
        ],
      },
      {
        // You let him wait, and then you let him wait again (FATE_RULES; config/thoughts.ts `third-knock`).
        id: 'waited',
        if: { all: [{ received: 'sorrel-knock' }, { not: { called: 'sorrel-pier', choice: 0 } }] },
        text: 'You let Sorrel wait on Pier Nine on Friday, and you still had the book when Sunday was over. He didn’t write again, and he didn’t telephone. Your car was found at Pier Nine the next morning, keys still in it.',
        thoughts: [
          'Velma said death knocks twice. The third time he doesn’t knock.',
          'They were waiting in the back seat. Very polite. They asked me to drive.',
          'His youngest says the boat ride only takes a minute. I should have called her back.',
        ],
      },
    ],
  },
  {
    id: 'fall-guy',
    title: 'Fall Guy',
    route: 'informant',
    hint: 'Never trust a detective who doesn’t trust you.',
    final: true,
    text: 'You gave Detective Calloway the book, and she gave you her word. When the case needed a face, she gave them yours. Everyone else walked.',
    thoughts: [
      'Calloway said she’d keep my name out of it. She painted it across the front page instead.',
      'Everyone else walked. Sorrel. Purdy. Everyone.',
      'The fall guy always thinks he’s the smartest man in the room. Right up until the floor goes.',
    ],
    screen: { kind: 'seized' },
    herald: {
      headline: '“HE RAN IT ALL”',
      deck: 'Detective names a single operator as the mastermind behind the city’s vice trade',
      body: 'In a press conference on the courthouse steps, Detective Rhea Calloway described the accused as “the spider at the centre of the web”. Asked about the many other names in the case files, the detective said the investigation was “closed, and closed for good”.',
    },
    fates: {
      calloway: [{ text: 'Calloway made captain on the back of your case. She sent a fruit basket to the courthouse. No card.' }],
      sorrel: [{ text: 'Sorrel was never named. He lit a candle for you. He lights a lot of candles.' }],
      ruby: [{ if: DANNY, text: 'Calloway burned eight pages in an ashtray. Danny has two years left. Ruby counts them in pencil, on the wall behind the towels.' }],
    },
    variants: [
      {
        // Nobody on the force has ever seen you. The only face from Dockside Row that anybody knows is hers.
        id: 'ruby',
        if: { not: { flag: 'seen-calloway' } },
        text: 'You gave Detective Calloway the book, and she gave you her word. She kept it: your name never came up. But a case needs a face, and the only one she had from Dockside Row was Ruby’s.',
        thoughts: [
          'Nobody has ever seen me. That was the whole idea.',
          'They picked Ruby up on a visiting day, upriver, with a bag of oranges.',
          'I could walk in there and tell them it was me. They’d ask me who I was.',
        ],
        screen: {
          kind: 'ringing',
          from: 'ruby',
          messages: ['They gave me one call.', 'You never pick up numbers you don’t know. (Good.)', 'Don’t come down here.', '(I mean it. You were never here.)'],
        },
        herald: {
          headline: '“SHE RAN IT ALL”',
          deck: 'Detective names a 27-year-old woman from Dockside Row as the mastermind behind the city’s vice trade',
          body: 'In a press conference on the courthouse steps, Detective Rhea Calloway described the accused as “the spider at the centre of the web”. Asked about an employer mentioned by several witnesses, the detective said that nobody could describe him, and that her department “does not arrest rumours”. Miss R. Tierney made no statement. Asked who she worked for, she said: “Somebody polite.”',
        },
        fates: {
          calloway: [{ text: 'Calloway made captain on the back of Ruby’s case. She sent a fruit basket upriver. It came back with the oranges missing.' }],
          ruby: [{ text: 'Ruby got nine years. They sent her upriver, forty yards from her brother. She writes to Unit 4B once a month, and it’s always about the weather.' }],
          sorrel: [{ text: 'Sorrel was never named. He sends something upriver every month. He says it’s a tradition.' }],
          wife: [{ if: { texted: 'bench' }, text: 'She saw the photograph in the Herald and said: “I know her. We talked about the weather.” You said it was a small town. She’s been quiet ever since.' }],
        },
      },
    ],
  },
  {
    id: 'new-name',
    title: 'New Name',
    route: 'informant',
    hint: 'Some witnesses get a new life. Most just get a new name.',
    text: 'You gave Calloway the book, Sorrel and his sons went down, and you went into witness protection with a new name in a city you’d never heard of. Whether your wife came with you depended on how much she already knew.',
    final: true,
    thoughts: [
      'Tomorrow I’ll be someone called Walter. Walter sells insurance.',
      'Calloway kept her word. I keep reading that sentence back, looking for the catch.',
      'New city. New name. Same face in the mirror.',
    ],
    screen: {
      kind: 'letter',
      lines: [
        'Rustport Police Department · Witness Security',
        'Your new name: Walter Hart.',
        'Your new city: withheld, even from you, until the train stops.',
        'Bring nothing you can’t explain. — R. Calloway',
      ],
    },
    herald: {
      headline: 'STAR WITNESS SINKS SORREL & SONS',
      deck: 'One insider and one small black book convict six; the witness is “already somewhere else”, say police',
      body: 'For three days the anonymous witness gave evidence from behind a screen. On the fourth, the jury took under an hour. Asked where the witness had gone, Detective Rhea Calloway smiled for the first time in living memory and said: “Away.”',
    },
    fates: {
      calloway: [
        { if: { flag: 'calloway-cornered' }, text: 'Calloway closed the biggest case of her career and handed in her badge the same week. Nobody could think why. You could have told them.' },
        { text: 'Calloway closed the biggest case of her career and turned down the promotion. She says the paperwork is worse upstairs.' },
      ],
      sorrel: [{ text: 'Sorrel got eleven years. He wrote to say there were no hard feelings. The letter was addressed to Walter Hart.' }],
      ruby: [
        { if: { flag: 'danny-deal' }, text: 'It was part of the price. Danny Tierney’s case was reopened on a Tuesday, very quietly, and he was home by spring. Ruby never asked you how. (She knows how.)' },
        { if: DANNY, text: 'Calloway burned eight pages and called it housekeeping. Danny served all eight years. Ruby was at the gate at nine in the morning.' },
      ],
      wife: [
        { if: { var: 'suspicion', atLeast: 60 }, text: 'She didn’t come. She told the marshals she’d already been married to a stranger once.' },
        { text: 'She came with you. She chose the new surname. She says she always wanted to be a Hart.' },
      ],
    },
  },
  {
    id: 'king',
    title: 'The King of Rustport',
    route: 'empire',
    hint: 'Somebody has to keep the book.',
    text: 'You kept it. All of it, the torn pages too, in a drawer in Unit 4B, and you let four people know it was there. Rustport went quiet again. They call you by the name on the sign, and they stand up when you telephone.',
    thoughts: [
      'I have the book. So Sorrel is polite, Calloway is busy, and nobody discusses anybody.',
      'The old cranes lean over the harbour like they always knew my plan.',
      'I wrote a line in it last night. My handwriting’s starting to look like hers.',
    ],
    screen: { kind: 'takeover', to: 'VELVET EMPIRE HOLDINGS' },
    herald: {
      headline: 'THE KING OF RUSTPORT',
      deck: 'Somebody is keeping the harbour quiet again. Everyone knows the name on the sign. Nobody will say the rest.',
      body: 'The windows on Dockside Row have stopped breaking. The patrol cars take the long way round. Mr. Aurelio Sorrel has been seen carrying somebody else’s umbrella. For twenty years this was Velma Rousseau’s doing, and for a few weeks it was nobody’s. Asked who runs the harbour now, a councilman, a detective and a moneylender all looked at their shoes.',
    },
    fates: {
      sorrel: [{ text: 'Sorrel bows a little when your name comes up. He has four sons, and none of them ever made him do that.' }],
      calloway: [{ text: 'Calloway telephones on the first of every month to ask how you are. She means the pages.' }],
      nina: [{ text: 'Nina Sol keeps a file on you now. It’s the thickest one in her drawer, and it’s getting thicker.' }],
      purdy: [{ if: { not: { flag: 'exposed-purdy' } }, text: 'Councilman Purdy became mayor. He clears his speeches with you. You’ve started correcting the commas.' }],
      ruby: [
        { if: { all: [DANNY, { flag: 'lied-to-ruby' }] }, text: 'Page 41 would have had Danny home by spring. You told Ruby you need it where it is, and you never told her who gave them his name. Velma didn’t either. You’ve even started using her pen.' },
        { if: DANNY, text: 'Page 41 would have had Danny home by spring, and it’s what keeps Calloway polite. Ruby knows which drawer it’s in. She hasn’t asked. (She’s waiting for you to offer.)' },
      ],
    },
    variants: [
      {
        id: 'faceless',
        if: FACELESS,
        herald: {
          headline: 'THE KING OF RUSTPORT',
          deck: 'Somebody is keeping the harbour quiet again. Pictured: everything that is known about him.',
          body: 'The windows on Dockside Row have stopped breaking. The patrol cars take the long way round. The Herald asked eleven people who do business with the man who runs Rustport to describe him, and has printed what they agreed on. He is said to be polite. The barber says he’s two people.',
          faceless: true,
        },
      },
    ],
  },
  {
    id: 'crown-and-cuffs',
    title: 'Crown and Cuffs',
    route: 'empire',
    hint: 'The higher you climb, the more paper you leave behind.',
    final: true,
    text: 'You kept the book, and for one glittering week Rustport stood up when you telephoned. Then the evidence caught up with you: every ledger, every transfer and one small black book, seized in a single morning.',
    thoughts: ['A week. I ran this harbour for one whole week.', 'Turns out the crown comes with a very detailed paper trail.', 'They took the laptop first. They always take the laptop first.'],
    screen: { kind: 'seized' },
    herald: {
      headline: 'KINGPIN FALLS AFTER SEVEN DAYS',
      deck: 'Investigators seize devices, ledgers and “a frankly alarming amount of cash”',
      body: 'The man who inherited Velma Rousseau’s book held Rustport with it for exactly a week. Officers who carried the evidence out of his premises described the bookkeeping as “meticulous”, and the prosecutor as “a gift”. A trial date has been set for the spring.',
    },
    fates: {
      calloway: [{ text: 'Calloway signed the book into evidence herself. When it reached the courthouse, eight of its pages weren’t in it.' }],
      ruby: [{ if: DANNY, text: 'Page 41 was in the drawer when they came, and nowhere at all by the time of the trial. Danny has two years left. Ruby visits both of you, on different Sundays.' }],
    },
  },
  {
    id: 'clean-hands',
    title: 'Clean Hands',
    route: 'double',
    hint: 'Get out while she still believes you.',
    final: true,
    text: 'You sold the business to a buyer who asked no questions, paid every debt and came home for dinner. She never found out. You’ll spend the rest of your life making sure of it.',
    thoughts: [
      'The buyer didn’t ask questions. Good buyers never do.',
      'The book went into the water off Pier Nine. It floated longer than I liked.',
      'I came for the weather. I stayed for the trouble. Now I’m going home.',
      'Dinner’s at seven. I’m going to be on time for the rest of my life.',
    ],
    screen: { kind: 'reset' },
    herald: {
      headline: 'NEW OWNERS ON DOCKSIDE ROW',
      deck: 'A quiet sale closes a chapter on the waterfront',
      body: 'The well-known “wellness” business near the harbour has changed hands in a private sale. The new owners say they plan “a few changes, mostly to the lighting”. The previous owner was unavailable for comment, being, according to a neighbour, “at home, of all places”.',
    },
    fates: {
      sorrel: [NET],
      wife: [{ text: 'She thinks the promotion at {company} finally came through. You took her to Lisbon. She noticed nothing. Almost nothing.' }],
    },
  },
  {
    id: 'second-phone',
    title: 'The Second Phone',
    route: 'double',
    hint: 'Getting out is easy. Getting out clean is something else.',
    final: true,
    text: 'You sold up and came home. Three weeks later, a phone you forgot to throw away buzzed in the drawer of your bedside table, and she was the one who opened it.',
    thoughts: ['Sold. Signed. Done. I’m going home.', 'Rustport warned me: lose your way here, and you find yourself double.', 'I threw the work phone in the harbour. Didn’t I?'],
    screen: { kind: 'ringing', from: 'wife', messages: ['Your other phone is buzzing in the drawer.', 'Who is Ruby?', 'I’m waiting.'] },
    herald: {
      headline: 'WATERFRONT BUSINESS CHANGES HANDS',
      deck: 'Former owner “spending more time with his family”, sources say',
      body: 'The sale of one of the harbour’s more discreet businesses went through on Friday without fuss. Friends of the former owner say he has taken up cooking, gardening and, in the words of one, “looking over his shoulder a great deal”.',
    },
    fates: {
      sorrel: [NET],
      wife: [{ text: 'She found the phone and read every message. She hasn’t said a word in three days. The silence is louder than any raid.' }],
    },
  },
  {
    id: 'partners',
    title: 'Partners',
    route: 'double',
    hint: 'The truth, while she still trusts you.',
    text: 'You told her everything at the kitchen table. She listened to all of it, poured two glasses and said: “Bring the ledger home. Your bookkeeping is a disgrace.”',
    thoughts: [
      'I let my heart shake, and I let it talk. The apartment, Velma, Ruby, Sorrel. Everything.',
      'She asked three questions. All three were about the margins.',
      'Turns out the best accountant in Rustport was asleep next to me the whole time.',
    ],
    screen: { kind: 'sent', to: 'HOME (shared with your wife)' },
    herald: {
      headline: 'NEW MANAGEMENT ON DOCKSIDE ROW',
      deck: 'Staff report “a woman with a calculator and very high standards”',
      body: 'Something has changed at the harbour’s most discreet address. The rota is on time, the books balance and the wages arrive early. One employee, who asked not to be named, said: “We don’t know who she is. We’re all a little in love with her.”',
    },
    fates: {
      sorrel: [{ text: 'She invited Sorrel to lunch and went through Velma’s account with a pencil. It turned out he owed you four hundred dollars. He paid.' }],
      wife: [{ text: 'She runs the books now. Profits are up eighteen percent. She still calls it “your little hobby” in front of her mother.' }],
    },
  },
  {
    id: 'served',
    title: 'Served',
    route: 'double',
    hint: 'Some confessions come too late.',
    text: 'You told her everything. She had already guessed the half that mattered, and the other half was worse. The divorce papers arrived in your Vmail the next morning, politely formatted.',
    thoughts: ['I let my heart talk. It was a year too late; she’d already found me double.', 'She didn’t shout. I wanted her to shout.', 'The papers came by email. Of course they did. She was always organised.'],
    screen: {
      kind: 'letter',
      lines: [
        'Petition for dissolution of marriage · Rustport Family Court',
        'Grounds: irreconcilable differences, and roughly four hundred lies.',
        'Please sign where marked.',
        'Keep the lasagne dish.',
      ],
    },
    herald: {
      headline: 'A QUIET DIVORCE ON HARBOR HILL',
      deck: 'Proceedings sealed; neighbours report “an awful lot of shredding”',
      body: 'Family court records in the case are sealed, as is usual. What is less usual, say residents of Harbor Hill, is the removal van that arrived at six in the morning, and the woman who supervised it with a clipboard and, in one witness’s words, “the calm of a hired assassin”.',
    },
    fates: {
      wife: [{ text: 'She kept the house, the car and the good knives. She sends a card at Christmas, signed with her maiden name.' }],
    },
  },
  {
    id: 'going-legit',
    title: 'Going Legit',
    route: 'legacy',
    hint: 'Change the law, not the business.',
    text: 'Councilman Purdy’s bill passed by one vote, his own. Overnight the business became licensed, taxed, inspected and deeply boring — and the people who work for you got contracts, health cover and a union.',
    thoughts: [
      'The bill passed by one vote. Purdy’s. I know exactly what it cost, and I’d pay it again.',
      'Contracts. Health cover. A union rep who calls me “management”.',
      'Velma would hate it. Velma would be so proud.',
    ],
    screen: { kind: 'sent', to: 'RUSTPORT TAX OFFICE' },
    herald: {
      headline: 'COUNCIL LEGALISES “COMPANIONSHIP SERVICES”',
      deck: 'Purdy hails “a safer, fairer, taxable city”; critics question a suspiciously well-funded campaign',
      body: 'After a stormy six-hour session the council passed the measure by a single vote. Councilman Dale Purdy called it “the proudest night of my career”. Within an hour, the first licence application had been filed, by a business that appeared to have had the paperwork ready for some time.',
    },
    fates: {
      sorrel: [{ text: 'Sorrel & Sons applied for a licence, like everybody else. Section four asks for the source of your funds. He is still filling it in.' }],
      purdy: [{ text: 'Purdy became mayor on the back of the bill. He calls it his proudest achievement. He has never once said your name in public.' }],
    },
  },
  {
    id: 'passing-keys',
    title: 'Passing the Keys',
    route: 'legacy',
    hint: 'Velma left it to you. Who will you leave it to?',
    final: true,
    text: 'You gave Ruby the keys, the little black book and a letter, the way Velma once did for you. The rust on the sign had got there first: under your name, in older paint, it already said RUBY.',
    thoughts: [
      'The salt’s been at the sign all month. There’s another name coming through under mine. Four letters.',
      'Velma painted it for Ruby first. I was only ever the second coat.',
      'Every broken thing here learns to keep time. Ruby learned it before any of us.',
    ],
    screen: {
      kind: 'letter',
      lines: [
        'Ruby —',
        'The keys are under the mat. The book is in the drawer. The debts are paid.',
        'Be good to them, and they’ll be good to you.',
        'It’s a good business. Don’t let anyone tell you otherwise.',
      ],
    },
    herald: {
      headline: 'A FAMILIAR FACE TAKES OVER ON DOCKSIDE ROW',
      deck: 'Staff celebrate as a long-time employee becomes the new owner',
      body: 'There was champagne on the waterfront on Thursday night as the harbour’s best-known discreet business changed hands — not to a buyer, but to one of its own. “Nothing’s going to change,” the new owner told the Herald. Then, after a pause: “Well. Some things.”',
    },
    fates: {
      velma: [{ if: VELMA_FREE, text: 'Velma heard who has the keys now. “Well,” she said. “That’s how it’s done.” It’s what she’d meant to do in the first place.' }],
      sorrel: [{ text: 'Sorrel came for the book on Friday. Ruby opened the door, read him one page of it out loud, and closed the door again. He has been very polite about it since.' }],
      ruby: [{ text: 'Ruby let the rest of your name rust off the sign. Under it, in older paint, was hers. She says she always knew. (She didn’t.)' }],
    },
    variants: [
      {
        // Pages 41 to 48 go back to the one person they were always for.
        id: 'pages',
        if: PAGES,
        screen: {
          kind: 'letter',
          lines: [
            'Ruby —',
            'The keys are under the mat. The book is in the drawer. The debts are paid.',
            'Pages 41 to 48 are behind the towels, where you left them for me. They were always yours.',
            'It’s a good business. Don’t let anyone tell you otherwise.',
          ],
        },
        fates: {
          ruby: [{ text: 'Ruby sent eight pages to a lawyer who isn’t from Rustport. Danny came home in the spring. He paints signs now. The first one took him a week, and it only says what was always under there.' }],
          calloway: [{ text: 'Calloway left the force the week the Tierney case was reopened. She walks past Dockside Row sometimes. Ruby lets her.' }],
        },
      },
    ],
  },
  {
    // The bank takes the house (config/family.ts: the third mortgage letter went unpaid).
    id: 'harbor-hill',
    title: 'The House on Harbor Hill',
    route: 'fate',
    hint: 'Some letters go to the house, not the office.',
    final: true,
    text: 'You kept the business afloat and let the house go under. The bank took 14 Gull Lane; she took your son to her mother’s and left a letter on the kitchen table.',
    thoughts: [
      'Three letters from the bank. I read every one of them. I just never answered.',
      'I built something down by the docks, and lost a house on a hill.',
      'The key still fits the lock. It just doesn’t open anything anymore.',
    ],
    screen: {
      kind: 'letter',
      lines: [
        'I found the letters. All of them. Even the ones from Nimbus — “Dear former employee.”',
        'Months. You let me thank you every Friday for months.',
        '{kid} and I are at Mom’s. The bank changes the locks on Monday.',
        'Whatever you were doing instead, I hope it was worth a house.',
      ],
    },
    herald: {
      headline: 'FORECLOSURES CLIMB ON HARBOR HILL',
      deck: 'Savings & loan takes back its fourth family home this quarter as Rustport’s boom passes the hill by',
      body: 'Harbor Hill Savings & Loan confirmed it had begun foreclosure on a property on Gull Lane, the latest in a run of repossessions on the hill. Neighbours described the family as “quiet, polite, always waving”. A removal van was seen outside on Saturday morning. The bank said it “regrets every one of these cases” and pointed to its homeowner support line, which was busy.',
    },
    fates: {
      wife: [
        { if: { var: 'health', below: 40 }, text: 'She lives with her mother now, in the back bedroom, with the curtains drawn on the bad days. She hasn’t filed. She hasn’t called, either.' },
        { text: 'She found a job at the pharmacy on Kettle Street, and a two-room flat above it. She still has your number. She doesn’t use it.' },
      ],
      kid: [{ text: '{kid} asks about the house on the hill sometimes, and about the cranes. He doesn’t ask about you as much as he used to.' }],
    },
  },
  {
    id: 'bankrupt',
    title: 'Bankrupt',
    route: 'fate',
    hint: 'Three midnights in the red.',
    via: 'bankrupt',
    final: true,
    text: 'You ended three midnights in the red and the creditors took everything. VelvetOS blue-screened, and so did you.',
    thoughts: [],
    screen: { kind: 'shutdown' },
    herald: { headline: '', deck: '', body: '' },
  },
];

/** A way out offered at the Crossroads (once it's earned). How it ends is decided at dusk the next day. */
export interface Exit {
  id: string;
  route: Route;
  /** What you choose, like a decision: “Sell up and go home”. */
  label: string;
  /** What it means, in a sentence or two. Placeholder: {company}. */
  blurb: string;
  /** Offered only when this holds. Omit: always offered. */
  earned?: Cond;
  /** How it ends when the day comes: the first whose `if` holds (the last should have none). */
  endings: { ending: string; if?: Cond }[];
  /** When it plays out. Default: dusk the next day. `deadline`: the chapter's own (Friday, midnight). */
  at?: 'deadline';
  /** What choosing it sets off during your last day (calls, news, journal lines…). */
  onChoose?: StoryEffect[];
}

/**
 * The Crossroads: when the last chapter is done (its `next` rule says `crossroads`), every way
 * out you've earned is offered and you pick one. Your story ends at dusk the next day (at least
 * CROSSROADS_RULES.lastDayHours later) — until then, anything can still happen.
 *
 * Most of them are somebody who wants Velma's book. Each one's blurb says what they'd do with it;
 * what they'd do with you was said earlier, in their own letters.
 */
export const CROSSROADS: Exit[] = [
  {
    // He lets nobody off who lied to him about the book, talked to Calloway or went to war with him
    // (his letter says so: config/story.ts `sorrel-ultimatum`). Silvio has a reason of his own.
    id: 'pier',
    route: 'empire',
    label: 'Give Sorrel the book',
    blurb: 'Pier Nine, Friday, midnight. A small fire, a handshake, and Velma’s account closed. He keeps an account of lies, too. Think about what’s in it.',
    earned: { all: [{ flag: 'sorrel-friday' }, { not: { deadline: 0 } }] },
    at: 'deadline',
    endings: [
      { if: { any: [{ flag: 'denied-book' }, { flag: 'informant' }, { flag: 'sorrel-war' }, { flag: 'sorrel-arrested' }, { flag: 'silvio-knows' }] }, ending: 'harbor' },
      { ending: 'sons' },
    ],
    onChoose: [
      { kind: 'flag', flag: 'to-sorrel' },
      { kind: 'journal', text: 'You told Sorrel you’d bring him the book. Pier Nine, Friday, midnight.' },
    ],
  },
  {
    // Her word is worth something if she trusts you, if Velma is back in the witness chair, or if
    // you've read pages 41 to 48. Otherwise the case needs a face.
    id: 'to-calloway',
    route: 'informant',
    label: 'Give Calloway the book',
    blurb: 'Her case, at last, and her word that your name never comes up. After that, a new one, in a city you’ve never heard of.',
    earned: { any: [{ flag: 'calloway-deal' }, { flag: 'calloway-cornered' }] },
    endings: [
      { if: { any: [{ flag: 'calloway-cornered' }, { trust: 'calloway', atLeast: 50 }, { flag: 'velma-witness' }] }, ending: 'new-name' },
      { ending: 'fall-guy' },
    ],
    onChoose: [{ kind: 'journal', text: 'You told Calloway to send the car. She gets the book tomorrow.' }],
  },
  {
    id: 'to-nina',
    route: 'informant',
    label: 'Give Nina the book',
    blurb: 'All of it, on the front page, five days running: everyone who paid, everyone who was paid, and everyone who looked away.',
    earned: { received: 'nina-offer' },
    endings: [{ ending: 'whistleblower' }],
    onChoose: [
      { kind: 'flag', flag: 'to-nina' },
      { kind: 'journal', text: 'You gave Nina the book. The first page runs tomorrow.' },
    ],
  },
  {
    // Somebody has to be Velma. It takes the whole book (the torn pages too), and somewhere to keep it.
    id: 'keep-book',
    route: 'empire',
    label: 'Keep the book',
    blurb: 'All of it, pages 41 to 48 too. Let four people know it’s in your drawer, and Rustport goes quiet again. Somebody has to be Velma.',
    earned: { all: [PAGES, { venues: 3 }, { cash: 60000 }] },
    // Too loud, too known to the police: the crown comes with cuffs.
    endings: [{ if: { any: [{ heat: 70 }, { busts: 2 }] }, ending: 'crown-and-cuffs' }, { ending: 'king' }],
    onChoose: [{ kind: 'journal', text: 'You’re keeping the book. By tomorrow night, four people will know what that means.' }],
  },
  {
    id: 'sell-up',
    route: 'double',
    label: 'Sell up and go home',
    blurb: 'Find a buyer, pay Sorrel out of the price, drop the book off the end of the pier and be home for dinner. For good.',
    earned: { all: [{ cash: 100000 }, { not: { flag: 'sorrel-war' } }] },
    // Whether you get away clean depends on what she already suspects.
    // …and on whether home is still standing: behind on the bills, the money trail shows.
    endings: [{ if: { all: [{ var: 'suspicion', below: 40 }, { not: { family: 'behind' } }] }, ending: 'clean-hands' }, { ending: 'second-phone' }],
    onChoose: [{ kind: 'journal', text: 'You found a buyer who asks no questions. The sale closes tomorrow.' }],
  },
  {
    id: 'confess',
    route: 'double',
    label: 'Tell her everything',
    blurb: 'Sit her down at the kitchen table and tell her what {company} really is.',
    earned: { met: 'wife' },
    endings: [{ if: { var: 'suspicion', below: 40 }, ending: 'partners' }, { ending: 'served' }],
    onChoose: [{ kind: 'journal', text: 'You decided to tell her everything. Tomorrow, at the kitchen table.' }],
  },
  {
    id: 'go-legit',
    route: 'legacy',
    label: 'Make it legal',
    blurb: 'Councilman Purdy’s bill is one vote short, and the vote is his. He’s promised it to you. Your staff get contracts, and nobody has anything left to write in a book.',
    // He votes for whoever has his page, or pays for his campaign (config/story.ts `purdy-bill`).
    earned: { all: [{ flag: 'purdy-vote' }, { morale: 70 }, { venues: 3 }] },
    endings: [{ ending: 'going-legit' }],
    onChoose: [{ kind: 'journal', text: 'You called in Purdy’s vote. The council sits tomorrow evening.' }],
  },
  {
    id: 'pass-keys',
    route: 'legacy',
    label: 'Give Ruby the keys',
    blurb: 'The business and the book, to the best you ever had. Velma meant to do it all along. Write her a letter.',
    earned: { all: [{ works: 'ruby' }, { trust: 'ruby', atLeast: 70 }, { served: 60 }] },
    endings: [{ ending: 'passing-keys' }],
    onChoose: [{ kind: 'journal', text: 'You decided to hand the business, and the book, to Ruby. One last day.' }],
  },
  {
    id: 'burn-book',
    route: 'fate',
    label: 'Burn the book',
    blurb: 'Page by page, in the sink at Unit 4B. Nobody gets it. Nobody will believe you, either.',
    endings: [{ ending: 'lone-wolf' }],
    onChoose: [{ kind: 'journal', text: 'You’re going to burn the book. Tomorrow, in the sink at Unit 4B.' }],
  },
  {
    id: 'last-train',
    route: 'fate',
    label: 'Take the last train',
    blurb: 'Wipe everything, leave the keys on the desk and go. No goodbyes.',
    endings: [{ ending: 'walk-away' }],
  },
];

/** Lines from the theme song, “Welcome to Rustport”, over the Crossroads (the bridge) and every ending's last night. */
export const EPIGRAPHS = {
  crossroads: 'Every broken thing here learns to keep time',
  lastNight: 'Hold me tight to another borrowed night',
};

export const CROSSROADS_RULES = {
  /** Your story ends at the first dusk (19:00) at least this many game hours after you choose. */
  lastDayHours: 12,
  duskHour: 19,
};

/**
 * Endings that can come at any point in the story, whatever the chapter: checked every game hour
 * and after every story decision, before the chapter's own rules. The first that holds ends it.
 */
export const FATE_RULES: { ending: string; if: Cond }[] = [
  // Four raids or busts on your record, and the city at boiling point.
  { ending: 'busted', if: { all: [{ busts: 4 }, { heat: 90 }] } },
  // You went to meet Sorrel at the pier.
  { ending: 'harbor', if: { called: 'sorrel-pier', choice: 0 } },
  // You let him wait on Friday, and still had the book when Sunday was over: the third time, he doesn't knock.
  { ending: 'harbor', if: { all: [{ received: 'sorrel-knock' }, { deadline: -48 }] } },
  // You made a deal with a detective who never trusted you, and then the heat came.
  {
    ending: 'fall-guy',
    if: { all: [{ flag: 'calloway-deal' }, { not: { any: [{ flag: 'calloway-cornered' }, { flag: 'velma-witness' }] } }, { trust: 'calloway', below: 30 }, { heat: 75 }] },
  },
  // You let the mortgage go: the bank takes the house (config/family.ts).
  { ending: 'harbor-hill', if: { family: 'foreclosed' } },
];

/**
 * Who can have seen your face (docs/STORY_RUSTPORT.md, section 1b): the fates page ends with the
 * list. It starts with two.
 */
export const FACES: { who: string; if?: Cond }[] = [
  { who: 'ruby' },
  { who: 'wife' },
  { who: 'calloway', if: { flag: 'seen-calloway' } },
  { who: 'sorrel', if: { flag: 'seen-sorrel' } },
  { who: 'nina', if: { flag: 'seen-nina' } },
  { who: 'purdy', if: { flag: 'seen-purdy' } },
  { who: 'velma', if: { flag: 'seen-velma' } },
];

/** Where people end up when an ending doesn't say. The first line whose `if` holds. */
export const DEFAULT_FATES: Record<string, Fate[]> = {
  // What you did about the boat in Saltmarsh (config/story.ts `velma-boat`).
  velma: [
    { if: { flag: 'velma-sold' }, text: 'They found a blue boat off Saltmarsh with the kettle still warm. Sorrel sent flowers. Nobody could think where to put them.' },
    { if: { flag: 'velma-witness' }, text: 'Velma is still somebody’s witness, in a hotel with no windows. They’ve offered her a new name. She says she’s had better ones.' },
    { if: { all: [{ flag: 'velma-paid' }, { flag: 'ruby-saw-velma' }] }, text: 'Velma’s postcards come from a real beach now. Every second one is for Ruby. Ruby keeps them in a drawer, unread, and doesn’t throw them away.' },
    { if: { flag: 'velma-paid' }, text: 'Velma’s postcards come from a real beach now, and the postmark agrees. They all say the same thing: “Stay for the weather.”' },
    { if: { any: [{ flag: 'velma-ignored' }, { flag: 'ruby-saw-velma' }] }, text: 'Velma is still out on the water in Saltmarsh, as far as anybody knows. Some nights there’s a light. Some nights there isn’t.' },
    { text: 'Velma sends a postcard from a beach that isn’t on any map. It says only: “Stay for the weather.”' },
  ],
  ruby: [
    { if: { not: { works: 'ruby' } }, text: 'Ruby left one morning with one bag, the way Velma did. Nobody at Unit 4B has heard from her since.' },
    { if: DANNY, text: 'Ruby still works the late shift at Unit 4B. Danny has two years left. She counts them in pencil, on the wall behind the towels.' },
    { if: { trust: 'ruby', atLeast: 60 }, text: 'Ruby still works the late shift at Unit 4B. She trusts you, which in Rustport is the rarest thing on offer.' },
    { text: 'Ruby still works the late shift at Unit 4B. She still hasn’t decided about you.' },
  ],
  sorrel: [
    { if: { trust: 'sorrel', atLeast: 25 }, text: 'Sorrel retired to his tomato garden. He sends you a basket every autumn, and an invoice.' },
    { text: 'Sorrel never forgot your name. He’s a patient man. That’s the worst part.' },
  ],
  calloway: [
    { if: { trust: 'calloway', atLeast: 25 }, text: 'Calloway made lieutenant. She still drives past your door on the way home, just to check.' },
    { text: 'Calloway keeps a file on you in her bottom drawer. It gets heavier every year.' },
  ],
  purdy: [
    { if: { flag: 'exposed-purdy' }, text: 'Councilman Purdy resigned to spend more time with his lawyers. He still says it was a forgery.' },
    { if: { flag: 'kept-purdy-page' }, text: 'Councilman Purdy ran for mayor on clean streets and safe nights. He sends you a very polite card every Christmas, unsigned.' },
    { text: 'Councilman Purdy ran for mayor on clean streets and safe nights. Nobody asked what it cost him to clean up.' },
  ],
  nina: [
    { if: { trust: 'nina', atLeast: 25 }, text: 'Nina Sol got her big story in the end — just not yours. She sends a copy of everything she writes.' },
    { text: 'Nina Sol is still digging. One day she’ll find the right shovel.' },
  ],
  kid: [
    { if: { var: 'health', below: 40 }, text: '{kid} spends a lot of afternoons at his grandmother’s now. He has learned to be very quiet in hospital corridors.' },
    { if: { family: 'behind' }, text: '{kid} turned three in a house with a lot of envelopes on the kitchen table. He likes to open them. Nobody stops him anymore.' },
    { text: '{kid} turned three in the spring. He wants to drive a crane down at the docks, like the ones he waves to from the car.' },
  ],
};

/** Your wife's coda, in every ending: by how much she suspects (the `suspicion` story variable). */
export const WIFE_CODA: Fate[] = [
  { if: { var: 'suspicion', atLeast: 60 }, text: 'She knows there are two of you. She hasn’t decided which one she married, and that’s worse than any raid.' },
  // How she's doing (config/family.ts `health`) — hidden all game, plain at the end.
  { if: { var: 'health', below: 35 }, text: 'Her bad days come closer together now. She keeps a bag packed by the door for St. Brigid’s, and she doesn’t talk about it.' },
  { if: { var: 'suspicion', atLeast: 25 }, text: 'She found a second phone charger in the car. She hasn’t asked about it. Yet.' },
  { if: { var: 'health', atLeast: 75 }, text: 'She hasn’t had a bad day in weeks. She says it’s the new doctor. She still thinks you work at {company}.' },
  { text: 'She still thinks you work at {company}. Some nights you almost believe it too.' },
];
