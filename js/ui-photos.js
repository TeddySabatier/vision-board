// Adding photos: files from the device, free photos online, original drawings.
import { T } from './text.js';
import * as store from './store.js';
import * as photos from './photos.js';
import { h, miniForm, btn, icon, swap, say, guard, busy } from './ui-dom.js';
import { openSheet, closeSheets, settle } from './ui-nav.js';

export const addFiles = (goalId, files) => busy(async () => {
  let ok = 0, last = null, err = null;
  for (let i = 0; i < files.length; i++) {
    if (files.length > 1 || files[i].size > 2e6) say(T.adding(i + 1, files.length));
    try { last = (await store.addPhoto(goalId, await photos.fromFile(files[i]))).id; ok++; } catch (e) { err = e.code || 'decode'; }
  }
  const bad = files.length - ok;
  if (bad) say(files.length === 1 ? T.photoErr[err] || T.photoErr.decode : (ok ? T.photosAdded(ok) + ' ' : '') + T.photoErrSome(bad));
  else if (ok) say(T.photosAdded(ok));
  return last;
});

// Choosing several pictures: each tap adds or removes one, a button at the bottom says how many and adds them all.
// Nothing is saved before that button. load(signal) gives the photo; it starts at the tap, so adding is quick.
function picker(s, goalId, { onadd, failed, depth = () => 1, one = false }) { // one: only one picture is wanted, the first tap takes it
  const chosen = new Map(); // key -> { tile, load, stop, ready }, in the order of the taps
  let busy = false, sent = false;
  const go = btn(' ', { kind: 'main', icon: 'check', cls: 'wide', k: 'add-photos', onclick: () => send() });
  const said = h('p', { class: 'sr', role: 'status' });
  function show() {
    let i = 0;
    for (const { tile } of chosen.values()) tile.number(++i);
    const n = chosen.size;
    s.foot.hidden = !n;
    go.querySelector('span').textContent = T.addN(n);
    said.textContent = n ? T.nChosen(n) : T.noneChosen;
  }
  function toggle(key, tile, load) {
    if (busy) return;
    if (chosen.has(key)) { chosen.get(key).stop.abort(); chosen.delete(key); tile.number(0); } else {
      const stop = new AbortController(), ready = Promise.resolve().then(() => load(stop.signal));
      ready.catch(() => {}); // told when adding
      if (one) for (const [k, c] of chosen) { c.stop.abort(); chosen.delete(k); c.tile.number(0); }
      chosen.set(key, { tile, load, stop, ready });
    }
    show();
    if (one && chosen.size) send();
  }
  async function send() {
    if (busy || !chosen.size) return;
    busy = true; go.disabled = true;
    const list = [...chosen], left = []; let ok = 0, err = null, last = null;
    for (const [i, [key, c]] of list.entries()) {
      go.querySelector('span').textContent = T.adding(i + 1, list.length);
      try {
        const photo = await c.ready.catch(() => c.load(c.stop.signal)); // one more try for a bad connection
        if (s.gone) return;
        chosen.delete(key); // from here on it is being saved: going back must not offer it again
        last = (await store.addPhoto(goalId, photo)).id; ok++;
        c.tile.number(0);
      } catch (e) { if (s.gone) return; err = e; chosen.set(key, c); left.push(c); }
    }
    busy = false; go.disabled = false;
    if (last) onadd?.(last);
    if (s.gone) return;
    if (!left.length) { sent = true; settle(); await closeSheets(depth()); settle(); return say(T.photosAdded(ok)); }
    show(); go.focus({ preventScroll: true });
    say((ok ? T.photosAdded(ok) + ' ' : '') + failed(err, left.length));
  }
  s.foot.append(go); s.body.append(said); show();
  return { toggle, count: () => chosen.size, number: key => [...chosen.keys()].indexOf(key) + 1, adopt: (key, tile) => { if (chosen.has(key)) { chosen.get(key).tile = tile; show(); } },
    // going back without the button: say so, and offer to add them after all
    close() {
      s.gone = true;
      const list = [...chosen.values()];
      if (sent || one || !list.length) return;
      setTimeout(() => say(T.notAdded(list.length), T.addThem, () => guard(async () => {
        let ok = 0;
        for (const [i, c] of list.entries()) try { say(T.adding(i + 1, list.length)); await store.addPhoto(goalId, await c.ready.catch(() => c.load(c.stop.signal))); ok++; } catch { /* counted below */ }
        say((ok ? T.photosAdded(ok) + ' ' : '') + (ok < list.length ? T.someNotAdded(list.length - ok) : ''));
      })), 0);
    } };
}
export function pickTile(img, label) {
  const mark = h('span', { class: 'mark' }, icon('plus'));
  const b = h('button', { type: 'button', class: 'pick', 'aria-label': label, 'aria-pressed': 'false' }, img, mark);
  return { b, number(n) { b.classList.toggle('on', !!n); b.setAttribute('aria-pressed', String(!!n)); swap(mark, n ? h('b', null, String(n)) : icon('plus')); } };
}

// extra: pages under this one to leave too
export function openOnline(goalId, onadd, { extra = 0, one = false } = {}) {
  const g = goalId === store.BOARD ? { title: '', note: '', vision: '' } : store.goal(goalId);
  openSheet({ title: T.onlineTitle, cls: 'online', build(s) {
    let ctl = null, page = 1, query = '';
    const grid = h('ul', { class: 'found' }), msg = h('div', { class: 'found-msg', role: 'status' }), more = h('div', { class: 'row center' });
    const words = photos.keywords(g);
    const input = h('input', { type: 'search', id: 'photo-q', value: Array.isArray(words) ? words.join(' ') : words || '', autocomplete: 'off', enterkeyhint: 'search' });
    const fail = code => swap(msg, h('p', null, T.onlineErr[code] || T.onlineErr.blocked), btn(T.drawn, { icon: 'draw', onclick: () => openDrawings(goalId, onadd, () => (box.count() ? 1 : 2) + extra, one) }));
    const box = picker(s, goalId, { onadd, failed: (e, n) => n > 1 ? T.someNotAdded(n) : T.onlineErr[e?.code] || T.onlineErr.download, depth: () => 1 + extra, one });
    async function run(next) {
      ctl?.abort(); const mine = ctl = new AbortController();
      if (!next) { page = 1; query = input.value.trim(); grid.replaceChildren(); }
      if (!query) return input.focus();
      swap(more); swap(msg, h('p', null, T.searching));
      try {
        const r = await photos.search(query, { page, signal: mine.signal });
        if (mine !== ctl) return;
        swap(msg);
        if (!r.items.length && page === 1) return fail('none');
        r.items.forEach(it => grid.append(tile(it)));
        page++;
        if (r.more) swap(more, btn(T.more, { onclick: () => run(true) }));
      } catch (e) { if (mine === ctl && e.name !== 'AbortError') fail(e.code); }
    }
    function tile(it) {
      const t = pickTile(h('img', { src: it.thumb, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: () => { if (!box.number(it.id)) li.remove(); } }), T.choose(it.title || query));
      t.b.addEventListener('click', () => box.toggle(it.id, t, signal => photos.fetchPhoto(it, { signal })));
      const li = h('li', null, t.b, it.credit && h('p', { class: 'credit' }, [it.credit.author, it.credit.license].filter(Boolean).join(', ')));
      box.adopt(it.id, t); // chosen in an earlier search: still chosen
      return li;
    }
    s.onclose = () => { ctl?.abort(); box.close(); };
    s.body.append(miniForm({ class: 'quick', role: 'search' }, () => { input.blur(); run(); }, h('label', { for: 'photo-q' }, T.onlineLabel), input, h('button', { class: 'btn main' }, icon('search'), h('span', null, T.onlineGo))), h('p', { class: 'soft' }, one ? T.pickOne : T.pickSeveral), grid, msg, more);
    if (query || input.value) run();
  } });
}

// depth: how many pages to leave once the pictures are added, so the person lands on the goal
export function openDrawings(goalId, onadd, depth, one = false) {
  openSheet({ title: T.drawnTitle, cls: 'online', build(s) {
    const urls = [];
    const grid = h('ul', { class: 'found' }), box = picker(s, goalId, { onadd, failed: () => T.oops, depth, one });
    s.body.append(h('p', { class: 'soft' }, one ? T.pickOne : T.pickSeveral), grid);
    s.onclose = () => { urls.forEach(u => URL.revokeObjectURL(u)); box.close(); };
    for (const key of photos.SCENES) {
      const img = h('img', { alt: '' }), t = pickTile(img, T.drawnN(key));
      const draw = () => Promise.resolve().then(() => photos.drawnScene(key));
      const made = draw().then(p => { const u = URL.createObjectURL(p.blob); urls.push(u); img.src = u; return p; });
      made.catch(() => {});
      t.b.addEventListener('click', () => box.toggle(key, t, () => made.catch(draw)));
      grid.append(h('li', null, t.b));
    }
  } });
}
