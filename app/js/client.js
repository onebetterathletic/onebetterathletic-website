// Everything a client sees outside the workout itself.
import { S, allDocs, call, getDoc, load, save, setLocal } from './api.js';
import { can, dayDoc, lockedPanel, member, plan, saveDay, units } from './access.js';
import { foundingOff, PHOTOS, planWith } from './core.js';
import { eat, mealRow, totals } from './eat.js';
import { adherence, planFor } from './food.js';
import { activeWorkout, beginWorkout, FEEL } from './workout.js';
import { allDays, clampWeek, currentProgram, doneLogs, groupKind, groups, lastWeek, logDate, phaseFor, scoreText, sessionMins, setAmount, stepOf, strengthHistory, upNext, weekNumber, weekSessions, weeksOnTrack, trainDays, weekPlan } from './training.js';
import { bar, chain, closeSheet, empty, go, lineChart, on, render, seg, sheet, spark, toast, trend } from './ui.js';
import { $, addDays, addMonths, ago, DAYS, dayName, diffDays, firstName, html, icon, LB, monday, money, nice, niceLong, readKg, showKg, sum, today, toDate, weekOf } from './util.js';
import { watchButton } from './video.js';

const program = () => can('train') ? currentProgram(S.docs) : null;
const flag = k => { try { return localStorage.getItem(k); } catch { return null; } };
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;

export function clientTabs() {
  if (S.locked) return [{ id: 'you', label: 'You', icon: 'you' }];
  return [{ id: 'today', label: 'Home', icon: 'today' }, { id: 'train', label: 'Train', icon: 'train', match: ['day', 'log'], locked: !can('train') }, { id: 'eat', label: 'Eat', icon: 'eat', locked: !can('eat') },
    { id: 'progress', label: 'Progress', icon: 'progress', match: ['checkin'] }, { id: 'you', label: 'You', icon: 'you', match: ['photos'] }];
}
export function clientScreen([page, a, from]) {
  if (S.locked) return you();
  if ((page || 'today') === 'today' && !['today', 'day', 'log'].includes(lastPage)) pick = null;
  lastPage = page || 'today';
  const screens = { today: todayScreen, train, day: () => dayPreview(a, from), log: () => logScreen(a, from), eat: () => eat(a), shopping: () => eat('shopping'), progress: () => progress(a), checkin, you, photos };
  return (screens[page] || todayScreen)();
}
const head = (title, sub = '', back = '') => html`<header class="head">${back ? html`<a class="back" href="${back}">${icon('left')} Back</a>` : ''}<h1>${title}</h1>${sub ? html`<p>${sub}</p>` : ''}</header>`;

/* ---------- Today ---------- */
const photoFor = name => /speed|sprint|condition|run|cardio|engine/i.test(name) ? 'speed' : /upper|push|pull|chest|back|shoulder|arm/i.test(name) ? 'upper' : /lower|leg|squat|glute/i.test(name) ? 'lower' : 'full';
const countOf = day => `${day.exercises.length} ${day.exercises.length === 1 ? 'exercise' : 'exercises'}, about ${sessionMins(day)} min`;

/** How many sessions they have a week right now. */
const perWeek = () => { const P = program(); return P ? Math.min(phaseFor(P, clampWeek(P, weekNumber(P))).days.length, 7) : 0; };
/* The calendar at the top: this week, or the whole month. `pick` is the day they tapped, for as long as they stay on the home page that day. */
let pick = null, monthOpen = false, lastPage = '';
const picked = () => pick && pick.on === today() ? pick.date : today();
export const myDays = (docs = S.docs) => getDoc('settings', 'main', docs)?.days;
const week = date => weekPlan(S.docs, date, myDays());
/** "Mon, Tue, Thu, Fri" or "Mon to Fri". */
export function daysText(list) {
  const runs = [];
  for (const d of list) { const r = runs.at(-1); if (r && r.at(-1) === d - 1) r.push(d); else runs.push([d]); }
  return runs.flatMap(r => r.length > 2 ? `${DAYS[r[0]]} to ${DAYS[r.at(-1)]}` : r.map(d => DAYS[d])).join(', ');
}
function calendar(date) {
  const first = `${date.slice(0, 8)}01`, last = addDays(addMonths(first, 1), -1), weeks = [];
  if (monthOpen) for (let m = monday(first); m <= last; m = addDays(m, 7)) weeks.push(m); else weeks.push(monday(date));
  const diet = !can('train') && getDoc('diet');
  const cell = x => {
    const n = toDate(x.date).getDate(), ate = diet && x.date <= today() && adherence(diet, x.date, getDoc('day', x.date)) >= 0.8, done = x.logs.length > 0 || ate, plan = can('train') && x.day;
    const says = [niceLong(x.date), x.logs.length ? `${x.logs[0].data.name}, done` : ate ? 'meals eaten' : plan ? x.day.name : ''].filter(Boolean).join(', ');
    return html`<button id="cal-${x.date}" data-do="pickDay" data-date="${x.date}" class="${[x.date === today() ? 'is-today' : '', monthOpen && x.date.slice(0, 7) !== date.slice(0, 7) ? 'is-out' : ''].join(' ')}" aria-pressed="${String(x.date === date)}" aria-label="${says}"><b>${n}</b><i>${done ? icon('check', 'did') : plan ? icon('train') : ''}</i></button>`;
  };
  return html`<div class="cal"><div class="cal-top"><button class="cal-month" id="cal-month" data-do="calMonth" aria-expanded="${String(monthOpen)}">${nice(date, { month: 'long', ...(date.slice(0, 4) !== today().slice(0, 4) && { year: 'numeric' }) })}${icon('down')}</button>${date === today() ? '' : html`<button class="cal-now" id="cal-now" data-do="pickDay" data-date="${today()}">Today</button>`}<button class="iconbtn" id="cal-back" data-do="calGo" data-n="-1" aria-label="${monthOpen ? 'Last month' : 'Last week'}">${icon('left')}</button><button class="iconbtn" id="cal-next" data-do="calGo" data-n="1" aria-label="${monthOpen ? 'Next month' : 'Next week'}">${icon('right')}</button></div>
    <div class="cal-days"><div class="cal-names" aria-hidden="true">${DAYS.map(x => html`<small>${x}</small>`)}</div>${weeks.map(w => html`<div>${week(w).days.map(cell)}</div>`)}</div></div>`;
}
const whenText = date => { const n = diffDays(today(), date); return n === 1 ? 'tomorrow' : n < 7 ? nice(date, { weekday: 'long' }) : nice(date, { weekday: 'long', day: 'numeric', month: 'long' }); };
/** The next planned session after a day, this week or next. */
function comingUp(date) {
  for (const w of [week(date), week(addDays(date, 7))]) { const x = w.days.find(d => d.date > date && d.day); if (x) return x; }
  return null;
}
const sessionLink = day => `#/day/${day.id}/home`, logLink = l => `#/log/${l.id}/home`;
/** The big card under the calendar: what they train on that day. */
function dayCard(date) {
  const now = today(), isToday = date === now, prog = program(), w = week(date), x = w.days.find(d => d.date === date), act = isToday && activeWorkout(), eyebrow = isToday ? 'Today’s training' : date > now ? `Training, ${nice(date, { weekday: 'long' })}` : `${nice(date, { weekday: 'long', day: 'numeric', month: 'long' })}`;
  const card = (img, title, text, { href = '', act: buttons = '', top = eyebrow, week: links = isToday && w.planned } = {}) => { const words = html`<small>${top}${links ? html`<span>${w.done.length} of ${w.planned.length} this week</span>` : ''}</small><h2>${title}</h2>${text ? html`<p>${text}</p>` : ''}`; return html`<section class="tcard"><img src="/app/img/${img}.webp" alt="">${href ? html`<a class="tcard-main" href="${href}">${words}</a>` : html`<div class="tcard-main">${words}</div>`}${buttons}</section>`; };
  if (act) return card(photoFor(act.name), act.name, ((a, t) => a ? `${a} of ${t} sets done.` : 'You’ve started this one.')(act.exercises.flatMap(e => e.sets).filter(s => s.done).length, act.exercises.flatMap(e => e.sets).length), { href: '#/workout', act: html`<a class="btn wide" href="#/workout">Carry on</a>` });
  if (x.logs.length) {
    const l = x.logs[0], next = isToday && comingUp(date);
    return card(photoFor(l.data.name), l.data.name, `Done in ${l.data.minutes} min.${next ? ` Next up is ${next.day.name}, ${whenText(next.date)}.` : isToday && w.planned && w.done.length >= w.planned.length ? ' That’s every session this week.' : ''}`, { href: logLink(l), top: isToday ? 'Trained today' : eyebrow, act: html`<a class="btn btn--glass wide" href="${logLink(l)}">See what you did</a>` });
  }
  if (date < now) return card('full', 'No workout', 'Nothing was logged on this day.');
  if (!prog) return card('full', 'Your program is on its way', 'Calum is writing it now. You’ll see your first workout here.');
  if (x.day) return card(photoFor(x.day.name), x.day.name, countOf(x.day), { href: sessionLink(x.day), act: isToday ? html`<button class="btn wide" id="start" data-do="startDay" data-id="${x.day.id}">Start workout</button>` : html`<a class="btn btn--glass wide" href="${sessionLink(x.day)}">Look through it</a>` });
  if (date < w.P.start) return card('full', `Starts ${diffDays(now, w.P.start) > 6 ? nice(w.P.start) : nice(w.P.start, { weekday: 'long' })}`, `${w.P.name} begins on ${niceLong(w.P.start)}.`, { act: html`<a class="btn wide" href="#/train">Look through it</a>` });
  if (weekNumber(w.P, date) > lastWeek(w.P)) return isToday ? card('full', 'Program done', `That’s all ${lastWeek(w.P)} weeks of ${w.P.name}. Calum will load your next one here.`, { act: html`<a class="btn btn--glass wide" href="#/progress/strength">See what you gained</a>` }) : card('full', 'Nothing planned yet', 'Calum will load your next program before you get here.');
  const next = comingUp(date), early = isToday && (w.left[0] || w.days.find(d => d.day)?.day);
  if (isToday && !early) return card('full', 'Week done', `Every session ticked off.${next ? ` Next up is ${next.day.name}, ${whenText(next.date)}.` : ''}`);
  return card('full', 'Rest day', isToday && w.left.length ? w.left.length === 1 ? 'One session left this week, if you’re up for it.' : 'You can still fit one in this week, if you’re up for it.' : next ? `Next up is ${next.day.name}, ${isToday || diffDays(date, next.date) > 1 ? whenText(next.date) : 'the day after'}.` : 'Eat, sleep and get ready for the next one.', { act: early ? html`<a class="btn btn--glass wide" href="${sessionLink(early)}">Train today anyway</a>` : '' });
}
/** Without training in their plan, the card is about their next meal. */
function foodCard() {
  const diet = getDoc('diet'), card = (title, text) => html`<section class="tcard"><img src="/app/img/food.webp" alt=""><div class="tcard-main"><small>Today’s food</small><h2>${title}</h2><p>${text}</p></div></section>`;
  if (!diet) return card('Your plan is on its way', 'Calum is putting your meals together. You’ll see them here.');
  const meals = planFor(diet, today(), dayDoc()), next = meals.find(m => !m.done);
  return next ? card(`Next up: ${next.slot}`, next.meal.name) : card('All eaten. Good day.', 'Every meal ticked off.');
}
const lastCheckinWeek = () => { const d = toDate(today()).getDay(); return d === 0 ? monday(today()) : d <= 2 ? addDays(monday(today()), -7) : null; };
function checkinDue() {
  if (!can('checkin')) return null;
  const w = lastCheckinWeek();
  return w && !getDoc('checkin', w) && diffDays(member().start, addDays(w, 6)) >= 3 ? w : null;
}
export const photosNeeded = docs => (docs.find(d => d.kind === 'profile')?.data.noPhotos ? [] : PHOTOS.filter(v => !docs.some(d => d.kind === 'photo-added' && d.id === v)));

function notices() {
  const list = [], m = member(), missing = photosNeeded(S.docs);
  const add = (cls, i, title, text, href, extra = '') => list.push(html`<a class="notice ${cls}" href="${href}">${icon(i)}<span><b>${title}</b>${text}</span>${icon('right', 'go')}</a>${extra}`);
  if (m.status === 'due') add('notice--due', 'note', 'Payment didn’t go through', 'Usually it’s an expired card. Tap to sort it.', '#/you');
  const next = upNext(S.docs);
  if (next && can('train')) add('', 'train', `Next up: ${next.name}`, `It starts ${niceLong(next.start)}. Finish this one first.`, '#/train');
  if (checkinDue()) add('notice--gold', 'note', 'Time for your weekly check-in', 'It takes about a minute.', '#/checkin');
  if (missing.length) add('notice--gold', 'you', missing.length === 3 ? 'Add your starting photos' : `${missing.length} starting ${missing.length === 1 ? 'photo' : 'photos'} to go`, 'Calum needs front, side and back before you get going.', '#/photos');
  const seen = flag('oba:seen') || '';
  const reply = allDocs('reply').sort((a, b) => b.data.date.localeCompare(a.data.date))[0];
  if (reply && reply.data.date + reply.id > seen && diffDays(reply.data.date, today()) < 10) {
    const [kind, id] = reply.id.split(':');
    add('', 'note', 'Calum replied', reply.data.text, kind === 'log' ? `#/log/${id}` : '#/progress/checkins');
  }
  if (!standalone() && !flag('oba:setup') && matchMedia('(max-width: 800px)').matches) list.push(html`<div class="notice"><button class="notice-main" data-do="install">${icon('plus')}<span><b>Put this on your home screen</b>Then it opens like any other app.</span></button><button class="iconbtn" data-do="hideInstall" aria-label="Hide this">${icon('close')}</button></div>`);
  if (program() && !myDays() && weekNumber(program()) <= lastWeek(program())) { list.push(html`<button class="notice" data-do="askDays">${icon('cal')}<span><b>You train ${daysText(trainDays(perWeek()))}</b>Tap to pick different days.</span>${icon('right', 'go')}</button>`); }
  return list;
}
function todayScreen() {
  const d = dayDoc(), diet = can('eat') && getDoc('diet'), date = picked(), isToday = date === today(), h = new Date().getHours(), [first, ...more] = notices(), says = list => list.length ? html`<section class="notices">${list}</section>` : '';
  const lastW = latestWeight(), waterGoal = (diet && diet.targets.water) || 3, w = d.weight ? `${showKg(d.weight, units())} ${units()}` : 'Weigh in';
  return html`<header class="home"><div class="home-in"><div class="home-hi"><h1>${h < 12 ? 'Morning' : h < 18 ? 'Afternoon' : 'Evening'}, ${firstName(S.me.name)}</h1><img src="/app/img/mark.svg" alt="" width="46"></div>${calendar(date)}${can('train') ? dayCard(date) : isToday ? foodCard() : ''}</div></header><div class="page page--today">${first ? html`<section class="notices ${member().status === 'due' ? '' : 'notices--slim'}">${first}</section>` : ''}
    ${diet ? html`<section id="food"><div class="sec-head"><h2>${isToday ? 'Today’s food' : `Food, ${nice(date, { weekday: 'long', day: 'numeric', month: 'long' })}`}</h2><a href="#/eat/recipes">Recipes</a></div>${date > today() ? '' : totals(diet, date)}<ul class="card list">${planFor(diet, date, dayDoc(date)).map(m => mealRow(m, date))}</ul></section>` : ''}${says(more)}
    <section><div class="sec-head"><h2>Daily habits</h2></div><div class="habits">
      <div class="habit"><div>${icon('water')}<b>${d.water || 0}<small> of ${waterGoal} L</small></b><span>Water</span></div>${bar(d.water || 0, waterGoal, 'Water')}<div class="habit-btns"><button id="w-less" data-do="water" data-n="-0.25" aria-label="Take off 250 ml" ${d.water ? '' : 'disabled'}>−</button><button id="w-more" data-do="water" data-n="0.25">+ 250 ml</button></div></div>
      <div class="habit"><div>${icon('sleep')}<b>${d.sleep ?? '–'}<small> hours</small></b><span>Sleep last night</span></div>${bar(d.sleep || 0, 8, 'Sleep')}<div class="habit-btns">${d.sleep == null ? html`<button id="s-more" class="only" data-do="sleep" data-n="0">Add hours</button>` : html`<button id="s-less" data-do="sleep" data-n="-0.5" aria-label="Half an hour less">−</button><button id="s-more" data-do="sleep" data-n="0.5" aria-label="Half an hour more">+</button>`}</div></div>
      <button class="habit habit--wide" id="weigh" data-do="weigh">${icon('scale')}<span><b>${w}</b><span>${d.weight ? 'Logged this morning. Tap to change it.' : lastW ? `Last: ${showKg(lastW.v, units())} ${units()}, ${ago(lastW.date).toLowerCase()}. Three mornings a week is plenty.` : 'First thing in the morning, before breakfast.'}</span></span>${icon('right', 'go')}</button>
    </div></section></div>`;
}

/* ---------- Train ---------- */
let viewWeek = null;
function train() {
  if (!can('train')) return html`${head('Train')}<div class="page">${lockedPanel('train')}</div>`;
  const prog = program();
  if (!prog) return html`${head('Train')}<div class="page">${empty('Your program is on its way', 'Calum is writing it now. It will show up here as soon as it’s ready.')}</div>`;
  const logs = allDocs('log'), now = clampWeek(prog, weekNumber(prog)), w = viewWeek || now, ph = phaseFor(prog, w);
  const date = addDays(monday(prog.start), (w - 1) * 7), wk = weekSessions(prog, logs, date), track = weeksOnTrack(prog, logs), last = lastWeek(prog);
  const over = weekNumber(prog) > last;
  const recent = doneLogs(logs).slice(0, 8);
  return html`${head(prog.name, over ? 'You’ve finished this program. Calum will load the next one soon.' : `Week ${now} of ${last}`)}<div class="page">${over ? '' : html`<button class="daysline" data-do="askDays">${icon('cal')}<span>You train ${daysText(trainDays(ph.days.length, myDays()))}</span><u>Change</u></button>`}
    <div class="weeks" role="group" aria-label="Pick a week">${Array.from({ length: last }, (_, i) => i + 1).map(n => { const s = weekSessions(prog, logs, addDays(monday(prog.start), (n - 1) * 7)); return html`<button id="wk-${n}" class="${s.done.length >= s.planned.length ? 'full' : ''}" aria-pressed="${String(n === w)}" data-do="pickWeek" data-n="${n}"><small>Week</small>${n}${n === now ? html`<i>Now</i>` : ''}</button>`; })}</div>
    <section><div class="sec-head"><h2>${ph.name}</h2><span>${wk.done.length} of ${wk.planned.length} done</span></div>
    <ul class="card list">${ph.days.map((d, i) => { const l = wk.isDone(d); return html`<li><a class="linkrow" href="${l ? `#/log/${l.id}` : `#/day/${d.id}`}"><span class="tick ${l ? 'on' : ''}">${l ? icon('check') : i + 1}</span><span><b>${d.name}</b><span>${l ? `Done ${dayName(logDate(l))}, ${l.data.minutes} min` : countOf(d)}</span></span>${icon('right', 'go')}</a></li>`; })}</ul></section>
    ${prog.notes?.length ? html`<details class="card fold"><summary><span><b>How to run this program</b><span>When to add weight, and how supersets work</span></span>${icon('down', 'go')}</summary><ul class="tips pad">${prog.notes.map(x => html`<li>${x}</li>`)}</ul></details>` : ''}
    ${track > 1 ? html`<section class="track">${chain(Math.min(track, 12), Math.min(track, 12), `${track} weeks on track`)}<p><b>${track} weeks on track.</b> A week counts when you do at least 80% of your sessions.</p></section>` : ''}
    <section><div class="sec-head"><h2>Past workouts</h2></div>${recent.length ? html`<ul class="card list">${recent.map(l => html`<li><a class="linkrow" href="#/log/${l.id}"><span><b>${l.data.name}</b><span>${nice(logDate(l), { weekday: 'short', day: 'numeric', month: 'short' })}, ${l.data.minutes} min</span></span>${getDoc('reply', 'log:' + l.id) ? html`<em class="pill pill--gold">Reply</em>` : ''}${icon('right', 'go')}</a></li>`)}</ul>` : empty('Nothing here yet', 'Finish your first workout and it will be saved here.')}</section></div>`;
}
const groupLine = items => { const kind = groupKind(items), step = stepOf(items), many = items.length > 1; return many || step || kind.wod ? html`<small>${[many || kind.wod ? kind.label : '', many && !kind.wod ? 'back to back' : '', step ? `new ${many ? 'round' : 'set'} every ${step} min` : ''].filter(Boolean).join(', ').replace(/^n/, 'N')}</small>` : ''; };
const exList = day => groups(day).map(g => html`<li class="exgroup">${groupLine(g.items)}${g.items.map(e => html`<div class="exrow"><span><b>${e.name}</b><span>${e.sets}${e.load ? ` · ${e.load}` : ''}</span></span>${watchButton(e)}</div>`)}</li>`);
/** Where Back goes: the home page when they came from its calendar. */
const backTo = from => from === 'home' ? ['#/today', 'Home'] : ['#/train', 'Train'];
const routine = (name, text) => text ? html`<section class="card pad routine"><b>${name}</b><ul>${text.split('\n').map(x => html`<li>${x}</li>`)}</ul></section>` : '';
function dayPreview(id, from) {
  const prog = program(), up = upNext(S.docs), day = [prog, up].filter(Boolean).flatMap(allDays).find(d => d.id === id);
  if (!day) return train();
  const act = activeWorkout();
  return html`<section class="hero"><img class="hero-img" src="/app/img/${photoFor(day.name)}.webp" alt=""><a class="back" href="${backTo(from)[0]}">${icon('left')} ${backTo(from)[1]}</a><div class="hero-in"><h1>${day.name}</h1><p>${countOf(day)}</p></div></section>
    <div class="page">${act ? html`<a class="btn wide" href="#/workout">Carry on with ${act.name}</a>` : html`<button class="btn wide" data-do="startDay" data-id="${day.id}">Start workout</button>`}
    ${routine('Warm-up', day.warmup)}<ul class="card list">${exList(day)}</ul>${routine('Cool-down', day.cooldown)}</div>`;
}
export function logBody(l, u) {
  return html`${l.data.scores?.length ? html`<ul class="card list">${l.data.scores.map(x => html`<li class="exlog"><b>${x.name}</b><div class="chips"><span><b>${scoreText(x)}</b></span></div></li>`)}</ul>` : ''}<ul class="card list">${l.data.exercises.map(e => { const s = e.sets.filter(x => x.done); return html`<li class="exlog"><b>${e.name}</b><span class="muted">${e.scheme}</span><div class="chips">${s.length ? s.map(x => html`<span>${x.kg ? html`<b>${showKg(x.kg, u)}</b> x ` : ''}${setAmount(x)}</span>`) : html`<span class="skip">Skipped</span>`}</div></li>`; })}</ul>`;
}
export const quote = (who, text, coach) => html`<blockquote class="quote ${coach ? 'quote--coach' : ''}"><b>${who}</b><p>${text}</p></blockquote>`;
function logScreen(id, from) {
  const l = allDocs('log').find(x => x.id === id);
  if (!l) return train();
  const r = getDoc('reply', 'log:' + id);
  if (r) markSeen(r, 'log:' + id);
  return html`${head(l.data.name, `${niceLong(logDate(l))}. ${l.data.minutes} min${l.data.feel ? `, felt ${FEEL[l.data.feel - 1].toLowerCase()}` : ''}`, backTo(from)[0])}<div class="page">${l.data.note ? quote('You', l.data.note) : ''}${r ? quote('Calum', r.text, true) : ''}${logBody(l, units())}</div>`;
}

/* ---------- Progress ---------- */
const weights = (docs = S.docs) => { const m = new Map(); for (const d of allDocs('checkin', docs)) if (d.data.weight) m.set(d.data.date, d.data.weight); for (const d of allDocs('day', docs)) if (d.data.weight) m.set(d.id, d.data.weight); return [...m].map(([date, v]) => ({ date, v })).sort((a, b) => a.date.localeCompare(b.date)); };
export { weights };
const lastSleep = () => { for (let i = 1; i < 8; i++) { const v = dayDoc(addDays(today(), -i)).sleep; if (v) return v; } return 7.5; };
const latestWeight = () => weights().at(-1);
export function weightPanel(docs, u, wide = false) {
  const raw = weights(docs), conv = p => ({ ...p, v: u === 'lb' ? p.v * LB : p.v }), t = trend(raw);
  if (!raw.length) return empty('No weigh-ins yet', 'Log one and the chart starts here.');
  const from = getDoc('profile', 'main', docs)?.startWeight || raw[0].v, now = t.at(-1).v, diff = now - from;
  const f = v => (u === 'lb' ? v * LB : v).toFixed(1);
  return html`<div class="card pad"><div class="bignum"><b>${f(now)}<small> ${u}</small></b><span>7-day average</span><em>${Math.abs(diff) < 0.05 ? 'Same as when you started' : html`${diff < 0 ? 'Down' : 'Up'} ${f(Math.abs(diff))} ${u} since the start`}</em></div>
    ${lineChart(t.map(conv), { fmt: (v, axis) => axis ? String(v) : `${v.toFixed(1)} ${u}`, label: 'Body weight, 7-day average', dots: raw.map(conv), wide })}<p class="muted small">The line is ${wide ? 'the' : 'your'} 7-day average. The dots are single weigh-ins, which bounce around with food and water.</p></div>`;
}
let openLift = null;
let allLifts = false;
export function strengthPanel(docs, u, action = 'pickLift') {
  const lifts = strengthHistory(allDocs('log', docs));
  if (!lifts.length) return empty('No lifts yet', 'Log a workout with weights and your strength shows here.');
  const sel = lifts.find(l => l.name === openLift) || lifts[0], conv = v => u === 'lb' ? v * LB : v, gain = sel.points.at(-1).v - sel.points[0].v;
  return html`<div class="card pad"><div class="bignum"><b>${Math.round(conv(sel.points.at(-1).v))}<small> ${u}</small></b><span>${sel.name}, estimated max</span><em>${sel.points.length < 2 ? 'First one logged' : gain >= 0.5 ? `Up ${Math.round(conv(gain))} ${u} since the start` : 'Holding steady'}</em></div>${lineChart(sel.points.map(p => ({ ...p, v: conv(p.v) })), { fmt: (v, axis) => axis ? String(v) : `${Math.round(v)} ${u}`, label: `${sel.name} estimated one-rep max` })}<p class="muted small">Estimated one-rep max: the most you could likely lift once, worked out from your best set each session.</p></div>
    <ul class="card list">${(allLifts ? lifts : lifts.filter((l, i) => i < 8 || l === sel)).map(l => html`<li><button class="linkrow ${l === sel ? 'is-on' : ''}" data-do="${action}" data-k="${l.name}" aria-pressed="${String(l === sel)}"><span><b>${l.name}</b><span>Best set ${(b => `${showKg(b.kg, u)} ${u} x ${b.reps}`)(l.points.reduce((a, p) => p.v > a.v ? p : a).top)}</span></span>${spark(l.points)}</button></li>`)}</ul>${lifts.length > 9 && !allLifts ? html`<button class="btn btn--line wide" data-do="moreLifts">Show all ${lifts.length} lifts</button>` : ''}`;
}
export const SCALE = { sleep: ['Sleep', ['Terrible', 'Poor', 'OK', 'Good', 'Great']], energy: ['Energy', ['Flat', 'Low', 'OK', 'Good', 'Flying']], hunger: ['Hunger', ['Never', 'A little', 'Normal', 'Hungry', 'Starving']], stress: ['Stress', ['None', 'Low', 'Some', 'High', 'Very high']], training: ['Training', ['Rough', 'Below par', 'OK', 'Good', 'Great']] };
export const answers = (c, u) => html`<dl class="answers">${c.weight ? html`<div><dt>Weight</dt><dd>${showKg(c.weight, u)} ${u}</dd></div>` : ''}${Object.entries(SCALE).filter(([k]) => c[k]).map(([k, [l, w]]) => html`<div><dt>${l}</dt><dd>${w[c[k] - 1]}<span class="dots5" aria-hidden="true">${[1, 2, 3, 4, 5].map(i => html`<i class="${i <= c[k] ? 'on' : ''}"></i>`)}</span></dd></div>`)}</dl>`;
function progress(tab) {
  const tabs = [['weight', 'Weight'], ['strength', 'Strength'], ['checkins', 'Check-ins']], cur = tabs.some(t => t[0] === tab) ? tab : 'weight';
  let body;
  if (cur === 'weight') body = html`${weightPanel(S.docs, units())}<button class="btn btn--line wide" data-do="weigh">${icon('plus')} Log a weigh-in</button>`;
  if (cur === 'strength') body = can('train') ? strengthPanel(S.docs, units()) : lockedPanel('train');
  if (cur === 'checkins' && !can('checkin')) body = lockedPanel('checkin');
  else if (cur === 'checkins') {
    const list = allDocs('checkin').sort((a, b) => b.id.localeCompare(a.id)), due = checkinDue(), thisWeek = monday(today());
    list.forEach(c => { const r = getDoc('reply', 'checkin:' + c.id); if (r) markSeen(r, 'checkin:' + c.id); });
    body = html`${due ? html`<a class="btn wide" href="#/checkin">Do this week’s check-in</a>` : getDoc('checkin', thisWeek) ? '' : html`<div class="card pad row-between"><p>Your next check-in is on Sunday.</p><a class="btn btn--small btn--line" href="#/checkin">Do it early</a></div>`}
      ${list.length ? list.map(c => { const r = getDoc('reply', 'checkin:' + c.id); return html`<article class="card pad ci"><h3>Week of ${nice(c.id)}</h3>${answers(c.data, units())}${c.data.note ? quote('You', c.data.note) : ''}${r ? quote('Calum', r.text, true) : html`<p class="muted small">Sent. Calum will reply here.</p>`}</article>`; }) : empty('No check-ins yet', 'Every Sunday you’ll answer a few quick questions, and Calum replies here.')}`;
  }
  return html`${head('Progress')}<div class="page">${seg(tabs, cur, 'progressTab')}${body}</div>`;
}
const markSeen = (r, id) => { try { const k = r.date + id; if (k > (localStorage.getItem('oba:seen') || '')) localStorage.setItem('oba:seen', k); } catch { /* fine */ } };
function checkin() {
  if (!can('checkin')) return progress('checkins');
  const w = checkinDue() || monday(today()), had = getDoc('checkin', w), last = latestWeight(), week = weekOf(w), sl = week.map(d => getDoc('day', d)?.sleep).filter(Boolean);
  return html`${head('Weekly check-in', `Week of ${nice(w)}. Be honest, it’s how Calum adjusts your plan.`, '#/progress/checkins')}<div class="page"><form data-submit="sendCheckin" data-week="${w}" class="stack ci-form">
    <label class="card pad inline">Weight this morning<span class="unit"><input name="weight" inputmode="decimal" autocomplete="off" data-select value="${had?.weight ? showKg(had.weight, units()) : last && diffDays(last.date, today()) < 2 ? showKg(last.v, units()) : ''}" placeholder="${last ? showKg(last.v, units()) : ''}">${units()}</span></label>
    ${Object.entries(SCALE).filter(([k]) => k !== 'training' || can('train')).map(([k, [l, words]]) => html`<fieldset class="card pad scale"><legend>${l}</legend>${k === 'sleep' && sl.length ? html`<p class="muted small">You averaged ${(sum(sl) / sl.length).toFixed(1)} hours a night.</p>` : ''}<div>${words.map((word, i) => html`<label><input type="radio" name="${k}" value="${i + 1}" required ${had?.[k] === i + 1 ? 'checked' : ''}><span><b>${i + 1}</b>${word}</span></label>`)}</div></fieldset>`)}
    <label class="card pad">Anything Calum should know? (optional)<textarea name="note" rows="4" maxlength="2000" placeholder="Wins, niggles, what’s coming up this week">${had?.note || ''}</textarea></label>
    <button class="btn wide">${had ? 'Update check-in' : 'Send to Calum'}</button></form></div>`;
}

/* ---------- You ---------- */
export function membershipFacts(m) {
  const p = planWith(m, S.shared), cur = m.currency || 'AUD', t = today();
  let n = 0; while (addMonths(m.start, n + 1) <= t) n++;
  const minEnd = addMonths(m.start, 3), inMin = t < minEnd, off = foundingOff(m) === 40 && !inMin ? 0 : foundingOff(m);
  const price = m.price ?? Math.round(p.price[cur] * (100 - off)) / 100, then = off === 40 && !m.price ? `until ${nice(minEnd)}, then ${money(p.price[cur], cur)}` : '';
  return { p, price, then, off, cur, month: n + 1, next: addMonths(m.start, t < m.start ? 0 : n + 1), minEnd, inMin, label: { active: 'Active', due: 'Payment due', paused: 'Paused', ending: 'Ending', ended: 'Ended' }[m.status] || 'Active' };
}
const WHY = {
  payment: ['Your payment hasn’t gone through', 'Your program and food are locked until it does. Usually it’s an expired card. Update it below and everything opens again, just as you left it.'],
  ended: ['Your membership has ended', 'Everything you logged is saved. Message Calum if you want to start again.'],
  coach: ['Your access is paused', 'Everything you logged is saved. Message Calum if you have a question.'],
};
/** Ways to reach Calum. The ones outside their plan stay visible with a lock, so it's clear what's there. */
function contact() {
  const p = plan(), wa = String(S.shared.whatsapp || '').replace(/\D/g, '');
  const row = (k, title, text, href, ext) => html`<li>${!p.can[k] ? html`<button class="linkrow is-locked" data-do="lockedInfo" data-k="${k}"><span><b>${title}</b><span>Not in your plan</span></span>${icon('lock', 'go')}</button>`
    : href ? html`<a class="linkrow" href="${href}" ${ext ? html`target="_blank" rel="noopener"` : ''}><span><b>${title}</b><span>${text}</span></span>${icon('right', 'go')}</a>` : html`<div class="linkrow"><span><b>${title}</b><span>${text}</span></span></div>`}</li>`;
  return html`<section><div class="sec-head"><h2>Talk to Calum</h2></div><ul class="card list">
    ${row('checkin', 'Weekly check-in', 'Every Sunday. Calum answers each one.', '#/progress/checkins')}
    ${row('notes', 'Workout notes', `Leave one when you finish a workout. Calum replies ${p.replies}.`, '#/train')}
    ${row('whatsapp', 'WhatsApp', wa ? `Calum replies ${p.replies}.` : 'Calum will add his number here soon.', wa && `https://wa.me/${wa}`, true)}
    ${row('call', 'Weekly video call', 'Thirty minutes a week. Calum sends you the time.', '')}</ul></section>`;
}
function you() {
  const m = member(), f = membershipFacts(m), missing = photosNeeded(S.docs), noPhotos = getDoc('profile')?.noPhotos, why = WHY[S.locked], owing = m.status === 'due';
  return html`${head(S.me.name, S.locked ? '' : getDoc('profile')?.goal || '')}<div class="page">
    ${why ? html`<div class="notice notice--due">${icon('lock')}<span><b>${why[0]}</b>${why[1]}</span></div>${owing ? html`<button class="btn wide" data-do="billing">Update my card</button><button class="btn btn--line wide" data-do="checkAgain">I’ve paid, check again</button>` : ''}` : ''}
    <section class="mcard"><div class="mcard-top"><img src="/app/img/mark.svg" alt="" width="44"><em class="pill pill--${m.status}">${f.label}</em></div><h2>${f.p.name}</h2><p>${money(f.price, f.cur)} a month${f.then ? ` ${f.then}` : f.off ? ', founding member price' : ''}</p>
      <dl><div><dt>${m.status === 'ended' ? 'Ended' : m.status === 'ending' ? 'Ends' : owing ? 'Payment' : 'Next payment'}</dt><dd>${owing ? 'Not received' : m.status === 'paused' ? 'Paused' : ['ending', 'ended'].includes(m.status) ? (m.ends ? nice(m.ends) : '–') : nice(m.next || f.next)}</dd></div><div><dt>Member since</dt><dd>${nice(m.start, { month: 'short', year: 'numeric' })}</dd></div></dl>
      ${m.status === 'ended' ? '' : f.inMin ? html`<div class="mcard-min">${chain(Math.min(f.month, 3), 3, `Month ${f.month} of 3`)}<p>Month ${f.month} of your 3-month minimum. After ${nice(f.minEnd)} it runs month to month.</p></div>` : html`<p class="mcard-note">You’re past the 3-month minimum, so your plan runs month to month.</p>`}</section>
    ${owing && !why ? html`<div class="notice notice--due">${icon('note')}<span><b>Your last payment didn’t go through</b>Usually it’s an expired card. Update it below and you’re all set.</span></div>` : ''}
    <ul class="card list"><li><button class="linkrow" data-do="included"><span><b>What’s in my plan</b><span>${f.p.includes.length} things included</span></span>${icon('right', 'go')}</button></li>
      <li><button class="linkrow" data-do="billing"><span><b>Card and invoices</b><span>Update your card, see past payments</span></span>${icon('right', 'go')}</button></li>
      <li><a class="linkrow" href="/cancel" target="_blank" rel="noopener"><span><b>Cancel my plan</b><span>${f.inMin ? `Runs to at least ${nice(f.minEnd)}` : 'Runs to the end of the month you’ve paid for'}</span></span>${icon('right', 'go')}</a></li></ul>
    ${S.locked ? '' : html`${contact()}<section><div class="sec-head"><h2>Profile</h2></div><ul class="card list">
      ${noPhotos ? '' : html`<li><a class="linkrow" href="#/photos"><span><b>Starting photos</b><span>${missing.length ? `${3 - missing.length} of 3 added` : 'All three added'}</span></span>${missing.length ? html`<em class="pill pill--due">To do</em>` : html`<span class="tick on">${icon('check')}</span>`}${icon('right', 'go')}</a></li>`}
      ${program() ? html`<li><button class="linkrow" data-do="askDays"><span><b>Training days</b><span>${daysText(trainDays(perWeek(), myDays()))}</span></span>${icon('right', 'go')}</button></li>` : ''}
      <li class="linkrow"><span><b>Weights in</b><span>For lifting and body weight</span></span>${seg([['kg', 'kg'], ['lb', 'lb']], units(), 'setUnits')}</li>
      ${standalone() ? '' : html`<li><button class="linkrow" data-do="install"><span><b>Put this on your home screen</b><span>Then it opens like any other app</span></span>${icon('right', 'go')}</button></li>`}
      ${S.demo ? '' : html`<li><button class="linkrow" data-do="askPassword"><span><b>Change my password</b></span>${icon('right', 'go')}</button></li>`}</ul></section>`}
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
on({
  startDay(el) { const day = [currentProgram(S.docs), upNext(S.docs)].filter(Boolean).flatMap(allDays).find(d => d.id === el.dataset.id); beginWorkout(day); },
  pickDay(el) { pick = { on: today(), date: el.dataset.date }; render(); },
  calMonth() { monthOpen = !monthOpen; render(); },
  calGo(el) { const n = +el.dataset.n, d = picked(); pick = { on: today(), date: monthOpen ? (m => m.slice(0, 7) === today().slice(0, 7) ? today() : `${m.slice(0, 8)}01`)(addMonths(d, n)) : (w => weekOf(w).includes(today()) ? today() : w)(addDays(monday(d), n * 7)) }; render(); },
  askDays() {
    const n = perWeek(), on = trainDays(n, myDays());
    sheet('Which days do you train?', html`<form data-submit="saveDays" class="stack"><p class="muted">You have ${n} ${n === 1 ? 'session' : 'sessions'} a week, so pick ${n} ${n === 1 ? 'day' : 'days'}. Miss one and it moves to your next training day.</p><div class="daypick">${DAYS.map((d, i) => html`<label><input type="checkbox" name="day" value="${i}" data-change="countDays" ${on.includes(i) ? 'checked' : ''}><span>${d}</span></label>`)}</div><p class="muted" id="days-left" aria-live="polite"></p><button class="btn">Save my days</button></form>`);
  },
  countDays(el) { const f = el.form, n = perWeek(), have = f.querySelectorAll('input:checked').length; $('#days-left').textContent = have === n ? '' : have < n ? `Pick ${n - have} more` : `Take off ${have - n}`; f.querySelector('.btn').disabled = have !== n; },
  saveDays(f) { save('settings', 'main', { ...getDoc('settings'), days: [...f.querySelectorAll('input:checked')].map(x => +x.value) }); closeSheet(); render(); toast('Your calendar is updated'); },
  pickWeek(el) { viewWeek = +el.dataset.n; render(); },
  progressTab: el => go('#/progress/' + el.dataset.k),
  moreLifts() { allLifts = true; render(); },
  pickLift(el) { openLift = el.dataset.k; render(); scrollTo({ top: 0, behavior: 'smooth' }); },
  setUnits(el) { save('settings', 'main', { ...getDoc('settings'), units: el.dataset.k }); render(); },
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
  billing() { const l = S.shared.billing; if (l && /^https:\/\/[\w.-]*stripe\.com\//.test(l)) { open(l, '_blank', 'noopener'); return; } sheet('Card and invoices', html`<p>${S.demo ? 'In the real app this opens your secure Stripe page, where clients update their card and download invoices.' : 'Your billing page isn’t linked yet. Message Calum to get it.'}</p><button class="btn wide mt" data-do="closeSheet">Got it</button>`); },
  async checkAgain() { await load(); render(); toast(S.locked ? 'Not through yet. It can take a few minutes after you pay.' : 'You’re back in'); },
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
