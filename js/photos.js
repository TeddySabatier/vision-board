// Photos: from the phone, from the web, or drawn here.

const MAX_SIDE = 1600;
const fail = (code, cause) => Object.assign(new Error(code, { cause }), { code });
const isAbort = (e) => e?.name === 'AbortError';

/* ---------- from a file ---------- */

const IMAGE_EXT = /\.(jpe?g|jfif|png|webp|gif|avif|bmp|heic|heif)$/i;

async function looksLikeImage(file) {
  const type = (file.type || '').toLowerCase();
  if (type === 'image/svg+xml') return false;
  if (type.startsWith('image/')) return true;
  if (type && type !== 'application/octet-stream') return false;
  if (IMAGE_EXT.test(file.name || '')) return true;
  // Some Android file pickers give neither a type nor a name: look at the first bytes.
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const s = String.fromCharCode(...b);
  return (b[0] === 0xff && b[1] === 0xd8) || s.startsWith('\x89PNG') || s.startsWith('GIF8') ||
    (s.startsWith('RIFF') && s.endsWith('WEBP')) || /^.{4}ftyp(avif|heic|heix|mif1)/s.test(s);
}

// <img> first: it applies EXIF orientation and lets the browser decode huge JPEGs at a reduced size.
async function decode(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    if (!img.naturalWidth) throw new Error('no size');
    return { src: img, w: img.naturalWidth, h: img.naturalHeight, free: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    return { src: bmp, w: bmp.width, h: bmp.height, free: () => bmp.close() };
  }
}

function toJpeg(canvas, quality = 0.86) {
  return new Promise((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(fail('decode'))), 'image/jpeg', quality));
}

export async function fromFile(file) {
  if (!(file instanceof Blob) || !file.size || !(await looksLikeImage(file))) throw fail('type');
  let pic;
  try { pic = await decode(file); } catch (e) { throw fail('decode', e); }
  try {
    const k = Math.min(1, MAX_SIDE / Math.max(pic.w, pic.h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(pic.w * k));
    c.height = Math.max(1, Math.round(pic.h * k));
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(pic.src, 0, 0, c.width, c.height);
    const out = { blob: await toJpeg(c), w: c.width, h: c.height, credit: null };
    c.width = c.height = 0; // gives the memory back at once on phones
    return out;
  } catch (e) {
    throw e.code === 'decode' ? e : fail('decode', e);
  } finally { pic.free(); }
}

/* ---------- search words ---------- */

const words = (s) => new Set(s.split(/\s+/).filter(Boolean));
// Never useful in a picture search. Compared without accents.
const STOP = words(`
a an the and or but of to in on at by for from with without into about as is are be been am was were will would can could
should i me my mine we us our you your he she his her it its this that these those some any all every each more most less
than then so do does did done doing get got getting make made making have has had want wants wanna need needs try trying
finally start starting stop finish complete keep become least once twice time times thing things stuff really new good better
best own day days daily week weeks weekly weekend month months monthly year years yearly today tomorrow morning evening
minute minutes min hour hours first one two three four five six seven eight nine ten twelve twenty thirty goal goals per up
out off not no lot lots others someone something
le la les l un une des du de d et ou mais a au aux en dans sur sous par pour avec sans vers chez ce cet cette ces ca c se s
je j tu il elle on nous vous ils elles me m te t mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs que qu qui
quoi ne n pas plus moins tres bien mieux etre suis est sont avoir ai as ont fait faire fais veux vouloir voudrais aimerais
dois devoir pouvoir peux aller vais commencer arreter finir terminer enfin reussir arriver essayer devenir continuer tout
toute tous toutes chaque fois jour jours semaine semaines mois an ans annee annees matin soir minute minutes heure heures
aujourd hui demain premier premiere nouveau nouvelle nouveaux nouvelles deux trois quatre cinq sept huit neuf dix douze
vingt trente chose choses truc objectif quelque quelques moi lui y
el los las una unos unas del al y o pero con sin por para mi mis tu sus su que se es ser estar hacer tener quiero ir muy mas
menos cada vez veces dia dias semana semanas mes meses ano anos hora horas empezar terminar dejar nuevo nueva primer primera
dos tres cuatro cinco seis siete ocho nueve diez todo todos todas
km kms k kg kgs kilo kilos g mg lb lbs pound pounds m cm mm mi mile miles metre metres meter meters h mn l litre litres ml
euro euros eur usd dollar dollars th st nd rd er eme`);
// Actions that say little when a better word is present ("call grandmother", "read books").
const WEAK = words(`
run running go going visit visiting see learn learning read reading call calling write writing buy buying build building
take taking find finding play playing practice practise improve save saving lose losing eat eating drink drinking cook cooking
watch spend join organize organise plan prepare launch create pass give meet talk speak speaking move book travel change master
courir visiter voir apprendre lire appeler telephoner ecrire acheter construire prendre trouver jouer pratiquer ameliorer
economiser epargner perdre manger boire cuisiner regarder passer rejoindre organiser preparer lancer creer donner rencontrer
parler demenager reserver voyager changer partir participer gagner obtenir rendre mettre maitriser utiliser
correr visitar ver aprender leer llamar escribir comprar construir tomar encontrar jugar practicar mejorar ahorrar perder comer
beber cocinar mirar pasar organizar preparar crear dar conocer hablar viajar cambiar`);

// Place names that start with a stopword.
const PLACE = /^(new (york|zealand|delhi|orleans|mexico|england|caledonia)|los angeles|las vegas|le havre|la rochelle|la reunion)\b/i;

const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function keywords(goal) {
  const title = String(goal?.title ?? goal ?? '').normalize('NFC').replace(/[’‘`´]/g, "'");
  const tokens = [];
  const place = title.split(/\s+/).map((_, i, all) => all.slice(i).join(' ')).map((s) => PLACE.exec(plain(s))?.[0]).find(Boolean);
  if (place) return place;
  for (const raw of title.split(/[^\p{L}\p{M}\p{N}'-]+/u)) {
    for (let t of raw.split("'")) { // l'anglais, mom's, aujourd'hui
      t = t.replace(/^-+|-+$/g, '');
      if (!t || /\p{N}/u.test(t) || STOP.has(plain(t))) continue;
      if (t.length < 2 && /^\p{Script=Latin}$/u.test(t)) continue;
      const low = t.toLowerCase();
      if (!tokens.includes(low)) tokens.push(low);
    }
  }
  const strong = tokens.filter((t) => !WEAK.has(plain(t)));
  const picked = (strong.length ? strong : tokens).slice(0, 3);
  // "Lose 10 kg" and "Save 5000" have no word that can be pictured.
  if (!strong.length && picked.length) {
    if (/^(lose|losing|perdre|perder)$/.test(plain(picked[0]))) return 'fitness';
    if (/^(save|saving|economiser|epargner|ahorrar)$/.test(plain(picked[0]))) return 'coins';
  }
  if (picked.length) return picked.join(' ');
  return title.replace(/[^\p{L}\p{M}\s'-]/gu, ' ').trim().split(/\s+/).filter(Boolean).slice(0, 3).join(' ').toLowerCase();
}

/* ---------- online search ---------- */

const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const OPENVERSE = 'https://api.openverse.org/v1/images/';
const PER_PAGE = 30;

const JUNK = `map maps karte carte mapa plan atlas flag drapeau logo logos icon icons emblem seal arms blason scan scans scanned
document documents manuscript newspaper journal page pages folio cover diagram chart graph graphique schema screenshot poster
affiche stamp timbre banknote certificate patent letter inscription text texte book-cover blueprint advertisement advert
catalogue catalog pamphlet brochure signature barcode infographic`.split(/\s+/);

function text(html, max = 120) {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(String(html), 'text/html');
  doc.querySelectorAll('script,style,template,noscript').forEach((n) => n.remove());
  const s = (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s;
}

function webUrl(u) {
  try {
    const url = new URL(u, 'https://commons.wikimedia.org');
    return u && /^https?:$/.test(url.protocol) ? url.href.replace(/^http:/, 'https:') : '';
  } catch { return ''; }
}

// fetch with a time limit that still tells "the user cancelled" from "it took too long".
async function get(url, { signal, ms }, read) {
  const ctl = new AbortController();
  const stop = () => ctl.abort(signal.reason);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  signal?.addEventListener('abort', stop, { once: true });
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'strict-origin-when-cross-origin' });
    if (r.status === 429) throw fail('limit');
    if (!r.ok) throw fail('blocked');
    return await read(r);
  } catch (e) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (e.code === 'limit' || e.code === 'blocked') throw e;
    throw fail(navigator.onLine === false ? 'offline' : 'blocked', e);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}

const nameWords = (s) => plain(s).split(/[^a-z0-9]+/);

function isJunk(title, categories, query) {
  const asked = new Set(nameWords(query));
  const has = (s) => { const w = new Set(nameWords(s)); return JUNK.some((j) => w.has(j) && !asked.has(j)); };
  if (has(title)) return true;
  return /\b(maps of|logos|scans|scanned|coats of arms|flags of|pdf files|diagrams|screenshots|manuscripts|newspapers)\b/i.test(categories || '') &&
    !/\b(map|logo|flag|diagram|newspaper)s?\b/i.test(query);
}

function commonsItem(page, query) {
  const ii = page.imageinfo?.[0];
  if (!ii?.thumburl || !/^image\/(jpeg|png|webp)$/.test(ii.mime)) return null;
  const { width: w, height: h } = ii;
  if (!(Math.min(w, h) >= 600) || Math.max(w, h) / Math.min(w, h) > 3) return null;
  const meta = ii.extmetadata || {};
  const title = page.title.replace(/^[^:]+:/, '').replace(/\.\w+$/, '').replace(/_/g, ' ');
  if (isJunk(title, meta.Categories?.value, query)) return null;
  const thumb = webUrl(ii.thumburl);
  const at = (n) => thumb.replace(/\/\d+px-(?=[^/]*$)/, `/${n}px-`);
  // Only widths the image servers keep ready; asking for more than the original gives an error.
  const full = [w > 1280 ? at(1280) : webUrl(ii.url), w > 960 ? at(960) : '', thumb];
  return {
    id: 'commons:' + page.pageid, thumb, full: [...new Set(full.filter(Boolean))], title: text(title, 100),
    credit: {
      author: text(meta.Artist?.value, 80) || 'Unknown author',
      license: text(meta.LicenseShortName?.value, 40),
      licenseUrl: webUrl(meta.LicenseUrl?.value),
      page: webUrl(ii.descriptionurl), source: 'Wikimedia Commons',
    },
  };
}

async function askCommons(q, page, signal, gsrsearch) {
  const p = new URLSearchParams({
    action: 'query', generator: 'search', gsrnamespace: '6', gsrsearch: `${gsrsearch || q} filetype:bitmap`,
    gsrlimit: PER_PAGE, gsroffset: (page - 1) * PER_PAGE, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata',
    iiurlwidth: '500', iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl|Categories',
    origin: '*', format: 'json', formatversion: '2',
  });
  const data = await get(`${COMMONS}?${p}`, { signal, ms: 12000 }, (r) => r.json());
  if (data.error) throw fail(/ratelimit|maxlag|toomany/i.test(data.error.code) ? 'limit' : 'blocked');
  const pages = [...(data.query?.pages || [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  return { items: pages.map((x) => commonsItem(x, q)).filter(Boolean), more: !!data.continue };
}

function licenseName(code, version) {
  const c = String(code || '').toLowerCase();
  if (c === 'pdm') return 'Public domain';
  if (c === 'cc0') return 'CC0';
  return c ? `CC ${c.toUpperCase()} ${version || ''}`.trim() : '';
}

async function askOpenverse(q, page, signal) {
  const p = new URLSearchParams({ q, page, page_size: '20', mature: 'false' });
  const data = await get(`${OPENVERSE}?${p}`, { signal, ms: 6000 }, (r) => r.json());
  const items = (data.results || []).map((r) => {
    const title = text(r.title, 100);
    if (!webUrl(r.url) || isJunk(title, '', q)) return null;
    if (/\bnd\b/.test(r.license || '')) return null; // "no derivatives": may not be cropped into a board
    if (r.width && r.height && Math.min(r.width, r.height) < 600) return null;
    const thumb = webUrl(r.thumbnail) || webUrl(r.url);
    return {
      id: 'openverse:' + r.id, thumb, full: [...new Set([webUrl(r.url), thumb])], title,
      credit: {
        author: text(r.creator, 80) || 'Unknown author', license: licenseName(r.license, r.license_version),
        licenseUrl: webUrl(r.license_url), page: webUrl(r.foreign_landing_url), source: 'Openverse',
      },
    };
  }).filter(Boolean);
  return { items, more: page < (data.page_count || 0) };
}

// The same Commons file often comes back from both sources.
const fileKey = (it) => {
  const m = /\/commons\/(?:thumb\/)?\w\/\w\w\/([^/?]+)/.exec(it.full[0]) || /\/wiki\/File:([^?]+)/.exec(it.credit.page);
  try { return m ? decodeURIComponent(m[1]).replace(/ /g, '_') : it.full[0]; } catch { return m[1]; }
};

function merge(a, b) { // two from Commons, one from Openverse
  const out = [], seen = new Set();
  const left = [...a], right = [...b];
  const push = (it) => { const k = it && fileKey(it); if (it && !seen.has(k)) { seen.add(k); out.push(it); } };
  while (left.length || right.length) { push(left.shift()); push(left.shift()); push(right.shift()); }
  return out;
}

export async function search(query, { page = 1, signal } = {}) {
  const q = (Array.isArray(query) ? query.join(' ') : String(query ?? '')).replace(/[^\p{L}\p{M}\p{N}' -]/gu, ' ')
    .replace(/(^|\s)-+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!q) throw fail('none');
  if (navigator.onLine === false) throw fail('offline');
  const ask = async (wide) => {
    const [c, o] = await Promise.allSettled([
      askCommons(q, page, signal, wide), wide ? { items: [], more: false } : askOpenverse(q, page, signal),
    ]);
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const items = merge(c.value?.items || [], o.value?.items || []);
    return { c, o, items, more: !!(c.value?.more || o.value?.more) };
  };
  let r = await ask();
  // Commons wants every word to match. Nothing found: accept any of them.
  const parts = q.split(' ').filter((w) => w.length > 2);
  if (!r.items.length && !r.more && page === 1 && parts.length > 1 && r.c.status === 'fulfilled') {
    const wide = await ask(parts.join(' OR '));
    if (wide.items.length) r = { ...wide, more: false };
  }
  if (r.items.length) return { items: r.items, more: r.more };
  if (r.c.status === 'rejected') {
    const codes = [r.c.reason.code, r.o.reason?.code];
    throw fail(codes.includes('offline') ? 'offline' : codes.includes('limit') ? 'limit' : 'blocked', r.c.reason);
  }
  if (page > 1 || r.more) return { items: [], more: r.more };
  throw fail('none');
}

export async function fetchPhoto(item, { signal } = {}) {
  let last;
  for (const url of item.full) {
    try {
      const blob = await get(url, { signal, ms: 25000 }, (r) => r.blob());
      const photo = await fromFile(blob);
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      return { ...photo, credit: item.credit ? { ...item.credit } : null };
    } catch (e) {
      if (isAbort(e)) throw e;
      last = e;
    }
  }
  throw fail('download', last);
}

/* ---------- drawn scenes ---------- */

export const SCENES = ['mountain', 'sea', 'window', 'garden', 'road', 'night'];

function hash(s) {
  let h = 2166136261;
  for (const ch of String(s)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}
function random(n) { // mulberry32
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// All scenes are drawn in a 1000 x 1000 space, flat colour only.
function pen(ctx) {
  const shape = (c, path) => { ctx.fillStyle = c; ctx.beginPath(); path(); ctx.fill(); };
  return {
    rect: (c, x, y, w, h, r = 0) => shape(c, () => ctx.roundRect(x, y, w, h, r)),
    dot: (c, x, y, r) => shape(c, () => ctx.arc(x, y, r, 0, 7)),
    oval: (c, x, y, rx, ry, a = 0) => shape(c, () => ctx.ellipse(x, y, rx, ry, a, 0, 7)),
    poly: (c, ...p) => shape(c, () => { for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); }),
    path: (c, d) => { ctx.fillStyle = c; ctx.fill(new Path2D(d)); },
    line: (c, width, d) => {
      ctx.strokeStyle = c; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = 'round'; ctx.stroke(new Path2D(d));
    },
  };
}

function pine(p, c, x, y, s) {
  p.rect(c, x - s * 0.05, y - s * 0.2, s * 0.1, s * 0.24);
  p.poly(c, x - s * 0.34, y - s * 0.12, x, y - s * 0.62, x + s * 0.34, y - s * 0.12);
  p.poly(c, x - s * 0.27, y - s * 0.42, x, y - s * 0.86, x + s * 0.27, y - s * 0.42);
  p.poly(c, x - s * 0.19, y - s * 0.7, x, y - s * 1.08, x + s * 0.19, y - s * 0.7);
}

const DRAW = {
  mountain(p, r) {
    const [sky, sun, far, mid, near] = [
      ['#ffd3dd', '#d9300f', '#f0a0b0', '#a83a5e', '#6d1233'],
      ['#ffe3c2', '#e8553a', '#f2b59a', '#3f7d80', '#1d4b55'],
      ['#cfe6e4', '#ffb454', '#93c2c4', '#a0456a', '#5a1535'],
    ][Math.floor(r() * 3)];
    const sx = r() < 0.5 ? 270 : 730;
    p.rect(sky, 0, 0, 1000, 1000);
    p.dot(sun, sx, 300, 112);
    p.path(far, 'M0 620 L150 470 L270 560 L420 400 L560 540 L720 430 L860 550 L1000 450 V1000 H0Z');
    const mx = 1000 - sx;
    p.path(mid, `M${mx - 430} 1000 L${mx} 270 L${mx + 430} 1000Z`);
    p.path('#fffafb', `M${mx} 270 L${mx + 100} 440 L${mx + 52} 412 L${mx + 18} 470 L${mx - 30} 418 L${mx - 62} 462 L${mx - 98} 437Z`);
    p.path(near, 'M0 760 C180 690 330 720 500 790 S830 850 1000 740 V1000 H0Z');
    p.path('#2b0a1a', 'M0 900 C260 850 420 900 620 915 S900 890 1000 860 V1000 H0Z');
    for (const [x, y, s] of [[90, 905, 210], [205, 895, 150], [800, 915, 170], [905, 895, 250]]) pine(p, '#2b0a1a', x + r() * 20 - 10, y, s);
  },
  sea(p, r) {
    const [sky, sun, sea, deep, glow] = [
      ['#ffc9b0', '#d9300f', '#1f6f78', '#14505c', '#ffc9b0'],
      ['#ffd3dd', '#ff7a52', '#6d1233', '#4b0c24', '#ffb199'],
      ['#ffe7b8', '#f0603c', '#2a6f97', '#1b4f73', '#ffe7b8'],
    ][Math.floor(r() * 3)];
    const sx = 400 + r() * 60;
    p.rect(sky, 0, 0, 1000, 1000);
    p.dot(sun, sx, 560, 190);
    for (const [x, y, w] of [[90, 210, 250], [150, 245, 300], [640, 140, 220], [600, 175, 190]]) p.rect('#fffafb', x, y, w, 35, 18);
    p.rect(sea, 0, 560, 1000, 440);
    [[330, 590], [270, 634], [210, 678], [140, 722], [84, 766]].forEach(([w, y], i) =>
      p.rect(glow, sx - w / 2 + (i % 2 ? 22 : -18), y, w, 17, 9));
    p.path(deep, 'M0 830 q62 -46 125 0 t125 0 t125 0 t125 0 t125 0 t125 0 t125 0 t125 0 V1000 H0Z');
    const bx = 735, by = 690;
    p.path('#fffafb', `M${bx + 5} ${by - 265} V${by - 28} H${bx - 128}Z`);
    p.path('#ffd3dd', `M${bx + 12} ${by - 215} V${by - 28} H${bx + 108}Z`);
    p.rect('#2b0a1a', bx + 4, by - 285, 9, 290, 4);
    p.path('#2b0a1a', `M${bx - 145} ${by - 8} H${bx + 140} L${bx + 92} ${by + 58} H${bx - 98}Z`);
  },
  window(p, r) {
    const [wall, sky, back, front, lamp] = [
      ['#f3a3b3', '#3a1a4a', '#6b3b78', '#1f0d2e', '#ffc766'],
      ['#d9300f', '#ffd9b0', '#e79b86', '#7b2444', '#fff1c9'],
      ['#e9c7a2', '#1f4f63', '#3c7f8c', '#0f2b3a', '#ffcf70'],
    ][Math.floor(r() * 3)];
    const frame = '#fffafb';
    p.rect(wall, 0, 0, 1000, 1000);
    p.rect(frame, 170, 90, 660, 720, 10);
    p.rect(sky, 200, 120, 600, 660);
    p.dot(lamp, 660, 235, 58);
    let x = 200;
    while (x < 800) { const w = Math.min(70 + r() * 60, 800 - x), h = 230 + r() * 190; p.rect(back, x, 780 - h, w + 1, h); x += w; }
    x = 200;
    while (x < 800) {
      let w = 105 + r() * 55; if (800 - x - w < 70) w = 800 - x;
      const h = 130 + r() * 210, top = 780 - h;
      p.rect(front, x, top, w + 1, h);
      const n = Math.floor((w - 20) / 30), off = (w - n * 30 + 14) / 2;
      for (let i = 0; i < n; i++) for (let yy = top + 24; yy < 750; yy += 42) if (r() < 0.55) p.rect(lamp, x + off + i * 30, yy, 16, 22, 2);
      x += w;
    }
    p.rect(frame, 488, 110, 24, 680); p.rect(frame, 190, 415, 620, 20);
    p.rect('#2b0a1a', 120, 800, 760, 34, 6);
    // plant and books on the sill
    for (const a of [-1.0, -0.5, 0, 0.5, 1.0]) {
      p.oval(a % 1 ? '#2f7d5b' : '#1f5e48', 265 + Math.sin(a) * 78, 648 - Math.cos(a) * 62, 27, 88, a);
    }
    p.path('#d9300f' === wall ? '#6d1233' : '#d9300f', 'M195 690 H335 L315 802 H215Z');
    p.rect('#6d1233', 610, 766, 190, 34, 4); p.rect('#ffb454', 628, 734, 160, 32, 4); p.rect('#1f6f78', 618, 704, 176, 30, 4);
  },
  garden(p, r) {
    const [sky, hill, lawn, sun] = [
      ['#ffe9d6', '#8fbf8f', '#2f7d5b', '#ffb454'],
      ['#ffd3dd', '#7fb59a', '#1f6650', '#fffafb'],
      ['#cfe9ef', '#a5c97c', '#3b8255', '#ffb454'],
    ][Math.floor(r() * 3)];
    p.rect(sky, 0, 0, 1000, 1000);
    p.dot(sun, 765, 225, 95);
    p.path(hill, 'M0 560 C200 430 420 450 600 540 S880 560 1000 480 V1000 H0Z');
    p.path(lawn, 'M0 700 C250 630 480 660 700 690 S930 690 1000 650 V1000 H0Z');
    // small house
    p.rect('#fffafb', 205, 405, 150, 125); p.poly('#d9300f', 180, 410, 280, 318, 380, 410);
    p.rect('#6d1233', 262, 455, 38, 75);
    const petals = ['#d9300f', '#fffafb', '#ff8fa6', '#ffb454', '#a3204f'];
    const start = Math.floor(r() * 5);
    [[80, 690, .8], [205, 615, 1], [345, 700, .85], [480, 580, 1.15], [630, 680, .9], [765, 595, 1.1], [915, 685, .9]].forEach(([x, y, s], i) => {
      y += r() * 30;
      const c = petals[(i + start) % 5];
      p.line('#14463a', 13 * s, `M${x} ${y} C${x + 12} ${y + 130} ${x - 10} ${y + 220} ${x} 1010`);
      p.oval('#14463a', x + 44 * s, y + 215 * s, 20 * s, 66 * s, 0.75);
      p.oval('#14463a', x - 44 * s, y + 255 * s, 20 * s, 66 * s, -0.75);
      if (i % 2) { // daisy
        for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; p.oval(c, x + Math.sin(a) * 52 * s, y - Math.cos(a) * 52 * s, 23 * s, 44 * s, a); }
        p.dot(c === '#ffb454' ? '#6d1233' : '#ffb454', x, y, 27 * s);
      } else { // tulip
        const t = (dx, dy) => `${x + dx * s} ${y + dy * s}`;
        p.path(c, `M${t(-58, -62)} L${t(-26, -28)} L${t(0, -78)} L${t(26, -28)} L${t(58, -62)} C${t(70, 20)} ${t(36, 58)} ${t(0, 58)} C${t(-36, 58)} ${t(-70, 20)} ${t(-58, -62)}Z`);
      }
    });
  },
  road(p, r) {
    const [sky, sun, far, land, side] = [
      ['#ffd3dd', '#fffafb', '#c65a78', '#e8734f', '#c94d2c'],
      ['#ffdfa8', '#d9300f', '#d98a5f', '#5d9c86', '#3c7a69'],
      ['#bfe3e6', '#fffafb', '#5b93a0', '#f0b860', '#d99a3d'],
    ][Math.floor(r() * 3)];
    p.rect(sky, 0, 0, 1000, 1000);
    p.dot(sun, 560, 380, 125);
    p.path(far, 'M0 500 L120 380 H260 L330 470 L440 410 L560 500 L690 350 H850 L1000 480 V620 H0Z');
    p.rect(land, 0, 500, 1000, 500);
    p.path(side, 'M0 640 C190 590 300 600 400 660 C300 740 120 800 0 800Z M1000 590 C880 560 770 570 690 620 C790 700 900 740 1000 745Z');
    // one S-bend, wide in front and narrow at the horizon
    p.path('#3a1626', 'M553 500 C640 540 690 575 560 625 C380 690 190 770 230 1000 H790 C700 820 720 735 790 655 C850 580 700 530 567 500Z');
    p.line('#fffafb', 5, 'M572 512 C598 522 622 532 640 542');
    p.line('#fffafb', 8, 'M690 575 C700 592 690 610 672 628');
    p.line('#fffafb', 12, 'M622 668 C590 690 560 712 538 738');
    p.line('#fffafb', 18, 'M508 790 C498 818 493 850 494 882');
    p.line('#fffafb', 22, 'M500 950 L505 1000');
    const tree = (x, y, s) => { p.rect('#2b0a1a', x - 6 * s, y - 80 * s, 12 * s, 80 * s); p.oval('#1f5e48', x, y - 135 * s, 48 * s, 82 * s); };
    tree(120, 680, 1.35); tree(238, 622, .85); tree(905, 720, 1.5); tree(372, 560, .5); tree(835, 560, .55);
  },
  night(p, r) {
    const [sky, far, near, ground, tent] = [
      ['#2d1442', '#4b2460', '#36174c', '#1b0a28', '#d9300f'],
      ['#123549', '#1f5468', '#174255', '#0a202e', '#ff8a6b'],
      ['#4b0c2a', '#7a2048', '#5f1438', '#2b0a1a', '#ffb454'],
    ][Math.floor(r() * 3)];
    p.rect(sky, 0, 0, 1000, 1000);
    for (let i = 0; i < 70; i++) p.dot('#ffe9ee', r() * 1000, r() * 560, 1.8 + r() * r() * 5);
    for (const [x, y, s] of [[180, 190, 24], [470, 120, 18], [850, 380, 20]]) {
      p.path('#fff1c9', `M${x} ${y - s} Q${x} ${y} ${x + s} ${y} Q${x} ${y} ${x} ${y + s} Q${x} ${y} ${x - s} ${y} Q${x} ${y} ${x} ${y - s}Z`);
    }
    p.dot('#ffe2a3', 715, 235, 98); p.dot(sky, 762, 205, 86);
    p.path(far, 'M0 640 L170 470 L300 590 L470 420 L640 600 L800 480 L1000 650 V1000 H0Z');
    p.path(near, 'M0 740 C200 640 380 680 560 720 S860 700 1000 660 V1000 H0Z');
    p.path(ground, 'M0 845 C250 800 600 820 1000 850 V1000 H0Z');
    p.poly(tent, 270, 870, 470, 610, 670, 870);
    p.poly('#fff1c9', 405, 870, 470, 690, 535, 870);
    p.line('#fffafb', 7, 'M456 590 L470 612 L484 590');
    for (const [x, y, s] of [[75, 880, 270], [185, 870, 180], [800, 880, 220], [915, 890, 320]]) pine(p, ground, x, y, s);
  },
};

export async function drawnScene(seed) {
  const h = hash(seed ?? '');
  const named = String(seed ?? '').split(':')[0];
  const key = SCENES.includes(named) ? named : SCENES[h % SCENES.length];
  const size = 1400;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.scale(size / 1000, size / 1000);
  DRAW[key](pen(ctx), random(h));
  return { blob: await toJpeg(c, 0.92), w: size, h: size, credit: null };
}
