/**
 * The Home chat (your wife, pinned in Messages): checks against the real rules, no browser needed.
 *
 *   npm run test:home
 *
 * Covers beat timing and typing, answering, deadlines (no answer), follow-ups, story conditions
 * (busts, drivers, cash, variables), waking hours, small talk, one conversation at a time,
 * old saves and save/load. Exits with code 1 when a check fails.
 */
import { BEATS, CHATTER, WIFE } from '../src/config/home';
import { FAMILY_BEATS, HEALTH_CHATTER, KID } from '../src/config/family';
import { enText } from '../src/i18n';
import { Game } from '../src/sim/game';
import { homeUnread, markHomeSeen } from '../src/sim/home';
import { createNewState } from '../src/sim/newGame';
import { evalCond } from '../src/sim/plot';

let failures = 0;
let checks = 0;
function check(name: string, ok: boolean, detail = '') {
  checks++;
  if (ok) console.log(`  ✓ ${name}`);
  else {
    failures++;
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const DAY = 1440;
const fresh = (seed: number) => {
  const g = new Game(createNewState(seed));
  g.setSpeed(0);
  return g;
};
const step = (g: Game) => (g as unknown as { step(): void }).step();
const stepTo = (g: Game, minute: number) => {
  while (g.state.minute < minute) step(g);
};
/** Runs the clock until `pred` holds (at most `max` minutes). */
const waitFor = (g: Game, pred: () => boolean, max = 3 * DAY) => {
  for (let i = 0; i < max && !pred(); i++) step(g);
  return pred();
};
const her = (g: Game) => g.state.home!.thread.filter((m) => m.from === 'her');
const lastText = (g: Game) => enText(g.state.home!.thread.at(-1)?.text);
const asked = (g: Game, beat?: string) => g.state.home!.ask?.until !== undefined && (!beat || g.state.home!.ask!.beat === beat);

console.log('A new game has the chat, and her first text arrives in the afternoon');
{
  const g = fresh(3);
  const h = g.state.home!;
  check('the chat exists and is empty', !!h && h.thread.length === 0 && h.started.length === 0);
  waitFor(g, () => h.started.length > 0);
  check('the first beat starts at 16:00 on day 1', h.started[0] === 'hello' && g.day === 1 && g.hour === 16, `${h.started[0]} day ${g.day} ${g.hour}h`);
  check('she is typing: two messages queued, none landed', h.outbox.length === 2 && her(g).length === 0, `outbox ${h.outbox.length}`);
  check('each takes 1–4 game minutes to type, in order', h.outbox[0].at - g.state.minute <= 4 && h.outbox[1].at > h.outbox[0].at && h.outbox[1].at - h.outbox[0].at <= 4);
  check('no question yet while she types', !h.ask);
  waitFor(g, () => asked(g));
  check('both messages landed', her(g).length === 2 && h.outbox.length === 0);
  check('her question is open for 3 hours', h.ask?.beat === 'hello' && h.ask.until === g.state.minute + WIFE.replyHours * 60);
  check('two unread', homeUnread(g) === 2);
  check('the {company} placeholder is filled', /Nimbus Labs/.test(enText(her(g)[1].text)), enText(her(g)[1].text));
  markHomeSeen(g);
  check('reading clears the unread count', homeUnread(g) === 0);

  const err = g.answerWife(0);
  check('answering works', err === undefined, err);
  check('your message is in the thread', h.thread.at(-1)?.from === 'me' && /Sprint planning/.test(lastText(g)));
  check('the answer is recorded (reply 0)', h.answers.hello === 0 && evalCond(g, { answered: 'hello', choice: 0 }));
  check('the question is closed (answering again fails)', !h.ask && g.answerWife(0) !== undefined);
  const before = her(g).length;
  stepTo(g, g.state.minute + 10);
  check('she answers back', her(g).length === before + 1 && /snacks/.test(lastText(g)), lastText(g));
  check('{ texted } holds only for started beats', evalCond(g, { texted: 'hello' }) && !evalCond(g, { texted: 'raid-news' }));
}

console.log('\nNo answer: the deadline passes and the noReply branch happens');
{
  const g = fresh(4);
  const h = g.state.home!;
  waitFor(g, () => asked(g, 'hello'));
  g.answerWife(1);
  waitFor(g, () => asked(g, 'dinner'));
  check('the dinner question comes next, in the evening', g.hour >= 17 && g.hour < 23, `${g.hour}h`);
  const sus = g.state.vars?.suspicion ?? 0;
  const until = h.ask!.until!;
  waitFor(g, () => !h.ask);
  check('it ran out at the deadline', g.state.minute === until, `${g.state.minute} vs ${until}`);
  check('no answer is recorded as −1', h.answers.dinner === -1 && evalCond(g, { answered: 'dinner', choice: -1 }));
  check('suspicion went up by 2', (g.state.vars?.suspicion ?? 0) === sus + 2, `${g.state.vars?.suspicion}`);
  stepTo(g, g.state.minute + 10);
  check('she sent her “no answer” line', /maybe/.test(lastText(g)), lastText(g));
  check('the dinner follow-up was not scheduled', !h.queue.some((q) => q.key === 'dinner-late') && !h.started.includes('dinner-late'));
}

console.log('\nAnswers can start follow-ups');
{
  const g = fresh(5);
  const h = g.state.home!;
  waitFor(g, () => asked(g, 'hello'));
  g.answerWife(0);
  waitFor(g, () => asked(g, 'dinner'));
  const answeredAt = g.state.minute;
  g.answerWife(0); // “Wouldn’t miss it”
  check('the promise sets a flag', evalCond(g, { flag: 'home-dinner-promised' }));
  check('the follow-up is queued 2.5 hours later', h.queue.some((q) => q.key === 'dinner-late' && q.at === answeredAt + 150));
  waitFor(g, () => h.started.includes('dinner-late'));
  check('the follow-up starts when due, that evening', g.state.minute >= answeredAt + 150 && g.day === 1 && g.hour >= 19 && g.hour < 23, `day ${g.day} ${g.hour}h`);
}

console.log('\nStory conditions from the business');
{
  const g = fresh(6);
  const s = g.state;
  const h = s.home!;
  waitFor(g, () => asked(g, 'hello'));
  g.answerWife(0);
  waitFor(g, () => asked(g, 'dinner'));
  g.answerWife(1);
  // A bust, a driver and money: each beat comes in turn, one conversation at a time.
  s.stats.busts = 1;
  s.cash = 60000;
  s.staff.push({ id: g.nextId(), name: 'Test Driver', role: 'driver', skill: 50, wage: 70, cityId: 'rustport', venueId: 0, hiredDay: 1 } as never);
  let overlap = false;
  for (let m = 0; m < 3 * DAY; m++) {
    step(g);
    if (asked(g)) {
      if (h.outbox.length) overlap = true;
      if (g.hour % 2 === 0) g.answerWife(0);
    }
  }
  check('raid news arrived (busts ≥ 1)', h.started.includes('raid-news'));
  check('black car arrived (a driver is hired)', h.started.includes('black-car'));
  check('new watch arrived (cash ≥ $50,000)', h.started.includes('new-watch'));
  check('never typing a new message while a question is open', !overlap);
  check('each beat happened once', new Set(h.started).size === h.started.length);
  s.vars = { ...(s.vars ?? {}), suspicion: 25 };
  waitFor(g, () => h.started.includes('we-need-to-talk'), 2 * DAY);
  check('“we need to talk” arrives once suspicion ≥ 20', h.started.includes('we-need-to-talk'));
}

console.log('\nWaking hours and small talk');
{
  const g = fresh(7);
  const h = g.state.home!;
  let lateStart = false;
  let talks = 0;
  for (let m = 0; m < 20 * DAY; m++) {
    const typing = h.outbox.length > 0;
    const last = h.lastTalk;
    step(g);
    // A conversation (beat or small talk) starts when lastTalk moves without an answer of yours.
    if (h.lastTalk !== last && h.thread.at(-1)?.from !== 'me' && !typing) {
      talks++;
      if (g.hour < WIFE.awakeFrom || g.hour >= WIFE.awakeTo) lateStart = true;
    }
    if (asked(g) && h.ask!.until! - g.state.minute < 60) g.answerWife(0);
  }
  check('conversations happened', talks >= 20, `${talks}`);
  check('she only starts conversations while awake (07:00–23:00)', !lateStart);
  const texts = her(g).map((m) => enText(m.text));
  const fill = (x: string) => x.replace('{company}', WIFE.company).replace('{city}', 'Rustport').replaceAll('{kid}', KID.name);
  const chatter = [...CHATTER.flat(), ...HEALTH_CHATTER.flatMap((c) => c.texts)].map(fill);
  // Family beats (config/family.ts) carry dollar amounts.
  const lines = [...BEATS, ...FAMILY_BEATS].flatMap((b) => [...b.texts, ...(b.replies ?? []).flatMap((r) => r.answer ?? []), ...(b.noReply?.answer ?? [])]).map(fill);
  const escRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const beatTexts = lines.map((x) => new RegExp(`^${escRe(x).replace(/\\\{(amount|half)\\\}/g, '\\$[\\d,]+')}$`));
  const fromBeat = (x: string) => beatTexts.some((re) => re.test(x));
  const small = texts.filter((x) => chatter.includes(x)).length;
  check('small talk happens (20 days)', small >= 10, `${small}`);
  check('everything she says comes from the config', texts.every((x) => chatter.includes(x) || fromBeat(x)), texts.find((x) => !chatter.includes(x) && !fromBeat(x)));
  check('the thread stays capped', h.thread.length <= WIFE.keep);
  check('recent small talk is tracked without repeats', h.recent.length <= Math.min(8, CHATTER.length - 1) && new Set(h.recent).size === h.recent.length, JSON.stringify(h.recent));
}

console.log('\nOld saves and save/load');
{
  const g = fresh(8);
  waitFor(g, () => g.state.home!.outbox.length > 0);
  const old = JSON.parse(JSON.stringify(g.state));
  delete old.home;
  const g2 = new Game(old);
  check('an old save gets an empty chat', !!g2.state.home && g2.state.home.thread.length === 0);
  const copy = new Game(JSON.parse(JSON.stringify(g.state)));
  copy.setSpeed(0);
  check('her typing survives a save', copy.state.home!.outbox.length === g.state.home!.outbox.length && copy.state.home!.outbox.length > 0);
  waitFor(copy, () => asked(copy));
  check('after loading, her messages still land and she asks', copy.state.home!.ask?.beat === 'hello');
}

console.log(`\n${checks - failures}/${checks} checks passed${failures ? ` — ${failures} FAILED` : ''}`);
if (failures) process.exitCode = 1;
