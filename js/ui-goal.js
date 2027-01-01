// The goal page, and the actions shared with the board: start, finish, go again, delete.
import { T } from './text.js';
import * as store from './store.js';
import { h, miniForm, icon, btn, iconBtn, swap, choices, nice, niceFull, addDays, addMonths, weekEnd, monthEnd, daysBetween, photo, photoInfo, photoURL, say, guard, newId, textBox } from './ui-dom.js';
import { openSheet, closeSheets, closeAll, goTab, currentTab } from './ui-nav.js';
import { openOnline, openDrawings, addFiles } from './ui-photos.js';
import { copyPromptFor } from './ui-slice.js';

export const nextStep = g => g.steps.find(s => !s.done);
export const isOver = g => g.status === 'now' && !!g.repeat && store.repeatOver(g);
export const isPast = g => g.status === 'now' && !g.repeat && !!g.deadline && g.deadline < store.today();

// ---- actions ----
// Right after a start, "I did it" stands where "Start" was: a double tap must not finish the goal.
let holdUntil = 0;
const held = () => performance.now() < holdUntil;
// leave: from the goal's own page, go to the board, where the goal now is
export async function start(id, { leave = false } = {}) {
  const g = store.goal(id), t = store.today();
  const opts = {};
  if (g.repeat && !g.repeat.months && g.repeat.until <= t) opts.repeat = { ...g.repeat, until: addMonths(t, 1) };
  try {
    holdUntil = Infinity;
    await store.startGoal(id, opts);
    holdUntil = performance.now() + 1000;
    if (leave) { await closeAll(); await goTab('board', { top: true }); requestAnimationFrame(() => requestAnimationFrame(() => scrollTo({ top: 0, behavior: 'instant' }))); /* after the browser has put back its own place */ document.querySelector('main h1')?.focus({ preventScroll: true }); say(T.started); return true; }
    say(T.started, currentTab() === 'board' ? null : T.seeBoard, async () => { await closeAll(); goTab('board'); });
    return true;
  } catch (e) {
    holdUntil = 0;
    if (e.code === 'full') openFull(id, leave); else { console.warn(e); say(T.oops); }
  }
}
function openFull(id, leave) {
  openSheet({ title: T.fullTitle, cls: 'small', build(s) {
    s.body.append(h('p', null, T.fullText), h('div', { class: 'stack' }, store.goals('now').map(g =>
      btn(T.fullGo(g.title), { k: 'wait' + g.id, cls: 'wide', onclick: () => guard(async () => { await store.backToList(g.id); await closeSheets(); await start(id, { leave }); }) }))));
  } });
}
export const backToList = id => guard(async () => { await store.backToList(id); say(T.backed); });
export const tick = (id, stepId) => guard(async () => {
  await store.toggleStep(id, stepId);
  const done = store.goal(id).steps.find(s => s.id === stepId)?.done;
  say(done ? T.ticked : T.unticked, T.undo, () => guard(() => store.toggleStep(id, stepId)));
});
export const plusOne = id => held() ? undefined : guard(async () => { await store.logOnce(id); say(T.plusDone, T.undo, () => guard(() => store.unlogLast(id))); });
export function finish(id) {
  if (held()) return;
  const g = store.goal(id), left = g.steps.filter(s => !s.done).length;
  const go = () => guard(async () => { await store.finishGoal(id); openFinished(id, { before: g, from: store.progress(g) }); });
  if (!left) return go();
  openSheet({ title: T.openTitle(left), cls: 'small', build(s) {
    s.body.append(h('p', { class: 'big' }, T.openText), h('div', { class: 'stack' },
      btn(T.openYes, { kind: 'main', icon: 'check', cls: 'wide', onclick: () => guard(async () => { await closeSheets(); await go(); }) }), btn(T.openNo, { cls: 'wide', onclick: () => closeSheets() })));
  } });
}
// The goal exactly as it was; if three others are going by now, it waits on the list.
const putBack = (before, extra) => guard(async () => { const x = await store.putBack(before, extra); say(x.status === before.status ? T.back1 : T.restoredLater); });
export const isMet = g => { const p = store.periodLabelData(g); return p.countThisPeriod >= g.repeat.times; };

export function periodText(g) {
  const p = store.periodLabelData(g);
  return p.countThisPeriod <= g.repeat.times ? T.timesOf(p.countThisPeriod, g.repeat.times, p.per) : T.timesThis(p.countThisPeriod, p.per);
}
function againUntil(g) {
  const t = store.today(), len = daysBetween(g.startedAt || t, g.repeat.until), m = Math.round(len / 30.4);
  return m >= 1 && Math.abs(len - m * 30.4) <= 3 ? addMonths(t, m) : addDays(t, Math.max(7, len));
}
export function overCard(g, onLater) {
  const until = againUntil(g);
  const end = again => guard(async () => {
    const before = store.goal(g.id), { done } = await store.endRepeat(g.id, { again, until: again ? until : undefined });
    if (again) return say(T.againDone, T.undo, () => putBack(before, done?.id));
    await closeAll();
    if (done) openFinished(done.id, { before, extra: done.id, from: .5 }); else say(T.stopNone, T.undo, () => putBack(before));
  });
  return h('section', { class: 'calm', 'aria-label': g.title },
    h('div', null, h('p', { class: 'over-name' }, g.title), h('h2', { class: 'big' }, T.overTitle(g.log.length))), h('p', null, T.overText(g.log.length)),
    h('div', { class: 'row' }, btn(T.again(nice(until)), { kind: 'main', icon: 'repeat', onclick: () => end(true) }), btn(T.stop, { onclick: () => end(false) }),
      onLater && btn(T.later, { kind: 'quiet', onclick: onLater })));
}
export const pastRow = (g, onPick) => h('div', { class: 'calm' }, h('p', null, T.pastText),
  h('div', { class: 'row' }, btn(T.newDate, { icon: 'next', k: 'nd' + g.id, onclick: onPick }), btn(T.toList, { k: 'tl' + g.id, onclick: () => backToList(g.id) })));

export const bringBack = id => guard(async () => {
  const was = store.deletedGoals().find(g => g.id === id), g = await store.restoreGoal(id);
  say(was && g.status !== was.status ? T.restoredLater : T.restored);
});

// ---- the happy moment ----
function openFinished(id, { before, extra, from = 0 } = {}) {
  const g = store.goal(id); if (!g) return;
  openSheet({ title: g.repeat && g.log.length ? T.bravoTimes(g.log.length) : T.bravo, cls: 'bravo', closeIcon: 'close', closeLabel: T.close, build(s) {
    let pic = null;
    if (g.photos[0]) { pic = photo(g.photos[0], g, { full: true }); pic.style.setProperty('--p', Math.min(from, .3)); setTimeout(() => pic.style.setProperty('--p', 1), 250); }
    s.body.append(h('div', { class: 'bloom' + (pic ? '' : ' no-photo') }, h('span', { class: 'pin', 'aria-hidden': 'true' }), pic || icon('check')),
      h('p', { class: 'bravo-goal' }, g.title), h('p', null, T.doneOn(niceFull(g.doneAt))));
    s.foot.append(h('div', { class: 'two' }, btn(T.undo, { icon: 'undo', onclick: () => guard(async () => { await closeSheets(); await putBack(before, extra); }) }),
      btn(T.seeMap, { kind: 'main', icon: 'map', onclick: async () => { await closeAll(); goTab('map'); } })));
  } });
}

// ---- the page ----
export function openGoal(id, { focus } = {}) {
  if (!store.goal(id)) return;
  openSheet({ title: T.goalTitle, cls: 'goal', build(s) {
    let sel = null, adding = false, editing = false, pickDeadline = false, pickUntil = false;
    const g = () => store.goal(id);
    const patch = p => guard(() => store.updateGoal(id, p));
    const box = cls => h('div', { class: cls });
    const photosEl = box('g-photos'), alertEl = box('g-alert'), statusEl = h('p', { class: 'g-status' }), stepsEl = box('g-steps'), oftenEl = box('g-part'), whenEl = box('g-part'),
      hardEl = box('g-part'), aiEl = box('g-ai'), logEl = box('g-part'), endEl = box('g-end row');

    const title = textBox({ value: g().title, label: T.newLabel, k: 'title', cls: 'g-title', oneLine: true, max: 120, onsave: v => v.trim() ? patch({ title: v.trim() }) : undefined });
    title.addEventListener('blur', () => { if (!title.value.trim() && g()) { title.value = g().title; } });
    const vision = textBox({ value: g().vision, label: T.vision, hint: T.visionHint, max: 300, rows: 2, k: 'vision', onsave: v => patch({ vision: v.trim() }) });
    const where = textBox({ value: g().start, label: T.where, hint: T.whereHint, max: 300, rows: 2, onsave: v => patch({ start: v.trim() }) });
    const note = textBox({ value: g().note, label: T.noteLabel, hint: T.noteHint, max: 200, rows: 2, onsave: v => patch({ note: v.trim() }) });
    const boxes = [title, vision, where, note];

    // photos
    const file = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'sr', tabindex: -1, 'aria-hidden': 'true', onchange: async () => {
      const files = [...file.files]; file.value = ''; adding = false;
      const last = await addFiles(id, files); if (last) sel = last; drawPhotos();
    } });
    const ways = () => h('div', { class: 'ways' },
      btn(matchMedia('(pointer:coarse)').matches ? T.fromPhone : T.fromDevice, { icon: 'phone', k: 'file', onclick: () => file.click() }),
      btn(T.findOnline, { icon: 'search', onclick: () => openOnline(id, p => { sel = p; adding = false; }) }),
      btn(T.drawn, { icon: 'draw', onclick: () => openDrawings(id, p => { sel = p; adding = false; }) }));
    async function drawPhotos() {
      const x = g(); if (!x) return;
      const ids = x.photos;
      if (!ids.length) return swap(photosEl, h('div', { class: 'no-photos' }, h('p', null, T.photoNone), ways()));
      if (!ids.includes(sel)) sel = ids[0];
      const i = ids.indexOf(sel);
      await photoURL(sel).catch(() => {});
      if (!g()) return;
      const c = photoInfo(sel)?.credit;
      const safe = u => /^https?:\/\//.test(u || '') ? u : null;
      swap(photosEl,
        h('div', { class: 'g-cover' }, photo(sel, x, { full: x.status === 'done', alt: T.photoN(i + 1, ids.length) })),
        c && h('p', { class: 'credit' }, T.credit(c), safe(c.page) && [' ', h('a', { href: c.page, target: '_blank', rel: 'noopener' }, T.creditSource)]),
        h('div', { class: 'thumbs', role: 'group', 'aria-label': T.photos }, ids.length > 1 && ids.map((p, j) =>
          h('button', { type: 'button', class: 'thumb', 'aria-label': T.photoN(j + 1, ids.length), 'aria-pressed': String(p === sel), 'data-k': 'th' + p, onclick: () => { sel = p; drawPhotos(); } }, photo(p, x, { full: true }))),
          btn(T.addPhotos, { icon: 'plus', 'aria-expanded': String(adding), onclick: () => { adding = !adding; drawPhotos(); } })),
        adding && ways(),
        h('div', { class: 'row tight' },
          i > 0 && btn(T.makeCover, { icon: 'first', kind: 'quiet', onclick: () => guard(() => store.makeCover(id, sel)) }),
          btn(T.removePhoto, { icon: 'trash', kind: 'quiet', onclick: () => guard(async () => { const gone = sel, undo = await store.removePhoto(id, gone); sel = null; say(T.photoRemoved, T.undo, () => guard(async () => { await undo(); sel = gone; s.update(); })); }) })));
    }

    // steps
    const newStep = h('input', { type: 'text', id: 'new-step', maxlength: 160, placeholder: T.stepHint, 'aria-label': T.stepNew, autocomplete: 'off', enterkeyhint: 'done' });
    const stepForm = miniForm({ class: 'quick' }, () => { const v = newStep.value.trim(); if (!v) { newStep.focus(); return; } newStep.value = ''; patch({ steps: [...g().steps, { id: newId(), text: v, done: false }] }); },
      newStep, h('button', { class: 'btn plain' }, icon('plus'), h('span', null, T.add)));
    const list = box('');
    stepsEl.append(list, stepForm);
    function drawSteps() {
      const x = g(), st = x.steps;
      const set = steps => patch({ steps });
      const move = (i, d) => { const a = [...st]; [a[i], a[i + d]] = [a[i + d], a[i]]; set(a); };
      swap(list, h('div', { class: 'head-row' }, h('h2', null, T.steps), st.length > 0 && x.status !== 'done' && btn(editing ? T.editDone : T.editSteps, { kind: 'quiet', k: 'edit', onclick: () => { editing = !editing; drawSteps(); } })),
        x.aiNote && h('p', { class: 'tip' }, h('strong', null, T.tip + ': '), x.aiNote),
        st.length > 0 && h('ol', { class: 'steps' }, st.map((p, i) => h('li', null, editing
          ? h('div', { class: 'step-edit' },
              textBox({ value: p.text, label: T.stepText(i + 1), k: 'st' + p.id, max: 160, oneLine: true, onsave: v => v.trim() && set(g().steps.map(q => q.id === p.id ? { ...q, text: v.trim() } : q)) }),
              h('div', { class: 'row tight' }, iconBtn(T.up(i + 1), 'up', () => move(i, -1), { disabled: i === 0, 'data-k': 'up' + p.id }), iconBtn(T.down(i + 1), 'down', () => move(i, 1), { disabled: i === st.length - 1, 'data-k': 'dn' + p.id }),
                iconBtn(T.del(i + 1), 'trash', () => { const was = st; set(st.filter(q => q.id !== p.id)); say(T.stepGone, T.undo, () => patch({ steps: was })); }, { 'data-k': 'rm' + p.id })))
          : h('label', { class: 'step' }, h('input', { type: 'checkbox', class: 'tick', checked: p.done, 'data-k': 'ck' + p.id, disabled: x.status === 'done', onchange: () => tick(id, p.id) }), h('span', null, p.text))))));
      stepForm.hidden = x.status === 'done';
    }

    // rhythm and date
    function drawOften() {
      const x = g(), r = x.repeat, t = x.startedAt && x.status === 'now' ? x.startedAt : store.today();
      oftenEl.hidden = x.status === 'done'; if (oftenEl.hidden) return;
      const set = p => patch({ repeat: { ...r, ...p } });
      const len = { m1: 1, m3: 3, m6: 6 }, going = x.status === 'now';
      const span = pickUntil ? 'pick' : r && (r.months ? 'm' + r.months : 'pick');
      swap(oftenEl, choices({ label: T.often, value: r ? 'r' : 'o', options: [{ value: 'o', label: T.once }, { value: 'r', label: T.several }],
        onpick: v => { pickUntil = false; patch(v === 'r' ? { repeat: { times: 1, per: 'week', until: addMonths(t, 1), months: 1 }, deadline: null } : { repeat: null }); } }),
        r && h('div', { class: 'often' },
          h('div', { class: 'counter' }, iconBtn(T.fewer, 'minus', () => set({ times: r.times - 1 }), { disabled: r.times <= 1 }), h('output', null, T.times(r.times)), iconBtn(T.moreTimes, 'plus', () => set({ times: r.times + 1 }), { disabled: r.times >= 31 })),
          choices({ label: T.perLegend, hideLabel: true, value: r.per, options: ['day', 'week', 'month'].map(v => ({ value: v, label: T.perName[v] })), onpick: per => set({ per }) }),
          choices({ label: T.untilWhen, value: span, options: [...Object.keys(len), 'pick'].map(v => ({ value: v, label: T[v] })),
            onpick: v => { pickUntil = v === 'pick'; if (pickUntil) drawOften(); else set({ until: addMonths(t, len[v]), months: len[v] }); } }),
          span === 'pick' ? dateField(r.until, v => { pickUntil = true; set({ until: v, months: null }); }) : h('p', { class: 'soft' }, going ? T.until(nice(r.until)) : T.fromStart)));
    }
    const dateField = (v, on) => h('label', { class: 'date' }, h('span', null, T.pickDate), h('input', { type: 'date', value: v || '', min: store.today(), 'data-k': 'date', onchange: e => { if (e.target.value && e.target.value >= store.today()) on(e.target.value); } }));
    function drawWhen() {
      const x = g(), d = x.deadline, t = store.today();
      whenEl.hidden = !!x.repeat || x.status === 'done'; if (whenEl.hidden) return;
      const opts = { week: weekEnd(t), month: monthEnd(t), in3: addMonths(t, 3) };
      const cur = pickDeadline ? 'pick' : !d ? 'none' : Object.keys(opts).find(k => opts[k] === d) || 'pick';
      swap(whenEl, choices({ label: T.when, value: cur, options: [...Object.keys(opts), 'pick', 'none'].map(v => ({ value: v, label: T[v] })),
        onpick: v => { pickDeadline = v === 'pick'; if (pickDeadline) { drawWhen(); whenEl.querySelector('[type=date]').focus(); } else patch({ deadline: opts[v] || null }); } }),
        cur === 'pick' ? dateField(d, v => { pickDeadline = true; patch({ deadline: v }); }) : d && h('p', { class: 'soft' }, T.by(nice(d))));
    }

    function drawRest() {
      const x = g(), over = isOver(x);
      const parts = [];
      if (x.status === 'done') parts.push(T.doneOn(niceFull(x.doneAt)));
      if (x.status === 'now') {
        if (x.repeat) parts.push(periodText(x), isMet(x) && T.metNow(x.repeat.per), T.until(nice(x.repeat.until)));
        if (x.steps.length) parts.push(T.stepsOf(x.steps.filter(p => p.done).length, x.steps.length));
        if (x.deadline && !x.repeat && !isPast(x)) parts.push(T.by(nice(x.deadline)));
      }
      statusEl.textContent = parts.filter(Boolean).join(' · '); statusEl.hidden = !parts.length;
      swap(alertEl, over ? overCard(x) : isPast(x) ? pastRow(x, () => { pickDeadline = true; drawWhen(); whenEl.scrollIntoView({ block: 'center' }); whenEl.querySelector('[type=date]').focus({ preventScroll: true }); }) : null);
      swap(aiEl, x.aiQuestion && h('div', null, h('p', { class: 'question' }, h('strong', null, T.aiAsks + ': '), x.aiQuestion), h('p', { class: 'soft' }, T.aiAfter)));
      where.placeholder = x.aiQuestion ? T.answerHint : T.whereHint;
      againBtn.hidden = !x.aiQuestion || x.status === 'done'; 
      whereEl.hidden = x.status === 'done'; visionEl.hidden = x.status === 'done' && !x.vision;
      hardEl.hidden = x.status === 'done';
      swap(hardEl, choices({ label: T.hard, value: x.difficulty, options: ['easy', 'medium', 'hard'].map(v => ({ value: v, label: T.level[v] })), onpick: v => patch({ difficulty: v }) }));
      logEl.hidden = !x.log.length;
      if (x.log.length) swap(logEl, h('h2', null, T.history), h('p', null, [...x.log].reverse().slice(0, 12).map(nice).join(', ') + (x.log.length > 12 ? '…' : '')),
        x.status === 'now' && btn(T.takeBack, { kind: 'quiet', icon: 'minus', onclick: () => guard(() => store.unlogLast(id)) }));
      swap(endEl,
        x.status === 'now' && btn(T.toList, { icon: 'list', onclick: () => backToList(id) }),
        x.status === 'now' && x.repeat && !over && btn(T.finishIt, { kind: 'quiet', icon: 'check', k: 'did', onclick: () => { flush(); finish(id); } }),
        x.status === 'done' && btn(T.reopen, { icon: 'list', onclick: () => guard(async () => { await store.reopenGoal(id); say(T.reopened); }) }),
        btn(T.remove, { icon: 'trash', kind: 'quiet', onclick: () => guard(async () => {
          await store.removeGoal(id);
          await closeSheets();
          say(T.removed, T.undo, () => bringBack(id));
        }) }));
      swap(s.foot, over || x.status === 'done' ? null
        : x.status === 'later' ? btn(T.start, { kind: 'main', icon: 'next', k: 'go', cls: 'wide', onclick: () => { flush(); start(id, { leave: true }); } })
        : x.repeat ? h('button', { type: 'button', class: 'btn main wide plus', 'data-k': 'go', 'aria-label': T.plusLabel(x.title), onclick: () => plusOne(id) }, icon('check'), h('span', null, T.didToday))
        : btn(T.didIt, { kind: 'main', icon: 'check', k: 'go', cls: 'wide', onclick: () => { flush(); finish(id); } }));
      s.foot.hidden = !s.foot.firstChild;
    }
    const againBtn = btn(T.copyAgain, { icon: 'copy', onclick: () => { flush(); copyPromptFor([id]); } });
    const whereEl = h('div', { class: 'g-part' }, h('h2', null, T.where), aiEl, where, againBtn);
    const visionEl = h('div', { class: 'g-part' }, h('h2', null, T.vision), vision);
    const flush = () => boxes.forEach(b => b.flush());

    s.onclose = () => {
      if (!g()) return;
      s.body.querySelectorAll('textarea').forEach(t => t.flush?.());
      const text = newStep.value.trim(); // typed but not added: keep it
      if (text) { newStep.value = ''; store.updateGoal(id, {}).then(() => store.updateGoal(id, { steps: [...g().steps, { id: newId(), text, done: false }] })).then(() => say(T.stepKept), () => {}); }
    };
    s.update = () => {
      const x = g(); if (!x) return; if (x.status === 'done') editing = false;
      title.sync(x.title); vision.sync(x.vision); where.sync(x.start); note.sync(x.note);
      drawPhotos(); drawSteps(); drawOften(); drawWhen(); drawRest();
    };
    s.body.append(file, photosEl, h('div', { class: 'g-main' }, title, statusEl, alertEl, stepsEl, visionEl, whereEl, oftenEl, whenEl, hardEl, h('div', { class: 'g-part' }, h('h2', null, T.noteLabel), note), logEl, endEl));
    s.update();
    if (focus === 'step') s.focus = newStep;
    if (focus === 'date') setTimeout(() => alertEl.querySelector('button')?.click(), 60);
  } });
}
