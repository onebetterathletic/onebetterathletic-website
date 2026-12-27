// Calum's side of habits: the month at a glance for one client, and picking which habits they work on.
import { coachSave } from './api.js';
import { daysText } from './client.js';
import { AUTO, autoName, habitIcon, habitList, habitsOf, key, running } from './habits.js';
import { doc, find, pct } from './roster.js';
import { empty, go, lineChart, on, render, toast } from './ui.js';
import { addDays, addMonths, clone, DAYS, dayName, firstName, html, icon, nice, num, today, toDate, uid } from './util.js';

const WEEKNIGHTS = [0, 1, 2, 3];
const IDEAS = [
  ['Food', [['Protein at every meal', 'A palm-sized serve at breakfast, lunch and dinner.'], ['Two pieces of fruit', 'Fresh or frozen, whatever you like.'], ['Real food only', 'Nothing from a packet with a long list of ingredients.'], ['Eat every meal on the plan', 'Tick each one off as you go.', { auto: 'meals', need: 'diet' }], ['Dinner before 8pm', 'Gives you time to digest before you sleep.'], ['Prep tomorrow’s food', 'Pack lunch before you go to bed.'], ['No alcohol', 'Monday to Thursday. Weekends are up to you.', { days: WEEKNIGHTS }]]],
  ['Water and sleep', [[autoName('water', 3), 'Keep a bottle with you. Log it on your home page.', { auto: 'water', n: 3 }], [autoName('sleep', 7), 'Add your hours when you wake up.', { auto: 'sleep', n: 7 }], ['In bed by 10:30', 'Set an alarm for 10 so it doesn’t creep up on you.'], ['Phone down 2 hours before bed', 'Charge it in another room so you’re not tempted.']]],
  ['Moving', [['Walk 8,000 steps', 'A walk after dinner usually gets you there.'], ['Stretch for 10 minutes', 'Hips, hamstrings and upper back.'], ['Get outside in the morning', 'Ten minutes of daylight before work.']]],
  ['Staying on top of it', [['Plan tomorrow', 'Write down your main jobs and when you’ll train.'], ['Read 10 pages', 'Paper, not your phone.'], ['Weigh in', 'First thing, before breakfast.', { auto: 'weight', days: [0, 2, 4] }]]],
].map(([name, list]) => [name, list.map(([n, note, more]) => ({ name: n, note, days: null, ...more }))]);
const MOST = 8;
const same = (a, b) => a.auto && a.auto === b.auto || a.name.trim().toLowerCase() === b.name.trim().toLowerCase();

/* ---------- One client's habits ---------- */
let back = 0; // months back from this one
export function habitsTab(c, f, extra) {
  if (extra === 'edit') return editor(c);
  const id = c.user.id, H = habitsOf(c.docs), name = firstName(c.user.name), edit = `#/client/${id}/habits/edit`;
  if (!H.list.length) return html`${empty('No habits yet', `Pick three or four for ${name} to start with. They tick them off on their home page and you see every day here.`)}<a class="btn wide-sm" href="${edit}">Pick their habits</a>`;
  const due = H.on(H.now), week = H.tally(addDays(H.now, -7), addDays(H.now, -1)), month = H.tally(addDays(H.now, -28), addDays(H.now, -1)), points = H.trend(182), tile = (l, v, note) => html`<div class="tile"><dt>${l}</dt><dd>${v}</dd>${note ? html`<small>${note}</small>` : ''}</div>`, of = t => t.due ? `${t.done} of ${t.due}` : '';
  const says = !H.began ? `${name} hasn’t ticked one yet. Nothing counts as missed until the first tick.` : month.days >= 27 && month.share >= 0.8 ? `${name} has kept this up for four weeks. A good time to add one, or make one harder.` : month.days >= 14 && month.share < 0.5 ? 'Less than half are getting done. Fewer habits, or easier ones, might stick better.' : '';
  return html`<section class="prog-head"><div><h2>${H.open.length} ${H.open.length === 1 ? 'habit' : 'habits'}</h2><p>${H.began ? `Ticking since ${nice(H.began, { day: 'numeric', month: 'long' })}` : 'Not started yet'}</p></div><a class="btn btn--small" href="${edit}">${icon('edit')} Change habits</a></section>
    ${says ? html`<p class="hint">${says}</p>` : ''}
    <dl class="tiles">${tile('Today', html`${due.filter(h => H.done(h, H.now)).length}<small> of ${due.length}</small>`)}${tile('Last 7 days', pct(week.share), of(week))}${tile('Last 4 weeks', pct(month.share), of(month))}${tile('Days with every habit done', html`${month.whole}<small> of ${month.days}</small>`, 'Last 4 weeks')}</dl>
    ${matrix(c, H)}
    <section><div class="sec-head"><h2>Consistency</h2></div><div class="card pad">${points.length > 1 ? html`${lineChart(points, { wide: true, whole: true, label: 'Habits done, 7 days at a time', fmt: v => `${v}%` })}<p class="muted small">Each point is the share of habits done over the seven days before it.</p>` : html`<p class="muted">The line starts after their first full week.</p>`}</div></section>`;
}
/** Habits down the side, every day of the month across the top. */
function matrix(c, H) {
  const now = `${H.now.slice(0, 8)}01`, first = [H.began || H.now, ...H.list.map(h => h.plan[0].from)].sort()[0], oldest = (toDate(now).getFullYear() - toDate(first).getFullYear()) * 12 + toDate(now).getMonth() - toDate(first).getMonth();
  const at = Math.min(back, Math.max(0, oldest)), from = addMonths(now, -at), to = addDays(addMonths(from, 1), -1), days = Array.from({ length: toDate(to).getDate() }, (_, i) => addDays(from, i)), rows = H.list.filter(h => running(h) || days.some(d => !['off', 'later'].includes(H.state(h, d))));
  const cls = d => [d === H.now ? 'is-now' : '', dayName(d) === 'Mon' && d !== from ? 'is-mon' : ''].join(' '), said = { done: 'done', missed: 'missed', today: 'still to do', later: 'coming up' };
  // On a phone the table is wider than the screen, so it opens on today.
  queueMicrotask(() => { const box = document.querySelector('.hm-scroll'), cell = box?.querySelector('th.is-now'); if (cell && box.scrollWidth > box.clientWidth) box.scrollLeft = cell.offsetLeft + 64 - box.clientWidth; });
  return html`<section><div class="sec-head"><h2>${nice(from, { month: 'long', year: 'numeric' })}</h2><div class="pager"><button class="iconbtn" id="hm-back" data-do="habitMonth" data-n="${at + 1}" aria-label="Month before" ${at >= oldest ? 'disabled' : ''}>${icon('left')}</button><button class="iconbtn" id="hm-next" data-do="habitMonth" data-n="${at - 1}" aria-label="Month after" ${at ? '' : 'disabled'}>${icon('right')}</button></div></div>
    <div class="card pad"><div class="scroll hm-scroll"><table class="hm"><thead><tr><td></td>${days.map(d => html`<th scope="col" class="${cls(d)}"><small>${dayName(d)[0]}</small>${toDate(d).getDate()}</th>`)}<th scope="col" class="hm-sum">Done</th></tr></thead>
      <tbody>${rows.map(h => { const t = H.tally(from, to, [h]), stop = !running(h) && h.plan.at(-1).from; const n = stop ? 0 : H.inRow(h); return html`<tr><th scope="row"><span>${icon(habitIcon(h.name), 'lead')}<span>${h.name}<small>${stop ? `Stopped ${nice(stop)}` : n > 1 ? `${n} in a row` : daysOf(h.plan.at(-1).days)}</small></span></span></th>${days.map(d => { const s = H.state(h, d); return html`<td class="${cls(d)}">${s === 'off' ? html`<i class="off"></i>` : html`<i class="${s}" role="img" aria-label="${nice(d)}: ${said[s]}" title="${nice(d)}, ${said[s]}">${s === 'done' ? icon('check') : ''}</i>`}</td>`; })}<td class="hm-sum"><b>${pct(t.share)}</b><small>${t.due ? `${t.done} of ${t.due}` : ''}</small></td></tr>`; })}</tbody>
      <tfoot><tr><th scope="row">Each day</th>${days.map(d => { const all = rows.map(h => H.state(h, d)).filter(s => ['done', 'missed', 'today'].includes(s)), n = all.filter(s => s === 'done').length; return html`<td class="${cls(d)}">${all.length ? html`<span class="hm-bar" role="img" aria-label="${nice(d)}: ${n} of ${all.length}" title="${nice(d)}, ${n} of ${all.length}"><i style="height:${Math.round(n / all.length * 100)}%"></i></span>` : ''}</td>`; })}<td class="hm-sum"></td></tr></tfoot></table></div>
      ${key(['done', 'missed', 'today', 'later', 'off'])}</div></section>`;
}
const daysOf = days => !days || days.length === 7 ? 'Every day' : daysText(days);

/* ---------- Picking them ---------- */
let draft = null; // { id, list, dirty }
export const unsavedHabits = () => !!draft?.dirty;
const openDraft = c => draft?.id === c.user.id ? draft : draft = { id: c.user.id, dirty: false, list: habitList(c.docs).filter(running).map(h => ({ id: h.id, name: h.name, note: h.note || '', auto: h.auto, days: clone(h.plan.at(-1).days || null), n: h.plan.at(-1).n })) };
function editor(c) {
  const d = openDraft(c), name = firstName(c.user.name), full = d.list.length >= MOST, ideas = IDEAS.map(([g, list]) => [g, list.filter(x => (x.need !== 'diet' || doc(c, 'diet')) && !d.list.some(h => same(h, x)))]).filter(g => g[1].length);
  return html`<div class="cols cols--habits"><section><div class="sec-head"><h2>${name}’s habits</h2><span>${d.list.length > 4 ? 'Three or four is easier to stick to' : ''}</span></div>
      ${d.list.length ? d.list.map((h, i) => { const auto = AUTO[h.auto]; return html`<article class="card pad stack hedit"><header>${icon(habitIcon(h.name), 'lead')}${auto?.words ? html`<label for="ht-${h.id}">${auto.words[0]}<input id="ht-${h.id}" value="${h.n}" inputmode="decimal" autocomplete="off" data-select data-input="habitField" data-i="${i}" data-f="n">${auto.words[1]}</label>` : html`<input id="hi-${h.id}" value="${h.name}" maxlength="60" autocomplete="off" aria-label="Habit" placeholder="Walk after dinner" data-input="habitField" data-i="${i}" data-f="name">`}<button class="iconbtn" data-do="dropHabit" data-i="${i}" aria-label="Take out ${h.name || 'this habit'}">${icon('close')}</button></header>
          <label>What they read under it<input id="ho-${h.id}" value="${h.note}" maxlength="140" autocomplete="off" placeholder="How to do it, or why it matters" data-input="habitField" data-i="${i}" data-f="note"></label>
          <fieldset><legend>Days: ${daysOf(h.days).toLowerCase().replace(/\b(mon|tue|wed|thu|fri|sat|sun)\b/g, x => x[0].toUpperCase() + x.slice(1))}</legend><div class="daypick">${DAYS.map((x, j) => html`<label><input type="checkbox" id="hd-${h.id}-${j}" data-change="habitDay" data-i="${i}" data-d="${j}" ${!h.days || h.days.includes(j) ? 'checked' : ''}><span>${x}</span></label>`)}</div></fieldset>
          ${auto ? html`<p class="muted small">${auto.how}</p>` : ''}</article>`; }) : empty('Pick three or four to start', `Tap one from the list, or write your own. ${name} sees them as soon as you save.`)}
      <button class="btn btn--line" data-do="addHabit" ${full ? 'disabled' : ''}>${icon('plus')} Write your own</button></section>
    <section><div class="sec-head"><h2>Ideas</h2><span>${full ? 'Eight is the most' : 'Tap to add'}</span></div><div class="card pad stack ideas">${ideas.map(([g, list]) => html`<div><h3>${g}</h3><div>${list.map(x => html`<button data-do="addHabit" data-name="${x.name}" ${full ? 'disabled' : ''}>${icon(habitIcon(x.name))}<span>${x.name}${x.auto || x.days ? html`<small>${[x.days && daysOf(x.days), x.auto && 'Ticks itself'].filter(Boolean).join('. ')}</small>` : ''}</span>${icon('plus')}</button>`)}</div></div>`)}</div></section></div>
    <div class="savebar"><button class="btn" data-do="saveHabits" data-id="${c.user.id}">Save for ${name}</button><button class="btn btn--line" data-do="leaveHabits" data-id="${c.user.id}">Cancel</button></div>`;
}
/** What he picked, written over what was there. Days already behind them keep the plan they had. */
export function mergeHabits(old, picked, now = today()) {
  const alike = (a, b) => JSON.stringify([a.days || null, a.n ?? null, !!a.off]) === JSON.stringify([b.days || null, b.n ?? null, !!b.off]);
  const put = (plan, line) => { const last = plan.at(-1), rest = last?.from === now ? plan.slice(0, -1) : plan; return last && alike(last, line) ? plan : rest.length && alike(rest.at(-1), line) ? rest : [...rest, line]; };
  const list = picked.map(p => {
    const had = old.find(h => h.id === p.id) || old.find(h => !running(h) && same(h, p) && !picked.some(x => x.id === h.id)), line = { from: now, days: p.days?.length === 7 ? null : p.days || null, ...(p.n != null && { n: p.n }) };
    return { id: had?.id || p.id, name: p.name.trim(), note: p.note.trim(), ...(p.auto && { auto: p.auto }), plan: put(had?.plan || [], line) };
  });
  const gone = old.filter(h => !list.some(x => x.id === h.id)).map(h => running(h) ? { ...h, plan: put(h.plan, { from: now, off: true }) } : h).filter(h => h.plan.some(p => !p.off));
  return [...list, ...gone];
}
on({
  habitMonth(el) { back = Math.max(0, +el.dataset.n); render(); },
  addHabit(el) {
    const x = IDEAS.flatMap(g => g[1]).find(i => i.name === el.dataset.name), id = uid();
    draft.list.push({ id, name: x?.name || '', note: x?.note || '', auto: x?.auto, days: clone(x?.days || null), n: x?.n });
    draft.dirty = true; render();
    if (!x) document.getElementById(`hi-${id}`)?.focus();
  },
  dropHabit(el) { draft.list.splice(+el.dataset.i, 1); draft.dirty = true; render(); },
  habitField(el) {
    const h = draft.list[+el.dataset.i], f = el.dataset.f;
    draft.dirty = true;
    if (f === 'n') { const n = num(el.value); if (n > 0 && n <= 24) { h.n = n; h.name = autoName(h.auto, n); } } else h[f] = el.value;
  },
  habitDay(el) {
    const h = draft.list[+el.dataset.i], d = +el.dataset.d, days = h.days || DAYS.map((_, i) => i), next = el.checked ? [...days, d].sort((a, b) => a - b) : days.filter(x => x !== d);
    if (!next.length) toast('It needs at least one day'); else { h.days = next.length === 7 ? null : next; draft.dirty = true; }
    render();
  },
  async saveHabits(el) {
    const c = find(el.dataset.id), blank = draft.list.find(h => !h.name.trim());
    if (blank) { document.getElementById(`hi-${blank.id}`)?.focus(); return toast('Give that habit a name first'); }
    await coachSave(c, 'habits', 'main', { list: mergeHabits(habitList(c.docs), draft.list) });
    draft = null; go(`#/client/${c.user.id}/habits`); toast(`Saved. ${firstName(c.user.name)} sees them on their home page`);
  },
  leaveHabits(el) { draft = null; go(`#/client/${el.dataset.id}/habits`); },
});
