/**
 * What's pasted up round Rustport: posters, small ads, public notices and handwritten notes.
 *
 * The streets hold the printed bill (render/noir/billArt.ts: English lettering, like every other
 * sign in town); pointing at one, or tapping it on a phone, shows it close up with `title` and
 * `text` in the player's language (ui/billCard.ts).
 *
 * They hang there from the first day, so they may hint at the story and joke about it, but not give
 * anything away: nobody here knows where Velma went or who has her book.
 */

/** Its size and proportions: a printed poster, a smaller notice, or a scrap of paper. */
export type BillShape = 'poster' | 'notice' | 'note';

export interface Bill {
  shape: BillShape;
  title: string;
  text: string;
  /** Districts where it's pasted up more than elsewhere. */
  near?: readonly string[];
}

const bill = (shape: BillShape, title: string, text: string, near?: readonly string[]): Bill => ({ shape, title, text, near });

export const BILLS = {
  // ------------------------------------------------------------------ posters
  purdy: bill('poster', 'Re-elect Dale Purdy', 'Somebody has to. Paid for by the friends of Dale Purdy. A list of friends is available for a small contribution.', ['oldtown', 'market', 'mill']),
  cash: bill('poster', 'Sorrel & Sons, Private Lending', 'Money today. Tomorrow we can discuss tomorrow. We never forget a face, an address or a window.', ['docks', 'cannery']),
  glass: bill('poster', 'Pell & Daughter, Glaziers', 'Windows broken? We’ll be there in ten minutes. We are usually already on our way. Recommended by Sorrel & Sons.', ['docks', 'cannery', 'eastend']),
  visit: bill('poster', 'Visit Rustport', 'Stay for the weather. Somebody has added in pencil: “and the trouble.”', ['ferry', 'oldtown']),
  stars: bill('poster', 'Rustport Power & Light', 'Pay your bill, or enjoy the stars. Final notices are delivered by candlelight.', ['eastend', 'mill']),
  cruise: bill('poster', 'Harbor Cruise Lines', 'Get away from it all. One-way tickets are half price, and we don’t need a name.', ['ferry', 'docks']),
  eyes: bill('poster', 'Dr. Blum, Optician', 'Seen too much? One visit and you won’t be able to describe a thing. Witnesses half price.', ['market', 'oldtown']),
  herald: bill('poster', 'The Nightly Herald', 'You did it. We print it. Five cents a night, or ten to find out who told us.', ['market', 'mill']),
  nimbus: bill('poster', 'Nimbus Labs is hiring', 'Join the Nimbus family! Some relatives may be let go. Underneath, in ballpoint: “They still have my mug.”', ['mill', 'oldtown']),
  flirtr: bill('poster', 'Flirtr', 'She’s real. Probably. Some of our members are police officers. They’re lonely too.', ['market', 'cannery']),
  neighbour: bill('poster', 'Is your neighbour having fun?', 'Tell Precinct 9. The Vice desk is up all night, strictly for work.', ['market', 'oldtown', 'eastend']),
  auto: bill('poster', 'Rustport Auto Credit', 'Drive it home tonight! Miss a payment and so will we.', ['eastend', 'mill']),
  laundry: bill('poster', 'The laundry at 14 Dockside Row', 'We get out wine, ink, lipstick and most alibis. The footsteps upstairs are nothing to do with us.', ['docks', 'cannery']),
  farewell: bill('poster', 'Bon voyage, Velma!', 'Twenty years, no refunds. Drinks at the Harbor Tavern from nine. The guest of honour has already left.', ['docks', 'cannery']),
  dots: bill('poster', 'Dot’s Diner', 'Hot coffee, no questions. The booth at the back is always taken. Please don’t look at it.', ['docks', 'eastend', 'market']),
  cargo: bill('poster', 'Dockers’ Union, Local 9', 'Cargo does not walk. If you see it walking, look at the sea until it has finished.', ['docks', 'ferry']),

  // ------------------------------------------------------------------ notices
  mortgage: bill('notice', 'Harbor Hill Savings & Loan', 'Your home is our favourite home. We drive past it quite often.'),
  nobills: bill('notice', 'City of Rustport, By-law 12', 'Posting notices is forbidden. For details, see the other notices.'),
  hat: bill('notice', 'A message from Precinct 9', 'There are no undercover officers on this street. If you don’t believe us, ask the man in the hat.'),
  wanted: bill('notice', 'Wanted', 'Information. About anything, really. Also a typewriter ribbon, and a night sergeant who can spell. Ask for Vice, Precinct 9.'),
  ferry: bill('notice', 'Ferry timetable', 'The 11.40 will leave at 11.40 if the fog can find it. The fog always leaves on time.'),
  hospital: bill('notice', 'St. Brigid’s Hospital', 'Visiting hours: two to four. Billing hours: all of them.'),
  daycare: bill('notice', 'Little Anchors Daycare', 'Pick-up is at six. After six we charge by the minute, and the children do the counting.'),
  gulls: bill('notice', 'Do not feed the gulls', 'They remember faces. So does the Harbour Office.'),
  pier: bill('notice', 'Pier Nine', 'Nothing happens here on Fridays at midnight. Please stop coming to watch.'),
  radios: bill('notice', 'Found: forty radios', 'They fell out of a window. The same window. The owner may collect them from Sorrel & Sons, with a very good explanation.'),
  lawyer: bill('notice', 'Whitfield & Associates LLP', 'Say nothing. Then come and say it to us. The first ten minutes are free, so talk fast.'),
  room: bill('notice', 'Room to let, 14 Dockside Row', 'Above the laundry, across the hall from 4B. Warm in winter. Warm in summer. Quiet by day.'),
  painter: bill('notice', 'Sign painter wanted', 'Must be quick, discreet and able to spell. The last one put the name up before anybody had said yes.'),
  fog: bill('notice', 'The Nightly Herald, late edition', 'FOG ROLLS IN, NOBODY SAW IT. Eleven witnesses agree.'),
  denies: bill('notice', 'The Nightly Herald, late edition', 'COUNCIL DENIES IT. Reporters had not asked anything yet.'),
  paid: bill('notice', 'The Nightly Herald, late edition', 'MAN PAYS BILL ON TIME. Police are looking into it.'),

  // ------------------------------------------------------------------ scraps of paper
  lostcat: bill('note', 'Lost: one cat', 'Grey, an ear and a half. Answers to “Deposit”. He doesn’t owe me anything. I just want him back.'),
  foundcat: bill('note', 'Found: one cat', 'Grey, an ear and a half. He walked in, looked around and sat on the rent. He lives here now. Please stop calling.'),
  book: bill('note', 'Lost: small black book', 'Sentimental value. Large reward, no questions, no answers either. Underneath, in four different hands: “Mine.”'),
  whistle: bill('note', 'Can you whistle?', 'Night work near the docks, mostly standing still. Bring your own corner.'),
  crypto: bill('note', 'Crypto & Coffee Summit', 'The future of money! Entry at the door, cash only.'),
  trumpet: bill('note', 'Trumpet for sale', 'Like new. This advertisement was paid for by the neighbours.'),
  thanks: bill('note', 'To V.', 'Thank you for the rent, the doctor and the bail. We’re keeping your chair. There’s no name on it, only lipstick.'),
  swim: bill('note', 'Learn to swim', 'Before you have to. Harbour steps, every morning at six. In this town it’s a practical skill.'),
} satisfies Record<string, Bill>;

export type BillId = keyof typeof BILLS;
export const BILL_IDS = Object.keys(BILLS) as BillId[];
