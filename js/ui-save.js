// Wallpaper and A4 page: always shown before saving.
import { T } from './text.js';
import * as store from './store.js';
import * as board from './board.js';
import { saveFile, shareFile, canShareFiles } from './files.js';
import { h, btn, swap, say, guard } from './ui-dom.js';
import { openSheet } from './ui-nav.js';
import { madePicture } from './ui-maker.js';
import { getLayout, getBig, lookChooser, goalsOf, viewChooser, wallLook } from './ui-board.js';

const framed = () => { try { return !!window.claude || window.self !== window.top; } catch { return true; } };

export function openSave(kind, scope = 'now') {
  openSheet({ title: T.previewTitle[kind], cls: 'preview ' + kind, build(s) {
    let blob = null, url = null, n = 0, paper = null;
    const view = h('div', { class: 'view' }), msg = h('p', { role: 'status', class: 'soft' }, T.drawing), look = h('div', { class: 'look' }), acts = h('div', { class: 'row center' });
    const name = `vision-board-${kind}-${store.today()}.png`;
    async function draw() {
      const mine = ++n, layout = await getLayout(), big = await getBig(); if (mine !== n) return;
      msg.hidden = false; msg.textContent = T.drawing; blob = null; buttons();
      const made = scope === 'mine' ? await madePicture() : null, whole = scope !== 'now', goals = goalsOf(scope);
      swap(look, store.goals('now').length > 0 && viewChooser(scope, v => { scope = v; draw(); }), made ? null : whole ? wallLook(layout, draw) : lookChooser(layout, big, draw),
        whole && !made && goals.length > board.WALL_MAX && h('p', { class: 'soft' }, T.wholeMax(board.WALL_MAX, goals.length)));
      if (made && paper === null) paper = !!made.design.bg;
      if (made && kind === 'a4') look.append(h('label', { class: 'step' }, h('input', { type: 'checkbox', class: 'tick', checked: paper, 'data-k': 'mk-paper', onchange: e => { paper = e.target.checked; draw(); } }), h('span', null, T.mkPaper)));
      try {
        const month = whole ? T.wholeTitle : new Date(store.today() + 'T12:00').toLocaleDateString(T.locale, { month: 'long', year: 'numeric' });
        const size = kind === 'wallpaper' ? board.phoneSize() : { width: 2480, height: 3508 };
        const b = await board.renderBoard(kind, { goals: whole ? board.forPicture(goals) : goals, getPhoto: store.getPhoto, layout: made ? (['collage', 'star'].includes(made.design.template) ? 'collage' : 'grid') : whole && layout === 'single' ? 'collage' : layout, big, month, whole, made, paper, ...size });
        if (mine !== n || !s.el.isConnected) return;
        blob = b; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(b);
        swap(view, h('img', { src: url, alt: T.previewAlt })); msg.hidden = true;
      } catch (e) { console.warn(e); msg.textContent = T.oops; }
      buttons();
    }
    function buttons() {
      const off = !blob, done = r => say(T.saved[r] || T.saved.saved);
      swap(acts, btn(T.saveImage, { kind: 'main', icon: 'save', disabled: off, onclick: () => guard(async () => done(await saveFile(blob, name))) }),
        canShareFiles() && btn(T.shareImage, { icon: 'share', disabled: off, onclick: () => guard(async () => done(await shareFile(blob, name))) }),
        kind === 'a4' && !framed() && typeof window.print === 'function' && btn(T.print, { icon: 'print', disabled: off, onclick: () => printImage(url) }));
    }
    s.onclose = () => { n++; if (url) URL.revokeObjectURL(url); document.getElementById('paper').replaceChildren(); };
    s.body.append(h('p', { class: 'how-line' }, kind === 'wallpaper' ? T.howWallpaper : T.howA4), view, msg, look); s.foot.append(acts);
    draw();
  } });
}
async function printImage(url) {
  const img = h('img', { src: url, alt: '' });
  document.getElementById('paper').replaceChildren(img);
  await img.decode().catch(() => {});
  window.print();
}
