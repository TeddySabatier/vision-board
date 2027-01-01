// The map: a large pinboard of finished goals to explore, and the same board as pictures to share.
import { wrapText } from './board.js';

// Every word the person can see or hear. Pass `text` to replace any of them.
const TEXT = {
  locale: 'en-GB',
  label: 'Map of finished goals',
  help: 'Arrow keys move the map. Plus and minus zoom. Press Tab to go from goal to goal with the arrow keys.',
  zoomIn: 'Zoom in', zoomOut: 'Zoom out', all: 'See all', newest: 'Newest',
  empty: 'Your finished goals will live here.',
  times: n => `${n} ${n === 1 ? 'time' : 'times'}`,
  goals: n => `${n} ${n === 1 ? 'goal' : 'goals'} done`,
  part: (i, n, from, to) => `Part ${i} of ${n}: ${from === to ? from : `${from} to ${to}`}`,
  photos: 'Photos:',
  file: 'vision-board', filePart: (i, n) => `part-${i}-of-${n}`,
};

if (typeof document !== 'undefined' && !document.querySelector('link[data-vbm]')) {
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = new URL('../css/map.css', import.meta.url).href; l.dataset.vbm = '';
  document.head.append(l);
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
const dayOf = g => g.doneAt || (g.createdAt ? localDay(new Date(g.createdAt)) : '2000-01-01');
const two = n => String(n).padStart(2, '0');
const localDay = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const dateOf = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const capital = s => s.charAt(0).toUpperCase() + s.slice(1);
const count = g => (g.repeat && g.log?.length) || 0;

function dates(locale) {
  const f = o => { try { return new Intl.DateTimeFormat(locale, o); } catch { return new Intl.DateTimeFormat('en-GB', o); } };
  const long = f({ day: 'numeric', month: 'long', year: 'numeric' }), short = f({ day: 'numeric', month: 'short' });
  const month = f({ month: 'long' }), mon = f({ month: 'short' });
  return { long: s => long.format(dateOf(s)), short: s => short.format(dateOf(s)), month: k => capital(month.format(dateOf(k + '-01'))), mon: k => capital(mon.format(dateOf(k + '-01'))).replace('.', '') };
}

/* ---------- places ----------
   Time runs down and to the right from the oldest goal, which never moves: a new goal
   only adds to the end. Units are "board units"; the camera turns them into pixels. */
const CARD = 220, GAP = 28, PAD = 30, LABEL = 92, HEAD = 218, BETWEEN = 72, BANDS = 84, YEARS = 190;
const SHAPES = [1.12, 1.3, 1.2, 1.38];

function layout(goals, { perBand = 3, cols = n => (n > 1 ? 2 : 1), cardH = null, head = HEAD, splitAt = Infinity, flow = '' } = {}) {
  const sorted = [...goals].sort((a, b) => {
    const x = dayOf(a), y = dayOf(b);
    return x < y ? -1 : x > y ? 1 : String(a.createdAt) < String(b.createdAt) ? -1 : String(a.createdAt) > String(b.createdAt) ? 1 : a.id < b.id ? -1 : 1;
  });
  const years = [], months = [], cards = [], links = [];
  for (const g of sorted) {
    const key = dayOf(g).slice(0, 7), year = key.slice(0, 4);
    if (!years.length || (!flow && years.at(-1).year !== year)) years.push({ year: flow || year, months: [], n: 0 });
    const Y = years.at(-1);
    if (Y.months.at(-1)?.key !== key || Y.months.at(-1).goals.length >= splitAt) Y.months.push({ key, year, goals: [] });
    Y.months.at(-1).goals.push(g); Y.n++;
  }
  let left = 0;
  for (const Y of years) {
    let top = head, right = left, before = null;
    for (let b = 0; b < Y.months.length; b += perBand) {
      let x = left, low = top;
      const band = Y.months.slice(b, b + perBand);
      for (const M of band) {
        const c = Math.min(cols(M.goals.length), M.goals.length);
        // the second column hangs a little lower, like something pinned by hand
        const ends = Array.from({ length: c }, (_, i) => top + LABEL + (i % 2 ? 26 : 0));
        M.x = x; M.y = top; M.w = 2 * PAD + c * CARD + (c - 1) * GAP; M.cards = [];
        M.goals.forEach((g, i) => {
          const k = ends.indexOf(Math.min(...ends)), q = hash(g.id);
          const shape = SHAPES[(q + i) % SHAPES.length];
          const card = { g, id: g.id, q, w: CARD, h: Math.round(cardH ? cardH(g) : CARD * shape), x: x + PAD + k * (CARD + GAP), y: ends[k], turn: (((q >>> 8) % 100) / 100 - 0.5) * 0.042, M };
          if (c > 1 && i === 1 && k === 0) card.turn *= -1;
          ends[k] += card.h + GAP + 4;
          M.cards.push(card); cards.push(card);
        });
        M.h = Math.max(...ends) - GAP - 4 + PAD - top;
        const y = top + LABEL / 2;
        if (before) {
          const a = before, ay = a.y + LABEL / 2;
          if (a.y === M.y) links.push([[a.x + a.w, ay], [M.x, y]]);
          else { const g = top - BANDS / 2; links.push([[a.x + a.w, ay], [a.x + a.w + 36, ay], [a.x + a.w + 36, g], [left - 36, g], [left - 36, y], [M.x, y]]); }
        }
        before = M; months.push(M);
        x += M.w + BETWEEN; low = Math.max(low, M.y + M.h); right = Math.max(right, M.x + M.w);
      }
      top = low + BANDS;
    }
    Object.assign(Y, { x: left, y: 0, w: right - left, h: top - BANDS });
    const next = years[years.indexOf(Y) + 1];
    left = right + YEARS;
    if (next) Y.last = before;
  }
  // from one year to the next
  for (let i = 1; i < years.length; i++) {
    const a = years[i - 1].last, M = years[i].months[0], ay = a.y + LABEL / 2, y = M.y + LABEL / 2, mid = M.x - YEARS / 2;
    links.push([[a.x + a.w, ay], [mid, ay], [mid, y], [M.x, y]]);
  }
  const w = years.length ? years.at(-1).x + years.at(-1).w : 0, h = Math.max(0, ...years.map(y => y.h));
  return { years, months, cards, links, x: -50, y: 0, w: w + 100, h: h + 20 };
}

/* ---------- drawing, shared by the screen and the pictures ---------- */
const FONT = 'Gabarito, system-ui, sans-serif';
const font = (size, weight) => `${weight} ${size}px ${FONT}`;
const LIGHT = { ground: '#ffd3dd', panel: '#ffe9ee', ink: '#2b0a1a', soft: '#6b4153', paper: '#fffafb', plum: '#6d1233', accent: '#d9300f', dot: '#f8bccb', shade: '#e5adbc' };
const DARK = { ground: '#2a0d1b', panel: '#421b2e', ink: '#ffe9ee', soft: '#e6bccb', paper: '#5a2a41', plum: '#ffb8c8', accent: '#ff8a6b', dot: '#45203250', shade: '#2a0d1b' };
const POSTERS = [['#d9300f', '#b92506', '#ffe1e8'], ['#1f6f78', '#175a62', '#ffd9a0'], ['#ffb454', '#f79a2a', '#6d1233'], ['#a3204f', '#861640', '#ffd3dd'], ['#6d1233', '#560c27', '#ffb454'], ['#3f6b4f', '#31573f', '#ffe9ee']];

async function loadFonts(words) {
  try {
    if (![...document.fonts].some(f => /^["']?Gabarito["']?$/.test(f.family))) {
      const f = new FontFace('Gabarito', `url("${new URL('../fonts/gabarito-latin-wght-normal.woff2', import.meta.url)}") format("woff2")`, { weight: '400 900' });
      document.fonts.add(await f.load());
    }
    await Promise.all([400, 600, 700].map(w => document.fonts.load(font(20, w), words || 'A')));
  } catch { /* the system font does the job */ }
}

function round(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function fillRound(ctx, x, y, w, h, r, color) { ctx.fillStyle = color; round(ctx, x, y, w, h, r); ctx.fill(); }

// A goal without a photo gets its own small flat picture.
function art(ctx, x, y, w, h, q) {
  const [bg, deep, light] = POSTERS[q % POSTERS.length], kind = (q >>> 5) % 4, m = Math.min(w, h), cx = x + w / 2, cy = y + h / 2;
  ctx.fillStyle = bg; ctx.fillRect(x, y, w, h);
  const disc = (a, b, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(a, b, r, 0, 7); ctx.fill(); };
  if (kind === 0) { // a flag on top of a hill
    ctx.fillStyle = deep; ctx.beginPath(); ctx.ellipse(cx, y + h * 1.06, w * 0.72, h * 0.46, 0, 0, 7); ctx.fill();
    const fx = cx - m * 0.06, fy = y + h * 0.62;
    ctx.fillStyle = light; ctx.fillRect(fx, fy - m * 0.4, m * 0.03, m * 0.42);
    ctx.beginPath(); ctx.moveTo(fx + m * 0.03, fy - m * 0.4); ctx.lineTo(fx + m * 0.3, fy - m * 0.29); ctx.lineTo(fx + m * 0.03, fy - m * 0.18); ctx.fill();
  } else if (kind === 1) { // sunrise over water
    disc(cx, y + h * 0.6, m * 0.27, light);
    ctx.fillStyle = deep; ctx.fillRect(x, y + h * 0.6, w, h * 0.41);
    ctx.fillStyle = light; for (const [k, l] of [[0.69, 0.3], [0.77, 0.18], [0.85, 0.09]]) { round(ctx, cx - m * l, y + h * k, 2 * m * l, m * 0.028, m * 0.014); ctx.fill(); }
  } else if (kind === 2) { // a star
    disc(cx, cy, m * 0.4, deep);
    ctx.fillStyle = light; ctx.beginPath();
    for (let i = 0; i < 10; i++) { const r = m * (i % 2 ? 0.125 : 0.28), a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
    ctx.fill();
  } else { // a tick
    disc(cx, cy, m * 0.34, deep);
    ctx.strokeStyle = light; ctx.lineWidth = m * 0.075; ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(cx - m * 0.15, cy + m * 0.01); ctx.lineTo(cx - m * 0.04, cy + m * 0.12); ctx.lineTo(cx + m * 0.16, cy - m * 0.11); ctx.stroke();
  }
}

// The words of a card, measured for a width. Nothing is drawn here.
const wraps = new Map();
function lines(ctx, text, size, weight, width, max) {
  const key = `${size.toFixed(1)}|${weight}|${Math.round(width)}|${max}|${text}`;
  let v = wraps.get(key);
  if (!v) {
    if (wraps.size > 3000) wraps.clear();
    ctx.font = font(size, weight);
    wraps.set(key, v = wrapText(ctx, text, width, max));
  }
  return v;
}
function words(ctx, g, w, f, { note, max, D, T, titleMax = 2, noteMax = 9, long }) {
  let title = clamp(w * 0.083, 15 * f, 23 * f);
  const small = clamp(w * 0.064, 14 * f, 17 * f), pad = clamp(w * 0.05, 7, 16), W = w - 2 * pad;
  const longest = g.title.split(/\s+/).reduce((a, b) => (b.length > a.length ? b : a), '');
  if (longest.length > 10) { ctx.font = font(title, 650); title = clamp(title * W * 0.985 / ctx.measureText(longest).width, 14 * f, title); } // one very long word
  const n = count(g), d = dayOf(g), when = [long ? D.long(d) : D.short(d), n && T.times(n)].filter(Boolean).join(' · ');
  const out = { pad, rows: [] };
  let h = pad * 0.75;
  const add = (list, size, weight, color, lead, gap = 0) => { h += gap; for (const t of list) { out.rows.push({ t, size, weight, color, y: h + size * 0.9 }); h += size * lead; } };
  add(lines(ctx, g.title, title, 650, W, titleMax), title, 650, 'ink', 1.13);
  add(lines(ctx, when, small, 500, W, 2), small, 500, 'soft', 1.25, small * 0.12);
  out.short = h + pad * 0.7;
  if (note && g.note?.trim()) {
    const room = Math.min(noteMax, Math.floor((max - out.short - small * 0.35) / (small * 1.28)));
    if (room > 0) add(lines(ctx, g.note, small, 400, W, room), small, 400, 'ink', 1.28, small * 0.35);
  }
  out.h = h + pad * 0.7;
  return out;
}

// One card at x, y in pixels. `strip` is how much of its words is open.
function drawCard(ctx, c, x, y, w, h, { C, img, alpha = 1, text, strip = 0, pin, focus, texts }) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  if (w > 40) ctx.rotate(c.turn);
  ctx.translate(-w / 2, -h / 2);
  const r = clamp(w * 0.028, 1.5, 8), edge = w > 90 ? clamp(w * 0.03, 3, 9) : Math.max(1, w * 0.03);
  if (count(c.g) > 1) { // done again and again: a small pile
    ctx.save(); ctx.translate(w / 2, h / 2);
    for (const a of [0.06, -0.045]) { ctx.save(); ctx.rotate(a); fillRound(ctx, -w / 2, -h / 2, w, h, r, C.shade); ctx.lineWidth = Math.max(0.5, w * 0.006); ctx.strokeStyle = C.soft; ctx.stroke(); ctx.restore(); }
    ctx.restore();
  } else fillRound(ctx, w * 0.014, w * 0.022, w, h, r, C.shade);
  fillRound(ctx, 0, 0, w, h, r, C.paper);
  const open = text ? strip : 0, ph = h - 2 * edge - Math.max(0, open - edge), pw = w - 2 * edge;
  ctx.save();
  round(ctx, edge, edge, pw, ph, Math.max(0, r - edge * 0.4)); ctx.clip();
  if (!img || alpha < 1) {
    if (img || c.waiting) { ctx.fillStyle = C.panel; ctx.fillRect(edge, edge, pw, ph); } else art(ctx, edge, edge, pw, ph, c.q);
  }
  if (img) {
    const k = Math.max(pw / img.width, ph / img.height), sw = pw / k, sh = ph / k;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) * 0.4, sw, sh, edge, edge, pw, ph);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (open > 1) {
    const top = h - open;
    ctx.save(); ctx.beginPath(); ctx.rect(0, top, w, open); ctx.clip();
    ctx.fillStyle = C.paper; ctx.fillRect(edge, top, pw, open - r);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    for (const row of text.rows) {
      ctx.font = font(row.size, row.weight); ctx.fillStyle = C[row.color];
      ctx.fillText(row.t, text.pad, top + row.y);
      texts?.push({ kind: 'card', id: c.id, t: row.t, size: row.size, ink: C[row.color], bg: C.paper, right: text.pad + ctx.measureText(row.t).width, w, bottom: top + row.y, h });
    }
    ctx.restore();
  }
  if (w > 34) {
    const p = clamp(w * 0.036, 2.5, 9);
    ctx.fillStyle = 'rgb(43 10 26 / .4)'; ctx.beginPath(); ctx.arc(w / 2, edge * 0.9 + p * 0.5, p, 0, 7); ctx.fill();
    ctx.fillStyle = pin || C.accent; ctx.beginPath(); ctx.arc(w / 2, edge * 0.9 + p * 0.2, p, 0, 7); ctx.fill();
  }
  if (focus) { ctx.lineWidth = 4; ctx.strokeStyle = C.plum; round(ctx, -5, -5, w + 10, h + 10, r + 5); ctx.stroke(); }
  ctx.restore();
}

function drawThread(ctx, L, at, s, C) {
  ctx.strokeStyle = C.accent; ctx.lineWidth = clamp(4 * s, 1.5, 5); ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const p of L.links) {
    const q = p.map(([x, y]) => at(x, y));
    ctx.moveTo(...q[0]);
    for (let i = 1; i < q.length - 1; i++) {
      const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
      ctx.arcTo(...q[i], ...q[i + 1], Math.min(28 * s, d(q[i - 1], q[i]) / 2, d(q[i], q[i + 1]) / 2));
    }
    ctx.lineTo(...q.at(-1));
  }
  ctx.stroke();
}
function panel(ctx, M, x, y, s, C) {
  fillRound(ctx, x, y, M.w * s, M.h * s, Math.max(2, 14 * s), C.panel);
}
// inside a month the thread runs from pin to pin, behind the photos
function pins(ctx, M, at, s, C) {
  if (M.cards.length < 2) return;
  ctx.strokeStyle = C.accent; ctx.lineWidth = clamp(3 * s, 1, 4); ctx.beginPath();
  M.cards.forEach((c, i) => { const [x, y] = at(c.x + c.w / 2, c.y + 8); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
  ctx.stroke();
}
// The longest form of the month that fits. Its backing keeps it readable if it reaches a photo.
function monthLabel(ctx, M, x, y, s, f, C, D, texts, more = '') {
  const size = clamp(46 * s, 15 * f, 46 * Math.max(1, f) * (more ? 9 : 1)), small = size * 0.62, room = (M.w + BETWEEN * 0.8) * s, inner = (M.w - 2 * PAD) * s;
  const wide = (t, z, w) => { ctx.font = font(z, w); return ctx.measureText(t).width; };
  const full = D.month(M.key), short = D.mon(M.key), yearOk = small >= 14;
  let name = null, year = '';
  for (const [t, withYear, limit] of [[full, true, inner], [full, false, Math.max(inner, room * 0.9)], [short, false, room]]) {
    if (withYear && !yearOk) continue;
    if (wide(t, size, 700) + (withYear ? size * 0.26 + wide(M.year, small, 500) : 0) <= limit) { name = t; year = withYear ? M.year : ''; break; }
  }
  if (!name) return;
  const w = wide(name, size, 700), yw = year ? size * 0.26 + wide(year, small, 500) : 0;
  const lx = x + Math.min(PAD * s, Math.max(0, (M.w * s - w - yw) / 2)), band = LABEL * s, base = Math.min(y + band / 2 + size * 0.34, Math.max(y + band - size * 0.3, y + size * 0.86 - BANDS * 0.45 * s));
  if (size * 1.25 > band) fillRound(ctx, lx - 3, base - size * 0.84, w + yw + 6, size * 1.12, 3, C.panel);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = C.plum; ctx.font = font(size, 700); ctx.fillText(name, lx, base);
  texts?.push({ kind: 'month', t: name, size, ink: C.plum, bg: C.panel });
  if (year) { ctx.fillStyle = C.soft; ctx.font = font(small, 500); ctx.fillText(year, lx + w + size * 0.26, base); texts?.push({ kind: 'month', t: year, size: small, ink: C.soft, bg: C.panel }); }
}
function yearLabel(ctx, Y, x, y, s, f, C, sub, texts) {
  const size = Math.max(Math.min(140, Y.w * 0.42) * s, 20 * f), small = Math.min(34 * s, 34 * f);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = C.plum; ctx.font = font(size, 700);
  const base = y + 128 * s;
  ctx.fillText(Y.year, x - size * 0.03, base);
  texts?.push({ kind: 'year', t: Y.year, size, ink: C.plum, bg: C.ground });
  if (small < 14 * f) return;
  ctx.fillStyle = C.soft; ctx.font = font(small, 500);
  (Array.isArray(sub) ? sub : [sub]).forEach((t, i) => { ctx.fillText(t, x, base + small * (1.35 + i * 1.25)); texts?.push({ kind: 'year', t, size: small, ink: C.soft, bg: C.ground }); });
}

/* ---------- photos ---------- */
// Small copies stay between visits, so the map is there at once the second time.
const keep = new Map();
const STEPS = [160, 480, 1000];
async function decode(photo, width, height = width * 1.38) {
  const { w, h, blob } = photo;
  const k = w && h ? Math.max(width / w, height / h) : 1;
  return createImageBitmap(blob, k < 1 ? { resizeWidth: Math.max(1, Math.round(w * k)), resizeHeight: Math.max(1, Math.round(h * k)), resizeQuality: 'medium' } : {});
}
async function firstPhoto(g, getPhoto) {
  for (const id of g.photos || []) { try { const p = await getPhoto(id); if (p?.blob) return p; } catch { /* try the next one */ } }
  return null;
}

/* ---------- the map on screen ---------- */
const svg = d => { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return s; };
const make = (tag, cls, attrs = {}) => { const e = document.createElement(tag); if (cls) e.className = cls; for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
let mapN = 0;

export function mountMap(el, { goals = [], getPhoto, onOpen, text } = {}) {
  const T = { ...TEXT, ...text }, D = dates(T.locale);
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), dark = matchMedia('(prefers-color-scheme: dark)');
  const root = make('div', 'vbm'), view = make('div', 'vbm-view', { tabindex: 0, role: 'group', 'aria-label': T.label, 'aria-describedby': 'vbm-help' + (++mapN) });
  const canvas = make('canvas', '', { 'aria-hidden': 'true' }), ctx = canvas.getContext('2d', { alpha: false });
  const items = make('div', 'vbm-items'), here = make('p', 'vbm-here off', { 'aria-hidden': 'true' }), help = make('p', 'vbm-sr', { id: 'vbm-help' + mapN });
  help.textContent = T.help;
  const tool = (label, d, fn, show) => { const b = make('button', '', { type: 'button', 'aria-label': label, 'data-k': 'map-' + label }); b.append(svg(d)); if (show) b.append(label); else b.title = label; b.addEventListener('click', fn); return b; };
  const bAll = tool(T.all, 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', () => fit(), true), bNew = tool(T.newest, 'M4 12h14M12 6l6 6-6 6', () => goNewest(), true);
  const bIn = tool(T.zoomIn, 'M12 5v14M5 12h14', () => zoomAt(V.w / 2, V.h / 2, 1.6)), bOut = tool(T.zoomOut, 'M5 12h14', () => zoomAt(V.w / 2, V.h / 2, 1 / 1.6));
  const tools = make('div', 'vbm-tools'), zoom = make('div', 'vbm-zoom');
  bNew.hidden = true;
  zoom.append(bOut, bIn); tools.append(bAll, zoom, bNew);
  const none = make('div', 'vbm-none'), pNone = make('p');
  none.innerHTML = '<svg viewBox="0 0 240 150" aria-hidden="true"><path class="t" d="M14 40C60 70 74 20 120 30S190 64 226 34"/><g transform="rotate(-4 62 88)"><path class="p" d="M26 44h72v90H26z"/><path class="d" d="M33 51h58v58H33z"/></g><g transform="rotate(3 172 88)"><path class="p" d="M132 40h80v98h-80z"/><path class="d" d="M140 48h64v64h-64z"/></g><circle class="a" cx="59" cy="46" r="6"/><circle class="a" cx="174" cy="43" r="6"/></svg>';
  pNone.textContent = T.empty; none.append(pNone);
  view.append(canvas, items); root.append(tools, view, here, help, none); // tools first: Tab reaches them before the goals
  el.append(root);

  const V = { w: 0, h: 0, dpr: 1 }, cam = { x: 0, y: 0, s: 1 }, lod = { strip: 0, note: 0 };
  const buttons = new Map(), photos = new Map();
  let L = layout([]), C = LIGHT, f = 1, frame = 0, last = 0, anim = null, glide = null, aim = 1, moved = false, dead = false, seen = [], active = null, loading = 0, hereKey = '';

  /* camera */
  const at = (x, y) => [(x - cam.x) * cam.s + V.w / 2, (y - cam.y) * cam.s + V.h / 2];
  const toBoard = (px, py) => [(px - V.w / 2) / cam.s + cam.x, (py - V.h / 2) / cam.s + cam.y];
  const maxS = () => clamp(Math.min(V.w, V.h * 0.9) * 0.88 / CARD, 1.3, 2.4) * Math.sqrt(f);
  const allView = () => {
    const foot = V.h > 420 ? 62 : 0, s = Math.min((V.w - 12) / L.w, (V.h - 16 - foot) / L.h, startS() * 1.15);
    return { s, x: L.x + L.w / 2, y: L.y + L.h / 2 + foot / 2 / s };
  };
  const startS = () => clamp((V.w - 16) / (2 * PAD + 2 * CARD + GAP), 0.53 * f, 1.02 * f);
  const minS = () => Math.min(allView().s, startS());
  function newestView() {
    const M = L.months.at(-1);
    if (!M) return { x: 0, y: 0, s: 1 };
    const s = startS(), vw = V.w / s, vh = V.h / s, foot = (V.h > 420 ? Math.min(150, tools.offsetHeight + 34) : 14) / s, c = M.cards.at(-1), low = M.y + M.h;
    const x = L.w <= vw ? L.x + L.w / 2 : vw > M.w * 1.6 ? clamp(M.x + M.w + 90 - vw / 2, L.x + vw / 2, L.x + L.w - vw / 2) : vw > M.w * 0.98 ? M.x + M.w / 2 : c.x + c.w / 2;
    // the newest goal sits low in the view, with the months before it above
    return { s, x, y: L.h + foot <= vh ? L.y + L.h / 2 + foot / 2 : low + foot - vh / 2 };
  }
  function limits(s) {
    const ax = (lo, size, v) => { const half = v / 2 / s, slack = v * 0.22 / s; return size <= 2 * half ? [lo + size / 2 - slack, lo + size / 2 + slack] : [lo + half - slack, lo + size - half + slack]; };
    return { x: ax(L.x, L.w, V.w), y: ax(L.y, L.h, V.h) };
  }
  function setCam(x, y, s, soft) {
    const m = minS(), M = Math.max(maxS(), m);
    cam.s = soft ? clamp(s, m * 0.8, M * 1.15) : clamp(s, m, M);
    const b = limits(cam.s), pull = (v, [a, z]) => (soft ? (v < a ? a - (a - v) * 0.3 : v > z ? z + (v - z) * 0.3 : v) : clamp(v, a, z));
    cam.x = pull(x, b.x); cam.y = pull(y, b.y);
    paint();
  }
  function flyTo(to, ms = 380, done) {
    stop(); moved = true;
    const from = { ...cam };
    const s1 = aim = clamp(to.s, minS(), Math.max(maxS(), minS())), b = limits(s1), x1 = clamp(to.x, ...b.x), y1 = clamp(to.y, ...b.y);
    if (calm.matches || document.hidden) { Object.assign(cam, { x: x1, y: y1, s: s1 }); paint(); done?.(); return; }
    const t0 = performance.now(), zooms = Math.abs(Math.log(s1 / from.s)) > 0.01;
    anim = now => {
      const t = clamp((now - t0) / ms, 0, 1), e = 1 - (1 - t) ** 3;
      const s = from.s * (s1 / from.s) ** e;
      const k = t === 1 ? 1 : zooms ? (1 / s - 1 / from.s) / (1 / s1 - 1 / from.s) : e; // keeps the still point still
      Object.assign(cam, { s, x: from.x + (x1 - from.x) * k, y: from.y + (y1 - from.y) * k });
      if (t === 1) { anim = null; done?.(); }
    };
    paint();
  }
  function stop() { const was = !!(anim || glide); anim = glide = null; return was; }
  function zoomAt(px, py, by, ms = 260) {
    const s = clamp((anim ? aim : cam.s) * by, minS(), Math.max(maxS(), minS())), [x, y] = toBoard(px, py);
    flyTo({ s, x: x - (px - V.w / 2) / s, y: y - (py - V.h / 2) / s }, ms);
  }
    const fit = () => { if (L.cards.length) flyTo(allView(), 480); };
  const goNewest = () => { if (L.cards.length) flyTo(newestView(), 480); };
  const goMonth = M => { const s = clamp(Math.min((V.w - 24) / M.w, Math.max((V.h - 90) / M.h, 0.66 * f)), minS(), 1.25 * f); flyTo({ s, x: M.x + M.w / 2, y: M.h * s < V.h - 80 ? M.y + M.h / 2 + 30 / s : M.y + V.h / 2 / s - 14 / s }); };
  // after a move: back inside the limits, and never alone in an empty corner
  function settle() {
    const b = limits(clamp(cam.s, minS(), maxS())), x = clamp(cam.x, ...b.x), y = clamp(cam.y, ...b.y), s = clamp(cam.s, minS(), Math.max(maxS(), minS()));
    const hw = V.w / 2 / s, hh = V.h / 2 / s, inset = 30 / s;
    const near = r => [clamp(x, r.x - hw + inset, r.x + r.w + hw - inset), clamp(y, r.y - hh + inset, r.y + r.h + hh - inset)];
    let best = null;
    for (const c of L.cards) { const [a, z] = near(c), d = Math.hypot(a - x, z - y); if (!best || d < best.d) best = { d, c }; }
    if (best?.d > 0) { const c = best.c, m = 40 / s; flyTo({ s, x: clamp(x, c.x + c.w - hw + m, c.x + hw - m) || c.x, y: c.h < 2 * hh - 2 * m ? clamp(y, c.y + c.h - hh + m, c.y + hh - m) : c.y + c.h / 2 }, 320); }
    else if (Math.abs(x - cam.x) + Math.abs(y - cam.y) > 0.5 / s || s !== cam.s) flyTo({ x, y, s }, 260);
  }

  /* painting: one picture per change, only what is in view */
  function paint() { if (!frame && !dead) frame = requestAnimationFrame(draw); }
  function draw(now) {
    frame = 0;
    if (!V.w || !V.h) return;
    const dt = Math.min(50, now - (last || now - 16)); last = now;
    anim?.(now); glide?.(dt);
    const s = cam.s, cw = CARD * s, step = calm.matches ? 1 : dt / 170;
    const want = { strip: cw >= 114 * f ? 1 : 0, note: cw >= 236 * f ? 1 : 0 };
    let busy = false;
    for (const k of ['strip', 'note']) { lod[k] = lod[k] < want[k] ? Math.min(want[k], lod[k] + step) : Math.max(want[k], lod[k] - step); if (lod[k] !== want[k]) busy = true; }
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.fillStyle = C.ground; ctx.fillRect(0, 0, V.w, V.h);
    dots(s);
    const inView = r => { const [x, y] = at(r.x, r.y); return x < V.w + 12 && y < V.h + 12 && x + r.w * s > -12 && y + r.h * s > -12; };
    drawThread(ctx, L, at, s, C);
    for (const Y of L.years) yearLabel(ctx, Y, ...at(Y.x, Y.y), s, f, C, T.goals(Y.n), api.texts);
    const months = L.months.filter(inView);
    for (const M of months) { panel(ctx, M, ...at(M.x, M.y), s, C); pins(ctx, M, at, s, C); }
    seen = L.cards.filter(inView);
    const on = !quiet && document.activeElement?.parentNode === items && document.activeElement.matches(':focus-visible') ? document.activeElement.dataset.id : null;
    const ease = v => v * v * (3 - 2 * v);
    for (const c of seen) {
      const [x, y] = at(c.x, c.y), h = c.h * s, p = picture(c);
      let img = p?.best, alpha = 1, t = null, strip = 0;
      if (img && !calm.matches) { alpha = clamp((now - p.born) / 220, 0, 1); if (alpha < 1) busy = true; }
      if (lod.strip > 0) {
        t = words(ctx, c.g, cw, f, { note: lod.note > 0, max: h * 0.66, D, T, long: lod.note === 1, titleMax: cw > 236 * f ? 3 : 2 });
        strip = ease(lod.strip) * (t.short + (t.h - t.short) * ease(lod.note));
      }
      c.waiting = !!c.g.photos?.length && !p?.none;
      drawCard(ctx, c, x, y, cw, h, { C, img, alpha, text: t, strip, focus: on === c.id, texts: api.texts });
    }
    for (const M of months) monthLabel(ctx, M, ...at(M.x, M.y), s, f, C, D, api.texts);
    items.style.transform = `translate(${V.w / 2 - cam.x * s}px,${V.h / 2 - cam.y * s}px) scale(${s})`;
    chrome();
    fetchPhotos(cw * V.dpr);
    if (busy || anim || glide) paint(); else last = 0;
  }
  function dots(s) { // a quiet grid: shows the board moving even between goals
    let g = 44 * s; while (g < 26) g *= 2;
    const r = clamp(g * 0.045, 1, 2.2), [ox, oy] = at(0, 0);
    ctx.fillStyle = C.dot;
    for (let x = ((ox % g) + g) % g; x < V.w; x += g) for (let y = ((oy % g) + g) % g; y < V.h; y += g) ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function chrome() {
    const s = cam.s, aria = (b, off) => { const v = String(off); if (b.getAttribute('aria-disabled') !== v) b.setAttribute('aria-disabled', v); };
    aria(bIn, s >= Math.max(maxS(), minS()) * 0.999); aria(bOut, s <= minS() * 1.001);
    const M = L.months.at(-1), c = M?.cards.at(-1);
    if (c) { const [x, y] = at(c.x + c.w / 2, c.y + c.h / 2), away = x + c.w * s / 2 < 0 || y + c.h * s / 2 < 0 || x - c.w * s / 2 > V.w || y - c.h * s / 2 > V.h; if (!anim && bNew.hidden === away && document.activeElement !== bNew) bNew.hidden = !away; }
    // the month in the middle, when its own name is out of sight
    let best = null;
    for (const m of L.months) { const dx = Math.max(m.x - cam.x, 0, cam.x - m.x - m.w), dy = Math.max(m.y - cam.y, 0, cam.y - m.y - m.h), d = dx * dx + dy * dy; if (!best || d < best.d) best = { d, m }; }
    let key = '';
    if (best && lod.strip) { const [x, y] = at(best.m.x, best.m.y); if (y + LABEL * s * 0.3 < 0 || x + best.m.w * s * 0.25 < 0 || x > V.w - 40) key = best.m.key; }
    if (key !== hereKey) { hereKey = key; here.classList.toggle('off', !key); if (key) here.textContent = `${D.month(key)} ${key.slice(0, 4)}`; }
  }

  /* photos: nearest first, small first, only those in view */
  const nameOf = c => c.g.photos?.join() || '';
  const picture = c => { const k = nameOf(c); return k ? photos.get(k) : null; };
  function fetchPhotos(px) {
    if (dead) return;
    const moving = anim || glide || fingers.size;
    const level = STEPS.findIndex(w => w >= px * 0.85), want = level < 0 ? STEPS.length - 1 : level;
    const mid = c => Math.abs(c.x + c.w / 2 - cam.x) + Math.abs(c.y + c.h / 2 - cam.y);
    const todo = [];
    for (const c of seen) {
      const k = nameOf(c); if (!k) continue;
      let p = photos.get(k);
      if (!p) { p = { lv: [], born: 0, best: null, none: false, busy: false, used: 0 }; if (keep.has(k)) { p.lv[0] = p.best = keep.get(k); } photos.set(k, p); if (p.best) paint(); }
      p.used = last || performance.now();
      if (p.none || p.busy) continue;
      const first = !p.best && seen.length > 12 ? 0 : want;
      if (p.lv[want] || (p.best && moving)) continue;
      if (p.lv.length > want && p.lv.some((b, i) => b && i > want)) continue;
      todo.push({ c, p, k, step: first, d: mid(c) + (p.best ? 1e5 : 0) });
    }
    todo.sort((a, b) => a.d - b.d);
    for (const t of todo) { if (loading >= 3) break; grab(t); }
  }
  async function grab({ c, p, k, step }) {
    loading++; p.busy = true;
    try {
      p.photo ??= await firstPhoto(c.g, getPhoto);
      if (!p.photo) p.none = true;
      else {
        const bmp = await decode(p.photo, STEPS[step]);
        if (dead && step) { bmp.close(); return; }
        if (!p.best) p.born = performance.now() + 16;
        p.lv[step] = bmp;
        if (step === 0) { keep.get(k) !== bmp && keep.get(k)?.close(); keep.set(k, bmp); if (keep.size > 400) { const old = keep.keys().next().value; if (!photos.has(old)) { keep.get(old).close(); keep.delete(old); } } }
        p.best = p.lv.findLast(Boolean);
        trim();
      }
    } catch { p.none = !p.best; if (p.best) p.lv[step] = p.best; } finally { loading--; p.busy = false; paint(); }
  }
  function trim() { // large copies cost memory: let go of those seen longest ago
    const big = []; let bytes = 0;
    for (const p of photos.values()) p.lv.forEach((b, i) => { if (i && b && b !== p.lv[0]) { bytes += b.width * b.height * 4; big.push({ p, b, i }); } });
    if (bytes < 9e7) return;
    const now = new Set(seen.map(nameOf).map(k => photos.get(k)));
    big.sort((a, b) => a.p.used - b.p.used);
    for (const { p, b, i } of big) { if (bytes < 6e7) break; if (now.has(p)) continue; bytes -= b.width * b.height * 4; p.lv[i] = undefined; p.best = p.lv.findLast(Boolean) || null; b.close(); }
  }

  /* fingers and mouse */
  const fingers = new Map();
  let drag = null, pinch = null, tap = null, waiting = null;
  const spot = e => { const r = view.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const hit = (px, py) => { const [x, y] = toBoard(px, py); return L.cards.findLast(c => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h); };
  const beginDrag = (x, y) => { drag = { x, y, cx: cam.x, cy: cam.y, trail: [[performance.now(), x, y]] }; };
  function beginPinch() {
    const [a, b] = [...fingers.values()], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    pinch = { d: Math.max(10, Math.hypot(a[0] - b[0], a[1] - b[1])), s: cam.s, at: toBoard(mx, my) }; drag = tap = null;
  }
  function down(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!L.cards.length || fingers.size >= 2) return;
    try { view.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ }
    const p = spot(e), was = stop();
    fingers.set(e.pointerId, p);
    if (fingers.size === 2) return beginPinch();
    tap = was ? null : { p, t: performance.now() };
    beginDrag(...p);
  }
  function move(e) {
    const p = spot(e);
    if (!fingers.has(e.pointerId)) { if (e.pointerType === 'mouse') view.classList.toggle('on-goal', !!hit(...p)); return; }
    fingers.set(e.pointerId, p);
    if (pinch) {
      const [a, b] = [...fingers.values()], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const s = clamp(pinch.s * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d, minS() * 0.8, maxS() * 1.15);
      moved = true;
      return setCam(pinch.at[0] - (mx - V.w / 2) / s, pinch.at[1] - (my - V.h / 2) / s, s, true);
    }
    if (!drag) return;
    if (tap && Math.hypot(p[0] - tap.p[0], p[1] - tap.p[1]) < (e.pointerType === 'mouse' ? 4 : 9)) return;
    if (tap) { tap = null; beginDrag(...p); view.classList.add('moving'); }
    drag.trail.push([performance.now(), ...p]); if (drag.trail.length > 12) drag.trail.shift();
    moved = true;
    setCam(drag.cx - (p[0] - drag.x) / cam.s, drag.cy - (p[1] - drag.y) / cam.s, cam.s, true);
  }
  function up(e) {
    if (!fingers.delete(e.pointerId)) return;
    view.classList.remove('moving');
    if (pinch) { pinch = null; if (fingers.size) beginDrag(...[...fingers.values()][0]); else settle(); return; }
    const d = drag; drag = null;
    if (e.type === 'pointercancel') { tap = null; return settle(); }
    if (tap) { const t = tap; tap = null; if (performance.now() - t.t < 600) onTap(...t.p); return; }
    if (d) throwMap(d);
  }
  function throwMap(d) {
    const now = performance.now(), t = d.trail.filter(p => now - p[0] < 90);
    if (calm.matches || t.length < 2) return settle();
    const a = t[0], b = t.at(-1), dt = Math.max(8, b[0] - a[0]);
    let vx = (b[1] - a[1]) / dt, vy = (b[2] - a[2]) / dt;
    const v = Math.hypot(vx, vy); if (v < 0.08) return settle();
    if (v > 4) { vx *= 4 / v; vy *= 4 / v; }
    glide = ms => {
      const x = cam.x - vx * ms / cam.s, y = cam.y - vy * ms / cam.s, l = limits(cam.s), k = Math.exp(-ms / 300);
      cam.x = clamp(x, ...l.x); cam.y = clamp(y, ...l.y);
      vx = cam.x === x ? vx * k : 0; vy = cam.y === y ? vy * k : 0;
      if (Math.hypot(vx, vy) < 0.02) { glide = null; settle(); }
    };
    paint();
  }
  function onTap(x, y) {
    if (waiting && Math.hypot(x - waiting.x, y - waiting.y) < 40) {
      clearTimeout(waiting.id); waiting = null;
      return cam.s > maxS() * 0.97 ? flyTo({ ...lookAt(x, y), s: startS() }) : zoomAt(x, y, 2, 300);
    }
    const c = hit(x, y), s = cam.s;
    clearTimeout(waiting?.id);
    waiting = { x, y, id: setTimeout(() => {
      waiting = null;
      if (dead) return;
      const [bx, by] = toBoard(x, y), M = L.months.find(m => bx >= m.x && bx <= m.x + m.w && by >= m.y && by <= m.y + m.h);
      if (c && CARD * s >= 40) { focusCard(c, true); open(c); } // a smaller photo is too small to aim at: go closer first
      else if (c || M) goMonth(c?.M || M);
    }, 270) };
  }
  const lookAt = (px, py) => { const [x, y] = toBoard(px, py); return { x, y }; };
  const open = c => onOpen?.(c.id);
  function wheel(e) {
    if (!L.cards.length) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? V.h : 1;
    stop(); moved = true;
    if (e.shiftKey || (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY))) setCam(cam.x + (e.deltaX || e.deltaY) * unit / cam.s, cam.y, cam.s);
    else {
      const [px, py] = spot(e), [x, y] = toBoard(px, py), s = clamp(cam.s * Math.exp(-clamp(e.deltaY * unit, -240, 240) * (e.ctrlKey ? 0.01 : 0.0022)), minS(), Math.max(maxS(), minS()));
      setCam(x - (px - V.w / 2) / s, y - (py - V.h / 2) / s, s);
    }
    clearTimeout(wheel.t); wheel.t = setTimeout(() => { if (!dead && !anim && !fingers.size) settle(); }, 220);
  }

  /* keyboard and screen readers */
  // quiet: after a tap the goal takes the focus, so that closing it comes back here, but nothing moves
  let quiet = false;
  const focusCard = (c, tapped = false) => { quiet = tapped; setActive(c.id); buttons.get(c.id)?.focus({ preventScroll: true }); };
  function setActive(id) { if (active && buttons.has(active)) buttons.get(active).tabIndex = -1; active = id; if (buttons.has(id)) buttons.get(id).tabIndex = 0; }
  function reveal(c) { // bring a card fully into view, close enough to read
    const s = CARD * cam.s < 114 * f ? startS() : cam.s, hw = V.w / 2 / s, hh = V.h / 2 / s, m = 20 / s, foot = 130 / s;
    const ax = (v, lo, size, half, end) => (size + m + end > 2 * half ? lo + size / 2 : clamp(v, lo + size - half + end, lo + half - m));
    flyTo({ s, x: ax(cam.x, c.x, c.w, hw, m), y: ax(cam.y, c.y, c.h, hh, Math.min(foot, Math.max(m, 2 * hh - c.h - 2 * m))) }, 260);
  }
  function keys(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || !L.cards.length) return;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const onCard = e.target.parentNode === items;
    if (e.key === '+' || e.key === '=') zoomAt(V.w / 2, V.h / 2, 1.5);
    else if (e.key === '-' || e.key === '_') zoomAt(V.w / 2, V.h / 2, 1 / 1.5);
    else if (e.key === '0') fit();
    else if (e.key === 'Home' || e.key === 'End') { const c = e.key === 'End' ? L.cards.at(-1) : L.cards[0]; if (onCard) focusCard(c); else e.key === 'End' ? goNewest() : reveal(c); }
    else if (way && onCard) {
      const from = L.cards.find(c => c.id === e.target.dataset.id); let best = null;
      if (from) for (const c of L.cards) {
        if (c === from) continue;
        const dx = c.x + c.w / 2 - from.x - from.w / 2, dy = c.y + c.h / 2 - from.y - from.h / 2, along = dx * way[0] + dy * way[1], side = Math.abs(dx * way[1]) + Math.abs(dy * way[0]);
        if (along < 30 || side > along * 2.5) continue;
        const d = along + side * 2; if (!best || d < best.d) best = { d, c };
      }
      if (best) focusCard(best.c);
    } else if (way) { const t = glideTo ? glideTo : cam; glideTo = { s: cam.s, x: t.x + way[0] * V.w * 0.3 / cam.s, y: t.y + way[1] * V.h * 0.3 / cam.s }; const l = limits(cam.s); glideTo.x = clamp(glideTo.x, ...l.x); glideTo.y = clamp(glideTo.y, ...l.y); flyTo(glideTo, 200, () => { glideTo = null; settle(); }); }
    else return;
    e.preventDefault();
  }
  let glideTo = null;
  items.addEventListener('focusin', e => { const c = L.cards.find(x => x.id === e.target.dataset?.id); if (!c) return; setActive(c.id); view.scrollLeft = view.scrollTop = 0; if (!quiet && e.target.matches(':focus-visible')) reveal(c); paint(); });
  items.addEventListener('focusout', paint);
  root.addEventListener('keydown', () => { quiet = false; }, true);
  items.addEventListener('click', e => { const c = L.cards.find(x => x.id === e.target.dataset?.id); if (c) open(c); });
  view.addEventListener('scroll', () => { view.scrollLeft = view.scrollTop = 0; });
  view.addEventListener('pointerdown', down); view.addEventListener('pointermove', move);
  for (const t of ['pointerup', 'pointercancel']) view.addEventListener(t, up);
  view.addEventListener('lostpointercapture', e => { if (fingers.has(e.pointerId)) up(e); });
  view.addEventListener('wheel', wheel, { passive: false });
  root.addEventListener('keydown', keys);

  /* data */
  function update(next = []) {
    const id = document.activeElement?.parentNode === items ? document.activeElement.dataset.id : null;
    L = layout(next);
    const empty = !L.cards.length, ids = new Set(L.cards.map(c => c.id));
    none.hidden = !empty; tools.hidden = items.hidden = empty; canvas.style.visibility = empty ? 'hidden' : ''; view.tabIndex = empty ? -1 : 0;
    if (empty) view.setAttribute('aria-hidden', 'true'); else view.removeAttribute('aria-hidden');
    for (const [k, b] of buttons) if (!ids.has(k)) { b.remove(); buttons.delete(k); }
    const order = L.cards.toReversed().map(c => { // newest first, as in the app's lists
      let b = buttons.get(c.id);
      if (!b) { b = make('button', '', { type: 'button', tabindex: -1 }); b.dataset.id = c.id; b.dataset.k = 'map' + c.id; buttons.set(c.id, b); }
      const n = count(c.g);
      b.setAttribute('aria-label', [c.g.title, D.long(dayOf(c.g)), n && T.times(n), c.g.note?.trim()].filter(Boolean).join('. '));
      Object.assign(b.style, { left: c.x + 'px', top: c.y + 'px', width: c.w + 'px', height: c.h + 'px' });
      return b;
    });
    if (order.some((b, i) => items.children[i] !== b)) items.replaceChildren(...order);
    setActive(ids.has(active) ? active : L.cards.at(-1)?.id);
    if (id) (buttons.get(id) || view).focus({ preventScroll: true });
    if (V.w && !empty) { if (moved) setCam(cam.x, cam.y, cam.s); else Object.assign(cam, newestView()); settleSoon(); }
    loadFonts(L.cards.map(c => c.g.title + (c.g.note || '')).join('').slice(0, 20000)).then(() => { wraps.clear(); paint(); });
    paint();
  }
  const settleSoon = () => requestAnimationFrame(() => { if (!dead && moved && !anim && !glide && !fingers.size) settle(); });
  function size() {
    const w = view.clientWidth, h = view.clientHeight;
    f = clamp(parseFloat(getComputedStyle(document.documentElement).fontSize) / 17 || 1, 1, 1.7);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    if (!w || !h || (w === V.w && h === V.h && dpr === V.dpr)) return;
    const first = !V.w;
    Object.assign(V, { w, h, dpr });
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    if (L.cards.length) { if (first || !moved) Object.assign(cam, newestView()); else setCam(cam.x, cam.y, cam.s); }
    if (frame) cancelAnimationFrame(frame);
    draw(performance.now()); // now, so a resize never shows an empty board
  }
  function colours() {
    const css = getComputedStyle(root), v = (n, d) => css.getPropertyValue(n).trim() || d, base = dark.matches ? DARK : LIGHT;
    C = { ...base, ground: v('--ground', base.ground), ink: v('--ink', base.ink), plum: v('--plum', base.plum), accent: v('--accent', base.accent) };
    paint();
  }
  const watch = new ResizeObserver(size);
  watch.observe(view);
  // the buttons change size once map.css is there
  document.querySelector('link[data-vbm]')?.addEventListener('load', () => { if (!dead && !moved && V.w && L.cards.length) { Object.assign(cam, newestView()); paint(); } }, { once: true });
  dark.addEventListener('change', colours);

  const api = {
    update, fit,
    destroy() {
      if (dead) return;
      dead = true; cancelAnimationFrame(frame); stop(); watch.disconnect(); dark.removeEventListener('change', colours);
      clearTimeout(waiting?.id); clearTimeout(wheel.t);
      for (const p of photos.values()) p.lv.forEach((b, i) => { if (i && b && b !== p.lv[0]) b.close(); });
      photos.clear(); buttons.clear(); canvas.width = canvas.height = 0; root.remove();
    },
    // for tests
    texts: null,
    state: () => ({ ...cam, lod: { ...lod }, view: { ...V }, min: minS(), max: maxS(), busy: !!(anim || glide || frame || loading), seen: seen.length, sharp: seen.filter(c => picture(c)?.best).length, cards: L.cards.map(c => { const [x, y] = at(c.x, c.y); return { id: c.id, x, y, w: c.w * cam.s, h: c.h * cam.s, bx: c.x, by: c.y, month: c.M.key }; }), months: L.months.map(m => ({ key: m.key, x: m.x, y: m.y, w: m.w, h: m.h })) }),
  };
  colours(); update(goals); size();
  return api;
}

/* ---------- the map as pictures ---------- */
const MAX_AREA = 15.6e6, MAX_SIDE = 8000, MIN_SCALE = 1.1;

function creditLine(photo) {
  const c = photo?.credit; if (!c) return '';
  return [c.author, c.license && `(${c.license})`, c.source && `– ${c.source}`].filter(Boolean).join(' ');
}

// `texts` (optional array) receives every text with its colours, for tests.
export async function exportMap({ goals = [], getPhoto, showNotes = true, text, texts } = {}) {
  if (!goals.length) return [];
  const T = { ...TEXT, ...text }, D = dates(T.locale), C = LIGHT;
  await loadFonts(goals.map(g => g.title + (g.note || '')).join('').slice(0, 50000));
  const pen = document.createElement('canvas').getContext('2d');
  const info = new Map();
  for (const g of goals) {
    const photo = await firstPhoto(g, getPhoto);
    const t = words(pen, g, CARD, 1, { note: showNotes, max: 1e4, D, T, titleMax: 4, noteMax: 8, long: true });
    const ratio = photo?.w && photo?.h ? clamp(photo.h / photo.w, 0.72, 1.25) : photo ? 1 : 0.78;
    info.set(g.id, { photo, t, h: CARD * ratio + t.h });
  }
  const cardH = g => info.get(g.id).h;

  // Tries several widths and keeps the one with the most pleasant shape.
  const tail = (list, w) => {
    const all = [...new Set(list.map(g => creditLine(info.get(g.id).photo)).filter(Boolean))];
    pen.font = font(15, 400);
    return all.length ? wrapText(pen, `${T.photos} ${all.join('  ·  ')}`, w) : [];
  };
  function plan(list, titles) {
    let best = null;
    const a = dayOf(list[0]).slice(0, 4), z = dayOf(list.at(-1)).slice(0, 4), flow = a === z ? '' : `${a}–${z}`;
    for (const perBand of [1, 2, 3, 4, 5]) for (const wide of [2, 3]) {
      const L = layout(list, { perBand, cols: n => (n > 1 ? (n > 6 ? wide : 2) : 1), cardH, head: 226 + (titles ? 42 : 0), splitAt: 30, flow });
      const W = L.w + 40, credit = tail(list, W - 130), H = L.h + 56 + (credit.length ? credit.length * 19 + 34 : 0);
      const scale = Math.min(2.6, Math.sqrt(MAX_AREA / (W * H)), MAX_SIDE / W, MAX_SIDE / H);
      const used = L.months.reduce((n, m) => n + m.w * m.h, 0) / (L.w * L.h);
      const score = Math.abs(Math.log(H / W / 1.25)) - used * 0.9 + (scale < MIN_SCALE ? 100 - scale : 0);
      if (!best || score < best.score) best = { score, L, W, H, credit, scale, titles };
    }
    return best;
  }
  const order = layout(goals).cards.map(c => c.g); // oldest first
  const years = [...new Set(order.map(g => dayOf(g).slice(0, 4)))];
  const jobs = [], one = plan(order);
  if (one.scale >= MIN_SCALE) jobs.push({ ...one, name: years.length > 1 ? `${years[0]}-${years.at(-1)}` : years[0] });
  else for (const year of years) {
    const list = order.filter(g => dayOf(g).startsWith(year)), whole = plan(list);
    if (whole.scale >= MIN_SCALE) { jobs.push({ ...whole, name: year }); continue; }
    for (let n = 2; ; n++) { // equal parts, cut between months when that is possible
      const parts = cutUp(list, n).map(p => ({ p, from: D.month(dayOf(p[0]).slice(0, 7)), to: D.month(dayOf(p.at(-1)).slice(0, 7)) }));
      const plans = parts.map(({ p, from, to }, i) => plan(p, T.part(i + 1, parts.length, from, to)));
      if (plans.every(p => p.scale >= MIN_SCALE) || n > list.length) { plans.forEach((p, i) => jobs.push({ ...p, name: `${year}-${T.filePart(i + 1, plans.length)}` })); break; }
    }
  }

  const out = [];
  for (const { L, W, H, credit, scale, titles, name } of jobs) {
    const c = document.createElement('canvas');
    c.width = Math.floor(W * scale); c.height = Math.floor(H * scale);
    const ctx = c.getContext('2d', { alpha: false });
    ctx.imageSmoothingQuality = 'high';
    ctx.scale(scale, scale);
    ctx.fillStyle = C.ground; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = C.dot; for (let x = 22; x < W; x += 44) for (let y = 22; y < H; y += 44) ctx.fillRect(x - 1.8, y - 1.8, 3.6, 3.6);
    const at = (x, y) => [x - L.x + 20, y + 22], log = texts && [];
    drawThread(ctx, L, at, 1, C);
    for (const Y of L.years) yearLabel(ctx, Y, ...at(Y.x, Y.y), 1, 1, C, [T.goals(Y.n), titles].filter(Boolean), log);
    for (const M of L.months) { panel(ctx, M, ...at(M.x, M.y), 1, C); pins(ctx, M, at, 1, C); }
    for (const k of L.cards) {
      const { photo, t } = info.get(k.id);
      let img = null;
      if (photo) try { img = await decode(photo, CARD * scale, (k.h - t.h) * scale); } catch { /* drawn picture instead */ }
      drawCard(ctx, k, ...at(k.x, k.y), k.w, k.h, { C, img, text: t, strip: t.h, texts: log });
      img?.close();
    }
    for (const M of L.months) monthLabel(ctx, M, ...at(M.x, M.y), 1, 1, C, D, log);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = C.soft; ctx.font = font(15, 400);
    credit.forEach((t, i) => { ctx.fillText(t, 70, H - 26 - (credit.length - 1 - i) * 19); log?.push({ kind: 'credit', t, size: 15, ink: C.soft, bg: C.ground }); });
    const blob = await new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(Object.assign(new Error('render'), { code: 'render' }))), 'image/jpeg', 0.9));
    if (texts) texts.push(...log.map(t => ({ ...t, size: t.size * scale })));
    out.push({ blob, filename: `${T.file}-${name}.jpg` });
    c.width = c.height = 0;
  }
  return out;
}

function cutUp(list, n) {
  const parts = [], size = list.length / n, month = g => dayOf(g).slice(0, 7);
  let start = 0;
  for (let i = 1; i < n && start < list.length; i++) {
    const ideal = clamp(Math.round(i * size), start + 1, list.length - 1);
    let cut = ideal;
    for (let d = 0; d <= size * 0.45; d++) {
      const k = [ideal - d, ideal + d].find(k => k > start && k < list.length && month(list[k]) !== month(list[k - 1]));
      if (k) { cut = k; break; }
    }
    parts.push(list.slice(start, cut)); start = cut;
  }
  parts.push(list.slice(start));
  return parts.filter(p => p.length);
}
