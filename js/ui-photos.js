// Adding photos: files from the device, free photos online, original drawings.
import { T } from './text.js';
import * as store from './store.js';
import * as photos from './photos.js';
import { h, miniForm, btn, icon, swap, say, guard } from './ui-dom.js';
import { openSheet } from './ui-nav.js';

export async function addFiles(goalId, files) {
  let ok = 0, last = null, err = null;
  for (let i = 0; i < files.length; i++) {
    if (files.length > 1 || files[i].size > 2e6) say(T.adding(i + 1, files.length));
    try { last = (await store.addPhoto(goalId, await photos.fromFile(files[i]))).id; ok++; } catch (e) { err = e.code || 'decode'; }
  }
  const bad = files.length - ok;
  if (bad) say(files.length === 1 ? T.photoErr[err] || T.photoErr.decode : (ok ? T.photosAdded(ok) + ' ' : '') + T.photoErrSome(bad));
  else if (ok) say(T.photosAdded(ok));
  return last;
}

export function openOnline(goalId, onadd) {
  const g = store.goal(goalId);
  openSheet({ title: T.onlineTitle, cls: 'online', build(s) {
    let ctl = null, page = 1, query = '';
    const stop = new AbortController();
    const grid = h('ul', { class: 'found' }), msg = h('div', { class: 'found-msg', role: 'status' }), more = h('div', { class: 'row center' });
    const words = photos.keywords(g);
    const input = h('input', { type: 'search', id: 'photo-q', value: Array.isArray(words) ? words.join(' ') : words || '', autocomplete: 'off', enterkeyhint: 'search' });
    const fail = code => swap(msg, h('p', null, T.onlineErr[code] || T.onlineErr.blocked), btn(T.drawn, { icon: 'draw', onclick: () => openDrawings(goalId, onadd) }));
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
      const mark = h('span', { class: 'mark' }, icon('plus'));
      const b = h('button', { type: 'button', class: 'pick', 'aria-label': T.choose(it.title || query), onclick: async () => {
        if (b.disabled) return;
        b.disabled = true; swap(mark, T.fetching);
        try {
          const p = await store.addPhoto(goalId, await photos.fetchPhoto(it, { signal: stop.signal }));
          swap(mark, icon('check'), T.chosen); b.classList.add('on'); onadd?.(p.id); say(T.photosAdded(1));
        } catch (e) { b.disabled = false; swap(mark, icon('plus')); if (e.name !== 'AbortError') say(T.onlineErr[e.code] || T.onlineErr.download); }
      } }, h('img', { src: it.thumb, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: () => li.remove() }), mark);
      const li = h('li', null, b, it.credit && h('p', { class: 'credit' }, [it.credit.author, it.credit.license].filter(Boolean).join(', ')));
      return li;
    }
    s.onclose = () => { ctl?.abort(); stop.abort(); };
    s.body.append(miniForm({ class: 'quick', role: 'search' }, () => { input.blur(); run(); }, h('label', { for: 'photo-q' }, T.onlineLabel), input, h('button', { class: 'btn main' }, icon('search'), h('span', null, T.onlineGo))), grid, msg, more);
    if (query || input.value) run();
  } });
}

export function openDrawings(goalId, onadd) {
  openSheet({ title: T.drawnTitle, cls: 'online', build(s) {
    const urls = [];
    const grid = h('ul', { class: 'found' });
    s.body.append(grid);
    s.onclose = () => urls.forEach(u => URL.revokeObjectURL(u));
    for (const key of photos.SCENES) {
      const mark = h('span', { class: 'mark' }, icon('plus')), img = h('img', { alt: '' });
      const made = Promise.resolve().then(() => photos.drawnScene(key)).then(p => { const u = URL.createObjectURL(p.blob); urls.push(u); img.src = u; return p; });
      made.catch(() => {});
      const b = h('button', { type: 'button', class: 'pick', 'aria-label': T.drawnN(key), onclick: () => guard(async () => {
        if (b.disabled) return; b.disabled = true;
        const p = await store.addPhoto(goalId, await made);
        swap(mark, icon('check'), T.chosen); b.classList.add('on'); onadd?.(p.id); say(T.photosAdded(1));
      }) }, img, mark);
      grid.append(h('li', null, b));
    }
  } });
}
