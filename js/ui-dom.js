// Small helpers: elements, icons, dates, photos, messages.
import { T } from './text.js';
import * as store from './store.js';

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k === 'value' || k === 'checked' || k === 'disabled') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}
function add(el, kids) {
  for (const k of kids) {
    if (k == null || k === false) continue;
    if (Array.isArray(k)) add(el, k);
    else el.append(k.nodeType ? k : String(k));
  }
}

const P = {
  board: 'M4 4h9v9H4zM17 4h3v5h-3zM17 13h3v7h-3zM4 17h9v3H4z',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  map: 'M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', check: 'M5 12.500l4.500 4.500L19 7.500', back: 'M19 12H5M11 6l-6 6 6 6',
  undo: 'M4 9h10a5 5 0 0 1 0 10h-4M8 5L4 9l4 4',
  close: 'M6 6l12 12M18 6L6 18', next: 'M9 5l7 7-7 7', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5', photo: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.500 9h.01',
  tilt: 'M6.500 9l9-3 4 12-9 3zM3 12a9 9 0 0 1 5-8M8 4H4.500M8 4v3.500', over: 'M4 4h11v11H4zM19 9v10H9', under: 'M9 9h11v11H9zM15 5H4v10',
  fill: 'M11 3l8 8-7.500 7.500a1.500 1.500 0 0 1-2 0L4 13a1.500 1.500 0 0 1 0-2zM3.500 12h14.500M20 16.500c1 1.600 1.500 2.300 1.500 3a1.500 1.500 0 0 1-3 0c0-.700.500-1.400 1.500-3z',
  letters: 'M5 8V5h14v3M12 5v14M9 19h6', shuffle: 'M4 7h3l9 10h4M4 17h3l3-3.300M13 10.300L16 7h4M17 4l3 3-3 3M17 14l3 3-3 3',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5', draw: 'M4 20l1-4L16 5l3 3L8 19zM13.500 7.500l3 3',
  copy: 'M8 8h12v12H8zM16 8V4H4v12h4', paste: 'M8 5H5v16h14V5h-3M8 3h8v4H8zM9 12h6M9 16h6',
  save: 'M12 4v11M7 11l5 5 5-5M4 20h16', share: 'M12 15V4M8 8l4-4 4 4M5 12v8h14v-8',
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z', phone: 'M7 3h10v18H7zM11 18h2', repeat: 'M4 11V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H5M8 21l-3-3 3-3',
  first: 'M12 3l2.700 5.700 6.300.800-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.800z',
  slice: 'M4 6h16M4 12h7M15 12h5M4 18h3M11 18h3M18 18h2', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', single: 'M5 4h14v16H5z', upload: 'M12 16V5M7 9l5-5 5 5M4 20h16',
};
export function icon(name) {
  const NS = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'icon');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', P[name] || ''); s.append(p);
  return s;
}
// kind: main | plain | quiet
export const btn = (label, { icon: ic, kind = 'plain', k, onclick, cls = '', ...rest } = {}) =>
  h('button', { type: 'button', class: `btn ${kind} ${cls}`, 'data-k': k || label, onclick, ...rest }, ic && icon(ic), h('span', null, label));
export const iconBtn = (label, ic, onclick, rest = {}) =>
  h('button', { type: 'button', class: 'icon-btn', 'aria-label': label, title: label, 'data-k': label, onclick, ...rest }, icon(ic));

// A small form that also works where a frame forbids real form submission.
export function miniForm(props, submit, ...kids) {
  const f = h('form', { ...props, onsubmit: e => e.preventDefault(), onkeydown: e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !e.isComposing) { e.preventDefault(); submit(); } } }, ...kids);
  f.querySelectorAll('button').forEach(b => { b.type = 'button'; b.addEventListener('click', submit); });
  return f;
}

// Replace children but keep focus (and what is being typed) on the matching element.
export function swap(el, ...kids) {
  const a = document.activeElement;
  const inside = a && a !== el && el.contains(a);
  const key = inside && a.dataset.k;
  const typed = inside && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !/^(radio|checkbox|date|file)$/.test(a.type) ? a.value : null;
  let sel = null; try { if (typed != null) sel = [a.selectionStart, a.selectionEnd]; } catch {}
  el.replaceChildren(); add(el, kids);
  if (!inside) return;
  const b = key && [...el.querySelectorAll('[data-k]')].find(x => x.dataset.k === key && !x.disabled);
  if (b) {
    if (typed != null) b.value = typed;
    b.focus({ preventScroll: true });
    try { if (sel) b.setSelectionRange(...sel); } catch {}
  } else { el.tabIndex = -1; el.focus({ preventScroll: true }); }
}

// One choice out of a few, as real radio buttons.
let radioN = 0;
export function choices({ label, hideLabel, options, value, onpick, cls = '' }) {
  const name = 'r' + (++radioN);
  return h('fieldset', { class: `choices ${cls}` }, h('legend', { class: hideLabel ? 'sr' : '' }, label),
    h('div', { class: 'choice-row' }, options.map(o => h('label', { class: 'choice' },
      h('input', { type: 'radio', name, value: o.value, checked: o.value === value, 'data-k': label + o.value, onchange: () => onpick(o.value) }),
      h('span', null, o.icon && icon(o.icon), o.label)))));
}

// dates, always local
const two = x => String(x).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const parse = s => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d, 12); };
export function nice(s) {
  const d = s.length > 10 ? new Date(s) : parse(s);
  const year = d.getFullYear() !== parse(store.today()).getFullYear();
  return d.toLocaleDateString(T.locale, { day: 'numeric', month: 'long', ...(year && { year: 'numeric' }) });
}
export const niceFull = s => parse(s).toLocaleDateString(T.locale, { day: 'numeric', month: 'long', year: 'numeric' });
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
export function addMonths(s, n) {
  const d = parse(s), day = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return ymd(d);
}
export const weekEnd = s => addDays(s, (7 - parse(s).getDay()) % 7);
export const monthEnd = s => { const d = parse(s); return ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)); };
export const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);

// photos
const urls = new Map();
export async function photoURL(id) {
  if (!urls.has(id)) {
    const p = await store.getPhoto(id);
    if (!p) return null;
    if (!urls.has(id)) urls.set(id, { url: URL.createObjectURL(p.blob), photo: p });
  }
  return urls.get(id).url;
}
export const photoInfo = id => urls.get(id)?.photo;
export function forgetPhotos() { for (const u of urls.values()) URL.revokeObjectURL(u.url); urls.clear(); }

// A photo fades from soft to full colour as the goal moves on. It moves gently from its last value.
const shown = new Map();
export function photo(id, goal, { full = false, alt = '' } = {}) {
  const img = h('img', { class: 'photo', alt, decoding: 'sync', draggable: 'false' });
  const to = full ? 1 : store.progress(goal), key = goal.id;
  const from = full ? 1 : shown.get(key) ?? to;
  img.style.setProperty('--p', from);
  if (from !== to) requestAnimationFrame(() => requestAnimationFrame(() => { img.style.setProperty('--p', to); shown.set(key, to); }));
  else if (!full) shown.set(key, to);
  const have = urls.get(id);
  if (have) img.src = have.url;
  else photoURL(id).then(u => { if (u) img.src = u; else img.remove(); }).catch(() => img.remove());
  return img;
}

// messages, read aloud by screen readers
let timer;
export function say(text, action, onAction) {
  const box = document.getElementById('toast');
  clearTimeout(timer);
  box.replaceChildren();
  box.classList.add('on');
  // a short wait so screen readers notice the change
  box.append(h('p', null, text), action ? h('button', { type: 'button', onclick: () => { hush(); onAction(); } }, action) : '');
  dock();
  timer = setTimeout(hush, action ? 10000 : 4500);
}
// The message sits on the bar at the bottom like a taller bar, and the page can still scroll past it.
export function dock() {
  const box = document.getElementById('toast');
  if (!box.classList.contains('on')) return;
  const sheet = [...document.querySelectorAll('.sheet')].at(-1), foot = sheet?.querySelector('.sheet-foot'), tabs = document.querySelector('.tabs');
  const bar = sheet ? (foot?.firstChild && !foot.hidden ? foot : null) : tabs, r = bar?.getBoundingClientRect();
  const frame = (sheet?.querySelector('.sheet-in') || document.documentElement).getBoundingClientRect();
  const low = r && r.top > innerHeight / 3 ? r.top : sheet ? Math.min(frame.bottom, innerHeight) : innerHeight;
  Object.assign(box.style, { bottom: innerHeight - low + 'px', left: frame.left + 'px', width: frame.width + 'px' });
  const h1 = box.offsetHeight, root = document.documentElement;
  root.style.setProperty('--toast', h1 + 'px');
  // what is being typed in stays visible
  const a = document.activeElement, b = a?.matches('input,textarea') && a.getBoundingClientRect();
  if (b && b.bottom > low - h1 && b.top < low) (sheet?.querySelector('.sheet-in') || root).scrollBy(0, b.bottom - low + h1 + 12);
}
addEventListener('resize', dock);
export function hush() { clearTimeout(timer); const b = document.getElementById('toast'); b.classList.remove('on'); b.replaceChildren(); document.documentElement.style.removeProperty('--toast'); }

// something is being saved: the app must not restart now
export const work = { now: 0 };
export async function busy(fn) { work.now++; try { return await fn(); } finally { work.now--; } }
export const guard = fn => busy(async () => { try { return await fn(); } catch (e) { console.warn(e); say(T.oops); } });

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  const t = h('textarea', { class: 'sr', readonly: true }); t.value = text;
  const host = document.querySelector('.sheet:last-of-type') || document.body, was = document.activeElement;
  host.append(t); t.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch {}
  t.remove(); was?.focus?.({ preventScroll: true });
  return ok;
}
export const newId = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// A text box that grows with its text and saves by itself shortly after typing stops.
export function textBox({ value = '', label, hint, k, onsave, rows = 1, cls = '', max = 300, oneLine }) {
  const t = h('textarea', { rows, class: cls, 'aria-label': label, placeholder: hint, 'data-k': k || label, maxlength: max, value });
  let last = value, wait;
  const grow = () => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
  t.flush = () => { clearTimeout(wait); if (t.value !== last) { last = t.value; onsave?.(last); } };
  t.sync = v => { if (document.activeElement !== t && v !== last) { last = v; t.value = v; grow(); } };
  t.addEventListener('input', () => { if (oneLine && t.value.includes('\n')) t.value = t.value.replace(/\n+/g, ' '); grow(); clearTimeout(wait); wait = setTimeout(t.flush, 500); });
  t.addEventListener('change', t.flush);
  if (oneLine) t.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); t.blur(); } });
  new ResizeObserver(grow).observe(t);
  return t;
}
