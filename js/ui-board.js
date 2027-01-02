// The board: photos of current goals first, then the next small thing for each.
import { T } from './text.js';
import * as store from './store.js';
import * as board from './board.js';
import { h, miniForm, icon, btn, swap, choices, nice, photo, say, guard, photoURL } from './ui-dom.js';
import { openSheet, closeSheets, goTab } from './ui-nav.js';
import { openGoal, nextStep, isOver, isPast, isMet, start, tick, plusOne, finish, overCard, pastRow, periodText } from './ui-goal.js';
import { rhythmOf } from './rhythm.js';
import { openSave } from './ui-save.js';
import { myDesign, madeView, openMaker } from './ui-maker.js';

const askedLater = new Set();
let layout = null, install = null, ro = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); install = e; });
addEventListener('appinstalled', () => { install = null; });

export async function getLayout() {
  layout ??= await store.getMeta('layout').catch(() => null);
  if (!board.LAYOUTS.includes(layout)) layout = board.LAYOUTS[0];
  return layout;
}
// the goal shown large in the "Big photo" look
export async function getBig() { const id = await store.getMeta('bigGoal').catch(() => null), now = store.goals('now'); return (now.find(g => g.id === id) || now[0])?.id; }
export function lookChooser(layout, big, redraw) {
  const now = store.goals('now');
  return h('div', { class: 'look' }, choices({ label: T.lookTitle, hideLabel: true, cls: 'seg', value: layout, options: board.LAYOUTS.map(v => ({ value: v, label: T.layouts[v] })), onpick: async v => { await setLayout(v); redraw(); } }),
    layout === 'single' && now.length > 1 && choices({ label: T.bigTitle, cls: 'big-pick', value: big, options: now.map(g => ({ value: g.id, label: g.title })), onpick: async v => { await store.setMeta('bigGoal', v).catch(() => {}); redraw(); } }));
}
// "now": the goals being worked on. "all": the whole vision board, with the list and what is done.
let view = null;
export async function getView() { view ??= await store.getMeta('boardView').catch(() => null); return view === 'mine' && myDesign() ? 'mine' : view === 'all' && hasMore() ? 'all' : 'now'; }
const everything = () => [...store.goals('now'), ...store.goals('later'), ...store.goals('done')];
export const goalsOf = v => v === 'now' ? store.goals('now') : everything();
const hasMore = () => store.goals('later').length + store.goals('done').length > 0;
export const viewChooser = (v, onpick) => (hasMore() || myDesign()) && choices({ label: T.viewTitle, hideLabel: true, cls: 'seg view-pick', value: v,
  options: [{ value: 'now', label: T.viewNow(store.goals('now').length) }, { value: 'all', label: T.viewAll(everything().length) }, ...(myDesign() ? [{ value: 'mine', label: T.viewMine }] : [])], onpick });
// opens the maker, and shows the result when it closes
const make = async () => { await setView('mine'); await openMaker(); };
const makeCard = () => myDesign() ? null : h('section', { class: 'keep' }, h('p', null, T.mkMakeWhy), btn(T.mkMake, { kind: 'main', icon: 'draw', onclick: () => guard(make) }));
const setView = async v => { view = v; await store.setMeta('boardView', v).catch(() => {}); };
export const wallLook = (layout, redraw) => choices({ label: T.lookTitle, hideLabel: true, cls: 'seg', value: layout === 'grid' ? 'grid' : 'collage', options: ['collage', 'grid'].map(v => ({ value: v, label: T.layouts[v] })), onpick: async v => { await setLayout(v); redraw(); } });
export async function setLayout(v) { layout = v; await store.setMeta('layout', v).catch(() => {}); }

// What was typed for a new goal waits here, even if the phone closes the app.
let draft = null, opening = false;
const keepDraft = v => { draft = v; store.setMeta('newGoal', v).catch(() => {}); };
export async function openNew(idea = '') {
  if (opening) return;
  opening = true;
  try { draft ??= (await store.getMeta('newGoal').catch(() => '')) || ''; } finally { opening = false; }
  const text = idea || draft, kept = idea ? draft : ''; // an example idea leaves the unfinished goal alone
  openSheet({ title: T.newTitle, cls: 'small', closeIcon: 'close', closeLabel: T.close, build(s) {
    const input = h('input', { type: 'text', id: 'new-goal', maxlength: 120, value: text, placeholder: T.quickHint, autocomplete: 'off', enterkeyhint: 'done' });
    const err = h('p', { class: 'problem', role: 'alert', hidden: true }, T.needTitle);
    let busy = false, added = false, once = false, found = null, wait;
    const often = h('div', { class: 'new-often' });
    const look = () => {
      const r = rhythmOf(input.value);
      if (JSON.stringify(r) === JSON.stringify(found)) return;
      found = r; once = false;
      swap(often, r && choices({ label: T.often, value: 'r', options: [{ value: 'r', label: T.newRhythm(r), icon: 'repeat' }, { value: 'o', label: T.once }], onpick: v => { once = v === 'o'; } }));
    };
    input.addEventListener('input', () => { err.hidden = true; clearTimeout(wait); wait = setTimeout(() => keepDraft(input.value), 400); look(); });
    s.onclose = () => { clearTimeout(wait); if (added) keepDraft(kept); else if (input.value !== idea || !last.hidden) keepDraft(input.value.trim() || kept); };
    const last = h('p', { class: 'tip', role: 'status', hidden: true });
    // Once added, the person is back where they were, or writes the next one: never left on the goal's page.
    const add = another => {
      if (busy) return;
      if (!input.value.trim()) { err.hidden = false; last.hidden = true; input.focus(); return; }
      busy = true;
      guard(async () => {
        look();
        const g = await store.addGoal({ title: input.value, repeat: found && !once ? { ...found, months: 1 } : null });
        clearTimeout(wait);
        if (another) {
          input.value = ''; keepDraft(kept); look();
          last.textContent = T.newAdded(g.title); last.hidden = false; input.focus();
        } else {
          added = true; await closeSheets();
          say(T.newAdded(g.title), T.addPhotos, () => openGoal(g.id));
        }
      }).finally(() => { busy = false; });
    };
    s.body.append(miniForm({}, () => add(false),
      h('label', { for: 'new-goal', class: 'big' }, T.newLabel), last, input, err, often, h('button', { class: 'btn main wide' }, icon('plus'), h('span', null, T.newGo)), btn(T.newAnother, { cls: 'wide', k: 'another', onclick: () => add(true) })));
    look();
    s.focus = input;
  } });
}

// Three blank prints on the board, waiting for photos.
function emptyArt() {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 340 200'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'art');
  const el = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p.append(e); return e; };
  const print = (x, y, w, ht, rot, draw) => {
    const g = el('g', { transform: `translate(${x} ${y}) rotate(${rot} ${w / 2} 0)` }, s);
    el('rect', { width: w, height: ht, rx: 5, class: 'a-paper' }, g);
    draw(g, w, ht);
    el('circle', { cx: w / 2, cy: 7, r: 7, class: 'a-pin' }, g);
  };
  print(12, 34, 96, 118, -5, (g, w) => { el('rect', { x: 9, y: 18, width: w - 18, height: 78, class: 'a-sky' }, g); el('path', { d: 'M9 96V74l24-26 17 18 15-13 22 24v19z', class: 'a-plum' }, g); el('circle', { cx: 70, cy: 36, r: 8, class: 'a-pin' }, g); });
  print(122, 12, 104, 146, 2, (g, w) => { el('rect', { x: 9, y: 18, width: w - 18, height: 106, class: 'a-plum' }, g); el('path', { d: 'M52 104V62', class: 'a-stem' }, g); el('circle', { cx: 52, cy: 52, r: 17, class: 'a-pin' }, g); el('circle', { cx: 52, cy: 52, r: 6, class: 'a-sky' }, g); el('path', { d: 'M52 92c-16 0-20-10-21-16 13-1 20 5 21 16zM52 100c14 0 19-8 20-14-12-1-19 4-20 14z', class: 'a-sky' }, g); });
  print(240, 40, 88, 110, 5, (g, w) => { el('rect', { x: 9, y: 18, width: w - 18, height: 70, class: 'a-pin' }, g); el('path', { d: 'M9 66c12-8 23-8 35 0s23 8 35 0v22H9z', class: 'a-plum' }, g); el('path', { d: 'M42 30v30M42 32l16 24H42z', class: 'a-sail' }, g); });
  return s;
}

const saveSection = v => h('section', { class: 'keep' }, h('h2', null, T.saveTitle),
  h('div', { class: 'pair' }, btn(T.saveWallpaper, { icon: 'phone', onclick: () => openSave('wallpaper', v) }), btn(T.saveA4, { icon: 'print', onclick: () => openSave('a4', v) })));

// The whole board: one wall of photos, as long as it needs to be. Photos load when they come near.
let near = null;
async function drawWall(root, mine, switcher) {
  const lay = await getLayout(), goals = everything();
  const tiles = await board.boardTiles(goals, async id => ({ id, blob: true }), { max: goals.length, cap: goals.length < 4 ? 3 : goals.length < 7 ? 2 : 1 });
  if (mine !== run) return;
  const wall = h('div', { class: 'mosaic wall', role: 'group', 'aria-label': T.wholeLabel, 'data-layout': lay === 'grid' ? 'grid' : 'collage' });
  const byId = new Map(goals.map(g => [g.id, g]));
  near?.disconnect();
  near = new IntersectionObserver(list => { for (const e of list) {
    const t = e.target.shown, el = e.target, has = el.querySelector('.photo');
    if (e.isIntersecting && !has) el.prepend(photo(t.photo.id, byId.get(t.goalId))); else if (!e.isIntersecting && has) has.remove();
  } }, { rootMargin: '900px 0px' });
  const els = tiles.map(t => { const el = tileEl(t, byId.get(t.goalId), true); el.shown = t; if (t.photo) near.observe(el); return el; });
  wall.append(...els);
  const place = () => {
    const w = wall.clientWidth; if (!w) return;
    const across = Math.max(1, Math.min(4, Math.round(w / (rem() * (w > 700 ? 16 : 10))))), side = w / across;
    const tall = Math.round(Math.max(els.length / across * side * (across === 1 ? .7 : 1.12), rem() * 17)); // one or two goals still make a board
    const rects = across === 1 ? els.map((_, i) => ({ x: 0, y: i * (tall / els.length), w, h: tall / els.length - 8 })) : board.wallTiles(els.length, lay, w, tall, 8, across);
    wall.style.height = tall + 'px';
    els.forEach((e, i) => { const r = rects[i]; Object.assign(e.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }); fitTile(e, r.h); });
  };
  ro?.disconnect(); ro = new ResizeObserver(place); ro.observe(wall);
  const y = root.querySelector('.wall') ? scrollY : null; // drawn again: stay at the same place
  swap(root, h('header', { class: 'top' }, h('h1', { tabindex: -1 }, T.wholeShort), btn(T.addGoal, { icon: 'plus', onclick: () => openNew() })),
    switcher, wall, h('div', { class: 'look' }, wallLook(lay, () => drawBoard(root))), makeCard(), saveSection('all'));
  place();
  if (y !== null) scrollTo({ top: y, behavior: 'instant' });
}

function tileEl(t, goal, whole) {
  const tid = t.photo && (t.photo.id || t.photo);
  return h('button', { type: 'button', class: 'tile' + (tid ? '' : ' plain-tile'), 'aria-label': T.openGoal(t.title) + (whole && goal.status !== 'later' ? `, ${goal.status === 'done' ? T.isDone : T.doing}` : ''), tabindex: t.first ? 0 : -1, 'aria-hidden': t.first ? null : 'true',
    'data-k': 'tile' + goal.id + (t.first ? '' : tid), style: tid ? null : { '--tile': t.color, '--tile-ink': inkOn(t.color) }, onclick: () => openGoal(goal.id) },
    tid && !whole && photo(tid, goal), t.first && h('span', { class: 'pin', 'aria-hidden': 'true' }),
    t.first && h('span', { class: 'strip' }, h('strong', null, t.title), whole && goal.status === 'done' ? h('span', { class: 'state' }, icon('check'), T.isDone) : whole && goal.status === 'later' ? null : progressLine(goal) || (whole && h('span', { class: 'state' }, T.doing)), tid || whole ? null : h('span', { class: 'add-hint' }, icon('photo'), T.addPhotos)));
}
export function inkOn(c) {
  const m = /^#?([\da-f]{6})$/i.exec(c || ''); if (!m) return '#fff';
  const l = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * l[0] + .7152 * l[1] + .0722 * l[2] > .179 ? '#2b0a1a' : '#ffffff';
}

// A slim bar with its words: "2 of 5 steps". It grows from where it last was.
const lastShare = new Map();
function progressLine(g) {
  const all = store.expectedCount(g), text = g.steps.length ? T.stepsOf(g.steps.filter(s => s.done).length, g.steps.length) : g.repeat ? (g.log.length > all ? T.times(g.log.length) : T.timesAll(g.log.length, all)) : null;
  if (!text) return null;
  const to = store.progress(g) * 100, fill = h('i', { style: { width: (lastShare.get(g.id) ?? to) + '%' } });
  requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = to + '%'; lastShare.set(g.id, to); }));
  return h('span', { class: 'prog' }, h('span', { class: 'bar' }, fill), h('span', null, text));
}
// Titles keep whole words: smaller letters first, and only a very long word is cut.
export function fitTile(e, height, least = 14.5) {
  const strip = e.querySelector('.strip'); if (!strip) return;
  const s = strip.querySelector('strong');
  e.classList.remove('tight', 'bare', 'cut'); s.style.fontSize = '';
  const px = parseFloat(getComputedStyle(s).fontSize);
  for (let k = px; s.scrollWidth > s.clientWidth + 1 && k > least; k -= 1) s.style.fontSize = k - 1 + 'px';
  if (s.scrollWidth > s.clientWidth + 1) e.classList.add('cut');
  const plain = e.matches('.plain-tile'); // words fill these tiles: measure the words themselves
  const room = plain ? [...strip.children].reduce((n, x) => n + x.offsetHeight + 10, -10) : strip.scrollHeight;
  if (room > height - 40) e.classList.add('tight');
  if (room > height - 10) e.classList.add('bare');
}
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 17;
const roomy = w => w / rem() >= 15; // with very large letters the goals stand under each other

let run = 0;
export async function drawBoard(root) {
  const mine = ++run;
  const now = store.goals('now'), later = store.goals('later'), any = now.length + later.length, done = store.goals('done').length;
  const month = new Date(store.today() + 'T12:00').toLocaleDateString(T.locale, { month: 'long' });
  const over = now.filter(isOver).find(g => !askedLater.has(g.id));
  const shown = await getView(), switcher = viewChooser(shown, async v => { await setView(v); await drawBoard(root); });
  if (mine !== run) return;
  if (shown === 'all') return drawWall(root, mine, switcher);
  if (shown === 'mine') {
    const parts = await madeView();
    if (mine !== run) return;
    ro?.disconnect(); near?.disconnect();
    return swap(root, h('header', { class: 'top' }, h('h1', { tabindex: -1 }, T.mkTitle), btn(T.addGoal, { icon: 'plus', onclick: () => openNew() })), switcher, parts, saveSection('mine'));
  }
  near?.disconnect();
  if (!now.length) {
    ro?.disconnect();
    swap(root, !any && !done ? h('div', { class: 'welcome' }, switcher, emptyArt(), h('h1', { tabindex: -1 }, T.emptyTitle), h('p', null, T.emptyText),
      btn(T.addFirst, { kind: 'main', icon: 'plus', cls: 'huge', onclick: () => openNew() }),
      h('h2', null, T.ideasTitle), h('div', { class: 'ideas' }, T.ideas.map(t => btn(t, { onclick: () => openNew(t) }))), makeCard())
      : h('div', { class: 'welcome' }, switcher, h('h1', { tabindex: -1 }, done ? T.nextUp(done) : T.pickTitle), h('p', null, done ? (later.length ? T.nextUpText : T.nextUpNew) : T.pickText),
        later.length > 0 && h('ul', { class: 'pickers' }, later.slice(0, 5).map(g => h('li', null, pickRow(g)))),
        h('div', { class: 'row' }, btn(T.addGoal, { icon: 'plus', kind: later.length ? 'plain' : 'main', onclick: () => openNew() }),
          done > 0 && btn(T.seeDone, { icon: 'map', onclick: () => goTab('map') }), later.length > 5 && btn(T.seeAll, { icon: 'list', onclick: () => goTab('goals') })), makeCard()));
    return;
  }
  const [lay, big, hinted] = await Promise.all([getLayout(), getBig(), store.getMeta('brightSeen').catch(() => true)]);
  const wide = Math.min(innerWidth, 1180) - 2 * rem();
  const tiles = await board.boardTiles(now, store.getPhoto, { layout: lay, big, cap: roomy(wide) ? 0 : 1 });
  await Promise.all(tiles.map(t => t.photo && photoURL(t.photo.id || t.photo).catch(() => {})));
  if (mine !== run) return;

  const mosaic = h('div', { class: 'mosaic', role: 'group', 'aria-label': T.boardLabel, 'data-layout': lay });
  const byId = new Map(now.map(g => [g.id, g]));
  const els = tiles.map(t => tileEl(t, byId.get(t.goalId)));
  mosaic.append(...els);
  const place = () => {
    const w = mosaic.clientWidth; if (!w) return;
    let rects;
    if (roomy(w)) { mosaic.style.height = ''; rects = board.layoutTiles(els.length, lay, w, mosaic.clientHeight, 8, tiles.map(t => t.weight)); }
    else { let y = 0; rects = els.map((e, i) => { const r = { x: 0, y, w, h: Math.round(rem() * (lay === 'single' && !i ? 15 : 10)) }; y += r.h + 8; return r; }); mosaic.style.height = y - 8 + 'px'; }
    els.forEach((e, i) => { const r = rects[i]; e.hidden = !r; if (r) Object.assign(e.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }); if (r) fitTile(e, r.h); });
  };
  ro?.disconnect(); ro = new ResizeObserver(place); ro.observe(mosaic);

  swap(root, h('header', { class: 'top' }, h('h1', { tabindex: -1 }, month), btn(T.addGoal, { icon: 'plus', onclick: () => openNew() })), switcher,
    h('div', { class: 'board-cols' },
      h('div', { class: 'col-a' }, over && overCard(over, () => { askedLater.add(over.id); drawBoard(root); }), mosaic,
        !hinted && now.some(g => g.photos.length) && h('div', { class: 'hint' }, h('p', null, T.brighter), btn(T.ok, { kind: 'quiet', onclick: () => guard(async () => { await store.setMeta('brightSeen', true); drawBoard(root); }) })),
        lookChooser(lay, big, () => drawBoard(root))),
      h('div', { class: 'col-b' },
        h('h2', null, T.nextTitle), h('div', { class: 'nexts' }, now.map(g => nextRow(g))),
        now.length < 3 && later.length > 0 && btn(T.pickMore, { icon: 'next', onclick: openPick }),
        makeCard(), saveSection('now'),
        install && h('section', { class: 'keep' }, h('h2', null, T.installTitle), h('p', null, T.installText), installBtn(root)))));
  place();
}
export const canInstall = () => !!install;
export const installBtn = root => btn(T.install, { icon: 'phone', onclick: async () => { const e = install; install = null; await e?.prompt(); drawBoard(root); } });

const pickRow = g => h('div', { class: 'picker' }, h('strong', null, g.title), btn(T.start, { icon: 'next', kind: 'main', k: 'start' + g.id, 'aria-label': `${T.start}: ${g.title}`, onclick: () => start(g.id) }));
function openPick() {
  openSheet({ title: T.pickMore, cls: 'small', build(s) {
    s.body.append(h('ul', { class: 'pickers' }, store.goals('later').map(g => h('li', null, h('div', { class: 'picker' }, h('strong', null, g.title), btn(T.start, { icon: 'next', kind: 'main', k: 'start' + g.id, 'aria-label': `${T.start}: ${g.title}`, onclick: () => guard(async () => { await closeSheets(); start(g.id); }) }))))));
  } });
}

function nextRow(g) {
  const name = h('button', { type: 'button', class: 'next-goal', 'data-k': 'ng' + g.id, onclick: () => openGoal(g.id) }, g.title);
  const s = nextStep(g), rows = [];
  if (isOver(g)) { if (askedLater.has(g.id)) rows.push(overCard(g)); else return null; }
  else if (isPast(g)) rows.push(pastRow(g, () => openGoal(g.id, { focus: 'date' })));
  if (g.repeat && !isOver(g)) rows.push(h('div', { class: 'next-line' },
    h('button', { type: 'button', class: 'plus-one' + (isMet(g) ? ' met' : ''), 'aria-label': T.plusLabel(g.title), 'data-k': 'plus' + g.id, onclick: () => plusOne(g.id) }, T.plusOne),
    h('div', null, h('p', { class: isMet(g) ? 'met-text' : '' }, isMet(g) && icon('check'), periodText(g)), h('p', { class: 'soft' }, isMet(g) ? T.metNow(g.repeat.per) : T.until(nice(g.repeat.until))))));
  if (s) rows.push(h('label', { class: 'step next-line' }, h('input', { type: 'checkbox', class: 'tick', 'aria-label': T.tick(s.text), 'data-k': 'nx' + g.id, onchange: () => tick(g.id, s.id) }), h('span', null, s.text)));
  else if (!g.repeat) rows.push(g.steps.length
    ? h('div', { class: 'row' }, h('p', null, T.allTicked), btn(T.didIt, { icon: 'check', kind: 'main', k: 'fin' + g.id, onclick: () => finish(g.id) }))
    : h('div', { class: 'row' }, btn(T.addSteps, { icon: 'plus', k: 'as' + g.id, onclick: () => openGoal(g.id, { focus: 'step' }) })));
  return h('section', { class: 'next' }, name, rows);
}
