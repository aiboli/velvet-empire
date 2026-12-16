import { BALANCE } from '../../config/game';
import { t } from '../../i18n';
import { GOALS } from '../../sim/events';
import type { Game } from '../../sim/game';
import { ledgerLabel } from '../../sim/report';
import { act, esc } from '../html';
import { I } from '../icons';
import type { Ctx, UIState } from '../state';

interface Cell {
  /** Display text, already translated (ignored when `n` is set). */
  t: string;
  /** Numeric value, shown in accounting format. */
  n?: number;
  /** Formula shown in the formula bar (spreadsheet syntax stays as it is). */
  f?: string;
  cls?: string;
}

interface Grid {
  rows: Cell[][];
  cols: number;
}

const COLS = 'ABCDEFGHIJKLMNOP';
const EMPTY: Cell = { t: '' };
/** Ledger categories (sim keys) in the order the P&L lists them; others follow. */
const LEDGER_ROWS = ['Bookings', 'Deposits kept', 'Story', 'Favors', 'Rent', 'Wages', 'Advertising', 'Legal', 'Fines', 'Hiring', 'Bonuses', 'Venues', 'Expansion', 'Rides', 'Transfers', 'Household'];

const fmtN = (n: number) => Math.abs(Math.round(n)).toLocaleString('en-US');
const money = (n: number) =>
  `<span class="xl-cur">$</span><span>${Math.round(n) === 0 ? '-' : n < 0 ? `(${fmtN(n)})` : fmtN(n)}</span>`;

function plGrid(game: Game): Grid {
  const s = game.state;
  const days = s.ledger.slice(-7);
  const cats = LEDGER_ROWS.filter((c) => days.some((d) => d.lines[c]));
  for (const d of days) for (const k of Object.keys(d.lines)) if (!cats.includes(k)) cats.push(k);
  const L = (i: number) => COLS[i];
  const lastCol = L(Math.max(1, days.length));
  const rows: Cell[][] = [
    [
      { t: t('Category'), cls: 'hd' },
      ...days.map((d) => ({ t: d.day === game.day ? t('Day {day} (today)', { day: d.day }) : t('Day {day}', { day: d.day }), cls: 'hd r' })),
      { t: t('Total'), cls: 'hd r' },
    ],
  ];
  const first = 2;
  cats.forEach((cat, i) => {
    const r = first + i;
    const vals = days.map((d) => d.lines[cat] ?? 0);
    rows.push([
      { t: t(ledgerLabel(cat)) },
      ...vals.map((v) => ({ t: '', n: v })),
      { t: '', n: vals.reduce((a, b) => a + b, 0), f: `=SUM(B${r}:${lastCol}${r})`, cls: 'tot' },
    ]);
  });
  const netRow = first + cats.length;
  const nets = days.map((d) => Object.values(d.lines).reduce((a, b) => a + b, 0));
  rows.push([
    { t: t('Net income'), cls: 'b' },
    ...nets.map((v, j) => ({
      t: '',
      n: v,
      f: cats.length ? `=SUM(${L(j + 1)}${first}:${L(j + 1)}${netRow - 1})` : '=0',
      cls: 'net',
    })),
    { t: '', n: nets.reduce((a, b) => a + b, 0), f: `=SUM(B${netRow}:${lastCol}${netRow})`, cls: 'net tot' },
  ]);
  rows.push([]);
  rows.push([{ t: t('Cash on hand'), cls: 'b' }, { t: '', n: s.cash, f: "='Bank account'!B2", cls: s.cash < 0 ? 'b hl bad' : 'b hl' }]);
  rows.push([{ t: t('Tonight’s bill (00:00)') }, { t: '', n: -game.dailyCosts(), f: '=-SUM(Rent,Wages,Advertising,Legal)' }]);
  rows.push([
    { t: t('Midnights in the red') },
    {
      t: t('{n} of {max}', { n: s.negativeDays, max: BALANCE.bankruptcyDays }),
      cls: `r${s.negativeDays ? ' bad' : ''}`,
      f: `=COUNTIF(Cash,"<0") → ${t('bankrupt at {n}', { n: BALANCE.bankruptcyDays })}`,
    },
  ]);
  return { rows, cols: days.length + 2 };
}

function summaryGrid(game: Game): Grid {
  const s = game.state;
  const bill = game.dailyCosts();
  const runway = bill > 0 ? (s.cash / bill).toFixed(1) : '∞';
  const left = BALANCE.bankruptcyDays - s.negativeDays;
  const rows: Cell[][] = [
    [{ t: t('Metric'), cls: 'hd' }, { t: t('Value'), cls: 'hd r' }, { t: t('Notes'), cls: 'hd' }],
    [
      { t: t('Cash on hand') },
      { t: '', n: s.cash, cls: s.cash < 0 ? 'bad' : '' },
      {
        t: s.negativeDays ? t('In the red — {n, plural, one {# midnight} other {# midnights}} to bankruptcy', { n: left }) : t('In the black'),
        cls: s.negativeDays ? 'bad' : 'mut',
      },
    ],
    [{ t: t('Tonight’s bill') }, { t: '', n: -bill }, { t: t('Rent, wages, ads and legal — charged at 00:00'), cls: 'mut' }],
    [{ t: t('Runway (days)') }, { t: runway, f: '=B2/-B3', cls: 'r' }, { t: t('How long cash lasts with no income'), cls: 'mut' }],
    [{ t: t('House income (all time)') }, { t: '', n: s.stats.earnedTotal }, { t: t('After companions’ cuts'), cls: 'mut' }],
    [{ t: t('Clients served') }, { t: String(s.stats.served), cls: 'r' }],
    [{ t: t('Inquiries received') }, { t: String(s.stats.inquiries), cls: 'r' }],
    [{ t: t('Police busts') }, { t: String(s.stats.busts), cls: `r${s.stats.busts ? ' bad' : ''}` }],
    [{ t: t('Incidents') }, { t: String(s.stats.incidents), cls: `r${s.stats.incidents ? ' bad' : ''}` }],
    [{ t: t('Goals completed') }, { t: `${s.goalsDone.length} / ${GOALS.length}`, cls: 'r' }],
  ];
  return { rows, cols: 3 };
}

function cellHtml(c: Cell, ref: string, sel: boolean): string {
  let cls = c.cls ?? '';
  let content = esc(c.t);
  if (c.n !== undefined) {
    content = money(c.n);
    cls += ` n${c.n < 0 ? ' neg' : ''}`;
  }
  return `<td class="${cls}${sel ? ' sel' : ''}"${act('cell', { ref })}>${content}</td>`;
}

/** Cells: a spreadsheet app showing the books, with a working formula bar. */
export function renderCells({ game, ui }: Ctx): string {
  const g = ui.cellSheet === 'pl' ? plGrid(game) : summaryGrid(game);
  const nCols = Math.max(g.cols + 2, 9);
  const nRows = Math.max(g.rows.length + 8, 24);
  const m = /^([A-Z])(\d+)$/.exec(ui.cellSel);
  const selCol = m ? COLS.indexOf(m[1]) : -1;
  const selRow = m ? Number(m[2]) - 1 : -1;
  let selCell: Cell = EMPTY;
  let body = '';
  for (let r = 0; r < nRows; r++) {
    let tr = `<tr><th class="xl-rh${r === selRow ? ' on' : ''}">${r + 1}</th>`;
    for (let c = 0; c < nCols; c++) {
      const ref = `${COLS[c]}${r + 1}`;
      const cell = g.rows[r]?.[c] ?? EMPTY;
      if (r === selRow && c === selCol) selCell = cell;
      tr += cellHtml(cell, ref, r === selRow && c === selCol);
    }
    body += `${tr}</tr>`;
  }
  const head = `<tr><th class="xl-corner"></th>${Array.from({ length: nCols }, (_, i) => `<th class="${i === selCol ? 'on' : ''}">${COLS[i]}</th>`).join('')}</tr>`;
  const cols = `<col style="width:40px"><col style="width:${ui.cellSheet === 'pl' ? 180 : 190}px">${Array.from({ length: nCols - 1 }, (_, i) =>
    `<col style="width:${ui.cellSheet === 'summary' && i === 1 ? 300 : 108}px">`,
  ).join('')}`;
  // A fixed width keeps the columns their size in a narrow window, so the sheet scrolls instead of squeezing.
  const gridW = 40 + (ui.cellSheet === 'pl' ? 180 : 190) + (nCols - 1) * 108 + (ui.cellSheet === 'summary' ? 300 - 108 : 0);
  const formula = selCell.f ?? (selCell.n !== undefined ? String(Math.round(selCell.n)) : selCell.t);
  const sheet = (id: UIState['cellSheet'], label: string) => `<button class="${ui.cellSheet === id ? 'on' : ''}"${act('sheet', { s: id })}>${esc(label)}</button>`;
  const menu = [t('File'), t('Home'), t('Insert'), t('Page Layout'), t('Formulas'), t('Data'), t('Review'), t('View')];
  // Two-word labels break onto two lines, like the real ribbon (one line in languages without spaces).
  const twoLines = (s: string) => esc(s).replace(' ', '<br>');
  return `<div class="xl">
    <div class="xl-tabs-top">${menu.map((x, i) => `<span${i === 1 ? ' class="on"' : ''}>${esc(x)}</span>`).join('')}<button class="xl-help"${act('help', { app: 'cells' })} title="${esc(
      t('Help (F1)'),
    )}">${t('Help')}</button></div>
    <div class="xl-ribbon">
      <div class="xl-grp"><div class="xl-big">${I.note}<span>${t('Paste')}</span></div><label>${t('Clipboard')}</label></div>
      <div class="xl-grp"><div class="xl-row"><span class="xl-dd w">Aptos Narrow</span><span class="xl-dd">11</span></div><div class="xl-row"><b>B</b><i>I</i><u>U</u><span class="xl-fill"></span><span class="xl-fontc">A</span></div><label>${t(
        'Font',
      )}</label></div>
      <div class="xl-grp"><div class="xl-row"><span class="xl-al"></span><span class="xl-al c"></span><span class="xl-al r"></span></div><div class="xl-row"><span class="xl-dd w">${t(
        'Wrap Text',
      )}</span></div><label>${t('Alignment')}</label></div>
      <div class="xl-grp"><div class="xl-row"><span class="xl-dd w">${t('Accounting')}</span></div><div class="xl-row"><span>$</span><span>%</span><span>,</span><span>.00</span></div><label>${t(
        'Number',
      )}</label></div>
      <div class="xl-grp"><div class="xl-big">${I.grid}<span>${twoLines(t('Conditional Formatting'))}</span></div><label>${t('Styles')}</label></div>
      <div class="xl-grp"><div class="xl-big"><b class="xl-sigma">Σ</b><span>${t('AutoSum')}</span></div><label>${t('Editing')}</label></div>
    </div>
    <div class="xl-fbar"><span class="xl-name">${esc(ui.cellSel)}</span><span class="xl-fx">${I.x}${I.check}<i>fx</i></span><span class="xl-formula">${esc(formula)}</span></div>
    <div class="xl-grid-wrap"><table class="xl-grid" style="width:${gridW}px"><colgroup>${cols}</colgroup><thead>${head}</thead><tbody>${body}</tbody></table></div>
    <div class="xl-sheets"><span class="xl-nav">${I.chevL}${I.chevR}</span>${sheet('pl', t('P&L'))}${sheet('summary', t('Summary'))}<span class="xl-add">${I.plus}</span></div>
    <div class="xl-status"><span>${t('Ready')}</span><span class="xl-sp"></span>${
      selCell.n !== undefined ? `<span>${esc(t('Sum: {amount}', { amount: `$${Math.round(selCell.n).toLocaleString('en-US')}` }))}</span>` : ''
    }<span class="xl-zoom">−<i></i>+ 100%</span></div>
  </div>`;
}
