// The map of finished goals. Until map.js is there, a simple list does the job.
import { T } from './text.js';
import * as store from './store.js';
import { saveFile, shareFile, canShareFiles } from './files.js';
import { h, btn, swap, niceFull, nice, photo, icon, say, guard } from './ui-dom.js';
import { openGoal } from './ui-goal.js';
import { goTab, openSheet } from './ui-nav.js';

let mod, live = null;
const load = () => (mod ??= import('./map.js').catch(() => null));
export function leaveMap() { live?.map.destroy?.(); live = null; }

export async function drawMap(root, active) {
  const done = store.goals('done');
  if (!done.length) { leaveMap(); return swap(root, h('div', { class: 'welcome' }, h('span', { class: 'map-empty' }, icon('map')), h('h1', { tabindex: -1 }, T.mapEmpty), h('p', null, T.mapEmptyText), btn(T.tabs.goals, { icon: 'list', onclick: () => goTab('goals') }))); }
  const m = await load();
  if (!active()) return;
  if (!m?.mountMap) return swap(root, h('header', { class: 'top' }, h('h1', { tabindex: -1 }, T.mapTitle)), h('ul', { class: 'done-list' }, done.map(g => h('li', null,
    h('button', { type: 'button', class: 'done-item', 'data-k': 'dn' + g.id, onclick: () => openGoal(g.id) }, h('span', { class: 'done-pic' }, g.photos[0] ? photo(g.photos[0], g, { full: true }) : icon('check')),
      h('span', { class: 'done-text' }, h('strong', null, g.title), h('span', { class: 'soft' }, niceFull(g.doneAt)), g.note && h('span', null, g.note)))))));
  const opts = () => ({ goals: store.goals('done'), getPhoto: store.getPhoto });
  if (live && root.contains(live.el)) { live.map.update?.(opts().goals); return; }
  const el = h('div', { class: 'map-host' });
  swap(root, h('header', { class: 'top' }, h('h1', { tabindex: -1 }, T.mapTitle), m.exportMap && btn(T.mapSave, { icon: 'save', onclick: () => openPick(m) })), el);
  live = { el, map: m.mountMap(el, { ...opts(), text: T.map, onOpen: id => openGoal(typeof id === 'object' ? id.id : id) }) };
}

// ---- the picture to share: choose, then look at each one before saving ----
function openPick(m) {
  openSheet({ title: T.mapSave, build(s) {
    const all = store.goals('done'), on = new Set(all.map(g => g.id));
    let notes = true;
    const go = btn(T.mapGo, { kind: 'main', icon: 'photo', cls: 'wide', k: 'go', onclick: () => on.size && openPictures(m, all.filter(g => on.has(g.id)), notes) });
    const count = h('p', { class: 'soft', role: 'status' }), allBtn = h('div');
    const ticks = all.map(g => h('input', { type: 'checkbox', class: 'tick', checked: true, 'data-k': 'mp' + g.id, onchange: e => { e.target.checked ? on.add(g.id) : on.delete(g.id); draw(); } }));
    const draw = () => {
      count.textContent = T.mapCount(on.size); go.disabled = !on.size;
      swap(allBtn, all.length > 1 && btn(on.size === all.length ? T.s1None : T.s1All, { k: 'all', onclick: () => { const full = on.size === all.length; all.forEach((g, i) => { full ? on.delete(g.id) : on.add(g.id); ticks[i].checked = !full; }); draw(); } }));
    };
    s.body.append(h('h2', null, T.mapPick),
      h('label', { class: 'step notes' }, h('input', { type: 'checkbox', class: 'tick', checked: true, 'data-k': 'notes', onchange: e => { notes = e.target.checked; } }), h('span', null, T.mapNotes)), allBtn,
      h('ul', { class: 'picks' }, all.map((g, i) => h('li', null, h('label', { class: 'step' }, ticks[i], g.photos[0] && h('span', { class: 'mini' }, photo(g.photos[0], g, { full: true })), h('span', null, g.title, h('small', null, nice(g.doneAt))))))));
    s.foot.append(h('div', { class: 'foot-count' }, count, go));
    draw();
  } });
}
function openPictures(m, goals, showNotes) {
  openSheet({ title: T.mapSave, cls: 'preview', build(s) {
    const urls = [], msg = h('p', { role: 'status', class: 'soft' }, T.drawing);
    let gone = false;
    s.onclose = () => { gone = true; urls.forEach(u => URL.revokeObjectURL(u)); };
    s.body.append(msg);
    (async () => {
      await new Promise(r => setTimeout(r, 60)); // the page shows first, then the drawing starts
      let list; try { list = await m.exportMap({ goals, getPhoto: store.getPhoto, showNotes, text: T.map }); } catch (e) { console.warn(e); msg.textContent = T.oops; return; }
      if (gone) return;
      s.title.textContent = T.mapReady(list.length); msg.remove();
      list.forEach((f, i) => {
        const u = URL.createObjectURL(f.blob); urls.push(u);
        const tell = r => say(T.saved[r] || T.saved.saved), name = list.length > 1 ? T.mapOne(i + 1, list.length) : T.mapAlt(goals.length);
        s.body.append(h('section', { class: 'picture', 'aria-label': name }, list.length > 1 && h('h2', null, name), h('div', { class: 'view' }, h('img', { src: u, alt: name })),
          h('div', { class: 'row center' }, btn(T.saveImage, { kind: 'main', icon: 'save', k: 'sv' + i, onclick: () => guard(async () => tell(await saveFile(f.blob, f.filename))) }),
            canShareFiles() && btn(T.shareImage, { icon: 'share', k: 'sh' + i, onclick: () => guard(async () => tell(await shareFile(f.blob, f.filename))) }))));
      });
    })();
  } });
}
