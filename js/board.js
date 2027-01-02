// The vision board as a picture: phone wallpaper and A4 page.

import { drawGround, DEFAULT, roomOf } from './ground.js';

export const LAYOUTS = ['collage', 'grid', 'single'];
const MAX_TILES = 12;

/* ---------- layout ---------- */

// 0 for a square, grows with the stretch, jumps outside 0.4..2.5.
const stretch = (w, h) => {
  if (w <= 0 || h <= 0) return 1e6;
  const a = Math.abs(Math.log(w / h));
  return a * a + (a > Math.log(2.5) ? 50 + a * 50 : 0);
};
const cost = (tiles) => tiles.reduce((s, t) => s + stretch(t.w, t.h), 0);

// Cuts a length into parts that, with the gaps, add up exactly.
function cut(total, parts, gap, round) {
  const room = total - gap * (parts.length - 1), sum = parts.reduce((a, b) => a + b, 0);
  const out = [];
  let acc = 0, prev = 0;
  parts.forEach((p, i) => {
    acc += p;
    const end = i === parts.length - 1 ? room : round((room * acc) / sum);
    out.push({ at: prev + i * gap, size: end - prev });
    prev = end;
  });
  return out;
}

function gridIn(n, x, y, w, h, gap, round) {
  let best = null;
  for (const byRow of [true, false]) {
    for (let lines = 1; lines <= n; lines++) {
      const tiles = [];
      const main = cut(byRow ? h : w, Array(lines).fill(1), gap, round);
      let left = n;
      main.forEach((m, i) => {
        const k = Math.floor(left / (lines - i)); // shorter lines first: bigger tiles at the top
        left -= k;
        for (const c of cut(byRow ? w : h, Array(k).fill(1), gap, round)) {
          tiles.push(byRow ? { x: x + c.at, y: y + m.at, w: c.size, h: m.size } : { x: x + m.at, y: y + c.at, w: m.size, h: c.size });
        }
      });
      const s = cost(tiles) + (byRow ? 0 : 0.05 * n) + (n % lines ? 0.6 : 0); // equal tiles when possible
      if (!best || s < best.s - 1e-9) best = { s, tiles };
    }
  }
  return best.tiles;
}

function collageIn(weights, x, y, w, h, gap, round) {
  const n = weights.length;
  if (n === 1) return { s: stretch(w, h), tiles: [{ x, y, w, h }] };
  const total = weights.reduce((a, b) => a + b, 0);
  const cuts = [];
  for (let k = 1, acc = 0; k < n; k++) {
    acc += weights[k - 1];
    cuts.push({ k, share: acc / total });
  }
  cuts.sort((a, b) => Math.abs(a.share - 0.5) - Math.abs(b.share - 0.5));
  let best = null;
  for (const { k, share } of cuts.slice(0, 3)) {
    for (const across of [true, false]) {
      const [a, b] = cut(across ? w : h, [share, 1 - share], gap, round);
      const one = across ? collageIn(weights.slice(0, k), x, y, a.size, h, gap, round) : collageIn(weights.slice(0, k), x, y, w, a.size, gap, round);
      const two = across ? collageIn(weights.slice(k), x + b.at, y, b.size, h, gap, round) : collageIn(weights.slice(k), x, y + b.at, w, b.size, gap, round);
      const s = one.s + two.s;
      if (!best || s < best.s) best = { s, tiles: [...one.tiles, ...two.tiles] };
    }
  }
  return best;
}

function heroIn(n, x, y, w, h, gap, round) {
  const target = n <= 3 ? 0.7 : n === 4 ? 0.64 : Math.max(0.38, 0.62 - 0.03 * (n - 4)); // many tiles: leave room for their titles
  let best = null;
  for (const down of h >= w ? [true, false] : [false, true]) {
    for (let share = 0.75; share >= 0.3; share -= 0.03) {
      const [a, b] = cut(down ? h : w, [share, 1 - share], gap, round);
      const tiles = down
        ? [{ x, y, w, h: a.size }, ...gridIn(n - 1, x, y + b.at, w, b.size, gap, round)]
        : [{ x, y, w: a.size, h }, ...gridIn(n - 1, x + b.at, y, b.size, h, gap, round)];
      const s = cost(tiles) + Math.abs(share - target) * 12;
      if (!best || s < best.s) best = { s, tiles };
    }
  }
  return best.tiles;
}

// Sizes for the collage: one clear lead, then a gentle rhythm.
const WEIGHTS = [2.1, 1.2, 1, 1.5, 1, 1.25, 1.5, 1, 1, 1.35, 1, 1.1];

// `weights` (optional, collage only): how much room each tile should get.
export function layoutTiles(n, layout, w, h, gap = 0, weights = WEIGHTS) {
  n = Math.max(0, Math.min(MAX_TILES, Math.floor(n)));
  if (!n) return [];
  const round = Math.min(w, h) >= 50 ? Math.round : (v) => v; // whole pixels, unless given fractions
  if (n === 1) return [{ x: 0, y: 0, w, h }];
  if (layout === 'grid') return gridIn(n, 0, 0, w, h, gap, round);
  if (layout === 'single') return heroIn(n, 0, 0, w, h, gap, round);
  let best = null; // gentler size differences when strong ones would give slivers
  for (const power of [1, 0.6, 0.3, 0]) {
    const r = collageIn(Array.from({ length: n }, (_, i) => weights[i] ?? 1).map((v) => v ** power), 0, 0, w, h, gap, round);
    if (!best || r.s < best.s - 2) best = r;
  }
  return best.tiles;
}

// The whole board: any number of tiles, in bands that are laid out one under the other and fill w x h.
// `across`: about how many tiles side by side.
export function wallTiles(n, layout, w, h, gap = 0, across = 2, sizes = null) {
  if (n < 1) return [];
  const bands = Math.max(1, Math.ceil(n / Math.min(MAX_TILES, Math.max(3, Math.round(across * 2.5)))));
  const counts = Array.from({ length: bands }, (_, i) => Math.floor((n + i) / bands)).reverse();
  const look = layout === 'grid' ? 'grid' : 'collage', round = Math.min(w, h) >= 50 ? Math.round : (v) => v;
  return cut(h, counts, gap, round).flatMap((b, i) => {
    const turn = counts[i] > 1 ? i * 3 % counts[i] : 0; // another rhythm in each band
    const from = counts.slice(0, i).reduce((a, c) => a + c, 0);
    const weights = sizes ? sizes.slice(from, from + counts[i]) : Array.from({ length: counts[i] }, (_, k) => WEIGHTS[(k + turn) % WEIGHTS.length] ** (across > 3 ? 0.35 : 1)); // many small tiles: nearly equal, so titles fit
    return layoutTiles(counts[i], look, w, b.size, gap, weights).map((t) => ({ ...t, y: t.y + b.at }));
  });
}
export const WALL_MAX = 24; // goals in one picture of the whole board: more would be too small to read
// Too many goals for one picture: current ones, then those with a photo, then the others. The order stays.
export function forPicture(goals) {
  if (goals.length <= WALL_MAX) return goals;
  const rank = (g) => (g.status === 'now' ? 0 : g.photos?.length ? 1 : 2);
  const keep = new Set([0, 1, 2].flatMap((r) => goals.filter((g) => rank(g) === r)).slice(0, WALL_MAX));
  return goals.filter((g) => keep.has(g));
}

/* ---------- tiles ---------- */

const INK = '#2b0a1a', PAPER = '#fffafb', PINK = '#ffd3dd', RED = '#d9300f', PLUM = '#6d1233';
// Goals without a photo become small posters: ground, letters, quiet shape.
// None of them is close to a board ground: pink, dark plum, the plum wallpaper, or white paper.
const POSTERS = [
  { bg: RED, ink: '#ffffff', shape: '#c62a0c' },
  { bg: '#1f6f78', ink: '#ffffff', shape: '#1a616a' },
  { bg: '#ffb454', ink: INK, shape: '#ffa73a' },
  { bg: '#3f6b4f', ink: '#ffffff', shape: '#37604a' },
  { bg: '#2c5a8c', ink: '#ffffff', shape: '#274f7c' },
  { bg: '#5b4b9a', ink: '#ffffff', shape: '#504188' },
];
export const COLORS = POSTERS.map((p) => p.bg);
const posterOf = (color) => POSTERS.find((p) => p.bg === color) || POSTERS[0];

function shareDone(g) { // same rule as store.progress, kept here so this file stands alone
  if (g.status === 'done') return 1;
  const steps = g.steps?.length ? g.steps.filter((s) => s.done).length / g.steps.length : null;
  let log = null;
  if (g.repeat) {
    const from = dayNumber(g.startedAt || g.createdAt?.slice(0, 10)), to = dayNumber(g.repeat.until);
    const days = Math.max(1, to - from + 1) || 1;
    const len = { day: 1, week: 7, month: 30.44 }[g.repeat.per] || 7;
    log = Math.min(1, (g.log?.length || 0) / Math.max(1, Math.round((days / len) * g.repeat.times)));
  }
  if (steps !== null && log !== null) return (steps + log) / 2;
  return steps ?? log ?? 0;
}
const dayNumber = (s) => { const [y, m, d] = String(s || '').split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };

// Photos per goal: few enough that each goal keeps a tile large enough for its title.
const capFor = (n, layout) => (layout === 'single' && n > 1 ? 1 : n === 1 ? 6 : n === 2 ? 3 : n === 3 ? 2 : Math.max(1, Math.floor(MAX_TILES / n)));

// `big`: id of the goal shown first, as the large photo of the 'single' layout.
// `weight` goes to layoutTiles: the tile with the title gets more room than extra photos.
export async function boardTiles(goals, getPhoto, { layout, big, cap, max = MAX_TILES } = {}) {
  const chosen = layout === 'single' ? goals.find((g) => g.id === big) : null;
  const list = (chosen ? [chosen, ...goals.filter((g) => g !== chosen)] : goals).slice(0, max);
  const most = cap || capFor(list.length, layout), full = MAX_TILES;
  const found = await Promise.all(list.map(async (g) => {
    const got = await Promise.all((g.photos || []).slice(0, MAX_TILES).map(async (id) => {
      try { return (await getPhoto(id)) || null; } catch { return null; }
    }));
    return got.filter((p) => p?.blob);
  }));
  const take = list.map(() => 1);
  let room = full - list.length;
  for (let more = true; more && room > 0;) { // one extra photo per goal in turn
    more = false;
    for (let i = 0; i < list.length && room > 0; i++) if (take[i] < Math.min(most, found[i].length)) { take[i]++; room--; more = true; }
  }
  return list.flatMap((g, i) => {
    const base = { goalId: g.id, title: g.title, color: POSTERS[Math.max(0, goals.indexOf(g)) % POSTERS.length].bg, progress: shareDone(g) };
    return Array.from({ length: take[i] }, (_, k) => ({ ...base, photo: found[i][k] || null, first: k === 0, weight: k ? 0.9 : i ? 1.5 : 2.2 }));
  });
}

/* ---------- text ---------- */

const FAMILY = '"Gabarito Board", Gabarito, system-ui, sans-serif';
const font = (size, weight = 600) => `${weight} ${size}px ${FAMILY}`;
let fontReady;
function loadFont() {
  return (fontReady ??= (async () => {
    const files = [
      ['gabarito-latin-wght-normal.woff2', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'],
      ['gabarito-latin-ext-wght-normal.woff2', 'U+0100-0130,U+0132-0151,U+0154-02BA,U+02BD-02C5,U+02C7-02CC,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0'],
    ];
    await Promise.all(files.map(async ([file, unicodeRange]) => {
      try {
        const f = new FontFace('Gabarito Board', `url("${new URL('../fonts/' + file, import.meta.url)}") format("woff2")`, { weight: '400 900', unicodeRange });
        document.fonts.add(await f.load());
      } catch { fontReady = null; /* system font now, try again next time */ }
    }));
  })());
}

export function wrapText(ctx, text, maxWidth, maxLines = Infinity) {
  const clean = String(text ?? '').replace(/[ \t\r\n]+/g, ' ').trim()
    .replace(/ ([?!:;»%€])/g, '\u00a0$1').replace(/« /g, '«\u00a0'); // French spacing stays together
  if (!clean || maxLines < 1) return [];
  const fits = (s) => ctx.measureText(s).width <= maxWidth;
  const lines = [];
  let line = '';
  for (let word of clean.split(' ')) {
    if (line && fits(line + ' ' + word)) { line += ' ' + word; continue; }
    if (line) lines.push(line);
    while (!fits(word)) { // one word wider than the line
      const chars = [...word];
      let k = 1;
      while (k < chars.length && fits(chars.slice(0, k + 1).join(''))) k++;
      if (k >= chars.length) break;
      lines.push(chars.slice(0, k).join(''));
      word = chars.slice(k).join('');
    }
    line = word;
  }
  lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last && !fits(last + '…')) { // drop whole words first
    last = last.includes(' ') ? last.slice(0, last.lastIndexOf(' ')) : [...last].slice(0, -1).join('');
  }
  kept[maxLines - 1] = last.replace(/[\s.,;:!?'’-]+$/, '') + '…';
  return kept;
}

const LEAD = 1.12;

// Largest size at which the whole text fits without breaking a word; else the smallest, shortened.
function fitText(ctx, text, maxW, maxH, big, small, maxLines, weight = 600) {
  const longest = String(text).split(/\s+/).reduce((a, b) => (b.length > a.length ? b : a), '');
  for (let size = big; size >= small; size *= 0.94) {
    ctx.font = font(size, weight);
    const lines = wrapText(ctx, text, maxW);
    if (lines.length <= maxLines && lines.length * size * LEAD <= maxH && ctx.measureText(longest).width <= maxW) return { size, lines: even(ctx, text, maxW, lines) };
  }
  ctx.font = font(small, weight);
  return { size: small, lines: wrapText(ctx, text, maxW, Math.max(1, Math.min(maxLines, Math.floor(maxH / (small * LEAD))))) };
}

// Same number of lines, but of similar length, so no single word is left alone.
function even(ctx, text, maxW, lines) {
  if (lines.length < 2) return lines;
  let lo = maxW * 0.5, hi = maxW, best = lines;
  for (let i = 0; i < 7; i++) {
    const mid = (lo + hi) / 2, t = wrapText(ctx, text, mid);
    if (t.length <= lines.length && t.join('').length === lines.join('').length) { best = t; hi = mid; } else lo = mid;
  }
  return best;
}

function drawLines(ctx, lines, x, top, size, color, weight = 600) {
  ctx.font = font(size, weight);
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  lines.forEach((l, i) => ctx.fillText(l, x, top + size * (0.86 + i * LEAD)));
  return top + lines.length * size * LEAD;
}
const widest = (ctx, lines) => Math.max(...lines.map((l) => ctx.measureText(l).width));

/* ---------- drawing ---------- */

function box(ctx, x, y, w, h, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
}

async function openPhoto(photo) {
  if (!photo?.blob) return null;
  try { return await createImageBitmap(photo.blob, { imageOrientation: 'from-image' }); } catch { return null; }
}

function cover(ctx, bmp, t) {
  const k = Math.max(t.w / bmp.width, t.h / bmp.height);
  const sw = t.w / k, sh = t.h / k;
  // A little above the middle: that is where faces and peaks usually are.
  ctx.drawImage(bmp, (bmp.width - sw) / 2, (bmp.height - sh) * 0.42, sw, sh, t.x, t.y, t.w, t.h);
}

function poster(ctx, tile, t, u, minSize, texts, scale = 1) {
  const p = posterOf(tile.color);
  ctx.fillStyle = p.bg; ctx.fillRect(t.x, t.y, t.w, t.h);
  ctx.fillStyle = p.shape;
  ctx.beginPath(); ctx.arc(t.x + t.w, t.y + t.h, Math.min(t.w, t.h) * 0.62, 0, 7); ctx.fill();
  const pad = Math.max(22 * u, Math.min(t.w, t.h) * 0.1);
  const big = Math.min(t.w * 0.19, t.h * 0.3, 150 * u) * scale;
  const f = fitText(ctx, tile.title, t.w - 2 * pad, t.h - 2 * pad, Math.max(big, minSize), minSize, 7, 700);
  drawLines(ctx, f.lines, t.x + pad, t.y + pad, f.size, p.ink, 700);
  texts?.push({ x: t.x + pad, y: t.y + pad, w: t.w - 2 * pad, h: f.lines.length * f.size * LEAD, ink: p.ink, bg: [p.bg, p.shape], size: f.size, lines: f.lines });
}

function caption(ctx, tile, t, u, minSize, texts, scale = 1, radius = 0) {
  const inset = Math.max(12 * u, Math.min(t.w, t.h) * 0.035, radius * 0.3 + 4 * u); // clear of a round corner
  const size0 = Math.max(minSize, Math.min(t.w * 0.075, t.h * 0.13, (u > 1.5 ? 46 : 62) * u) * scale);
  const padX = size0 * 0.5, padY = size0 * 0.34;
  const maxW = t.w - 2 * inset - 2 * padX;
  const f = fitText(ctx, tile.title, maxW, t.h * (scale > 1 ? 0.5 : 0.42), size0, minSize, 3);
  ctx.font = font(f.size);
  const w = Math.min(maxW, widest(ctx, f.lines)) + 2 * padX, h = f.lines.length * f.size * LEAD + 2 * padY;
  const x = t.x + inset, y = t.y + t.h - inset - h;
  box(ctx, x, y, w, h, 8 * u, PAPER);
  drawLines(ctx, f.lines, x + padX, y + padY, f.size, INK);
  texts?.push({ x, y, w, h, ink: INK, bg: [PAPER], size: f.size, lines: f.lines });
}

// One photo at a time in memory: twelve decoded photos are too much for a small phone.
// In a collage every tile is a paper print, hung a little crooked. The turn stays inside the tile's own place.
export const EDGE_MAX = 0.12; // a border never takes more of a small picture
// `frame`: the border chosen for a board a person made.
async function mosaic(ctx, tiles, rects, { dx, dy, u, radius, minSize, captions, texts, prints, frame, big = 1 }) {
  const edgeAll = frame ? Math.round(frame.edge * u) : prints ? Math.round(11 * u) : 0, paper = frame?.color || PAPER;
  if (frame) radius = frame.radius * u;
  minSize *= big;
  const order = tiles.map((_, i) => i).sort((a, b) => (rects[a].z ?? 0) - (rects[b].z ?? 0)); // what lies on top comes last
  for (const i of order) {
    const free = rects[i].r !== undefined;
    let t = { ...rects[i], x: rects[i].x + dx, y: rects[i].y + dy };
    const bmp = await openPhoto(tiles[i].photo);
    if (free) { ctx.save(); ctx.translate(t.x + t.w / 2, t.y + t.h / 2); ctx.rotate((t.r * Math.PI) / 180); ctx.translate(-t.x - t.w / 2, -t.y - t.h / 2); }
    ctx.save();
    if (free) { ctx.save(); ctx.shadowColor = 'rgb(20 5 12 / .45)'; ctx.shadowBlur = 16 * u; ctx.shadowOffsetY = 5 * u; box(ctx, t.x, t.y, t.w, t.h, radius, paper); ctx.restore(); }
    if (prints && !free) {
      const turn = [-0.014, 0.012, 0.016, -0.011][i % 4], sw = Math.abs(turn) * t.h / 2, sh = Math.abs(turn) * t.w / 2;
      t = { x: t.x + sw, y: t.y + sh, w: t.w - 2 * sw, h: t.h - 2 * sh };
      if (bmp || frame?.all) { ctx.translate(t.x + t.w / 2, t.y + t.h / 2); ctx.rotate(turn); ctx.translate(-t.x - t.w / 2, -t.y - t.h / 2); }
    }
    const edge = Math.min(edgeAll, Math.min(t.w, t.h) * EDGE_MAX);
    let inner = radius;
    if (edge && (bmp || frame?.all)) {
      box(ctx, t.x, t.y, t.w, t.h, radius, paper);
      t = { x: t.x + edge, y: t.y + edge, w: t.w - 2 * edge, h: t.h - 2 * edge }; inner = frame ? Math.max(0, radius - edge) : radius / 2;
    }
    ctx.beginPath(); ctx.roundRect(t.x, t.y, t.w, t.h, inner); ctx.clip();
    if (bmp) { cover(ctx, bmp, t); bmp.close(); } else poster(ctx, tiles[i], t, u, minSize, texts, big);
    ctx.restore();
    if (bmp && captions && tiles[i].first) caption(ctx, tiles[i], t, u, minSize, texts, big, inner);
    if (free) ctx.restore();
  }
}

const toPng = (canvas) => new Promise((res, rej) =>
  canvas.toBlob((b) => (b ? res(b) : rej(Object.assign(new Error('render'), { code: 'render' }))), 'image/png'));

function canvasOf(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.round(w); c.height = Math.round(h);
  const ctx = c.getContext('2d', { alpha: false });
  ctx.imageSmoothingQuality = 'high';
  return [c, ctx];
}

async function ground(ctx, { bg, photo }, w, h, sunY) {
  const bmp = await openPhoto(photo);
  drawGround(ctx, bg, w, h, { bmp, sunY });
  bmp?.close();
}

async function wallpaper({ goals, getPhoto, layout, big, width, height, texts, whole, made }) {
  const size = phoneSize();
  const W = Math.round(width || size.width), H = Math.round(height || size.height);
  const [c, ctx] = canvasOf(W, H);
  const u = Math.min(W / 1080, H / 1700);
  const tiles = made ? made.tiles : await boardTiles(goals, getPhoto, whole ? { max: WALL_MAX } : { layout, big });
  if (made) whole = true;
  const space = roomOf(made?.ground.bg), side = Math.round(space.side * u), gap = Math.round(space.gap * u);
  const top = Math.round(H * 0.235), bottom = Math.round(H * 0.06); // clock above, gesture bar below
  // By default a quiet sun rises behind the board; close enough in tone to keep the clock easy to read.
  await ground(ctx, made?.ground || { bg: DEFAULT }, W, H, top + 40 * u);
  const rects = made ? made.place(W - 2 * side, H - top - bottom, gap) : whole ? wallTiles(tiles.length, layout, W - 2 * side, H - top - bottom, gap, tiles.length > 15 ? 4 : tiles.length > 6 ? 3 : 2) : layoutTiles(tiles.length, layout, W - 2 * side, H - top - bottom, gap, tiles.map((t) => t.weight));
  await mosaic(ctx, tiles, rects, { dx: side, dy: top, u, radius: 18 * u, minSize: (tiles.length > 15 ? 23 : tiles.length > 8 && whole ? 30 : 36) * u, captions: true, texts, prints: layout === 'collage', frame: made?.look, big: made?.look.text });
  return toPng(c);
}

/* ---------- A4 ---------- */

const A4 = { w: 2480, h: 3508, m: 100 };
const pad2 = (n) => String(n).padStart(2, '0');

function monthOf(month) { // 'YYYY-MM…', a ready title, a Date, or nothing for this month
  const now = new Date();
  let y = now.getFullYear(), m = now.getMonth(), title = '';
  const iso = /^(\d{4})-(\d{2})/.exec(month || '');
  if (iso) { y = +iso[1]; m = +iso[2] - 1; }
  else if (month instanceof Date) { y = month.getFullYear(); m = month.getMonth(); }
  else if (month) title = String(month);
  title ||= new Intl.DateTimeFormat(document.documentElement.lang || 'en', { month: 'long', year: 'numeric' }).format(new Date(y, m, 1));
  return { title: title.charAt(0).toUpperCase() + title.slice(1), key: `${y}-${pad2(m + 1)}`, days: new Date(y, m + 1, 0).getDate() };
}

function tick(ctx, x, y, s, done) {
  ctx.lineWidth = Math.max(4, s * 0.09);
  ctx.strokeStyle = PLUM; ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.roundRect(x, y, s, s, s * 0.18);
  if (done) { ctx.fillStyle = PLUM; ctx.fill(); }
  ctx.stroke();
  if (done) {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = s * 0.13; ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x + s * 0.25, y + s * 0.53); ctx.lineTo(x + s * 0.43, y + s * 0.7); ctx.lineTo(x + s * 0.76, y + s * 0.3); ctx.stroke();
  }
}

// Measures a goal's block, and draws it when `draw` is set. Returns its height.
function goalBlock(ctx, g, x, y, w, z, month, maxSteps, draw, texts) {
  const head = 54 * z, body = 42 * z, y0 = y;
  ctx.font = font(head, 700);
  const title = even(ctx, g.title, w, wrapText(ctx, g.title, w, 2));
  if (draw) {
    drawLines(ctx, title, x, y, head, PLUM, 700);
    texts?.push({ x, y, w, h: title.length * head * LEAD, ink: PLUM, bg: ['#ffffff'], size: head, lines: title });
  }
  y += title.length * head * LEAD + 20 * z;
  if (g.repeat) {
    const { times, per } = g.repeat;
    const want = Math.min(31, Math.max(1, Math.round(per === 'day' ? times * month.days : per === 'week' ? (times * month.days) / 7 : times)));
    const done = (g.log || []).filter((d) => d.startsWith(month.key)).length;
    const s = 48 * z, step = s + 14 * z, perRow = Math.max(1, Math.floor((w + 14 * z) / step));
    for (let i = 0; i < want; i++) if (draw) tick(ctx, x + (i % perRow) * step, y + Math.floor(i / perRow) * step, s, i < done);
    y += Math.ceil(want / perRow) * step + 14 * z;
  }
  for (const s of (g.steps || []).filter((v) => !v.done).slice(0, maxSteps)) {
    const b = 42 * z, tx = x + b + 22 * z;
    ctx.font = font(body, 400);
    const lines = even(ctx, s.text, w - b - 22 * z, wrapText(ctx, s.text, w - b - 22 * z, 2));
    if (draw) {
      tick(ctx, x, y + (body * LEAD - b) / 2, b, false);
      drawLines(ctx, lines, tx, y, body, INK, 400);
      texts?.push({ x: tx, y, w: w - b - 22 * z, h: lines.length * body * LEAD, ink: INK, bg: ['#ffffff'], size: body, lines });
    }
    y += lines.length * body * LEAD + 16 * z;
  }
  return y - y0;
}

// Blocks in reading order, each in the shortest column so far.
function flow(ctx, goals, cols, z, maxSteps, month) {
  const gap = 90, w = (A4.w - 2 * A4.m - gap * (cols - 1)) / cols;
  const at = Array(cols).fill(0);
  const places = goals.map((g, i) => {
    const c = i < cols ? i : at.indexOf(Math.min(...at));
    const h = goalBlock(ctx, g, 0, 0, w, z, month, maxSteps, false);
    const p = { g, x: A4.m + c * (w + gap), y: at[c], w };
    at[c] += h + 48 * z;
    return p;
  });
  return { places, z, maxSteps, height: Math.max(0, ...at) - 48 * z };
}

function creditText(tiles) {
  const seen = new Set();
  for (const { photo } of tiles) {
    const c = photo?.credit;
    if (!c) continue;
    const who = c.author && c.author.length > 44 ? c.author.slice(0, 43).trimEnd() + '…' : c.author;
    seen.add([who, c.license && `(${c.license})`, c.source && `via ${c.source}`].filter(Boolean).join(' '));
  }
  return seen.size ? 'Photos: ' + [...seen].join('  ·  ') : '';
}

async function a4({ paper, goals, getPhoto, layout, big, month, width, texts, whole, made }) {
  const k = width ? width / A4.w : 1; // smaller for a preview
  const [c, ctx] = canvasOf(A4.w * k, A4.h * k);
  ctx.scale(c.width / A4.w, c.height / A4.h);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, A4.w, A4.h);
  const back = paper && made?.ground; // printed only when asked: it takes a lot of ink
  if (back) await ground(ctx, back, A4.w, A4.h, A4.h * 0.2);
  const list = goals.slice(0, whole ? WALL_MAX : MAX_TILES);
  const tiles = made ? made.tiles : await boardTiles(list, getPhoto, whole ? { max: WALL_MAX } : { layout, big });
  const mon = whole ? { title: month } : monthOf(month);
  const inner = A4.w - 2 * A4.m;

  const t = fitText(ctx, mon.title, inner, 190, 170, 90, 1, 800);
  if (back) { ctx.font = font(t.size, 800); box(ctx, A4.m, A4.m - t.size * 0.2, widest(ctx, t.lines) + 80, t.size * 1.25, 16, PAPER); }
  drawLines(ctx, t.lines, A4.m + (back ? 40 : 0), A4.m - t.size * 0.12, t.size, back ? '#c42a0c' : RED, 800);
  texts?.push({ x: A4.m, y: A4.m, w: inner, h: t.size, ink: RED, bg: ['#ffffff'], size: t.size, lines: t.lines });
  const top = A4.m + Math.round(t.size + 50);

  ctx.font = font(27, 400);
  const credit = wrapText(ctx, creditText(back && back.photo ? [...tiles, back] : tiles), inner - 40, 5);
  const creditTop = A4.h - A4.m - credit.length * 27 * LEAD;
  const end = creditTop - (credit.length ? 40 : 0);

  if (whole) { // only pictures and titles, over the whole page
    const under = made?.design?.template === 'free' ? 60 : 0;
    ctx.save(); if (under) { ctx.beginPath(); ctx.rect(0, top - 20, A4.w, A4.h); ctx.clip(); } // a large or turned picture never covers the title
    const rects = made ? made.place(inner, end - top - under, back && back.bg.airy ? 60 : 24) : wallTiles(tiles.length, layout, inner, end - top, 24, tiles.length > 15 ? 4 : tiles.length > 4 ? 3 : 2);
    await mosaic(ctx, tiles, rects, { dx: A4.m, dy: top + under, u: 2, radius: 20, minSize: 44, captions: true, texts, prints: layout === 'collage', frame: made?.look, big: made?.look.text });
    ctx.restore();
    if (back && credit.length) box(ctx, A4.m - 20, creditTop - 14, inner + 40, credit.length * 27 * LEAD + 28, 10, PAPER);
    drawLines(ctx, credit, A4.m, creditTop, 27, '#5a4650', 400);
    return toPng(c);
  }

  // The list takes what it needs; the photos get the rest, at least 45% of the page.
  const room = end - top - 70, minPhotos = A4.h * 0.45;
  const cols = list.length === 1 ? 1 : list.length === 2 || list.length === 4 ? 2 : 3;
  let plan = null;
  search: for (const maxSteps of list.length > 6 ? [2, 1, 0] : [7, 5, 4, 3, 2, 1, 0]) {
    for (const z of [1.25, 1.12, 1, 0.9]) {
      plan = flow(ctx, list, cols, z, maxSteps, mon);
      if (plan.height <= room - minPhotos) break search;
    }
  }
  const photoH = Math.round(Math.max(minPhotos, room - plan.height));
  const rects = layoutTiles(tiles.length, layout, inner, photoH, 24, tiles.map((t) => t.weight));
  await mosaic(ctx, tiles, rects, { dx: A4.m, dy: top, u: 2, radius: 20, minSize: 44, captions: list.length > 1, texts, prints: layout === 'collage' });
  for (const p of plan.places) goalBlock(ctx, p.g, p.x, top + photoH + 70 + p.y, p.w, plan.z, mon, plan.maxSteps, true, texts);
  drawLines(ctx, credit, A4.m, creditTop, 27, '#5a4650', 400);
  if (credit.length) texts?.push({ x: A4.m, y: creditTop, w: inner, h: credit.length * 27 * LEAD, ink: '#5a4650', bg: ['#ffffff'], size: 27, lines: credit });
  return toPng(c);
}

// `texts` (optional array) receives the place and colours of every text, for tests.
export async function renderBoard(kind, options) {
  await loadFont();
  return kind === 'a4' ? a4(options) : wallpaper(options);
}

export function phoneSize() {
  const { width: a, height: b } = window.screen, dpr = window.devicePixelRatio || 1;
  const w = Math.round(Math.min(a, b) * dpr), h = Math.round(Math.max(a, b) * dpr);
  const phone = Math.min(a, b) <= 540 && h / w >= 1.5;
  return phone ? { width: w, height: h } : { width: 1080, height: 2400 };
}
