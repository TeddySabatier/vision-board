// Slicing with the person's own AI: choose, copy, paste, review. Nothing is saved before "Keep".
import { T } from './text.js';
import * as store from './store.js';
import { buildPrompt, parseAnswer, applyResult } from './slice.js';
import { h, btn, swap, nice, say, guard, copyText, textBox, iconBtn, hush } from './ui-dom.js';
import { openSheet, closeSheets, closeAll } from './ui-nav.js';
import { start } from './ui-goal.js';

// The prompt waits in storage: phones often close this app while the person is in their AI app.
const DRAFT = 'sliceDraft';
// The goals, the day or the app may have changed since: write the prompt again, with the same short names for the goals.
function renew(d) {
  const left = Object.entries(d.map).filter(([, id]) => store.goal(id)); // goals deleted since are left out, the others keep their names
  if (left.length) d.text = buildPrompt(left.map(([, id]) => store.goal(id)), store.today(), left.map(([name]) => name)).text;
  return d;
}
const draft = async () => { const d = await store.getMeta(DRAFT).catch(() => null); return d && Object.values(d.map).some(id => store.goal(id)) && Date.now() - d.at < 7 * 864e5 ? d : null; };

// Names go on counting from one prompt to the next, so the answer to an older prompt can never land on another goal.
let used = 0;
export async function prepareSlice() {
  const d = await store.getMeta(DRAFT).catch(() => null), n = await store.getMeta('promptNames').catch(() => 0);
  used = Math.max(used, Number(n) || 0, ...Object.keys(d?.map || {}).map(k => Number(k.slice(1)) || 0));
}
function newPrompt(list) {
  if (used > 900) used = 0;
  const r = buildPrompt(list, store.today(), list.map(() => `g${++used}`));
  store.setMeta('promptNames', used).catch(() => {});
  return r;
}

export async function openSlice() {
  await prepareSlice(); // another tab may have made a prompt since
  const kept = await draft(), d = kept && renew(kept);
  openChoose();
  if (d) openPaste(d, null);
}
export async function copyPromptFor(ids) {
  const list = ids.map(store.goal).filter(Boolean);
  const { text, map } = newPrompt(list);
  const ok = copyText(text); // first, while the tap still counts as permission
  const d = { text, map, at: Date.now() };
  openPaste(d, await ok);
  await store.setMeta(DRAFT, d).catch(() => {});
}

function openChoose() {
  openSheet({ title: T.sliceTitle, build(s) {
    const all = [...store.goals('now'), ...store.goals('later')];
    const on = new Set(all.filter(g => !g.steps.length).map(g => g.id));
    const go = btn(' ', { kind: 'main', icon: 'copy', cls: 'wide', k: 'go', onclick: () => on.size && copyPromptFor([...on]) });
    const draw = () => {
      go.querySelector('span').textContent = T.s1Go(on.size); go.disabled = !on.size;
      swap(s.body, h('h2', null, T.s1), all.length > 1 && h('div', { class: 'row' },
          btn(on.size === all.length ? T.s1None : T.s1All, { k: 'all', kind: 'quiet', onclick: () => { const full = on.size === all.length; all.forEach(g => full ? on.delete(g.id) : on.add(g.id)); draw(); } })),
        h('ul', { class: 'picks' }, all.map(g => h('li', null, h('label', { class: 'step' },
          h('input', { type: 'checkbox', class: 'tick', checked: on.has(g.id), 'data-k': 'p' + g.id, onchange: e => { e.target.checked ? on.add(g.id) : on.delete(g.id); draw(); } }),
          h('span', null, g.title, g.steps.length > 0 && h('small', null, T.s1Has(g.steps.length))))))));
    };
    if (!all.length) { s.body.append(h('p', null, T.s1Empty)); return; }
    draw(); s.foot.append(go);
  } });
}

function openPaste(d, copied) {
  openSheet({ title: T.s2, build(s) {
    const state = h('p', { class: 'state', role: 'status' });
    const full = h('textarea', { class: 'prompt', readonly: true, rows: 8, 'aria-label': T.promptLabel, value: d.text });
    const show = h('details', null, h('summary', null, T.s2Show), full, btn(T.s2Select, { onclick: () => { full.focus(); full.select(); } }));
    const told = ok => { state.textContent = ok == null ? '' : ok ? T.s2Copied : T.s2NotCopied; state.hidden = ok == null; if (ok === false) show.open = true; };
    const err = h('p', { class: 'problem', role: 'alert', hidden: true });
    const box = h('textarea', { id: 'answer', rows: 5, 'aria-label': T.pasteLabel, autocomplete: 'off', spellcheck: 'false', oninput: () => { err.hidden = true; clearTimeout(wait); wait = setTimeout(keep, 400); } });
    // kept as soon as it is pasted: phones may close the app during the review
    let wait; const keep = () => { d.answer = box.value; store.getMeta(DRAFT).then(x => x && x.at === d.at && store.setMeta(DRAFT, { text: d.text, map: d.map, at: d.at, answer: d.answer })).catch(() => {}); };
    const check = () => {
      try {
        if (d.review && d.review.text === box.value && d.review.r.at < d.review.r.results.length) { err.hidden = true; return openReview(d.review.r); } // back to where the person was, with their changes
        const r = parseAnswer(box.value, d.map);
        r.results = r.results.filter(x => store.goal(x.goalId));
        if (!r.results.length) throw Object.assign(new Error(), { code: 'noGoals' });
        err.hidden = true; hush(); keep(); d.review = { text: box.value, r }; openReview(r);
      } catch (e) { err.textContent = T.sliceErr[e.code] || T.sliceErr.badJson; err.hidden = false; err.scrollIntoView({ block: 'center' }); }
    };
    told(copied);
    // a pasted answer stays if the person goes back
    box.value = d.answer || '';
    s.onclose = () => { clearTimeout(wait); keep(); };
    s.body.append(state, h('ol', { class: 'how' }, T.s2List.map(t => h('li', null, t))),
      h('div', { class: 'row' }, btn(T.s2Copy, { icon: 'copy', onclick: async () => { renew(d); full.value = d.text; const ok = await copyText(d.text); told(ok); if (ok) say(T.s2Copied); } })), show,
      h('h2', null, T.s3),
      btn(T.pasteBtn, { icon: 'paste', kind: 'main', cls: 'wide', onclick: async () => {
        try { const t = await navigator.clipboard.readText(); box.value = t; check(); } catch { say(T.pasteNo); box.focus(); }
      } }), box, err, h('div', { class: 'row' }, btn(T.s3Go, { icon: 'next', k: 'go', onclick: check })));
    if (copied == null) s.body.append(btn(T.startOver, { kind: 'quiet', icon: 'back', onclick: () => closeSheets() }));
  } });
}

function openReview(r) {
  let i = r.at ||= 0;
  const kept = r.kept ||= [], answered = r.answered ||= [];
  openSheet({ title: T.sliceTitle, build(s) {
    let keep = () => {}, over = false;
    s.onclose = () => keep();
    s.update = () => { if (over) end(); };
    const head = t => { s.title.textContent = t; };
    function next() { r.at = ++i; keep = () => {}; if (i < r.results.length) draw(); else end(); s.scroll.scrollTop = 0; s.title.focus({ preventScroll: true }); }
    function draw() {
      const x = r.results[i], g = store.goal(x.goalId);
      if (!g) return next();
      head(T.s4(i + 1, r.results.length));
      const e = x.edit || {};
      let steps = [...(e.steps || x.steps)], useRepeat = e.useRepeat ?? (!!x.suggestedRepeat && !g.repeat), useDeadline = e.useDeadline ?? (!!x.suggestedDeadline && !g.deadline);
      const ol = h('ol', { class: 'steps review' });
      const rows = () => swap(ol, steps.map((t, j) => h('li', null, h('div', { class: 'step-line' },
        textBox({ value: t, label: T.stepText(j + 1), k: 'rv' + j, max: 160, oneLine: true, onsave: v => { steps[j] = v; } }), iconBtn(T.del(j + 1), 'trash', () => { read(); steps.splice(j, 1); rows(); })))));
      const read = () => { steps = [...ol.querySelectorAll('textarea')].map(t => t.value); };
      rows();
      const toggle = (label, on, set) => h('label', { class: 'step' }, h('input', { type: 'checkbox', class: 'tick', checked: on, onchange: e => set(e.target.checked) }), h('span', null, label));
      const told = (key, label) => !!(x[key] || (x.steps.length && g[key])) && textBox({ value: e[key] ?? (g[key] || x[key]), label, rows: 2, max: 300, k: 'rv-' + key });
      const vision = told('vision', T.vision), from = told('start', T.where);
      // the person's own words stay; what the AI understood is offered beside them
      const part = (key, label, box) => {
        const other = g[key] && x[key] && x[key] !== g[key] && h('div', { class: 'other' }, h('p', null, h('strong', null, T.understood + ' '), x[key]),
          btn(T.useThis, { k: 'use-' + key, 'aria-label': `${T.useThis}: ${label}`, onclick: () => { box.value = x[key]; box.dispatchEvent(new Event('input', { bubbles: true })); other.remove(); box.focus({ preventScroll: true }); } }));
        return h('div', { class: 'told' }, h('h3', null, label), box, other && box.value !== x[key] && other);
      };
      const ans = x.question && textBox({ value: e.answer ?? (from ? '' : g.start), label: T.answer, hint: T.answerHint, rows: 2, k: 'answer' });
      keep = () => { if (x.steps.length) read(); x.edit = { steps, useRepeat, useDeadline, vision: vision ? vision.value : undefined, start: from ? from.value : undefined, answer: ans ? ans.value : undefined }; };
      s.body.replaceChildren(...[steps.length > 0 && g.steps.length > 0 && h('p', { class: 'replaces' }, T.sReplace(g.steps.length)), h('h2', { class: 'big' }, g.title), vision && part('vision', T.vision, vision), from && part('start', T.where, from), x.steps.length > 0 && h('h3', null, T.steps), x.note && h('p', { class: 'tip' }, x.note),
        steps.length ? ol : !x.question && !x.note && h('p', null, T.sSmall),
        x.suggestedRepeat && toggle(T.useRepeat(x.suggestedRepeat), useRepeat, v => { useRepeat = v; }),
        x.suggestedDeadline && toggle(T.useDate(nice(x.suggestedDeadline)), useDeadline, v => { useDeadline = v; }),
        x.question && h('div', { class: 'ask' }, h('p', { class: 'question' }, h('strong', null, T.aiAsks + ': '), x.question), ans)].filter(Boolean));
      s.foot.replaceChildren(h('div', { class: 'two' }, btn(T.skip, { onclick: next }),
        btn(x.steps.length ? T.accept : T.acceptNo, { kind: 'main', icon: 'check', k: 'keep', onclick: () => guard(async () => {
          if (x.steps.length) read();
          const clean = steps.map(t => t.trim()).filter(Boolean);
          const { steps: oldSteps, repeat, deadline, start: oldStart, vision: oldVision, aiNote, aiQuestion } = store.goal(g.id);
          await applyResult(x, { steps: clean, useRepeat, useDeadline, vision: vision ? vision.value : undefined, start: from ? from.value : undefined });
          const a = ans && ans.value.trim();
          if (a && a !== g.start) { await store.updateGoal(g.id, { start: [from && from.value.trim(), a].filter(Boolean).join(' ') }); answered.push(g.id); }
          kept.push(g.id); next();
          say(T.sKept(g.title), T.undo, () => guard(async () => {
            await store.updateGoal(g.id, { steps: oldSteps, repeat, deadline, start: oldStart, vision: oldVision, aiNote, aiQuestion });
            for (const l of [kept, answered]) if (l.includes(g.id)) l.splice(l.indexOf(g.id), 1);
            if (over) end();
          }));
        }) })));
    }
    function end() {
      over = true;
      head(T.sDone(kept.length));
      if (kept.length) store.setMeta(DRAFT, null).catch(() => {});
      s.body.replaceChildren(...[kept.length > 0 && h('ul', { class: 'pickers' }, kept.map(store.goal).filter(Boolean).map(g => h('li', { class: 'picker' },
        h('span', { class: 'goal-text' }, h('strong', null, g.title), g.steps.find(q => !q.done) && h('span', null, T.sFirst + ' ' + g.steps.find(q => !q.done).text)),
        g.status === 'later' ? btn(T.start, { icon: 'next', k: 'st' + g.id, 'aria-label': `${T.start}: ${g.title}`, onclick: () => start(g.id) }) : h('span', { class: 'going' }, T.sGoing)))),
        kept.length > 0 && h('p', { class: 'soft' }, T.sDoneText), r.missing.length > 0 && h('p', null, T.missing(r.missing.length)),
        answered.length > 0 && h('div', { class: 'ask' }, h('p', null, T.sAskText), btn(T.sAsk, { icon: 'copy', onclick: async () => { const ids = [...answered]; const list = ids.map(store.goal).filter(Boolean); const { text, map } = newPrompt(list); const ok = await copyText(text); const d = { text, map, at: Date.now() }; await store.setMeta(DRAFT, d).catch(() => {}); await closeSheets(2); openPaste(d, ok); } }))].filter(Boolean));
      s.foot.replaceChildren(btn(T.toGoals, { kind: 'main', cls: 'wide', onclick: () => closeAll() }));
    }
    draw();
  } });
}
