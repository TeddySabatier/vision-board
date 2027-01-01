// Sheets and tabs, tied to the phone's back button. Falls back to no history inside strict frames.
import { h, icon, hush } from './ui-dom.js';
import { T } from './text.js';

const stack = [];
let tab = 'board', under = false, onTab = () => {}, useHistory = true, waiting = [], toBoard = false;
const host = () => document.getElementById('sheets');
const state = (extra = {}) => ({ vb: 1, tab, under, depth: stack.length, ...extra });
const push = s => { if (useHistory) try { history.pushState(s, ''); } catch { useHistory = false; } };
const replace = s => { if (useHistory) try { history.replaceState(s, ''); } catch { useHistory = false; } };

// When the app itself goes back (a page closes after its button), a second tap of the same finger is not meant.
let movedAt = -1e9, calmUntil = 0;
const goBack = n => { movedAt = performance.now(); history.go(-n); };
export const byApp = () => performance.now() - movedAt < 1000;
// for a moment no tap counts: the page under the finger has just changed after a wait
export const settle = (ms = 600) => { calmUntil = performance.now() + ms; };
export const settling = () => performance.now() < calmUntil;

export function startNav(fn) {
  onTab = fn;
  try { const s = history.state; if (s?.vb) { tab = s.tab; under = s.under; } } catch {}
  replace(state());
  addEventListener('popstate', e => {
    const s = e.state?.vb ? e.state : { tab: 'board', depth: 0, under: false };
    while (stack.length > s.depth) drop();
    // after a reload the entry behind can still be this tab: a tap on Board must reach the board anyway
    const asked = toBoard && s.tab !== 'board'; toBoard = false;
    const to = asked ? 'board' : s.tab;
    under = asked ? false : s.under;
    if (to !== tab) { tab = to; onTab(tab); }
    if (asked) replace(state());
    waiting.splice(0).forEach(f => f());
  });
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && !e.defaultPrevented && stack.length) { e.preventDefault(); closeSheets(); }
    if (e.key === 'Tab' && stack.length) keepInside(e);
  });
  onTab(tab);
}
function keepInside(e) {
  const box = stack.at(-1).el;
  const all = [...box.querySelectorAll('button,input,textarea,a[href],summary,[tabindex="0"]')].filter(x => !x.disabled && x.getClientRects().length);
  if (!all.length) return;
  const a = document.activeElement, first = all[0], last = all.at(-1);
  if (e.shiftKey && (a === first || a === box)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
}
export const currentTab = () => tab;
let fresh = false;
// the next page starts at its top, not where it was last left
export const startsAtTop = () => { const f = fresh; fresh = false; return f; };
// resolves once the tab is shown; async so that every path can be awaited
export async function goTab(t, { top = false } = {}) {
  hush(); fresh = top && t !== tab;
  if (t === tab) { scrollTo({ top: 0, behavior: top ? 'instant' : 'smooth' }); return; }
  if (t === 'board' && under && useHistory) { toBoard = true; return new Promise(done => { waiting.push(done); setTimeout(done, 600); goBack(1); }); }
  const first = tab === 'board';
  tab = t;
  if (first) { under = true; push(state()); } else { if (t === 'board') under = false; replace(state()); }
  onTab(t);
}

function refreshInert() {
  const top = stack.at(-1)?.el;
  document.getElementById('app').inert = !!top;
  for (const s of stack) s.el.inert = s.el !== top;
  document.documentElement.classList.toggle('has-sheet', !!top);
}
// build(sheet) fills sheet.body / sheet.foot and may set sheet.update and sheet.onclose
export function openSheet({ title, cls = '', build, bare = false, closeIcon = 'back', closeLabel = T.back }) {
  const opener = document.activeElement;
  hush();
  const sheet = { opener, key: opener?.dataset?.k };
  sheet.title = h('h1', { class: 'sheet-title', tabindex: -1 }, title);
  sheet.body = h('div', { class: 'sheet-body' });
  sheet.foot = h('div', { class: 'sheet-foot' });
  sheet.head = h('header', { class: 'sheet-head' },
    h('button', { type: 'button', class: 'btn quiet back', onclick: () => closeSheets() }, icon(closeIcon), h('span', null, closeLabel)), sheet.title);
  const inner = h('div', { class: 'sheet-in' }, bare ? null : sheet.head, sheet.body, sheet.foot);
  sheet.scroll = inner;
  sheet.el = h('section', { class: `sheet ${cls}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: -1,
    onclick: e => { if (e.target === sheet.el) closeSheets(); } }, inner);
  build(sheet);
  host().append(sheet.el);
  stack.push(sheet);
  push(state());
  refreshInert();
  (sheet.focus || sheet.el).focus({ preventScroll: true });
  return sheet;
}
function drop() {
  const s = stack.pop();
  hush();
  s.onclose?.();
  s.el.remove();
  refreshInert();
  const back = s.opener?.isConnected ? s.opener : s.key && [...document.querySelectorAll('[data-k]')].findLast(x => x.dataset.k === s.key);
  (back || stack.at(-1)?.el || document.querySelector('main'))?.focus?.({ preventScroll: true });
}
// Resolves once the sheets are really gone, so a new one can be opened safely.
export function closeSheets(n = 1) {
  n = Math.min(n, stack.length);
  if (!n) return Promise.resolve();
  const target = stack.length - n;
  return new Promise(done => {
    const finish = () => { while (stack.length > target) drop(); done(); };
    if (!useHistory) return finish();
    const t = setTimeout(finish, 600);
    waiting.push(() => { clearTimeout(t); finish(); });
    goBack(n);
  });
}
export const closeAll = () => closeSheets(stack.length);
export const sheetCount = () => stack.length;
export const updateSheets = () => stack.forEach(s => s.update?.());
