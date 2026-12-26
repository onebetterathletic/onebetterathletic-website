// Reading a program: sets, weeks, last time's numbers, what to lift next.
import { addDays, diffDays, monday, sum, today, weekOf } from './util.js';

/**
 * One entry per set. Reads "12, 10, 8, 8", "4 x 10 ea", "4 rounds · 45 sec", "4 x 12 + 1 drop set of 10", "8 x 50 m", "10 sec, 5 sec".
 * secs = a timed set. reps = one clear number, with unit when it's a distance, laps or calories.
 * Anything else ("Max", "10 + 10", "4/6 reps") keeps its words in text, so nobody gets credit for a number we guessed.
 */
export function parseSets(text) {
  const t = String(text || '').toLowerCase().replace(/×/g, 'x').trim();
  if (!t) return [{ target: '' }];
  const [, main, count, dropText = ''] = t.match(/^(.*?)(?:\+\s*(\d+)?\s*drop(?:\s*sets?)?\s*(?:of|,)?\s*(.*))?$/), drops = /\+\s*\d*\s*drop/.test(t) ? +(count || 1) : 0;
  const each = /\b(ea|each|per side|e\/s)\b/.test(main) ? ' each' : '';
  const m = main.match(/^(\d+)\s*(?:x|sets?(?:\s*of)?|rounds?)\s*[·:,-]?\s*(.*)$/);
  const sets = m ? Array.from({ length: Math.min(+m[1], 12) }, () => one(m[2], each)) : main.split(',').map(s => one(s, each));
  for (let i = 0; i < Math.min(drops, 4); i++) sets.push({ ...one(dropText.replace(/reps/, ''), each), target: 'drop', type: 'drop' });
  return sets;
}
const UNITS = [[/^m(et(er|re)s?)?$/, 'm'], [/^km$/, 'km'], [/^laps?$/, 'laps'], [/^cals?$/, 'cal']];
function one(raw, each) {
  const s = raw.replace(/\(.*?\)/g, '').replace(/\b(ea|each|per side|e\/s|reps?)\b/g, '').replace(/\s+/g, ' ').trim();
  const time = s.match(/^(\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+(?:\.\d+)?))?\s*(s|secs?|seconds?|mins?|minutes?)\b/);
  if (time) { const secs = Math.round(+(time[2] || time[1]) * (time[3].startsWith('m') ? 60 : 1)); return { target: secs >= 60 && secs % 60 === 0 ? `${secs / 60} min${each}` : `${secs} sec${each}`, secs }; }
  const n = s.match(/^(\d+)(?:\s*[-–]\s*(\d+))?\s*([a-z]*)$/), unit = UNITS.find(([re]) => re.test(n ? n[3] : s.match(/^\d+ ?([a-z]*) ?\/ ?\d+ ?\1$/)?.[1] || s.match(/^[\d ]+\/ ?\d+ ([a-z]+)$/)?.[1] || ''))?.[1];
  if (n && (unit || !n[3])) return { target: `${n[1]}${n[2] ? '-' + n[2] : ''}${unit ? ' ' + unit : ''}${each}`, reps: +(n[2] || n[1]), ...(unit && { unit }) };
  if (!s) return { target: '' };
  const lead = !/[+/]/.test(s) && s.match(/^(\d+)(?:\s*[-–]\s*(\d+))?/); // "10 @ 70%", "8 slow"
  if (lead) return { target: s + each, reps: +(lead[2] || lead[1]) };
  const words = (unit ? s.replace(/[a-z]+/g, '') : s).replace(/\s*([+/])\s*/g, '$1').trim();
  return { target: `${words}${unit ? ' ' + unit : ''}${each}`, text: words === 'amrap' ? 'AMRAP' : words[0].toUpperCase() + words.slice(1), ...(unit && { unit }) };
}
/** What a set was, in words: "45 sec", "2 min", "50 m", "10", "10+10". */
export function setAmount(s) {
  if (s.secs) return s.secs >= 120 && s.secs % 30 === 0 ? `${s.secs / 60} min` : `${s.secs} sec`;
  const n = s.reps ?? s.text;
  return n == null ? 'Done' : s.unit ? `${n} ${n === 1 && s.unit === 'laps' ? 'lap' : s.unit}` : String(n);
}

export const weekNumber = (program, date = today()) => Math.floor(diffDays(monday(program.start), monday(date)) / 7) + 1;
export const lastWeek = program => Math.max(...program.phases.map(p => p.to));
export function phaseFor(program, week) {
  return program.phases.find(p => week >= p.from && week <= p.to) || (week < 1 ? program.phases[0] : program.phases[program.phases.length - 1]);
}
/** "Week 3" or "Weeks 1–4". */
export const weeksText = (from, to) => from === to ? `Week ${from}` : `Weeks ${from}–${to}`;
/** The blocks a program is made of. Weeks that were loaded together carry the same block. Other weeks go together while their exercises stay the same. */
export function blocks(program) {
  const same = ph => JSON.stringify(ph.days.map(d => [plainName(d), d.exercises.map(e => norm(e.name))])), out = [];
  for (const ph of program.phases) {
    const last = out.at(-1), key = ph.block?.id || same(ph);
    if (last && last.key === key && last.to + 1 === ph.from && (ph.block || ph.from === ph.to)) { last.to = ph.to; last.phases.push(ph); }
    else out.push({ key, from: ph.from, to: ph.to, name: ph.block ? ph.block.name : ph.name, days: ph.days, phases: [ph] });
  }
  return out;
}
/** A day's name without its minutes, which can change from week to week. */
export const plainName = day => day.name.replace(/, \d+ min$/, '');
export const isCore = e => /^core$/i.test(e.tag || '');
/** Core always goes at the end of the session. */
export const coreLast = list => [...list.filter(e => !isCore(e)), ...list.filter(isCore)];
export const allDays = program => program.phases.flatMap(p => p.days);
export const exercisesOf = day => day.exercises || [];

/** Supersets: A1 + A2 share a group and rest comes after the last one. */
export function groups(day) {
  const res = [];
  for (const ex of exercisesOf(day)) {
    const key = (ex.tag || '').match(/^([A-Z]+)\d*$/i)?.[1]?.toUpperCase() || ex.id;
    const last = res[res.length - 1];
    if (last && last.key === key) last.items.push(ex); else res.push({ key, items: [ex] });
  }
  return res;
}

/** How to run exercises that share a letter. */
export function groupKind(items) {
  const mins = items[0].note?.match(/as many rounds as you can(?: in (\d+) min)?/i);
  if (mins) return { label: mins[0], amrap: true, mins: +mins[1] || 0 };
  return { label: /^core$/i.test(items[0].tag) ? 'Core circuit' : items.length === 2 ? 'Superset' : 'Circuit' };
}

export const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
export const sameExercise = (a, b) => norm(a) === norm(b);

/** Finished workouts, newest first. */
export const doneLogs = logs => logs.filter(l => l.data.finished).sort((a, b) => b.id.localeCompare(a.id));

/** The last time this exercise was logged before `before`. */
export function lastTime(logs, name, before) {
  for (const l of doneLogs(logs)) {
    if (before && logDate(l) >= before) continue;
    const e = (l.data.exercises || []).find(x => sameExercise(x.name, name));
    const sets = e && e.sets.filter(s => s.done);
    if (sets && sets.length) return { date: logDate(l), sets, scheme: e.scheme };
  }
  return null;
}

/** Calum's rule: hit the target reps on every set, add 2.5 kg next time. */
export const STEP = { kg: 2.5, lb: 5 / 2.20462 };
export function nextLoad(ex, prev, units = 'kg') {
  if (!prev) return null;
  const plan = parseSets(ex.sets);
  const main = plan.filter(s => s.reps && !s.unit && s.type !== 'drop');
  if (!main.length || prev.scheme !== ex.sets) return null;
  const got = prev.sets.slice(0, main.length);
  const hitAll = got.length === main.length && got.every((s, i) => s.kg > 0 && (s.reps || 0) >= main[i].reps);
  return hitAll ? STEP[units] || STEP.kg : null;
}

export const logDate = l => l.id.slice(0, 10);
export const e1rm = s => !s.secs && !s.unit && s.kg > 0 && s.reps > 0 && s.reps <= 12 ? s.kg * (1 + (s.reps === 1 ? 0 : s.reps / 30)) : 0;
export const bestOf = sets => Math.max(0, ...sets.filter(s => s.done).map(e1rm));
export const volume = log => sum((log.exercises || []).flatMap(e => e.sets.filter(s => s.done && !s.secs && !s.unit && s.kg && s.reps).map(s => s.kg * s.reps)));

/** Best estimated max per workout for every loaded exercise. */
export function strengthHistory(logs) {
  const map = new Map();
  for (const l of doneLogs(logs).reverse()) for (const e of l.data.exercises || []) {
    const best = bestOf(e.sets);
    if (!best) continue;
    const k = norm(e.name);
    if (!map.has(k)) map.set(k, { name: e.name, points: [] });
    const top = e.sets.filter(s => s.done).reduce((a, s) => e1rm(s) > e1rm(a) ? s : a);
    map.get(k).points.push({ date: logDate(l), v: best, top });
  }
  return [...map.values()].sort((a, b) => b.points.length - a.points.length || b.points.at(-1).v - a.points.at(-1).v);
}

export function weekSessions(program, logs, date = today()) {
  const days = weekOf(date), wk = clampWeek(program, weekNumber(program, date));
  const planned = phaseFor(program, wk).days;
  const done = planned.map(d => logs.find(l => l.data.finished && l.data.dayId === d.id && days.includes(logDate(l)))).filter(Boolean);
  return { planned, done, week: wk, isDone: d => done.find(l => l.data.dayId === d.id) };
}
export const clampWeek = (program, w) => Math.min(Math.max(w, 1), lastWeek(program));

/** Weeks in a row with at least 80% of sessions done. This week only ever adds, it never breaks the run. */
export function weeksOnTrack(program, logs) {
  if (!program) return 0;
  let n = 0;
  const hit = date => {
    if (monday(date) >= monday(program.start)) { const s = weekSessions(program, logs, date); return s.planned.length > 0 && s.done.length >= Math.ceil(s.planned.length * 0.8); }
    const days = weekOf(date), old = logs.filter(l => l.data.finished && days.includes(logDate(l))); // weeks on an earlier program
    return old.length > 0 && old.length >= Math.ceil((old[0].data.planned || 1) * 0.8);
  };
  if (hit(today())) n++;
  for (let d = addDays(monday(today()), -7); n < 520; d = addDays(d, -7)) { if (hit(d)) n++; else break; }
  return n;
}

/** The next session to do this week, or null when the week is finished. */
export function nextSession(program, logs) {
  const s = weekSessions(program, logs);
  return s.planned.find(d => !s.isDone(d)) || null;
}
/** The program to train from today. When the next one is loaded early, the current one stays until its last day. */
export function currentProgram(docs, date = today()) {
  const next = docs.find(d => d.kind === 'program')?.data;
  if (!next || weekNumber(next, date) >= 1) return next || null;
  return pastPrograms(docs).find(p => p.ended >= date && weekNumber(p, date) >= 1) || next;
}
export const upNext = (docs, date = today()) => { const next = docs.find(d => d.kind === 'program')?.data; return next && next.start > date && currentProgram(docs, date) !== next ? next : null; };
export const pastPrograms = docs => docs.filter(d => d.kind === 'pastprogram').map(d => d.data).sort((a, b) => b.start.localeCompare(a.start));

/** Every session of a program laid out by week and day, with the workout that was logged for it. */
export function programGrid(program, logs, date = today()) {
  const end = program.ended && program.ended < date ? program.ended : date;
  return Array.from({ length: lastWeek(program) }, (_, i) => i + 1).map(week => {
    const from = addDays(monday(program.start), (week - 1) * 7), s = weekSessions(program, logs, from), to = addDays(from, 6);
    const state = to < monday(end) ? 'past' : from <= end ? 'now' : 'later';
    return { week, from, to, state, phase: phaseFor(program, week), days: s.planned.map(day => ({ day, log: s.isDone(day) || null })) };
  }).filter(w => !program.ended || w.from <= program.ended);
}
/** Sessions done out of sessions due, up to the end of last week, plus anything already done this week. */
export function completion(program, logs, date = today(), weeks = 0) {
  const grid = programGrid(program, logs, date), past = grid.filter(w => w.state === 'past' || (program.ended && w.state === 'now')), use = weeks ? past.slice(-weeks) : past, now = grid.find(w => w.state === 'now' && !program.ended);
  const count = (list, f) => sum(list.map(w => w.days.filter(f).length)), early = now ? now.days.filter(d => d.log).length : 0;
  const done = count(use, d => d.log) + early, due = count(use, () => true) + early;
  return { done, due, share: due ? done / due : null, week: clampWeek(program, weekNumber(program, date)), weeks: lastWeek(program), total: count(grid, () => true) };
}

/** Every exercise they've logged, oldest session first: what they lifted, their best set and the total. */
export function exerciseHistory(logs) {
  const map = new Map();
  for (const l of doneLogs(logs).reverse()) for (const e of l.data.exercises || []) {
    const sets = e.sets.filter(s => s.done);
    if (!sets.length) continue;
    const k = norm(e.name), had = map.get(k) || { key: k, name: e.name, sessions: [] };
    map.set(k, had);
    had.sessions.push({ id: l.id, date: logDate(l), workout: l.data.name, week: l.data.week, scheme: e.scheme, sets,
      top: Math.max(0, ...sets.map(s => s.kg || 0)), max: bestOf(e.sets), total: sum(sets.map(s => s.unit ? 0 : (s.kg || 0) * (s.reps || 0))), reps: Math.max(0, ...sets.map(s => s.reps || 0)), secs: Math.max(0, ...sets.map(s => s.secs || 0)) });
  }
  return [...map.values()].map(x => {
    const kind = x.sessions.some(s => s.top) ? 'kg' : x.sessions.some(s => s.secs) ? 'secs' : 'reps', key = { kg: 'top', secs: 'secs', reps: 'reps' }[kind];
    const pts = x.sessions.filter(s => s[key] > 0), first = pts[0]?.[key] || 0, last = pts.at(-1)?.[key] || 0;
    return { ...x, kind, unit: x.sessions.at(-1).sets[0].unit || '', first, last, gain: last - first, best: pts.reduce((a, s) => s[key] > (a?.[key] || 0) ? s : a, null), date: x.sessions.at(-1).date };
  });
}
/** Average change in estimated max across their lifts, in percent, since a date. */
export function strengthGain(logs, from = '') {
  const g = strengthHistory(logs.filter(l => logDate(l) >= from)).filter(l => l.points.length > 1).map(l => l.points.at(-1).v / l.points[0].v - 1);
  return g.length ? sum(g) / g.length * 100 : null;
}
/** Which lifts were a new best on the day. The first time doing a lift doesn't count. */
export function newBests(logs) {
  const best = new Map(), out = new Map();
  for (const l of doneLogs(logs).reverse()) for (const e of l.data.exercises || []) {
    const v = bestOf(e.sets), k = norm(e.name), had = best.get(k);
    if (!v) continue;
    if (had && v > had + 0.01) out.set(l.id, [...(out.get(l.id) || []), e.name]);
    if (!had || v > had) best.set(k, v);
  }
  return out;
}
export const setsDone = log => { const all = (log.exercises || []).flatMap(e => e.sets); return { done: all.filter(s => s.done).length, total: all.length }; };
