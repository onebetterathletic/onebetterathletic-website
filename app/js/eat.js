// The Eat tab: today's meals, recipes, the shopping list and the plan behind them.
// The recipe, shopping and plan views are shared with Calum's side.
import { getDoc, read, write } from './api.js';
import { can, dayDoc, lockedPanel, saveDay } from './access.js';
import { adherence, cost, eaten, lines, mealById, planFor, scaleLine, shoppingList } from './food.js';
import { bar, closeSheet, empty, go, on, render, seg, sheet, toast } from './ui.js';
import { $, addDays, DAYS, dayName, html, icon, monday, niceLong, num, sum, today, toDate, weekOf } from './util.js';

const TABS = [['today', 'Today'], ['recipes', 'Recipes'], ['shopping', 'Shopping'], ['plan', 'My plan']];
const isDate = a => /^\d{4}-\d\d-\d\d$/.test(a || '');
const page = (cur, body) => html`<header class="head"><h1>Eat</h1></header><div class="page"><div class="seg4">${seg(TABS, cur, 'eatTab')}</div>${body}</div>`;

export function eat(a) {
  if (!can('eat')) return html`<header class="head"><h1>Eat</h1></header><div class="page">${lockedPanel('eat')}</div>`;
  const diet = getDoc('diet');
  if (!diet) return html`<header class="head"><h1>Eat</h1></header><div class="page">${empty('Your meal plan is on its way', 'Calum is putting it together. It will show up here as soon as it’s ready.')}</div>`;
  if (a === 'recipes') return page(a, recipesView(diet));
  if (a === 'shopping') return page(a, shoppingView(diet, true));
  if (a === 'plan') return page(a, planView(diet));
  return page('today', dayView(diet, isDate(a) && a <= addDays(today(), 7) ? a : today()));
}

/* ---------- today ---------- */
export function totals(diet, date) {
  const t = eaten(diet, date, dayDoc(date)), g = diet.targets;
  const one = (label, v, goal, unit) => html`<div><span>${label}</span><b>${Math.round(v).toLocaleString('en-GB')}<small> of ${Number(goal || 0).toLocaleString('en-GB')}${unit}</small></b>${bar(v, goal, `${label}: ${Math.round(v)} of ${goal}`)}</div>`;
  return html`<div class="totals">${one('Calories', t.kcal, g.kcal, '')}${one('Protein', t.p, g.p, ' g')}</div>`;
}
const mealText = m => html`<small>${m.slot}</small><b>${m.meal.name}</b><span>${m.meal.kcal} kcal · ${m.meal.p} g protein</span>`;
/** One meal of the day. It gets a tick to press once the day is here. */
export const mealRow = (m, date) => date > today() ? html`<li class="meal"><button class="meal-main" data-do="openMeal" data-date="${date}" data-slot="${m.slot}">${mealText(m)}</button>${icon('right', 'go')}</li>` : html`<li class="meal ${m.done ? 'is-done' : ''}"><button class="tickbtn ${m.done ? 'on' : ''}" id="ml-${m.slot}" data-do="tickMeal" data-date="${date}" data-slot="${m.slot}" aria-pressed="${String(m.done)}" aria-label="${m.slot}, ${m.meal.name}, eaten">${icon('check')}</button>
  <button class="meal-main" data-do="openMeal" data-date="${date}" data-slot="${m.slot}">${mealText(m)}</button>${icon('right', 'go')}</li>`;
function dayView(diet, date) {
  const d = dayDoc(date), t = eaten(diet, date, d), future = date > today();
  return html`<div class="days" role="group" aria-label="Pick a day">${weekOf(date).map(x => { const n = x <= today() ? adherence(diet, x, getDoc('day', x)) : 0; return html`<a href="#/eat/${x}" id="ed-${x}" ${x === date ? 'aria-current=date' : ''} class="${n >= 0.8 ? 'full' : n > 0 ? 'part' : ''}"><small>${dayName(x)}</small><b>${toDate(x).getDate()}</b><i></i></a>`; })}</div>
    <section>${totals(diet, date)}<p class="macros">Carbs ${Math.round(t.c)} of ${diet.targets.c || '–'} g<span>Fat ${Math.round(t.f)} of ${diet.targets.f || '–'} g</span></p>
    <div class="sec-head"><h2>${date === today() ? 'Today’s meals' : niceLong(date)}</h2></div>
    <ul class="card list">${planFor(diet, date, d).map(m => mealRow(m, date))}
    ${(d.extras || []).map((x, i) => html`<li class="meal is-done"><span class="tick on">${icon('check')}</span><span class="meal-main"><small>Extra</small><b>${x.name}</b><span>${x.kcal} kcal · ${x.p} g protein</span></span><button class="iconbtn" data-do="dropExtra" data-date="${date}" data-i="${i}" aria-label="Remove ${x.name}">${icon('close')}</button></li>`)}</ul>
    <p class="muted small">Tap a meal for the recipe, or to swap it for something else.</p>${future ? '' : html`<button class="btn btn--line wide" data-do="addExtra" data-date="${date}">${icon('plus')} Ate something else</button>`}</section>`;
}

/* ---------- recipes ---------- */
const minutes = m => [m.prepMins && `Prep ${m.prepMins} min`, m.cookMins && `Cook ${m.cookMins} min`].filter(Boolean).join(', ') || m.time || '';
export const recipesView = diet => html`${diet.slots.map(s => html`<section><div class="sec-head"><h2>${s}</h2></div><ul class="card list">${diet.meals.filter(m => m.slot === s).map(m => html`<li><button class="linkrow" data-do="openRecipe" data-id="${m.id}"><span><b>${m.name}</b><span>${[minutes(m), `${m.kcal} kcal`, `${m.p} g protein`].filter(Boolean).join(' · ')}</span></span>${icon('right', 'go')}</button></li>`)}</ul></section>`)}`;
let cooking = null; // the recipe on screen, so changing the serves only redraws the amounts
const amounts = (m, k) => html`${lines(m.ingredients).map(x => html`<li>${scaleLine(x, k)}</li>`)}`;
export function recipe(m) {
  cooking = m;
  return html`${m.prep || minutes(m) ? html`<p class="when">${minutes(m) ? html`<b>${minutes(m)}</b>` : ''}${m.prep ? html`<span>${m.prep}</span>` : ''}</p>` : ''}
    <dl class="macro-line">${[['kcal', m.kcal], ['protein', m.p + ' g'], ['carbs', m.c + ' g'], ['fat', m.f + ' g']].map(([k, v]) => html`<div><dd>${v}</dd><dt>${k}</dt></div>`)}</dl><p class="muted small">For one serve.</p>
    ${m.ingredients ? html`<div class="sec-head serves"><h3>Ingredients</h3><div class="stepper" role="group" aria-label="How many serves are you making?"><span>Serves</span>${[1, 2, 3, 4].map(n => html`<button data-do="serves" data-n="${n}" aria-pressed="${String(n === 1)}">${n}</button>`)}</div></div><ul class="ing" id="ing">${amounts(m, 1)}</ul>` : html`<p class="muted">Calum hasn’t added the recipe for this one yet.</p>`}
    ${m.method ? html`<h3>Method</h3><ol class="method">${lines(m.method).map(x => html`<li><span>${x.replace(/^\d+[.)]\s*/, '')}</span></li>`)}</ol>` : ''}
    ${m.keep || m.swap ? html`<dl class="good">${m.keep ? html`<div><dt>Storing it</dt><dd>${m.keep}</dd></div>` : ''}${m.swap ? html`<div><dt>Swaps</dt><dd>${m.swap}</dd></div>` : ''}</dl>` : ''}`;
}

/* ---------- shopping ---------- */
let shop = null;
function trolley() {
  const week = monday(today());
  shop = read('oba:shop', null);
  if (!shop || shop.week !== week) shop = { week, got: {} };
  return shop.got;
}
const price = n => n ? `$${n.toFixed(2)}` : '';
export function shoppingView(diet, ticking = false) {
  const list = shoppingList(diet), got = ticking ? trolley() : {}, all = list.groups.flatMap(g => g.items), weekly = cost(all), pantry = cost(list.pantry), have = all.filter(x => got[x.key]).length;
  const line = x => { const text = html`<span class="shop-main"><b>${x.name}</b><small>${[x.buy, x.used].filter(Boolean).join(' · ')}</small></span>${x.price ? html`<span class="price">${price(+x.price)}</span>` : ''}`;
    return ticking ? html`<li><label class="shop"><input type="checkbox" data-change="gotIt" data-k="${x.key}" ${got[x.key] ? 'checked' : ''}><span class="tick">${icon('check')}</span>${text}</label></li>` : html`<li class="shop">${text}</li>`; };
  return html`${ticking ? html`<section class="trolley" id="trolley">${trolleyBar(have, all.length)}</section>` : ''}
    ${list.groups.map(g => html`<section><div class="sec-head"><h2>${g.name}</h2></div><ul class="card list">${g.items.map(line)}</ul></section>`)}
    ${list.pantry.length ? html`<details class="card fold"><summary><span><b>Pantry staples</b><span>Buy once, they last three weeks or more</span></span>${icon('down', 'go')}</summary><ul class="list">${list.pantry.map(line)}</ul></details>` : ''}
    ${weekly ? html`<section class="card pad"><dl class="costs"><div><dt>The weekly shop</dt><dd>${price(weekly)}</dd></div>${pantry ? html`<div><dt>First shop, with the pantry staples</dt><dd>${price(weekly + pantry)}</dd></div>` : ''}</dl></section>` : ''}
    ${list.note ? html`<p class="muted small">${list.note}</p>` : list.written ? '' : html`<p class="muted small">Added up from every meal on your plan this week.</p>`}`;
}
const trolleyBar = (n, total) => html`<div class="row-between"><p><b>${n === total ? 'All done' : `${n} of ${total}`}</b>${n === total ? '' : ' in the trolley'}</p>${n ? html`<button class="linkbtn" data-do="clearShop">Clear ticks</button>` : ''}</div>${bar(n, total, `${n} of ${total} items`)}`;

/* ---------- the plan itself ---------- */
export function planView(diet) {
  const t = diet.targets, r = diet.ranges || {};
  const row = (label, value, note) => value || note ? html`<div><dt>${label}</dt><dd><b>${value}</b>${note && note !== value ? html`<small>${note}</small>` : ''}</dd></div>` : '';
  return html`<section class="card pad"><div class="bignum"><b>${Number(t.kcal || 0).toLocaleString('en-GB')}<small> kcal a day</small></b></div>
      <dl class="aims">${row('Protein', t.p && `${t.p} g`, r.p)}${row('Carbs', t.c && `${t.c} g`, r.c)}${row('Fat', t.f && `${t.f} g`, r.f)}${row('Water', t.water && `${t.water} L`, r.water)}</dl></section>
    ${diet.notes?.length ? html`<section class="card pad"><dl class="good">${diet.notes.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl></section>` : ''}
    <section><div class="sec-head"><h2>Your week</h2></div><div class="card">${DAYS.map(d => { const ms = diet.slots.map(s => [s, mealById(diet, diet.week?.[d]?.[s]) || diet.meals.find(m => m.slot === s)]).filter(x => x[1]); return html`<details class="fold" ${d === dayName(today()) ? 'open' : ''}><summary><span><b>${niceLong(weekOf(today())[DAYS.indexOf(d)]).split(' ')[0].replace(',', '')}</b><span>${sum(ms.map(x => x[1].kcal)).toLocaleString('en-GB')} kcal · ${sum(ms.map(x => x[1].p))} g protein</span></span>${icon('down', 'go')}</summary><ul class="daymeals">${ms.map(([s, m]) => html`<li><small>${s}</small><button data-do="openRecipe" data-id="${m.id}">${m.name}</button></li>`)}</ul></details>`; })}</div></section>
    ${diet.tips?.length ? html`<section><div class="sec-head"><h2>Make it work</h2></div><ul class="tips">${diet.tips.map(x => html`<li>${x}</li>`)}</ul></section>` : ''}`;
}

/* ---------- actions ---------- */
let shownDiet = () => getDoc('diet');
/** Calum's side opens recipes from a client's plan, so it says which plan is on screen. */
export const setDiet = fn => { shownDiet = fn; };
const slotOf = el => { const diet = getDoc('diet'), { date, slot } = el.dataset; return { diet, date, slot, m: planFor(diet, date, dayDoc(date)).find(x => x.slot === slot) }; };
const setMeal = (date, slot, change) => { const d = dayDoc(date); saveDay(date, { meals: { ...d.meals, [slot]: { ...d.meals?.[slot], ...change } } }); };
on({
  eatTab: el => go(el.dataset.k === 'today' ? '#/eat' : '#/eat/' + el.dataset.k),
  tickMeal(el) { const { date, slot, m } = slotOf(el); setMeal(date, slot, { id: m.meal.id, done: !m.done }); navigator.vibrate?.(12); render(); },
  openMeal(el) {
    const { diet, date, slot, m } = slotOf(el), others = diet.meals.filter(x => x.slot === slot && x.id !== m.meal.id);
    sheet(m.meal.name, html`${recipe(m.meal)}${date <= today() ? html`<button class="btn wide" data-do="sheetTick" data-date="${date}" data-slot="${slot}">${m.done ? 'Not eaten yet' : 'Mark as eaten'}</button>` : ''}
      ${others.length ? html`<h3>Swap it for</h3><ul class="card list">${others.map(o => html`<li><button class="linkrow" data-do="swapMeal" data-date="${date}" data-slot="${slot}" data-id="${o.id}">${icon('swap', 'lead')}<span><b>${o.name}</b><span>${o.kcal} kcal · ${o.p} g protein</span></span></button></li>`)}</ul>` : ''}`);
  },
  sheetTick(el) { const { date, slot, m } = slotOf(el); setMeal(date, slot, { id: m.meal.id, done: !m.done }); closeSheet(); render(); },
  swapMeal(el) { const { date, slot, id } = el.dataset; setMeal(date, slot, { id }); closeSheet(); render(); toast(`${slot} swapped`); },
  openRecipe(el) { const m = mealById(shownDiet(), el.dataset.id); sheet(m.name, recipe(m)); },
  serves(el) { const k = +el.dataset.n; $('#ing').innerHTML = String(amounts(cooking, k)); document.querySelectorAll('.stepper button').forEach(b => b.setAttribute('aria-pressed', String(b === el))); },
  addExtra(el) { sheet('Ate something else', html`<p class="muted">No drama. A rough guess is fine.</p><form data-submit="saveExtra" data-date="${el.dataset.date}" class="stack"><label>What was it?<input name="name" required maxlength="60" placeholder="Pizza with the boys" autocomplete="off"></label><div class="two"><label>Calories<input name="kcal" inputmode="numeric" placeholder="800" autocomplete="off"></label><label>Protein (g)<input name="p" inputmode="numeric" placeholder="35" autocomplete="off"></label></div><button class="btn">Add it</button></form>`); },
  saveExtra(f) { const date = f.dataset.date; saveDay(date, { extras: [...(dayDoc(date).extras || []), { name: f.elements.name.value.trim(), kcal: Math.max(0, num(f.kcal.value) || 0), p: Math.max(0, num(f.p.value) || 0) }] }); closeSheet(); render(); },
  dropExtra(el) { const date = el.dataset.date; saveDay(date, { extras: dayDoc(date).extras.filter((_, i) => i !== +el.dataset.i) }); render(); },
  gotIt(el) { if (el.checked) shop.got[el.dataset.k] = 1; else delete shop.got[el.dataset.k]; write('oba:shop', shop); const all = shoppingList(getDoc('diet')).groups.flatMap(g => g.items); $('#trolley').innerHTML = String(trolleyBar(all.filter(x => shop.got[x.key]).length, all.length)); },
  clearShop() { shop.got = {}; write('oba:shop', shop); render(); },
});
