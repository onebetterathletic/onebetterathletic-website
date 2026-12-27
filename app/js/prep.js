// The Meal prep tab: what to cook on a cook day, the full amounts, and where each serve goes. Also the question about how they like to cook.
import { S, getDoc, read, save, write } from './api.js';
import { dayDoc, saveDay } from './access.js';
import { cookDates, cookTime, cookWords, dayWords, feeds, getOut, isFresh, joined, mainAmounts, minutes, session, STYLES, timeWords } from './cooking.js';
import { thumb } from './mealpics.js';
import { bar, closeSheet, empty, go, keepAwake, on, render, sheet, toast } from './ui.js';
import { $, addDays, DAYS, dayName, html, icon, nice, toDate, today } from './util.js';

const PEOPLE = 6;
export const cookSetup = () => getDoc('settings')?.cook || null;
const day = d => nice(d, { weekday: 'long' }), short = d => dayName(d);
const count = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
/** "Mon, Tue and Wed" */
const dayList = dates => joined([...new Set(dates)].map(short));
const dayAt = d => getDoc('day', d);

/* ---------- what's on for a cook ---------- */
/** Today's cook, while it still needs doing. The home page and the Eat tab both point to it. */
export function cookToday(diet) {
  const cook = cookSetup();
  if (!diet || isFresh(cook) || dayDoc().cooked || !cookDates(cook, today()).includes(today())) return null;
  const s = session(diet, feeds(cook, today()), today(), dayAt);
  return s.cook.length ? { meals: s.cook.length, time: timeWords(cookTime(s.cook.map(x => x.meal))) } : null;
}
export const cookNotice = diet => { const c = cookToday(diet); return c ? html`<a class="notice notice--gold" href="#/eat/prep">${icon('eat')}<span><b>It’s cook day</b>${count(c.meals, 'meal')} to make, about ${c.time}.</span>${icon('right', 'go')}</a>` : ''; };

/** What's ticked off the "get it out" list. It starts again for each cook. */
let out = null;
const ticks = on => { out ??= read('oba:prep', null); if (out?.on !== on) out = { on, got: {} }; return out.got; };

const keepLine = (x, on) => [
  x.fridge.length ? html`<li>${icon('box')}<span><b>Fridge</b> for ${dayList(x.fridge)}</span></li>` : '',
  x.freezer.length ? html`<li>${icon('snow')}<span><b>Freezer</b> for ${dayList(x.freezer)}. ${x.part ? `Freeze the ${x.part}, and make the rest that day.` : ''} Move it to the fridge the night before.</span></li>` : ''];
const madeCard = (x, i, people) => html`<li class="card made"><button class="made-top" data-do="openPrep" data-id="${x.meal.id}" data-serves="${x.serves}" data-people="${people}"><span class="made-n">${i + 1}</span>${thumb(x.meal)}<span><b>${x.meal.name}</b><span>${minutes(x.meal)} min</span></span>${icon('right', 'go')}</button>
  <p class="made-sum"><b>Make ${count(x.serves * people, 'serve')}</b><span>${mainAmounts(x.meal, x.serves * people)}</span></p><ul class="made-keep">${keepLine(x)}</ul>${x.tip ? html`<p class="muted small">${x.tip}</p>` : ''}</li>`;
const freshRow = (x, people, showDays) => html`<li class="meal"><button class="meal-main" data-do="openPrep" data-id="${x.meal.id}" data-serves="1" data-people="${people}">${thumb(x.meal)}<span>${showDays ? html`<small>${dayList(x.dates)}</small>` : ''}<b>${x.meal.name}</b><span>${[minutes(x.meal) && `${minutes(x.meal)} min`, x.meal.cookMins ? '' : 'no cooking'].filter(Boolean).join(', ')}${x.tip ? `. ${x.tip}` : ''}</span></span></button>${icon('right', 'go')}</li>`;

const outBar = (n, total) => html`<div class="row-between"><p><b>${n === total ? 'Everything’s out' : `${n} of ${total}`}</b>${n === total ? '' : ' out and ready'}</p>${n ? html`<button class="linkbtn" data-do="clearOut">Clear ticks</button>` : ''}</div>${bar(n, total, `${n} of ${total} things`)}`;
function outList(groups, on, ticking) {
  const got = ticking ? ticks(on) : {}, all = groups.flatMap(g => g.items), have = all.filter(x => got[x.key]).length;
  const row = x => { const text = html`<span class="shop-main"><b>${x.name}</b></span><span class="price">${x.amount}</span>`; return ticking ? html`<li><label class="shop"><input type="checkbox" data-change="gotOut" data-k="${x.key}" ${got[x.key] ? 'checked' : ''}><span class="tick">${icon('check')}</span>${text}</label></li>` : html`<li class="shop">${text}</li>`; };
  return html`${ticking ? html`<div class="card pad" id="outbar" data-n="${all.length}">${outBar(have, all.length)}</div>` : ''}${groups.map(g => html`<div class="outgroup"><h3>${g.name}</h3><ul class="card list ing">${g.items.map(row)}</ul></div>`)}`;
}

/** The tab. Calum's side shows it too, for any plan, with `ticking` off. */
export function prepView(diet, { on: asked = '', cook = cookSetup() || { style: 'twice', days: STYLES.twice.days, people: 1 }, ticking = true, link = d => `#/eat/prep/${d}` } = {}) {
  const now = today(), people = cook.people || 1, at = ticking ? dayAt : () => null;
  const how = ticking ? html`<button class="daysline" data-do="askCook">${icon('eat')}<span>${cookWords(cook)}</span><u>Change</u></button>` : '';
  const chips = (dates, cur, label = d => d === now ? 'Today' : short(d)) => html`<nav class="weeks cookdays" aria-label="Pick a day">${dates.map(d => html`<a href="${link(d)}" id="cd-${d}" ${d === cur ? 'aria-current=date' : ''}><small>${label(d)}</small>${toDate(d).getDate()}</a>`)}</nav>`;
  if (isFresh(cook)) {
    const dates = Array.from({ length: 7 }, (_, i) => addDays(now, i)), cur = dates.includes(asked) ? asked : now, s = session(diet, [cur], cur, at), meals = [...s.cook, ...s.later].map(x => ({ meal: x.meal, dates: [cur], serves: 1, tip: '' })), order = diet.slots;
    meals.sort((a, b) => order.indexOf(a.meal.slot) - order.indexOf(b.meal.slot));
    return html`${how}${chips(dates, cur)}<section><div class="sec-head"><h2>${cur === now ? 'To make today' : `To make on ${day(cur)}`}</h2><span>${people > 1 ? `For ${people} people` : ''}</span></div>${meals.length ? html`<ul class="card list">${meals.map(x => freshRow(x, people, false))}</ul>` : empty('All eaten', 'Nothing left to make today.')}</section>
      ${meals.length ? html`<section><div class="sec-head"><h2>Get it all out</h2></div>${outList(getOut(meals, people), cur, ticking)}</section>` : ''}`;
  }
  const dates = cookDates(cook, now), cur = asked && (dates.includes(asked) || asked === now) ? asked : dates[0], days = feeds(cook, cur), s = session(diet, days, cur, at), time = cookTime(s.cook.map(x => x.meal)), done = at(cur)?.cooked, extra = cur === now && !dates.includes(now), onDay = s.cook.some(x => /on the day|when you eat|until you eat/i.test(x.tip));
  return html`${how}${chips(extra ? [now, ...dates] : dates, cur, d => d === now ? 'Today' : short(d))}
    <section class="card pad cookhead"><small>${cur === now ? 'Cook today' : `Cook on ${day(cur)}`}</small><h2>${s.cook.length ? `${count(s.cook.length, 'meal')}, about ${timeWords(time)}` : 'Nothing to cook ahead'}</h2><p class="muted">Feeds ${people > 1 ? `${people} people` : 'you'} ${days.length > 1 ? `from ${day(days[0])} to ${day(days.at(-1))}` : `on ${day(days[0])}`}.</p>
      ${done ? html`<p class="cooked">${icon('check')} Cooked and packed</p>` : ''}</section>
    ${ticking && !extra && !dates.includes(now) ? html`<a class="linkbtn cooknow" href="${link(now)}">Food not cooked yet? Cook today instead</a>` : ''}
    ${s.cook.length ? html`<section><div class="sec-head"><h2>What to make</h2><span>Longest first</span></div><ol class="mades">${s.cook.map((x, i) => madeCard(x, i, people))}</ol></section>
    <section id="out"><div class="sec-head"><h2>Get it all out</h2><span>Full amounts</span></div><p class="muted">Everything for ${s.cook.length > 1 ? `all ${s.cook.length} meals` : 'this meal'}, added together.${onDay ? ' It counts the bits you add on the day too, like avocado and dressing.' : ''}</p>${outList(getOut(s.cook, people), cur, ticking)}</section>` : ''}
    ${s.later.length ? html`<section><div class="sec-head"><h2>Make these on the day</h2></div><p class="muted">They’re quick, or they’re better fresh.</p><ul class="card list">${s.later.map(x => freshRow(x, people, true))}</ul></section>` : ''}
    ${ticking && s.cook.length && cur === now ? html`<button class="btn wide" data-do="cookedAll" data-date="${cur}">${done ? 'Not finished yet' : 'All cooked and packed'}</button>` : ''}`;
}

/* ---------- how they like to cook ---------- */
let draft = null;
const cookForm = () => { const d = draft, ways = Object.entries(STYLES), need = STYLES[d.style]?.n || 0; return html`
  <div class="ways" role="radiogroup" aria-label="How do you like to cook?">${ways.map(([k, x]) => html`<button type="button" role="radio" id="way-${k}" aria-checked="${String(d.style === k)}" data-do="cookWay" data-k="${k}"><span class="tick ${d.style === k ? 'on' : ''}">${icon('check')}</span><span><b>${x.name}</b><span>${x.text}</span></span></button>`)}</div>
  ${need ? html`<div class="stack-s"><h3>${need > 1 ? 'Which two days?' : 'Which day?'}</h3><div class="daypick">${DAYS.map((x, i) => html`<label><input type="checkbox" id="cookday-${i}" value="${i}" data-change="cookDay" ${d.days.includes(i) ? 'checked' : ''}><span>${x}</span></label>`)}</div><p class="muted small" aria-live="polite">${d.days.length === need ? `You cook on ${dayWords(d.days)}.` : `Pick ${need - d.days.length} more.`}</p></div>` : ''}
  ${d.style ? html`<div class="count"><b>Who’s eating?</b><button type="button" id="cp-less" data-do="cookPeople" data-n="-1" aria-label="Fewer people" ${d.people > 1 ? '' : 'disabled'}>−</button><output aria-live="polite">${d.people === 1 ? 'Just me' : `${d.people} people`}</output><button type="button" id="cp-more" data-do="cookPeople" data-n="1" aria-label="More people" ${d.people < PEOPLE ? '' : 'disabled'}>+</button></div>` : ''}
  <button type="button" class="btn wide" data-do="saveCook" ${d.style && d.days.length === need ? '' : 'disabled'}>${d.first ? 'Start' : 'Save'}</button>`; };
const startDraft = first => { const c = cookSetup(); draft = { style: c?.style || '', days: [...(c?.days || [])], people: c?.people || 1, first }; };
/** The first thing a new client sees, once. */
export function cookScreen() {
  if (!draft?.first) startDraft(true);
  return html`<header class="home"><div class="home-in askcook"><img src="/app/img/mark.svg" alt="" width="46"><h1>How do you like to cook?</h1><p>Your app then tells you what to cook, how much of it, and which day.</p></div></header><div class="page"><section id="cookform" class="cookform">${cookForm()}</section><p class="muted small">You can change this whenever you like, in Eat, under Meal prep.</p></div>`;
}
const redraw = id => { const el = $('#cookform'); if (el) el.innerHTML = String(cookForm()); document.getElementById(id)?.focus({ preventScroll: true }); };

on({
  cookedAll(el) { const date = el.dataset.date, was = dayDoc(date).cooked; saveDay(date, { cooked: !was }); navigator.vibrate?.(12); render(); if (!was) { scrollTo({ top: 0, behavior: 'smooth' }); toast('Nice work. That’s your food sorted.'); } },
  gotOut(el) { const got = ticks(out.on); if (el.checked) got[el.dataset.k] = 1; else delete got[el.dataset.k]; write('oba:prep', out); keepAwake(); const box = $('#outbar'); box.innerHTML = String(outBar(document.querySelectorAll('#app [data-change="gotOut"]:checked').length, +box.dataset.n)); },
  clearOut() { out.got = {}; write('oba:prep', out); render(); },
  askCook() { startDraft(false); sheet('How do you like to cook?', html`<div id="cookform" class="cookform">${cookForm()}</div>`); },
  cookWay(el) { const k = el.dataset.k; if (draft.style !== k) { draft.style = k; draft.days = [...STYLES[k].days]; } redraw(`way-${k}`); },
  cookDay(el) { const i = +el.value, n = STYLES[draft.style].n; draft.days = el.checked ? [...draft.days, i].slice(-n) : draft.days.filter(x => x !== i); redraw(`cookday-${i}`); },
  cookPeople(el) { draft.people = Math.min(PEOPLE, Math.max(1, draft.people + +el.dataset.n)); redraw(el.id); },
  saveCook() {
    const { style, days, people, first } = draft; draft = null;
    save('settings', 'main', { ...getDoc('settings'), cook: { style, days: [...days].sort((a, b) => a - b), people } });
    write('oba:people', people); write('oba:shop', { ...read('oba:shop', null), people });
    closeSheet(); if (first) { go('#/today'); render(); scrollTo(0, 0); } else { render(); toast('Saved'); }
  },
});
/** The line for Calum on a client's page. */
export const cookFor = docs => cookWords(docs.find(d => d.kind === 'settings')?.data.cook);
export const mustAsk = canEat => canEat && !S.locked && !cookSetup();
