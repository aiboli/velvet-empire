import { CITY_ORDER } from '../../config/cities';
import { N_, enText, t, tx } from '../../i18n';
import type { LogKind } from '../../sim/types';
import { dayOf, fmtTime } from '../../util/format';
import { act, esc } from '../html';
import { I } from '../icons';
import type { Ctx } from '../state';
import { cityName } from './common';

const LEVEL: Record<LogKind, [string, string]> = {
  info: [N_('Information'), I.info],
  good: [N_('Audit Success'), I.checkCircle],
  warn: [N_('Warning'), I.warn],
  bad: [N_('Error'), I.xCircle],
};
const level = (k: LogKind) => t(LEVEL[k][0]);

/** Strips leading emoji so log lines read like system messages. */
export const stripEmoji = (s: string) => s.replace(/^[\p{Extended_Pictographic}️‍\s]+/u, '');

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Guesses which "service" logged a line, Event Viewer style (from the English wording). */
function classify(text: string): [string, string] {
  if (text.startsWith('📰')) return ['Nightly-Herald', N_('News')];
  if (text.startsWith('🚗')) return ['Dispatch', N_('Transport')];
  if (/cop|police|raid|sting|crackdown|🚨|🚔|🚓/i.test(text)) return ['Police-Scanner', N_('Law Enforcement')];
  if (/🤝|joined|hired|let go|quit|bonus|wants|left the|back at work/i.test(text)) return ['Synergy-HCM', N_('Personnel')];
  if (/📣|advertis/i.test(text)) return ['AdPilot', N_('Marketing')];
  if (/🔑|lease|redecorated|inspection|🧾/i.test(text)) return ['Keyring', N_('Facilities')];
  if (/🏆/.test(text)) return ['Achievements', N_('Goals')];
  if (/booked|no-show|attacked|turned away|declined|stopped replying|blocked|left\.|vanished|elsewhere/i.test(text)) return ['Messages', N_('Bookings')];
  if (/red|bankrupt|night report|🌅/i.test(text)) return ['Cells', N_('Finance')];
  if (/lawyer|⚖️/i.test(text)) return ['Legal', N_('Compliance')];
  return ['VelvetOS', N_('General')];
}

/** Event Viewer: the activity log in a classic admin-console layout. */
export function renderEvents({ game, ui }: Ctx): string {
  const s = game.state;
  const all = s.log
    .map((e) => {
      const en = enText(e.text);
      const [source, cat] = classify(en);
      const h = hash(`${e.minute}|${en}`);
      return { key: `${e.minute}-${h}`, kind: e.kind, minute: e.minute, source, cat: t(cat), id: 1000 + (h % 9000), text: stripEmoji(tx(e.text)), city: e.cityId };
    })
    .reverse();
  const head = t('Head Office');
  const logs: [string, string][] = [
    ['all', t('All Events')],
    ...CITY_ORDER.filter((id) => s.cities[id].unlocked).map((id) => [id, cityName(id)] as [string, string]),
    ['system', head],
  ];
  const logName = logs.find(([id]) => id === ui.evLog)?.[1] ?? t('All Events');
  const list = ui.evLog === 'all' ? all : ui.evLog === 'system' ? all.filter((e) => !e.city) : all.filter((e) => e.city === ui.evLog);
  const sel = list.find((e) => e.key === ui.evSel) ?? list[0];
  const when = (m: number) => t('Day {day}  {time}:00', { day: dayOf(m), time: fmtTime(m) });
  const rows = list
    .map(
      (e) => `<tr class="${sel && e.key === sel.key ? 'sel' : ''}"${act('ev-sel', { k: e.key })}>
        <td><span class="ev-lv ${e.kind}">${LEVEL[e.kind][1]}${esc(level(e.kind))}</span></td>
        <td>${esc(when(e.minute))}</td><td>${e.source}</td><td>${e.id}</td><td>${esc(e.cat)}</td></tr>`,
    )
    .join('');
  const detail = sel
    ? `<div class="ev-dh">${esc(t('Event {id}, {source}', { id: sel.id, source: sel.source }))}</div>
      <div class="ev-dtabs"><span class="on">${t('General')}</span><span>${t('Details')}</span></div>
      <div class="ev-dbody">
        <div class="ev-msg">${esc(sel.text)}</div>
        <div class="ev-props">
          <span>${t('Log Name:')}</span><b>${esc(sel.city ? cityName(sel.city) : head)}</b>
          <span>${t('Source:')}</span><b>${sel.source}</b>
          <span>${t('Logged:')}</span><b>${esc(when(sel.minute))}</b>
          <span>${t('Event ID:')}</span><b>${sel.id}</b>
          <span>${t('Task Category:')}</span><b>${esc(sel.cat)}</b>
          <span>${t('Level:')}</span><b>${esc(level(sel.kind))}</b>
          <span>${t('Keywords:')}</span><b>${t('Classic')}</b>
          <span>${t('User:')}</span><b>VELVET\\Manager</b>
          <span>${t('Computer:')}</span><b>VELVET-HQ</b>
        </div>
      </div>`
    : `<div class="ev-none">${t('No events to display.')}</div>`;
  const actions = [
    t('Open Saved Log…'),
    t('Create Custom View…'),
    t('Import Custom View…'),
    t('Clear Log…'),
    t('Filter Current Log…'),
    t('Properties'),
    t('Find…'),
    t('Save All Events As…'),
    t('Attach a Task To this Log…'),
    t('View'),
    t('Refresh'),
    t('Help'),
  ];
  return `<div class="ev">
    <div class="ev-menu"><span>${t('File')}</span><span>${t('Action')}</span><span>${t('View')}</span><button class="ev-help"${act('help', { app: 'events' })}>${t('Help')}</button></div>
    <div class="ev-tool"><span>${I.chevL}</span><span>${I.chevR}</span><i></i><span>${I.folder}</span><span>${I.filter}</span><span>${I.refresh}</span><span>${I.info}</span></div>
    <div class="ev-main">
      <aside class="ev-tree">
        <div class="ev-node">${I.eventlog}<b>${t('Event Viewer (Local)')}</b></div>
        <div class="ev-node l1">${I.folder}${t('Custom Views')}</div>
        <div class="ev-node l1 open">${I.folder}${t('Business Logs')}</div>
        ${logs.map(([id, name]) => `<button class="ev-leaf${ui.evLog === id ? ' sel' : ''}"${act('ev-log', { log: id })}>${I.eventlog}${esc(name)}</button>`).join('')}
        <div class="ev-node l1">${I.folder}${t('Applications and Services Logs')}</div>
        <div class="ev-node l1">${I.folder}${t('Subscriptions')}</div>
      </aside>
      <section class="ev-center">
        <div class="ev-h"><b>${esc(logName)}</b><span>${esc(t('Number of events: {n}', { n: list.length }))}</span></div>
        <div class="ev-table-wrap"><table class="ev-table"><thead><tr><th>${t('Level')}</th><th>${t('Date and Time')}</th><th>${t('Source')}</th><th>${t('Event ID')}</th><th>${t('Task Category')}</th></tr></thead><tbody>${rows}</tbody></table></div>
        <div class="ev-detail">${detail}</div>
      </section>
      <aside class="ev-actions"><div class="ev-ah">${t('Actions')}</div><div class="ev-ag">${esc(logName)}</div>${actions.map((a) => `<span>${esc(a)}</span>`).join('')}</aside>
    </div>
  </div>`;
}
