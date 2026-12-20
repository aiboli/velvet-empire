import { BALANCE, TIERS } from '../../config/game';
import { WIFE } from '../../config/home';
import { RUBY } from '../../config/ruby';
import { HINT_TEXT } from '../../config/text';
import { t, tx } from '../../i18n';
import { CHAT_IDS, chatState } from '../../sim/chats';
import { chatsUnread, homeUnread } from '../../sim/home';
import { autoAssignCompanion, canCheck } from '../../sim/inquiries';
import { effectiveClass, planInquiry, rideCost } from '../../sim/schedule';
import type { Game } from '../../sim/game';
import type { ChatId, HomeAsk, HomeText, Inquiry } from '../../sim/types';
import { dayOf, fmtDuration, fmtMoney, fmtTime, hashHue, initials, pct } from '../../util/format';
import { act, avatar, esc } from '../html';
import { I } from '../icons';
import type { Ctx, UIState } from '../state';
import { helpPane } from '../help/pane';
import { PLATFORMS } from '../../config/platforms';
import { cityName, clientName, durLabel, durShort, inquiryText, platformName, quietReason, whenLong } from './common';

/**
 * The Phone: an iPhone-style device running a Messages app. Each inquiry is a
 * conversation; screening requests and their answers appear as chat bubbles.
 */
export function renderPhone({ game, ui }: Ctx): string {
  const inq = ui.inquiryId !== null ? game.state.inquiries.find((i) => i.id === ui.inquiryId) : undefined;
  const screen = ui.chatOpen ? chatThread(game, ui.chatOpen) : inq ? thread(game, inq) + (ui.assigning ? assignSheet(game, inq) : '') : list(game, ui);
  return `<div class="iph" data-drag>
    <span class="iph-side s1"></span><span class="iph-side s2"></span><span class="iph-side s3"></span><span class="iph-side s4"></span>
    <div class="iph-screen">
      <div class="iph-status"><span class="iph-time">${fmtTime(game.minute)}</span><span class="iph-island"></span><span class="iph-sys">${I.signal}${I.wifi}${I.batteryIOS}</span></div>
      <div class="iph-app" data-nodrag>${screen}</div>
      ${banner(ui)}
      ${ui.help === 'phone' ? helpPane({ game, ui }, 'phone', t('Messages'), true) : ''}
      <div class="iph-home"></div>
    </div>
    <div class="iph-tools"><button class="iph-tool help${ui.help === 'phone' ? ' on' : ''}"${act('help', { app: 'phone' })} title="${esc(t('Tips & help (F1)'))}">${I.help}</button><button class="iph-tool" data-wact="min" title="${esc(t('Hide phone (I)'))}">${I.capMin}</button></div>
  </div>`;
}

// ---------------------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------------------

type Step = { kind: 'verify' | 'deposit'; at: number };

function steps(i: Inquiry): Step[] {
  if (i.asked?.length) return i.asked;
  const out: Step[] = [];
  if (i.verify !== 'none' || i.pendingAction === 'verify') out.push({ kind: 'verify', at: i.createdAt });
  if (i.deposit !== 'none' || i.pendingAction === 'deposit') out.push({ kind: 'deposit', at: i.createdAt });
  return out;
}

/** The iOS-style "?" in the navigation bars; opens the Tips sheet. */
const helpBtn = () => `<button class="ios-help"${act('help', { app: 'phone' })} title="${esc(t('Tips & help (F1)'))}">${I.help}</button>`;

const urgency = (left: number) => (left < 20 ? 'crit' : left < 45 ? 'warn' : '');

function iosAvatar(i: Inquiry, cls = ''): string {
  if (i.accountAgeDays < 0) return `<span class="ios-av walk ${cls}">${I.user}</span>`;
  if (i.regular) return `<span class="ios-av known ${cls}" style="--h:${i.hue}">${esc(initials(i.handle))}</span>`;
  return `<span class="ios-av ${cls}">${esc(initials(i.handle))}</span>`;
}

function ageText(d: number) {
  if (d <= 0) return t('Account created today');
  if (d < 30) return t('Account {n, plural, one {# day} other {# days}} old', { n: d });
  if (d < 365) return t('Account {n, plural, one {# month} other {# months}} old', { n: Math.round(d / 30) });
  return t('Account {n} years old', { n: (d / 365).toFixed(1) });
}

const confidence = (skill: number) => (skill >= 70 ? t('Confident') : skill >= 40 ? t('Fairly sure') : t('Just a hunch'));

function preview(i: Inquiry): string {
  if (i.pendingAction === 'auto') return `<i>${esc(t('Front desk is screening this client…'))}</i>`;
  if (i.pendingAction) return `<i>${esc(t('typing…'))}</i>`;
  const last = steps(i).at(-1);
  if (last?.kind === 'deposit' && i.deposit !== 'none') return esc(i.deposit === 'paid' ? `💵 ${t(i.depositNote)}` : t(i.depositNote));
  if (last?.kind === 'verify' && i.verify !== 'none') return esc(i.verify === 'passed' ? `🪪 ${t(i.verifyNote)}` : t(i.verifyNote));
  return esc(inquiryText(i));
}

// ---------------------------------------------------------------------------
// Conversation list
// ---------------------------------------------------------------------------

function list(game: Game, ui: UIState): string {
  const s = game.state;
  const cityId = s.currentCityId;
  const inCity = (id: string) => ui.phoneFilter === 'all' || id === cityId;
  const all = s.inquiries.filter((i) => inCity(i.cityId)).sort((a, b) => b.createdAt - a.createdAt || b.id - a.id);
  const pinned = all.filter((i) => i.regular);
  const rest = all.filter((i) => !i.regular);
  const unread = all.filter((i) => !i.seen).length + chatsUnread(game);
  const seg = (label: string, v: UIState['phoneFilter']) =>
    `<button class="${ui.phoneFilter === v ? 'on' : ''}"${act('phone-filter', { f: v })}>${esc(label)}</button>`;
  const empty = `<div class="ml-empty"><b>${t('No Messages')}</b><p>${esc(quietReason(game, cityId))}</p></div>`;
  return `<div class="ios-nav"><span class="ios-unread">${unread ? esc(t('{n} unread', { n: unread })) : ''}</span><span class="ios-nav-r">${helpBtn()}<span class="ios-ico" title="${esc(t('Clients message you — you can’t message first'))}">${I.compose}</span></span></div>
    <div class="ios-scroll">
      <h1 class="ios-large">${t('Messages')}</h1>
      <div class="ios-search">${I.search}<span>${t('Search')}</span></div>
      <div class="ios-seg">${seg(t('All Cities'), 'all')}${seg(cityName(cityId), 'city')}</div>
      <div class="pins">${CHAT_IDS.map((who) => chatPin(game, who)).join('')}${pinned.map(pin).join('')}</div>
      ${rest.length ? `<ul class="ml">${rest.map((i) => row(game, i, ui.phoneFilter === 'all')).join('')}</ul>` : pinned.length ? '' : empty}
    </div>`;
}

function pin(i: Inquiry): string {
  return `<button class="pin ${i.seen ? '' : 'unread'}" id="inq-${i.id}"${act('open-inq', { id: i.id })} title="${esc(t('Regular client'))}">${iosAvatar(i, 'lg')}<span>${esc(i.handle)}</span></button>`;
}

function row(game: Game, i: Inquiry, showCity: boolean): string {
  const s = game.state;
  const p = PLATFORMS[i.platformId];
  const left = i.expiresAt - s.minute;
  const tags = [
    i.verify === 'passed' ? `<span class="ml-tag ok">${t('ID ✓')}</span>` : i.verify === 'failed' ? `<span class="ml-tag bad">${t('ID ✗')}</span>` : '',
    i.deposit === 'paid' ? `<span class="ml-tag ok">${t('Deposit ✓')}</span>` : i.deposit === 'refused' ? `<span class="ml-tag bad">${t('No deposit')}</span>` : '',
  ].join('');
  const exp = i.pendingAction
    ? ''
    : `<span class="ml-exp ${urgency(left)}" title="${esc(t('Expires in {time}', { time: fmtDuration(left) }))}">${I.clock}${fmtDuration(left)}</span>`;
  return `<li class="ml-row ${i.seen ? '' : 'unread'}" id="inq-${i.id}"${act('open-inq', { id: i.id })}>
    <span class="ml-dot"></span>${iosAvatar(i)}
    <div class="ml-main">
      <div class="ml-top"><b>${esc(clientName(i))}</b><span class="ml-time">${fmtTime(i.createdAt)}${I.chevR}</span></div>
      <div class="ml-prev">${preview(i)}</div>
      <div class="ml-meta"><span class="ml-plat" style="--pc:${p.color}">${esc(platformName(i.platformId))}</span>${showCity ? `<span>${esc(cityName(i.cityId))}</span>` : ''}<span>${fmtTime(i.requestedStart)} · ${esc(durShort(i.durationH))} · ${fmtMoney(i.budget)}</span>${tags}${exp}</div>
    </div>
  </li>`;
}

// ---------------------------------------------------------------------------
// Conversation thread
// ---------------------------------------------------------------------------

function thread(game: Game, i: Inquiry): string {
  const s = game.state;
  const p = PLATFORMS[i.platformId];
  const others = s.inquiries.filter((x) => x.id !== i.id && !x.seen).length;
  const left = i.expiresAt - s.minute;
  const when = dayOf(i.createdAt) === game.day ? t('Today {time}', { time: fmtTime(i.createdAt) }) : t('Yesterday {time}', { time: fmtTime(i.createdAt) });
  const parts: string[] = [
    `<div class="th-sys"><b>${p.hasAccounts ? t('Text Message') : t('Front Desk')}</b> · ${esc(platformName(i.platformId))}<br>${esc(when)}</div>`,
    senderCard(i),
    `<div class="bub in${p.hasAccounts ? '' : ' desk'}">${p.hasAccounts ? '' : `<span class="bub-from">${t('Doorman')}</span>`}${esc(inquiryText(i))}</div>`,
    requestCard(game, i),
  ];
  if (i.hint) parts.push(readNote(i));
  for (const st of steps(i)) parts.push(...stepParts(i, st));
  if (i.pendingAction === 'auto') parts.push(`<div class="th-res">${I.headset}<span>${esc(t('{name} is screening this client…', { name: i.hintBy || t('Front desk') }))}</span></div>`, typingBubble());
  // The UI holds the clock while a conversation is open (unless a check is under way).
  const paused = game.held && game.speed > 0 && !i.pendingAction;
  const exp = i.pendingAction
    ? `<span class="th-exp">${t('Waiting…')}</span>`
    : paused
      ? `<span class="th-exp paused ${urgency(left)}" title="${esc(t('The clock is paused while you read. They’ll move on if you don’t answer in {time}.', { time: fmtDuration(left) }))}">${I.pause}${fmtDuration(left)}</span>`
      : `<span class="th-exp ${urgency(left)}" title="${esc(t('They’ll move on if you don’t answer'))}">${I.clock}${fmtDuration(left)}</span>`;
  return `<div class="ios-nav th-nav">
      <button class="ios-back"${act('back')} title="${esc(t('Back (Esc)'))}">${I.chevL}${others ? `<span class="ios-count">${others}</span>` : ''}</button>
      <div class="th-who">${iosAvatar(i, 'sm')}<span>${esc(clientName(i))}</span></div>
      <span class="th-navr">${exp}${helpBtn()}</span>
    </div>
    <div class="ios-scroll th-scroll" data-tid="${i.id}" data-n="${parts.length}">${parts.join('')}</div>
    ${compose(game, i)}
    <div class="th-paused${paused ? ' on' : ''}" aria-hidden="${paused ? 'false' : 'true'}">${I.pause}<span>${t('Time is paused while you read')}</span></div>`;
}

function senderCard(i: Inquiry): string {
  if (i.regular) {
    return `<div class="th-card known">${I.star}<div><b>${t('Regular client')}</b><span>${esc(t('{n, plural, one {# previous visit} other {# previous visits}} · saved in your contacts', { n: i.references }))}</span></div></div>`;
  }
  if (i.accountAgeDays < 0) {
    return `<div class="th-card">${I.door}<div><b>${t('Walk-in')}</b><span>${t('No online profile to look up — your doorman relayed this.')}</span></div></div>`;
  }
  // A story order (config/orders.ts): no profile, no references, nothing to check.
  if (i.story) return `<div class="th-card unknown"><p>${t('This sender is not in your contacts.')}</p></div>`;
  return `<div class="th-card unknown">
    <p>${t('This sender is not in your contacts.')}</p>
    <ul>
      <li class="${i.accountAgeDays < 14 ? 'warn' : ''}">${I.clock}${esc(ageText(i.accountAgeDays))}</li>
      <li class="${i.verifiedBadge ? 'ok' : ''}">${i.verifiedBadge ? I.checkCircle : I.xCircle}${i.verifiedBadge ? t('Verified badge') : t('No verified badge')}</li>
      <li class="${i.references ? 'ok' : ''}">${I.people}${esc(t('{n, plural, one {# provider reference} other {# provider references}}', { n: i.references }))}</li>
    </ul>
    <button class="th-junk"${act('decline', { id: i.id })} title="${esc(t('Decline this inquiry'))}">${t('Report Junk')}</button>
  </div>`;
}

function requestCard(game: Game, i: Inquiry): string {
  return `<div class="th-req">
    <div class="th-req-h">${I.clock}${t('Booking request')}</div>
    <div class="th-req-g">
      <div><span>${t('When')}</span><b>${esc(whenLong(i.requestedStart, game.minute))}</b></div>
      <div><span>${t('Length')}</span><b>${esc(durLabel(i.durationH))}</b></div>
      <div><span>${t('Offer')}</span><b>${fmtMoney(i.budget)}</b></div>
      ${i.place ? `<div class="where"><span>${t('Where')}</span><b>${esc(i.place)}</b></div>` : ''}
    </div>
    <div class="th-req-f">${esc(t('{city} · via {platform}', { city: cityName(i.cityId), platform: platformName(i.platformId) }))}</div>
  </div>`;
}

function readNote(i: Inquiry): string {
  // A police tip-off (a favor): someone on the force told you who this is.
  if (i.tip) {
    return `<div class="th-note cop tip">
    <div class="th-note-h">${I.siren}<b>${esc(i.hintBy)}</b>&nbsp;· ${t('tip-off')}<span>${t('certain')}</span></div>
    <p>“${esc(t('That one’s ours. Undercover. Walk away.'))}”</p>
  </div>`;
  }
  return `<div class="th-note ${i.hint}">
    <div class="th-note-h">${I.headset}<b>${esc(i.hintBy)}</b>&nbsp;· ${t('front desk')}<span>${confidence(i.hintSkill)}</span></div>
    <p>“${esc(t(HINT_TEXT[i.hint!]))}”</p>
  </div>`;
}

const typingBubble = () => '<div class="bub in typing"><i></i><i></i><i></i></div>';
const delivered = (at: number) => `<div class="th-dl">${esc(t('Delivered {time}', { time: fmtTime(at) }))}</div>`;

function stepParts(i: Inquiry, st: Step): string[] {
  const dep = Math.round(i.budget * BALANCE.depositShare);
  if (st.kind === 'verify') {
    const ask = i.regular
      ? t('Hi again! Quick ID check before we confirm — house rules 🙏')
      : t('Hi! Before we confirm, could you send a photo ID and a reference from another provider? Safety first 🙏');
    const out = [`<div class="bub out">${esc(ask)}</div>`];
    if (i.pendingAction === 'verify') out.push(delivered(st.at), typingBubble());
    else if (i.verify === 'passed') {
      out.push(
        `<div class="bub in att"><div class="idc"><span class="idc-ph" style="--h:${i.hue}">${I.user}</span><span class="idc-l"><b>${esc(i.handle)}</b><i></i><i></i></span><span class="idc-ok">${I.check}</span></div></div>`,
        `<div class="th-res ok">${I.checkCircle}<span>${esc(t(i.verifyNote))}</span></div>`,
      );
    } else if (i.verify === 'failed') out.push(`<div class="th-res bad">${I.xCircle}<span>${esc(t(i.verifyNote))}</span></div>`);
    return out;
  }
  const out = [
    `<div class="bub out">${esc(t('To hold {time} we take a {share} deposit up front — that’s {amount}. Thanks!', { time: fmtTime(i.requestedStart), share: pct(BALANCE.depositShare), amount: fmtMoney(dep) }))}</div>`,
  ];
  if (i.pendingAction === 'deposit') out.push(delivered(st.at), typingBubble());
  else if (i.deposit === 'paid') {
    out.push(
      `<div class="bub in pay"><span class="pay-ico">${I.dollar}</span><b>${fmtMoney(dep)}</b><span>${t('Deposit · Received')}</span></div>`,
      `<div class="th-res ok">${I.checkCircle}<span>${esc(t(i.depositNote))}</span></div>`,
    );
  } else if (i.deposit === 'refused') out.push(`<div class="th-res bad">${I.xCircle}<span>${esc(t(i.depositNote))}</span></div>`);
  return out;
}

function compose(game: Game, i: Inquiry): string {
  const busy = !!i.pendingAction;
  const dep = Math.round(i.budget * BALANCE.depositShare);
  const chips: string[] = [];
  if (!i.story && i.verify === 'none' && i.pendingAction !== 'verify') {
    const ok = !busy && canCheck(game, i, BALANCE.verifyMinutes);
    const why = busy
      ? t('Wait for their reply first')
      : ok
        ? t('Ask for ID and a provider reference. Exposes most stings and dangerous clients — but some genuine clients find it intrusive and leave.')
        : t('Not enough time before the booking');
    chips.push(
      `<button class="qr"${act('verify', { id: i.id })}${ok ? '' : ' disabled'} title="${esc(why)}">${I.idcard}<span>${t('ID check')}</span><small>${esc(t('{m}m', { m: BALANCE.verifyMinutes }))}</small></button>`,
    );
  }
  if (!i.story && i.deposit === 'none' && i.pendingAction !== 'deposit') {
    const ok = !busy && canCheck(game, i, BALANCE.depositMinutes);
    const why = busy
      ? t('Wait for their reply first')
      : ok
        ? t('Ask for {share} up front. Time-wasters vanish, and if someone still no-shows you keep it.', { share: pct(BALANCE.depositShare) })
        : t('Not enough time before the booking');
    chips.push(
      `<button class="qr"${act('deposit', { id: i.id })}${ok ? '' : ' disabled'} title="${esc(why)}">${I.dollar}<span>${esc(t('Deposit {amount}', { amount: fmtMoney(dep) }))}</span><small>${esc(t('{m}m', { m: BALANCE.depositMinutes }))}</small></button>`,
    );
  }
  return `<div class="ios-compose">
    ${chips.length ? `<div class="qr-row">${chips.join('')}</div>` : ''}
    <div class="cmp-row">
      <button class="cmp decline"${act('decline', { id: i.id })}>${t('Decline')}</button>
      <button class="cmp accept"${act('assign', { id: i.id })}${busy ? ` disabled title="${esc(t('Wait for their reply first'))}"` : ''}>${esc(t('Accept & book'))}</button>
    </div>
  </div>`;
}


// ---------------------------------------------------------------------------
// The chats with people you know: your wife (pinned, always) and Ruby (once she has written)
// ---------------------------------------------------------------------------

/** How she's saved in your contacts: “Wife ❤️”, and “R. Plumbing 🔧” once Ruby has told you what to call her. */
export function chatName(game: Game, who: ChatId): string {
  if (who === 'wife') return `${t(WIFE.contact)} ${WIFE.emoji}`;
  const h = chatState(game.state, 'ruby');
  const told = h && h.answers['ruby-hello'] !== undefined && (!h.outbox.length || h.thread.length > 6);
  return told ? `${t(RUBY.contact)} ${RUBY.emoji}` : RUBY.unnamed;
}

function chatAvatar(who: ChatId, size: 'sm' | 'lg' | 'hero'): string {
  const initial = who === 'wife' ? t(WIFE.contact).trim().charAt(0).toUpperCase() : 'R';
  return `<span class="ios-av ${size} ${who}" style="--h:${(who === 'wife' ? WIFE : RUBY).hue}">${esc(initial)}</span>`;
}

/** A pinned chat, iOS style: a big photo, a blue dot when unread, and the newest message (or "typing") above it. */
function chatPin(game: Game, who: ChatId): string {
  const h = chatState(game.state, who);
  if (who !== 'wife' && !h?.thread.length) return '';
  const unread = homeUnread(game, who);
  const last = h?.thread.at(-1);
  const preview = h?.outbox.length
    ? '<span class="pin-say typing"><i></i><i></i><i></i></span>'
    : unread && last
      ? `<span class="pin-say">${esc(tx(last.text))}</span>`
      : '';
  return `<button class="pin ${who}${unread ? ' unread' : ''}" id="${who}-pin"${act('open-chat', { who })} title="${esc(t('Pinned'))}">${preview}${chatAvatar(who, 'lg')}<span>${esc(chatName(game, who))}</span></button>`;
}

/** A time label between messages, like Messages: "Today 08:12", "Yesterday 21:40", "Day 3 · 09:05". */
function chatStamp(game: Game, m: number): string {
  const d = dayOf(m);
  if (d === game.day) return t('Today {time}', { time: fmtTime(m) });
  if (d === game.day - 1) return t('Yesterday {time}', { time: fmtTime(m) });
  return t('Day {day} · {time}', { day: d, time: fmtTime(m) });
}

function chatThread(game: Game, who: ChatId): string {
  const s = game.state;
  const h = chatState(s, who)!;
  const name = chatName(game, who);
  const others = s.inquiries.filter((x) => !x.seen).length;
  const typing = h.outbox.length > 0;
  const ask: HomeAsk | undefined = h.ask?.until !== undefined ? h.ask : undefined;
  const parts: string[] = [
    `<div class="wf-card">${chatAvatar(who, 'hero')}<b>${esc(name)}</b><span class="wf-sub">${t('Text Message')}</span></div>`,
  ];
  let prev: HomeText | undefined;
  h.thread.forEach((m, i) => {
    if (!prev || m.minute - prev.minute >= 60 || dayOf(m.minute) !== dayOf(prev.minute)) parts.push(`<div class="th-sys">${esc(chatStamp(game, m.minute))}</div>`);
    // Like Messages, only the last bubble of a run from the same person has a tail.
    const next = h.thread[i + 1];
    const cont = next ? next.from === m.from && next.minute - m.minute < 60 : typing && m.from === 'her';
    parts.push(`<div class="bub ${m.from === 'her' ? 'in' : 'out'}${cont ? ' cont' : ''}">${esc(tx(m.text))}</div>`);
    prev = m;
  });
  if (typing) parts.push(typingBubble());
  const last = h.thread.at(-1);
  if (last?.from === 'me') {
    parts.push(`<div class="th-dl">${esc(typing ? t('Read {time}', { time: fmtTime(Math.min(s.minute, last.minute + 1)) }) : t('Delivered'))}</div>`);
  }
  if (!h.thread.length && !typing) parts.push(`<div class="th-sys">${esc(t('No messages yet. She texts during the day.'))}</div>`);
  // The clock is held while you read — except while she's typing, so her messages can arrive.
  const paused = game.held && game.speed > 0 && !typing;
  const left = ask ? ask.until! - s.minute : 0;
  const exp = !ask
    ? ''
    : paused
      ? `<span class="th-exp paused ${urgency(left)}" title="${esc(t('The clock is paused while you read. She’ll stop waiting in {time}.', { time: fmtDuration(left) }))}">${I.pause}${fmtDuration(left)}</span>`
      : `<span class="th-exp ${urgency(left)}" title="${esc(t('She’s waiting for your answer'))}">${I.clock}${fmtDuration(left)}</span>`;
  return `<div class="ios-nav th-nav">
      <button class="ios-back"${act('back')} title="${esc(t('Back (Esc)'))}">${I.chevL}${others ? `<span class="ios-count">${others}</span>` : ''}</button>
      <div class="th-who">${chatAvatar(who, 'sm')}<span>${esc(name)}</span></div>
      <span class="th-navr">${exp}${helpBtn()}</span>
    </div>
    <div class="ios-scroll th-scroll wf-thread" data-tid="${who}" data-n="${parts.length}">${parts.join('')}</div>
    ${chatCompose(who, typing ? undefined : ask)}
    <div class="th-paused${paused ? ' on' : ''}" aria-hidden="${paused ? 'false' : 'true'}">${I.pause}<span>${t('Time is paused while you read')}</span></div>`;
}

/** The keyboard's suggestion bar holds your possible answers when she asks something. */
function chatCompose(who: ChatId, ask: HomeAsk | undefined): string {
  const bar = ask
    ? `<div class="qt">${ask.replies.map((r, i) => `<button class="qt-s"${act('chat-reply', { who, i })} title="${esc(tx(r.text))}">${esc(tx(r.label))}</button>`).join('')}</div>`
    : '';
  const hint = ask ? t('Tap a suggestion to answer') : t('When she asks you something, possible answers appear here');
  return `<div class="ios-compose wf-compose">${bar}<div class="im-row"><span class="im-plus">${I.plus}</span><span class="im-field" title="${esc(hint)}">${t('Text Message')}</span></div></div>`;
}

// ---------------------------------------------------------------------------
// "Who sees them?" sheet
// ---------------------------------------------------------------------------

function assignSheet(game: Game, i: Inquiry): string {
  const end = i.requestedStart + i.durationH * 60;
  const best = autoAssignCompanion(game, i);
  const ok: string[] = [];
  const off: string[] = [];
  const comps = game.companionsIn(i.cityId).sort((a, b) => (a.id === best ? -1 : b.id === best ? 1 : 0));
  for (const c of comps) {
    // Where this booking would really happen: their own venue, or a driver's ride to a free room elsewhere.
    const planned = planInquiry(game, c, i);
    const home = game.venue(c.venueId);
    const blocked = !planned.ok;
    const notes: string[] = [];
    let fuel = 0;
    if (!planned.ok) notes.push(`<span class="as-why">${esc(planned.reason)}</span>`);
    else {
      const { venue, ride, driver } = planned.plan;
      if (ride) {
        fuel = rideCost(i.cityId);
        notes.push(`<span class="as-ride">${I.car}${esc(t('{driver} drives them to {venue} · {m} min each way', { driver: driver?.name ?? '', venue: venue.name, m: ride.minutes }))}</span>`);
      }
      if (c.energy < BALANCE.exhaustedEnergy) notes.push(`<span class="as-warn">${t('Exhausted — the client will notice')}</span>`);
      else if (!i.place && effectiveClass(venue) < i.tier) notes.push(`<span class="as-warn">${esc(t('A {tier} client may find {venue} too modest', { tier: t(TIERS[i.tier].name).toLowerCase(), venue: venue.name }))}</span>`);
    }
    const house = Math.round(i.budget * (1 - c.cut)) - fuel;
    const houseTitle = fuel ? t('What the house keeps, after {fuel} of fuel', { fuel: fmtMoney(fuel) }) : t('What the house keeps');
    const html = `<li class="as-row ${blocked ? 'off' : ''}" id="as-${c.id}"${blocked ? '' : act('accept', { id: i.id, c: c.id })}>
      ${avatar(c.name, hashHue(c.name), 'ios-av')}
      <div class="as-main"><span class="as-t"><b>${esc(c.name)}</b>${c.id === best ? `<em class="as-best">${t('Suggested')}</em>` : ''}</span>
        <span class="as-sub">${home ? esc(home.name) : '—'} · ⚡${Math.round(c.energy)} · ♥${Math.round(c.morale)}</span>${notes.join('')}</div>
      ${blocked ? '' : `<span class="as-house" title="${esc(houseTitle)}">+${fmtMoney(house)}</span>${I.chevR}`}
    </li>`;
    (blocked ? off : ok).push(html);
  }
  return `<div class="ios-sheet-bg"${act('unassign')}></div>
    <div class="ios-sheet">
      <div class="sheet-grab"></div>
      <div class="sheet-nav"><button class="ios-link"${act('unassign')}>${t('Cancel')}</button><b>${esc(t('Book {client}', { client: clientName(i) }))}</b><span></span></div>
      <p class="sheet-sub">${esc(whenLong(i.requestedStart, game.minute))} – ${fmtTime(end)} · ${fmtMoney(i.budget)}</p>
      <div class="sheet-scroll">
        ${ok.length ? `<div class="ios-gl">${t('AVAILABLE')}</div><ul class="ios-group">${ok.join('')}</ul>` : ''}
        ${off.length ? `<div class="ios-gl">${t('UNAVAILABLE')}</div><ul class="ios-group">${off.join('')}</ul>` : ''}
        ${comps.length ? '' : `<p class="ios-gf">${t('You have no companions in this city yet.')}</p>`}
        <p class="ios-gf">${t('Amounts show what the house keeps after each companion’s cut.')}</p>
      </div>
    </div>`;
}

function banner(ui: UIState): string {
  const b = ui.phoneBanner;
  if (!b) return '';
  return `<div class="ios-banner${b.chat ? ` ${b.chat}` : ''}" id="ib-${b.chat ?? b.id}"${b.chat ? act('open-chat', { who: b.chat }) : b.id > 0 ? act('open-inq', { id: b.id }) : ''}>
    <span class="ib-ico">${I.bubble}</span>
    <div class="ib-main"><div class="ib-top"><span>${t('MESSAGES')}</span><span>${t('now')}</span></div><b>${esc(b.handle)}</b><p>${esc(b.text)}</p></div>
  </div>`;
}
