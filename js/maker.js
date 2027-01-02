// The board a person makes: which pictures, in which order and size, in which template.
// Pure functions: no screen, no storage.
import { cleanGround } from './ground.js';
import { layoutTiles, wallTiles } from './board.js';

export const TEMPLATES = ['collage', 'free', 'single', 'star', 'rows', 'columns', 'grid'];
export const MAX_ITEMS = 24;
const SIZED = ['collage', 'rows', 'columns']; // here each picture can have its own size
const sum = (a) => a.reduce((x, y) => x + y, 0);
const across = (n, w, h) => Math.max(2, Math.min(5, Math.round(Math.sqrt((n * w) / h))));

// Lengths that fill `total` with gaps between them.
function share(total, parts, gap) {
  const room = total - gap * (parts.length - 1), all = sum(parts);
  let at = 0;
  return parts.map((p) => { const size = (room * p) / all, r = { at, size }; at += size + gap; return r; });
}
const wide = (it) => Math.min(2.2, Math.max(0.5, it.ratio || 1));
const size = (it) => Math.min(3, Math.max(0.4, it.size || 1));

// Lines of pictures that keep their own shape as far as possible.
function rows(items, w, h, gap) {
  let best = null;
  for (let r = 1; r <= items.length; r++) {
    const want = sum(items.map((i) => wide(i) * size(i))) / r, lines = [];
    let line = [], sofar = 0;
    items.forEach((it, i) => {
      line.push(it); sofar += wide(it) * size(it);
      if ((sofar >= want * (lines.length + 1) - 1e-6 || items.length - i - 1 <= r - lines.length - 1) && lines.length < r - 1) { lines.push(line); line = []; }
    });
    if (line.length) lines.push(line);
    const tall = lines.map((l) => (w - gap * (l.length - 1)) / sum(l.map((i) => wide(i) * size(i) ** 0.5)));
    const off = Math.abs(Math.log((sum(tall) + gap * (lines.length - 1)) / h));
    if (!best || off < best.off) best = { off, lines, tall };
  }
  const ys = share(h, best.tall.map((t) => Math.min(t, 2.2 * Math.min(...best.tall))), gap);
  return best.lines.flatMap((l, r) => share(w, l.map((i) => wide(i) * size(i) ** 0.5), gap).map((c) => ({ x: c.at, y: ys[r].at, w: c.size, h: ys[r].size })));
}
function columns(items, w, h, gap) {
  let best = null;
  for (let c = 1; c <= Math.min(6, items.length); c++) {
    const cols = Array.from({ length: c }, () => ({ tall: 0, list: [] })), cw = (w - gap * (c - 1)) / c;
    items.forEach((it, i) => {
      const col = i < c ? cols[i] : cols.reduce((a, b) => (b.tall < a.tall - 1e-6 ? b : a));
      const t = (cw / Math.min(1.5, Math.max(0.7, wide(it)))) * Math.min(1.7, Math.max(0.7, size(it))) + gap; col.list.push([i, t]); col.tall += t;
    });
    // the worst shape decides: no thin strips
    const off = Math.max(...cols.flatMap((k) => k.list.map(([, t]) => { const a = Math.abs(Math.log(cw / ((t * h) / k.tall))); return a + (a > 0.9 ? 2 * a : 0); })));
    if (!best || off < best.off) best = { off, cols, cw };
  }
  const out = [];
  best.cols.forEach((col, c) => share(h, col.list.map(([, t]) => t), gap).forEach((s, k) => { out[col.list[k][0]] = { x: c * (best.cw + gap), y: s.at, w: best.cw, h: s.size }; }));
  return out;
}
const shift = (list, x, y) => list.map((t) => ({ ...t, x: t.x + x, y: t.y + y }));
const many = (n, look, w, h, gap, weights) => (n <= 12 ? layoutTiles(n, look, w, h, gap, weights) : wallTiles(n, look, w, h, gap, across(n, w, h), weights));
// One picture in the middle, the others around it.
function star(n, w, h, gap) {
  if (n < 5) return many(n, 'single', w, h, gap);
  const rest = n - 1, side = rest >= 8 ? 2 : 0, ends = rest - 2 * side, up = Math.ceil(ends / 2), down = ends - up;
  const mid = h * (rest >= 12 ? 0.36 : 0.44), sw = side ? w * 0.23 : 0, free = h - mid - 2 * gap, th = (free * up) / ends, bh = free - th;
  const cx = side ? sw + gap : 0, my = th + gap;
  const edge = (x) => share(mid, Array(side).fill(1), gap).map((s) => ({ x, y: my + s.at, w: sw, h: s.size }));
  return [{ x: cx, y: my, w: w - 2 * cx, h: mid }, ...many(up, 'grid', w, th, gap), ...(side ? [...edge(0), ...edge(w - sw)] : []), ...shift(many(down, 'grid', w, bh, gap), 0, my + mid + gap)];
}

// The free template: pictures lie anywhere, turned a little, one over the other.
// pos: middle (x, y: 0 to 1 of the board), s: size (side of a square of the same area, board width = 1), r: turn in degrees, z: higher lies on top.
const limit = (v, a, b) => Math.min(b, Math.max(a, v));
const pseudo = (i) => { const s = Math.sin(i * 91.7 + 17.3) * 43758.5453; return s - Math.floor(s); };
function spots(items, rnd) {
  const n = items.length, all = n === 1 ? [{ x: 0, y: 0, w: BASE.w, h: BASE.h }] : many(n, 'collage', BASE.w, BASE.h, 0, items.map(size));
  return all.map((r, i) => keepIn({ x: (r.x + r.w * (0.5 + (rnd() - 0.5) * 0.16)) / BASE.w, y: (r.y + r.h * (0.5 + (rnd() - 0.5) * 0.16)) / BASE.h,
    s: limit((Math.sqrt(r.w * r.h) / BASE.w) * 1.1, 0.16, 0.72), r: Math.round((rnd() - 0.5) * 18), z: i }, items[i].ratio));
}
const sides = (p, ratio) => { const q = Math.sqrt(limit(ratio || 1, 0.5, 2)); return { w: p.s * BASE.w * q, h: (p.s * BASE.w) / q }; };
// A picture stays on the board, apart from a narrow edge.
export function keepIn(p, ratio) {
  const s = limit(p.s, 0.1, 1.1), { w, h } = sides({ s }, ratio), mx = Math.min(0.5, w / 2 / BASE.w - 0.03), my = Math.min(0.5, h / 2 / BASE.h - 0.02);
  return { ...p, s, x: limit(p.x, mx, 1 - mx), y: limit(p.y, my, 1 - my), r: ((((p.r + 180) % 360) + 360) % 360) - 180 };
}
const top = (items) => Math.max(-1, ...items.map((i) => i.pos?.z ?? -1)) + 1;
function freely(items) {
  let n = 0, spare = null; const z = top(items);
  return items.map((it, i) => it.pos || { ...(spare ??= spots(items, () => pseudo(n++)))[i], z: z + i });
}
// Gives every picture its own place, so that later changes to one do not move the others. `ratios`: one per item.
export const settle = (d, ratios) => (d.template !== 'free' || d.items.every((i) => i.pos) ? d
  : { ...d, items: freely(d.items.map((i, k) => ({ ...i, ratio: ratios[k] }))).map((pos, k) => ({ ...d.items[k], pos })) });
export const scatter = (d, ratios, rnd = Math.random) => ({ ...d, items: spots(d.items.map((i, k) => ({ ...i, ratio: ratios[k] })), rnd).map((pos, k) => ({ ...d.items[k], pos })) });
// change: { dx, dy } in parts of the board, { k } times larger, { turn } in degrees, { front: true | false }
export function move(d, i, ratio, { dx = 0, dy = 0, k = 1, turn = 0, front }) {
  const p = d.items[i]?.pos; if (!p) return d;
  const r = p.r + turn, z = front === undefined ? p.z : front ? top(d.items) : Math.min(...d.items.map((t) => t.pos?.z ?? 0)) - 1;
  const pos = keepIn({ x: p.x + dx, y: p.y + dy, s: p.s * k, r: Math.abs(r) < 1.5 ? 0 : r, z }, ratio);
  return { ...d, items: d.items.map((t, n) => (n === i ? { ...t, pos } : t)) };
}
export const isTop = (d, i) => d.items.every((t, k) => k === i || (t.pos?.z ?? 0) < (d.items[i].pos?.z ?? 0));

// items: [{ ratio, size }] -> one place per item, in the same order.
// Worked out once, on the proportions of a phone background, then stretched: the same arrangement on every screen, background and page.
export const BASE = { w: 1008, h: 1692 };
export function place(template, items, w, h, gap = 0) {
  if (template === 'free') {
    const k = Math.sqrt((w / BASE.w) * (h / BASE.h));
    return freely(items).map((p, i) => { const t = sides(p, items[i].ratio); return { x: p.x * w - (t.w * k) / 2, y: p.y * h - (t.h * k) / 2, w: t.w * k, h: t.h * k, r: p.r, z: p.z }; });
  }
  const fx = (w + gap) / BASE.w, fy = (h + gap) / BASE.h;
  return arrange(template, items, BASE.w, BASE.h, 0).map((r) => ({ x: r.x * fx, y: r.y * fy, w: r.w * fx - gap, h: r.h * fy - gap }));
}
function arrange(template, items, w, h, gap) {
  const n = items.length;
  if (!n) return [];
  if (n === 1) return [{ x: 0, y: 0, w, h }];
  const r = template === 'rows' ? rows(items, w, h, gap) : template === 'columns' ? columns(items, w, h, gap) : template === 'star' ? star(n, w, h, gap)
    : template === 'grid' ? many(n, 'grid', w, h, gap)
      : template === 'single' ? (n <= 12 ? layoutTiles(n, 'single', w, h, gap) : [{ x: 0, y: 0, w, h: h * 0.34 - gap }, ...shift(many(n - 1, 'grid', w, h * 0.66, gap), 0, h * 0.34)])
        : many(n, 'collage', w, h, gap, items.map(size));
  return r;
}

const swapped = (items, a, b) => { const r = [...items], put = (it, pos) => { const { pos: _, ...rest } = it; return pos ? { ...rest, pos } : rest; }; r[a] = put(items[b], items[a].pos); r[b] = put(items[a], items[b].pos); return r; };
// Sizes stay with the picture; only the places change.
export const swapItems = (d, a, b) => (a === b || !d.items[a] || !d.items[b] ? d : { ...d, items: swapped(d.items, a, b) });
// Bigger (1) or smaller (-1). Without free sizes, the picture trades places with the next larger or smaller one.
export function resize(d, i, way, rects) {
  if (!d.items[i]) return null;
  if (d.template === 'free') { const s = d.items[i].pos?.s; return !s || (way > 0 ? s > 1.05 : s < 0.105) ? null : { d: move(d, i, rects[i] ? rects[i].w / rects[i].h : 1, { k: way > 0 ? 1.2 : 1 / 1.2 }), at: i }; }
  if (SIZED.includes(d.template) && d.items.length > 1) {
    const now = size(d.items[i]), next = Math.min(3, Math.max(0.4, now * (way > 0 ? 1.45 : 1 / 1.45)));
    return Math.abs(next - now) < 0.01 ? null : { d: { ...d, items: d.items.map((it, k) => (k === i ? { ...it, size: next } : it)) }, at: i };
  }
  const area = (r) => r.w * r.h, mine = area(rects[i]);
  const better = rects.map((r, k) => [area(r), k]).filter(([a]) => (way > 0 ? a > mine * 1.03 : a < mine / 1.03)).sort((a, b) => way * (a[0] - b[0]));
  return better.length ? { d: swapItems(d, i, better[0][1]), at: better[0][1] } : null;
}
export function shuffle(d, rnd = Math.random) {
  if (d.items.length < 2) return d;
  const items = [...d.items];
  for (let t = 0; t < 5; t++) {
    for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
    if (items.some((x, i) => x !== d.items[i])) break;
  }
  return { ...d, items };
}
// Everything new at once: another template, another order, a few larger pictures.
export function surprise(d, rnd = Math.random) {
  const others = TEMPLATES.filter((t) => t !== d.template), s = shuffle(d, rnd);
  return { ...s, template: others[Math.floor(rnd() * others.length)], items: s.items.map((it) => ({ ...it, size: [1, 1, 1, 1.45, 2.1][Math.floor(rnd() * 5)] })) };
}
// A first board from the goals: every goal once, then more photos while it stays airy.
export function firstBoard(goals, own = []) {
  const items = goals.map((g) => (g.photos[0] ? { photo: g.photos[0] } : { goal: g.id }));
  const extra = [...own, ...[1, 2].flatMap((k) => goals.map((g) => g.photos[k]).filter(Boolean))].map((photo) => ({ photo }));
  const seen = new Set(), all = [...items, ...extra.slice(0, Math.max(0, 12 - items.length))].filter((i) => { const k = i.photo || i.goal; if (seen.has(k)) return false; seen.add(k); return true; });
  return { template: 'collage', titles: true, items: all.slice(0, MAX_ITEMS).map((it, i) => ({ ...it, size: i % 5 === 0 ? 1.7 : 1 })) };
}
// The border and the text. Lengths are for a board 1080 wide.
export const BORDERS = { none: 0, thin: 11, thick: 36 };
export const BORDER_COLORS = { white: '#fffafb', cream: '#fff1dc', gold: '#dba93a', pink: '#ffb3c4', sage: '#b9d0b5', sky: '#a9cbe8', plum: '#6d1233', black: '#232025' };
export const CORNERS = { square: 0, soft: 18, round: 64 };
export const TEXTS = { small: 0.86, medium: 1, large: 1.4 };
// Until a border is chosen, collages are paper prints with a thin white edge, and the other layouts have none.
export const borderOf = (d) => d.border || { size: ['collage', 'star', 'free'].includes(d.template) ? 'thin' : 'none', color: 'white', corner: 'soft' };
export function lookOf(d) {
  const b = borderOf(d);
  return { edge: BORDERS[b.size], color: BORDER_COLORS[b.color], radius: CORNERS[b.corner], all: !!d.border, text: TEXTS[d.text] || 1 }; // all: word tiles get the chosen border too
}
export function randomBorder(now, rnd = Math.random) {
  const one = (o, not) => { const l = Object.keys(o).filter((k) => k !== not); return l[Math.floor(rnd() * l.length)]; };
  return { size: rnd() < 0.5 ? 'thin' : 'thick', color: one(BORDER_COLORS, now?.color), corner: one(CORNERS) };
}
const oneOf = (o, v, other) => (typeof v === 'string' && Object.hasOwn(o, v) ? v : other);
const cleanBorder = (b) => (b && typeof b === 'object' && !Array.isArray(b) ? { size: oneOf(BORDERS, b.size, 'thin'), color: oneOf(BORDER_COLORS, b.color, 'white'), corner: oneOf(CORNERS, b.corner, 'soft') } : null);
// Accepts only what we know how to draw.
export function cleanDesign(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.items)) return null;
  const s = (x, n) => (typeof x === 'string' ? x.slice(0, n) : '');
  const items = d.items.filter((i) => i && typeof i === 'object').map((i) => {
    const z = Number(i.size), p = i.pos, base = { size: z >= 0.4 && z <= 3 ? z : 1, ...(p && [p.x, p.y, p.s, p.r, p.z].every(Number.isFinite) && { pos: { x: limit(p.x, 0, 1), y: limit(p.y, 0, 1), s: limit(p.s, 0.1, 1.1), r: limit(p.r, -180, 180), z: limit(p.z, -1e6, 1e6) } }) };
    if (s(i.photo, 64)) return { photo: s(i.photo, 64), ...base };
    if (s(i.goal, 64)) return { goal: s(i.goal, 64), ...base };
    const words = s(i.words, 80).trim();
    return words ? { words, color: Math.max(0, Math.floor(Number(i.color) || 0)) % 6, ...base } : null;
  }).filter(Boolean).slice(0, MAX_ITEMS);
  return { template: TEMPLATES.includes(d.template) ? d.template : 'collage', titles: d.titles !== false, items, ...(cleanGround(d.bg) && { bg: cleanGround(d.bg) }), ...(cleanBorder(d.border) && { border: cleanBorder(d.border) }),
    ...(['small', 'large'].includes(d.text) && { text: d.text }) };
}
