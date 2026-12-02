import { CHAPTERS, ENDINGS, STORY_TITLE } from '../config/plot';
import { chapterNumber } from '../sim/plot';
import type { Game } from '../sim/game';
import type { DayReport } from '../sim/types';
import { clamp, fmtMoney, fmtMoneyShort } from '../util/format';
import { N_, t, tx } from '../i18n';
import { cityName, dayShort, weekdayOf } from './apps/common';
import { esc } from './html';
import { I } from './icons';

/**
 * Full-screen moments: the closing report that pops up every morning at 06:00, and the
 * chapter and ending title cards of the main story. Each returns the dialog's inner HTML;
 * `animateReport` runs the rolling numbers once the report is on screen.
 */

// ---------------------------------------------------------------------------
// Closing report (a Sticky Notes note)
// ---------------------------------------------------------------------------

/** How long the odometer takes to settle, in ms (the last digit lands at about this time). */
const ODO_MS = 1500;
const ODO_STAGGER = 110;

/**
 * Rolling digits: every digit is a strip of 0–9 (four times over) that spins down to its
 * value. Reels settle left to right, and the ones digit spins the most, like a slot machine.
 */
function odometer(text: string): string {
  const total = [...text].filter((c) => c >= '0' && c <= '9').length;
  let i = 0;
  const strip = Array.from({ length: 40 }, (_, n) => `<i>${n % 10}</i>`).join('');
  return [...text]
    .map((ch) => {
      if (ch < '0' || ch > '9') return `<span class="odo-c">${esc(ch)}</span>`;
      const fromRight = total - 1 - i;
      const to = 10 * (1 + Math.min(2, Math.max(0, 2 - fromRight))) + Number(ch);
      return `<span class="odo-d"><span class="odo-s" style="--to:${to};--delay:${i++ * ODO_STAGGER}ms">${strip}</span></span>`;
    })
    .join('');
}

function confetti(): string {
  const colors = ['#ff5c93', '#ffd34d', '#6ccb5f', '#4f9dff', '#b06cff', '#ff8a3d'];
  let out = '';
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2 + Math.random() * 0.4;
    const d = 140 + Math.random() * 220;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d * 0.55 - 90;
    out += `<i style="--x:${x.toFixed(0)}px;--y:${y.toFixed(0)}px;--r:${Math.round(Math.random() * 900 - 450)}deg;--c:${colors[i % colors.length]};--t:${(Math.random() * 0.2).toFixed(2)}s"></i>`;
  }
  return `<div class="rp-confetti">${out}</div>`;
}

const count = (value: number, fmt: 'money' | 'signed' | 'int', delay: number, cls = '') =>
  `<b class="${cls}" data-count="${Math.round(value)}" data-fmt="${fmt}" data-delay="${delay}">${fmt === 'int' ? '0' : '$0'}</b>`;

function delta(d: number, goodWhenUp: boolean): string {
  const r = Math.round(d);
  if (!r) return '<em class="flat">±0</em>';
  const good = r > 0 === goodWhenUp;
  return `<em class="${good ? 'up' : 'down'}">${r > 0 ? '▲' : '▼'}${Math.abs(r)}</em>`;
}

/** A one-line handwritten P.S. that reacts to the night. */
function remark(r: DayReport): string {
  if (r.record) return t('New record! Maybe treat the team.');
  if (r.busts) return t('The police were busy. Lay low if the heat keeps climbing.');
  if (r.net < 0) return t('In the red today — keep an eye on rent and wages.');
  if (!r.served) return t('A quiet night. Ads bring clients in.');
  if (r.missed > 1) return t('Some messages went unanswered. Clients don’t wait forever.');
  return t('Solid night. Same again tomorrow?');
}

export function reportHtml(game: Game, r: DayReport, buttons: string): string {
  const p = game.state.plot;
  const tone = r.record ? 'record' : r.net < 0 ? 'loss' : 'profit';

  const shown = r.lines.slice(0, 6);
  const rest = r.lines.slice(6).reduce((a, l) => a + l.amount, 0);
  if (Math.round(rest)) shown.push({ label: N_('Other'), amount: rest });
  // Line labels are English category names (sim/report.ts); translate them here.
  const lines = shown
    .map((l, i) => `<li style="--i:${i}"><span>${esc(t(l.label))}</span><i></i>${count(l.amount, 'signed', 500 + i * 90, l.amount < 0 ? 'neg' : 'pos')}</li>`)
    .join('');

  const stat = (icon: string, n: number, label: string, bad = false) =>
    `<div class="rp-stat${bad && n > 0 ? ' bad' : ''}">${icon}<span>${count(n, 'int', 900)}<small>${label}</small></span></div>`;

  const ach = r.achievements.slice(0, 5).map((a) => `<li>${I.trophy}<span>${esc(tx(a))}</span></li>`).join('');
  const cities = r.cities
    .map(
      (c) =>
        `<div class="rp-city"><b>${esc(cityName(c.id))}</b><span>${I.star}${esc(t('Rep {n}', { n: Math.round(c.rep) }))} ${delta(c.repDelta, true)}</span><span>${I.flame}${esc(t('Heat {n}', { n: Math.round(c.heat) }))} ${delta(c.heatDelta, false)}</span></div>`,
    )
    .join('');

  let story = '';
  if (p && !p.ending) {
    const ch = CHAPTERS.find((c) => c.id === p.chapter);
    if (ch) {
      const req = ch.objectives.filter((o) => !o.optional);
      const done = req.filter((o) => p.objectives[o.id]).length;
      story = `<div class="rp-row">${I.note}<span>${t('Chapter {n} · <b>{title}</b> — {done} of {total} objectives done', { n: chapterNumber(ch.id), title: esc(t(ch.title)), done, total: req.length })}</span></div>`;
    }
  }

  return `${r.record ? confetti() : ''}<div class="dlg rp ${tone}">
    <div class="rp-bar"><span class="rp-bar-b">${I.plus}</span><span class="rp-bar-t">${esc(t('Sticky Notes'))}</span><span class="rp-bar-b">${I.more}</span></div>
    <div class="rp-c">
      <div class="rp-h">
        <div><small>${t('Closing report')}</small><h2>${esc(t('Day {day} · {weekday}', { day: r.day, weekday: dayShort(weekdayOf(r.day)) }))}</h2></div>
        <span class="rp-closed">${esc(t('Closed {time}', { time: '06:00' }))}</span>
      </div>
      <div class="rp-net">
        <small>${r.net < 0 ? t('Net loss today') : t('Net profit today')}</small>
        <div class="odo">${odometer(fmtMoney(r.net))}</div>
        ${r.record ? `<span class="rp-stamp">${t('Best day yet!')}</span>` : ''}
      </div>
      <div class="rp-io">
        <div>${I.up}<span>${t('Income')}</span>${count(r.income, 'money', 200, 'pos')}</div>
        <div>${I.down}<span>${t('Expenses')}</span>${count(r.expenses, 'money', 300, 'neg')}</div>
      </div>
      ${lines ? `<ul class="rp-lines">${lines}</ul>` : `<p class="rp-empty">${t('No money moved today.')}</p>`}
      <div class="rp-stats">
        ${stat(I.user, r.served, t('clients served'))}
        ${stat(I.heart, r.regulars, t('new regulars'))}
        ${stat(I.clock, r.noShows, t('no-shows'), true)}
        ${stat(I.bubble, r.missed, t('missed messages'), true)}
        ${stat(I.siren, r.busts, t('police busts'), true)}
        ${stat(I.warn, r.incidents, t('incidents'), true)}
      </div>
      ${r.star ? `<div class="rp-row star">${I.star}<span>${t('Star of the night: <b>{name}</b> · {n, plural, one {# booking} other {# bookings}}', { name: esc(r.star.name), n: r.star.bookings })}</span></div>` : ''}
      ${r.rides ? `<div class="rp-row ride">${I.car}<span>${t('Dispatch · {n, plural, one {<b>#</b> ride} other {<b>#</b> rides}} to other venues', { n: r.rides })}</span></div>` : ''}
      ${ach ? `<div class="rp-sec"><h3>${t('Achievements')}</h3><ul class="rp-ach">${ach}</ul></div>` : ''}
      ${cities ? `<div class="rp-sec"><h3>${t('The streets')}</h3>${cities}</div>` : ''}
      ${story}
      <div class="rp-cash"><span>${t('Cash on hand')}</span>${count(r.cash, 'money', 1100, r.cash < 0 ? 'neg' : '')}</div>
      <p class="rp-ps">${esc(t('P.S. {note}', { note: remark(r) }))}</p>
    </div>
    <div class="rp-f">${buttons}</div>
  </div>`;
}

function fmtCount(fmt: string | undefined, v: number): string {
  if (fmt === 'int') return String(Math.round(v));
  if (fmt === 'signed') return `${Math.round(v) > 0 ? '+' : ''}${fmtMoney(v)}`;
  return fmtMoney(v);
}

/** Starts the rolling digits and count-ups once the report is in the DOM. */
export function animateReport(root: HTMLElement) {
  const odo = root.querySelector<HTMLElement>('.odo');
  const net = root.querySelector<HTMLElement>('.rp-net');
  const reels = root.querySelectorAll('.odo-d').length;
  // Force a layout so the reels start from 0, then let them spin.
  void root.offsetHeight;
  requestAnimationFrame(() => odo?.classList.add('go'));
  window.setTimeout(
    () => {
      net?.classList.add('done');
      root.querySelector('.rp-confetti')?.classList.add('go');
    },
    ODO_MS + Math.max(0, reels - 1) * ODO_STAGGER + 60,
  );

  const els = [...root.querySelectorAll<HTMLElement>('[data-count]')];
  const t0 = performance.now();
  const dur = 1000;
  const step = (now: number) => {
    let more = false;
    for (const el of els) {
      const to = Number(el.dataset.count);
      const t = clamp((now - t0 - Number(el.dataset.delay ?? 0)) / dur, 0, 1);
      if (t < 1) more = true;
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = fmtCount(el.dataset.fmt, t >= 1 ? to : to * eased);
    }
    if (more && root.isConnected && els[0]?.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---------------------------------------------------------------------------
// Story title cards
// ---------------------------------------------------------------------------

export function chapterCardHtml(id: string, buttons: string): string {
  const ch = CHAPTERS.find((c) => c.id === id);
  if (!ch) return '';
  const n = chapterNumber(id);
  const obj = ch.objectives
    .map((o) => `<li><span class="chc-box"></span><span>${esc(t(o.text))}${o.optional ? ` <em>${t('optional')}</em>` : ''}</span></li>`)
    .join('');
  return `<div class="dlg chc">
    <span class="chc-num" aria-hidden="true">${n}</span>
    <div class="chc-c">
      <small class="chc-k">${esc(t('{story} · Chapter {n} of {total}', { story: t(STORY_TITLE), n, total: CHAPTERS.length }))}</small>
      <h1 class="chc-t">${esc(t(ch.title))}</h1>
      <p class="chc-b">${esc(t(ch.blurb))}</p>
      <div class="chc-o"><b>${t('Objectives')}</b><ul>${obj}</ul></div>
    </div>
    <div class="chc-f">${buttons}</div>
  </div>`;
}

export function endingCardHtml(game: Game, id: string, buttons: string): string {
  const e = ENDINGS.find((x) => x.id === id);
  const s = game.state;
  const decisions = (s.plot?.journal ?? []).filter((j) => j.kind === 'decision').length;
  return `<div class="dlg chc end">
    <span class="chc-num" aria-hidden="true">${I.star}</span>
    <div class="chc-c">
      <small class="chc-k">${esc(t('{story} · Ending', { story: t(STORY_TITLE) }))}</small>
      <h1 class="chc-t">${esc(e ? t(e.title) : id)}</h1>
      <p class="chc-b">${esc(e ? t(e.text) : '')}</p>
      <div class="chc-stats">
        <span><b>${game.day}</b>${t('days in business')}</span>
        <span><b>${decisions}</b>${t('decisions made')}</span>
        <span><b>${fmtMoneyShort(s.stats.earnedTotal)}</b>${t('house income')}</span>
      </div>
      <p class="chc-note">${t('That’s the end of the demo story. Your business keeps running — play on as long as you like.')}</p>
    </div>
    <div class="chc-f">${buttons}</div>
  </div>`;
}
