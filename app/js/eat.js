// The Eat tab: what they've eaten, what's left, which meal they're up to, recipes, the shopping list and the plan behind them.
// The recipe, shopping and plan views are shared with Calum's side.
import { S, getDoc, read, write } from './api.js';
import { can, dayDoc, lockedPanel, saveDay, units } from './access.js';
import { adherence, amountOf, cost, eaten, lines, mealById, planFor, scaleStep, shoppingList, streak, upTo } from './food.js';
import { waterHabit } from './habits.js';
import { bigPhoto, thumb } from './mealpics.js';
import { cookNotice, cookSetup, prepView } from './prep.js';
import { bar, closeSheet, empty, go, keepAwake, on, render, ring, seg, sheet, spark, toast } from './ui.js';
import { $, addDays, DAYS, dayName, html, icon, LB, monday, nice, niceLong, num, sum, today, toDate, weekOf } from './util.js';
import { lately, weightPanel, weights } from './weight.js';

const TABS = [['today', 'Today'], ['prep', 'Meal prep'], ['recipes', 'Recipes'], ['shopping', 'Shopping'], ['plan', 'Plan']];
const isDate = a => /^\d{4}-\d\d-\d\d$/.test(a || '');
const n0 = n => Math.round(n).toLocaleString('en-GB');
const page = (cur, body, top = '') => html`<header class="home home--eat"><div class="home-in"><div class="home-hi"><h1>Eat</h1>${pill()}</div>${seg(TABS, cur, 'eatTab')}${top}</div></header><div class="page">${body}</div>`;
const pill = () => { const n = streak(getDoc('diet'), today(), d => getDoc('day', d)); return n > 1 ? html`<span class="run">${icon('check')} ${n} days in a row</span>` : ''; };

export function eat(a, b) {
  if (!can('eat')) return html`<header class="head"><h1>Eat</h1></header><div class="page">${lockedPanel('eat')}</div>`;
  const diet = getDoc('diet');
  if (a === 'weight') return html`<header class="head"><a class="back" href="#/eat">${icon('left')} Eat</a><h1>Weight trend</h1></header><div class="page">${weightPanel(S.docs, units())}<button class="btn wide" data-do="weigh">${icon('plus')} Log a weigh-in</button></div>`;
  if (!diet) return html`<header class="head"><h1>Eat</h1></header><div class="page">${empty('Your meal plan is on its way', 'Calum is putting it together. It will show up here as soon as it’s ready.')}</div>`;
  if (a === 'prep') return page(a, prepView(diet, { on: isDate(b) ? b : '' }));
  if (a === 'recipes') return page(a, recipesView(diet));
  if (a === 'shopping') return page(a, shoppingView(diet, true));
  if (a === 'plan') return page(a, planView(diet));
  const date = isDate(a) && a <= addDays(today(), 7) ? a : today();
  return page('today', dayView(diet, date), html`${days(diet, date)}${plate(diet, date)}`);
}

/* ---------- the day so far ---------- */
const MACROS = [['p', 'Protein', 4], ['c', 'Carbs', 4], ['f', 'Fats', 9]];
const ALL = ['kcal', 'p', 'c', 'f'];
/** What the day's meals add up to. */
const planned = (diet, date) => { const meals = planFor(diet, date, dayDoc(date)).map(m => m.meal); return Object.fromEntries(ALL.map(k => [k, sum(meals.map(m => +m[k] || 0))])); };
/** Their targets, or the day's meals when Calum hasn't set one. */
const goals = (diet, date) => { const t = planned(diet, date); return Object.fromEntries(ALL.map(k => [k, +diet.targets?.[k] || t[k]])); };
/** How much is left of a target. It's only "over" when they've gone past the target and past what Calum planned for the day, because a day on his plan can sit a little above it. */
const leftOf = (v, goal, plan) => v > Math.max(goal * 1.05, plan + 1) ? { n: v - goal, word: 'over' } : { n: Math.max(0, goal - v), word: 'left' };
/** What they ate, split into the calories each macro brought. Quick-adds without macros go in as "other". */
function slices(diet, date, goal) {
  const d = dayDoc(date), parts = { p: 0, c: 0, f: 0, x: 0 };
  for (const m of [...planFor(diet, date, d).filter(x => x.done).map(x => x.meal), ...(d.extras || [])]) {
    const from = MACROS.map(([k, , per]) => [k, (+m[k] || 0) * per]), all = sum(from.map(x => x[1])), kcal = +m.kcal || 0, guess = m.c == null && m.f == null, k = !all ? 0 : guess ? Math.min(1, kcal / all) : kcal / all;
    for (const [key, v] of from) parts[key] += v * k;
    parts.x += Math.max(0, kcal - all * k);
  }
  const all = sum(Object.values(parts)), scale = 1 / Math.max(goal, all, 1);
  return ['p', 'c', 'f', 'x'].map(k => [`r-${k}`, parts[k] * scale]);
}
const macroRing = ([k, name], t, g, plan, ahead) => {
  const l = leftOf(t[k], g[k], plan[k]);
  return html`<div>${ring([[`r-${k}`, g[k] ? t[k] / g[k] : 0]], ahead ? html`<b>${n0(t[k])}<small>g</small></b>` : html`<b>${n0(l.n)}<small>g</small></b><span>${l.word}</span>`, ahead ? `${name}: ${n0(t[k])} grams planned, target ${n0(g[k])}` : `${name}: ${n0(l.n)} grams ${l.word}. ${n0(t[k])} of ${n0(g[k])} eaten`)}<b>${name}</b><span>${n0(t[k])} of ${n0(g[k])} g</span></div>`;
};
/** The white card with the circles. Days ahead show what's planned. */
function plate(diet, date) {
  const g = goals(diet, date), plan = planned(diet, date);
  if (date > today()) return html`<section class="plate"><p class="plate-plan"><b>${n0(plan.kcal)}</b> calories planned</p><div class="plate-3">${MACROS.map(m => macroRing(m, plan, g, plan, true))}</div></section>`;
  const t = eaten(diet, date, dayDoc(date)), l = leftOf(t.kcal, g.kcal, plan.kcal);
  return html`<section class="plate"><div class="plate-2">
      <div>${ring(slices(diet, date, g.kcal), html`<b>${n0(t.kcal)}</b><span>kcal eaten</span>`, `Eaten: ${n0(t.kcal)} of ${n0(g.kcal)} calories`)}</div>
      <div>${ring([['r-left', l.word === 'over' ? 0 : l.n / (g.kcal || 1)]], html`<b>${n0(l.n)}</b><span>kcal ${l.word}</span>`, `${n0(l.n)} calories ${l.word}`)}</div></div>
    <div class="plate-3">${MACROS.map(m => macroRing(m, t, g, plan))}</div></section>`;
}
/** The same circles in one small row, for the home page. */
export function plateRow(diet, date) {
  const t = eaten(diet, date, dayDoc(date)), g = goals(diet, date), plan = planned(diet, date), one = (k, name, unit, cls) => { const l = leftOf(t[k], g[k], plan[k]); return html`<span>${ring([[cls, g[k] ? t[k] / g[k] : 0]], html`<b>${n0(l.n)}</b>`, `${name}: ${n0(l.n)}${unit} ${l.word}`)}<b>${name}</b><small>${unit ? 'g ' : ''}${l.word}</small></span>`; };
  return html`<a class="card platerow" href="#/eat${date === today() ? '' : '/' + date}">${one('kcal', 'Calories', '', 'r-left')}${MACROS.map(([k, name]) => one(k, name, ' grams', `r-${k}`))}</a>`;
}
const days = (diet, date) => html`<div class="days" role="group" aria-label="Pick a day">${weekOf(date).map(x => { const n = x <= today() ? adherence(diet, x, getDoc('day', x)) : 0; return html`<a href="#/eat/${x}" id="ed-${x}" ${x === date ? 'aria-current=date' : ''} aria-label="${niceLong(x)}, ${Math.round(n * 100)}% of meals eaten"><small>${dayName(x)}</small>${ring([['r-left', n]], html`<b>${toDate(x).getDate()}</b>`, '')}</a>`; })}</div>`;

/* ---------- today ---------- */
const low = s => s.toLowerCase();
/** Where a meal's recipe lives, and where Back goes from there. */
const mealLink = (id, date = '-', slot = '-', from = '') => `#/meal/${[id, date, slot, from].filter(Boolean).map(encodeURIComponent).join('/')}`;
const facts = m => [`${m.kcal} kcal`, `${m.p} g protein`].join(' · ');
const total = m => (m.prepMins || 0) + (m.cookMins || 0);
/** One meal of the day. It gets a tick to press once the day is here. */
export const mealRow = (m, date, { next = false, from = '' } = {}) => html`<li class="meal ${m.done ? 'is-done' : ''}"><a class="meal-main" href="${mealLink(m.meal.id, date, m.slot, from)}">${thumb(m.meal)}<span><small>${m.slot}${next && !m.done ? html`<em>Up next</em>` : ''}</small><b>${m.meal.name}</b><span>${facts(m.meal)}</span></span></a>${date > today() ? icon('right', 'go') : html`<button class="tickbtn ${m.done ? 'on' : ''}" id="ml-${m.slot}" data-do="tickMeal" data-date="${date}" data-slot="${m.slot}" aria-pressed="${String(m.done)}" aria-label="${m.slot}, ${m.meal.name}, eaten">${icon('check')}</button>`}</li>`;
export const nowAt = diet => { const d = new Date(); return upTo(diet, today(), dayDoc(), d.getHours() + d.getMinutes() / 60); };
/** The big card with the meal they should be up to. */
export function nextMeal(diet, from = '') {
  const { next: m, when } = nowAt(diet), date = today();
  if (!m) return html`<section class="tcard"><img src="/app/img/food.webp" alt=""><div class="tcard-main"><small>Today’s food</small><h2>All eaten. Good day.</h2><p>Every meal ticked off.</p></div></section>`;
  const mins = total(m.meal);
  return html`<section class="tcard tcard--meal"><img src="${bigPhoto(m.meal)}" alt=""><a class="tcard-main" href="${mealLink(m.meal.id, date, m.slot, from)}"><small>${when === 'now' ? `Time for ${low(m.slot)}` : when === 'later' ? `Up next: ${low(m.slot)}` : `Not ticked yet: ${low(m.slot)}`}${mins ? html`<span>${mins} min</span>` : ''}</small><h2>${m.meal.name}</h2><p>${facts(m.meal)}</p></a>
    <div class="tcard-btns"><button class="btn" id="next-tick" data-do="tickMeal" data-date="${date}" data-slot="${m.slot}">Mark as eaten</button><a class="btn btn--glass" href="${mealLink(m.meal.id, date, m.slot, from)}">Recipe</a></div></section>`;
}
const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;
export function waterCard(diet) {
  const have = dayDoc().water || 0, goal = waterHabit() || +diet?.targets?.water || 3;
  return html`<div class="habit"><div>${icon('water')}<b>${have}<small> of ${goal} L</small></b><span>Water</span></div>${bar(have, goal, 'Water')}<div class="habit-btns"><button id="w-less" data-do="water" data-n="-0.25" aria-label="Take off 250 ml" ${have ? '' : 'disabled'}>−</button><button id="w-more" data-do="water" data-n="0.25">+ 250 ml</button></div></div>`;
}
function weightCard() {
  const w = lately(weights()), u = units(), show = v => (u === 'lb' ? v * LB : v).toFixed(1);
  if (!w) return html`<button class="habit" id="weigh" data-do="weigh"><div>${icon('scale')}<b>Weigh in</b><span>Your weight trend starts here</span></div></button>`;
  return html`<a class="habit" href="#/eat/weight"><div><span>Weight trend</span><b>${show(w.now)}<small> ${u}</small></b></div>${spark(w.points, 150, 44)}<span>${w.days < 5 ? 'Keep weighing in to see your trend' : Math.abs(w.diff) < 0.1 ? `Steady over ${w.days} days` : `${w.diff < 0 ? 'Down' : 'Up'} ${show(Math.abs(w.diff))} ${u} in ${w.days} days`}</span></a>`;
}
function dayView(diet, date) {
  const d = dayDoc(date), isToday = date === today(), at = isToday && nowAt(diet), miss = at ? at.behind : [];
  return html`${isToday ? cookNotice(diet) : ''}${isToday ? nextMeal(diet) : ''}
    ${miss.length ? html`<section class="notice had"><span><b>Did you have ${list(miss.map(m => low(m.slot)))}?</b></span><button class="btn btn--small" data-do="hadThem">${miss.length > 1 ? `Tick ${miss.length === 2 ? 'both' : `all ${miss.length}`}` : 'Yes, tick it'}</button></section>` : ''}
    ${isToday ? html`<section class="habits">${weightCard()}${waterCard(diet)}</section>` : ''}
    <section><div class="sec-head"><h2>${isToday ? 'Today’s meals' : niceLong(date)}</h2>${isToday ? html`<span>${at.done} of ${at.meals.length} eaten</span>` : html`<a href="#/eat">Back to today</a>`}</div>
    <ul class="card list">${planFor(diet, date, d).map(m => mealRow(m, date, { next: m.slot === at?.next?.slot }))}
    ${(d.extras || []).map((x, i) => html`<li class="meal is-done"><span class="meal-main"><span class="mthumb mthumb--none">${icon('plus')}</span><span><small>Extra</small><b>${x.name}</b><span>${facts(x)}</span></span></span><button class="iconbtn" data-do="dropExtra" data-date="${date}" data-i="${i}" aria-label="Remove ${x.name}">${icon('close')}</button></li>`)}</ul>
    ${date > today() ? '' : html`<button class="btn btn--line wide" data-do="addExtra" data-date="${date}">${icon('plus')} Ate something else</button>`}</section>`;
}

/* ---------- recipes ---------- */
export const recipesView = diet => html`${diet.slots.map(s => html`<section><div class="sec-head"><h2>${s}</h2></div><ul class="rcards">${diet.meals.filter(m => m.slot === s).map(m => html`<li><button data-do="openRecipe" data-id="${m.id}"><span class="rcard-pic"><img src="${bigPhoto(m)}" alt="" loading="lazy" decoding="async">${total(m) ? html`<em>${total(m)} min</em>` : ''}</span><b>${m.name}</b><small>${facts(m)}</small></button></li>`)}</ul></section>`)}`;

/* The recipe on screen: how many people and days it's for, and what's ticked off so far. */
let cook = { id: '', people: 1, days: 1, ing: new Set(), step: new Set() };
const PEOPLE = 6, WEEK = 7;
function startCooking(m) {
  if (cook.id === m.id && cook.on === today()) return;
  cook = { id: m.id, on: today(), people: Math.min(PEOPLE, Math.max(1, +read('oba:people', 0) || cookSetup()?.people || 1)), days: 1, ing: new Set(), step: new Set() };
}
let prepDay = ''; // the cook day they were looking at, so Back returns to it
const serves = () => cook.people * cook.days;
const count = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
/** How long it keeps, in the words that fit the days they're cooking for. */
function storing(m) {
  const n = +(String(m.keep || '').match(/(\d+) days/) || [])[1];
  if (n && cook.days > n) return /freez/i.test(m.keep) ? `It keeps ${n} days in the fridge, so freeze the rest.` : `It only keeps ${n} days in the fridge, so cook it again after that.`;
  return m.keep || 'Into the fridge within an hour of cooking, and eat it within 3 days.';
}
const step = (k, label, n, max) => html`<div class="count"><b>${label}</b><button id="ck-${k}-less" data-do="cookFor" data-k="${k}" data-n="-1" aria-label="Fewer ${low(label)}" ${n > 1 ? '' : 'disabled'}>−</button><output aria-live="polite">${n}</output><button id="ck-${k}-more" data-do="cookFor" data-k="${k}" data-n="1" aria-label="More ${low(label)}" ${n < max ? '' : 'disabled'}>+</button></div>`;
/** Calum's own batch size, when his note gives one: "Batch cook 4 serves on Sunday". */
const batch = m => { const n = +(String(m.prep || '').match(/cook (\d+) serves/i) || [])[1]; return n > 1 && n <= WEEK ? n : 0; };
function cookFor(m) {
  const n = serves(), b = batch(m);
  return html`<div class="card pad cookfor"><h3>Who are you cooking for?</h3>${step('people', 'People', cook.people, PEOPLE)}${step('days', 'Days', cook.days, WEEK)}
    <p>${n === 1 ? 'Makes one serve, for you, today.' : html`<b>Makes ${n} serves.</b> ${cook.days === 1 ? 'Split it evenly.' : `That’s ${count(cook.days, 'day')} for ${cook.people === 1 ? 'you' : count(cook.people, 'person', 'people')}. Split it evenly.`} One serve is one meal on your plan.`}</p>
    ${cook.days > 1 ? html`<p class="muted">${storing(m)}</p>` : b ? html`<button class="linkbtn" data-do="cookBatch" data-n="${b}">Meal prepping? Set it to ${b} days</button>` : ''}</div>`;
}
const tickRow = (kind, i, body) => html`<li><label class="shop"><input type="checkbox" data-change="cooked" data-k="${kind}" data-i="${i}" ${cook[kind].has(i) ? 'checked' : ''}>${body}</label></li>`;
const ingredients = m => html`<div class="sec-head"><h2>Ingredients</h2><span>For ${count(serves(), 'serve')}</span></div>
  <ul class="card list ing">${lines(m.ingredients).map((l, i) => { const x = amountOf(l, serves()); return tickRow('ing', i, html`<span class="tick">${icon('check')}</span><span class="shop-main"><b>${x.name}</b>${x.more ? html`<small>${x.more}</small>` : ''}</span><span class="price">${x.amount}</span>`); })}</ul>`;
/** What goes in at a step, with the amounts, the first time each thing is used. */
function goesIn(m, i) {
  if (!Array.isArray(m.uses?.[i])) return '';
  const all = lines(m.ingredients), before = new Set(m.uses.slice(0, i).flat()), now = [...new Set(m.uses[i])].filter(k => all[k] && !before.has(k)).map(k => amountOf(all[k], serves())).filter(x => x.amount);
  return now.length ? html`<small class="goes">${now.map(x => html`<span>${x.amount} ${low(x.name.split(',')[0][0])}${x.name.split(',')[0].slice(1)}</span>`)}</small>` : '';
}
const method = m => html`<div class="sec-head"><h2>Step by step</h2></div>${serves() >= 4 && m.cookMins ? html`<p class="muted">Cooking ${serves()} serves? Use a second pan or tray, cook the meat in lots so it browns, and allow a bit longer.</p>` : ''}
  <ol class="card list steps-tick">${lines(m.method).map((x, i) => tickRow('step', i, html`<span class="tick"><i>${i + 1}</i>${icon('check')}</span><span class="shop-main">${scaleStep(x.replace(/^\d+[.)]\s*/, ''), serves(), m.ingredients)}${goesIn(m, i)}</span>`))}</ol>`;
/** Everything under the photo. The three parts that change with the serves have their own box. */
export function recipe(m) {
  startCooking(m);
  const times = [['Total', total(m)], ['Prep', m.prepMins], ['Cooking', m.cookMins]];
  return html`${total(m) ? html`<dl class="times">${times.map(([k, v]) => html`<div><dd>${v || 0}<small> min</small></dd><dt>${k}</dt></div>`)}</dl>` : ''}
    <dl class="macro-line"><div><dd>${m.kcal}</dd><dt>kcal</dt></div>${MACROS.map(([k, name]) => html`<div class="m-${k}"><dd>${m[k]}<small> g</small></dd><dt>${name}</dt></div>`)}</dl><p class="muted small">For one serve.${m.prep ? ` ${m.prep}.` : ''}</p>
    ${m.ingredients ? html`<section id="cook">${cookFor(m)}</section><section id="ing">${ingredients(m)}</section>` : html`<p class="muted">Calum hasn’t added the recipe for this one yet.</p>`}
    ${m.method ? html`<section id="how">${method(m)}</section>` : ''}
    ${m.keep || m.swap ? html`<dl class="good">${m.keep ? html`<div><dt>Storing it</dt><dd>${m.keep}</dd></div>` : ''}${m.swap ? html`<div><dt>Swaps</dt><dd>${m.swap}</dd></div>` : ''}</dl>` : ''}`;
}
/** A client's recipe page. With a day and a slot it can also be ticked off or swapped. */
export function mealScreen([, id, date, slot, from]) {
  const diet = can('eat') && getDoc('diet'), m = diet && mealById(diet, id);
  if (!m) return eat();
  const p = isDate(date) && planFor(diet, date, dayDoc(date)).find(x => x.slot === slot), here = p && p.meal.id === id, others = p ? diet.meals.filter(x => x.slot === slot && x.id !== id) : [];
  const [to, label] = from === 'home' ? ['#/today', 'Home'] : from === 'plan' ? ['#/eat/plan', 'Plan'] : from === 'prep' ? [`#/eat/prep${prepDay ? '/' + prepDay : ''}`, 'Meal prep'] : p ? [`#/eat${date === today() ? '' : '/' + date}`, 'Eat'] : ['#/eat/recipes', 'Recipes'];
  return html`<section class="hero hero--meal"><img class="hero-img" src="${bigPhoto(m)}" alt=""><a class="back" href="${to}" id="meal-back">${icon('left')} ${label}</a><div class="hero-in"><small>${p ? `${slot}${date === today() ? '' : `, ${nice(date, { weekday: 'long' })}`}` : m.slot}</small><h1>${m.name}</h1></div></section>
    <div class="page page--meal">${recipe(m)}
    ${here && date <= today() ? html`<button class="btn wide" data-do="mealEaten" data-date="${date}" data-slot="${slot}">${p.done ? 'Not eaten yet' : 'Mark as eaten'}</button>` : ''}
    ${others.length ? html`<section><div class="sec-head"><h2>Swap it for</h2></div><ul class="card list">${others.map(o => html`<li class="meal"><button class="meal-main" data-do="swapMeal" data-date="${date}" data-slot="${slot}" data-id="${o.id}">${thumb(o)}<span><b>${o.name}</b><span>${facts(o)}</span></span></button>${icon('swap', 'go')}</li>`)}</ul></section>` : ''}</div>`;
}

/* ---------- shopping ---------- */
let shop = null;
function trolley() {
  const week = monday(today());
  shop = read('oba:shop', null);
  if (!shop || shop.week !== week) shop = { ...shop, week, got: {} };
  return shop.got;
}
const shopFor = () => shop?.people || cookSetup()?.people || 1;
const price = n => n ? `$${n.toFixed(2)}` : '';
export function shoppingView(diet, ticking = false) {
  const got = ticking ? trolley() : {}, n = ticking ? shopFor() : 1, list = shoppingList(diet, n), all = list.groups.flatMap(g => g.items), weekly = cost(all), pantry = cost(list.pantry), have = all.filter(x => got[x.key]).length;
  const line = x => { const text = html`<span class="shop-main"><b>${x.name}</b><small>${x.buy ? html`<strong>${x.buy}</strong>${x.used ? ' · ' : ''}` : ''}${x.used || ''}</small></span>${x.price ? html`<span class="price">${price(+x.price)}</span>` : ''}`;
    return ticking ? html`<li><label class="shop"><input type="checkbox" data-change="gotIt" data-k="${x.key}" ${got[x.key] ? 'checked' : ''}><span class="tick">${icon('check')}</span>${text}</label></li>` : html`<li class="shop">${text}</li>`; };
  return html`${ticking ? html`<div class="card count"><b>Shopping for</b><button id="sf-less" data-do="shopFor" data-n="-1" aria-label="Fewer people" ${n > 1 ? '' : 'disabled'}>−</button><output>${count(n, 'person', 'people')}</output><button id="sf-more" data-do="shopFor" data-n="1" aria-label="More people" ${n < PEOPLE ? '' : 'disabled'}>+</button></div><section class="trolley" id="trolley">${trolleyBar(have, all.length)}</section>` : ''}
    ${list.groups.map(g => html`<section><div class="sec-head"><h2>${g.name}</h2></div><ul class="card list">${g.items.map(line)}</ul></section>`)}
    ${list.pantry.length ? html`<details class="card fold"><summary><span><b>Pantry staples</b><span>Buy once, they last three weeks or more</span></span>${icon('down', 'go')}</summary><ul class="list">${list.pantry.map(line)}</ul></details>` : ''}
    ${weekly ? html`<section class="card pad"><dl class="costs"><div><dt>The weekly shop${n > 1 ? `, for ${n} people` : ''}</dt><dd>${price(weekly)}</dd></div>${pantry ? html`<div><dt>First shop, with the pantry staples</dt><dd>${price(weekly + pantry)}</dd></div>` : ''}</dl></section>` : ''}
    ${list.note ? html`<p class="muted small">${list.note}</p>` : list.written ? '' : html`<p class="muted small">Added up from every meal on your plan this week.</p>`}`;
}
const trolleyBar = (n, total) => html`<div class="row-between"><p><b>${n === total ? 'All done' : `${n} of ${total}`}</b>${n === total ? '' : ' in the trolley'}</p>${n ? html`<button class="linkbtn" data-do="clearShop">Clear ticks</button>` : ''}</div>${bar(n, total, `${n} of ${total} items`)}`;

/* ---------- the plan itself ---------- */
export function planView(diet) {
  const t = diet.targets, r = diet.ranges || {};
  const row = (label, value, note) => value || note ? html`<div><dt>${label}</dt><dd><b>${value}</b>${note && note !== value ? html`<small>${note}</small>` : ''}</dd></div>` : '';
  return html`<section class="card pad"><div class="bignum"><b>${Number(t.kcal || 0).toLocaleString('en-GB')}<small> kcal a day</small></b></div>
      <dl class="aims">${row('Protein', t.p && `${t.p} g`, r.p)}${row('Carbs', t.c && `${t.c} g`, r.c)}${row('Fats', t.f && `${t.f} g`, r.f)}${row('Water', t.water && `${t.water} L`, r.water)}</dl></section>
    ${diet.notes?.length ? html`<section class="card pad"><dl class="good">${diet.notes.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl></section>` : ''}
    <section><div class="sec-head"><h2>Your week</h2></div><div class="card">${DAYS.map(d => { const ms = diet.slots.map(s => [s, mealById(diet, diet.week?.[d]?.[s]) || diet.meals.find(m => m.slot === s)]).filter(x => x[1]); return html`<details class="fold" ${d === dayName(today()) ? 'open' : ''}><summary><span><b>${niceLong(weekOf(today())[DAYS.indexOf(d)]).split(' ')[0].replace(',', '')}</b><span>${sum(ms.map(x => x[1].kcal)).toLocaleString('en-GB')} kcal · ${sum(ms.map(x => x[1].p))} g protein</span></span>${icon('down', 'go')}</summary><ul class="daymeals">${ms.map(([s, m]) => html`<li><button data-do="openRecipe" data-id="${m.id}" data-from="plan">${thumb(m)}<span><small>${s}</small>${m.name}</span></button></li>`)}</ul></details>`; })}</div></section>
    ${diet.tips?.length ? html`<section><div class="sec-head"><h2>Make it work</h2></div><ul class="tips">${diet.tips.map(x => html`<li>${x}</li>`)}</ul></section>` : ''}`;
}

/* ---------- actions ---------- */
let shownDiet = () => getDoc('diet');
/** Calum's side opens recipes from a client's plan, so it says which plan is on screen. */
export const setDiet = fn => { shownDiet = fn; };
const cooking = () => mealById(shownDiet() || getDoc('diet'), cook.id);
/** Redraws the parts of a recipe that depend on the serves, and leaves the rest of the page where it is. */
function reserve(id) { const m = cooking(); for (const [box, part] of [['cook', cookFor], ['ing', ingredients], ['how', method]]) { const el = document.getElementById(box); if (el) el.innerHTML = String(part(m)); } document.getElementById(id)?.focus({ preventScroll: true }); }
const slotOf = el => { const diet = getDoc('diet'), { date, slot } = el.dataset; return { diet, date, slot, m: planFor(diet, date, dayDoc(date)).find(x => x.slot === slot) }; };
const setMeal = (date, slot, change) => { const d = dayDoc(date); saveDay(date, { meals: { ...d.meals, [slot]: { ...d.meals?.[slot], ...change } } }); };
const goBack = () => go($('#meal-back')?.getAttribute('href') || '#/eat');
on({
  eatTab: el => go(el.dataset.k === 'today' ? '#/eat' : '#/eat/' + el.dataset.k),
  tickMeal(el) { const { date, slot, m } = slotOf(el); setMeal(date, slot, { id: m.meal.id, done: !m.done }); navigator.vibrate?.(12); render(); if (el.id === 'next-tick') toast(`${slot} ticked off`); },
  hadThem() { const d = dayDoc(), meals = { ...d.meals }; for (const m of nowAt(getDoc('diet')).behind) meals[m.slot] = { ...meals[m.slot], id: m.meal.id, done: true }; saveDay(today(), { meals }); navigator.vibrate?.(12); render(); },
  mealEaten(el) { const { date, slot, m } = slotOf(el); setMeal(date, slot, { id: m.meal.id, done: !m.done }); goBack(); toast(m.done ? `${slot} unticked` : `${slot} ticked off`); },
  swapMeal(el) { const { date, slot, id } = el.dataset; setMeal(date, slot, { id }); goBack(); toast(`${slot} swapped`); },
  openRecipe(el) { const { id, from } = el.dataset; if (S.me?.role === 'client') { go(mealLink(id, '-', '-', from)); return; } const m = mealById(shownDiet(), id); sheet(m.name, html`<img class="sheet-pic" src="${bigPhoto(m)}" alt="">${recipe(m)}`); },
  openPrep(el) {
    const { id, serves: days, people } = el.dataset, m = mealById(shownDiet() || getDoc('diet'), id), same = cook.id === id && cook.on === today() && cook.days === +days && cook.people === +people;
    if (!same) cook = { id, on: today(), people: +people, days: +days, ing: new Set(), step: new Set() };
    if (S.me?.role === 'client') { prepDay = location.hash.split('/')[3] || ''; go(mealLink(id, '-', '-', 'prep')); } else sheet(m.name, html`<img class="sheet-pic" src="${bigPhoto(m)}" alt="">${recipe(m)}`);
  },
  cookFor(el) { const { k, n } = el.dataset; cook[k] = Math.min(k === 'days' ? WEEK : PEOPLE, Math.max(1, cook[k] + +n)); if (k === 'people') write('oba:people', cook.people); reserve(el.id); },
  cookBatch(el) { cook.days = +el.dataset.n; reserve('ck-days-more'); },
  cooked(el) { const s = cook[el.dataset.k], i = +el.dataset.i; if (el.checked) s.add(i); else s.delete(i); keepAwake(); },
  addExtra(el) { sheet('Ate something else', html`<p class="muted">No drama. A rough guess is fine, and you can leave any of them blank.</p><form data-submit="saveExtra" data-date="${el.dataset.date}" class="stack"><label>What was it?<input name="name" required maxlength="60" placeholder="Pizza with the boys" autocomplete="off"></label><div class="two">${[['kcal', 'Calories', 800], ['p', 'Protein (g)', 35], ['c', 'Carbs (g)', 90], ['f', 'Fats (g)', 30]].map(([k, l, eg]) => html`<label>${l}<input name="${k}" inputmode="numeric" placeholder="${eg}" autocomplete="off"></label>`)}</div><button class="btn">Add it</button></form>`); },
  saveExtra(f) {
    const date = f.dataset.date, e = f.elements, val = k => { const n = num(e[k].value); return n == null ? null : Math.max(0, n); }, x = { name: e.name.value.trim(), kcal: val('kcal') || 0, p: val('p') || 0 };
    for (const k of ['c', 'f']) if (val(k) != null) x[k] = val(k);
    if (!x.kcal) x.kcal = Math.round(4 * (x.p + (x.c || 0)) + 9 * (x.f || 0));
    saveDay(date, { extras: [...(dayDoc(date).extras || []), x] }); closeSheet(); render();
  },
  dropExtra(el) { const date = el.dataset.date; saveDay(date, { extras: dayDoc(date).extras.filter((_, i) => i !== +el.dataset.i) }); render(); },
  shopFor(el) { shop.people = Math.min(PEOPLE, Math.max(1, shopFor() + +el.dataset.n)); write('oba:shop', shop); render(); },
  gotIt(el) { if (el.checked) shop.got[el.dataset.k] = 1; else delete shop.got[el.dataset.k]; write('oba:shop', shop); const all = shoppingList(getDoc('diet')).groups.flatMap(g => g.items); $('#trolley').innerHTML = String(trolleyBar(all.filter(x => shop.got[x.key]).length, all.length)); },
  clearShop() { shop.got = {}; write('oba:shop', shop); render(); },
});
