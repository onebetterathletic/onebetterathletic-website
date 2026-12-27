// Calum's library: his training programs and meal plans, to look at, change and give to clients.
import { S, call, setLocal } from './api.js';
import { recipesView, setDiet, shoppingView } from './eat.js';
import { dietSummary, mealById } from './food.js';
import { SHELF, summary } from './pack.js';
import { sessionTable } from './plan.js';
import { active, avatar, doc, planOf } from './roster.js';
import { weeksText } from './training.js';
import { empty, on, render, seg, sheet } from './ui.js';
import { clone, DAYS, html, icon, sum } from './util.js';

export const GROUPS = ['Athletes', 'Men', 'Women', 'Conditioning', 'Injury'], LEVELS = ['Beginner', 'Intermediate', 'Experienced'];

/* Saved programs and meal plans come as a short summary, because a long one is big. The whole thing is fetched the first time it's opened. */
const whole = new Map(), going = new Map();
async function fetchWhole(kind, id) {
  const key = kind + ':' + id;
  if (!whole.has(key)) {
    if (!going.has(key)) going.set(key, call('GET', `/${kind}/${id}`).then(r => whole.set(key, r.program || r.diet)).finally(() => going.delete(key)));
    await going.get(key);
  }
  return whole.get(key);
}
export const wholeProgram = id => fetchWhole('template', id), wholeDiet = id => fetchWhole('dietplan', id);
export const hasWhole = (kind, id) => whole.has(kind + ':' + id), getWhole = (kind, id) => whole.get(kind + ':' + id);
export async function saveTemplate(id, P) { await call('PUT', '/doc', { kind: 'template', id, data: P }); whole.set('template:' + id, clone(P)); setLocal(S.templates, 'template', id, summary(P)); }
export async function saveDietPlan(id, D) { await call('PUT', '/doc', { kind: 'dietplan', id, data: D }); whole.set('dietplan:' + id, clone(D)); setLocal(S.diets, 'dietplan', id, dietSummary(D)); }
export async function dropSaved(kind, id) { await call('DELETE', `/${kind}/${id}`); whole.delete(kind + ':' + id); const k = kind === 'template' ? 'templates' : 'diets'; S[k] = S[k].filter(t => t.id !== id); }
export const withoutShelf = P => Object.fromEntries(Object.entries(P).filter(([k]) => !SHELF.includes(k)));

/* ---------- The list ---------- */
const daysText = ts => { const all = ts.flatMap(t => t.data.days), min = Math.min(...all), max = Math.max(...all); return `${min === max ? max : `${min} to ${max}`} ${max === 1 ? 'day' : 'days'} a week`; };
export const shape = t => `${t.weeks} ${t.weeks === 1 ? 'week' : 'weeks'}, ${daysText([{ data: t }])}`;
/** Every program by section and name, with its levels and blocks in order. His own one-offs have no section. */
export function shelves() {
  const typed = S.templates.filter(t => t.data.type), at = l => (LEVELS.indexOf(l) + 1) || 9;
  const groups = [...new Set([...typed.map(t => t.data.group || 'Other').filter(g => !GROUPS.includes(g)), ...GROUPS])];
  return { own: S.templates.filter(t => !t.data.type).sort((a, b) => a.data.name.localeCompare(b.data.name)),
    groups: groups.map(group => { const inIt = typed.filter(t => (t.data.group || 'Other') === group);
      return { group, types: [...new Set(inIt.map(t => t.data.type))].sort((a, b) => a.localeCompare(b)).map(type => { const mine = inIt.filter(t => t.data.type === type).sort((a, b) => at(a.data.level) - at(b.data.level) || (a.data.part || 1) - (b.data.part || 1));
        return { type, levels: [...new Set(mine.map(t => t.data.level || ''))].map(level => ({ level, list: mine.filter(t => (t.data.level || '') === level) })) }; }) }; }).filter(g => g.types.length) };
}
/** "Weeks 5–8" for the second block, going by the blocks before it. A list that starts at block 3 starts at week 9. */
const before = (list, i) => ((list[0].data.part || 1) - 1) * list[0].data.weeks + sum(list.slice(0, i).map(t => t.data.weeks)), span = (list, i) => weeksText(before(list, i) + 1, before(list, i) + list[i].data.weeks);
export function programTitle(t) { return t.type ? [t.type, t.level].filter(Boolean).join(', ') : t.name; }

const open = new Set(), weekOn = new Map();
let find = '', tab = 'plan';
/** `pick` is set when he's choosing a block for a client: { label, act }. */
export function programShelves(pick = null) {
  const { groups, own } = shelves(), hide = (...words) => find && !words.join(' ').toLowerCase().includes(find) ? 'hidden' : '';
  return html`<div class="row-between wrap"><p class="muted">${S.templates.length} programs. Open a level, then a block.</p><input id="pfind" type="search" class="find" data-input="findProgram" value="${find}" placeholder="Find a program" aria-label="Find a program"></div>
    ${groups.map(g => html`<section class="shelf" data-shelf><div class="sec-head"><h2>${g.group}</h2></div>${g.types.map(t => html`<article class="card ptype" data-name="${`${t.type} ${g.group}`.toLowerCase()}" ${hide(t.type, g.group)}><h3>${t.type}</h3>${t.levels.map(l => level(t.type, l, pick))}</article>`)}</section>`)}
    ${own.length ? html`<section class="shelf" data-shelf><div class="sec-head"><h2>${groups.length ? 'Your own' : 'Saved programs'}</h2></div>${own.map(t => html`<article class="card ptype" data-name="${t.data.name.toLowerCase()}" ${hide(t.data.name)}>${blockRow(t, t.data.name, shape(t.data), pick)}</article>`)}</section>` : ''}`;
}
function level(type, { level: l, list }, pick) {
  if (!l) return list.map((t, i) => blockRow(t, list.length > 1 ? `Block ${i + 1}` : span(list, i), `${list.length > 1 ? span(list, i) + ', ' : ''}${daysText([t])}`, pick, before(list, i)));
  const key = `${type}|${l}`, on = open.has(key);
  return html`<div class="lvlrow"><button class="foldbtn" data-do="fold" data-k="${key}" aria-expanded="${String(on)}"><b>${l}</b><span>${list.length} ${list.length === 1 ? 'block' : 'blocks'}, ${daysText(list)}</span>${icon('right')}</button>${on ? html`<div class="blocks">${list.map((t, i) => blockRow(t, `Block ${t.data.part || i + 1}`, span(list, i), pick, before(list, i)))}</div>` : ''}</div>`;
}
function blockRow(t, name, sub, pick, before = 0) {
  const key = 't:' + t.id, on = open.has(key);
  return html`<div class="blockrow"><div class="foldline"><button class="foldbtn" data-do="fold" data-k="${key}" data-id="${t.id}" aria-expanded="${String(on)}"><b>${name}</b><span>${sub}</span>${icon('right')}</button>${pick ? html`<button class="btn btn--small" data-do="${pick.act}" data-id="${t.id}">${pick.label}</button>` : ''}</div>${on ? blockView(t, pick, before) : ''}</div>`;
}
function blockView(t, pick, before) {
  if (!hasWhole('template', t.id)) return html`<p class="muted pad">Opening it…</p>`;
  const P = getWhole('template', t.id), last = Math.max(...P.phases.map(p => p.to)), at = Math.min(weekOn.get(t.id) || 1, last), ph = P.phases.find(p => at >= p.from && at <= p.to) || P.phases[0], short = P.phases.some(p => p.days.some(d => d.exercises.some(e => /weighted|bodyweight|^band$/i.test(e.load))));
  const name = p => weeksText(p.from + before, p.to + before);
  return html`<div class="blockview">${pick ? '' : html`<div class="prog-btns"><button class="btn btn--small" data-do="giveProgram" data-id="${t.id}">Give to a client</button><a class="btn btn--small btn--line" href="#/template/${t.id}">${icon('edit')} Edit</a><button class="btn btn--small btn--line" data-do="copyProgram" data-id="${t.id}">Make a copy</button></div>`}
    ${P.notes?.length ? html`<ul class="tips">${P.notes.map(n => html`<li>${n}</li>`)}</ul>` : ''}
    ${P.phases.length > 1 ? html`<div class="seg" role="tablist">${P.phases.map(p => html`<button role="tab" id="wk-${t.id}-${p.from}" aria-selected="${String(p === ph)}" data-do="showWeek" data-id="${t.id}" data-k="${p.from}">${name(p)}</button>`)}</div>` : ''}
    ${short ? html`<p class="muted small">W is weighted, W+ is heavier, BW is bodyweight, B is a band.</p>` : ''}
    <div class="sessions">${ph.days.map((d, i) => sessionTable(d, name(ph), i + 1))}</div></div>`;
}

/* ---------- Meal plans ---------- */
export const weekTable = d => html`<div class="card scroll"><table class="tbl plan"><thead><tr>${['Day', ...d.slots, 'Calories', 'Protein'].map(n => html`<th scope="col">${n}</th>`)}</tr></thead><tbody>${DAYS.map(x => { const ms = d.slots.map(s => mealById(d, d.week?.[x]?.[s]) || d.meals.find(m => m.slot === s)); return html`<tr><th scope="row">${x}</th>${ms.map(m => html`<td>${m ? html`<button class="linkbtn" data-do="openRecipe" data-id="${m.id}">${m.name}</button>` : ''}</td>`)}<td><b>${sum(ms.filter(Boolean).map(m => m.kcal)).toLocaleString('en-GB')}</b></td><td><b>${sum(ms.filter(Boolean).map(m => m.p))} g</b></td></tr>`; })}</tbody></table></div>
  ${d.notes?.length || d.tips?.length ? html`<ul class="tips">${[...(d.notes || []).map(([k, v]) => `${k}: ${v}`), ...(d.tips || [])].map(x => html`<li>${x}</li>`)}</ul>` : ''}`;
const dietLine = t => [t.targets.kcal && `${Number(t.targets.kcal).toLocaleString('en-GB')} kcal`, t.targets.p && `${t.targets.p} g protein`, `${t.meals} ${t.meals === 1 ? 'meal' : 'meals'}`].filter(Boolean).join(', ');
export const savedDiets = () => [...S.diets].sort((a, b) => (a.data.targets.kcal || 0) - (b.data.targets.kcal || 0) || a.data.name.localeCompare(b.data.name));
export const dietPicks = act => html`<ul class="list">${savedDiets().map(t => html`<li><button class="linkrow" data-do="${act}" data-id="${t.id}"><span><b>${t.data.name}</b><span>${dietLine(t.data)}</span></span>${icon('right', 'go')}</button></li>`)}</ul>`;
export function dietShelves() {
  const list = savedDiets();
  if (!list.length) return empty('No diet plans yet', 'Press New to paste one from Google Sheets or build one here.');
  return html`<p class="muted">${list.length} diet ${list.length === 1 ? 'plan' : 'plans'}. Load the closest one for a client, then change it for them. The one here stays as it is.</p>${list.map(t => { const key = 'd:' + t.id, on = open.has(key); return html`<article class="card ptype"><div class="blockrow"><button class="foldbtn" data-do="fold" data-k="${key}" data-diet="${t.id}" aria-expanded="${String(on)}"><b>${t.data.name}</b><span>${dietLine(t.data)}${t.data.about ? html`. ${t.data.about}` : ''}</span>${icon('right')}</button>${on ? dietView(t) : ''}</div></article>`; })}`;
}
function dietView(t) {
  if (!hasWhole('dietplan', t.id)) return html`<p class="muted pad">Opening it…</p>`;
  const d = getWhole('dietplan', t.id);
  return html`<div class="blockview"><div class="prog-btns"><button class="btn btn--small" data-do="giveDiet" data-id="${t.id}">Give to a client</button><a class="btn btn--small btn--line" href="#/dietplan/${t.id}">${icon('edit')} Edit</a><button class="btn btn--small btn--line" data-do="copyDietPlan" data-id="${t.id}">Make a copy</button></div>
    <dl class="tiles">${[['Calories', d.targets.kcal, ''], ['Protein', d.targets.p, ' g'], ['Carbs', d.targets.c, ' g'], ['Fat', d.targets.f, ' g'], ['Water', d.targets.water, ' L']].filter(x => x[1]).map(([l, v, u]) => html`<div class="tile"><dt>${l}</dt><dd>${Number(v).toLocaleString('en-GB')}<small>${u}</small></dd></div>`)}</dl>
    ${seg([['plan', 'Meal plan'], ['recipes', 'Recipes'], ['shopping', 'Shopping list']], tab, 'dietTab')}
    ${tab === 'plan' ? weekTable(d) : tab === 'recipes' ? html`<div class="recipe-cols">${recipesView(d)}</div>` : html`<div class="shop-cols">${shoppingView(d)}</div>`}</div>`;
}
/** Who to give it to. */
export function clientSheet(title, act, id, need, line) {
  const list = active().filter(c => !doc(c, 'membership') || planOf(c)?.can[need]);
  sheet(title, list.length ? html`<ul class="list">${list.map(c => html`<li><button class="linkrow" data-do="${act}" data-id="${id}" data-client="${c.user.id}">${avatar(c)}<span><b>${c.user.name}</b><span>${line(c)}</span></span>${icon('right', 'go')}</button></li>`)}</ul>` : empty('No clients for this yet', 'Add a client first, on a plan that has it.'));
}
export const showOnly = keys => { open.clear(); keys.forEach(k => open.add(k)); };
on({
  fold(el) {
    const { k, id, diet } = el.dataset, was = open.has(k);
    if (was) open.delete(k); else open.add(k);
    if (diet) setDiet(() => getWhole('dietplan', diet));
    render();
    if (!was && id && !hasWhole('template', id)) return wholeProgram(id).then(render);
    if (!was && diet && !hasWhole('dietplan', diet)) return wholeDiet(diet).then(render);
  },
  showWeek(el) { weekOn.set(el.dataset.id, +el.dataset.k); render(); },
  dietTab(el) { tab = el.dataset.k; render(); },
  findProgram(el) { find = el.value.trim().toLowerCase(); document.querySelectorAll('.ptype[data-name]').forEach(r => { r.hidden = !r.dataset.name.includes(find); }); document.querySelectorAll('[data-shelf]').forEach(s => { s.hidden = !s.querySelector('.ptype:not([hidden])'); }); },
});
