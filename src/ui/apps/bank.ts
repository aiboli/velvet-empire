import { BALANCE } from '../../config/game';
import { CITY_ORDER } from '../../config/cities';
import { AD_PLATFORMS } from '../../config/platforms';
import { STORY_PAYEES } from '../../config/story';
import { EXTRAS, FAMILY, KID } from '../../config/family';
import { t, tc, tx } from '../../i18n';
import { ACCOUNT, JOINT, clampAmount, payeeList, payeeStep, suggestedAmount, transferHint } from '../../sim/bank';
import { openAsks } from '../../sim/family';
import type { Game } from '../../sim/game';
import { ledgerLabel } from '../../sim/report';
import { dayOf, fmtMoney, fmtTime } from '../../util/format';
import { act, btn, esc } from '../html';
import { I } from '../icons';
import type { Ctx, UIState } from '../state';
import { cityName, whenLong } from './common';

/** Dollars with cents, banking style (money is always shown in $, see docs/LOCALIZATION.md). */
export const cents = (n: number) =>
  `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** True when there is account activity the player hasn't looked at (the icon's red dot). */
export function bankHasNews(game: Game): boolean {
  const tx = game.state.transactions;
  const last = tx?.[tx.length - 1];
  return !!last && last.id > (game.state.bankSeenTx ?? 0);
}

const FLAG = `<svg class="bk-flag" viewBox="0 0 40 24" aria-hidden="true"><path d="M2 21 14 3h6L8 21z" fill="#d71e28"/><path d="M12 21 24 3h6L18 21z" fill="#0b2a5b"/><path d="M22 21 34 3h5L28 21z" fill="#d71e28"/></svg>`;

/** Tonight's scheduled charges, itemised (they post at 00:00). Labels are translated. */
function pendingItems(game: Game): [string, number][] {
  const s = game.state;
  const items: [string, number][] = [];
  const rent = s.venues.reduce((a, v) => a + game.venueRent(v), 0);
  if (rent) items.push([t('Rent · {n, plural, one {# property} other {# properties}}', { n: s.venues.length }), -rent]);
  const wages = s.staff.reduce((a, x) => a + x.wage, 0);
  if (wages) items.push([t('Payroll · {n} staff', { n: s.staff.length }), -wages]);
  let ads = 0;
  for (const id of CITY_ORDER) {
    const cs = s.cities[id];
    if (!cs.unlocked || cs.layLow) continue;
    for (const p of AD_PLATFORMS) if (cs.ads[p.id] && cs.rep >= p.minRep) ads += game.adCost(id, p.id);
  }
  if (ads) items.push([t('Advertising'), -ads]);
  if (s.lawyer) items.push([t('Whitfield & Associates LLP · retainer'), -BALANCE.lawyerPerDay]);
  return items;
}

const stamp = (m: number) => t('Day {day} · {time}', { day: dayOf(m), time: fmtTime(m) });
const account = () => t(ACCOUNT.name);

/** Liberty Crest Bank: balance, activity, payment requests and transfers. */
export function renderBank({ game, ui }: Ctx): string {
  const tab = (id: UIState['bankTab'], label: string) => `<button class="${ui.bankTab === id ? 'on' : ''}"${act('bank-tab', { t: id })}>${esc(label)}</button>`;
  const page = ui.bankTab === 'transfer' ? transferPage(game, ui) : ui.bankTab === 'security' ? securityPage(game) : accountsPage(game, ui);
  return `<div class="bk">
    <header class="bk-top">
      <span class="bk-logo">${FLAG}<span><b>LIBERTY CREST</b><small>BANK</small></span></span>
      <span class="bk-sp"></span>
      <span class="bk-hi">${t('Hi, Manager')}</span><button class="bk-link"${act('help', { app: 'bank' })}>${I.help}${t('Help')}</button><span class="bk-out">${t('Sign out')}</span>
    </header>
    <nav class="bk-nav">${tab('accounts', t('Accounts'))}${tab('transfer', t('Pay & Transfer'))}${tab('security', t('Security Center'))}</nav>
    <div class="bk-body">${page}</div>
  </div>`;
}

function accountsPage(game: Game, ui: UIState): string {
  const s = game.state;
  const txs = [...(s.transactions ?? [])].reverse();
  const shown = txs.filter((x) => ui.bankFilter === 'all' || (ui.bankFilter === 'in' ? x.amount > 0 : x.amount < 0)).slice(0, 100);
  const pending = pendingItems(game);
  const pendingTotal = pending.reduce((a, [, n]) => a + n, 0);
  const runway = pendingTotal < 0 ? s.cash / -pendingTotal : Infinity;
  const deposits = (s.transactions ?? []).reduce((a, x) => a + Math.max(0, x.amount), 0);
  const filter = (f: UIState['bankFilter'], label: string) => `<button class="${ui.bankFilter === f ? 'on' : ''}"${act('bank-filter', { f })}>${esc(label)}</button>`;
  const rows = shown
    .map(
      (x) => `<tr id="tx-${x.id}">
        <td>${esc(stamp(x.minute))}</td>
        <td><b>${esc(tx(x.memo))}</b></td>
        <td><span class="bk-cat">${esc(t(ledgerLabel(x.category)))}</span></td>
        <td class="num ${x.amount > 0 ? 'in' : 'out'}">${x.amount > 0 ? '+' : ''}${cents(x.amount)}</td>
        <td class="num">${cents(x.balance)}</td>
      </tr>`,
    )
    .join('');
  const pendingRows =
    ui.bankFilter === 'in'
      ? ''
      : pending
          .map(
            ([memo, n]) =>
              `<tr class="pending"><td>${esc(t('Day {day} · {time}', { day: game.day + 1, time: '00:00' }))}</td><td><b>${esc(memo)}</b><small>${t('Pending')}</small></td><td><span class="bk-cat">${t(
                'Scheduled',
              )}</span></td><td class="num out">${cents(n)}</td><td class="num">—</td></tr>`,
          )
          .join('');
  const runwayText = runway === Infinity ? '—' : t('{n} days', { n: Math.max(0, runway).toFixed(1) });
  return `<div class="bk-cols">
    <main class="bk-col">
      <section class="bk-card bk-acct">
        <div class="bk-acct-h"><span class="bk-acct-n">${esc(account())} - ${ACCOUNT.number.slice(-4)}</span><span class="bk-status${s.cash < 0 ? ' neg' : ''}">${
          s.cash < 0 ? t('Overdrawn') : t('Active')
        }</span></div>
        <div class="bk-bal"><b class="${s.cash < 0 ? 'neg' : ''}">${cents(s.cash)}</b><span>${t('Available balance')}</span></div>
        <div class="bk-acct-f"><span>${t('Pending tonight')} <b>${cents(pendingTotal)}</b></span><span>${t('Runway')} <b>${esc(runwayText)}</b></span><span class="bk-sp"></span>${btn(
          esc(t('Transfer money')),
          'bank-tab',
          { t: 'transfer' },
          { cls: 'bk-btn primary' },
        )}</div>
      </section>
      <section class="bk-card">
        <div class="bk-act-h"><h3>${t('Activity')}</h3><div class="bk-filters">${filter('all', t('All'))}${filter('in', t('Deposits'))}${filter('out', t('Withdrawals'))}</div></div>
        <div class="bk-table-wrap"><table class="bk-table">
          <thead><tr><th>${t('Date')}</th><th>${t('Description')}</th><th>${t('Type')}</th><th class="num">${t('Amount')}</th><th class="num">${t('Balance')}</th></tr></thead>
          <tbody>${pendingRows}${rows || `<tr><td colspan="5" class="bk-none">${t('No transactions yet.')}</td></tr>`}</tbody>
        </table></div>
      </section>
    </main>
    <aside class="bk-col">
      ${requestsCard(game)}
      ${alertsCard(game, runway)}
      <section class="bk-card bk-rewards"><h3>Liberty Rewards</h3><b>${Math.floor(deposits / 100).toLocaleString('en-US')}</b><span>${t('points · 1 point per $100 deposited')}</span></section>
    </aside>
  </div>`;
}

function requestsCard(game: Game): string {
  const s = game.state;
  const open = (s.mail ?? []).filter((m) => m.payment?.status === 'open');
  // What your wife is waiting for in the joint account (she asks in Messages).
  const home = openAsks(game)
    .map((a) => {
      const left = a.amount - a.paid;
      const what = t(a.kind === 'week' ? FAMILY.weekLabel : (EXTRAS.find((x) => x.id === a.kind)?.label ?? a.kind), { kid: KID.name });
      return `<div class="bk-req">
        <div><b>${esc(t('Joint checking'))}</b><span>${esc(t('{amount} · by {when}', { amount: cents(left), when: whenLong(a.due, s.minute) }))}</span><small>${esc(what)}</small></div>
        ${btn(esc(t('Send')), 'bank-pay', { payee: JOINT, amount: left, memo: what.slice(0, 40) }, { cls: 'bk-btn small primary' })}
      </div>`;
    })
    .join('');
  const items = open
    .map((m) => {
      const p = m.payment!;
      const left = p.amount - p.paid;
      const subject = tx(m.subject);
      return `<div class="bk-req">
        <div><b>${esc(STORY_PAYEES[p.payee]?.name ?? p.payee)}</b><span>${esc(t('{amount} · due {when}', { amount: cents(left), when: whenLong(p.due - 1, s.minute) }))}</span><small>${esc(subject)}</small></div>
        ${btn(esc(t('Pay')), 'bank-pay', { payee: `p:${p.payee}`, amount: left, memo: subject.slice(0, 40) }, { cls: 'bk-btn small primary' })}
      </div>`;
    })
    .join('');
  return `<section class="bk-card"><h3>${t('Payment requests')}</h3>${home + items || `<p class="bk-muted">${t('No open requests. Bills and requests arrive by email.')}</p>`}</section>`;
}

function alertsCard(game: Game, runway: number): string {
  const s = game.state;
  const alerts: [string, string][] = [];
  if (s.cash < 0)
    alerts.push([
      'bad',
      t('Your account is overdrawn. Bring it back above $0 before midnight — {used} of {max} strikes used.', { used: s.negativeDays, max: BALANCE.bankruptcyDays }),
    ]);
  else if (runway < 2) alerts.push(['warn', t('Low balance: tonight’s charges leave you about {n} days of runway.', { n: Math.max(0, runway).toFixed(1) })]);
  alerts.push(['info', t('Scheduled charges (rent, payroll, ads, legal) post every night at 00:00.')]);
  return `<section class="bk-card"><h3>${t('Alerts')}</h3>${alerts.map(([cls, text]) => `<div class="bk-alert ${cls}">${cls === 'info' ? I.info : I.warn}<span>${esc(text)}</span></div>`).join('')}</section>`;
}

function transferPage(game: Game, ui: UIState): string {
  const s = game.state;
  const payees = payeeList(game);
  const sel = payees.find((p) => p.id === ui.bankPayee);
  const amt = Number(ui.bankAmt);
  const valid = !!sel && Number.isFinite(amt) && amt > 0 && amt <= s.cash;
  const step = ui.bankStep === 'done' && ui.bankReceipt ? 'done' : ui.bankStep === 'review' && valid ? 'review' : 'form';
  const stepNames = [t('Details'), tc('bank transfer', 'Review'), t('Done')];
  const steps = `<ol class="bk-steps">${(['form', 'review', 'done'] as const)
    .map((_k, i) => {
      const cur = ['form', 'review', 'done'].indexOf(step);
      return `<li class="${i === cur ? 'on' : i < cur ? 'done' : ''}"><i>${i < cur ? I.check : i + 1}</i>${esc(stepNames[i])}</li>`;
    })
    .join('')}</ol>`;
  const group = (label: string, kind: string[]) => {
    const opts = payees
      .filter((p) => kind.includes(p.kind))
      .map((p) => `<option value="${p.id}"${p.id === ui.bankPayee ? ' selected' : ''}>${esc(p.name)} — ${esc(p.detail)}</option>`)
      .join('');
    return opts ? `<optgroup label="${esc(label)}">${opts}</optgroup>` : '';
  };
  const from = `${esc(account())} ${ACCOUNT.number}`;
  let main: string;
  if (step === 'done') {
    const r = ui.bankReceipt!;
    main = `<div class="bk-done">${I.checkCircle}<h3>${t('Money sent')}</h3><p>${t('{amount} to {name}', { amount: cents(r.amount), name: `<b>${esc(r.to)}</b>` })}</p>
      <dl><dt>${t('Confirmation #')}</dt><dd>${r.conf}</dd><dt>${t('Memo')}</dt><dd>${esc(r.memo || '—')}</dd><dt>${t('New balance')}</dt><dd>${cents(r.balance)}</dd></dl>
      <div class="bk-form-f">${btn(esc(t('View activity')), 'bank-tab', { t: 'accounts' }, { cls: 'bk-btn' })}${btn(esc(t('Make another transfer')), 'bank-new', {}, { cls: 'bk-btn primary' })}</div></div>`;
  } else if (step === 'review') {
    main = `<div class="bk-review"><h3>${t('Review your transfer')}</h3>
      <dl>
        <dt>${t('From')}</dt><dd>${from}</dd>
        <dt>${t('To')}</dt><dd>${esc(sel!.name)}<small>${esc(sel!.detail)}</small></dd>
        <dt>${t('Amount')}</dt><dd class="big">${cents(Math.round(amt))}</dd>
        <dt>${t('Memo')}</dt><dd>${esc(ui.bankMemo.trim() || '—')}</dd>
        <dt>${tc('bank transfer', 'Delivery')}</dt><dd>${t('Instant · no fee')}</dd>
      </dl>
      <p class="bk-hint">${I.info}${esc(transferHint(game, sel!.id, amt))}</p>
      <div class="bk-form-f">${btn(esc(t('Edit')), 'bank-edit', {}, { cls: 'bk-btn' })}${btn(esc(t('Send money')), 'bank-send', {}, { cls: 'bk-btn primary' })}</div></div>`;
  } else {
    main = `<div class="bk-form">
      <label><span>${t('From')}</span><div class="bk-from">${from}<b>${cents(s.cash)}</b></div></label>
      <label><span>${t('To')}</span><select data-change="bank-payee"><option value=""${sel ? '' : ' selected'}>${esc(t('Choose a payee…'))}</option>${group(t('Household'), ['household'])}${group(t('Contacts'), ['contact'])}${group(t('Your team'), [
        'companion',
        'staff',
      ])}</select></label>
      <label><span>${t('Amount')}</span><div class="bk-amt"><i>$</i><input type="number" min="1" step="1" placeholder="0" value="${esc(ui.bankAmt)}" data-input="bank-amt" aria-label="${esc(t('Amount'))}"></div></label>
      ${sel ? quickAmounts(game, sel.id, amt) : ''}
      <label><span>${t('Memo')} <small>${t('(optional)')}</small></span><input type="text" maxlength="60" placeholder="${esc(t('What’s it for?'))}" value="${esc(ui.bankMemo)}" data-input="bank-memo"></label>
      ${sel ? `<p class="bk-hint">${I.info}${esc(transferHint(game, sel.id, Number.isFinite(amt) ? amt : 0))}</p>` : ''}
      ${amt > s.cash ? `<p class="bk-err">${I.warn}${esc(t('That’s more than your available balance of {amount}.', { amount: cents(s.cash) }))}</p>` : ''}
      <div class="bk-form-f">${btn(esc(t('Continue')), 'bank-review', {}, { cls: 'bk-btn primary', disabled: !valid })}</div>
    </div>`;
  }
  const row = (p: { id: string; name: string; detail: string }) =>
    `<div class="bk-payee"><span class="bk-pav">${esc(p.name.slice(0, 1))}</span><div><b>${esc(p.name)}</b><small>${esc(p.detail)}</small></div>${btn(esc(t('Pay')), 'bank-pay', { payee: p.id }, { cls: 'bk-btn small' })}</div>`;
  const household = payees.filter((p) => p.kind === 'household');
  const contacts = payees.filter((p) => p.kind === 'contact');
  const team = payees.filter((p) => p.kind === 'companion' || p.kind === 'staff');
  return `<div class="bk-cols">
    <main class="bk-col"><section class="bk-card bk-xfer"><h3>${t('Send money')}</h3>${steps}${main}</section></main>
    <aside class="bk-col"><section class="bk-card bk-payees"><h3>${t('Payees')}</h3>
      ${household.length ? `<div class="bk-pg">${t('Household')}</div>${household.map(row).join('')}` : ''}
      <div class="bk-pg">${t('Contacts')}</div>${contacts.map(row).join('') || `<p class="bk-muted">${t('Contacts are added when someone emails you payment details.')}</p>`}
      <div class="bk-pg">${t('Your team')}</div>${team.map(row).join('') || `<p class="bk-muted">${t('Nobody on payroll yet.')}</p>`}
    </section></aside>
  </div>`;
}

/** Quick amounts under the Amount box: a step less, half or all of what's asked (or a bonus), a step more. */
function quickAmounts(game: Game, payeeId: string, amt: number): string {
  const cur = Number.isFinite(amt) ? Math.round(amt) : 0;
  const max = Math.floor(game.state.cash);
  const sugg = suggestedAmount(game, payeeId);
  const step = payeeStep(game, payeeId, cur);
  const chip = (label: string, amount: number) =>
    btn(esc(label), 'bank-amt-set', { amount: clampAmount(game, amount) }, { cls: `bk-chip${cur === clampAmount(game, amount) ? ' on' : ''}`, disabled: max < 1 });
  const chips = [
    btn(`−${esc(fmtMoney(step))}`, 'bank-amt-step', { dir: -1 }, { cls: 'bk-chip', disabled: cur <= 1, title: t('Send a bit less') }),
    ...(sugg >= 2 ? [chip(t('Half · {amount}', { amount: fmtMoney(Math.round(sugg / 2)) }), Math.round(sugg / 2))] : []),
    ...(sugg > 0 ? [chip(payeeId.startsWith('c:') ? t('Bonus · {amount}', { amount: fmtMoney(sugg) }) : t('Asked · {amount}', { amount: fmtMoney(sugg) }), sugg)] : []),
    btn(`+${esc(fmtMoney(step))}`, 'bank-amt-step', { dir: 1 }, { cls: 'bk-chip', disabled: cur >= max, title: t('Send a bit more') }),
  ];
  return `<div class="bk-quick" role="group" aria-label="${esc(t('Quick amounts'))}">${chips.join('')}</div>`;
}

function securityPage(game: Game): string {
  const s = game.state;
  const signins = [0, 1, 2].map((k) => Math.max(0, s.minute - k * 1440 - (k ? 300 : 0)));
  return `<div class="bk-cols">
    <main class="bk-col">
      <section class="bk-card bk-sec"><div class="bk-sec-h">${I.shield}<div><h3>${t('Your security checkup')}</h3><span>${esc(t('Strong · reviewed {when}', { when: stamp(s.minute) }))}</span></div></div>
        <ul class="bk-checks">
          <li class="ok">${I.checkCircle}${t('Two-step verification is on')}</li>
          <li class="ok">${I.checkCircle}${t('Alerts for every transaction (that’s the red dot on the app)')}</li>
          <li class="warn">${I.warn}${t('Large cash businesses attract attention. Keep your receipts.')}</li>
        </ul>
      </section>
      <section class="bk-card"><h3>${t('Recent sign-ins')}</h3><table class="bk-table"><thead><tr><th>${t('When')}</th><th>${t('Device')}</th><th>${t('Location')}</th></tr></thead><tbody>${signins
        .map((m, i) => `<tr><td>${esc(stamp(m))}</td><td>${t('VelvetOS · Liberty Crest app')}</td><td>${esc(i === 2 ? t('Unknown (VPN)') : cityName('rustport'))}</td></tr>`)
        .join('')}</tbody></table></section>
    </main>
    <aside class="bk-col"><section class="bk-card"><h3>${t('Report fraud')}</h3><p class="bk-muted">${t(
      'Notice something you don’t recognise? Call us any time at 1-800-555-0199. We will never ask for your password by email — unlike some lotteries.',
    )}</p></section></aside>
  </div>`;
}
