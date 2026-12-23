// Everything a client sees outside the workout itself.
import { S, allDocs, call, getDoc, load, save, setLocal } from './api.js';
import { PLANS, PHOTOS } from './core.js';
import { adherence, eaten, lines, mealById, planFor, shopping } from './food.js';
import { activeWorkout, beginWorkout, FEEL } from './workout.js';
import { allDays, clampWeek, demoUrl, doneLogs, groups, lastWeek, logDate, parseSets, phaseFor, strengthHistory, weekNumber, weekSessions, weeksOnTrack, nextSession } from './training.js';
import { bar, chain, closeSheet, empty, go, lineChart, on, render, seg, sheet, spark, toast, trend } from './ui.js';
import { $, addDays, addMonths, ago, DAYS, dayName, diffDays, firstName, html, icon, LB, monday, money, nice, niceLong, num, readKg, showKg, sum, today, toDate, weekOf } from './util.js';

const member = () => getDoc('membership') || { plan: 'performance', currency: 'AUD', status: 'active', start: today() };
const plan = () => PLANS[member().plan] || PLANS.performance;
const units = () => getDoc('settings')?.units || 'kg';
const dayDoc = (date = today()) => getDoc('day', date) || {};
const saveDay = (date, change) => save('day', date, { ...dayDoc(date), ...change });
const flag = k => { try { return localStorage.getItem(k); } catch { return null; } };
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;

export function clientTabs() {
  if (S.locked) return [{ id: 'you', label: 'You', icon: 'you' }];
  const p = plan();
  return [{ id: 'today', label: 'Today', icon: 'today' },
    p.train && { id: 'train', label: 'Train', icon: 'train', match: ['day', 'log'] }, p.eat && { id: 'eat', label: 'Eat', icon: 'eat', match: ['shopping'] },
    { id: 'progress', label: 'Progress', icon: 'progress', match: ['checkin'] }, { id: 'you', label: 'You', icon: 'you', match: ['photos'] }].filter(Boolean);
}
export function clientScreen([page, a]) {
  if (S.locked) return you();
  const p = plan();
  const screens = { today: todayScreen, train: p.train && train, day: p.train && (() => dayPreview(a)), log: () => logScreen(a), eat: p.eat && (() => eat(a)), shopping: p.eat && shoppingScreen, progress: () => progress(a), checkin: checkin, you, photos };
  return (screens[page] || todayScreen)();
}
const head = (title, sub = '', back = '') => html`<header class="head">${back ? html`<a class="back" href="${back}">${icon('left')} Back</a>` : ''}<h1>${title}</h1>${sub ? html`<p>${sub}</p>` : ''}</header>`;

/* ---------- Today ---------- */
const photoFor = name => /speed|sprint|condition|run|cardio|engine/i.test(name) ? 'speed' : /upper|push|pull|chest|back|shoulder|arm/i.test(name) ? 'upper' : /lower|leg|squat|glute/i.test(name) ? 'lower' : 'full';
const minutesOf = day => Math.round((8 * 60 + sum(groups(day).map(g => Math.max(...g.items.map(e => parseSets(e.sets).length)) * (g.items.length * 45 + Math.max(...g.items.map(e => e.rest || 0)))))) / 300) * 5;
const countOf = day => `${day.exercises.length} exercises, about ${minutesOf(day)} min`;

function hero() {
  const p = plan(), program = p.train && getDoc('program'), h = new Date().getHours();
  const hello = `${h < 12 ? 'Morning' : h < 18 ? 'Afternoon' : 'Evening'}, ${firstName(S.me.name)}`;
  const top = html`<div class="hero-top"><img src="/app/img/mark.svg" alt="" width="40"><div><b>${hello}</b><span>${niceLong(today())}</span></div></div>`;
  const wrap = (img, body) => html`<section class="hero"><img class="hero-img" src="/app/img/${img}.webp" alt="">${top}<div class="hero-in">${body}</div></section>`;
  if (!p.train) {
    const diet = getDoc('diet');
    if (!diet) return wrap('food', html`<h1>Your plan is on its way</h1><p>Calum is putting your meals together. You’ll see them here.</p>`);
    const meals = planFor(diet, today(), dayDoc()), n = meals.filter(m => m.done).length;
    return wrap('food', html`<h1>${n === meals.length ? 'All eaten. Good day.' : `Next up: ${meals.find(m => !m.done).slot}`}</h1><p>${n === meals.length ? 'Every meal ticked off.' : meals.find(m => !m.done).meal.name}</p>${chain(n, meals.length, `${n} of ${meals.length} meals eaten`)}<p class="hero-note">${n} of ${meals.length} meals eaten today</p>`);
  }
  if (!program) return wrap('full', html`<h1>Your program is on its way</h1><p>Calum is writing it now. You’ll see your first workout here.</p>`);
  const act = activeWorkout(), wk = weekSessions(program, allDocs('log')), next = nextSession(program, allDocs('log'));
  const links = html`${chain(wk.done.length, wk.planned.length, `${wk.done.length} of ${wk.planned.length} sessions done this week`)}<p class="hero-note">${wk.done.length} of ${wk.planned.length} sessions done this week</p>`;
  if (act) return wrap(photoFor(act.name), html`<h1>${act.name}</h1><p>${((a, t) => a ? `${a} of ${t} sets done.` : 'You’ve started this one.')(act.exercises.flatMap(e => e.sets).filter(x => x.done).length, act.exercises.flatMap(e => e.sets).length)}</p><a class="btn wide" href="#/workout">Carry on</a>${links}`);
  if (weekNumber(program) < 1) return wrap('full', html`<h1>Starts ${nice(program.start, { weekday: 'long' })}</h1><p>${program.name} begins on ${niceLong(program.start)}.</p><a class="btn wide" href="#/train">Look through it</a>`);
  const didToday = wk.done.find(l => logDate(l) === today());
  if (!next) return wrap('full', html`<h1>Week done</h1><p>Every session ticked off. Eat, sleep, go again on Monday.</p>${links}`);
  if (didToday) return wrap(photoFor(next.name), html`<h1>Trained today</h1><p>${didToday.data.name} is done. Next up is ${next.name}.</p><a class="btn btn--glass wide" href="#/day/${next.id}">See what’s next</a>${links}`);
  return wrap(photoFor(next.name), html`<h1>${next.name}</h1><p>${countOf(next)}</p><button class="btn wide" id="start" data-do="startDay" data-id="${next.id}">Start workout</button>${links}`);
}
const lastCheckinWeek = () => { const d = toDate(today()).getDay(); return d === 0 ? monday(today()) : d <= 2 ? addDays(monday(today()), -7) : null; };
function checkinDue() {
  const w = lastCheckinWeek();
  return w && !getDoc('checkin', w) && diffDays(member().start, addDays(w, 6)) >= 3 ? w : null;
}
export const photosNeeded = docs => (docs.find(d => d.kind === 'profile')?.data.noPhotos ? [] : PHOTOS.filter(v => !docs.some(d => d.kind === 'photo-added' && d.id === v)));

function notices() {
  const list = [], m = member(), missing = photosNeeded(S.docs);
  const add = (cls, i, title, text, href, extra = '') => list.push(html`<a class="notice ${cls}" href="${href}">${icon(i)}<span><b>${title}</b>${text}</span>${icon('right', 'go')}</a>${extra}`);
  if (m.status === 'due') add('notice--due', 'note', 'Payment didn’t go through', 'Usually it’s an expired card. Tap to sort it.', '#/you');
  if (checkinDue()) add('notice--gold', 'note', 'Time for your weekly check-in', 'It takes about a minute.', '#/checkin');
  if (missing.length) add('notice--gold', 'you', missing.length === 3 ? 'Add your starting photos' : `${missing.length} starting ${missing.length === 1 ? 'photo' : 'photos'} to go`, 'Calum needs front, side and back before you get going.', '#/photos');
  const seen = flag('oba:seen') || '';
  const reply = allDocs('reply').sort((a, b) => b.data.date.localeCompare(a.data.date))[0];
  if (reply && reply.data.date + reply.id > seen && diffDays(reply.data.date, today()) < 10) {
    const [kind, id] = reply.id.split(':');
    add('', 'note', 'Calum replied', reply.data.text, kind === 'log' ? `#/log/${id}` : '#/progress/checkins');
  }
  if (!standalone() && !flag('oba:setup') && matchMedia('(max-width: 800px)').matches) list.push(html`<div class="notice"><button class="notice-main" data-do="install">${icon('plus')}<span><b>Put this on your home screen</b>Then it opens like any other app.</span></button><button class="iconbtn" data-do="hideInstall" aria-label="Hide this">${icon('close')}</button></div>`);
  return list.length ? html`<section class="notices">${list}</section>` : '';
}
const mealRow = (m, date) => html`<li class="meal ${m.done ? 'is-done' : ''}"><button class="tickbtn ${m.done ? 'on' : ''}" id="ml-${m.slot}" data-do="tickMeal" data-date="${date}" data-slot="${m.slot}" aria-pressed="${String(m.done)}" aria-label="${m.slot}, ${m.meal.name}, eaten">${icon('check')}</button>
  <button class="meal-main" data-do="openMeal" data-date="${date}" data-slot="${m.slot}"><small>${m.slot}</small><b>${m.meal.name}</b><span>${m.meal.kcal} kcal · ${m.meal.p} g protein</span></button>${icon('right', 'go')}</li>`;

function todayScreen() {
  const p = plan(), d = dayDoc(), diet = p.eat && getDoc('diet'), date = today();
  const lastW = latestWeight(), waterGoal = (diet && diet.targets.water) || 3;
  return html`${hero()}<div class="page page--today">${notices()}
    ${diet ? html`<section><div class="sec-head"><h2>Today’s meals</h2><a href="#/eat">All food</a></div>${totals(diet, date)}<ul class="card list">${planFor(diet, date, d).map(m => mealRow(m, date))}</ul></section>` : ''}
    <section><div class="sec-head"><h2>Daily habits</h2></div><div class="habits">
      <div class="habit"><div>${icon('water')}<b>${d.water || 0}<small> of ${waterGoal} L</small></b><span>Water</span></div>${bar(d.water || 0, waterGoal, 'Water')}<div class="habit-btns"><button id="w-less" data-do="water" data-n="-0.25" aria-label="Take off 250 ml" ${d.water ? '' : 'disabled'}>−</button><button id="w-more" data-do="water" data-n="0.25">+ 250 ml</button></div></div>
      <div class="habit"><div>${icon('sleep')}<b>${d.sleep ?? '–'}<small> hours</small></b><span>Sleep last night</span></div>${bar(d.sleep || 0, 8, 'Sleep')}<div class="habit-btns">${d.sleep == null ? html`<button id="s-more" class="only" data-do="sleep" data-n="0">Add hours</button>` : html`<button id="s-less" data-do="sleep" data-n="-0.5" aria-label="Half an hour less">−</button><button id="s-more" data-do="sleep" data-n="0.5" aria-label="Half an hour more">+</button>`}</div></div>
      <button class="habit habit--wide" id="weigh" data-do="weigh">${icon('scale')}<span><b>${d.weight ? `${showKg(d.weight, units())} ${units()}` : 'Weigh in'}</b><span>${d.weight ? 'Logged this morning. Tap to change it.' : lastW ? `Last: ${showKg(lastW.v, units())} ${units()}, ${ago(lastW.date).toLowerCase()}. Three mornings a week is plenty.` : 'First thing in the morning, before breakfast.'}</span></span>${icon('right', 'go')}</button>
    </div></section></div>`;
}

/* ---------- Train ---------- */
let viewWeek = null;
function train() {
  const program = getDoc('program');
  if (!program) return html`${head('Train')}<div class="page">${empty('Your program is on its way', 'Calum is writing it now. It will show up here as soon as it’s ready.')}</div>`;
  const logs = allDocs('log'), now = clampWeek(program, weekNumber(program)), w = viewWeek || now, ph = phaseFor(program, w);
  const date = addDays(monday(program.start), (w - 1) * 7), wk = weekSessions(program, logs, date), track = weeksOnTrack(program, logs), last = lastWeek(program);
  const over = weekNumber(program) > last;
  const recent = doneLogs(logs).slice(0, 8);
  return html`${head(program.name, over ? 'You’ve finished this program. Calum will load the next one soon.' : `Week ${now} of ${last}`)}<div class="page">
    <div class="weeks" role="group" aria-label="Pick a week">${Array.from({ length: last }, (_, i) => i + 1).map(n => { const s = weekSessions(program, logs, addDays(monday(program.start), (n - 1) * 7)); return html`<button id="wk-${n}" class="${s.done.length >= s.planned.length ? 'full' : ''}" aria-pressed="${String(n === w)}" data-do="pickWeek" data-n="${n}"><small>Week</small>${n}${n === now ? html`<i>Now</i>` : ''}</button>`; })}</div>
    <section><div class="sec-head"><h2>${ph.name}</h2><span>${wk.done.length} of ${wk.planned.length} done</span></div>
    <ul class="card list">${ph.days.map((d, i) => { const l = wk.isDone(d); return html`<li><a class="linkrow" href="${l ? `#/log/${l.id}` : `#/day/${d.id}`}"><span class="tick ${l ? 'on' : ''}">${l ? icon('check') : i + 1}</span><span><b>${d.name}</b><span>${l ? `Done ${dayName(logDate(l))}, ${l.data.minutes} min` : countOf(d)}</span></span>${icon('right', 'go')}</a></li>`; })}</ul></section>
    ${track > 1 ? html`<section class="track">${chain(Math.min(track, 12), Math.min(track, 12), `${track} weeks on track`)}<p><b>${track} weeks on track.</b> A week counts when you do at least 80% of your sessions.</p></section>` : ''}
    <section><div class="sec-head"><h2>Past workouts</h2></div>${recent.length ? html`<ul class="card list">${recent.map(l => html`<li><a class="linkrow" href="#/log/${l.id}"><span><b>${l.data.name}</b><span>${nice(logDate(l), { weekday: 'short', day: 'numeric', month: 'short' })}, ${l.data.minutes} min</span></span>${getDoc('reply', 'log:' + l.id) ? html`<em class="pill pill--gold">Reply</em>` : ''}${icon('right', 'go')}</a></li>`)}</ul>` : empty('Nothing here yet', 'Finish your first workout and it will be saved here.')}</section></div>`;
}
const exList = day => groups(day).map(g => html`<li class="exgroup">${g.items.length > 1 ? html`<small>${g.items.length === 2 ? 'Superset' : 'Circuit'}, back to back</small>` : ''}${g.items.map(e => html`<div class="exrow"><span><b>${e.name}</b><span>${e.sets}${e.load ? ` · ${e.load}` : ''}</span></span><a class="demo-link" href="${demoUrl(e)}" target="_blank" rel="noopener">${icon('play')} Demo</a></div>`)}</li>`);
function dayPreview(id) {
  const program = getDoc('program'), day = program && allDays(program).find(d => d.id === id);
  if (!day) return train();
  const act = activeWorkout();
  return html`<section class="hero hero--short"><img class="hero-img" src="/app/img/${photoFor(day.name)}.webp" alt=""><a class="back" href="#/train">${icon('left')} Train</a><div class="hero-in"><h1>${day.name}</h1><p>${countOf(day)}</p></div></section>
    <div class="page">${act ? html`<a class="btn wide" href="#/workout">Carry on with ${act.name}</a>` : html`<button class="btn wide" data-do="startDay" data-id="${day.id}">Start workout</button>`}
    ${day.warmup ? html`<p class="card pad"><b>Warm-up</b><br>${day.warmup}</p>` : ''}<ul class="card list">${exList(day)}</ul></div>`;
}
export function logBody(l, u) {
  return html`<ul class="card list">${l.data.exercises.map(e => { const s = e.sets.filter(x => x.done); return html`<li class="exlog"><b>${e.name}</b><span class="muted">${e.scheme}</span><div class="chips">${s.length ? s.map(x => html`<span>${x.kg ? html`<b>${showKg(x.kg, u)}</b> x ` : ''}${x.secs ? `${x.secs} sec` : x.reps ?? '–'}</span>`) : html`<span class="skip">Skipped</span>`}</div></li>`; })}</ul>`;
}
export const quote = (who, text, coach) => html`<blockquote class="quote ${coach ? 'quote--coach' : ''}"><b>${who}</b><p>${text}</p></blockquote>`;
function logScreen(id) {
  const l = allDocs('log').find(x => x.id === id);
  if (!l) return train();
  const r = getDoc('reply', 'log:' + id);
  if (r) markSeen(r, 'log:' + id);
  return html`${head(l.data.name, `${niceLong(logDate(l))}. ${l.data.minutes} min${l.data.feel ? `, felt ${FEEL[l.data.feel - 1].toLowerCase()}` : ''}`, '#/train')}<div class="page">${l.data.note ? quote('You', l.data.note) : ''}${r ? quote('Calum', r.text, true) : ''}${logBody(l, units())}</div>`;
}

/* ---------- Eat ---------- */
function totals(diet, date) {
  const t = eaten(diet, date, dayDoc(date)), g = diet.targets;
  const one = (label, v, goal, unit) => html`<div><span>${label}</span><b>${Math.round(v).toLocaleString('en-GB')}<small> of ${Number(goal || 0).toLocaleString('en-GB')}${unit}</small></b>${bar(v, goal, `${label}: ${Math.round(v)} of ${goal}`)}</div>`;
  return html`<div class="totals">${one('Calories', t.kcal, g.kcal, '')}${one('Protein', t.p, g.p, ' g')}</div>`;
}
function eat(a) {
  const diet = getDoc('diet');
  if (!diet) return html`${head('Eat')}<div class="page">${empty('Your meal plan is on its way', 'Calum is putting it together. It will show up here as soon as it’s ready.')}</div>`;
  const date = /^\d{4}-\d\d-\d\d$/.test(a || '') && a <= addDays(today(), 7) ? a : today(), d = dayDoc(date), t = eaten(diet, date, d), future = date > today();
  return html`${head('Eat')}<div class="page"><div class="days" role="group" aria-label="Pick a day">${weekOf(date).map(x => { const n = x <= today() ? adherence(diet, x, getDoc('day', x)) : 0; return html`<a href="#/eat/${x}" id="ed-${x}" ${x === date ? 'aria-current=date' : ''} class="${n >= 0.8 ? 'full' : n > 0 ? 'part' : ''}"><small>${dayName(x)}</small><b>${toDate(x).getDate()}</b><i></i></a>`; })}</div>
    <section>${totals(diet, date)}<p class="macros">Carbs ${Math.round(t.c)} of ${diet.targets.c || '–'} g<span>Fat ${Math.round(t.f)} of ${diet.targets.f || '–'} g</span></p>
    <div class="sec-head"><h2>${date === today() ? 'Today’s meals' : niceLong(date)}</h2></div>
    <ul class="card list">${planFor(diet, date, d).map(m => future ? html`<li class="meal"><button class="meal-main" data-do="openMeal" data-date="${date}" data-slot="${m.slot}"><small>${m.slot}</small><b>${m.meal.name}</b><span>${m.meal.kcal} kcal · ${m.meal.p} g protein</span></button>${icon('right', 'go')}</li>` : mealRow(m, date))}
    ${(d.extras || []).map((x, i) => html`<li class="meal is-done"><span class="tick on">${icon('check')}</span><span class="meal-main"><small>Extra</small><b>${x.name}</b><span>${x.kcal} kcal · ${x.p} g protein</span></span><button class="iconbtn" data-do="dropExtra" data-date="${date}" data-i="${i}" aria-label="Remove ${x.name}">${icon('close')}</button></li>`)}</ul>
    <p class="muted small">Tap a meal for the recipe, or to swap it for something else.</p>${future ? '' : html`<button class="btn btn--line wide" data-do="addExtra" data-date="${date}">${icon('plus')} Ate something else</button>`}</section>
    <section><ul class="card list"><li><a class="linkrow" href="#/shopping">${icon('list', 'lead')}<span><b>Shopping list</b><span>Everything for the week</span></span>${icon('right', 'go')}</a></li><li><button class="linkrow" data-do="allRecipes">${icon('book', 'lead')}<span><b>All recipes</b><span>${diet.meals.length} meals in your plan</span></span>${icon('right', 'go')}</button></li></ul></section>
    ${diet.tips?.length ? html`<section><div class="sec-head"><h2>Make it work</h2></div><ul class="tips">${diet.tips.map(x => html`<li>${x}</li>`)}</ul></section>` : ''}</div>`;
}
const recipe = m => html`<dl class="macro-line">${[['kcal', m.kcal], ['protein', m.p + ' g'], ['carbs', m.c + ' g'], ['fat', m.f + ' g']].map(([k, v]) => html`<div><dd>${v}</dd><dt>${k}</dt></div>`)}</dl>${m.time || m.prep ? html`<p class="muted">${m.prep || m.time}</p>` : ''}
  ${m.ingredients ? html`<h3>Ingredients</h3><ul class="ing">${lines(m.ingredients).map(x => html`<li>${x}</li>`)}</ul>` : ''}${m.method ? html`<h3>Method</h3><ol class="method">${lines(m.method).map(x => html`<li>${x.replace(/^\d+[.)]\s*/, '')}</li>`)}</ol>` : ''}`;
let shop = null;
function shoppingScreen() {
  const diet = getDoc('diet');
  if (!diet) return eat();
  const week = monday(today());
  try { shop = JSON.parse(localStorage.getItem('oba:shop')); } catch { shop = null; }
  if (!shop || shop.week !== week) shop = { week, got: {} };
  return html`${head('Shopping list', 'Everything for one week on your plan, already added up.', '#/eat')}<div class="page"><ul class="card list">${shopping(diet).map(x => html`<li><label class="shop"><input type="checkbox" data-change="gotIt" data-k="${x.key}" ${shop.got[x.key] ? 'checked' : ''}><span class="tick">${icon('check')}</span><span>${x.text}<small>${x.meals.join(', ')}</small></span></label></li>`)}</ul></div>`;
}

/* ---------- Progress ---------- */
const weights = (docs = S.docs) => { const m = new Map(); for (const d of allDocs('checkin', docs)) if (d.data.weight) m.set(d.data.date, d.data.weight); for (const d of allDocs('day', docs)) if (d.data.weight) m.set(d.id, d.data.weight); return [...m].map(([date, v]) => ({ date, v })).sort((a, b) => a.date.localeCompare(b.date)); };
export { weights };
const lastSleep = () => { for (let i = 1; i < 8; i++) { const v = dayDoc(addDays(today(), -i)).sleep; if (v) return v; } return 7.5; };
const latestWeight = () => weights().at(-1);
export function weightPanel(docs, u) {
  const raw = weights(docs), conv = p => ({ ...p, v: u === 'lb' ? p.v * LB : p.v }), t = trend(raw);
  if (!raw.length) return empty('No weigh-ins yet', 'Log one and the chart starts here.');
  const from = getDoc('profile', 'main', docs)?.startWeight || raw[0].v, now = t.at(-1).v, diff = now - from;
  const f = v => (u === 'lb' ? v * LB : v).toFixed(1);
  return html`<div class="card pad"><div class="bignum"><b>${f(now)}<small> ${u}</small></b><span>7-day average</span><em>${Math.abs(diff) < 0.05 ? 'Same as when you started' : html`${diff < 0 ? 'Down' : 'Up'} ${f(Math.abs(diff))} ${u} since the start`}</em></div>
    ${lineChart(t.map(conv), { fmt: (v, axis) => axis ? String(v) : `${v.toFixed(1)} ${u}`, label: 'Body weight, 7-day average', dots: raw.map(conv) })}<p class="muted small">The line is your 7-day average. The dots are single weigh-ins, which bounce around with food and water.</p></div>`;
}
let openLift = null;
export function strengthPanel(docs, u, action = 'pickLift') {
  const lifts = strengthHistory(allDocs('log', docs));
  if (!lifts.length) return empty('No lifts yet', 'Log a workout with weights and your strength shows here.');
  const sel = lifts.find(l => l.name === openLift) || lifts[0], conv = v => u === 'lb' ? v * LB : v, gain = sel.points.at(-1).v - sel.points[0].v;
  return html`<div class="card pad"><div class="bignum"><b>${Math.round(conv(sel.points.at(-1).v))}<small> ${u}</small></b><span>${sel.name}, estimated max</span><em>${sel.points.length < 2 ? 'First one logged' : gain >= 0.5 ? `Up ${Math.round(conv(gain))} ${u} since the start` : 'Holding steady'}</em></div>${lineChart(sel.points.map(p => ({ ...p, v: conv(p.v) })), { fmt: (v, axis) => axis ? String(v) : `${Math.round(v)} ${u}`, label: `${sel.name} estimated one-rep max` })}<p class="muted small">Estimated one-rep max: the most you could likely lift once, worked out from your best set each session.</p></div>
    <ul class="card list">${lifts.map(l => html`<li><button class="linkrow ${l === sel ? 'is-on' : ''}" data-do="${action}" data-k="${l.name}" aria-pressed="${String(l === sel)}"><span><b>${l.name}</b><span>Best set ${(b => `${showKg(b.kg, u)} ${u} x ${b.reps}`)(l.points.reduce((a, p) => p.v > a.v ? p : a).top)}</span></span>${spark(l.points)}</button></li>`)}</ul>`;
}
export const SCALE = { sleep: ['Sleep', ['Terrible', 'Poor', 'OK', 'Good', 'Great']], energy: ['Energy', ['Flat', 'Low', 'OK', 'Good', 'Flying']], hunger: ['Hunger', ['Never', 'A little', 'Normal', 'Hungry', 'Starving']], stress: ['Stress', ['None', 'Low', 'Some', 'High', 'Very high']], training: ['Training', ['Rough', 'Below par', 'OK', 'Good', 'Great']] };
export const answers = (c, u) => html`<dl class="answers">${c.weight ? html`<div><dt>Weight</dt><dd>${showKg(c.weight, u)} ${u}</dd></div>` : ''}${Object.entries(SCALE).filter(([k]) => c[k]).map(([k, [l, w]]) => html`<div><dt>${l}</dt><dd>${w[c[k] - 1]}<span class="dots5" aria-hidden="true">${[1, 2, 3, 4, 5].map(i => html`<i class="${i <= c[k] ? 'on' : ''}"></i>`)}</span></dd></div>`)}</dl>`;
function progress(tab) {
  const p = plan(), tabs = [['weight', 'Weight'], p.train && ['strength', 'Strength'], ['checkins', 'Check-ins']].filter(Boolean), cur = tabs.some(t => t[0] === tab) ? tab : 'weight';
  let body;
  if (cur === 'weight') body = html`${weightPanel(S.docs, units())}<button class="btn btn--line wide" data-do="weigh">${icon('plus')} Log a weigh-in</button>`;
  if (cur === 'strength') body = strengthPanel(S.docs, units());
  if (cur === 'checkins') {
    const list = allDocs('checkin').sort((a, b) => b.id.localeCompare(a.id)), due = checkinDue(), thisWeek = monday(today());
    list.forEach(c => { const r = getDoc('reply', 'checkin:' + c.id); if (r) markSeen(r, 'checkin:' + c.id); });
    body = html`${due ? html`<a class="btn wide" href="#/checkin">Do this week’s check-in</a>` : getDoc('checkin', thisWeek) ? '' : html`<div class="card pad row-between"><p>Your next check-in is on Sunday.</p><a class="btn btn--small btn--line" href="#/checkin">Do it early</a></div>`}
      ${list.length ? list.map(c => { const r = getDoc('reply', 'checkin:' + c.id); return html`<article class="card pad ci"><h3>Week of ${nice(c.id)}</h3>${answers(c.data, units())}${c.data.note ? quote('You', c.data.note) : ''}${r ? quote('Calum', r.text, true) : html`<p class="muted small">Sent. Calum will reply here.</p>`}</article>`; }) : empty('No check-ins yet', 'Every Sunday you’ll answer a few quick questions, and Calum replies here.')}`;
  }
  return html`${head('Progress')}<div class="page">${seg(tabs, cur, 'progressTab')}${body}</div>`;
}
const markSeen = (r, id) => { try { const k = r.date + id; if (k > (localStorage.getItem('oba:seen') || '')) localStorage.setItem('oba:seen', k); } catch { /* fine */ } };
function checkin() {
  const w = checkinDue() || monday(today()), had = getDoc('checkin', w), last = latestWeight(), week = weekOf(w), sl = week.map(d => getDoc('day', d)?.sleep).filter(Boolean);
  return html`${head('Weekly check-in', `Week of ${nice(w)}. Be honest, it’s how Calum adjusts your plan.`, '#/progress/checkins')}<div class="page"><form data-submit="sendCheckin" data-week="${w}" class="stack ci-form">
    <label class="card pad inline">Weight this morning<span class="unit"><input name="weight" inputmode="decimal" autocomplete="off" data-select value="${had?.weight ? showKg(had.weight, units()) : last && diffDays(last.date, today()) < 2 ? showKg(last.v, units()) : ''}" placeholder="${last ? showKg(last.v, units()) : ''}">${units()}</span></label>
    ${Object.entries(SCALE).filter(([k]) => k !== 'training' || plan().train).map(([k, [l, words]]) => html`<fieldset class="card pad scale"><legend>${l}</legend>${k === 'sleep' && sl.length ? html`<p class="muted small">You averaged ${(sum(sl) / sl.length).toFixed(1)} hours a night.</p>` : ''}<div>${words.map((word, i) => html`<label><input type="radio" name="${k}" value="${i + 1}" required ${had?.[k] === i + 1 ? 'checked' : ''}><span><b>${i + 1}</b>${word}</span></label>`)}</div></fieldset>`)}
    <label class="card pad">Anything Calum should know? (optional)<textarea name="note" rows="4" maxlength="2000" placeholder="Wins, niggles, what’s coming up this week">${had?.note || ''}</textarea></label>
    <button class="btn wide">${had ? 'Update check-in' : 'Send to Calum'}</button></form></div>`;
}

/* ---------- You ---------- */
export function membershipFacts(m) {
  const p = PLANS[m.plan] || PLANS.performance, cur = m.currency || 'AUD', t = today();
  const price = m.price ?? Math.round(p.price[cur] * (m.founding && m.plan !== 'elite' ? 0.8 : 1) * 100) / 100;
  let n = 0; while (addMonths(m.start, n + 1) <= t) n++;
  const minEnd = addMonths(m.start, 3), inMin = t < minEnd;
  return { p, price, cur, month: n + 1, next: addMonths(m.start, t < m.start ? 0 : n + 1), minEnd, inMin, label: { active: 'Active', due: 'Payment due', paused: 'Paused', ending: 'Ending' }[m.status] || 'Active' };
}
function you() {
  const m = member(), f = membershipFacts(m), missing = photosNeeded(S.docs), noPhotos = getDoc('profile')?.noPhotos;
  return html`${head(S.me.name, S.locked ? '' : getDoc('profile')?.goal || '')}<div class="page">
    ${S.locked ? html`<div class="notice notice--due">${icon('lock')}<span><b>Your access is paused</b>Your workouts and food are safe. They come back as soon as your membership is sorted. Message Calum if you need a hand.</span></div>` : ''}
    <section class="mcard"><div class="mcard-top"><img src="/app/img/mark.svg" alt="" width="44"><em class="pill pill--${m.status}">${f.label}</em></div><h2>${f.p.name}</h2><p>${money(f.price, f.cur)} a month${m.founding ? ', founding member price' : ''}</p>
      <dl><div><dt>${m.status === 'ending' ? 'Ends' : 'Next payment'}</dt><dd>${m.status === 'paused' ? 'Paused' : nice(m.status === 'ending' && m.ends ? m.ends : f.next)}</dd></div><div><dt>Member since</dt><dd>${nice(m.start, { month: 'short', year: 'numeric' })}</dd></div></dl>
      ${f.inMin ? html`<div class="mcard-min">${chain(Math.min(f.month, 3), 3, `Month ${f.month} of 3`)}<p>Month ${f.month} of your 3-month minimum. After ${nice(f.minEnd)} it runs month to month.</p></div>` : html`<p class="mcard-note">You’re past the 3-month minimum, so your plan runs month to month.</p>`}</section>
    ${m.status === 'due' ? html`<div class="notice notice--due">${icon('note')}<span><b>Your last payment didn’t go through</b>Usually it’s an expired card. Update it below and you’re all set.</span></div>` : ''}
    <ul class="card list"><li><button class="linkrow" data-do="billing"><span><b>Card and invoices</b><span>Update your card, see past payments</span></span>${icon('right', 'go')}</button></li>
      <li><button class="linkrow" data-do="included"><span><b>What’s in your plan</b><span>${f.p.includes.length} things included</span></span>${icon('right', 'go')}</button></li>
      <li><a class="linkrow" href="/cancel" target="_blank" rel="noopener"><span><b>Cancel my plan</b><span>${f.inMin ? `Runs to at least ${nice(f.minEnd)}` : 'Runs to the end of the month you’ve paid for'}</span></span>${icon('right', 'go')}</a></li></ul>
    ${S.locked ? '' : html`<section><div class="sec-head"><h2>Profile</h2></div><ul class="card list">
      ${noPhotos ? '' : html`<li><a class="linkrow" href="#/photos"><span><b>Starting photos</b><span>${missing.length ? `${3 - missing.length} of 3 added` : 'All three added'}</span></span>${missing.length ? html`<em class="pill pill--due">To do</em>` : html`<span class="tick on">${icon('check')}</span>`}${icon('right', 'go')}</a></li>`}
      <li class="linkrow"><span><b>Weights in</b><span>For lifting and body weight</span></span>${seg([['kg', 'kg'], ['lb', 'lb']], units(), 'setUnits')}</li>
      ${plan().whatsapp && m.whatsapp ? html`<li><a class="linkrow" href="https://wa.me/${String(m.whatsapp).replace(/\D/g, '')}" target="_blank" rel="noopener"><span><b>WhatsApp Calum</b><span>Replies within 24 hours on weekdays</span></span>${icon('right', 'go')}</a></li>` : ''}
      ${standalone() ? '' : html`<li><button class="linkrow" data-do="install"><span><b>Put this on your home screen</b><span>Then it opens like any other app</span></span>${icon('right', 'go')}</button></li>`}</ul></section>`}
    <p class="foot"><a href="/privacy-policy" target="_blank" rel="noopener">Privacy</a><a href="/terms-of-service" target="_blank" rel="noopener">Terms</a>${S.demo ? html`<button data-do="demoReset">Reset the demo</button>` : html`<button data-do="signOut">Sign out</button>`}</p></div>`;
}

/* ---------- Starting photos ---------- */
const pics = {};
export async function loadPhotos(base, docs, el) {
  for (const box of (el || document).querySelectorAll('[data-photo]')) {
    const v = box.dataset.photo, added = docs.find(d => d.kind === 'photo-added' && d.id === v)?.data;
    if (!added) continue;
    const key = `${base}/${v}/${added.at || added.date}`;
    try { pics[key] ||= (await call('GET', `${base}/${v}`)).image; const img = new Image(); img.src = pics[key]; img.alt = `${v} photo`; box.querySelector('img')?.remove(); box.prepend(img); box.classList.add('has'); }
    catch { box.classList.add('miss'); }
  }
}
export const POSE = { front: '<circle cx="50" cy="22" r="11"/><path d="M50 36c-14 0-20 5-21 14l-4 30 7 2 6-24 1 30-3 48h10l4-40 4 40h10l-3-48 1-30 6 24 7-2-4-30c-1-9-7-14-21-14z"/>', side: '<circle cx="52" cy="22" r="11"/><path d="M50 36c-9 0-13 6-13 16l2 26c0 5 2 8 3 11l-3 47h16l3-46c4-8 5-18 4-30 0-15-3-24-12-24z"/>', back: '<circle cx="50" cy="22" r="11"/><path d="M50 36c-14 0-20 5-21 14l-4 30 7 2 6-24 1 30-3 48h10l4-40 4 40h10l-3-48 1-30 6 24 7-2-4-30c-1-9-7-14-21-14z"/><path d="M50 42v34M41 48c3 5 6 6 9 6s6-1 9-6" fill="none" stroke="#e7e3d8" stroke-width="2.5"/>' };
export const silhouette = v => { const t = document.createElement('div'); t.innerHTML = `<svg viewBox="0 0 100 150" aria-hidden="true">${POSE[v]}</svg>`; return t.innerHTML; };
function photos() {
  const missing = photosNeeded(S.docs);
  queueMicrotask(() => { document.querySelectorAll('[data-photo] .pose').forEach(p => { p.innerHTML = silhouette(p.parentElement.dataset.photo); }); loadPhotos('/photo', S.docs); });
  return html`${head('Starting photos', missing.length ? 'Three photos before you start, so you and Calum can see how far you’ve come.' : 'All done. These are your starting point.', '#/you')}<div class="page">
    <div class="shots">${PHOTOS.map(v => { const has = !missing.includes(v); return html`<div class="shot-wrap"><label class="shot" data-photo="${v}"><span class="pose"></span><input type="file" accept="image/*" data-change="addPhoto" data-v="${v}" class="sr" aria-label="${has ? 'Change' : 'Add'} ${v} photo"><span class="shot-label">${has ? icon('check') : icon('plus')} ${v[0].toUpperCase() + v.slice(1)}</span></label>${has ? html`<button class="linkbtn" data-do="removePhoto" data-v="${v}">Remove</button>` : ''}</div>`; })}</div>
    <label class="consent card pad"><input type="checkbox" id="consent" ${missing.length < 3 || flag('oba:consent') ? 'checked' : ''} data-change="consent"><span class="tick">${icon('check')}</span><span>I’m 18 or over, and I’m happy for Calum to see these photos.</span></label>
    <section class="card pad"><h3>How to take them</h3><ul class="tips"><li>Shorts, or shorts and a sports top. Same outfit next time.</li><li>Stand 2 to 3 metres from the phone, with your whole body in frame.</li><li>Face a window so the light is on you.</li><li>Stand relaxed. No flexing needed.</li></ul></section>
    <p class="muted small">Only you and Calum can see these. They’re never used in posts or marketing unless you say yes in writing, and you can remove them here at any time.</p></div>`;
}
/** Shrinks the photo on the phone, which also strips hidden details such as where it was taken. */
async function shrink(file) {
  const url = URL.createObjectURL(file), img = new Image();
  img.src = url;
  try { await img.decode(); } catch { URL.revokeObjectURL(url); throw new Error('That file didn’t open as a photo. Try another one.'); }
  const k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  let q = 0.82, out = c.toDataURL('image/jpeg', q);
  while (out.length > 850000 && q > 0.4) { q -= 0.12; out = c.toDataURL('image/jpeg', q); }
  return out;
}

/* ---------- actions ---------- */
let installEvent = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; });
const slotOf = el => { const diet = getDoc('diet'), { date, slot } = el.dataset; return { diet, date, slot, m: planFor(diet, date, dayDoc(date)).find(x => x.slot === slot) }; };
const setMeal = (date, slot, change) => { const d = dayDoc(date); saveDay(date, { meals: { ...d.meals, [slot]: { ...d.meals?.[slot], ...change } } }); };
on({
  startDay(el) { const day = allDays(getDoc('program')).find(d => d.id === el.dataset.id); beginWorkout(day); },
  pickWeek(el) { viewWeek = +el.dataset.n; render(); },
  progressTab: el => go('#/progress/' + el.dataset.k),
  pickLift(el) { openLift = el.dataset.k; render(); scrollTo({ top: 0, behavior: 'smooth' }); },
  setUnits(el) { save('settings', 'main', { ...getDoc('settings'), units: el.dataset.k }); render(); },
  tickMeal(el) { const { date, slot, m } = slotOf(el); setMeal(date, slot, { id: m.meal.id, done: !m.done }); navigator.vibrate?.(12); render(); },
  openMeal(el) {
    const { diet, date, slot, m } = slotOf(el), others = diet.meals.filter(x => x.slot === slot && x.id !== m.meal.id);
    sheet(m.meal.name, html`${recipe(m.meal)}${date <= today() ? html`<button class="btn wide" data-do="sheetTick" data-date="${date}" data-slot="${slot}">${m.done ? 'Not eaten yet' : 'Mark as eaten'}</button>` : ''}
      ${others.length ? html`<h3>Swap it for</h3><ul class="card list">${others.map(o => html`<li><button class="linkrow" data-do="swapMeal" data-date="${date}" data-slot="${slot}" data-id="${o.id}">${icon('swap', 'lead')}<span><b>${o.name}</b><span>${o.kcal} kcal · ${o.p} g protein</span></span></button></li>`)}</ul>` : ''}`);
  },
  sheetTick(el) { const { date, slot, m } = slotOf(el); setMeal(date, slot, { id: m.meal.id, done: !m.done }); closeSheet(); render(); },
  swapMeal(el) { const { date, slot, id } = el.dataset; setMeal(date, slot, { id }); closeSheet(); render(); toast(`${slot} swapped`); },
  allRecipes() { const diet = getDoc('diet'); sheet('All recipes', html`${diet.slots.map(s => html`<h3>${s}</h3><ul class="card list">${diet.meals.filter(m => m.slot === s).map(m => html`<li><button class="linkrow" data-do="openRecipe" data-id="${m.id}"><span><b>${m.name}</b><span>${m.kcal} kcal · ${m.p} g protein</span></span>${icon('right', 'go')}</button></li>`)}</ul>`)}`); },
  openRecipe(el) { const m = mealById(getDoc('diet'), el.dataset.id); sheet(m.name, html`${recipe(m)}<button class="btn btn--quiet wide" data-do="allRecipes">Back to all recipes</button>`); },
  addExtra(el) { sheet('Ate something else', html`<p class="muted">No drama. A rough guess is fine.</p><form data-submit="saveExtra" data-date="${el.dataset.date}" class="stack"><label>What was it?<input name="name" required maxlength="60" placeholder="Pizza with the boys" autocomplete="off"></label><div class="two"><label>Calories<input name="kcal" inputmode="numeric" placeholder="800" autocomplete="off"></label><label>Protein (g)<input name="p" inputmode="numeric" placeholder="35" autocomplete="off"></label></div><button class="btn">Add it</button></form>`); },
  saveExtra(f) { const date = f.dataset.date; saveDay(date, { extras: [...(dayDoc(date).extras || []), { name: f.elements.name.value.trim(), kcal: Math.max(0, num(f.kcal.value) || 0), p: Math.max(0, num(f.p.value) || 0) }] }); closeSheet(); render(); },
  dropExtra(el) { const date = el.dataset.date; saveDay(date, { extras: dayDoc(date).extras.filter((_, i) => i !== +el.dataset.i) }); render(); },
  gotIt(el) { if (el.checked) shop.got[el.dataset.k] = 1; else delete shop.got[el.dataset.k]; localStorage.setItem('oba:shop', JSON.stringify(shop)); },
  water(el) { const n = Math.max(0, Math.round(((dayDoc().water || 0) + +el.dataset.n) * 100) / 100); saveDay(today(), { water: n }); render(); },
  sleep(el) { const s = dayDoc().sleep; saveDay(today(), { sleep: s == null ? lastSleep() : Math.min(14, Math.max(0, s + +el.dataset.n)) }); render(); },
  weigh() { const u = units(), w = dayDoc().weight; sheet('Weigh in', html`<p class="muted">Best first thing in the morning, before breakfast.</p><form data-submit="saveWeight" class="stack"><label>Weight today<span class="unit unit--big"><input name="weight" inputmode="decimal" autocomplete="off" required data-select value="${w ? showKg(w, u) : ''}" placeholder="${showKg(latestWeight()?.v, u)}">${u}</span></label><button class="btn">Save</button></form>`); $('#sheet input').focus(); },
  saveWeight(f) { const kg = readKg(f.weight.value, units()); if (!kg || kg < 30 || kg > 300) throw new Error('That weight doesn’t look right. Check the number.'); saveDay(today(), { weight: Math.round(kg * 100) / 100 }); closeSheet(); render(); toast('Weigh-in saved'); },
  sendCheckin(f) {
    const w = f.dataset.week, d = { date: today(), note: f.note.value.trim() }, kg = readKg(f.weight.value, units());
    if (kg && (kg < 30 || kg > 300)) throw new Error('That weight doesn’t look right. Check the number.');
    if (kg) d.weight = Math.round(kg * 100) / 100;
    for (const k of Object.keys(SCALE)) if (f[k]) d[k] = +f[k].value;
    save('checkin', w, d); go('#/progress/checkins'); toast('Sent to Calum');
  },
  included() { const p = plan(); sheet(p.name, html`<ul class="ticks">${p.includes.map(x => html`<li>${icon('check')}${x}</li>`)}</ul>`); },
  billing() { const l = member().billing; if (l && /^https:\/\/[\w.-]*stripe\.com\//.test(l)) { open(l, '_blank', 'noopener'); return; } sheet('Card and invoices', html`<p>${S.demo ? 'In the real app this opens your secure Stripe page, where clients update their card and download invoices.' : 'Your billing page isn’t linked yet. Message Calum to get it.'}</p><button class="btn wide mt" data-do="closeSheet">Got it</button>`); },
  async install() {
    if (installEvent) { installEvent.prompt(); await installEvent.userChoice; installEvent = null; return; }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (/mac/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    sheet('Put it on your home screen', html`<ol class="steps">${(ios ? ['Tap the Share button. It’s the square with an arrow pointing up.', 'Scroll down and tap “Add to Home Screen”.', 'Tap “Add”. Open it from your home screen from now on.'] : ['Tap the three dots in the top corner of your browser.', 'Tap “Add to Home screen” or “Install app”.', 'Tap “Install”. Open it from your home screen from now on.']).map(x => html`<li>${x}</li>`)}</ol>${ios ? html`<p class="muted small">Can’t see Share? Tap the three dots next to the web address first. You’ll sign in once more inside the app.</p>` : ''}<button class="btn wide" data-do="closeSheet">Got it</button>`);
  },
  hideInstall() { localStorage.setItem('oba:setup', '1'); render(); },
  consent(el) { if (el.checked) localStorage.setItem('oba:consent', '1'); else localStorage.removeItem('oba:consent'); },
  async addPhoto(el) {
    const file = el.files[0]; el.value = '';
    if (!file) return;
    if (!$('#consent').checked) { $('.consent').classList.add('shake'); throw new Error('Tick the box below the photos first.'); }
    const v = el.dataset.v; toast('Adding your photo');
    const image = await shrink(file);
    await call('PUT', '/photo/' + v, { image, consent: true });
    setLocal(S.docs, 'photo-added', v, { date: today(), at: Date.now(), consent: true });
    render(); toast(photosNeeded(S.docs).length ? 'Added' : 'All three added. Nice work.');
  },
  async removePhoto(el) { const v = el.dataset.v; await call('DELETE', '/photo/' + v); S.docs = S.docs.filter(d => !(d.kind === 'photo-added' && d.id === v)); render(); toast('Photo removed'); },
});
export { load, DAYS };
