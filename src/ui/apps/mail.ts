import { STORY_PAYEES } from '../../config/story';
import { N_, t, tx, type Text } from '../../i18n';
import type { Game } from '../../sim/game';
import type { MailMessage, MailTab } from '../../sim/types';
import { dayOf, fmtMoney, fmtTime, initials } from '../../util/format';
import { act, confirmBtn, esc } from '../html';
import { I } from '../icons';
import type { Ctx, UIState } from '../state';
import { dayLong, weekdayOf, whenLong } from './common';

/** Unread messages in the Primary tab (drives the taskbar badge, like Gmail). */
export function unreadMail(game: Game): number {
  return (game.state.mail ?? []).filter((m) => !m.read && m.tab === 'primary').length;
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
  const f = ui.mailFolder;
  if (f === 'inbox') return all.filter((m) => m.tab === ui.mailTab);
  if (f === 'starred') return all.filter((m) => m.starred);
  if (f === 'sent') return all.filter((m) => m.replied !== undefined && !m.autoReplied && !!tx(m.replies?.[m.replied]?.text));
  if (f === 'waiting') return all.filter(needsReply);
  if (f.startsWith('label:')) return all.filter((m) => m.labels.includes(f.slice(6)));
  return all;
}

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
  return `<div class="gm">
    <header class="gm-top">
      <span class="gm-ico">${I.menu}</span>
      <span class="gm-logo">${I.mail}<b><i>v</i>mail</b></span>
      <div class="gm-search">${I.search}<span>${t('Search mail')}</span><span class="gm-sp"></span>${I.filter}</div>
      <span class="gm-sp"></span>
      <button class="gm-ico${ui.help === 'mail' ? ' on' : ''}"${act('help', { app: 'mail' })} title="${esc(t('Support — help with Vmail (F1)'))}">${I.help}</button><span class="gm-ico" title="${esc(t('Settings'))}">${I.gear}</span>
      <span class="gm-me" title="manager@velvet.vos">M</span>
    </header>
    <div class="gm-main">
      <aside class="gm-side">
        <button class="gm-compose" disabled title="${esc(t('In this story you answer emails; you don’t start them'))}">${I.edit}<span>${t('Compose')}</span></button>
        ${folder('inbox', I.folder, t('Inbox'), unread)}
        ${folder('waiting', I.clock, t('Awaiting reply'), waiting)}
        ${folder('starred', I.star, t('Starred'))}
        ${folder('sent', I.up, t('Sent'))}
        <div class="gm-side-h">${t('Labels')}</div>
        ${FOLDER_LABELS.map((l) => folder(`label:${l}`, '', t(l), 0, LABEL_COLOR[l])).join('')}
      </aside>
      <section class="gm-content">${sel ? reading(game, ui, sel) : listView(game, ui, filtered(all, ui), all)}</section>
    </div>
  </div>`;
}

function listView(game: Game, ui: UIState, list: MailMessage[], all: MailMessage[]): string {
  const tabs: [MailTab, string, string][] = [
    ['primary', I.folder, t('Primary')],
    ['promotions', I.tag, t('Promotions')],
    ['updates', I.info, t('Updates')],
  ];
  const tabBar =
    ui.mailFolder === 'inbox'
      ? `<div class="gm-tabs">${tabs
          .map(([id, icon, label]) => {
            const n = all.filter((m) => m.tab === id && !m.read).length;
            return `<button class="gm-tab ${id}${ui.mailTab === id ? ' on' : ''}"${act('mail-tab', { t: id })}>${icon}<span>${label}</span>${n ? `<em>${esc(t('{n} new', { n }))}</em>` : ''}</button>`;
          })
          .join('')}</div>`
      : '';
  const rows = list
    .map((m) => {
      const flags = [
        needsReply(m) ? `<span class="gm-flag reply">${t('Reply needed')}</span>` : '',
        m.payment?.status === 'open'
          ? `<span class="gm-flag pay">${esc(t('{amount} due Day {day}', { amount: fmtMoney(m.payment.amount - m.payment.paid), day: dayOf(m.payment.due - 1) }))}</span>`
          : '',
      ].join('');
      return `<div class="gm-row${m.read ? '' : ' unread'}" id="mail-${m.id}"${act('mail-open', { id: m.id })}>
        <span class="gm-chk"></span>
        <button class="gm-star${m.starred ? ' on' : ''}"${act('mail-star', { id: m.id })} title="${esc(m.starred ? t('Starred') : t('Not starred'))}">${I.star}</button>
        <span class="gm-from">${esc(m.from)}</span>
        <span class="gm-subj">${m.labels.filter((l) => l !== 'Decision' && l !== 'Payment').map(chip).join('')}<b>${esc(tx(m.subject))}</b><span class="gm-snip"> — ${esc(snippet(m.body))}</span></span>
        <span class="gm-flags">${flags}</span>
        <span class="gm-date">${esc(when(game, m.minute))}</span>
      </div>`;
    })
    .join('');
  return `<div class="gm-list">
    <div class="gm-tool"><span class="gm-chk"></span>${I.chevD}<span class="gm-ico sm" title="${esc(t('Refresh'))}">${I.refresh}</span><span class="gm-ico sm">${I.more}</span><span class="gm-sp"></span><span class="gm-count">${
      list.length ? esc(t('1–{n} of {n}', { n: list.length })) : '0'
    }</span></div>
    ${tabBar}
    <div class="gm-rows">${rows || `<div class="gm-empty">${I.mail}<b>${t('Nothing here')}</b><span>${ui.mailFolder === 'waiting' ? t('You’re all caught up — no decisions waiting.') : t('No conversations in this view.')}</span></div>`}</div>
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

function reading(game: Game, ui: UIState, m: MailMessage): string {
  const s = game.state;
  const d = dayOf(m.minute);
  const stamp = t('{weekday}, Day {day}, {time}', { weekday: dayLong(weekdayOf(d)), day: d, time: fmtTime(m.minute) });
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
  return `<div class="gm-read">
    <div class="gm-tool"><button class="gm-ico sm"${act('mail-back')} title="${esc(t('Back to list'))}">${I.chevL}</button><span class="gm-ico sm" title="${esc(t('Archive'))}">${I.folder}</span><span class="gm-ico sm" title="${esc(t('Report spam'))}">${I.warn}</span><span class="gm-ico sm" title="${esc(t('Delete'))}">${I.bin}</span><span class="gm-sp"></span></div>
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
