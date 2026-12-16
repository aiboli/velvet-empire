import { STORY_PAYEES } from '../../config/story';
import { N_, t, tx, type Text } from '../../i18n';
import type { Game } from '../../sim/game';
import type { MailMessage, MailTab } from '../../sim/types';
import { dayOf, fmtMoney, fmtTime, initials } from '../../util/format';
import { act, confirmBtn, esc } from '../html';
import { I } from '../icons';
import { isMobile } from '../mobile';
import type { Ctx, UIState } from '../state';
import { dayLong, weekdayOf, whenLong } from './common';

/** Unread messages in the Primary tab (drives the taskbar badge, like Gmail). */
export function unreadMail(game: Game): number {
  return (game.state.mail ?? []).filter((m) => !m.read && !m.archived && m.tab === 'primary').length;
}

/** Label colours, keyed by the label's English name (labels are shown translated). */
const LABEL_COLOR: Record<string, string> = {
  Story: '#8e24aa',
  'Side plot': '#5e35b1',
  'Chapter end': '#3949ab',
  Decision: '#d93025',
  Payment: '#e37400',
  Staff: '#188038',
  Bank: '#1a73e8',
  Hirewire: '#0a66c2',
  Favor: '#b8860b',
  Bills: '#00897b',
};
// Label names are English source text; Hirewire is a brand and stays as it is.
const LABEL_NAMES = [N_('Story'), N_('Side plot'), N_('Chapter end'), N_('Decision'), N_('Payment'), N_('Staff'), N_('Bank'), N_('Favor'), N_('Bills')];
void LABEL_NAMES;
const FOLDER_LABELS = ['Story', 'Bills', 'Favor', 'Staff', 'Bank', 'Hirewire'];

const chip = (l: string) => `<span class="gm-label" style="--lc:${LABEL_COLOR[l] ?? '#5f6368'}">${esc(t(l))}</span>`;

const TABS: readonly [MailTab, string, string][] = [
  ['primary', I.inbox, N_('Primary')],
  ['promotions', I.tag, N_('Promotions')],
  ['updates', I.info, N_('Updates')],
];
const FOLDERS: readonly [string, string, string][] = [
  ['waiting', I.clock, N_('Awaiting reply')],
  ['starred', I.star, N_('Starred')],
  ['sent', I.up, N_('Sent')],
  ['all', I.mail, N_('All mail')],
];

function when(game: Game, m: number) {
  return dayOf(m) === game.day ? fmtTime(m) : t('Day {day}', { day: dayOf(m) });
}

function snippet(body: Text) {
  const s = tx(body).replace(/\s+/g, ' ').trim();
  return s.length > 110 ? `${s.slice(0, 108)}…` : s;
}

function needsReply(m: MailMessage) {
  return !!m.replies?.length && m.replied === undefined && !m.settled;
}

function filtered(all: MailMessage[], ui: UIState): MailMessage[] {
  if (ui.mailQ !== null) {
    const words = ui.mailQ.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return all.filter((m) => {
      const text = [m.from, m.fromAddr, tx(m.subject), tx(m.body), ...m.labels.map((l) => t(l))].join(' ').toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }
  const f = ui.mailFolder;
  if (f === 'inbox') return all.filter((m) => !m.archived && m.tab === ui.mailTab);
  if (f === 'starred') return all.filter((m) => m.starred);
  if (f === 'sent') return all.filter((m) => m.replied !== undefined && !m.autoReplied && !!tx(m.replies?.[m.replied]?.text));
  if (f === 'waiting') return all.filter(needsReply);
  if (f.startsWith('label:')) return all.filter((m) => m.labels.includes(f.slice(6)));
  return all;
}

/** The list being shown, for its heading and to know when it changed. */
function viewName(ui: UIState): string {
  const f = ui.mailFolder;
  if (f === 'inbox') return t(TABS.find((x) => x[0] === ui.mailTab)![2]);
  return t(f.startsWith('label:') ? f.slice(6) : FOLDERS.find((x) => x[0] === f)?.[2] ?? 'All mail');
}

/** The search box: typing searches as you go. */
const searchBox = (ui: UIState, hint: string) =>
  `<input data-input="mail-q" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" spellcheck="false" placeholder="${esc(hint)}" aria-label="${esc(hint)}" value="${esc(ui.mailQ ?? '')}">`;

const emptyNote = (ui: UIState) =>
  `<div class="gm-empty">${ui.mailQ !== null ? I.search : I.mail}<b>${ui.mailQ !== null ? t('No matches') : t('Nothing here')}</b><span>${
    ui.mailQ !== null
      ? t('No emails matched your search.')
      : ui.mailFolder === 'waiting'
        ? t('You’re all caught up — no decisions waiting.')
        : t('No conversations in this view.')
  }</span></div>`;

const flagsOf = (m: MailMessage) =>
  [
    needsReply(m) ? `<span class="gm-flag reply">${t('Reply needed')}</span>` : '',
    m.payment?.status === 'open'
      ? `<span class="gm-flag pay">${esc(t('{amount} due Day {day}', { amount: fmtMoney(m.payment.amount - m.payment.paid), day: dayOf(m.payment.due - 1) }))}</span>`
      : '',
  ].join('');

const snack = (ui: UIState) =>
  ui.mailSnack ? `<div class="gm-snack" role="status"><span>${esc(ui.mailSnack.text)}</span><button${act('mail-undo')}>${t('Undo')}</button></div>` : '';

/** Vmail: a Gmail-style mailbox where the story arrives and decisions are made by replying. */
export function renderMail({ game, ui }: Ctx): string {
  const s = game.state;
  const all = [...(s.mail ?? [])].reverse();
  const sel = ui.mailSel !== null ? all.find((m) => m.id === ui.mailSel) : undefined;
  const unread = unreadMail(game);
  const waiting = all.filter(needsReply).length;
  const folder = (id: string, icon: string, label: string, count = 0, color = '') =>
    `<button class="gm-f${ui.mailFolder === id ? ' on' : ''}"${act('mail-folder', { f: id })}>${
      color ? `<i class="gm-dot" style="--lc:${color}"></i>` : icon
    }<span>${esc(label)}</span>${count ? `<b>${count}</b>` : ''}</button>`;
  const folders = FOLDERS.map(([id, icon, name]) => folder(id, icon, t(name), id === 'waiting' ? waiting : 0)).join('');
  const labels = `<div class="gm-side-h">${t('Labels')}</div>
        ${FOLDER_LABELS.map((l) => folder(`label:${l}`, '', t(l), 0, LABEL_COLOR[l])).join('')}`;
  if (isMobile()) return phoneMail(game, ui, all, sel, folders + labels);
  return `<div class="gm">
    <header class="gm-top">
      <span class="gm-ico">${I.menu}</span>
      <span class="gm-logo">${I.mail}<b><i>v</i>mail</b></span>
      <label class="gm-search">${I.search}${searchBox(ui, t('Search mail'))}${ui.mailQ !== null ? `<button class="gm-ico sm"${act('mail-search-off')} title="${esc(t('Clear search'))}">${I.x}</button>` : ''}</label>
      <span class="gm-sp"></span>
      <button class="gm-ico${ui.help === 'mail' ? ' on' : ''}"${act('help', { app: 'mail' })} title="${esc(t('Support — help with Vmail (F1)'))}">${I.help}</button><span class="gm-ico" title="${esc(t('Settings'))}">${I.gear}</span>
      <span class="gm-me" title="manager@velvet.vos">M</span>
    </header>
    <div class="gm-main">
      <aside class="gm-side">
        <button class="gm-compose" disabled title="${esc(t('In this story you answer emails; you don’t start them'))}">${I.edit}<span>${t('Compose')}</span></button>
        ${folder('inbox', I.inbox, t('Inbox'), unread)}
        ${folders}
        ${labels}
      </aside>
      <section class="gm-content">${sel ? reading(game, ui, sel) : listView(game, ui, filtered(all, ui), all)}</section>
    </div>
    ${snack(ui)}
  </div>`;
}

function tabBar(ui: UIState, all: MailMessage[], phone = false): string {
  const i = TABS.findIndex((x) => x[0] === ui.mailTab);
  return `<div class="gm-tabs"${phone ? ` style="--i:${i}"` : ''}>${TABS.map(([id, icon, label]) => {
    const n = all.filter((m) => m.tab === id && !m.read && !m.archived).length;
    const badge = !n ? '' : phone ? `<em aria-label="${esc(t('{n} new', { n }))}">${n > 99 ? '99+' : n}</em>` : `<em>${esc(t('{n} new', { n }))}</em>`;
    return `<button class="gm-tab ${id}${ui.mailTab === id ? ' on' : ''}"${act('mail-tab', { t: id })}>${phone ? '' : icon}<span>${t(label)}</span>${badge}</button>`;
  }).join('')}</div>`;
}

// ------------------------------------------------------------------------------- on a phone

/**
 * Vmail in your hand, after today's mail apps: a search pill on top that slides away as you read
 * down the list, three even tabs, the folders in a drawer, rows that swipe, and an email that slides
 * in over the list (which stays put underneath). The gestures are in
 * ui/mailTouch.ts; everything they do can also be tapped.
 */
function phoneMail(game: Game, ui: UIState, all: MailMessage[], sel: MailMessage | undefined, folders: string): string {
  const list = filtered(all, ui);
  const picked = ui.mailPick.filter((id) => all.some((m) => m.id === id));
  const searching = ui.mailQ !== null;
  const tabs = ui.mailFolder === 'inbox' && !searching;
  const waiting = all.filter(needsReply);
  const next = waiting[waiting.length - 1];
  const unreadPick = picked.some((id) => !all.find((m) => m.id === id)!.read);
  const inboxPick = picked.some((id) => !all.find((m) => m.id === id)!.archived);
  const bar = picked.length
    ? `<div class="gmm-bar pick">
        <button class="gm-ico"${act('mail-pick-off')} aria-label="${esc(t('Clear selection'))}">${I.x}</button><b>${picked.length}</b><span class="gm-sp"></span>
        <button class="gm-ico"${act('mail-archive', { to: inboxPick ? 1 : 0 })} aria-label="${esc(inboxPick ? t('Archive') : t('Move to Inbox'))}">${inboxPick ? I.archive : I.inbox}</button>
        <button class="gm-ico"${act('mail-read', { to: unreadPick ? 1 : 0 })} aria-label="${esc(unreadPick ? t('Mark as read') : t('Mark as unread'))}">${unreadPick ? I.mailOpen : I.mailNew}</button>
        <button class="gm-ico"${act('mail-star-picked')} aria-label="${esc(t('Star'))}">${I.star}</button>
      </div>`
    : `<div class="gmm-bar">
        <div class="gmm-pill">
          ${
            searching
              ? `<button class="gm-ico"${act('mail-search-off')} aria-label="${esc(t('Back to list'))}">${I.chevL}</button>`
              : `<button class="gm-ico"${act('mail-drawer', { on: 1 })} aria-label="${esc(t('Folders'))}">${I.menu}</button>`
          }
          ${searchBox(ui, t('Search in mail'))}
          ${
            searching
              ? ui.mailQ
                ? `<button class="gm-ico"${act('mail-search-clear')} aria-label="${esc(t('Clear search'))}">${I.x}</button>`
                : ''
              : `<button class="gm-ico"${act('help', { app: 'mail' })} aria-label="${esc(t('Help'))}">${I.help}</button><span class="gm-me">M</span>`
          }
        </div>
      </div>`;
  const rows = list.map((m) => phoneRow(game, m, picked)).join('');
  const view = searching ? 'search' : `${ui.mailFolder}-${ui.mailFolder === 'inbox' ? ui.mailTab : ''}`;
  const ideas = [FOLDERS[0], FOLDERS[1]]
    .map(([id, icon, name]) => `<button${act('mail-folder', { f: id })}>${icon}${esc(t(name))}</button>`)
    .concat(FOLDER_LABELS.map((l) => `<button${act('mail-folder', { f: `label:${l}` })}><i class="gm-dot" style="--lc:${LABEL_COLOR[l]}"></i>${esc(t(l))}</button>`))
    .join('');
  const body =
    searching && !ui.mailQ!.trim()
      ? `<div class="gmm-ideas"><h4>${t('Jump to')}</h4><div>${ideas}</div></div>`
      : `${tabs ? '' : `<h3 class="gmm-title">${esc(searching ? t('{n, plural, one {# result} other {# results}}', { n: list.length }) : viewName(ui))}</h3>`}${rows || emptyNote(ui)}`;
  return `<div class="gm m${ui.mailDrawer ? ' drawer' : ''}${sel ? ' reading' : ''}${tabs ? ' tabbed' : ''}${picked.length ? ' picking' : ''}">
    <div class="gm-page">
      <div class="gm-rows" data-view="${esc(view)}"><div class="gmm-view" id="gmv-${esc(view.replace(/\W+/g, '-'))}">${body}</div></div>
      <header class="gmm-head">${bar}${tabs ? tabBar(ui, all, true) : ''}</header>
      ${
        next && !picked.length && !searching && ui.mailFolder !== 'waiting'
          ? `<button class="gmm-fab"${act('mail-open', { id: next.id })} aria-label="${esc(t('Awaiting reply'))}">${I.edit}<span>${t('Reply')}</span><em>${waiting.length}</em></button>`
          : ''
      }
    </div>
    ${sel ? phoneReading(game, ui, sel) : ''}
    <div class="gmm-scrim"${act('mail-drawer', { on: 0 })}></div>
    <aside class="gm-side">
      <div class="gm-logo">${I.mail}<b><i>v</i>mail</b></div>
      ${TABS.map(([id, icon, name]) => {
        const n = all.filter((m) => m.tab === id && !m.read && !m.archived).length;
        return `<button class="gm-f${ui.mailFolder === 'inbox' && ui.mailTab === id ? ' on' : ''}"${act('mail-tab', { t: id })}>${icon}<span>${t(name)}</span>${n ? `<b>${n}</b>` : ''}</button>`;
      }).join('')}
      <hr>
      ${folders}
    </aside>
    ${snack(ui)}
  </div>`;
}

function phoneRow(game: Game, m: MailMessage, picked: number[]): string {
  const on = picked.includes(m.id);
  const flags = flagsOf(m);
  const labels = m.labels.filter((l) => l !== 'Decision' && l !== 'Payment').map(chip).join('');
  // With some ticked, a tap anywhere on a row ticks it too.
  return `<div class="gm-row${m.read ? '' : ' unread'}${on ? ' on' : ''}" id="mail-${m.id}" data-mail="${m.id}" data-arch="${m.archived ? 1 : 0}" data-unread="${m.read ? 0 : 1}"${act(picked.length ? 'mail-pick' : 'mail-open', { id: m.id })}>
    <div class="gmm-under"><span class="r">${m.archived ? I.inbox : I.archive}</span><span class="l">${m.read ? I.mailNew : I.mailOpen}</span></div>
    <div class="gmm-in">
      <button class="gmm-av"${act('mail-pick', { id: m.id })} aria-label="${esc(t('Select'))}" aria-pressed="${on}"><span class="gm-av" style="--h:${m.hue}">${on ? I.check : esc(initials(m.from))}</span></button>
      <div class="gmm-txt">
        <div><span class="gm-from">${esc(m.from)}</span><span class="gm-date">${esc(when(game, m.minute))}</span></div>
        <div><span class="gm-subj">${esc(tx(m.subject))}</span></div>
        <div><span class="gm-snip">${esc(snippet(m.body))}</span></div>
        ${flags || labels ? `<div class="gm-flags">${flags}${labels}</div>` : ''}
      </div>
      <button class="gm-star${m.starred ? ' on' : ''}"${act('mail-star', { id: m.id })} aria-label="${esc(m.starred ? t('Starred') : t('Not starred'))}">${I.star}</button>
    </div>
  </div>`;
}

function phoneReading(game: Game, ui: UIState, m: MailMessage): string {
  const d = dayOf(m.minute);
  const r = thread(game, ui, m);
  const last = m.replies?.[m.replies.length - 1];
  return `<section class="gm-read" id="mail-read-${m.id}">
    <div class="gm-tool">
      <button class="gm-ico"${act('mail-back')} aria-label="${esc(t('Back to list'))}">${I.chevL}</button><span class="gm-sp"></span>
      <button class="gm-ico"${act('mail-archive', { id: m.id, to: m.archived ? 0 : 1 })} aria-label="${esc(m.archived ? t('Move to Inbox') : t('Archive'))}">${m.archived ? I.inbox : I.archive}</button>
      <button class="gm-ico"${act('mail-read', { id: m.id, to: 0 })} aria-label="${esc(t('Mark as unread'))}">${I.mailNew}</button>
      <button class="gm-ico"${act('help', { app: 'mail' })} aria-label="${esc(t('Help'))}">${I.help}</button>
    </div>
    <div class="gm-thread">
      <div class="gmm-subj"><h2>${esc(tx(m.subject))} ${m.labels.map(chip).join('')}</h2><button class="gm-star${m.starred ? ' on' : ''}"${act('mail-star', { id: m.id })} aria-label="${esc(m.starred ? t('Starred') : t('Not starred'))}">${I.star}</button></div>
      <div class="gm-msg">
        <div class="gm-msg-h">
          <span class="gm-av" style="--h:${m.hue}">${esc(initials(m.from))}</span>
          <div class="gm-who"><b>${esc(m.from)}</b><span class="gm-time">${esc(d === game.day ? fmtTime(m.minute) : t('Day {day}, {time}', { day: d, time: fmtTime(m.minute) }))}</span><small>${esc(m.fromAddr)}</small></div>
        </div>
        <div class="gm-body">${paragraphs(tx(m.body))}</div>
        ${r.files}${r.pay}
      </div>
      ${r.answer}
      ${
        r.choose
          ? `<button class="gmm-jump"${act('mail-to-reply')}>${I.reply}<span><b>${t('Reply')}</b>${
              m.expires && last ? `<small>${esc(t('By {when}', { when: whenLong(m.expires, game.state.minute) }))}</small>` : ''
            }</span>${I.down}</button>`
          : ''
      }
      ${r.choose}
    </div>
  </section>`;
}

// ------------------------------------------------------------------------------- on a desktop

function listView(game: Game, ui: UIState, list: MailMessage[], all: MailMessage[]): string {
  const rows = list
    .map(
      (m) => `<div class="gm-row${m.read ? '' : ' unread'}" id="mail-${m.id}"${act('mail-open', { id: m.id })}>
        <span class="gm-chk"></span>
        <button class="gm-star${m.starred ? ' on' : ''}"${act('mail-star', { id: m.id })} title="${esc(m.starred ? t('Starred') : t('Not starred'))}">${I.star}</button>
        <span class="gm-from">${esc(m.from)}</span>
        <span class="gm-subj">${m.labels.filter((l) => l !== 'Decision' && l !== 'Payment').map(chip).join('')}<b>${esc(tx(m.subject))}</b><span class="gm-snip"> — ${esc(snippet(m.body))}</span></span>
        <span class="gm-flags">${flagsOf(m)}</span>
        <span class="gm-date">${esc(when(game, m.minute))}</span>
      </div>`,
    )
    .join('');
  return `<div class="gm-list">
    <div class="gm-tool"><span class="gm-chk"></span>${I.chevD}<span class="gm-ico sm" title="${esc(t('Refresh'))}">${I.refresh}</span><span class="gm-ico sm">${I.more}</span><span class="gm-sp"></span><span class="gm-count">${
      list.length ? esc(t('1–{n} of {n}', { n: list.length })) : '0'
    }</span></div>
    ${ui.mailFolder === 'inbox' && ui.mailQ === null ? tabBar(ui, all) : ''}
    <div class="gm-rows">${rows || emptyNote(ui)}</div>
  </div>`;
}

function paragraphs(body: string) {
  return body
    .split(/\n{2,}/)
    .map((p) => {
      const lines = p.split('\n');
      if (lines.every((l) => l.startsWith('•'))) return `<ul>${lines.map((l) => `<li>${esc(l.replace(/^•\s*/, ''))}</li>`).join('')}</ul>`;
      return `<p>${lines.map(esc).join('<br>')}</p>`;
    })
    .join('');
}

/** What comes under an email's text: its files and bill, your answer, or the replies to choose from. */
function thread(game: Game, ui: UIState, m: MailMessage): { files: string; pay: string; answer: string; choose: string } {
  const s = game.state;
  const files = m.attachments?.length
    ? `<div class="gm-files">${m.attachments
        .map((f) => `<span class="gm-file ${f.endsWith('.pdf') ? 'pdf' : 'img'}"><i>${f.endsWith('.pdf') ? 'PDF' : 'IMG'}</i>${esc(f)}</span>`)
        .join('')}</div>`
    : '';
  let pay = '';
  if (m.payment) {
    const p = m.payment;
    const payee = STORY_PAYEES[p.payee]?.name ?? p.payee;
    const status =
      p.status === 'paid'
        ? `<span class="gm-pay-st paid">${I.checkCircle}${t('Paid')}</span>`
        : p.status === 'missed'
          ? `<span class="gm-pay-st missed">${t('Missed deadline')}</span>`
          : p.status === 'cancelled'
            ? `<span class="gm-pay-st">${t('Withdrawn')}</span>`
            : `<button class="gm-paybtn"${act('bank-pay', { payee: `p:${p.payee}`, amount: p.amount - p.paid, memo: tx(m.subject).slice(0, 40) })}>${t('Pay with Liberty Crest')}</button>`;
    const due = t('To {payee} · due {when}', { payee, when: whenLong(p.due - 1, s.minute) });
    const sofar = p.paid && p.status === 'open' ? ` · ${t('{amount} paid so far', { amount: fmtMoney(p.paid) })}` : '';
    pay = `<div class="gm-pay ${p.status}">
      <span class="gm-pay-logo">${I.bank}</span>
      <div><b>${esc(t('Payment request · {amount}', { amount: fmtMoney(p.amount) }))}</b><span>${esc(due + sofar)}</span></div>
      ${status}
    </div>`;
  }
  let answer = '';
  if (m.replies && m.replied !== undefined) {
    const r = m.replies[m.replied];
    const at = m.repliedAt ?? m.minute;
    const text = tx(r.text);
    answer = text
      ? `<div class="gm-msg me"><div class="gm-msg-h"><span class="gm-av me">M</span><div class="gm-who"><b>${t('me')}</b><small>${esc(t('to {name}', { name: m.from }))}</small></div><span class="gm-time">${esc(t('Day {day}, {time}', { day: dayOf(at), time: fmtTime(at) }))}</span></div>
          <div class="gm-body"><p>${esc(text)}</p>${m.autoReplied ? `<p class="gm-note">${t('Sent automatically — you didn’t reply before the deadline.')}</p>` : ''}</div></div>`
      : `<div class="gm-noreply">${m.autoReplied ? t('The deadline passed without a reply.') : t('You chose not to reply.')}</div>`;
  }
  if (m.settled && m.replied === undefined) answer = `<div class="gm-noreply">${t('Settled by your payment — no reply needed.')}</div>`;
  const last = m.replies?.[m.replies.length - 1];
  const choose =
    m.replies && needsReply(m)
      ? `<div class="gm-smart">
          <div class="gm-smart-h">${I.sparkle}<b>${t('Choose your reply')}</b>${m.expires && last ? `<span>${esc(t('Reply by {when} — otherwise “{reply}”', { when: whenLong(m.expires, s.minute), reply: tx(last.label) }))}</span>` : ''}</div>
          <div class="gm-chips">${m.replies
            .map((r, i) => confirmBtn(ui, `mail-${m.id}-${i}`, esc(tx(r.label)), 'mail-reply', { id: m.id, i }, 'gm-chip', esc(t('Send “{reply}”?', { reply: tx(r.label) }))))
            .join('')}</div>
        </div>`
      : '';
  return { files, pay, answer, choose };
}

function reading(game: Game, ui: UIState, m: MailMessage): string {
  const d = dayOf(m.minute);
  const stamp = t('{weekday}, Day {day}, {time}', { weekday: dayLong(weekdayOf(d)), day: d, time: fmtTime(m.minute) });
  const { files, pay, answer, choose } = thread(game, ui, m);
  return `<div class="gm-read">
    <div class="gm-tool"><button class="gm-ico sm"${act('mail-back')} title="${esc(t('Back to list'))}">${I.chevL}</button><button class="gm-ico sm"${act('mail-archive', { id: m.id, to: m.archived ? 0 : 1 })} title="${esc(m.archived ? t('Move to Inbox') : t('Archive'))}">${m.archived ? I.inbox : I.archive}</button><button class="gm-ico sm"${act('mail-read', { id: m.id, to: 0 })} title="${esc(t('Mark as unread'))}">${I.mailNew}</button><span class="gm-sp"></span></div>
    <div class="gm-thread">
      <h2 class="gm-subject">${esc(tx(m.subject))}${m.labels.map(chip).join('')}</h2>
      <div class="gm-msg">
        <div class="gm-msg-h">
          <span class="gm-av" style="--h:${m.hue}">${esc(initials(m.from))}</span>
          <div class="gm-who"><b>${esc(m.from)}</b> <span>&lt;${esc(m.fromAddr)}&gt;</span><small>${t('to me')} ${I.chevD}</small></div>
          <span class="gm-time">${esc(stamp)}</span>
          <button class="gm-star${m.starred ? ' on' : ''}"${act('mail-star', { id: m.id })}>${I.star}</button>
        </div>
        <div class="gm-body">${paragraphs(tx(m.body))}</div>
        ${files}${pay}
      </div>
      ${answer}${choose}
      <div class="gm-replybar"><button disabled title="${esc(t('Use the suggested replies above'))}">${I.chevL}${t('Reply')}</button><button disabled title="${esc(t('Forwarding is disabled for confidential mail'))}">${t('Forward')}${I.chevR}</button></div>
    </div>
  </div>`;
}
