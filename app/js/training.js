// Reading a program: sets, weeks, last time's numbers, what to lift next.
import { addDays, diffDays, monday, sum, today, weekOf } from './util.js';

/** "12, 10, 8, 8" / "4 x 10 ea" / "4 rounds · 45 sec" / "4 x 12 + 1 drop set" -> one entry per set */
export function parseSets(text) {
  const t = String(text || '').toLowerCase().replace(/×/g, 'x').trim();
  if (!t) return [{ target: '' }];
  const time = s => { const m = s.match(/(\d+(?:\.\d+)?)\s*(sec|s\b|min|m\b)/); return m ? Math.round(+m[1] * (m[2].startsWith('m') ? 60 : 1)) : null; };
  const each = /\b(ea|each|per side|e\/s)\b/.test(t) ? ' each' : '';
  const drop = +(t.match(/\+\s*(\d+)?\s*drop/) ? (t.match(/\+\s*(\d+)?\s*drop/)[1] || 1) : 0);
  const main = t.replace(/\+.*drop.*/, '').trim();
  let sets;
  const m = main.match(/^(\d+)\s*(?:x|sets?(?:\s*of)?|rounds?)\s*[·:,-]?\s*(.*)$/);
  if (m) sets = Array.from({ length: Math.min(+m[1], 12) }, () => one(m[2], time(m[2]), each));
  else if (/^\d+(\s*-\s*\d+)?(\s*,\s*\d+(\s*-\s*\d+)?)+/.test(main)) sets = main.split(',').map(s => one(s, null, each));
  else sets = [one(main, time(main), each)];
  for (let i = 0; i < Math.min(drop, 4); i++) sets.push({ target: 'drop', type: 'drop' });
  return sets;
}
function one(s, secs, each) {
  if (secs) return { target: secs >= 60 && secs % 60 === 0 ? `${secs / 60} min${each}` : `${secs} sec${each}`, secs };
  const r = String(s).match(/\d+(?:\s*[-–]\s*\d+)?/);
  return r ? { target: r[0].replace(/\s/g, '') + each, reps: +r[0].match(/\d+/g).pop() } : { target: String(s).trim() };
}

export const weekNumber = (program, date = today()) => Math.floor(diffDays(monday(program.start), monday(date)) / 7) + 1;
export const lastWeek = program => Math.max(...program.phases.map(p => p.to));
export function phaseFor(program, week) {
  return program.phases.find(p => week >= p.from && week <= p.to) || (week < 1 ? program.phases[0] : program.phases[program.phases.length - 1]);
}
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

const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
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
  const main = plan.filter(s => s.reps);
  if (!main.length || prev.scheme !== ex.sets) return null;
  const got = prev.sets.slice(0, main.length);
  const hitAll = got.length === main.length && got.every((s, i) => s.kg > 0 && (s.reps || 0) >= main[i].reps);
  return hitAll ? STEP[units] || STEP.kg : null;
}

export const logDate = l => l.id.slice(0, 10);
export const e1rm = s => !s.secs && s.kg > 0 && s.reps > 0 && s.reps <= 12 ? s.kg * (1 + (s.reps === 1 ? 0 : s.reps / 30)) : 0;
export const bestOf = sets => Math.max(0, ...sets.filter(s => s.done).map(e1rm));
export const volume = log => sum((log.exercises || []).flatMap(e => e.sets.filter(s => s.done && !s.secs && s.kg && s.reps).map(s => s.kg * s.reps)));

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
export const demoUrl = ex => ex.demo && /^https:\/\//.test(ex.demo) ? ex.demo : 'https://www.youtube.com/results?search_query=' + encodeURIComponent(ex.name + ' exercise form');
