// All app data: goals in memory (mirrored to IndexedDB), photos and settings read on demand.
// Every change goes through commit(): written in one transaction first, shown only once it is saved.
import { cleanDesign } from './maker.js';

const DB = 'vision-board', STORES = ['goals', 'photos', 'meta'];
const MAX_NOW = 3, DAY = 864e5;
export const KEEP_DAYS = 30; // a deleted goal can come back for this long

let db = null, memory = null, ready = null, queue = Promise.resolve();
let cache = new Map(), fakeToday = null, lastStamp = 0, channel = null;
const listeners = new Set();

const fail = (code, cause) => Object.assign(new Error(code, { cause }), { code });
const copy = (x) => structuredClone(x);
const obj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const str = (x, max = 2000) => (typeof x === 'string' ? x.slice(0, max) : '');

// ---------- dates (always local days, 'YYYY-MM-DD') ----------
const pad = (n) => String(n).padStart(2, '0');
const localDay = (d) => `${String(d.getFullYear()).padStart(4, '0')}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayNumber = (s) => Date.parse(s + 'T00:00:00Z') / DAY; // whole days, free of clock changes
const fromDayNumber = (n) => new Date(n * DAY).toISOString().slice(0, 10); // UTC in, UTC out
export function isDate(s) {
  return typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s)
    && !Number.isNaN(dayNumber(s)) && fromDayNumber(dayNumber(s)) === s;
}
function addMonths(s, n) {
  const [y, m, d] = s.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0));
  return `${last.getUTCFullYear()}-${pad(last.getUTCMonth() + 1)}-${pad(Math.min(d, last.getUTCDate()))}`;
}
export function setToday(s) { fakeToday = s || null; }
export function today() { return fakeToday || localDay(new Date()); }

// ---------- clean shapes ----------
function newId() {
  return [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function stamp() { // strictly increasing, so goals added together keep their order
  lastStamp = Math.max(Date.now(), lastStamp + 1);
  return new Date(lastStamp).toISOString();
}
function cleanRepeat(r) {
  if (!obj(r) || !['day', 'week', 'month'].includes(r.per)) return null;
  const times = Math.round(Number(r.times));
  if (!(times >= 1)) return null;
  const months = [1, 3, 6].includes(r.months) ? r.months : isDate(r.until) ? null : 1; // a chosen length: counted from the start day
  return { times: Math.min(times, 31), per: r.per, until: isDate(r.until) ? r.until : addMonths(today(), months), ...(months && { months }) };
}
// The board a person makes is kept beside the goals, never shown as one. It owns the pictures that belong to no goal.
export const BOARD = 'board';
function cleanBoard(g) {
  return { id: BOARD, title: BOARD, status: BOARD, steps: [], log: [], repeat: null, createdAt: '', design: cleanDesign(g.design),
    photos: [...new Set((Array.isArray(g.photos) ? g.photos : []).filter((p) => typeof p === 'string'))] };
}
function cleanGoal(g) {
  if (g.id === BOARD) return cleanBoard(g);
  const title = str(g.title, 300).trim();
  if (!title) throw fail('title');
  const date = (x) => (isDate(x) ? x : null);
  return {
    id: g.id || newId(), title, note: str(g.note),
    difficulty: ['easy', 'medium', 'hard'].includes(g.difficulty) ? g.difficulty : 'medium',
    status: ['later', 'now', 'done'].includes(g.status) ? g.status : 'later',
    createdAt: typeof g.createdAt === 'string' && !Number.isNaN(Date.parse(g.createdAt)) ? g.createdAt : stamp(),
    startedAt: date(g.startedAt), deadline: date(g.deadline), doneAt: date(g.doneAt),
    vision: str(g.vision), start: str(g.start), repeat: cleanRepeat(g.repeat),
    steps: (Array.isArray(g.steps) ? g.steps : [])
      .map((s) => (typeof s === 'string' ? { text: s } : s))
      .filter((s) => obj(s) && str(s.text).trim())
      .map((s) => ({ id: str(s.id, 64) || newId(), text: str(s.text).trim(), done: s.done === true })),
    log: (Array.isArray(g.log) ? g.log : []).filter(isDate),
    photos: [...new Set((Array.isArray(g.photos) ? g.photos : []).filter((p) => typeof p === 'string'))],
    aiNote: str(g.aiNote), aiQuestion: str(g.aiQuestion),
    ...(isDate(g.deletedOn) && { deletedOn: g.deletedOn }), // waiting to be removed for good
  };
}
function cleanPhoto(p) {
  const link = (u) => (/^https?:\/\//i.test(u) ? str(u) : ''); // never keep a javascript: link
  const c = p.credit;
  return {
    id: p.id || newId(), blob: p.blob, w: Number(p.w) || 0, h: Number(p.h) || 0,
    credit: obj(c) ? {
      author: str(c.author), license: str(c.license), licenseUrl: link(c.licenseUrl),
      page: link(c.page), source: str(c.source),
    } : null,
  };
}

// ---------- storage ----------
function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('goals', { keyPath: 'id' });
      req.result.createObjectStore('photos', { keyPath: 'id' });
      req.result.createObjectStore('meta');
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const opened = req.result;
      opened.onclose = () => { if (db === opened) db = null; }; // closed by the browser: reopened at next use
      opened.onversionchange = () => { opened.close(); if (db === opened) db = null; };
      resolve(opened);
    };
  });
}
// ops: ['put', store, value, key?] | ['delete', store, key] | ['clear', store]. All of them or none.
async function write(ops) {
  if (memory) {
    for (const [op, store, a, key] of ops) {
      if (op === 'put') memory[store].set(key ?? a.id, a);
      else if (op === 'delete') memory[store].delete(a);
      else memory[store].clear();
    }
    return;
  }
  try {
    db ??= await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORES, 'readwrite', { durability: 'strict' });
      tx.oncomplete = resolve;
      tx.onabort = tx.onerror = () => reject(tx.error);
      try {
        for (const [op, store, ...args] of ops) tx.objectStore(store)[op](...args);
      } catch (e) { tx.abort(); reject(e); }
    });
  } catch (e) { throw fail('storage', e); }
}
async function read(store, method, key) {
  if (memory) return method === 'get' ? memory[store].get(key) : [...memory[store].values()];
  try {
    db ??= await openDb();
    return await new Promise((resolve, reject) => {
      const s = db.transaction(store).objectStore(store);
      const req = method === 'get' ? s.get(key) : s.getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } catch (e) { throw fail('storage', e); }
}
async function loadGoals() {
  const next = new Map();
  for (const g of await read('goals', 'getAll')) {
    try { next.set(g.id, cleanGoal(g)); } catch { /* unreadable record: leave it stored, don't show it */ }
  }
  cache = next;
}
// Deleted goals leave for good, with their photos, once their time is over.
async function clearOld() {
  const old = [...cache.values()].filter((g) => g.deletedOn && dayNumber(today()) - dayNumber(g.deletedOn) > KEEP_DAYS).map((g) => g.id);
  if (old.length) await commit({ del: old });
}
function emit() {
  for (const fn of [...listeners]) { try { fn(); } catch (e) { console.error(e); } }
}
function changed() {
  emit();
  try { channel?.postMessage('changed'); } catch { /* only used to refresh other tabs */ }
}
// One change at a time, so two quick taps never work on the same old state.
function locked(fn) {
  const run = queue.then(init).then(fn);
  queue = run.catch(() => {});
  return run;
}

export function init() {
  return (ready ??= (async () => {
    try {
      db = await openDb();
      await loadGoals();
      await clearOld().catch(() => {});
      try {
        channel = new BroadcastChannel(DB);
        channel.onmessage = () => locked(loadGoals).then(emit, () => {});
      } catch { /* not available */ }
      try { navigator.storage?.persist?.()?.catch?.(() => {}); } catch { /* not allowed here */ }
    } catch {
      db = null;
      memory = { goals: new Map(), photos: new Map(), meta: new Map() };
    }
  })());
}
export const isPersistent = () => !!ready && !memory;
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

// Saves goals, and deletes photos that no goal uses any more, in one transaction.
async function commit({ put = [], del = [], photos = [] }) {
  const next = new Map(cache), touched = new Set();
  for (const id of [...del, ...put.map((g) => g.id)]) cache.get(id)?.photos.forEach((p) => touched.add(p));
  del.forEach((id) => next.delete(id));
  put.forEach((g) => next.set(g.id, g));
  const now = (m) => [...m.values()].filter((g) => g.status === 'now' && !g.deletedOn).length;
  if (now(next) > MAX_NOW && now(next) > now(cache)) throw fail('full');
  const used = new Set([...next.values()].flatMap((g) => g.photos));
  await write([
    ...photos.map((p) => ['put', 'photos', p]),
    ...del.map((id) => ['delete', 'goals', id]),
    ...put.map((g) => ['put', 'goals', g]),
    ...[...touched].filter((p) => !used.has(p)).map((p) => ['delete', 'photos', p]),
  ]);
  cache = next;
  changed();
}
function need(id) {
  const g = cache.get(id);
  if (!g || g.deletedOn) throw fail('missing');
  return copy(g);
}
// fn receives a copy of the goal and returns the fields to change
const change = (id, fn) => locked(async () => {
  const g = need(id);
  const next = cleanGoal({ ...g, ...fn(g), id });
  await commit({ put: [next] });
  return copy(next);
});

// ---------- goals ----------
const by = (...keys) => (a, b) => {
  for (const [key, dir] of keys) {
    const x = a[key] || '', y = b[key] || '';
    if (x !== y) return x < y ? -dir : dir;
  }
  return 0;
};
const ORDER = {
  now: by(['startedAt', 1], ['createdAt', 1]),
  later: by(['createdAt', -1]),
  done: by(['doneAt', -1], ['createdAt', -1]),
};
export function goals(status) {
  return (status ? [status] : ['now', 'later', 'done']).flatMap((s) =>
    [...cache.values()].filter((g) => g.status === s && !g.deletedOn).sort(ORDER[s]).map(copy));
}
export function goal(id) { const g = cache.get(id); return g && !g.deletedOn ? copy(g) : null; }

export const addGoal = (partial) => locked(async () => {
  const g = cleanGoal({ ...partial, id: null, createdAt: null });
  if (g.status === 'now') g.startedAt ??= today();
  if (g.status === 'done') g.doneAt ??= today();
  await commit({ put: [g] });
  return copy(g);
});
export const updateGoal = (id, patch) => change(id, () =>
  Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)));

// A deleted goal is only hidden, with its photos, and can come back for KEEP_DAYS days.
export const removeGoal = (id) => locked(async () => {
  const g = need(id);
  await commit({ put: [{ ...g, deletedOn: today() }] });
  return () => restoreGoal(id).catch((e) => { if (e.code !== 'missing') throw e; });
});
export function deletedGoals() {
  return [...cache.values()].filter((g) => g.deletedOn)
    .sort(by(['deletedOn', -1], ['createdAt', -1])).map(copy);
}
// If three other goals are going by now, it comes back to the list instead.
export const restoreGoal = (id) => locked(async () => {
  const g = cache.get(id);
  if (!g) throw fail('missing');
  if (!g.deletedOn) return copy(g);
  const { deletedOn, ...rest } = copy(g);
  const back = g.status === 'now' && !hasRoom() ? { ...rest, status: 'later', startedAt: null } : rest;
  await commit({ put: [back] });
  return copy(back);
});
// Takes back a finish or the end of a period: the goal exactly as it was, without the copy made meanwhile.
export const putBack = (before, extraId = null) => locked(async () => {
  const old = cleanGoal(before), now = cache.get(old.id);
  const full = old.status === 'now' && now?.status !== 'now' && !hasRoom();
  const next = full ? { ...old, status: 'later', startedAt: null } : old;
  await commit({ put: [next], del: extraId && extraId !== old.id && cache.has(extraId) ? [extraId] : [] });
  return copy(next);
});

export const startGoal = (id, { deadline, repeat } = {}) => change(id, (g) => {
  const next = {
    status: 'now', doneAt: null, startedAt: g.status === 'now' ? g.startedAt : today(),
    deadline: deadline === undefined ? g.deadline : deadline,
    repeat: repeat === undefined ? g.repeat : repeat,
  };
  // an old end date would be over at once: run for a month from today instead
  if (repeat === undefined && g.status !== 'now' && next.repeat?.months) next.repeat.until = addMonths(today(), next.repeat.months);
  else if (repeat === undefined && next.repeat?.until < today()) next.repeat.until = addMonths(today(), 1);
  return next;
});
export const backToList = (id) => change(id, (g) => ({
  status: 'later', startedAt: null, doneAt: null, deadline: g.deadline < today() ? null : g.deadline,
}));
export const reopenGoal = backToList;
const hasRoom = () => goals('now').length < MAX_NOW;
export const finishGoal = (id, doneAt) => change(id, () => ({
  status: 'done', doneAt: isDate(doneAt) && doneAt <= today() ? doneAt : today(),
}));
export const toggleStep = (id, stepId) => change(id, (g) => ({
  steps: g.steps.map((s) => (s.id === stepId ? { ...s, done: !s.done } : s)),
}));

// ---------- repeating ----------
export const logOnce = (id) => change(id, (g) => ({ log: [...g.log, today()] }));
export const unlogLast = (id) => change(id, (g) => ({ log: g.log.slice(0, -1) }));

// Partial periods round down: the target is never higher than what the time allows.
export function expectedCount(g) {
  if (!g.repeat) return 1;
  const { times, per, until } = g.repeat, start = g.startedAt || today();
  const end = dayNumber(until) + 1, days = end - dayNumber(start); // both ends count
  if (days <= 0) return 1;
  let periods = days;
  if (per === 'week') periods = days / 7;
  if (per === 'month') {
    let m = 0;
    while (dayNumber(addMonths(start, m + 1)) <= end) m++;
    const from = dayNumber(addMonths(start, m));
    periods = m + (end - from) / (dayNumber(addMonths(start, m + 1)) - from);
  }
  return Math.max(1, Math.floor(times * periods + 1e-9));
}
export function progress(g) {
  if (g.status === 'done') return 1;
  const steps = g.steps.length ? g.steps.filter((s) => s.done).length / g.steps.length : null;
  const log = g.repeat ? Math.min(1, g.log.length / expectedCount(g)) : null;
  if (steps !== null && log !== null) return (steps + log) / 2;
  return steps ?? log ?? 0;
}
// count: all taps so far. countThisPeriod: taps in today's day, week (from Monday) or month. times: the target.
export function periodLabelData(g) {
  const per = g.repeat?.per ?? null, t = today();
  const weekOf = (d) => Math.floor((dayNumber(d) + 3) / 7); // day 0 was a Thursday
  const same = {
    day: (d) => d === t, week: (d) => weekOf(d) === weekOf(t), month: (d) => d.slice(0, 7) === t.slice(0, 7),
  }[per] || (() => false);
  return { count: g.log.length, per, countThisPeriod: g.log.filter(same).length, times: g.repeat?.times ?? 0 };
}
export function repeatOver(g) { return g.status === 'now' && !!g.repeat && g.repeat.until < today(); }

export const endRepeat = (id, { again, until } = {}) => locked(async () => {
  const g = need(id), t = today();
  if (!g.repeat) throw fail('noRepeat');
  const done = g.log.length
    ? cleanGoal({ ...g, id: null, status: 'done', doneAt: g.repeat.until < t ? g.repeat.until : t }) : null;
  let next = null;
  // never done once and stopped: nothing for the map, so the goal goes back to the list instead of vanishing
  if (!again && !done) next = cleanGoal({ ...g, status: 'later', startedAt: null, repeat: null });
  if (again) {
    const length = Math.max(0, dayNumber(g.repeat.until) - dayNumber(g.startedAt || t));
    next = cleanGoal({
      ...g, status: 'now', startedAt: t, doneAt: null, log: [],
      deadline: g.deadline < t ? null : g.deadline,
      steps: g.steps.map((s) => ({ ...s, done: false })),
      repeat: { ...g.repeat, until: isDate(until) ? until : fromDayNumber(dayNumber(t) + length) },
    });
  }
  await commit({ put: [done, next].filter(Boolean), del: next ? [] : [id] });
  return { done: done && copy(done), goal: next && copy(next) };
});

// ---------- the board a person makes ----------
export const madeBoard = () => { const g = cache.get(BOARD); return g ? copy(g) : cleanBoard({}); };
export const saveDesign = (design) => locked(() => commit({ put: [cleanBoard({ ...cache.get(BOARD), design })] }));
export const readyBoard = () => locked(async () => { if (!cache.has(BOARD)) await commit({ put: [cleanBoard({})] }); });

// ---------- photos ----------
export const addPhoto = (goalId, { blob, w, h, credit = null }) => locked(async () => {
  const g = need(goalId);
  if (!(blob instanceof Blob)) throw fail('photo');
  const photo = cleanPhoto({ blob, w, h, credit });
  await commit({ put: [{ ...g, photos: [...g.photos, photo.id] }], photos: [photo] });
  return { ...photo };
});
export async function getPhoto(photoId) {
  await init();
  const p = await read('photos', 'get', photoId);
  return p ? { ...p } : null;
}
// -> undo(): puts the photo back at its place
export const removePhoto = (goalId, photoId) => locked(async () => {
  const g = need(goalId), at = g.photos.indexOf(photoId);
  if (at < 0) return async () => {};
  const p = await read('photos', 'get', photoId);
  const kept = p && { ...p, blob: new Blob([await p.blob.arrayBuffer()], { type: p.blob.type }) };
  await commit({ put: [{ ...g, photos: g.photos.filter((x) => x !== photoId) }] });
  return () => locked(async () => {
    const now = cache.get(goalId);
    if (!kept || !now || now.photos.includes(photoId)) return;
    await commit({ put: [{ ...now, photos: now.photos.toSpliced(at, 0, photoId) }], photos: [kept] });
  });
});
export const makeCover = (goalId, photoId) => change(goalId, (g) => (
  g.photos.includes(photoId) ? { photos: [photoId, ...g.photos.filter((p) => p !== photoId)] } : {}));

// ---------- backup ----------
async function toBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}
export const exportBackup = () => locked(async () => {
  const savedAt = new Date().toISOString(), all = goals(), mine = cache.get(BOARD);
  const head = JSON.stringify({ app: DB, version: 1, savedAt, goals: all, ...(mine && { board: { design: mine.design, photos: mine.photos } }) });
  const parts = [head.slice(0, -1), ',"photos":['];
  let first = true;
  for (const id of new Set([...all, ...(mine ? [mine] : [])].flatMap((g) => g.photos))) {
    const p = await read('photos', 'get', id);
    if (!p) continue;
    const { blob, ...rest } = p;
    parts.push((first ? '' : ',') + JSON.stringify({ ...rest, type: blob.type, data: await toBase64(blob) }));
    first = false;
  }
  parts.push(']}');
  await write([['put', 'meta', savedAt, 'lastBackup']]);
  return new Blob(parts, { type: 'application/json' });
});

async function replaceAll(all, photos, lastBackup) {
  await write([
    ['clear', 'goals'], ['clear', 'photos'],
    ...all.map((g) => ['put', 'goals', g]), ...photos.map((p) => ['put', 'photos', p]),
    lastBackup === undefined ? ['delete', 'meta', 'lastBackup'] : ['put', 'meta', lastBackup, 'lastBackup'],
  ]);
  cache = new Map(all.map((g) => [g.id, copy(g)]));
  changed();
}
export async function readBackup(file) {
  let savedAt, newGoals, newPhotos, newBoard = null;
  try {
    const data = JSON.parse(await file.text());
    const list = (x) => { if (!Array.isArray(x) || !x.every(obj)) throw 0; return x; };
    const ids = (items) => {
      const set = new Set(items.map((x) => x.id));
      if (set.size !== items.length || !items.every((x) => typeof x.id === 'string' && /^[\w-]{1,64}$/.test(x.id))) throw 0;
      return set;
    };
    if (data.app !== DB || data.version !== 1 || Number.isNaN(Date.parse(data.savedAt))) throw 0;
    savedAt = data.savedAt;
    const photoIds = ids(list(data.photos));
    ids(list(data.goals));
    let now = 0;
    newGoals = data.goals.map((raw) => {
      if (!['later', 'now', 'done'].includes(raw.status) || raw.id === BOARD) throw 0;
      const { deletedOn, ...live } = cleanGoal(raw), g = live;
      g.photos = g.photos.filter((p) => photoIds.has(p));
      if (g.status === 'now' && ++now > MAX_NOW) Object.assign(g, { status: 'later', startedAt: null });
      return g;
    });
    if (obj(data.board)) { newBoard = cleanBoard(data.board); newBoard.photos = newBoard.photos.filter((p) => photoIds.has(p)); }
    newPhotos = data.photos.map((p) => {
      if (typeof p.data !== 'string' || !p.data) throw 0;
      const bytes = Uint8Array.from(atob(p.data), (c) => c.charCodeAt(0));
      const type = ['image/jpeg', 'image/png', 'image/webp'].includes(p.type) ? p.type : 'image/jpeg';
      return cleanPhoto({ ...p, blob: new Blob([bytes], { type }) });
    });
  } catch (e) { throw fail('backup', e); }
  return {
    savedAt, goalCount: newGoals.length, photoCount: newPhotos.length,
    // Replaces every goal. Goals deleted on this device keep their place. -> undo()
    apply: () => locked(async () => {
      const ids = new Set(newGoals.map((g) => g.id)), old = [...cache.values()].map(copy), last = await read('meta', 'get', 'lastBackup');
      const oldPhotos = [];
      for (const p of await read('photos', 'getAll')) oldPhotos.push({ ...p, blob: new Blob([await p.blob.arrayBuffer()], { type: p.blob.type }) });
      const waiting = old.filter((g) => g.deletedOn && !ids.has(g.id)), has = new Set(newPhotos.map((p) => p.id));
      const theirs = new Set(waiting.flatMap((g) => g.photos));
      await replaceAll([...newGoals, ...(newBoard ? [newBoard] : []), ...waiting], [...newPhotos, ...oldPhotos.filter((p) => theirs.has(p.id) && !has.has(p.id))], savedAt);
      return () => locked(() => replaceAll(old, oldPhotos, last));
    }),
  };
}

// ---------- settings ----------
export async function getMeta(key) { await init(); return read('meta', 'get', key); }
export const setMeta = (key, value) => locked(() => write([['put', 'meta', value, key]]));
export async function openDays() { return (await getMeta('opens')) || []; }
export const recordOpen = () => locked(async () => {
  const days = (await read('meta', 'get', 'opens')) || [];
  if (!days.includes(today())) await write([['put', 'meta', [...days, today()], 'opens']]);
});
