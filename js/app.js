import { T } from './text.js';
import * as store from './store.js';
import { h, icon, say, hush, work } from './ui-dom.js';
import { startNav, goTab, currentTab, updateSheets, sheetCount, byApp, settling, startsAtTop } from './ui-nav.js';
import { drawBoard } from './ui-board.js';
import { drawGoals } from './ui-goals.js';
import { prepareSlice } from './ui-slice.js';
import { drawMap, leaveMap } from './ui-map.js';

const main = document.querySelector('main'), nav = document.querySelector('.tabs');
const root = { board: h('div', { class: 'page board' }), goals: h('div', { class: 'page goals' }), map: h('div', { class: 'page map' }) };
const spots = {};

function draw(tab = currentTab()) {
  const go = { board: () => drawBoard(root.board), goals: () => drawGoals(root.goals), map: () => drawMap(root.map, () => currentTab() === 'map') }[tab];
  return Promise.resolve().then(go).catch(e => { console.error(e); say(T.oops); });
}
let shownTab = null;
function show(tab) {
  hush();
  if (shownTab) spots[shownTab] = scrollY;
  const moved = shownTab && shownTab !== tab;
  if (shownTab === 'map' && moved) leaveMap();
  shownTab = tab;
  main.replaceChildren(root[tab]);
  document.body.dataset.tab = tab;
  for (const b of nav.children) b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false');
  document.title = tab === 'board' ? T.appName : `${T.tabs[tab]} – ${T.appName}`;
  const y = startsAtTop() ? 0 : spots[tab] || 0;
  draw(tab).then(() => { scrollTo(0, y); });
}
nav.setAttribute('aria-label', T.nav);
nav.append(...['board', 'goals', 'map'].map(t => h('button', { type: 'button', 'data-tab': t, 'data-k': 'tab-' + t, onclick: () => goTab(t) }, h('span', { class: 'tab-ic' }, icon(t === 'goals' ? 'list' : t)), T.tabs[t])));

// A shaky double tap must never press what has just appeared under the finger: a second tap
// in the same place within 0.7 s is ignored. Counters, the map and text fields may be tapped fast.
let tap = { at: -1e9, x: 0, y: 0 }, twice = false;
addEventListener('pointerdown', e => {
  twice = e.timeStamp - tap.at < 700 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 28;
  tap = { at: e.timeStamp, x: e.clientX, y: e.clientY };
}, true);
addEventListener('click', e => {
  if (!(twice || settling()) || !e.detail || e.target.closest?.('.counter, .fast, .page.map, textarea, input:not([type=checkbox])')) return;
  e.preventDefault(); e.stopPropagation();
}, true);

// any key, or going back with the phone's own button, means the second tap is meant
for (const t of ['input', 'keydown']) addEventListener(t, () => { tap.at = -1e9; }, true);
addEventListener('popstate', () => { if (!byApp()) tap.at = -1e9; }, true);

let asked = false;
const redraw = () => { if (asked) return; asked = true; queueMicrotask(() => { asked = false; draw(); updateSheets(); }); };

async function begin() {
  await store.init();
  prepareSlice().catch(() => {});
  store.onChange(redraw);
  addEventListener('vb-redraw', redraw);
  store.recordOpen().catch(() => {});
  startNav(show);
  document.documentElement.classList.add('ready');
  if (!store.isPersistent()) say(T.notKept);
  // a new day while the app stayed open
  let day = store.today();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && store.today() !== day) { day = store.today(); store.recordOpen().catch(() => {}); redraw(); } });
  try { worker(); } catch { /* strict frames refuse workers */ }
}
function worker() {
  if (window.claude || !('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
  const sw = navigator.serviceWorker;
  let had = !!sw.controller, due = false, touched = 0, looked = Date.now();
  // A new version starts by itself, at a moment when nothing is open or being typed.
  const quiet = () => !sheetCount() && !work.now && !document.querySelector('#toast.on button') && Date.now() - touched > 1500
    && ![...document.querySelectorAll('main input')].some(i => i.value && /^(text|)$/.test(i.type));
  const restart = () => { if (!due || !quiet()) return; due = false; try { sessionStorage.setItem('updated', '1'); } catch {} location.reload(); };
  for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { touched = Date.now(); }, true);
  sw.addEventListener('controllerchange', () => { if (!had) { had = true; return; } due = true; restart(); setInterval(restart, 1000); });
  sw.register('sw.js').then(reg => {
    // phones keep the app open for days: look again when it comes back
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - looked > 6e5) { looked = Date.now(); reg.update().catch(() => {}); } });
  }).catch(() => { /* not allowed here: the app still works online */ });
  try { if (sessionStorage.getItem('updated')) { sessionStorage.removeItem('updated'); say(T.updated); } } catch {}
}
begin().catch(e => { console.error(e); main.replaceChildren(h('p', { class: 'none', role: 'alert' }, T.noStart)); });
