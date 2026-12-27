// Calum's diet plans and meals: a card for each plan, a page to go through one, and the meals library.
import { S, call, setLocal } from './api.js';
import { prepView } from './prep.js';
import { recipe, recipesView, setDiet, shoppingView } from './eat.js';
import { mealById, recipeGaps } from './food.js';
import { guide } from './guide.js';
import { getWhole, hasWhole, wholeDiet } from './library.js';
import { bigPhoto, photoUrl, thumb } from './mealpics.js';
import { empty, on, render, seg, sheet, toast } from './ui.js';
import { clone, DAYS, html, icon, sum } from './util.js';

const big = n => Number(n || 0).toLocaleString('en-GB');
const mealAt = (d, day, slot) => mealById(d, d.week?.[day]?.[slot]) || d.meals.find(m => m.slot === slot);
const dayMeals = (d, day) => d.slots.map(s => [s, mealAt(d, day, s)]).filter(x => x[1]);

/* ---------- the plans ---------- */
const GROUPS = ['Lose fat', 'Maintain', 'Build muscle', 'Athletes', 'Gluten free and dairy free'], NOTES = { 'Lose fat': 'Under what they burn, with the protein kept high.', Maintain: 'Hold the same weight and train well.', 'Build muscle': 'A bit over what they burn.', Athletes: 'More carbs, for people who train hard most days.' };
const macros = t => html`<dl class="dmac"><div><dt>Protein</dt><dd>${t.p || '–'}<small> g</small></dd></div><div><dt>Carbs</dt><dd>${t.c || '–'}<small> g</small></dd></div><div><dt>Fat</dt><dd>${t.f || '–'}<small> g</small></dd></div></dl>`;
const carbNote = t => t?.share ? `${t.share}% of carbs before and after ${t.when === 'morning' ? 'morning ' : ''}training` : '';
const card = ({ id, data: d }) => html`<li><a class="dcard" href="#/programs/diet/${id}"><span class="dpics dpics--${Math.min(3, d.photos?.length || 0)}">${d.photos?.length ? d.photos.slice(0, 3).map(k => html`<img src="${photoUrl(k)}" alt="" loading="lazy" decoding="async">`) : html`<img src="/app/img/food.webp" alt="" loading="lazy">`}<em>${big(d.targets.kcal)} kcal</em></span><span class="dbody"><b>${d.name}</b>${macros(d.targets)}${carbNote(d.train) ? html`<span class="dcarb">${carbNote(d.train)}</span>` : ''}${d.about ? html`<span class="dabout">${d.about}</span>` : ''}</span></a></li>`;
export function dietCards() {
  if (!S.diets.length) return empty('No diet plans yet', 'Press New to paste one from Google Sheets or build one here.');
  const groups = [...GROUPS, ...new Set(S.diets.map(t => t.data.group || 'Your own').filter(g => !GROUPS.includes(g)))];
  return html`${guide()}${groups.map(g => { const list = S.diets.filter(t => (t.data.group || 'Your own') === g).sort((a, b) => (a.data.targets.kcal || 0) - (b.data.targets.kcal || 0) || a.data.name.localeCompare(b.data.name)); return list.length ? html`<section><div class="sec-head"><h2>${g}</h2>${NOTES[g] ? html`<span>${NOTES[g]}</span>` : ''}</div><ul class="dcards">${list.map(card)}</ul></section>` : ''; })}`;
}

/** The week with a photo for every meal. */
const weekGrid = d => html`<div class="card scroll"><table class="tbl plan wkpics"><thead><tr>${['Day', ...d.slots, 'Calories', 'Protein', 'Carbs', 'Fat'].map(n => html`<th scope="col">${n}</th>`)}</tr></thead><tbody>${DAYS.map(x => { const ms = dayMeals(d, x).map(m => m[1]), all = k => sum(ms.map(m => +m[k] || 0)); return html`<tr><th scope="row">${x}</th>${d.slots.map(s => { const m = mealAt(d, x, s); return html`<td>${m ? html`<button data-do="openRecipe" data-id="${m.id}">${thumb(m)}<span>${m.name}<small>${m.kcal} kcal</small></span></button>` : ''}</td>`; })}<td><b>${big(all('kcal'))}</b></td><td>${all('p')} g</td><td>${all('c')} g</td><td>${all('f')} g</td></tr>`; })}</tbody></table></div>`;
/** Where the carbs go: the average for each meal of the day, with the two around training in gold. */
function carbSplit(d) {
  if (!d.train) return '';
  const rows = d.slots.map(s => [s, sum(DAYS.map(x => +mealAt(d, x, s)?.c || 0)) / 7]), top = Math.max(...rows.map(r => r[1]), 1), all = sum(rows.map(r => r[1])) || 1, near = rows.filter(r => [d.train.before].concat(d.train.after).includes(r[0]));
  return html`<section class="card pad"><h3>Where the carbs go</h3><p class="muted">${Math.round(sum(near.map(r => r[1])) / all * 100)}% are in the meals before and after ${d.train.when === 'morning' ? 'a morning' : 'an evening'} session.</p><ul class="carbs">${rows.map(([s, g]) => html`<li class="${near.some(r => r[0] === s) ? 'is-near' : ''}"><span>${s}</span><i><b style="width:${Math.max(2, g / top * 100)}%"></b></i><em>${Math.round(g)} g</em></li>`)}</ul></section>`;
}
const VIEWS = [['week', 'The week'], ['recipes', 'Recipes'], ['shopping', 'Shopping list'], ['prep', 'Meal prep']];
let view = 'week', shownId = '', prepWay = 'twice';
const WAYS = { twice: { style: 'twice', days: [2, 6], people: 1 }, once: { style: 'once', days: [6], people: 1 }, fresh: { style: 'fresh', days: [], people: 1 } };
export function dietPage(id, on = '') {
  const t = S.diets.find(x => x.id === id), top = (title, sub = '', extra = '') => html`<header class="head"><a class="back" href="#/programs/diet">${icon('left')} Diets</a><div class="head-row"><h1>${title}</h1></div>${sub ? html`<p>${sub}</p>` : ''}${extra}</header>`;
  if (!t) return html`${top('Diet plan')}<div class="page">${empty('It isn’t there any more', 'Go back to see the plans you have.')}</div>`;
  if (id !== shownId) { shownId = id; view = 'week'; }
  if (!hasWhole('dietplan', id)) { wholeDiet(id).then(render, e => toast(e.message)); return html`${top(t.data.name, t.data.about)}<div class="page">${empty('Opening it', 'It takes a second.')}</div>`; }
  const d = getWhole('dietplan', id), gaps = d.meals.filter(m => recipeGaps(m).length);
  setDiet(() => getWhole('dietplan', id));
  const shown = { week: () => html`${weekGrid(d)}<div class="cols">${carbSplit(d)}${d.notes?.length ? html`<section class="card pad"><dl class="good">${d.notes.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl></section>` : ''}</div>${d.tips?.length ? html`<ul class="tips">${d.tips.map(x => html`<li>${x}</li>`)}</ul>` : ''}`,
    recipes: () => html`<div class="recipe-cols recipe-cols--big">${recipesView(d)}</div>`, shopping: () => html`<div class="shop-cols">${shoppingView(d)}</div>`,
    prep: () => html`<p class="muted">What a client on this plan sees, for each way of cooking.</p>${seg([['twice', 'Twice a week'], ['once', 'Once a week'], ['fresh', 'Fresh every day']], prepWay, 'prepWay')}<div class="prep-cols">${prepView(d, { on, cook: WAYS[prepWay], ticking: false, link: x => `#/programs/diet/${id}/${x}` })}</div>` }[view];
  return html`${top(d.name, d.about, html`<div class="prog-btns"><button class="btn btn--small" data-do="giveDiet" data-id="${id}">Give to a client</button><a class="btn btn--small btn--line" href="#/dietplan/${id}">${icon('edit')} Edit</a><button class="btn btn--small btn--line" data-do="copyDietPlan" data-id="${id}">Make a copy</button></div>`)}<div class="page page--wide">
    <dl class="tiles">${[['Calories', d.targets.kcal, ''], ['Protein', d.targets.p, ' g'], ['Carbs', d.targets.c, ' g'], ['Fat', d.targets.f, ' g'], ['Water', d.targets.water, ' L']].filter(x => x[1]).map(([l, v, u]) => html`<div class="tile"><dt>${l}</dt><dd>${big(v)}<small>${u}</small></dd></div>`)}</dl>
    ${gaps.length ? html`<div class="notice notice--gold">${icon('note')}<span><b>${gaps.length} ${gaps.length === 1 ? 'recipe needs' : 'recipes need'} a look</b>${gaps.map(m => m.name).join(', ')}</span></div>` : ''}
    ${seg(VIEWS, view, 'dietView')}${shown()}</div>`;
}

/* ---------- the meals library ---------- */
const KINDS = ['Breakfast', 'Lower carb', 'Around training', 'Before training', 'Evening and snacks'], KIND_NOTES = { 'Lower carb': 'Protein, fat and veg, for the meals away from training.', 'Around training': 'The bigger carb meals, for the one after training.', 'Before training': 'Easy carbs, 60 to 90 minutes before.', 'Evening and snacks': 'Low in carbs, so nothing heavy right before bed.' };
let library = null, asking = false, find = '', kind = '';
/** Every saved meal, fetched the first time it's needed. */
export async function savedMeals() { library ??= (await call('GET', '/meals')).meals.sort((a, b) => a.data.name.localeCompare(b.data.name)); return library; }
const hit = m => (!kind || m.kind === kind) && (!find || `${m.name} ${m.ingredients}`.toLowerCase().includes(find));
const tile = (x, act) => html`<li data-meal="${x.id}" ${hit(x.data) ? '' : 'hidden'}><button data-do="${act}" data-id="${x.id}"><span class="rcard-pic"><img src="${bigPhoto(x.data)}" alt="" loading="lazy" decoding="async">${(+x.data.prepMins || 0) + (+x.data.cookMins || 0) ? html`<em>${(+x.data.prepMins || 0) + (+x.data.cookMins || 0)} min</em>` : ''}</span><b>${x.data.name}</b><small>${x.data.kcal} kcal · ${x.data.p} P · ${x.data.c} C · ${x.data.f} F</small></button></li>`;
const kinds = () => [...KINDS, ...new Set(library.map(x => x.data.kind || 'Your own').filter(k => !KINDS.includes(k)))];
const shelf = act => html`<div class="mealfind"><input id="mfind" type="search" data-input="findMeal" value="${find}" placeholder="Find a meal or an ingredient" aria-label="Find a meal or an ingredient" autocomplete="off"><select id="mkind" data-change="mealKind" aria-label="Kind of meal"><option value="">All meals</option>${kinds().map(k => html`<option value="${k}" ${k === kind ? 'selected' : ''}>${k}</option>`)}</select></div>
  <p class="empty" id="nomeals" ${library.some(x => hit(x.data)) ? 'hidden' : ''}>Nothing matches that. Try one word, like salmon.</p>
  ${kinds().map(k => { const list = library.filter(x => (x.data.kind || 'Your own') === k); return list.length ? html`<section data-kind ${list.some(x => hit(x.data)) ? '' : 'hidden'}><div class="sec-head"><h2>${k}</h2>${KIND_NOTES[k] ? html`<span>${KIND_NOTES[k]}</span>` : ''}</div><ul class="rcards rcards--lib">${list.map(x => tile(x, act))}</ul></section>` : ''; })}`;
export function mealsPage() {
  if (!library) { if (!asking) { asking = true; savedMeals().then(render, e => toast(e.message)).finally(() => { asking = false; }); } return empty('Opening your meals', 'It takes a second.'); }
  if (!library.length) return empty('No saved meals yet', 'Open a diet plan, edit a meal and press “Save to my meals”.');
  return html`<p class="muted">${library.length} meals. Open one to check the recipe, or add it to a plan from the plan’s edit page.</p>${shelf('openSaved')}`;
}
export const forgetMeals = () => { library = null; };
/** Saves a meal on its own, to use in any plan. */
export async function saveMealAlone(id, meal) { await call('PUT', '/doc', { kind: 'meal', id, data: meal }); if (library) { setLocal(library, 'meal', id, meal); } }
export async function dropMealAlone(id) { await call('DELETE', `/meal/${id}`); if (library) library = library.filter(x => x.id !== id); }
/** Choosing a saved meal for a plan. */
export async function pickMeal() { await savedMeals(); find = ''; kind = ''; sheet('Add a meal from your library', html`<div class="stack libpick">${shelf('takeMeal')}</div>`, { wide: true }); }
export const savedMeal = id => clone(library.find(x => x.id === id).data);

const refilter = () => { document.querySelectorAll('[data-meal]').forEach(li => { li.hidden = !hit(library.find(x => x.id === li.dataset.meal)?.data || {}); }); document.querySelectorAll('[data-kind]').forEach(s => { s.hidden = !s.querySelector('[data-meal]:not([hidden])'); }); const none = document.querySelector('#nomeals'); if (none) none.hidden = !!document.querySelector('[data-meal]:not([hidden])'); };
on({
  dietView(el) { view = el.dataset.k; render(); },
  prepWay(el) { prepWay = el.dataset.k; render(); },
  findMeal(el) { find = el.value.trim().toLowerCase(); refilter(); },
  mealKind(el) { kind = el.value; refilter(); },
  openSaved(el) { const x = library.find(m => m.id === el.dataset.id); setDiet(() => ({ meals: library.map(m => ({ ...m.data, id: m.id })) })); sheet(x.data.name, html`<img class="sheet-pic" src="${bigPhoto(x.data)}" alt="">${recipe({ ...x.data, id: x.id })}<button class="btn btn--line wide" data-do="editSaved" data-id="${x.id}">${icon('edit')} Edit this meal</button>`); },
});
