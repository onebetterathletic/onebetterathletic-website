// Daily habits Calum picks for a client: what's due, what's done, and the client's own screens.
import { S, allDocs, getDoc } from './api.js';
import { can, dayDoc, lockedPanel, saveDay } from './access.js';
import { adherence } from './food.js';
import { empty, lineChart, on, render, toast } from './ui.js';
import { addDays, DAYS, dayName, html, icon, monday, today, weekOf } from './util.js';

/*
 * A habit: { id, name, note, auto, plan: [{ from, days, n, off }] }.
 * Each change to its days or its target starts a new line in `plan`, so the days already behind them never change.
 * days: 0 is Monday, null means every day. off: he stopped it that day. auto: it ticks itself from something they already log, n is how much.
 */
export const weekday = date => DAYS.indexOf(dayName(date));
const lineOn = (h, date) => h.plan.filter(p => p.from <= date).at(-1);
export const dueOn = (h, date) => { const p = lineOn(h, date); return !!p && !p.off && (!p.days || p.days.includes(weekday(date))); };
export const running = h => !h.plan.at(-1).off;
export const habitList = docs => getDoc('habits', 'main', docs)?.list || [];

/** The ones that tick themselves. `text` is how far along they are today. */
export const AUTO = {
  water: { words: ['Drink', 'L of water'], done: (d, n) => (d.water || 0) >= n, text: (d, n) => `${d.water || 0} of ${n} L so far`, how: 'Ticks itself when they log enough water.' },
  sleep: { words: ['Sleep', 'hours or more'], done: (d, n) => (d.sleep || 0) >= n, text: d => d.sleep == null ? 'Add your hours below' : `${d.sleep} hours last night`, how: 'Ticks itself when they log enough sleep.' },
  weight: { done: d => !!d.weight, text: () => 'Before breakfast', how: 'Ticks itself when they weigh in.' },
  meals: { done: (d, n, diet, date) => !!diet && adherence(diet, date, d) === 1, text: () => 'Tick off each meal', how: 'Ticks itself when every meal is ticked off.' },
};
/** "Drink 3 L of water": the ones with a number in them are named after it. */
export const autoName = (auto, n) => AUTO[auto].words.join(` ${n} `);
const ICONS = [[/water|drink \d/i, 'water'], [/phone|screen/i, 'phone'], [/sleep|\bbed\b/i, 'sleep'], [/step|walk|run\b/i, 'shoe'], [/outside|daylight|sun|morning/i, 'sun'], [/stretch|mobility|yoga/i, 'stretch'], [/fruit/i, 'fruit'], [/alcohol|beer|wine/i, 'glass'], [/weigh/i, 'scale'], [/read|page|journal/i, 'book'], [/protein|meal|food|\beat|veg|prep|breakfast|lunch|dinner|snack/i, 'eat'], [/plan\b|list|write/i, 'list'], [/gym|train|session|workout/i, 'train']];
export const habitIcon = name => ICONS.find(([re]) => re.test(name))?.[1] || 'check';

/** Everything the screens need to know about one person's habits, worked out from what they've logged. */
export function habitsOf(docs = S.docs, now = today()) {
  const list = habitList(docs), diet = getDoc('diet', 'main', docs), days = new Map(allDocs('day', docs).map(d => [d.id, d.data]));
  const byItself = (h, date) => !!AUTO[h.auto]?.done(days.get(date) || {}, lineOn(h, date)?.n, diet, date);
  const done = (h, date) => { const own = days.get(date)?.habits?.[h.id]; return own != null ? !!own : byItself(h, date); };
  // Nothing counts as missed until the day they start ticking, so a late start doesn't look like a bad one.
  const began = [...days.keys()].filter(d => d <= now).sort().find(d => list.some(h => dueOn(h, d) && done(h, d))) || '';
  const state = (h, date) => !dueOn(h, date) ? 'off' : done(h, date) ? 'done' : date === now ? 'today' : date > now ? 'later' : !began || date < began || lineOn(h, date).from === date ? 'off' : 'missed';
  const tally = (from, to, some = list) => {
    let good = 0, due = 0, whole = 0, count = 0;
    for (let d = from < began ? began : from; began && d <= to && d <= now; d = addDays(d, 1)) {
      const all = some.map(h => state(h, d)).filter(s => s !== 'off'), hit = all.filter(s => s === 'done').length, open = all.filter(s => s === 'today').length;
      good += hit; due += all.length - open;
      if (all.length > open || hit) { count++; if (hit === all.length) whole++; }
    }
    return { done: good, due, share: due ? good / due : null, whole, days: count };
  };
  /** How many times in a row, back from today. Today only counts once it's done, and days it isn't planned are skipped. */
  const inRow = (h, date = now) => {
    let n = 0;
    for (let d = date; began && d >= began; d = addDays(d, -1)) { const s = state(h, d); if (s === 'done') n++; else if (s === 'missed') break; }
    return n;
  };
  /** Days in a row with every habit done. */
  const wholeRow = () => {
    let n = 0;
    for (let d = now; began && d >= began; d = addDays(d, -1)) { const all = list.map(h => state(h, d)).filter(s => s !== 'off'); if (all.length && all.every(s => s === 'done')) n++; else if (all.includes('missed')) break; }
    return n;
  };
  /** Share done over the seven days up to each day, once there's a full week to look at. */
  const trend = (length = 84) => {
    const out = [], first = began && addDays(began, 6), from = addDays(now, -length);
    for (let d = first > from ? first : from; first && d < now; d = addDays(d, 1)) { const t = tally(addDays(d, -6), d); if (t.due) out.push({ date: d, v: Math.round(t.share * 100) }); }
    return out;
  };
  return { list, began, now, state, done, byItself, tally, inRow, wholeRow, trend, on: date => list.filter(h => dueOn(h, date)), open: list.filter(running), n: (h, date = now) => lineOn(h, date)?.n, day: date => days.get(date) || {} };
}
/** The litres they're aiming for, when water is one of their habits. */
export const waterHabit = (docs = S.docs) => { const h = can('habits') && habitList(docs).find(x => x.auto === 'water' && dueOn(x, today())); return h ? lineOn(h, today()).n : 0; };

/* ---------- The client's screens ---------- */
const WORDS = { done: 'done', missed: 'missed', today: 'still to do', later: 'coming up', off: 'not planned' };
const row = n => n > 1 ? `${n} in a row` : '';
/** The pill beside their name: how many are ticked, and the way down to them. */
export function habitsPill() {
  if (!can('habits')) return '';
  const H = habitsOf(), due = H.on(H.now), n = due.filter(h => H.done(h, H.now)).length;
  return due.length ? html`<button class="run" id="to-habits" data-do="toHabits">${icon(n === due.length ? 'check' : 'list')}${n} of ${due.length} habits</button>` : '';
}
/** One day's habits on the home page, with the week so far under each one. */
export function habitsToday(date) {
  if (!can('habits') || date > today()) return '';
  const H = habitsOf(), due = H.on(date), isToday = date === H.now, n = due.filter(h => H.done(h, date)).length;
  if (!due.length) return '';
  return html`<section id="habits"><div class="sec-head"><h2>${isToday ? 'Your habits' : 'Habits that day'}</h2><a href="#/progress/habits">${n} of ${due.length} done</a></div>
    ${H.began ? '' : html`<p class="muted small">Calum picked these for you. Tap the circle when you’ve done one.</p>`}
    <ul class="card list">${due.map(h => { const on = H.done(h, date), auto = AUTO[h.auto], week = weekOf(date); return html`<li class="hab"><a class="hab-main" href="#/progress/habits">${icon(habitIcon(h.name), 'lead')}<span><b>${h.name}</b><span class="hab-week"><i class="dots7" role="img" aria-label="This week: ${week.map(d => `${dayName(d)} ${WORDS[H.state(h, d)]}`).join(', ')}">${week.map(d => html`<u class="${H.state(h, d)}"></u>`)}</i><small>${isToday && !on && auto ? auto.text(H.day(date), H.n(h)) : row(H.inRow(h, date))}</small></span></span></a><button class="tickbtn ${on ? 'on' : ''}" id="hb-${h.id}" data-do="tickHabit" data-id="${h.id}" data-date="${date}" aria-pressed="${String(on)}" aria-label="${h.name}">${icon('check')}</button></li>`; })}</ul></section>`;
}
/** Their Habits page: how it's going, then a small calendar for each one. */
export function habitsView() {
  if (!can('habits')) return lockedPanel('habits');
  const H = habitsOf(), now = H.now;
  if (!H.open.length && !H.began) return empty('Your habits are on the way', 'Calum picks three or four to start with. You’ll tick them off on your home page.');
  if (!H.began) return html`<div class="card pad"><p><b>Your habits start when you tick the first one.</b> They’re on your home page, one tap each.</p></div>${notes(H)}`;
  const month = H.tally(addDays(now, -28), addDays(now, -1)), before = H.tally(addDays(now, -56), addDays(now, -29)), whole = H.wholeRow(), points = H.trend(), up = month.share != null && before.due > 13 ? Math.round((month.share - before.share) * 100) : 0, from = addDays(monday(now), -28);
  const says = whole > 1 ? `Every habit done ${whole} days in a row` : up > 2 ? `Up ${up}% on the 4 weeks before` : month.whole ? `Every habit done on ${month.whole} of ${month.days} days` : '';
  return html`<div class="card pad"><div class="bignum"><b>${month.share == null ? '–' : Math.round(month.share * 100)}<small>%</small></b><span>of your habits done, last 4 weeks</span>${says ? html`<em>${says}</em>` : ''}</div>
      ${points.length > 1 ? lineChart(points, { whole: true, label: 'Habits done, 7 days at a time', fmt: v => `${v}%` }) : html`<p class="muted small">Your consistency line starts after your first week.</p>`}</div>
    <div class="hcards">${H.open.map(h => { const t = H.tally(from, now, [h]), days = Array.from({ length: 35 }, (_, i) => addDays(from, i)); return html`<article class="card"><h3>${icon(habitIcon(h.name), 'lead')}<span>${h.name}</span></h3><div class="hcal" role="img" aria-label="${h.name}, last five weeks: ${t.done} of ${t.due} done">${DAYS.map(d => html`<small>${d[0]}</small>`)}${days.map(d => html`<i class="${H.state(h, d)}"></i>`)}</div><p><b>${t.done} of ${t.due || t.done}</b>${row(H.inRow(h))}</p></article>`; })}</div>
    ${key(['done', 'missed', 'today', 'off'])}<p class="muted small">Missed a day? Fine. Just don’t miss the next one. If you forgot to tick something, tap that day in the calendar on your home page.</p>${notes(H)}`;
}
const notes = H => H.open.some(h => h.note) ? html`<section><div class="sec-head"><h2>From Calum</h2></div><ul class="card list">${H.open.filter(h => h.note).map(h => html`<li class="exlog"><b>${h.name}</b><span class="muted">${h.note}</span></li>`)}</ul></section>` : '';
const KEY = { done: 'Done', missed: 'Missed', today: 'Still to do', later: 'Coming up', off: 'Not planned' };
export const key = kinds => html`<p class="legend hkey">${kinds.map(k => html`<span><i class="${k}"></i>${KEY[k]}</span>`)}</p>`;

on({
  toHabits() { document.getElementById('habits')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); },
  tickHabit(el) {
    const { id, date } = el.dataset, before = habitsOf(), h = before.list.find(x => x.id === id), was = before.done(h, date), ticks = { ...dayDoc(date).habits };
    if (!was) ticks[id] = 1; else if (before.byItself(h, date)) ticks[id] = 0; else delete ticks[id];
    saveDay(date, { habits: ticks });
    render();
    const H = habitsOf(), due = H.on(date), whole = H.wholeRow();
    if (!was && date === H.now && due.every(x => H.done(x, date))) toast(whole > 1 ? `All done. That’s ${whole} days in a row` : 'All done for today');
  },
});
