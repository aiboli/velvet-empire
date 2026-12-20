import { BALANCE } from '../config/game';
import { CITIES } from '../config/cities';
import { STAFF_ROLES } from '../config/staff';
import { N_, msg, t } from '../i18n';
import { fmtMoney } from '../util/format';
import { FAMILY } from '../config/family';
import { WIFE } from '../config/home';
import { paymentReceived } from './mail';
import { BILLER_IDS, owedHome, sendHome } from './family';
import { treatCompanion } from './plot';
import type { Game } from './game';

/** Account details shown in the bank app (flavour). `name` is English source text — show it with t(). */
export const ACCOUNT = { name: N_('Business Advantage Checking'), number: '••••4821', bank: 'Liberty Crest Bank' };

/** The joint account you share with your wife (config/family.ts). */
export const JOINT = 'h:joint';

export interface PayeeView {
  /** "c:<companion id>", "s:<staff id>", "p:<story payee key>" or JOINT. */
  id: string;
  name: string;
  /** household: the joint account and the household bills. */
  kind: 'companion' | 'staff' | 'contact' | 'household';
  /** Already translated (payee lists are built at render time). */
  detail: string;
}

/** Everyone you can send money to: home, your team, and contacts introduced by the story. */
export function payeeList(game: Game): PayeeView[] {
  const s = game.state;
  const payees = s.payees ?? [];
  return [
    ...(s.family ? [{ id: JOINT, name: t('Joint checking'), kind: 'household' as const, detail: t('{bank} {acct} · shared with {wife}', { ...FAMILY.joint, wife: t(WIFE.contact) }) }] : []),
    ...payees.filter((p) => BILLER_IDS.has(p.id)).map((p) => ({ id: `p:${p.id}`, name: p.name, kind: 'household' as const, detail: `${t(p.bank)} ${p.acct}` })),
    ...s.companions.map((c) => ({ id: `c:${c.id}`, name: c.name, kind: 'companion' as const, detail: t('Companion · {city}', { city: t(CITIES[c.cityId].name) }) })),
    ...s.staff.map((x) => ({
      id: `s:${x.id}`,
      name: x.name,
      kind: 'staff' as const,
      detail: t('{role} · {city}', { role: t(STAFF_ROLES[x.role].name), city: t(CITIES[x.cityId].name) }),
    })),
    ...payees.filter((p) => !BILLER_IDS.has(p.id)).map((p) => ({ id: `p:${p.id}`, name: p.name, kind: 'contact' as const, detail: `${p.bank} ${p.acct}` })),
  ];
}

/** What a transfer to this payee will do, in one line (shown on the transfer form). */
export function transferHint(game: Game, payeeId: string, amount: number): string {
  const [kind, raw] = payeeId.split(':');
  if (kind === 'c') {
    const c = game.companion(Number(raw));
    if (!c) return '';
    const boost = Math.round(Math.min(25, (Math.max(0, amount) / BALANCE.bonusCost) * BALANCE.bonusMorale));
    return t('Counts as a bonus for {name}: morale +{boost}.', { name: c.name, boost });
  }
  if (payeeId === JOINT) {
    const owed = owedHome(game);
    return owed
      ? t('She’s waiting for {amount}. Much more than she asked for, and she’ll wonder where it came from.', { amount: fmtMoney(owed) })
      : t('She isn’t waiting for money right now. Anything you send, she’ll notice.');
  }
  if (kind === 'p') {
    const open = (game.state.mail ?? []).filter((m) => m.payment?.payee === raw && m.payment.status === 'open');
    const owed = open.reduce((a, m) => a + m.payment!.amount - m.payment!.paid, 0);
    if (BILLER_IDS.has(raw)) return owed ? t('You owe {amount} (see the bill in Vmail).', { amount: fmtMoney(owed) }) : t('Nothing due on this account right now.');
    return owed ? t('You owe this contact {amount} (see Vmail).', { amount: fmtMoney(owed) }) : t('No open payment requests from this contact.');
  }
  return kind === 's' ? t('A thank-you tip. Staff appreciate it, but it has no other effect.') : '';
}

/** Sends money from the business account. Returns a (translated) error message, or undefined on success. */
export function transfer(game: Game, payeeId: string, amount: number, memo: string): string | undefined {
  const s = game.state;
  const amt = Math.round(amount);
  if (!Number.isFinite(amt) || amt <= 0) return t('Enter an amount greater than $0.');
  if (amt > s.cash) return t('Insufficient funds — your available balance is {amount}.', { amount: fmtMoney(s.cash) });
  const note = memo.trim().slice(0, 60);
  const [kind, raw] = payeeId.split(':');
  const sent = fmtMoney(amt);
  if (kind === 'c') {
    const c = game.companion(Number(raw));
    if (!c) return t('That person is no longer on your team.');
    game.book('Transfers', -amt, note ? msg('Transfer to {name} · {note}', { name: c.name, note }) : msg('Transfer to {name}', { name: c.name }));
    c.earned += amt;
    game.addMorale(c, Math.min(25, (amt / BALANCE.bonusCost) * BALANCE.bonusMorale));
    // As much as a bonus counts as one for a companion who's in the story (Ruby's trust).
    if (amt >= BALANCE.bonusCost) treatCompanion(game, c, 'bonus');
    game.log('good', msg('💸 You sent {amount} to {name}.', { amount: sent, name: c.name }), c.cityId);
  } else if (kind === 's') {
    const x = s.staff.find((st) => st.id === Number(raw));
    if (!x) return t('That person is no longer on your team.');
    game.book('Transfers', -amt, note ? msg('Transfer to {name} · {note}', { name: x.name, note }) : msg('Transfer to {name}', { name: x.name }));
    game.log('info', msg('💸 You sent {amount} to {name}.', { amount: sent, name: x.name }), x.cityId);
  } else if (payeeId === JOINT) {
    if (!s.family) return t('Unknown payee.');
    sendHome(game, amt, note);
  } else if (kind === 'p') {
    const p = (s.payees ?? []).find((x) => x.id === raw);
    if (!p) return t('Unknown payee.');
    if (BILLER_IDS.has(p.id)) {
      game.book('Household', -amt, note ? msg('Bill pay · {name} · {note}', { name: p.name, note }) : msg('Bill pay · {name}', { name: p.name }));
      game.log('info', msg('🧾 You paid {amount} to {name}.', { amount: sent, name: p.name }));
    } else {
      game.book('Transfers', -amt, note ? msg('Wire to {name} · {note}', { name: p.name, note }) : msg('Wire to {name}', { name: p.name }));
      game.log('info', msg('💸 You wired {amount} to {name}.', { amount: sent, name: p.name }));
    }
    paymentReceived(game, p.id, amt);
  } else {
    return t('Choose who to pay.');
  }
  game.changed();
  return undefined;
}

/**
 * The amount a transfer to this payee is expected to be, in whole dollars, or 0 when nobody's asking:
 * what your wife is waiting for, what a contact or a bill asks for, a bonus for a companion.
 */
export function suggestedAmount(game: Game, payeeId: string): number {
  const [kind, raw] = payeeId.split(':');
  if (payeeId === JOINT) return Math.round(owedHome(game));
  if (kind === 'p') {
    const open = (game.state.mail ?? []).filter((m) => m.payment?.payee === raw && m.payment.status === 'open');
    return Math.round(open.reduce((a, m) => a + m.payment!.amount - m.payment!.paid, 0));
  }
  return kind === 'c' ? BALANCE.bonusCost : 0;
}

/** A round step for nudging an amount up or down: about a tenth of it ($550 → $50, $275 → $25), at least $5. */
export function amountStep(base: number): number {
  const x = Math.max(50, base) / 10;
  const mag = 10 ** Math.floor(Math.log10(x));
  const nice = [5, 2.5, 2, 1].find((k) => k * mag <= x) ?? 1;
  return Math.max(5, nice * mag);
}

/** An amount kept between $1 and what's in the account (whole dollars). */
export function clampAmount(game: Game, amount: number): number {
  return Math.max(1, Math.min(Math.floor(game.state.cash), Math.round(amount)));
}

/** The −/+ step on the transfer form for this payee and amount. */
export function payeeStep(game: Game, payeeId: string, amount: number): number {
  return amountStep(suggestedAmount(game, payeeId) || amount || 100);
}

/** One step less (dir −1) or more (+1) than `amount`, landing on a round number, kept within the balance. */
export function nudgeAmount(game: Game, payeeId: string, amount: number, dir: number): number {
  const step = payeeStep(game, payeeId, amount);
  const cur = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  return clampAmount(game, dir > 0 ? Math.floor(cur / step) * step + step : Math.ceil(cur / step) * step - step);
}
