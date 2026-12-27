// One client, in full: what they've done, what they're on, how their lifts are moving. Built for a computer, works on a phone.
import { coachSave } from './api.js';
import { foundingOff, lockReason, PHOTOS, PLANS } from './core.js';
import { recipesView, setDiet, shoppingView } from './eat.js';
import { cost, eaten, planFor, recipeGaps, shoppingList } from './food.js';
import { guide } from './guide.js';
import { cookFor } from './prep.js';
import { habitsTab } from './habitplan.js';
import { formTab } from './review.js';
import { SCALE, daysText, loadPhotos, logBody, membershipFacts, myDays, photosNeeded, quote, silhouette } from './client.js';
import { weekTable } from './library.js';
import { blocks, clampWeek, completion, currentProgram, doneLogs, exerciseHistory, exercisesOf, lastWeek, logDate, newBests, norm, pastPrograms, phaseFor, programGrid, setAmount, setsDone, strengthGain, trainDays, upNext, volume, weekNumber, weeksText } from './training.js';
import { FEEL } from './workout.js';
import { chain, closeSheet, empty, lineChart, on, render, seg, sheet, spark, toast, trend } from './ui.js';
import { addDays, ago, CURRENCY, dayName, diffDays, firstName, html, icon, monday, money, nice, num, sum, today, weekOf } from './util.js';
import { avatar, checkinCard, doc, docs, facts, find, flags, kg, loadHistory, pct, planOf, replyBox, signed, statusPill, thousands } from './roster.js';
import { watchButton } from './video.js';
import { weightPanel, weights } from './weight.js';

const TABS = [['overview', 'Overview'], ['program', 'Program', 'train'], ['strength', 'Strength', 'train'], ['workouts', 'Workouts', 'train'], ['form', 'Form videos', 'form'], ['food', 'Food', 'eat'], ['habits', 'Habits', 'habits'], ['body', 'Body'], ['checkins', 'Check-ins'], ['membership', 'Membership']];
export function profile(id, tab = 'overview', extra = '') {
  const c = find(id);
  if (!c) return html`<header class="head"><a class="back" href="#/clients">${icon('left')} Clients</a><h1>Not found</h1></header>`;
  loadHistory(c);
  const f = facts(c), logged = docs(c, 'log').length, tabs = TABS.filter(([, , need]) => !need || f.p?.can[need] || !doc(c, 'membership') || { train: logged || doc(c, 'program'), eat: doc(c, 'diet'), habits: doc(c, 'habits'), form: docs(c, 'clip').length }[need]), cur = tabs.some(t => t[0] === tab) ? tab : 'overview';
  const m = doc(c, 'membership'), sub = [f.p?.name, m && `since ${nice(m.start, { month: 'long', year: 'numeric' })}`, `last active ${ago(f.active).toLowerCase()}`].filter(Boolean).join(', ');
  setDiet(() => doc(c, 'diet'));
  return html`<header class="head who-head"><a class="back" href="#/clients">${icon('left')} Clients</a><div class="who-line">${avatar(c)}<div><h1>${c.user.name}</h1><p>${sub}</p></div>${statusPill(c)}</div>${doc(c, 'profile')?.goal ? html`<p class="goal"><b>Goal</b> ${doc(c, 'profile').goal}</p>` : ''}</header>
    <div class="page page--wide"><nav class="ctabs" aria-label="${c.user.name}">${tabs.map(([k, l]) => html`<a href="#/client/${id}/${k}" ${k === cur ? 'aria-current=page' : ''}>${l}</a>`)}</nav>${{ overview, program, strength, workouts, form: formTab, food, habits: habitsTab, body, checkins, membership }[cur](c, f, extra)}</div>`;
}
const tile = (label, value, note = '', extra = '') => html`<div class="tile"><dt>${label}</dt><dd>${value}</dd>${extra}${note ? html`<small>${note}</small>` : ''}</div>`;
const th = (...names) => html`<thead><tr>${names.map(n => html`<th scope="col">${n}</th>`)}</tr></thead>`;

/* ---------- Overview ---------- */
function overview(c, f) {
  const id = c.user.id, fl = flags(c), logs = docs(c, 'log'), w = weights(c.docs), t = trend(w), from = doc(c, 'profile')?.startWeight || w[0]?.v, now = t.at(-1)?.v;
  const all = f.program ? completion(f.program, logs) : null, lifts = exerciseHistory(logs).filter(x => x.kind === 'kg' && x.sessions.length > 1 && x.gain > 0).sort((a, b) => b.gain - a.gain).slice(0, 6);
  const gain = f.p?.can.train ? strengthGain(logs, f.program?.start || '') : null;
  return html`${fl.length ? html`<ul class="card list needlist">${fl.map(n => html`<li><a class="linkrow" href="${n.href}">${icon(n.icn, 'lead')}<span><b>${n.text}</b></span>${icon('right', 'go')}</a></li>`)}</ul>` : ''}
    <dl class="tiles">${f.wk ? tile('Sessions this week', html`${f.wk.done.length}<small> of ${f.wk.planned.length}</small>`, '', chain(f.wk.done.length, f.wk.planned.length, `${f.wk.done.length} of ${f.wk.planned.length} sessions`)) : ''}
      ${all?.share != null ? tile('Program done so far', pct(all.share), `${all.done} of ${all.due} sessions due`) : ''}
      ${gain != null ? tile('Strength gain', `${signed(gain, 0) || 0}%`, 'This program, average lift') : ''}
      ${now ? tile('Body weight', html`${now.toFixed(1)}<small> kg</small>`, from ? `${signed(now - from)} kg since the start` : '') : ''}
      ${f.food != null ? tile('Meals ticked', pct(f.food), 'Last 7 days') : ''}
      ${f.habits?.due ? tile('Habits', pct(f.habits.share), `${f.habits.done} of ${f.habits.due}, last 7 days`) : ''}
      ${f.sleep != null ? tile('Sleep', html`${f.sleep.toFixed(1)}<small> h</small>`, `Water ${f.water?.toFixed(1) ?? '–'} L a day`) : ''}</dl>
    <div class="cols cols--main"><div>
      ${f.program ? html`<section><div class="sec-head"><h2>${f.program.name}</h2><a href="#/client/${id}/program">Open program</a></div>${gridCard(c, f.program)}</section>` : ''}
      ${lifts.length ? html`<section><div class="sec-head"><h2>Biggest lifts gained</h2><a href="#/client/${id}/strength">All lifts</a></div><ul class="card list gains">${lifts.map(l => html`<li><a class="linkrow" href="#/client/${id}/strength/${l.key}"><span><b>${l.name}</b><span>${kg(l.first)} to ${kg(l.last)}</span></span>${spark(l.sessions.map(s => ({ v: s.top })))}<em class="gain">+${Math.round(l.gain * 100) / 100} kg</em></a></li>`)}</ul></section>` : ''}
      <section><div class="sec-head"><h2>What they’ve been doing</h2></div>${feed(c)}</section></div>
    <div><section><div class="sec-head"><h2>About ${firstName(c.user.name)}</h2><button class="linkbtn" data-do="editAbout" data-id="${id}">${icon('edit')} Edit</button></div>${aboutCard(c)}</section>
      <section><div class="sec-head"><h2>Your notes</h2></div><div class="card pad"><textarea id="pnote" rows="5" data-change="saveNote" data-id="${id}" aria-label="Private notes about ${c.user.name}" placeholder="Only you see this. What to change next, what they told you.">${doc(c, 'private')?.text || ''}</textarea></div></section>
      ${photoBlock(c)}</div></div>`;
}
/** Days down the side, weeks across the top. Gold means done, and opens that workout. */
function gridCard(c, p) {
  const grid = programGrid(p, docs(c, 'log')), rows = Math.max(...grid.map(w => w.days.length)), names = Array.from({ length: rows }, (_, i) => { const set = [...new Set(grid.map(w => w.days[i]?.day.name).filter(Boolean))]; return set.length === 1 ? set[0] : `Day ${i + 1}`; });
  const label = { past: 'missed', now: 'still to do', later: 'coming up' };
  return html`<div class="card pad"><div class="scroll"><table class="grid"><thead><tr><td></td>${grid.map(w => html`<th scope="col" class="${w.state === 'now' && !p.ended ? 'is-now' : ''}"><small>Wk</small>${w.week}</th>`)}</tr></thead><tbody>${names.map((n, i) => html`<tr><th scope="row">${n}</th>${grid.map(w => { const x = w.days[i]; return html`<td class="${w.state === 'now' && !p.ended ? 'is-now' : ''}">${!x ? '' : x.log ? html`<button class="cell on" data-do="openLog" data-id="${c.user.id}" data-log="${x.log.id}" aria-label="${x.day.name}, week ${w.week}, done ${nice(logDate(x.log))}" title="${x.day.name}, ${nice(logDate(x.log))}">${icon('check')}</button>` : html`<span class="cell ${w.state}" role="img" aria-label="${x.day.name}, week ${w.week}, ${label[w.state]}"></span>`}</td>`; })}</tr>`)}</tbody></table></div>
    <p class="legend"><span><i class="cell on"></i>Done, tap to open</span><span><i class="cell past"></i>Missed</span><span><i class="cell later"></i>Coming up</span></p></div>`;
}
function feed(c) {
  const best = newBests(docs(c, 'log')), id = c.user.id, items = [
    ...doneLogs(docs(c, 'log')).map(l => { const s = setsDone(l.data), v = volume(l.data), b = best.get(l.id) || []; return { at: logDate(l), icn: 'train', text: l.data.name, sub: [`${s.done} of ${s.total} sets`, v && `${thousands(v)} kg lifted`, `${l.data.minutes} min`].filter(Boolean).join(', '), more: html`${b.length ? html`<em class="best">${icon('up')} New best: ${b.join(', ')}</em>` : ''}${l.data.note ? html`<q>${l.data.note}</q>` : ''}`, log: l.id }; }),
    ...docs(c, 'checkin').map(x => ({ at: x.data.date || x.id, icn: 'note', text: 'Weekly check-in', sub: x.data.weight ? `${x.data.weight.toFixed(1)} kg` : '', more: x.data.note ? html`<q>${x.data.note}</q>` : '', href: `#/client/${id}/checkins` })),
    ...docs(c, 'clip').map(x => ({ at: x.data.date, icn: 'film', text: `Sent a video of ${x.data.exercise}`, more: x.data.note ? html`<q>${x.data.note}</q>` : '', href: `#/client/${id}/form/${x.id}` })),
    ...docs(c, 'photo-added').map(x => ({ at: x.data.date, icn: 'you', text: `Added their ${x.id} photo`, href: `#/client/${id}/body` })),
    ...pastPrograms(c.docs).map((p, i) => ({ at: p.ended, icn: 'check', text: `Finished ${p.name}`, sub: `${pct(completion(p, docs(c, 'log')).share)} of sessions done`, href: `#/client/${id}/program/${i}` })),
  ].filter(x => x.at && x.at <= today()).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12);
  if (!items.length) return empty('Nothing yet', `${firstName(c.user.name)}’s workouts and check-ins show up here.`);
  return html`<ol class="card feed">${items.map(x => { const inner = html`${icon(x.icn, 'lead')}<span><b>${x.text}</b>${x.sub ? html`<span>${x.sub}</span>` : ''}${x.more || ''}</span><time>${ago(x.at)}</time>`; return html`<li>${x.log ? html`<button data-do="openLog" data-id="${id}" data-log="${x.log}">${inner}</button>` : html`<a href="${x.href}">${inner}</a>`}</li>`; })}</ol>`;
}
const ABOUT = [['goal', 'Goal', '100 kg down to 85 kg'], ['age', 'Age', '24'], ['height', 'Height', '182 cm'], ['startWeight', 'Starting weight (kg)', '100'], ['goalWeight', 'Goal weight (kg)', '85'], ['city', 'Lives in', 'Brisbane'], ['job', 'Work', 'Tradie, early starts'], ['days', 'Training days', '5 a week'], ['gym', 'Gym and equipment', 'Full gym'], ['injuries', 'Injuries', 'None'], ['avoid', 'Won’t eat', 'Beef mince'], ['likes', 'Loves', 'Chocolate'], ['phone', 'Phone', '']];
function aboutCard(c) {
  const p = doc(c, 'profile') || {}, rows = ABOUT.filter(([k]) => p[k] && k !== 'goal');
  return rows.length ? html`<dl class="card pad about">${rows.map(([k, l]) => html`<div><dt>${l.replace(' (kg)', '')}</dt><dd>${p[k]}${/kg/.test(l) ? ' kg' : ''}</dd></div>`)}</dl>` : html`<div class="card pad"><p class="muted">Nothing here yet. Add their age, height, job, injuries and the food they won’t eat, so it’s in front of you when you write their plan.</p></div>`;
}
function photoBlock(c) {
  const missing = photosNeeded(c.docs), off = doc(c, 'profile')?.noPhotos, id = c.user.id;
  queueMicrotask(() => { document.querySelectorAll('[data-photo] .pose').forEach(p => { p.innerHTML = silhouette(p.parentElement.dataset.photo); }); loadPhotos('/photo/' + id, c.docs); });
  return html`<section><div class="sec-head"><h2>Starting photos</h2>${off ? '' : html`<span>${3 - missing.length} of 3</span>`}</div>${off ? html`<div class="card pad row-between"><p>Not needed for ${firstName(c.user.name)}.</p><button class="btn btn--small btn--line" data-do="needPhotos" data-id="${id}" data-v="">Ask for them</button></div>` : html`<div class="shots shots--sm">${PHOTOS.map(v => html`<div class="shot" data-photo="${v}"><span class="pose"></span><span class="shot-label">${missing.includes(v) ? 'No ' + v + ' yet' : v[0].toUpperCase() + v.slice(1)}</span></div>`)}</div>
    ${missing.length ? html`<p class="muted small">${firstName(c.user.name)} sees a reminder until all three are in. <button class="linkbtn" data-do="needPhotos" data-id="${id}" data-v="1">Not needed for this client</button></p>` : ''}`}</section>`;
}

/* ---------- Program ---------- */
const setWord = (s, bare) => { const n = setAmount(s); return bare || !s.kg ? n : `${Math.round(s.kg * 100) / 100}${n === 'Done' ? ' kg' : ` x ${n}`}`; };
/** What they lifted for one exercise in one workout, as it would sit in a week column of the sheet. */
function lifted(log, ex) {
  const e = log && (log.data.exercises.find(x => x.id === ex.id) || log.data.exercises.find(x => norm(x.name) === norm(ex.name))), sets = e?.sets.filter(s => s.done) || [];
  if (!sets.length) return null;
  const top = Math.max(0, ...sets.map(s => s.kg || 0));
  return { top, score: top || Math.max(...sets.map(s => s.secs || s.reps || 0)), sets };
}
let openPhase = {};
function program(c, f, which) {
  const id = c.user.id, past = pastPrograms(c.docs), now = currentProgram(c.docs), next = upNext(c.docs), logs = docs(c, 'log'), old = which !== '' && past[+which], p = old || (which === 'next' && next) || now;
  if (!p) return html`${empty('No program yet', 'Load one of your saved programs, paste one from Google Sheets, or build it here.')}<a class="btn wide-sm" href="#/program/${id}">Add a program</a>`;
  const list = [now && ['', now.name, `Now, week ${clampWeek(now, weekNumber(now))} of ${lastWeek(now)}`], next && ['next', next.name, `Starts ${nice(next.start)}`], ...past.filter(x => x !== now).map(x => [String(past.indexOf(x)), x.name, `${nice(x.start)} to ${nice(x.ended, { day: 'numeric', month: 'short', year: 'numeric' })}`])].filter(Boolean);
  const d = completion(p, logs), end = p.ended || addDays(monday(p.start), lastWeek(p) * 7 - 1), gain = strengthGain(logs.filter(l => logDate(l) <= end), p.start), key = `${id}:${p.start}`, started = weekNumber(p) >= 1;
  const parts = blocks(p), wk = old ? 1 : clampWeek(p, weekNumber(p)), at = openPhase[key], cur = at != null && parts[at] ? at : Math.max(0, parts.findIndex(x => wk >= x.from && wk <= x.to)), ph = parts[cur] || parts[0], grid = programGrid(p, logs).filter(w => w.week >= ph.from && w.week <= ph.to), mine = p === doc(c, 'program');
  return html`${list.length > 1 ? html`<nav class="progs" aria-label="Programs">${list.map(([k, n, s]) => html`<a href="#/client/${id}/program${k ? '/' + k : ''}" ${(old ? String(past.indexOf(p)) : p === next && p !== now ? 'next' : '') === k ? 'aria-current=page' : ''}><b>${n}</b><small>${s}</small></a>`)}</nav>` : ''}
    <section class="prog-head"><div><h2>${p.name}</h2><p>${old ? `${nice(p.start)} to ${nice(p.ended, { day: 'numeric', month: 'short', year: 'numeric' })}` : started ? `Week ${d.week} of ${d.weeks}, started ${nice(p.start)}` : `Starts ${nice(p.start, { weekday: 'long', day: 'numeric', month: 'long' })}`}${old ? '' : `. Trains ${daysText(trainDays(phaseFor(p, clampWeek(p, weekNumber(p))).days.length, myDays(c.docs)))}`}</p></div>
      ${d.share != null ? html`<dl><div><dt>Sessions done</dt><dd>${d.done}<small> of ${d.due}</small></dd></div><div><dt>Completion</dt><dd>${pct(d.share)}</dd></div>${gain != null ? html`<div><dt>Strength</dt><dd>${signed(gain, 0) || 0}%</dd></div>` : ''}</dl>` : ''}
      ${old ? html`<button class="btn btn--small" data-do="reuseProgram" data-id="${id}" data-i="${which}">Load it again</button>` : html`<button class="btn btn--small btn--glass" data-do="nextProgram" data-id="${id}">Start a different program</button>`}</section>
    ${p.notes?.length ? html`<ul class="tips">${p.notes.map(n => html`<li>${n}</li>`)}</ul>` : ''}
    ${blockStrip(c, p, parts, cur, key, wk, mine && !old)}
    ${Array.from({ length: Math.max(...grid.map(w => w.days.length)) }, (_, di) => dayTable(c, grid, di))}`;
}
/** Every block of the program in order, with what he can do to the one he's on. */
function blockStrip(c, p, parts, cur, key, wk, mine) {
  const id = c.user.id, live = !p.ended && weekNumber(p) >= 1 && weekNumber(p) <= lastWeek(p), day = w => addDays(monday(p.start), (w - 1) * 7), state = x => p.ended || (live || weekNumber(p) > lastWeek(p)) && x.to < weekNumber(p) ? 'Done' : live && x.from <= wk ? 'Now' : 'Coming up', x = parts[cur], now = state(x), title = b => b.name && !/^weeks?\s*\d/i.test(b.name) ? b.name : weeksText(b.from, b.to);
  return html`<nav class="blockstrip" aria-label="Blocks">${parts.map((b, i) => html`<button data-do="pickBlock" data-key="${key}" data-k="${i}" id="blk-${i}" aria-pressed="${String(i === cur)}"><em class="${state(b) === 'Now' ? 'is-now' : ''}">${state(b)}</em><b>${title(b)}</b><small>${weeksText(b.from, b.to)}, ${nice(day(b.from))} to ${nice(addDays(day(b.to), 6))}</small></button>`)}${mine ? html`<a class="addblock" href="#/program/${id}/add">${icon('plus')} Add a block</a>` : ''}</nav>
    ${mine ? html`<div class="prog-btns"><button class="btn btn--small" data-do="editProgram" data-id="${id}" data-w="${now === 'Now' ? wk : x.from}">${icon('edit')} Edit this block</button>${now !== 'Done' ? html`<a class="btn btn--small btn--line" href="#/program/${id}/swap/${x.from}">Swap it for another</a>${(now === 'Now' && logsIn(c, x) ? wk < x.to : parts.length > 1) ? html`<button class="btn btn--small btn--line" data-do="askDropBlock" data-id="${id}" data-w="${x.from}">${now === 'Now' && logsIn(c, x) ? 'End it after this week' : 'Remove it'}</button>` : ''}` : ''}</div>` : ''}`;
}
export const showBlock = (c, p, week) => { openPhase[`${c.user.id}:${p.start}`] = blocks(p).findIndex(b => week >= b.from && week <= b.to); };
/** Has the client logged anything in these weeks? */
export const logsIn = (c, block) => { const ids = new Set(block.phases.flatMap(ph => ph.days.map(d => d.id))); return docs(c, 'log').some(l => ids.has(l.data.dayId)); };
/** One day, with its weeks side by side. When anything changes from week to week, each week shows its own sets and target. */
function dayTable(c, grid, di) {
  const cells = grid.map(w => ({ ...w, ...w.days[di] })), day = (cells.find(w => w.state === 'now' && w.day) || cells.find(w => w.day)).day, routine = (name, text) => text ? html`<p><b>${name}:</b> ${text.split('\n').join(' · ')}</p>` : '';
  // One row per exercise. A week he changed on its own can have one the others don't.
  const rows = [], turn = list => { const seen = {}; return list.map(e => { const k = norm(e.name); seen[k] = (seen[k] || 0) + 1; return `${k}#${seen[k]}`; }); };
  for (const d of [day, ...cells.map(w => w.day).filter(Boolean)]) { let at = -1; turn(exercisesOf(d)).forEach((k, i) => { const had = rows.findIndex(r => r.k === k); if (had >= 0) at = had; else rows.splice(++at, 0, { k, e: d.exercises[i] }); }); }
  const keys = cells.map(w => w.day ? turn(exercisesOf(w.day)) : []), weekly = k => cells.map((w, j) => w.day?.exercises[keys[j].indexOf(k)]), changes = rows.some(({ k }) => { const p = weekly(k); return p.some(x => !x || x.sets !== p[0]?.sets || x.load !== p[0]?.load); });
  return html`<section class="card sheetlike"><header><h3>Session ${di + 1}: ${day.name}</h3>${routine('Warm-up', day.warmup)}${routine('Cool-down', day.cooldown)}</header><div class="scroll"><table><thead><tr><th scope="col">Exercise</th><th scope="col">Video</th>${changes ? '' : html`<th scope="col">Sets x reps</th><th scope="col">Target</th>`}${cells.map(w => html`<th scope="col" class="${w.state === 'now' ? 'is-now' : ''}">Wk ${w.week}${w.log ? html`<button class="linkbtn" data-do="openLog" data-id="${c.user.id}" data-log="${w.log.id}">${nice(logDate(w.log))}</button>` : html`<small>${w.state === 'past' ? 'Missed' : w.state === 'now' ? 'This week' : ''}</small>`}</th>`)}<th scope="col">Change</th></tr></thead>
    <tbody>${rows.map(({ k, e }) => { const plans = weekly(k), got = cells.map((w, j) => plans[j] && lifted(w.log, plans[j])), has = got.filter(Boolean), diff = has.length > 1 ? has.at(-1).score - has[0].score : null, unit = has.some(x => x.top) ? ' kg' : has[0]?.sets[0].secs ? ' s' : ` ${has[0]?.sets[0].unit || 'reps'}`;
      return html`<tr><th scope="row"><a href="#/client/${c.user.id}/strength/${norm(e.name)}">${e.tag ? html`<i>${e.tag}</i>` : ''}<span>${e.name}</span></a>${e.note ? html`<small>${e.note}</small>` : ''}</th><td>${watchButton(e)}</td>${changes ? '' : html`<td>${e.sets}</td><td>${e.load || '–'}</td>`}
        ${got.map((x, i) => { const before = got.slice(0, i).filter(Boolean).at(-1), up = x && before && x.score > before.score, same = x && new Set(x.sets.map(s => s.kg)).size === 1; return html`<td class="wkcell ${cells[i].state === 'now' ? 'is-now' : ''}">${!plans[i] ? html`<small>Not this week</small>` : changes ? html`<small class="planned"><b>${plans[i].sets}</b>${plans[i].load ? html`<span>${plans[i].load}</span>` : ''}</small>` : ''}${x ? html`<b>${x.top ? `${Math.round(x.top * 100) / 100} kg` : setWord(x.sets[0])}${up ? html`<em title="Up on the time before">${icon('up')}</em>` : ''}</b><small>${x.top ? (same ? x.sets.map(s => setWord(s, true)).join(', ') : x.sets.map(s => setWord(s)).join(', ')) : x.sets.slice(1).map(s => setWord(s)).join(', ')}</small>` : plans[i] && cells[i].log ? html`<small>Skipped</small>` : ''}</td>`; })}
        <td class="diff ${diff > 0 ? 'is-up' : ''}">${diff == null ? '–' : diff === 0 ? 'Same' : `${diff > 0 ? '+' : '−'}${Math.round(Math.abs(diff) * 100) / 100}${unit}`}</td></tr>`; })}</tbody></table></div></section>`;
}

/* ---------- Strength ---------- */
let sortBy = 'recent', measure = 'top';
const MEASURES = { top: ['Heaviest set', 'kg'], max: ['Estimated max', 'kg'], total: ['Total lifted', 'kg'], secs: ['Longest set', 'sec'], reps: ['Most reps', 'reps'] };
function strength(c, f, key) {
  const all = exerciseHistory(docs(c, 'log')), id = c.user.id;
  if (!all.length) return empty('No lifts logged yet', `Every weight ${firstName(c.user.name)} logs shows up here, set by set.`);
  const order = { recent: (a, b) => b.date.localeCompare(a.date), gain: (a, b) => (b.first ? b.gain / b.first : 0) - (a.first ? a.gain / a.first : 0), name: (a, b) => a.name.localeCompare(b.name) };
  const list = [...all].sort(order[sortBy]), x = all.find(e => e.key === key) || [...all].filter(e => e.kind === 'kg').sort((a, b) => b.sessions.length * b.last - a.sessions.length * a.last)[0] || list[0], keys = x.kind === 'kg' ? ['top', 'max', 'total'] : [x.kind], m = keys.includes(measure) ? measure : keys[0], label = MEASURES[m][0], unit = m === 'reps' && x.unit || MEASURES[m][1];
  const pts = x.sessions.filter(s => s[m] > 0).map(s => ({ date: s.date, v: s[m] })), best = pts.reduce((a, p) => p.v > (a?.v || 0) ? p : a, null), gain = pts.length > 1 ? pts.at(-1).v - pts[0].v : 0, show = v => `${thousands(v) === String(Math.round(v)) ? Math.round(v * 10) / 10 : thousands(v)} ${unit}`;
  const heavy = Math.max(...x.sessions.map(s => s.top));
  return html`<div class="lift-cols"><section class="lift-list"><div class="sec-head"><h2>${all.length} lifts</h2></div>${seg([['recent', 'Recent'], ['gain', 'Most gained'], ['name', 'A to Z']], sortBy, 'sortLifts')}<ul class="card list">${list.map(e => html`<li><a class="linkrow ${e === x ? 'is-on' : ''}" href="#/client/${id}/strength/${e.key}" ${e === x ? 'aria-current=true' : ''}><span><b>${e.name}</b><span>${e.kind === 'kg' ? kg(e.last) : e.last ? `${e.last} ${e.kind === 'secs' ? 'sec' : e.unit || 'reps'}` : setWord(e.sessions.at(-1).sets[0])}${e.gain ? html`<em class="${e.gain > 0 ? 'gain' : ''}"> ${e.gain > 0 ? '+' : '−'}${Math.round(Math.abs(e.gain) * 100) / 100}</em>` : ''}</span></span>${spark(e.sessions.map(s => ({ v: s[{ kg: 'top', secs: 'secs', reps: 'reps' }[e.kind]] })))}</a></li>`)}</ul></section>
    <section class="lift-main"><div class="card pad"><div class="row-between wrap"><h2>${x.name}</h2>${watchButton({ name: x.name, demo: demoOf(c, x.key) })}</div>
      ${keys.length > 1 ? seg(keys.map(k => [k, MEASURES[k][0]]), m, 'pickMeasure') : ''}
      <dl class="stats lift-stats"><div><dt>First time</dt><dd>${pts[0] ? show(pts[0].v) : '–'}</dd></div><div><dt>Last time</dt><dd>${pts.length ? show(pts.at(-1).v) : '–'}</dd></div><div><dt>Best</dt><dd>${best ? show(best.v) : '–'}</dd></div><div><dt>Change</dt><dd class="${gain > 0 ? 'gain' : ''}">${gain ? `${gain > 0 ? '+' : '−'}${show(Math.abs(gain))}` : '–'}</dd></div></dl>
      ${lineChart(pts, { wide: true, label: `${x.name}, ${label.toLowerCase()}`, fmt: (v, axis) => axis ? thousands(v) : show(v) })}<p class="muted small">${{ top: 'The heaviest weight used in each workout.', max: 'The most they could likely lift once, worked out from their best set.', total: 'Weight times reps, added up for each workout.', secs: 'The longest set in each workout.', reps: 'The most reps in one set in each workout.' }[m]}</p></div>
      <div class="card scroll"><table class="tbl">${th('Date', 'Workout', 'Planned', 'What they lifted', ...(x.kind === 'kg' ? ['Heaviest', 'Est. max', 'Total'] : ['Best']))}<tbody>${[...x.sessions].reverse().map(s => html`<tr><th scope="row"><button class="linkbtn" data-do="openLog" data-id="${id}" data-log="${s.id}">${nice(s.date)}</button></th><td>${s.workout}${s.week ? html`<small>Week ${s.week}</small>` : ''}</td><td>${s.scheme}</td><td class="nums">${s.sets.map(q => html`<span>${setWord(q)}</span>`)}</td>${x.kind === 'kg' ? html`<td><b>${s.top ? kg(s.top) : '–'}</b>${s.top && s.top === heavy ? html`<em class="best">Best</em>` : ''}</td><td>${s.max ? Math.round(s.max) + ' kg' : '–'}</td><td>${s.total ? thousands(s.total) + ' kg' : '–'}</td>` : html`<td><b>${s[x.kind] ? `${s[x.kind]} ${unit}` : setWord(s.sets[0])}</b></td>`}</tr>`)}</tbody></table></div></section></div>`;
}
const demoOf = (c, key) => [currentProgram(c.docs), ...pastPrograms(c.docs)].filter(Boolean).flatMap(p => p.phases.flatMap(x => x.days.flatMap(d => d.exercises))).find(e => norm(e.name) === key)?.demo || '';

/* ---------- Workouts ---------- */
let howMany = 20;
function workouts(c) {
  const logs = doneLogs(docs(c, 'log')), best = newBests(docs(c, 'log')), id = c.user.id;
  if (!logs.length) return empty('No workouts yet', `Finished workouts from ${firstName(c.user.name)} land here.`);
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(monday(today()), -7 * (11 - i))).map(w => ({ w, list: logs.filter(l => logDate(l) >= w && logDate(l) <= addDays(w, 6)) })), top = Math.max(1, ...weeks.map(x => Math.max(x.list.length, x.list[0]?.data.planned || 0)));
  const month = logs.filter(l => diffDays(logDate(l), today()) < 28);
  return html`<dl class="tiles">${tile('All workouts', logs.length, `Since ${nice(logDate(logs.at(-1)), { day: 'numeric', month: 'short', year: 'numeric' })}`)}${tile('Last 4 weeks', month.length, `${(month.length / 4).toFixed(1)} a week`)}${tile('Lifted, last 4 weeks', (kgs => kgs < 10000 ? html`${thousands(kgs)}<small> kg</small>` : html`${thousands(kgs / 1000)}<small> tonnes</small>`)(sum(month.map(l => volume(l.data)))))}${tile('New bests, last 4 weeks', sum(month.map(l => (best.get(l.id) || []).length)))}</dl>
    <section><div class="sec-head"><h2>Sessions by week</h2></div><div class="card pad bars" role="img" aria-label="${weeks.map(x => `Week of ${nice(x.w)}: ${x.list.length}`).join(', ')}">${weeks.map(x => html`<div title="Week of ${nice(x.w)}: ${x.list.length} ${x.list.length === 1 ? 'session' : 'sessions'}"><b>${x.list.length || ''}</b><i style="height:${Math.round(x.list.length / top * 96)}px"></i><small>${nice(x.w)}</small></div>`)}</div></section>
    <section><div class="sec-head"><h2>Every workout</h2><span>Tap one to see each set and reply</span></div><div class="card scroll"><table class="tbl tbl--click">${th('Date', 'Workout', 'Time', 'Sets', 'Lifted', 'Effort', 'New bests', 'Note')}<tbody>${logs.slice(0, howMany).map(l => { const s = setsDone(l.data), b = best.get(l.id) || [], r = doc(c, 'reply', 'log:' + l.id); return html`<tr data-do="openLog" data-id="${id}" data-log="${l.id}"><th scope="row"><button class="linkbtn" data-do="openLog" data-id="${id}" data-log="${l.id}">${nice(logDate(l), { weekday: 'short', day: 'numeric', month: 'short' })}</button></th><td><b>${l.data.name}</b>${l.data.week ? html`<small>Week ${l.data.week}</small>` : ''}</td><td>${l.data.minutes} min</td><td>${s.done} of ${s.total}</td><td>${volume(l.data) ? thousands(volume(l.data)) + ' kg' : '–'}</td><td>${l.data.feel ? FEEL[l.data.feel - 1] : '–'}</td><td>${b.length ? html`<em class="best">${icon('up')} ${b.length}</em>` : '–'}</td><td class="note">${l.data.note || ''}${r ? html`<small>You replied</small>` : ''}</td></tr>`; })}</tbody></table></div>
    ${logs.length > howMany ? html`<button class="btn btn--line" data-do="moreWorkouts">Show more</button>` : ''}</section>`;
}

/* ---------- Food ---------- */
let foodTab = 'eaten', foodWeek = 0;
function food(c, f) {
  const d = f.diet, id = c.user.id;
  if (!d) return html`${empty('No meal plan yet', 'Load your starter plan, paste one from Google Sheets, or copy another client’s.')}<a class="btn wide-sm" href="#/diet/${id}">Add a meal plan</a>${guide(c)}`;
  const gaps = d.meals.filter(m => recipeGaps(m).length);
  const views = { eaten: () => eatenTable(c, d), week: () => weekTable(d), recipes: () => html`${gaps.length ? html`<div class="notice notice--gold">${icon('note')}<span><b>${gaps.length} ${gaps.length === 1 ? 'recipe needs' : 'recipes need'} a look</b>${gaps.map(m => m.name).join(', ')}. Open the meal plan to see what’s missing.</span></div>` : ''}<div class="recipe-cols">${recipesView(d)}</div>`, shopping: () => html`<div class="shop-cols">${shoppingView(d)}</div>` };
  return html`<section class="prog-head"><div><h2>${d.name || 'Meal plan'}</h2><p>${cookFor(c.docs) ? `Cooks ${cookFor(c.docs)[0].toLowerCase()}${cookFor(c.docs).slice(1)}. ` : ''}${d.meals.length} meals, ${shoppingList(d).groups.flatMap(g => g.items).length} things on the weekly shop${cost(shoppingList(d).groups.flatMap(g => g.items)) ? `, about $${cost(shoppingList(d).groups.flatMap(g => g.items)).toFixed(0)} a week` : ''}</p></div>
      <dl>${[['Calories', d.targets.kcal, ''], ['Protein', d.targets.p, ' g'], ['Carbs', d.targets.c, ' g'], ['Fat', d.targets.f, ' g']].filter(x => x[1]).map(([l, v, u]) => html`<div><dt>${l}</dt><dd>${Number(v).toLocaleString('en-GB')}<small>${u}</small></dd></div>`)}</dl><a class="btn btn--small" href="#/diet/${id}">${icon('edit')} Edit</a></section>
    ${seg([['eaten', 'What they’ve eaten'], ['week', 'Meal plan'], ['recipes', 'Recipes'], ['shopping', 'Shopping list']], foodTab, 'foodTab')}${views[foodTab]()}${foodTab === 'eaten' ? guide(c) : ''}`;
}
function eatenTable(c, d) {
  const from = addDays(monday(today()), foodWeek * 7), days = weekOf(from).filter(x => x <= today()), first = docs(c, 'day').map(x => x.id).sort()[0] || today();
  const seen = days.filter(x => doc(c, 'day', x)), avg = k => seen.length ? sum(seen.map(x => eaten(d, x, doc(c, 'day', x))[k])) / seen.length : 0;
  const extra = days.some(x => doc(c, 'day', x)?.extras?.length);
  return html`<section><div class="sec-head"><h2>${foodWeek === 0 ? 'This week' : `Week of ${nice(from)}`}</h2><div class="pager"><button class="iconbtn" data-do="foodWeek" data-n="-1" aria-label="Week before" ${from <= first ? 'disabled' : ''}>${icon('left')}</button><button class="iconbtn" data-do="foodWeek" data-n="1" aria-label="Week after" ${foodWeek === 0 ? 'disabled' : ''}>${icon('right')}</button></div></div>
    <div class="card scroll"><table class="tbl eaten">${th('Day', 'Calories', 'Protein', ...d.slots, ...(extra ? ['Anything else'] : []))}<tbody>${days.reverse().map(x => { const dd = doc(c, 'day', x), t = eaten(d, x, dd), n = planFor(d, x, dd); return html`<tr><th scope="row">${dayName(x)}<small>${nice(x)}</small></th><td><b>${t.kcal ? thousands(t.kcal) : '–'}</b><small>of ${thousands(d.targets.kcal || 0)}</small></td><td><b>${t.p ? Math.round(t.p) + ' g' : '–'}</b><small>of ${d.targets.p || '–'} g</small></td>${n.map(m => html`<td class="${m.done ? 'ate' : 'not'}">${m.done ? icon('check') : ''}<span>${m.meal.name}${m.swapped ? html`<small>Swapped</small>` : ''}</span></td>`)}${extra ? html`<td>${(dd?.extras || []).map(e => html`<span>${e.name}<small>${e.kcal} kcal</small></span>`)}</td>` : ''}</tr>`; })}</tbody></table></div>
    <p class="muted small">Meals with a tick were eaten. Faded ones were planned but not ticked off.${seen.length ? ` Average this week: ${thousands(avg('kcal'))} kcal and ${Math.round(avg('p'))} g protein a day.` : ''}</p></section>`;
}

/* ---------- Body ---------- */
function body(c) {
  const w = weights(c.docs), start = [w[0]?.date, docs(c, 'day').map(d => d.id).sort()[0]].filter(Boolean).sort()[0], n = start ? Math.min(26, Math.floor(diffDays(monday(start), monday(today())) / 7) + 1) : 0;
  const weeks = Array.from({ length: n }, (_, i) => weekOf(addDays(monday(today()), -7 * i))).map(days => { const mean = l => l.length ? sum(l) / l.length : null, ds = days.map(d => doc(c, 'day', d)).filter(Boolean); return { from: days[0], weight: mean(w.filter(p => days.includes(p.date)).map(p => p.v)), n: w.filter(p => days.includes(p.date)).length, sleep: mean(ds.map(d => d.sleep).filter(v => v != null)), water: mean(ds.map(d => d.water).filter(v => v != null)) }; });
  return html`<div class="cols cols--main"><div><section><div class="sec-head"><h2>Body weight</h2></div>${weightPanel(c.docs, 'kg', true)}</section>
    ${weeks.length ? html`<section><div class="sec-head"><h2>Week by week</h2></div><div class="card scroll"><table class="tbl">${th('Week of', 'Average weight', 'Change', 'Weigh-ins', 'Sleep a night', 'Water a day')}<tbody>${weeks.map((x, i) => { const before = weeks.slice(i + 1).find(y => y.weight != null)?.weight; return html`<tr><th scope="row">${nice(x.from)}</th><td><b>${x.weight ? x.weight.toFixed(1) + ' kg' : '–'}</b></td><td>${x.weight && before ? `${signed(x.weight - before)} kg` : '–'}</td><td>${x.n || '–'}</td><td>${x.sleep ? x.sleep.toFixed(1) + ' h' : '–'}</td><td>${x.water ? x.water.toFixed(1) + ' L' : '–'}</td></tr>`; })}</tbody></table></div></section>` : ''}</div><div>${photoBlock(c)}</div></div>`;
}

/* ---------- Check-ins ---------- */
function checkins(c) {
  const l = docs(c, 'checkin').sort((a, b) => b.id.localeCompare(a.id)), keys = Object.entries(SCALE);
  if (!l.length) return empty('No check-ins yet', planOf(c)?.can.checkin === false ? 'Weekly check-ins aren’t in this plan.' : `${firstName(c.user.name)} gets a prompt every Sunday.`);
  return html`<div class="cols"><div class="stack">${l.map(x => checkinCard(c, x))}</div><div><section><div class="sec-head"><h2>Trends</h2></div><div class="card scroll"><table class="tbl tbl--tight">${th('Week', 'Weight', ...keys.map(([, [n]]) => n))}<tbody>${l.map(x => html`<tr><th scope="row">${nice(x.id)}</th><td>${x.data.weight ? x.data.weight.toFixed(1) : '–'}</td>${keys.map(([k, [, words]]) => html`<td title="${x.data[k] ? words[x.data[k] - 1] : ''}">${x.data[k] ? html`<span class="lvl lvl--${['hunger', 'stress'].includes(k) ? 6 - x.data[k] : x.data[k]}">${x.data[k]}</span>` : '–'}</td>`)}</tr>`)}</tbody></table></div><p class="muted small">Scored 1 to 5. Darker gold is better, so low stress and low hunger show dark.</p></section></div></div>`;
}

/* ---------- Membership ---------- */
function membership(c) {
  const m = doc(c, 'membership') || { plan: 'performance', currency: 'AUD', status: 'active', start: today() }, saved = !!doc(c, 'membership'), f = membershipFacts(m), id = c.user.id, why = lockReason(m, today()), asks = docs(c, 'ask').filter(a => saved && !f.p.can[a.id]);
  const opt = (v, l, cur) => html`<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`;
  return html`<div class="cols"><form class="card pad stack" data-submit="saveMembership" data-id="${id}"><h3>Membership</h3>
      <label>Plan<select name="plan">${Object.entries(PLANS).map(([k, v]) => opt(k, v.name, m.plan))}</select><small>Decides what opens in their app. Change what each plan gets in <a href="#/settings">Settings</a>.</small></label>
      <div class="two"><label>Currency<select name="currency">${Object.keys(CURRENCY).map(x => opt(x, x, m.currency))}</select></label><label>Started<input type="date" name="start" value="${m.start}" required></label></div>
      ${m.stripe ? html`<div class="notice">${icon('check')}<span><b>Payment status comes from Stripe</b>${f.label}${m.next ? `, next payment ${nice(m.next)}` : ''}. It updates by itself.</span></div><input type="hidden" name="status" value="${m.status}"><input type="hidden" name="ends" value="${m.ends || ''}">`
      : html`<div class="two"><label>Payment<select name="status">${[['active', 'Paid up'], ['due', 'Not paid'], ['paused', 'Paused'], ['ending', 'Ending'], ['ended', 'Ended']].map(([k, l]) => opt(k, l, m.status))}</select></label><label>Ends (if ending)<input type="date" name="ends" value="${m.ends || ''}"></label></div><p class="muted small">Set by hand until Stripe is linked, or if they pay you another way.</p>`}
      <label>App access<select name="access">${opt('', 'Automatic: locks if a payment is missed', m.access || '')}${opt('open', 'Keep open, whatever happens with payment', m.access)}${opt('locked', 'Locked', m.access)}</select></label>
      <label>Email they pay with, if it’s different<input name="payEmail" type="email" autocapitalize="none" value="${m.payEmail || ''}" placeholder="${c.user.email}"></label>
      <label>Founding discount<select name="founding">${[['0', 'None'], ['20', '20% off (FOUNDING20)'], ['40', '40% off for 3 months (FOUNDING40)']].map(([k, l]) => opt(k, l, String(foundingOff(m))))}</select></label>
      <button class="btn">Save</button></form>
    <div class="stack">${asks.length ? html`<div class="card pad"><h3>They asked about</h3><ul class="ticks">${asks.map(a => html`<li>${icon('up')}<span>${{ train: 'Training', eat: 'Food and recipes', habits: 'Habits', checkin: 'Weekly check-ins', notes: 'Replies to workout notes', whatsapp: 'WhatsApp', call: 'A weekly video call' }[a.id] || a.id}, ${ago(a.data.date).toLowerCase()}</span></li>`)}</ul><button class="linkbtn" data-do="askDone" data-id="${id}">Dealt with it</button></div>` : ''}
      ${saved ? html`<div class="card pad"><h3>Right now</h3><p>${f.p.name}, ${money(f.price, f.cur)} a month${f.then ? ` ${f.then}` : ''}.</p><p class="muted">${why ? { payment: 'Locked out until the payment goes through.', ended: 'Locked out, their plan has ended.', coach: 'Locked by you.' }[why] : 'Has full access to their plan.'} ${f.inMin ? `Month ${f.month} of the 3-month minimum, which ends ${nice(f.minEnd)}.` : `Past the minimum, month ${f.month}.`}</p><h4>What they can use</h4><ul class="ticks">${f.p.includes.map(x => html`<li>${icon('check')}${x}</li>`)}</ul></div>` : ''}
      <div class="card pad"><h3>Login</h3><p class="muted">${c.user.email}</p><button class="btn btn--line wide mt" data-do="invite" data-id="${id}">${c.user.status === 'invited' ? 'Get their invite link' : 'Get a new password link'}</button></div>
      <div class="card pad"><h3>When they finish</h3>${c.user.status === 'archived' ? html`<p class="muted">Archived. They can’t sign in.</p><div class="stack mt"><button class="btn btn--line" data-do="archive" data-id="${id}" data-to="active">Bring them back</button><button class="btn btn--danger" data-do="askDelete" data-id="${id}">Delete everything</button></div>` : html`<p class="muted">Archiving signs them out and keeps their history.</p><button class="btn btn--line wide mt" data-do="archive" data-id="${id}" data-to="archived">Archive ${firstName(c.user.name)}</button>`}</div></div></div>`;
}

/* ---------- actions ---------- */
on({
  pickBlock(el) { openPhase[el.dataset.key] = +el.dataset.k; render(); },
  sortLifts(el) { sortBy = el.dataset.k; render(); },
  pickMeasure(el) { measure = el.dataset.k; render(); },
  moreWorkouts() { howMany += 40; render(); },
  foodTab(el) { foodTab = el.dataset.k; render(); },
  foodWeek(el) { foodWeek = Math.min(0, foodWeek + +el.dataset.n); render(); },
  openLog(el, ev) {
    ev?.stopPropagation();
    const c = find(el.dataset.id), l = docs(c, 'log').find(x => x.id === el.dataset.log), r = doc(c, 'reply', 'log:' + l.id), s = setsDone(l.data), b = newBests(docs(c, 'log')).get(l.id) || [];
    sheet(l.data.name, html`<p class="muted">${c.user.name}, ${nice(logDate(l), { weekday: 'long', day: 'numeric', month: 'long' })}.${l.data.feel ? ` Felt ${FEEL[l.data.feel - 1].toLowerCase()}.` : ''}</p>
      <dl class="stats stats--card"><div><dt>Time</dt><dd>${l.data.minutes}<small> min</small></dd></div><div><dt>Sets</dt><dd>${s.done}<small> of ${s.total}</small></dd></div>${volume(l.data) ? html`<div><dt>Lifted</dt><dd>${thousands(volume(l.data))}<small> kg</small></dd></div>` : ''}</dl>
      ${b.length ? html`<p class="best">${icon('up')} New best: ${b.join(', ')}</p>` : ''}${l.data.note ? quote(firstName(c.user.name), l.data.note) : ''}${logBody(l, 'kg')}<h3>Your reply</h3>${planOf(c)?.can.notes ? '' : html`<p class="muted small">Workout note replies aren’t in their plan, so they aren’t expecting one. You can still send it.</p>`}${replyBox(c, 'log:' + l.id, r?.text)}`, { wide: true });
  },
  editAbout(el) {
    const c = find(el.dataset.id), p = doc(c, 'profile') || {};
    sheet(`About ${firstName(c.user.name)}`, html`<form data-submit="saveAbout" data-id="${c.user.id}" class="stack"><div class="formgrid">${ABOUT.map(([k, l, ph]) => html`<label class="${k === 'goal' ? 'full' : ''}">${l}<input name="${k}" value="${p[k] ?? ''}" maxlength="200" placeholder="${ph}" autocomplete="off" ${/kg/.test(l) ? 'inputmode=decimal' : ''}></label>`)}</div><button class="btn">Save</button></form>`, { wide: true });
  },
  async saveAbout(f) {
    const c = find(f.dataset.id), change = Object.fromEntries(ABOUT.map(([k, l]) => { const v = f.elements[k].value.trim(); return [k, /kg/.test(l) ? num(v) : v]; }));
    await coachSave(c, 'profile', 'main', { ...doc(c, 'profile'), ...change }); closeSheet(); render(); toast('Saved');
  },
  async saveNote(el) { const c = find(el.dataset.id); await coachSave(c, 'private', 'main', { ...doc(c, 'private'), text: el.value }); toast('Note saved'); },
  async askDone(el) { const c = find(el.dataset.id); await coachSave(c, 'private', 'main', { ...doc(c, 'private'), askSeen: today() }); render(); toast('Done'); },
  async needPhotos(el) { const c = find(el.dataset.id); await coachSave(c, 'profile', 'main', { ...doc(c, 'profile'), noPhotos: !!el.dataset.v }); render(); },
  async saveMembership(f) {
    const c = find(f.dataset.id), e = f.elements, had = doc(c, 'membership') || {}, status = e.status.value;
    if (status === 'ending' && !e.ends.value) throw new Error('Add the date their plan ends.');
    await coachSave(c, 'membership', 'main', { ...had, plan: e.plan.value, currency: e.currency.value, start: e.start.value, status, ends: e.ends.value || null, founding: +e.founding.value, access: e.access.value, payEmail: e.payEmail.value.trim().toLowerCase() });
    render(); toast(lockReason(doc(c, 'membership'), today()) ? `Saved. ${firstName(c.user.name)} is locked out` : 'Saved');
  },
});
