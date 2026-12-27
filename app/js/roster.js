// The coach's picture of each client: their plan, their numbers and what needs doing. Shared by the lists and the profile.
import { S, allDocs, call, getDoc } from './api.js';
import { lockReason, PLANS, FEATURES, planWith } from './core.js';
import { adherence } from './food.js';
import { habitsOf } from './habits.js';
import { answers, membershipFacts, photosNeeded, quote } from './client.js';
import { completion, currentProgram, doneLogs, lastWeek, logDate, strengthGain, upNext, weekNumber, weekSessions } from './training.js';
import { render, toast, trend } from './ui.js';
import { $, addDays, diffDays, firstName, html, initials, nice, sum, today } from './util.js';
import { weights } from './weight.js';

export const active = () => S.clients.filter(c => c.user.status !== 'archived');
export const find = id => S.clients.find(c => c.user.id === id);
export const doc = (c, kind, id) => getDoc(kind, id, c.docs);
export const docs = (c, kind) => allDocs(kind, c.docs);
export const planOf = c => PLANS[doc(c, 'membership')?.plan] ? planWith(doc(c, 'membership'), S.shared) : null;
export const unanswered = c => docs(c, 'checkin').filter(x => !doc(c, 'reply', 'checkin:' + x.id) && diffDays(x.id, today()) < 28);
/** Workout notes that are owed an answer. On plans without note replies they show on the weekly check-in instead. */
export const notesWaiting = c => planOf(c)?.can.notes ? doneLogs(docs(c, 'log')).filter(l => l.data.note && !doc(c, 'reply', 'log:' + l.id) && diffDays(logDate(l), today()) < 10) : [];
/** Form videos he hasn't given tips on yet, oldest first. */
export const clipsWaiting = c => planOf(c)?.can.form ? docs(c, 'clip').filter(x => !x.data.gone && !doc(c, 'reply', 'clip:' + x.id)).sort((a, b) => a.data.at - b.data.at) : [];

const loaded = new WeakSet();
/** The list only carries the last five weeks. Opening a profile fetches everything they've ever logged. */
export function loadHistory(c) {
  if (loaded.has(c)) return true;
  loaded.add(c);
  call('GET', '/client/' + c.user.id).then(r => { c.docs = r.docs; c.user = r.user; if (!document.activeElement?.matches('input,textarea,select') && !$('#sheet').open) render(); }).catch(e => { loaded.delete(c); toast(e.message); });
  return false;
}

export function facts(c) {
  const p = planOf(c), program = p?.can.train ? currentProgram(c.docs) : null, diet = p?.can.eat ? doc(c, 'diet') : null, logs = docs(c, 'log');
  const started = program && weekNumber(program) >= 1, wk = started ? weekSessions(program, logs) : null, over = started && weekNumber(program) > lastWeek(program);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today(), -i - 1)), joined = doc(c, 'membership')?.start || c.user.joined, counted = days.filter(d => d >= joined);
  const food = diet && counted.length ? sum(counted.map(d => adherence(diet, d, doc(c, 'day', d)))) / counted.length : null;
  const t = trend(weights(c.docs)), w = t.at(-1), before = t.filter(x => diffDays(x.date, today()) >= 7).at(-1);
  const avg = k => { const v = days.map(d => doc(c, 'day', d)?.[k]).filter(x => x != null); return v.length ? sum(v) / v.length : null; };
  const touch = [...logs.map(logDate), ...docs(c, 'day').map(d => d.id), ...docs(c, 'checkin').map(d => d.data.date), ...docs(c, 'clip').map(d => d.data.date)].filter(d => d <= today()).sort().at(-1);
  const H = p?.can.habits ? habitsOf(c.docs) : null, habits = H?.tally(addDays(today(), -7), addDays(today(), -1)) || null;
  return { p, program, diet, H, habits, wk: over ? null : wk, over, four: started ? completion(program, logs, today(), 4) : null, strength: p?.can.train ? strengthGain(logs, addDays(today(), -28)) : null,
    food, weight: w?.v, change: w && before ? w.v - before.v : null, sleep: avg('sleep'), water: avg('water'), active: touch || c.user.lastSeen };
}

/** Reasons a client needs attention, most urgent first. */
export function flags(c) {
  const f = facts(c), m = doc(c, 'membership'), out = [], base = `#/client/${c.user.id}`, seen = doc(c, 'private')?.askSeen || '';
  const add = (rank, text, href, icn) => out.push({ rank, text, href, icn, c });
  const why = lockReason(m, today());
  if (!m) add(1, 'No plan set yet', base + '/membership', 'edit');
  if (m?.status === 'due') add(0, why ? 'Payment hasn’t gone through. Locked out until it does' : 'Payment hasn’t gone through. You’ve kept them open', base + '/membership', 'note');
  for (const a of docs(c, 'ask')) if (f.p && !f.p.can[a.id] && a.data.date > seen && FEATURES[a.id]) add(1, `Asked about: ${FEATURES[a.id]}`, base + '/membership', 'up');
  for (const x of unanswered(c)) add(2, `Check-in from ${nice(x.data.date || x.id)} is waiting for a reply`, '#/inbox', 'inbox');
  for (const l of notesWaiting(c)) add(3, `Left a note on ${l.data.name}`, '#/inbox', 'note');
  for (const x of clipsWaiting(c)) add(2, `Sent a video of ${x.data.exercise}`, `${base}/form/${x.id}`, 'film');
  if (f.p?.can.train && !doc(c, 'program')) add(1, 'Needs a program', `#/program/${c.user.id}`, 'train');
  if (f.p?.can.eat && !doc(c, 'diet')) add(1, 'Needs a meal plan', `#/diet/${c.user.id}`, 'eat');
  if (f.H && !f.H.open.length) add(1, 'Needs habits', base + '/habits/edit', 'list');
  if (f.H?.open.length && !f.H.began && diffDays(f.H.open[0].plan[0].from, today()) >= 3) add(3, 'Hasn’t ticked a habit yet', base + '/habits', 'list');
  if (f.habits?.due > 9 && f.habits.share < 0.5) add(3, `Habits at ${pct(f.habits.share)} this week`, base + '/habits', 'list');
  if (f.program && !upNext(c.docs)) { const left = lastWeek(f.program) - weekNumber(f.program); if (left <= 0) add(2, left < 0 ? 'Program has finished. Load the next one' : 'Last week of the program. Load the next one', `#/client/${c.user.id}/program`, 'train'); }
  const missing = photosNeeded(c.docs);
  if (missing.length && c.user.status === 'active') add(4, missing.length === 3 ? 'No starting photos yet' : `Missing ${missing.join(' and ')} photo`, base + '/body', 'you');
  if (c.user.status === 'active' && !why && f.active && diffDays(f.active, today()) >= 4) add(1, `Nothing logged for ${diffDays(f.active, today())} days`, base, 'today');
  if (c.user.status === 'invited') add(4, 'Hasn’t opened the invite yet', base + '/membership', 'you');
  return out;
}

export const avatar = c => html`<span class="avatar" aria-hidden="true">${initials(c.user.name)}</span>`;
export function statusPill(c) {
  const m = doc(c, 'membership');
  if (c.user.status === 'invited') return html`<em class="pill">Invited</em>`;
  if (!m) return html`<em class="pill pill--due">No plan</em>`;
  const why = lockReason(m, today());
  return html`<em class="pill pill--${why ? 'due' : m.status}">${why === 'coach' ? 'Locked by you' : why === 'ended' ? 'Ended' : membershipFacts(m).label}</em>`;
}
export const pct = v => v == null ? '–' : Math.round(v * 100) + '%';
export const signed = (v, d = 1) => v == null ? '' : `${v > 0.04 ? '+' : v < -0.04 ? '−' : ''}${Math.abs(v).toFixed(d)}`;
export const kg = v => v == null ? '–' : `${Math.round(v * 100) / 100} kg`;
export const thousands = n => Math.round(n).toLocaleString('en-GB');

export const replyBox = (c, key, had) => html`<form data-submit="sendReply" data-id="${c.user.id}" data-key="${key}" class="reply"><textarea name="text" rows="3" maxlength="3000" required aria-label="Reply to ${c.user.name}" placeholder="Write your reply">${had || ''}</textarea><button class="btn btn--small">${had ? 'Update reply' : 'Send reply'}</button></form>`;
let editing = '';
export const setEditing = k => { editing = k; };
export function checkinCard(c, x, withName) {
  const key = 'checkin:' + x.id, r = doc(c, 'reply', key), prev = docs(c, 'checkin').filter(y => y.id < x.id).sort((a, b) => b.id.localeCompare(a.id))[0];
  const change = x.data.weight && prev?.data.weight ? x.data.weight - prev.data.weight : null, end = addDays(x.id, 6);
  const week = doneLogs(docs(c, 'log')).filter(l => logDate(l) >= x.id && logDate(l) <= end), notes = week.filter(l => l.data.note), kept = planOf(c)?.can.habits ? habitsOf(c.docs).tally(x.id, end) : null;
  return html`<article class="card pad ci">${withName ? html`<header class="ci-who">${avatar(c)}<a href="#/client/${c.user.id}"><b>${c.user.name}</b></a><span class="muted">Check-in, ${nice(x.data.date || x.id)}</span></header>` : html`<h3>Week of ${nice(x.id)}</h3>`}
    ${answers(x.data, 'kg')}${change != null ? html`<p class="muted small">${Math.abs(change) < 0.05 ? 'Same weight as' : `${change < 0 ? 'Down' : 'Up'} ${Math.abs(change).toFixed(1)} kg since`} the last check-in.${week.length ? ` ${week.length} ${week.length === 1 ? 'workout' : 'workouts'} that week.` : ''}</p>` : ''}
    ${kept?.due ? html`<p class="muted small">Habits that week: ${kept.done} of ${kept.due}.</p>` : ''}${x.data.note ? quote(firstName(c.user.name), x.data.note) : ''}${notes.map(l => html`<p class="small"><b>${l.data.name}:</b> ${l.data.note}</p>`)}
    ${r && editing !== c.user.id + key ? html`${quote('You', r.text, true)}<button class="linkbtn" data-do="editReply" data-k="${c.user.id + key}">Edit reply</button>` : replyBox(c, key, r?.text)}</article>`;
}
