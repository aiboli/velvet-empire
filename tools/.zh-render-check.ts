import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Game } from '../src/sim/game';
import { createNewState } from '../src/sim/newGame';
import { spawnInquiry } from '../src/sim/inquiries';
import { rollStory } from '../src/sim/news';
import { useCatalog, enText, tx } from '../src/i18n';
import { APPS } from '../src/ui/apps';
import { HELP } from '../src/ui/help/content';
import type { UIState, AppId } from '../src/ui/state';

const table = Object.assign({}, ...fs.readdirSync('src/i18n/locales/zh-CN').filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(`src/i18n/locales/zh-CN/${f}`, 'utf8'))));
useCatalog('zh-CN', table);
const game = new Game(createNewState(7));
const ui: UIState = {
  confirm: null, focusLot: null, flyout: null, powerOpen: false, startQuery: '', desktopSel: null, notifClearedAt: 0,
  phoneFilter: 'all', inquiryId: null, assigning: false, phoneBanner: null,
  calView: 'day', calDay: null, calHidden: [], calSel: null,
  propTab: 'mine', hrPage: 'directory', hrPerson: null, hwTab: 'companions', hireVenue: {},
  cellSheet: 'pl', cellSel: 'A1', evLog: 'all', evSel: null,
  newsSel: null, newsSection: 'all', newsCity: 'all',
  mailFolder: 'inbox', mailTab: 'primary', mailSel: null,
  bankTab: 'accounts', bankFilter: 'all', bankPayee: '', bankAmt: '', bankMemo: '', bankStep: 'form', bankReceipt: null,
  nbPage: 'story', help: null, helpTopic: null, helpQ: '', helpPick: false, helpMiss: null, helpPeek: false, setPage: 'language',
};
let screens = 0;
function check(app: AppId) {
  const html = APPS[app].render({ game, ui });
  assert(html.length > 100 && /\p{Script=Han}/u.test(html), `${app}: no Chinese rendered`);
  assert(!/\{(?:[a-zA-Z]\w*|[^}]*,\s*(?:plural|select))\}/.test(html), `${app}: unresolved placeholder`);
  assert(!html.includes('[object Object]') && !html.includes('undefined') && !html.includes('NaN'), `${app}: broken value`);
  screens++;
  return html;
}
for (const app of Object.keys(APPS) as AppId[]) check(app);
const variants: [AppId, Partial<UIState>][] = [
  ['bank', { bankTab: 'transfer' }], ['bank', { bankTab: 'security' }],
  ['people', { hrPage: 'staff' }], ['people', { hrPage: 'compliance' }],
  ['hirewire', { hwTab: 'staff' }], ['properties', { propTab: 'lease' }],
  ['calendar', { calView: 'schedule' }], ['cells', { cellSheet: 'summary' }],
  ['casebook', { nbPage: 'people' }], ['casebook', { nbPage: 'chapters' }], ['casebook', { nbPage: 'decisions' }],
  ['settings', { setPage: 'about' }], ['mail', { mailTab: 'updates' }], ['mail', { mailTab: 'promotions' }],
];
for (const [app, patch] of variants) { Object.assign(ui, patch); check(app); }
for (const app of Object.keys(HELP) as AppId[]) {
  ui.help = app;
  ui.helpTopic = null;
  check(app);
  for (const section of HELP[app].sections) for (const topic of section.topics) {
    ui.helpTopic = topic.id;
    check(app);
  }
}
ui.help = null;
for (const platform of ['organic', 'nightpages', 'flirtr', 'velvet', 'walkin']) {
  for (let i = 0; i < 16; i++) {
    const inq = spawnInquiry(game, 'rustport', platform);
    ui.inquiryId = inq.id;
    const html = check('phone');
    assert(!html.includes(inq.msgT!), 'Phone used raw English template');
  }
}
for (const mail of game.state.mail ?? []) {
  ui.mailSel = mail.id;
  const html = check('mail');
  assert(!/[{}]/.test(tx(mail.body)), 'Mail placeholders remain');
  if (typeof mail.body === 'object') assert(tx(mail.body) !== enText(mail.body), 'Mail did not translate');
  assert(html.includes('Vmail') || /邮件|收件箱/.test(html), 'Mail app malformed');
}
for (const story of ['police-op', 'police-memo', 'rival-raided']) rollStory(game, story);
for (const article of game.state.news ?? []) {
  ui.newsSel = article.id;
  check('news');
  assert(tx(article.headline) !== enText(article.headline), 'News did not translate');
}
useCatalog('en', {});
assert(APPS.settings.render({ game, ui }).includes('About'), 'English locale switch failed');
useCatalog('zh-CN', table);
assert(check('settings').includes('关于'), 'Chinese locale switch failed');
console.log(`PASS: ${screens} app/detail/help renderings, client conversations on 5 sources, story mail, news, and EN↔zh-CN switching.`);
