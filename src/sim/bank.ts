import { BALANCE } from '../config/game';
import { CITIES } from '../config/cities';
import { STAFF_ROLES } from '../config/staff';
import { N_, msg, t } from '../i18n';
import { fmtMoney } from '../util/format';
import { paymentReceived } from './mail';
import type { Game } from './game';

/** Account details shown in the bank app (flavour). `name` is English source text — show it with t(). */
export const ACCOUNT = { name: N_('Business Advantage Checking'), number: '••••4821', bank: 'Liberty Crest Bank' };

export interface PayeeView {
  /** "c:<companion id>", "s:<staff id>" or "p:<story payee key>". */
  id: string;
  name: string;
  kind: 'companion' | 'staff' | 'contact';
  /** Already translated (payee lists are built at render time). */
  detail: string;
}

/** Everyone you can send money to: your team, plus contacts introduced by the story. */
export function payeeList(game: Game): PayeeView[] {
  const s = game.state;
  return [
    ...s.companions.map((c) => ({ id: `c:${c.id}`, name: c.name, kind: 'companion' as const, detail: t('Companion · {city}', { city: t(CITIES[c.cityId].name) }) })),
    ...s.staff.map((x) => ({
      id: `s:${x.id}`,
      name: x.name,
      kind: 'staff' as const,
      detail: t('{role} · {city}', { role: t(STAFF_ROLES[x.role].name), city: t(CITIES[x.cityId].name) }),
    })),
    ...(s.payees ?? []).map((p) => ({ id: `p:${p.id}`, name: p.name, kind: 'contact' as const, detail: `${p.bank} ${p.acct}` })),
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
  if (kind === 'p') {
    const open = (game.state.mail ?? []).filter((m) => m.payment?.payee === raw && m.payment.status === 'open');
    const owed = open.reduce((a, m) => a + m.payment!.amount - m.payment!.paid, 0);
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
    game.log('good', msg('💸 You sent {amount} to {name}.', { amount: sent, name: c.name }), c.cityId);
  } else if (kind === 's') {
    const x = s.staff.find((st) => st.id === Number(raw));
    if (!x) return t('That person is no longer on your team.');
    game.book('Transfers', -amt, note ? msg('Transfer to {name} · {note}', { name: x.name, note }) : msg('Transfer to {name}', { name: x.name }));
    game.log('info', msg('💸 You sent {amount} to {name}.', { amount: sent, name: x.name }), x.cityId);
  } else if (kind === 'p') {
    const p = (s.payees ?? []).find((x) => x.id === raw);
    if (!p) return t('Unknown payee.');
    game.book('Transfers', -amt, note ? msg('Wire to {name} · {note}', { name: p.name, note }) : msg('Wire to {name}', { name: p.name }));
    game.log('info', msg('💸 You wired {amount} to {name}.', { amount: sent, name: p.name }));
    paymentReceived(game, p.id, amt);
  } else {
    return t('Choose who to pay.');
  }
  game.changed();
  return undefined;
}
