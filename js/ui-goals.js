// The full list, quick add, slicing, and the backup.
import { T } from './text.js';
import * as store from './store.js';
import { saveFile } from './files.js';
import { h, miniForm, icon, btn, swap, nice, niceFull, photo, say, guard, forgetPhotos, addDays } from './ui-dom.js';
import { openSheet, closeSheets, goTab } from './ui-nav.js';
import { openGoal, nextStep, periodText, bringBack } from './ui-goal.js';
import { VERSION } from './version.js';
import { rhythmOf } from './rhythm.js';
import { openSlice } from './ui-slice.js';
import { canInstall, installBtn } from './ui-board.js';

let parts = null, words = '';
export function drawGoals(root) {
  if (!parts || !root.contains(parts.lists)) build(root);
  lists(); backup(root); deleted();
}
function build(root) {
  const input = h('input', { type: 'text', id: 'quick', maxlength: 120, placeholder: T.quickHint, autocomplete: 'off', enterkeyhint: 'done' });
  const form = miniForm({ class: 'quick' }, () => { const title = input.value.trim(); if (!title) return input.focus(); input.value = '';
    guard(async () => { const r = rhythmOf(title), g = await store.addGoal({ title, repeat: r && { ...r, months: 1 } }); say(r ? T.quickAddedR(r) : T.quickAdded, T.open, () => openGoal(g.id)); input.focus(); }); },
    h('label', { for: 'quick' }, T.quickLabel), input, h('button', { class: 'btn main' }, icon('plus'), h('span', null, T.add)));
  const find = h('input', { type: 'search', id: 'find', autocomplete: 'off', oninput: () => { words = find.value; lists(); } });
  words = '';
  parts = { lists: h('div'), find: h('div', { class: 'find', hidden: true }, h('label', { for: 'find' }, T.search), find), backup: h('section', { class: 'backup' }), deleted: h('div') };
  root.replaceChildren(h('header', { class: 'top' }, h('h1', { tabindex: -1 }, T.goalsTitle)), form, parts.find, parts.lists, parts.backup, parts.deleted);
}
const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function lists() {
  const now = store.goals('now'), later = store.goals('later');
  parts.find.hidden = now.length + later.length <= 8 && !words;
  const q = plain(words.trim()).split(/\s+/).filter(Boolean);
  const hit = g => { const t = plain([g.title, g.note, ...g.steps.map(s => s.text)].join(' ')); return q.every(w => t.includes(w)); };
  const a = now.filter(hit), b = later.filter(hit);
  const done = store.goals('done').length;
  const none = q.length && !a.length && !b.length;
  swap(parts.lists, none ? h('p', { class: 'none', role: 'status' }, T.noMatch) : [
    !q.length && !now.length && done > 0 && h('div', { class: 'slice-row' }, h('p', { class: 'big' }, T.nextUp(done)), btn(T.seeDone, { icon: 'map', onclick: () => goTab('map') })),
    (a.length > 0 || !q.length) && h('section', null, h('h2', null, T.nowTitle(now.length)), a.length ? h('ul', { class: 'rows' }, a.map(row)) : later.length > 0 && h('p', { class: 'soft' }, T.nowEmpty)),
    !q.length && now.length + later.length > 0 && h('div', { class: 'slice-row' }, btn(T.slice, { icon: 'slice', kind: 'second', onclick: () => guard(openSlice) }), h('p', null, T.sliceWhy)),
    (b.length > 0 || !q.length) && h('section', null, h('h2', null, T.listTitle), b.length ? h('ul', { class: 'rows' }, b.map(row)) : h('p', { class: 'soft' }, T.listEmpty))]);
}
function row(g) {
  const s = nextStep(g), info = [];
  if (g.status === 'now') { if (g.repeat) info.push(periodText(g)); if (s) info.push(s.text); }
  else { if (g.repeat) info.push(T.rhythm(g.repeat)); if (g.steps.length) info.push(T.nSteps(g.steps.length)); if (g.deadline && !g.repeat) info.push(T.by(nice(g.deadline))); }
  return h('li', null, h('button', { type: 'button', class: 'goal-row', 'data-k': 'row' + g.id, onclick: () => openGoal(g.id) },
    h('span', { class: 'mini' }, g.photos[0] ? photo(g.photos[0], g) : icon('photo')),
    h('span', { class: 'goal-text' }, h('strong', null, g.title), info.length > 0 && h('span', { class: 'soft' }, info.join(' · '))), icon('next')));
}

function deleted() {
  const gone = store.deletedGoals();
  swap(parts.deleted, gone.length > 0 && h('section', { class: 'backup' }, h('h2', null, T.deletedTitle), h('p', null, T.deletedText(store.KEEP_DAYS)),
    h('ul', { class: 'pickers' }, gone.map(g => h('li', { class: 'picker' }, h('span', { class: 'goal-text' }, h('strong', null, g.title), h('span', { class: 'soft' }, T.deletedUntil(nice(addDays(g.deletedOn, store.KEEP_DAYS))))),
      btn(T.bringBack, { icon: 'undo', k: 'bb' + g.id, 'aria-label': `${T.bringBack}: ${g.title}`, onclick: () => bringBack(g.id) }))))));
}
async function backup(root) {
  const last = await store.getMeta('lastBackup').catch(() => null);
  const file = h('input', { type: 'file', accept: 'application/json,.json', class: 'sr', tabindex: -1, 'aria-hidden': 'true', onchange: () => { const f = file.files[0]; file.value = ''; if (f) openRestore(f); } });
  swap(parts.backup, h('h2', null, T.backupTitle), !store.isPersistent() && h('p', { class: 'problem' }, T.notKept),
    h('p', null, last ? T.backupLast(nice(last)) : T.backupNever), file,
    h('div', { class: 'row' }, btn(T.backupSave, { icon: 'save', onclick: () => guard(async () => {
      const before = await store.getMeta('lastBackup').catch(() => null);
      const r = await saveFile(await store.exportBackup(), `vision-board-backup-${store.today()}.json`);
      if (r === 'cancelled') await store.setMeta('lastBackup', before); else say(T.backupSaved);
      backup(root);
    }) }), btn(T.backupLoad, { icon: 'upload', onclick: () => file.click() })),
    canInstall() && h('div', null, h('h2', null, T.installTitle), h('p', null, T.installText), installBtn(root)), h('p', { class: 'soft version' }, T.version(VERSION)));
}
async function openRestore(f) {
  let b;
  try { b = await store.readBackup(f); } catch { return say(T.backupBad); }
  openSheet({ title: T.restoreTitle, cls: 'small', closeIcon: 'close', closeLabel: T.cancel, build(s) {
    s.body.append(h('p', null, T.restoreWhat(niceFull(localOf(b.savedAt)), b.goalCount, b.photoCount)), h('p', null, h('strong', null, T.restoreWarn(store.goals().length)), store.madeBoard().design && ' ' + T.restoreBoard),
      h('div', { class: 'stack' }, btn(T.restoreGo, { kind: 'main', icon: 'upload', cls: 'wide', onclick: () => guard(async () => { 
      const had = store.goals().length > 0;
      const redraw = () => { forgetPhotos(); dispatchEvent(new Event('vb-redraw')); };
      const undo = await b.apply(); redraw(); await closeSheets();
      say(T.restoreDone, had && T.undo, () => guard(async () => { await undo(); redraw(); })); }) })));
  } });
}
const localOf = iso => { const d = new Date(iso), p = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
