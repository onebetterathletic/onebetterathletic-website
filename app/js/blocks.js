// Moving blocks of weeks in and out of a client's program, and edits that reach every week of a block.
import { blocks, isCore, lastWeek, norm, plainName, weeksText } from './training.js';
import { clone, uid } from './util.js';

/* ---------- Blocks in a client's program ---------- */
const freshDay = d => { const id = uid(); return { ...d, id, exercises: d.exercises.map((e, i) => ({ ...e, id: `${id}x${i}` })) }; };
/** A saved program as weeks that are ready to go into a client's program. Up to 6 weeks go in as one block. */
export function weeksOf(P) {
  const label = [P.type, P.level, P.type && P.part && `Block ${P.part}`].filter(Boolean).join(', ') || P.name, one = lastWeek(P) <= 6, parts = blocks(P);
  const marks = new Map(parts.flatMap(b => { const m = { id: uid(), name: one || parts.length < 2 ? label : `${label}, ${weeksText(b.from, b.to).toLowerCase()}` }; return b.phases.map(ph => [ph, m]); })), all = { id: uid(), name: label };
  return P.phases.map(ph => ({ ...clone(ph), block: one ? all : marks.get(ph), days: clone(ph.days).map(freshDay) }));
}
/** Takes out weeks `from` to `to`, puts `fresh` in their place and moves the later weeks along. */
export function replaceWeeks(program, from, to, fresh = []) {
  let at = from;
  const put = p => { const n = p.to - p.from, out = { ...p, from: at, to: at + n, name: /^weeks? \d/i.test(p.name) ? weeksText(at, at + n) : p.name }; at += n + 1; return out; };
  const keep = program.phases.filter(p => p.from < from).map(p => p.to >= from ? { ...p, to: from - 1, name: /^weeks? \d/i.test(p.name) ? weeksText(p.from, from - 1) : p.name } : p);
  return { ...program, phases: [...keep, ...fresh.map(put), ...program.phases.filter(p => p.from > to).map(put)] };
}
export const addNotes = (P, more) => ({ ...P, notes: [...new Set([...(P.notes || []), ...(more || [])])] });

/* ---------- Edits for the whole block ---------- */
/** Weeks written out one by one without a block get one, so an edit knows how far to reach. */
export function markBlocks(P) {
  for (const b of blocks(P)) if (b.phases.length > 1 && !b.phases[0].block) { const mark = { id: uid(), name: '' }; b.phases.forEach(ph => { ph.block = mark; }); }
  return P;
}
export const blockWith = (P, ph) => (blocks(P).find(b => b.phases.includes(ph)) || { phases: [ph] }).phases;
/** The same day in another week of the block. */
export function twinDay(ph, week, day) {
  const i = ph.days.indexOf(day), there = week.days[i];
  if (there && plainName(there) === plainName(day)) return there;
  const n = ph.days.slice(0, i).filter(d => plainName(d) === plainName(day)).length;
  return week.days.filter(d => plainName(d) === plainName(day))[n];
}
/** The same exercise in another week: the same name, and the same turn when it comes up twice. */
export function twinAt(day, list, i) {
  const k = norm(day.exercises[i].name), n = day.exercises.slice(0, i).filter(e => norm(e.name) === k).length;
  let seen = -1;
  return list.findIndex(e => norm(e.name) === k && ++seen === n);
}
const SPOT = /^(?:(?:as many rounds|\d+ sec on)[^.]*(?:\.\s*|$)|New set every \d+ min(?:\.\s*|$))/i;
const spotWords = e => (e.note || '').match(SPOT)?.[0].trim() || '', ownWords = e => (e.note || '').replace(SPOT, '').trim();
const joined = (spot, own) => [spot && own && !spot.endsWith('.') ? spot + '.' : spot, own].filter(Boolean).join(' ');
/** Moves one exercise. The letter, the rest, "New set every 3 min" and "As many rounds as you can" belong to the spot, so A1 stays A1 whoever is in it. Its own cue and swap go with it. */
export function place(list, from, to) {
  const spots = list.map(e => [e.tag, e.rest, spotWords(e)]);
  list.splice(to, 0, ...list.splice(from, 1));
  list.forEach((e, i) => { const [tag, rest, words] = spots[i]; e.note = joined(words, ownWords(e)); e.tag = tag; e.rest = rest; });
}
/** Takes one exercise out. The next one in its group keeps the timing going. */
export function takeOut(list, i) {
  const [gone] = list.splice(i, 1), next = list[i], words = spotWords(gone);
  if (words && next && next.tag[0] === gone.tag[0] && isCore(next) === isCore(gone) && !spotWords(next)) next.note = joined(words, ownWords(next));
  reletter(list);
}
/** Core stays last, so nothing can cross into it or out of it. */
export const canMove = (list, i, n) => !!list[i + n] && isCore(list[i]) === isCore(list[i + n]);
/** Closes the gap in the letters after an exercise goes: A1, C1 becomes A1, B1. */
export function reletter(list) {
  const lifts = list.filter(e => !isCore(e));
  if (!lifts.every(e => /^[A-Z]\d+$/.test(e.tag))) return;
  let letter = 64, last = '', n = 0;
  for (const e of lifts) { if (e.tag[0] !== last) { last = e.tag[0]; letter++; n = 0; } e.tag = String.fromCharCode(letter) + ++n; }
}
/** Where a new exercise goes: after the last lift and before core, with the next letter. */
export function addSpot(list) {
  const at = list.findIndex(isCore), lifts = at < 0 ? list : list.slice(0, at), last = lifts.at(-1)?.tag.match(/^([A-Y])\d+$/);
  return { at: lifts.length, tag: last ? String.fromCharCode(last[1].charCodeAt(0) + 1) + '1' : lifts.length ? '' : 'A1' };
}
