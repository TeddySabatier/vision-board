// What is behind the pictures of a board: a colour, a pattern in a close tone, or a photo.
// One function draws it everywhere: on the screen, in the phone background and on the A4 page.
// None of these colours is the colour of a word tile (see POSTERS in board.js).
const TONES = { // ground, pattern, second pattern
  plum: ['#6d1233', '#7c1a3f', '#8a2249'], pink: ['#ffd3dd', '#ffc0ce', '#ffafc1'], cream: ['#fff1dc', '#fde3c0', '#f9d6a6'], white: ['#ffffff', '#f1eef0', '#e6e0e4'],
  sage: ['#d5e3d2', '#c3d6c0', '#b1c9ae'], sky: ['#d3e6f5', '#bfd9ee', '#abcce6'], lilac: ['#e6dcf7', '#d8caf1', '#cab9ea'], sand: ['#e0cdb2', '#d4bd9c', '#c8ae88'],
  night: ['#16213f', '#1f2c52', '#293866'], forest: ['#16352a', '#1e4436', '#275343'], ocean: ['#0d3f52', '#134d63', '#1a5b74'], coal: ['#232025', '#2f2b32', '#3b3640'],
};
export const GROUNDS = Object.keys(TONES);
export const PATTERNS = ['plain', 'sun', 'dots', 'stripes', 'waves', 'hills', 'leaves', 'confetti'];
export const DEFAULT = { color: 'plum', pattern: 'sun', soft: true, airy: false };
// Room around and between the pictures, for a board 1080 wide.
export const roomOf = (bg) => (bg?.airy ? { side: 64, gap: 44 } : { side: 36, gap: 18 });
export const toneOf = (c) => TONES[c] || TONES.plum;
const PAPERS = ['#ffb454', '#ff8a6b', '#7fc4bd', '#f3a6c0', '#b9a6ee'];

export function cleanGround(b) {
  if (!b || typeof b !== 'object') return null;
  const out = { color: GROUNDS.includes(b.color) ? b.color : 'plum', pattern: PATTERNS.includes(b.pattern) ? b.pattern : 'plain', soft: b.soft !== false, airy: b.airy !== false };
  if (typeof b.photo === 'string' && b.photo) out.photo = b.photo.slice(0, 64);
  return out;
}
export function randomGround(now, rnd = Math.random) {
  const one = (list, not) => { const l = list.filter((x) => x !== not); return l[Math.floor(rnd() * l.length)]; };
  return { color: one(GROUNDS, now?.color), pattern: one(PATTERNS.slice(1), now?.pattern), soft: now?.soft !== false, airy: now?.airy !== false };
}

// `bmp`: the photo, already opened. `sunY`: height of the middle of the sun.
export function drawGround(ctx, bg, w, h, { bmp = null, sunY = w * 0.3 } = {}) {
  const [base, tone, tone2] = toneOf(bg.color), u = w / 1080;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  if (bmp) photo(ctx, bmp, w, h, bg.soft); else DRAW[bg.pattern]?.(ctx, w, h, u, tone, tone2, sunY);
  ctx.restore();
}

function photo(ctx, bmp, w, h, soft) {
  const k = Math.max(w / bmp.width, h / bmp.height), sw = w / k, sh = h / k, from = [(bmp.width - sw) / 2, (bmp.height - sh) * 0.42, sw, sh];
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  if (!soft) return ctx.drawImage(bmp, ...from, 0, 0, w, h);
  // blurred by going through smaller and smaller pictures: works in every browser
  let last = bmp, rect = from;
  for (const side of [240, 96, 40]) {
    const c = document.createElement('canvas'); c.width = side; c.height = Math.max(1, Math.round(side * h / w));
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(last, ...rect, 0, 0, c.width, c.height);
    last = c; rect = [0, 0, c.width, c.height];
  }
  for (const side of [96, 240]) {
    const c = document.createElement('canvas'); c.width = side; c.height = Math.max(1, Math.round(side * h / w));
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(last, 0, 0, c.width, c.height); last = c;
  }
  ctx.drawImage(last, 0, 0, w, h);
  ctx.fillStyle = 'rgb(43 10 26 / .16)'; ctx.fillRect(0, 0, w, h);
}

const dot = (ctx, x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
const noise = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }; // always the same "random" places
const DRAW = {
  plain() {},
  sun(ctx, w, h, u, a, b, y) { ctx.fillStyle = a; dot(ctx, w / 2, y, w * 0.42); },
  dots(ctx, w, h, u, a, b) {
    const s = 72 * u; ctx.fillStyle = b;
    for (let j = 0; j * s < h + s; j++) for (let i = -1; i * s < w + s; i++) dot(ctx, (i + (j % 2) / 2) * s + s / 4, j * s + s / 4, 11 * u);
  },
  stripes(ctx, w, h, u, a) {
    const s = 96 * u; ctx.fillStyle = a;
    for (let x = -h; x < w + h; x += s) { ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + h, 0); ctx.lineTo(x + h + s / 2, 0); ctx.lineTo(x + s / 2, h); ctx.fill(); }
  },
  waves(ctx, w, h, u, a, b) {
    const s = 120 * u, d = 62 * u; ctx.strokeStyle = b; ctx.lineWidth = 9 * u; ctx.lineCap = 'round';
    for (let y = d / 2; y < h + d; y += d) { ctx.beginPath(); ctx.moveTo(-s, y); for (let x = -s; x < w + s; x += s) { ctx.quadraticCurveTo(x + s / 4, y - 30 * u, x + s / 2, y); ctx.quadraticCurveTo(x + s * 0.75, y + 30 * u, x + s, y); } ctx.stroke(); }
  },
  hills(ctx, w, h, u, a, b) {
    for (const [top, c, k] of [[0.1, a, 0], [0.45, b, 2.2], [0.8, a, 4]]) {
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, h);
      for (let i = 0; i <= 40; i++) ctx.lineTo(w * i / 40, h * top + w * (0.07 * Math.sin(i / 7 + k) + 0.035 * Math.sin(i / 3 + k * 2)));
      ctx.lineTo(w, h); ctx.fill();
    }
  },
  leaves(ctx, w, h, u, a, b) {
    const s = 150 * u; let n = 0;
    for (let j = 0; j * s < h + s; j++) for (let i = 0; i * s < w + s; i++, n++) {
      ctx.save(); ctx.translate((i + (j % 2) / 2) * s, (j + 0.4) * s); ctx.rotate(noise(n) * 6.3); ctx.scale(u, u); ctx.fillStyle = n % 2 ? a : b;
      ctx.beginPath(); ctx.moveTo(0, -46); ctx.quadraticCurveTo(38, -6, 0, 46); ctx.quadraticCurveTo(-38, -6, 0, -46); ctx.fill(); ctx.restore();
    }
  },
  confetti(ctx, w, h, u) {
    const s = 105 * u; let n = 0;
    for (let j = 0; j * s < h + s; j++) for (let i = 0; i * s < w + s; i++, n++) {
      ctx.save(); ctx.translate((i + noise(n)) * s, (j + noise(n + 900)) * s); ctx.rotate(noise(n + 500) * 6.3); ctx.scale(u, u); ctx.fillStyle = PAPERS[Math.floor(noise(n + 77) * 5)];
      if (n % 3) { ctx.beginPath(); ctx.roundRect(-15, -6, 30, 12, 3); ctx.fill(); } else dot(ctx, 0, 0, 10); ctx.restore();
    }
  },
};
