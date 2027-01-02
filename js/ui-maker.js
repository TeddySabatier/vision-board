// "My board": the board a person makes. Pick pictures, tap a template, shuffle, drag. Every change is saved at once.
import { T } from './text.js';
import * as store from './store.js';
import * as board from './board.js';
import * as maker from './maker.js';
import { DEFAULT, GROUNDS, PATTERNS, toneOf, roomOf, drawGround, randomGround } from './ground.js';
import { h, btn, iconBtn, icon, swap, choices, say, guard, photoURL, photoInfo, miniForm } from './ui-dom.js';
import { openSheet, closeSheets } from './ui-nav.js';
import { addFiles, openOnline, openDrawings, pickTile } from './ui-photos.js';
import { openGoal } from './ui-goal.js';
import { fitTile, inkOn } from './ui-board.js';

const SHAPE = 1008 / 1692; // as on a phone background, so the board looks the same there
const goalOfPhoto = () => new Map(store.goals().flatMap(g => g.photos.map(p => [p, g])));
const nameOf = it => it.words || (it.goal ? store.goal(it.goal) : goalOfPhoto().get(it.photo))?.title || '';
const keyOf = it => it.photo || it.goal || it.words;

// What can be shown now: pictures and goals may have been deleted since.
function known(design) {
  if (!design) return null;
  const owner = goalOfPhoto(), own = new Set(store.madeBoard().photos);
  const has = id => owner.has(id) || own.has(id), bg = design.bg?.photo && !has(design.bg.photo) ? { ...design.bg, photo: undefined } : design.bg;
  return { ...design, bg, items: design.items.filter(i => i.words || (i.photo ? owner.has(i.photo) || own.has(i.photo) : store.goal(i.goal))) };
}
export const myDesign = () => { const d = known(store.madeBoard().design); return d?.items.length ? d : null; };

// -> one tile per item, as board.js draws them
async function tilesOf(design) {
  const owner = goalOfPhoto(), named = new Set(), all = store.goals().map(g => g.id);
  return Promise.all(design.items.map(async (it, i) => {
    if (it.words) return { title: it.words, color: board.COLORS[it.color], photo: null, first: true };
    const g = it.goal ? store.goal(it.goal) : owner.get(it.photo);
    if (it.goal) { named.add(g.id); return { title: g.title, color: board.COLORS[Math.max(0, all.indexOf(g.id)) % board.COLORS.length], photo: null, first: true, goalId: g.id }; }
    const first = !!g && design.titles && !named.has(g.id); if (g) named.add(g.id);
    return { title: g?.title || '', photo: await store.getPhoto(it.photo).catch(() => null), first, goalId: g?.id };
  }));
}
const ratios = design => design.items.map(i => { const p = i.photo && photoInfo(i.photo); return { size: i.size, ratio: p?.w && p?.h ? p.w / p.h : 1.2, pos: i.pos }; });
const shapes = design => ratios(design).map(r => r.ratio);
const placed = design => maker.settle(design, shapes(design)); // in the free template every picture has its own place
const loaded = design => Promise.all(design.items.map(i => i.photo && photoURL(i.photo).catch(() => {})));

// For the phone background and the A4 page.
export async function madePicture() {
  const d = myDesign(); if (!d) return null;
  await loaded(d);
  const shapes = ratios(d);
  return { design: d, look: maker.lookOf(d), ground: { bg: d.bg || DEFAULT, photo: d.bg?.photo ? await store.getPhoto(d.bg.photo).catch(() => null) : null }, tiles: await tilesOf(d), place: (w, ht, gap) => maker.place(d.template, shapes, w, ht, gap) };
}

// one opened photo is kept: the same background is drawn many times
let opened = { id: null };
async function groundPhoto(id) {
  if (opened.id !== id) opened = { id, bmp: store.getPhoto(id).then(p => createImageBitmap(p.blob, { imageOrientation: 'from-image' })).catch(() => null) };
  return opened.bmp;
}
// The tiles on the screen. They are kept from one drawing to the next, so they glide to their new places.
function canvas(el, { onclick }) {
  let tiles = new Map(), rects = [], painted = '';
  const back = h('canvas', { class: 'mk-ground', 'aria-hidden': 'true' }), frame = h('div', { class: 'mk-frame' }, back, el);
  // the background: drawn again only when it or the size changed
  const paint = async d => {
    const w = frame.clientWidth, ht = frame.clientHeight, bg = d.bg || DEFAULT, sign = JSON.stringify([bg, w, ht]); if (!w || sign === painted) return;
    painted = sign;
    const bmp = bg.photo ? await groundPhoto(bg.photo) : null; if (sign !== painted) return;
    const k = Math.min(3, devicePixelRatio || 1); back.width = w * k; back.height = ht * k;
    drawGround(back.getContext('2d'), bg, back.width, back.height, { bmp });
  };
  const draw = async (d, picked = -1) => {
    await loaded(d);
    const list = await tilesOf(d), next = new Map(), count = new Map();
    const els = d.items.map((it, i) => {
      let k = keyOf(it); const c = (count.get(k) || 0) + 1; count.set(k, c); k += '#' + c;
      const t = list[i], sign = [t.title, t.first, t.color].join('|');
      let e = tiles.get(k);
      if (!e || e.sign !== sign) {
        const pic = it.photo && h('img', { class: 'photo', alt: '', draggable: 'false' });
        if (pic) photoURL(it.photo).then(u => { if (u) pic.src = u; }).catch(() => {});
        const fresh = h('button', { type: 'button', class: 'tile' + (it.photo ? '' : ' plain-tile'), style: it.photo ? null : { '--tile': t.color, '--tile-ink': inkOn(t.color) }, onclick: ev => onclick(fresh.at, ev) },
          pic, t.first && t.title && h('span', { class: 'strip' }, h('strong', null, t.title)));
        if (e) { for (const k of ['left', 'top', 'width', 'height', 'rotate', 'zIndex']) fresh.style[k] = e.style[k]; }
        e = fresh; e.sign = sign;
      }
      e.at = i; e.dataset.k = 'mk' + k; e.setAttribute('aria-label', T.mkTile(t.title || T.mkPicture, i + 1)); next.set(k, e);
      e.classList.toggle('picked', i === picked); if (picked !== -2) e.setAttribute('aria-pressed', String(i === picked));
      return e;
    });
    const a = document.activeElement?.closest?.('.tile') && el.contains(document.activeElement) ? document.activeElement.dataset.k : null;
    for (const [k, e] of tiles) if (next.get(k) !== e) e.remove();
    els.forEach((e, i) => { if (el.children[i] !== e) el.insertBefore(e, el.children[i] || null); });
    if (a) [...el.children].find(x => x.dataset.k === a)?.focus({ preventScroll: true });
    tiles = next; el.dataset.layout = d.template === 'free' ? 'free' : d.template === 'collage' || d.template === 'star' ? 'collage' : 'grid';
    place(d);
  };
  const place = d => {
    const side = roomOf(d.bg).side; el.style.inset = `${side / 17.64}% ${side / 10.8}%`;
    paint(d);
    const w = el.clientWidth, ht = el.clientHeight; if (!w || !ht) return;
    const em = parseFloat(getComputedStyle(document.documentElement).fontSize) || 17;
    const look = maker.lookOf(d), px = frame.clientWidth / 1080, edge = look.edge * px;
    for (const [k, v] of Object.entries({ '--bw': edge + 'px', '--bw-plain': (look.all ? edge : 0) + 'px', '--bc': look.color, '--br': look.radius * px + 'px', '--tf': look.text })) el.style.setProperty(k, v);
    rects = maker.place(d.template, ratios(d), w, ht, Math.max(4, w * roomOf(d.bg).gap / 1080));
    const on = d.template === 'free' && rects[[...el.children].findIndex(e => e.matches('.picked'))]; // the outline of the chosen picture, above everything that covers it
    el.classList.toggle('ring', !!on); if (on) for (const [k, v] of Object.entries({ x: on.x + 'px', y: on.y + 'px', w: on.w + 'px', h: on.h + 'px', r: on.r + 'deg' })) el.style.setProperty('--ring-' + k, v);
    const order = rects.map((_, i) => i).sort((a, b) => (rects[a].z ?? 0) - (rects[b].z ?? 0));
    [...el.children].forEach((e, i) => { const r = rects[i]; if (!r) return; Object.assign(e.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px', rotate: r.r === undefined ? '' : r.r + 'deg', zIndex: r.r === undefined ? '' : String(order.indexOf(i) + 1) }); if (!e.matches('.held')) label(e, r, edge, look.text, em); });
  };
  const label = (e, r, edge, text, em) => {
    const most = Math.min(r.w, r.h) * board.EDGE_MAX; for (const k of ['--bw', '--bw-plain']) edge > most ? e.style.setProperty(k, Math.min(most, parseFloat(el.style.getPropertyValue(k)) || 0) + 'px') : e.style.removeProperty(k);
    edge = Math.min(edge, most);
    const photo = !!e.querySelector('.photo'), strong = e.querySelector('strong'), w = r.w - 2 * edge, ht = r.h - 2 * edge; if (!strong) return;
    const room = photo ? 24 : 10, try1 = size => {
      e.style.setProperty('--tf', size);
      const small = photo && (w < 4.4 * em * size || ht < 3.3 * em * size); e.classList.toggle('mute', small); if (small) return false; // too small to be read
      fitTile(e, ht, (el.matches('.edit') ? 10.5 : 14.5) * Math.min(1, size));
      const lines = Math.floor((ht - room) / (parseFloat(getComputedStyle(strong).fontSize) * 1.2)); // whole lines only
      strong.style.webkitLineClamp = Math.max(1, Math.min(photo ? 2 : 6, lines));
      return strong.scrollHeight <= strong.clientHeight + 3;
    };
    if (!try1(text) && text > 1) try1(1); // large letters only where the title fits
  };
  return { frame, draw, place, get rects() { return rects; } };
}

// The board itself, on the Board page.
let watch = null;
export async function madeView() {
  const d = myDesign(); if (!d) return null;
  const el = h('div', { class: 'mosaic made', role: 'group', 'aria-label': T.mkTitle });
  const c = canvas(el, { onclick: i => { const it = d.items[i], g = it.goal ? store.goal(it.goal) : goalOfPhoto().get(it.photo); if (g) openGoal(g.id); else openMaker(); } });
  await c.draw(d, -2);
  watch?.disconnect(); watch = new ResizeObserver(() => c.place(d)); watch.observe(el);
  const on = new Set(d.items.map(i => i.goal || goalOfPhoto().get(i.photo)?.id)), missing = store.goals().filter(g => g.status !== 'done' && !on.has(g.id));
  const room = maker.MAX_ITEMS - d.items.length;
  return [c.frame, missing.length > 0 && room > 0 && h('div', { class: 'hint' }, h('p', null, T.mkMissing(missing.length)),
    btn(T.mkAddThem, { kind: 'quiet', onclick: () => guard(() => store.saveDesign(placed({ ...d, items: [...d.items, ...missing.slice(0, room).map(g => (g.photos[0] ? { photo: g.photos[0], size: 1 } : { goal: g.id, size: 1 }))] }))) })),
  btn(T.mkChange, { icon: 'draw', kind: 'second', cls: 'wide', onclick: () => openMaker() })];
}

// A small drawing of each template, made by the template itself.
function sketch(t, n) {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), count = Math.max(5, Math.min(9, n));
  s.setAttribute('viewBox', '0 0 48 80'); s.setAttribute('aria-hidden', 'true');
  maker.place(t, Array.from({ length: count }, (_, i) => ({ ratio: [1.4, .8, 1, 1.3][i % 4], size: [1.7, 1, 1, 1.3][i % 4] })), 48, 80, 2.5).forEach((r, i) => {
    const e = document.createElementNS(NS, 'rect'); if (r.r) e.setAttribute('transform', `rotate(${r.r} ${r.x + r.w / 2} ${r.y + r.h / 2})`); for (const [k, v] of Object.entries({ x: r.x, y: r.y, width: r.w, height: r.h, rx: 1.5, class: 'sk' + i % 3 })) e.setAttribute(k, v); s.append(e);
  });
  return s;
}

let opening = false;
export async function openMaker() {
  if (opening || document.querySelector('.sheet.maker')) return;
  opening = true;
  try { await open(); } finally { opening = false; }
}
async function open() {
  await store.readyBoard();
  let d = known(store.madeBoard().design), fresh = false;
  if (!d) { d = maker.firstBoard(store.goals(), store.madeBoard().photos); fresh = true; }
  if (fresh && d.items.length) await store.saveDesign(d);
  d = placed(d);
  openSheet({ title: T.mkTitle, cls: 'maker', closeIcon: 'check', closeLabel: T.mkReady, build(s) {
    const past = []; let picked = -1, swapping = false, scrolled = 0, saving = Promise.resolve();
    const el = h('div', { class: 'mosaic made edit', role: 'group', 'aria-label': T.mkTitle });
    const undo = btn(T.undo, { icon: 'undo', kind: 'quiet', cls: 'fast', onclick: () => guard(async () => { const p = past.pop(); if (!p) return; undo.disabled = !past.length; await p.back?.(); set(known(p.d), -1, false); }) });
    s.head.append(undo);
    const tools = h('div', { class: 'mk-tools' }), said = h('p', { class: 'mk-said soft', role: 'status' });
    const c = canvas(el, { onclick: i => tap(i) });
    const stage = h('div', { class: 'mk-stage' }, c.frame);
    const free = () => d.template === 'free', ratioAt = i => shapes(d)[i];
    const show = async () => {
      stage.hidden = !d.items.length;
      bar(); await c.draw(d, picked);
    };
    // one change: remembered for Undo, saved at once
    function set(next, at = -1, keep = true, back = null) {
      if (!next || next === d) return;
      next = placed(next);
      if (keep) { past.push({ d, back }); if (past.length > 60) past.shift(); }
      d = next; picked = at; swapping = false; const shown = show();
      saving = saving.then(() => guard(() => store.saveDesign(d)));
      return shown;
    }
    function tap(i) {
      if (el.dragged) return;
      if (swapping && picked >= 0) return i === picked ? (swapping = false, show()) : set(maker.swapItems(d, picked, i), i);
      picked = picked === i ? -1 : i; show();
    }
    function bar() {
      const n = d.items.length, it = d.items[picked];
      undo.disabled = !past.length;
      said.textContent = !n ? T.mkEmpty : swapping ? T.mkSwapWith : it ? nameOf(it) || T.mkPicture : free() ? T.mkFreeHint : past.length ? '' : fresh ? `${T.mkFirst} ${T.mkHint}` : T.mkHint;
      said.hidden = !said.textContent;
      const at = tools.querySelector('.mk-templates')?.scrollLeft ?? scrolled; scrolled = at;
      const big = it && maker.resize(d, picked, 1, c.rects), small = it && maker.resize(d, picked, -1, c.rects);
      swap(tools, said,
        it ? h('div', { class: 'mk-row mk-one' },
          btn(T.mkReplace, { icon: 'photo', onclick: () => openReplace(() => d, next => set(next, picked), picked) }),
          btn(T.mkBigger, { icon: 'plus', cls: 'fast', disabled: !big, onclick: () => { const r = maker.resize(d, picked, 1, c.rects); if (r) set(r.d, r.at); } }),
          btn(T.mkSmaller, { icon: 'minus', cls: 'fast', disabled: !small, onclick: () => { const r = maker.resize(d, picked, -1, c.rects); if (r) set(r.d, r.at); } }),
          free() && btn(T.mkTilt, { icon: 'tilt', cls: 'fast', onclick: () => set(maker.move(d, picked, ratioAt(picked), { turn: d.items[picked].pos.r >= 15 ? -d.items[picked].pos.r - 15 : 5 }), picked) }),
          free() && n > 1 && (maker.isTop(d, picked) ? btn(T.mkToBack, { icon: 'under', k: 'mk-z', cls: 'fast', onclick: () => set(maker.move(d, picked, ratioAt(picked), { front: false }), picked) }) : btn(T.mkToFront, { icon: 'over', k: 'mk-z', cls: 'fast', onclick: () => set(maker.move(d, picked, ratioAt(picked), { front: true }), picked) })),
          !free() && n > 1 && btn(T.mkSwap, { icon: 'repeat', 'aria-pressed': String(swapping), onclick: () => { swapping = !swapping; show(); } }),
          btn(T.mkOff, { icon: 'close', onclick: async () => { const at = picked; await set({ ...d, items: d.items.filter((_, k) => k !== at) }); (el.children[Math.min(at, d.items.length - 1)] || tools.querySelector('.btn'))?.focus({ preventScroll: true }); } }),
          btn(T.mkText, { icon: 'letters', onclick: () => openStyle(() => d, next => set(next, picked), 'text') }),
          btn(T.mkDone, { icon: 'check', kind: 'second', onclick: () => { picked = -1; swapping = false; show(); } }))
          : n > 0 && h('fieldset', { class: 'mk-templates' }, h('legend', { class: 'sr' }, T.mkTemplate), maker.TEMPLATES.map(t => h('label', { class: 'mk-template fast' },
            h('input', { type: 'radio', name: 'mk-template', value: t, checked: d.template === t, 'data-k': 'tpl' + t, onchange: () => set({ ...d, template: t }) }), h('span', null, sketch(t, n), T.mkTemplates[t])))),
        !it && h('div', { class: 'mk-row' },
          btn(T.mkPictures, { icon: 'photo', onclick: pictures }),
          n > 1 && btn(T.mkShuffle, { icon: 'shuffle', cls: 'fast', onclick: () => { const r = maker.shuffle(d); set(free() ? maker.scatter(r, shapes(r)) : r); } }),
          n > 1 && btn(T.mkSurprise, { icon: 'first', cls: 'fast', onclick: () => { const r = maker.surprise(d); set(r.template === 'free' ? maker.scatter(r, shapes(r)) : r); } }),
          n > 0 && btn(T.mkStyle, { icon: 'fill', onclick: () => openStyle(() => d, next => set(next)) })));
      const strip = tools.querySelector('.mk-templates'), on = strip?.querySelector('input:checked')?.parentElement;
      if (strip) { strip.scrollLeft = at; if (on) { const l = on.offsetLeft - strip.offsetLeft; if (l < at) strip.scrollLeft = l - 30; else if (l + on.offsetWidth > at + strip.clientWidth) strip.scrollLeft = l + on.offsetWidth - strip.clientWidth + 30; } }
    }
    drag(el, c, (a, b) => set(maker.swapItems(d, a, b)), free);
    dragFree(s.body, el, free, (i, change) => set(maker.move(d, i, ratioAt(i), { ...change, front: true }), picked),
      // what is left of a movement within the limits of the board, so that nothing jumps when let go
      (i, { dx, dy, k, turn }) => { const a = d.items[i].pos, b = maker.move(d, i, ratioAt(i), { dx, dy, k, turn }).items[i].pos; return { dx: b.x - a.x, dy: b.y - a.y, k: b.s / a.s, turn: b.r - a.r }; });
    el.addEventListener('keydown', e => {
      const way = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (way && picked >= 0 && free()) { e.preventDefault(); const side = /Left|Right/.test(e.key); return set(maker.move(d, picked, ratioAt(picked), side ? { dx: way * .025 } : { dy: way * .015 }), picked); }
      if (way && picked >= 0 && d.items[picked + way]) { e.preventDefault(); set(maker.swapItems(d, picked, picked + way), picked + way); }
    });
    const pictures = () => openPictures(() => d, next => set(next), (before, back) => { past.push({ d: before, back }); bar(); });
    const ro = new ResizeObserver(() => c.place(d)); ro.observe(el);
    // something was deleted elsewhere
    s.update = () => { const k = known(d); if (k.items.length !== d.items.length || k.bg?.photo !== d.bg?.photo) { d = k; picked = -1; show(); } };
    s.onclose = () => { ro.disconnect(); };
    s.body.append(stage, tools);
    show();
  } });
}

// Drag a picture onto another: they trade places.
function drag(el, c, drop, free) {
  let from = null, x0 = 0, y0 = 0, over = null, moving = false;
  const under = e => [...el.children].find(t => { if (t === from) return false; const r = t.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; }) || null;
  const mark = t => { if (t === over) return; over?.classList.remove('over'); over = t; t?.classList.add('over'); };
  const stop = () => { from?.classList.remove('held'); if (from) from.style.translate = ''; mark(null); from = null; moving = false; };
  el.addEventListener('pointerdown', e => {
    if (from || e.button > 0 || !e.isPrimary || free()) return;
    from = e.target.closest('.tile'); x0 = e.clientX; y0 = e.clientY; moving = false; el.dragged = false;
  });
  el.addEventListener('pointermove', e => {
    if (!from || !e.isPrimary) return;
    if (e.pointerType === 'mouse' && !e.buttons) { stop(); setTimeout(() => { el.dragged = false; }, 50); return; } // let go outside the window
    if (!moving && Math.hypot(e.clientX - x0, e.clientY - y0) < 8) return;
    if (!moving) { moving = el.dragged = true; from.classList.add('held'); try { from.setPointerCapture(e.pointerId); } catch {} }
    from.style.translate = `${e.clientX - x0}px ${e.clientY - y0}px`;
    mark(under(e));
  });
  el.addEventListener('pointerup', e => {
    if (!from) return;
    const a = from.at, b = moving ? under(e)?.at : null, was = moving;
    stop();
    if (b != null) drop(a, b);
    if (was) setTimeout(() => { el.dragged = false; }, 50); // the click that follows a drag is not a tap
  });
  for (const t of ['pointercancel', 'lostpointercapture']) el.addEventListener(t, e => { if (t === 'pointercancel' || (moving && e.target === from)) { stop(); setTimeout(() => { el.dragged = false; }, 50); } /* the picture inside the tile loses the finger when the tile takes it */ });
  el.addEventListener('dragstart', e => e.preventDefault());
}

// In the free template a picture goes where it is dropped. A second finger makes it larger or smaller, and turns it.
function dragFree(stage, el, free, drop, within) {
  const at = new Map(); let from = null, moving = false, base = null, sum = null, rest = '';
  const now = () => { const [a, b] = [...at.values()]; return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(b.x - a.x, b.y - a.y)), a: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI } : { x: a.x, y: a.y, d: 0, a: 0 }; };
  const change = () => { const n = now(), two = base.d && n.d; let t = two ? n.a - base.a : 0; t = ((t + 540) % 360) - 180; return { x: sum.x + n.x - base.x, y: sum.y + n.y - base.y, k: sum.k * (two ? n.d / base.d : 1), turn: sum.turn + t }; };
  const again = () => { sum = change(); base = null; }; // a finger came or went: go on from here
  const end = () => { from?.classList.remove('held'); if (from) { from.style.translate = from.style.scale = ''; from.style.rotate = rest; } from = null; moving = false; at.clear(); setTimeout(() => { el.dragged = false; }, 50); };
  stage.addEventListener('pointerdown', e => { // the second finger may be next to the board
    if (!free() || e.button > 0 || at.size > 1) return;
    if (!from) { from = e.target.closest('.tile'); if (!from) return; sum = { x: 0, y: 0, k: 1, turn: 0 }; rest = from.style.rotate; el.dragged = false; } else again();
    at.set(e.pointerId, { x: e.clientX, y: e.clientY }); base = now();
  });
  stage.addEventListener('pointermove', e => {
    if (!from || !at.has(e.pointerId)) return;
    if (e.pointerType === 'mouse' && !e.buttons) return end(); // let go outside the window
    at.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const c = change();
    if (!moving) { if (at.size < 2 && Math.hypot(c.x, c.y) < 8) return; moving = el.dragged = true; from.classList.add('held'); for (const id of at.keys()) try { from.setPointerCapture(id); } catch {} }
    const w = el.clientWidth, ht = el.clientHeight, l = within(from.at, { dx: c.x / w, dy: c.y / ht, k: c.k, turn: c.turn });
    from.style.translate = `${l.dx * w}px ${l.dy * ht}px`; from.style.scale = String(l.k); from.style.rotate = parseFloat(rest || 0) + l.turn + 'deg';
  });
  const up = e => {
    if (!from || !at.has(e.pointerId)) return;
    if (e.type === 'pointercancel' && at.size < 2) return end();
    if (at.size > 1) { again(); at.delete(e.pointerId); base = now(); return; }
    const c = change(), i = from.at, was = moving, w = el.clientWidth, ht = el.clientHeight;
    end(); if (was) { el.dragged = true; drop(i, { dx: c.x / w, dy: c.y / ht, k: c.k, turn: c.turn }); }
  };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
}

// Which pictures are on the board: tap to put one on or take it off.
function openPictures(get, set, remember) {
  openSheet({ title: T.mkPicturesTitle, cls: 'online', build(s) {
    const box = h('div', { class: 'mk-pick' }), said = h('p', { class: 'sr', role: 'status' });
    let own = new Set(store.madeBoard().photos);
    const go = btn(' ', { kind: 'main', icon: 'check', cls: 'wide', k: 'mk-back', onclick: () => closeSheets() });
    const file = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'sr', tabindex: -1, 'aria-hidden': 'true', onchange: async () => { const f = [...file.files]; file.value = ''; await addFiles(store.BOARD, f); late(); } });
    // said last, after "photo added": a full board takes no more
    const late = () => { const on = new Set(get().items.map(i => i.photo)); if (get().items.length >= maker.MAX_ITEMS && store.madeBoard().photos.some(p => !on.has(p))) setTimeout(() => say(T.mkFullAdded(maker.MAX_ITEMS)), 60); };
    const has = it => get().items.findIndex(i => keyOf(i) === keyOf(it));
    const full = () => { if (get().items.length < maker.MAX_ITEMS) return false; say(T.mkFull(maker.MAX_ITEMS)); return true; };
    const toggle = it => { const d = get(), at = has(it); if (at >= 0) set({ ...d, items: d.items.filter((_, i) => i !== at) }); else if (!full()) set({ ...d, items: [...d.items, { size: 1, ...it }] }); marks(); };
    let tiles = [];
    function marks() {
      for (const [it, t] of tiles) t.number(has(it) + 1);
      const n = get().items.length; go.querySelector('span').textContent = T.mkBack(n); said.textContent = T.mkOn(n);
    }
    const tile = (it, label, content) => { const t = pickTile(content, label); t.b.dataset.k = 'mp' + keyOf(it); t.b.addEventListener('click', () => toggle(it)); tiles.push([it, t]); return t.b; };
    const pic = (id, label) => { const img = h('img', { alt: '', loading: 'lazy' }); photoURL(id).then(u => { if (u) img.src = u; }).catch(() => {}); return tile({ photo: id }, label, img); };
    async function remove(id) {
      const before = get(), at = before.items.findIndex(i => i.photo === id), undo = await store.removePhoto(store.BOARD, id);
      remember(before, undo); // the Undo of the board brings it back too, also later
      box.querySelector('.pick')?.focus({ preventScroll: true });
      say(T.mkDeleted, T.undo, () => guard(async () => {
        own.add(id); await undo();
        let now = get();
        if (before.bg?.photo === id && !now.bg?.photo) { now = { ...now, bg: { ...now.bg, photo: id } }; set(now); } // it was also the background
        if (at >= 0 && has({ photo: id }) < 0 && now.items.length < maker.MAX_ITEMS) set({ ...now, items: now.items.toSpliced(at, 0, before.items[at]) });
        if (s.el.isConnected) { draw(); [...box.querySelectorAll('.pick')].find(x => x.dataset.k === 'mp' + id)?.focus({ preventScroll: true }); }
      }));
    }
    function draw() {
      tiles = [];
      const mine = store.madeBoard().photos, words = get().items.filter(i => i.words), goals = store.goals();
      const input = h('input', { type: 'text', id: 'mk-words', maxlength: 60, placeholder: T.mkWordsHint, autocomplete: 'off', enterkeyhint: 'done' });
      const addWords = () => { const w = input.value.trim(); if (!w) return input.focus(); if (full()) return; const d = get(); if (has({ words: w }) < 0) set({ ...d, items: [...d.items, { words: w, color: d.items.filter(i => i.words).length % 6, size: 1 }] }); input.value = ''; draw(); };
      swap(box,
        h('div', { class: 'ways' }, btn(matchMedia('(pointer:coarse)').matches ? T.fromPhone : T.fromDevice, { icon: 'phone', k: 'mk-file', onclick: () => file.click() }),
          btn(T.findOnline, { icon: 'search', onclick: () => openOnline(store.BOARD, late) }), btn(T.drawn, { icon: 'draw', onclick: () => openDrawings(store.BOARD, late) })),
        mine.length > 0 && h('section', null, h('h2', null, T.mkOwn), h('ul', { class: 'found' }, mine.map((id, i) => h('li', null, pic(id, T.mkOwnN(i + 1)),
          btn(T.mkDelete, { kind: 'quiet', icon: 'trash', k: 'mk-del' + id, onclick: () => guard(() => remove(id)) }))))),
        h('section', null, h('h2', null, T.mkWords), h('p', { class: 'soft' }, T.mkWordsWhy), miniForm({ class: 'quick' }, addWords, h('label', { for: 'mk-words', class: 'sr' }, T.mkWords), input, h('button', { class: 'btn plain' }, icon('plus'), h('span', null, T.mkWordsAdd))),
          words.length > 0 && h('div', { class: 'row' }, words.map(w => btn(w.words, { icon: 'close', 'aria-label': T.mkWordsOff(w.words), onclick: () => { toggle(w); draw(); } })))),
        goals.map(g => h('section', null, h('h2', null, g.title), h('ul', { class: 'found small' }, g.photos.length ? g.photos.map((id, i) => h('li', null, pic(id, T.mkGoalPic(g.title, i + 1))))
          : h('li', null, tile({ goal: g.id }, T.mkGoalTitle(g.title), h('span', { class: 'mk-word' }, g.title)))))));
      marks();
    }
    // pictures just added for the board go on it straight away
    s.update = () => {
      const now = store.madeBoard().photos, fresh = now.filter(p => !own.has(p)), gone = own.size + fresh.length !== now.length;
      if (!fresh.length && !gone) return;
      own = new Set(now);
      const d = get(), room = maker.MAX_ITEMS - d.items.length, items = fresh.filter(p => !d.items.some(i => i.photo === p)).slice(0, room).map(photo => ({ photo, size: 1 }));
      if (items.length) set({ ...d, items: [...d.items, ...items] });
      draw();
    };
    s.body.append(file, said, box); s.foot.append(go);
    draw();
  } });
}

// Another picture in the same place, with the same size. One tap chooses it.
function openReplace(get, set, at) {
  openSheet({ title: T.mkReplaceTitle, cls: 'online', build(s) {
    const old = get().items[at], oldKey = keyOf(old);
    const use = it => {
      const d = get(), other = d.items.findIndex(i => keyOf(i) === keyOf(it));
      // already on the board: the two trade places
      set(other >= 0 ? maker.swapItems(d, at, other) : { ...d, items: d.items.map((i, k) => (k === at ? { ...i, photo: undefined, goal: undefined, words: undefined, color: undefined, ...it } : i)) });
    };
    const added = id => use({ photo: id });
    const file = h('input', { type: 'file', accept: 'image/*', class: 'sr', tabindex: -1, 'aria-hidden': 'true', onchange: async () => { const f = [...file.files]; file.value = ''; const id = await addFiles(store.BOARD, f); if (id) { added(id); closeSheets(); } } });
    const on = new Set(get().items.map(keyOf));
    const pic = (id, label) => {
      if (id === oldKey) return null;
      const img = h('img', { alt: '', loading: 'lazy' }); photoURL(id).then(u => { if (u) img.src = u; }).catch(() => {});
      return h('li', null, h('button', { type: 'button', class: 'pick', 'data-k': 'mr' + id, 'aria-label': on.has(id) ? T.mkReplaceSwap(label) : label, onclick: () => { use({ photo: id }); closeSheets(); } }, img, on.has(id) && h('span', { class: 'mark' }, icon('repeat'))));
    };
    const part = (title, list) => list.some(Boolean) && h('section', null, h('h2', null, title), h('ul', { class: 'found small' }, list));
    const mine = store.madeBoard().photos.map((id, i) => pic(id, T.mkOwnN(i + 1))), goals = store.goals().map(g => part(g.title, g.photos.map((id, i) => pic(id, T.mkGoalPic(g.title, i + 1)))));
    s.body.append(file, h('div', { class: 'mk-pick' },
      h('div', { class: 'ways' }, btn(matchMedia('(pointer:coarse)').matches ? T.fromPhone : T.fromDevice, { icon: 'phone', k: 'mr-file', onclick: () => file.click() }),
        btn(T.findOnline, { icon: 'search', onclick: () => openOnline(store.BOARD, added, { extra: 1, one: true }) }), btn(T.drawn, { icon: 'draw', onclick: () => openDrawings(store.BOARD, added, () => 2, true) })),
      on.size > 1 && h('p', { class: 'soft' }, icon('repeat'), ' ', T.mkReplaceWhy), part(T.mkOwn, mine), goals));
  } });
}

// How the board looks: background, border, text. The board stays in sight, so the effect is seen at once.
function openStyle(get, set, tab = 'ground') {
  openSheet({ title: T.mkStyle, cls: 'ground', build(s) {
    const el = h('div', { class: 'mosaic made', inert: true }), c = canvas(el, { onclick() {} }), box = h('div', { class: 'mk-pick' }), mini = h('div', { class: 'mk-mini' }, c.frame), look = h('div', { class: 'mk-look' }, mini);
    const now = () => get().bg || { ...DEFAULT, airy: true };
    const seen = () => ({ ...get(), bg: tab === 'ground' ? now() : get().bg });
    const put = bg => { set({ ...get(), bg: { ...now(), ...bg } }); draw(); };
    const file = h('input', { type: 'file', accept: 'image/*', class: 'sr', tabindex: -1, 'aria-hidden': 'true', onchange: async () => { const f = [...file.files]; file.value = ''; const id = await addFiles(store.BOARD, f); if (id) put({ photo: id }); } });
    const swatch = (group, value, label, on, look, pick) => h('label', { class: 'mk-swatch fast' }, h('input', { type: 'radio', name: group, value, checked: on, 'aria-label': label, 'data-k': group + value, onchange: pick }), h('span', null, look, h('span', { class: 'mk-name' }, label)));
    const chip = (color, pattern) => { const e = h('canvas', { width: 180, height: 120, 'aria-hidden': 'true' }), x = e.getContext('2d'); x.scale(.5, .5); drawGround(x, { color, pattern }, 360, 240, { sunY: 150 }); return e; };
    const edge = b => { const d = get(), was = maker.borderOf(d); set({ ...d, border: { ...was, ...(was.size === 'none' && !b.size ? { size: 'thin' } : {}), ...b } }); draw(); };
    const opts = (o, names) => Object.keys(o).map(value => ({ value, label: names[value] }));
    const tabs = h('div', { class: 'mk-tabs' });
    const SIDES = {
      ground: groundTab,
      border() {
        const b = maker.borderOf(get());
        return [choices({ label: T.mkBorderSize, cls: 'fast', options: opts(maker.BORDERS, T.mkBorders), value: b.size, onpick: size => edge({ size }) }),
          h('fieldset', { class: 'mk-swatches' }, h('legend', null, T.mkBorderColor), Object.entries(maker.BORDER_COLORS).map(([k, v]) => swatch('mk-edge', k, T.mkBorderColors[k], b.size !== 'none' && b.color === k, h('i', { style: { background: v } }), () => edge({ color: k })))),
          choices({ label: T.mkCorners, cls: 'fast', options: opts(maker.CORNERS, T.mkCornerNames), value: b.corner, onpick: corner => edge({ size: b.size, corner }) })];
      },
      text() {
        const d = get();
        return [choices({ label: T.mkTextSize, cls: 'fast', options: [{ value: 'none', label: T.mkTexts.none }, ...opts(maker.TEXTS, T.mkTexts)], value: d.titles ? d.text || 'medium' : 'none', onpick: v => { set({ ...get(), titles: v !== 'none', ...(v !== 'none' && { text: v }) }); draw(); } }),
          h('p', { class: 'soft' }, T.mkTextWhy)];
      },
    };
    function draw() {
      c.draw(seen(), -2);
      swap(tabs, choices({ label: T.mkStyle, hideLabel: true, cls: 'fast', options: opts(SIDES, T.mkTabs), value: tab, onpick: v => { tab = v; draw(); if (!s.scroll.matches('.loose')) s.scroll.scrollTo({ top: 0 }); } }));
      random.hidden = tab === 'text';
      swap(box, SIDES[tab]());
    }
    function groundTab() {
      const bg = now(), photos = [...store.madeBoard().photos.map(id => [id, T.mkOwn]), ...store.goals().flatMap(g => g.photos.map(id => [id, g.title]))], plain = !bg.photo;
      return [
        h('fieldset', { class: 'mk-swatches' }, h('legend', null, T.mkColor), GROUNDS.map(k => swatch('mk-color', k, T.mkColors[k], plain && bg.color === k, h('i', { style: { background: toneOf(k)[0] } }), () => put({ color: k, photo: undefined })))),
        h('fieldset', { class: 'mk-swatches' }, h('legend', null, T.mkPattern), PATTERNS.map(k => swatch('mk-pattern', k, T.mkPatterns[k], plain && bg.pattern === k, chip(bg.color, k), () => put({ pattern: k, photo: undefined })))),
        get().template !== 'free' && h('label', { class: 'step' }, h('input', { type: 'checkbox', class: 'tick', checked: !!bg.airy, 'data-k': 'mk-airy', onchange: e => put({ airy: e.target.checked }) }), h('span', null, T.mkAiry)),
        h('section', null, h('h2', null, T.mkPhotoGround),
          h('div', { class: 'two' }, btn(matchMedia('(pointer:coarse)').matches ? T.fromPhone : T.fromDevice, { icon: 'phone', k: 'mk-gfile', onclick: () => file.click() }), btn(T.findOnline, { icon: 'search', onclick: () => openOnline(store.BOARD, id => put({ photo: id }), { one: true }) })),
          bg.photo && h('label', { class: 'step' }, h('input', { type: 'checkbox', class: 'tick', checked: bg.soft, 'data-k': 'mk-soft', onchange: e => put({ soft: e.target.checked }) }), h('span', null, T.mkSoft)),
          photos.length > 0 && h('ul', { class: 'found small' }, photos.map(([id, title], i) => { const img = h('img', { alt: '', loading: 'lazy' }); photoURL(id).then(u => { if (u) img.src = u; }).catch(() => {}); const t = pickTile(img, T.mkUseGround(title, i + 1)); t.b.dataset.k = 'mg' + id; t.number(bg.photo === id ? '\u2713' : 0); t.b.addEventListener('click', () => put({ photo: bg.photo === id ? undefined : id })); return h('li', null, t.b); })))];
    }
    const ro = new ResizeObserver(() => {
      mini.style.setProperty('--k', mini.clientHeight / c.frame.offsetHeight || 1); // a small copy of the real board: borders and letters keep their proportions
      c.place(seen());
      // the preview stays in sight under the title, unless little room would be left for the choices
      const top = s.head.offsetHeight, used = top + look.offsetHeight + s.foot.offsetHeight;
      s.scroll.style.setProperty('--top', top + 'px'); s.scroll.classList.toggle('loose', used > innerHeight * .68 && !matchMedia('(max-height: 30rem) and (min-width: 36rem)').matches);
    }); ro.observe(el); ro.observe(mini); ro.observe(s.head); s.onclose = () => ro.disconnect();
    const random = btn(T.mkRandom, { icon: 'shuffle', kind: 'quiet', cls: 'fast', onclick: () => { set({ ...get(), ...(tab === 'border' ? { border: maker.randomBorder(get().border) } : { bg: randomGround(now()) }) }); draw(); } });
    s.head.append(random);
    look.append(tabs); s.body.append(file, look, box);
    s.foot.append(btn(T.mkGroundDone, { kind: 'main', icon: 'check', cls: 'wide', onclick: () => closeSheets() }));
    draw();
  } });
}
