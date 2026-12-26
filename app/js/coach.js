// Calum's side: who needs him today, replies, programs, videos, settings, and the program and meal plan editors.
// Each client's own page lives in profile.js.
import { S, call, coachSave, load, saveShared, setLocal } from './api.js';
import { FEATURES, PLANS, planWith } from './core.js';
import { cost, recipeGaps, shoppingList } from './food.js';
import { quote } from './client.js';
import { summary } from './pack.js';
import { cellsFromHtml, parseDiet, parseProgram, toText } from './parse.js';
import { profile } from './profile.js';
import { active, avatar, checkinCard, doc, docs, facts, find, flags, notesWaiting, pct, planOf, replyBox, setEditing, signed, statusPill, unanswered } from './roster.js';
import { STARTER_DIETS, STARTER_PROGRAMS } from './sample.js';
import { allDays, clampWeek, currentProgram, lastWeek, logDate, norm, parseSets, phaseFor, weekNumber, weeksText } from './training.js';
import { chain, closeSheet, confirmSheet, empty, go, on, render, seg, sheet, toast } from './ui.js';
import { $, addDays, ago, clone, diffDays, firstName, html, icon, monday, nice, num, sum, today, uid } from './util.js';
import { player, searchUrl, youtubeId } from './video.js';

export function coachTabs() {
  const n = sum(active().map(c => unanswered(c).length + notesWaiting(c).length));
  return [{ id: 'clients', label: 'Clients', icon: 'clients', match: ['client', 'program', 'diet'] }, { id: 'inbox', label: 'Replies', icon: 'inbox', badge: n || '' }, { id: 'programs', label: 'Programs', icon: 'book', match: ['template'] },
    { id: 'videos', label: 'Videos', icon: 'play' }, { id: 'settings', label: 'Settings', icon: 'gear' }];
}
/** On a computer every client is one click away in the sidebar, with a dot on anyone who needs him. */
export const coachSide = ([page, id]) => html`<div class="side"><p>Clients</p>${active().map(c => { const n = flags(c).filter(x => x.rank < 3).length; return html`<a href="#/client/${c.user.id}" ${['client', 'program', 'diet'].includes(page) && id === c.user.id ? 'aria-current=page' : ''}>${avatar(c)}<span>${c.user.name}</span>${n ? html`<i title="Needs you"></i>` : ''}</a>`; })}<button data-do="newClient">${icon('plus')} Add client</button></div>`;
export function coachScreen([page, a, b, d]) {
  if (page === 'client') return profile(a, b, d);
  if (page === 'inbox') return inbox();
  if (page === 'programs') return programs();
  if (page === 'videos') return videos();
  if (page === 'settings') return settings();
  if (page === 'program' || page === 'template') return programEditor(page, a);
  if (page === 'diet') return dietEditor(a);
  return clients();
}
const head = (title, sub = '', back = '', extra = '') => html`<header class="head">${back ? html`<a class="back" href="${back}">${icon('left')} Back</a>` : ''}<div class="head-row"><h1>${title}</h1>${extra}</div>${sub ? html`<p>${sub}</p>` : ''}</header>`;

/* ---------- Clients ---------- */
let search = '';
const setupLeft = () => [!S.shared.whatsapp && ['Add your WhatsApp number', 'Clients whose plan has WhatsApp get a button to message you'], !S.shared.billing && ['Add your Stripe billing page', 'So a client can update their card when a payment fails']].filter(Boolean);
function clients() {
  const list = active(), need = list.flatMap(flags).sort((a, b) => a.rank - b.rank), old = S.clients.filter(c => c.user.status === 'archived'), todo = S.demo ? [] : setupLeft();
  const byClient = [...new Map(need.map(n => [n.c.user.id, need.filter(x => x.c === n.c)])).values()];
  return html`${head('Clients', `${list.length} ${list.length === 1 ? 'person' : 'people'} on the books`, '', html`<button class="btn btn--small" data-do="newClient">${icon('plus')} Add client</button>`)}<div class="page page--wide">
    ${todo.length ? html`<section><div class="sec-head"><h2>Finish setting up</h2></div><ul class="card list">${todo.map(([t, x]) => html`<li><a class="linkrow" href="#/settings">${icon('edit', 'lead')}<span><b>${t}</b><span>${x}</span></span>${icon('right', 'go')}</a></li>`)}</ul></section>` : ''}
    ${!list.length ? empty('No clients yet', 'Add your first one. You’ll get an invite link to send them.') : html`
    <section><div class="sec-head"><h2>Needs you</h2><span>${byClient.length ? `${byClient.length} of ${list.length} clients` : ''}</span></div>${byClient.length ? html`<div class="needs">${byClient.map(ns => html`<article class="card need"><a class="need-who" href="#/client/${ns[0].c.user.id}">${avatar(ns[0].c)}<b>${ns[0].c.user.name}</b></a><ul>${ns.slice(0, 4).map(n => html`<li><a href="${n.href}">${icon(n.icn)}<span>${n.text}</span>${icon('right', 'go')}</a></li>`)}</ul></article>`)}</div>` : html`<div class="card pad">Nobody’s waiting on you. Go train.</div>`}</section>
    <section><div class="sec-head"><h2>Everyone</h2>${list.length > 5 ? html`<input id="find" type="search" class="find" data-input="findClient" value="${search}" placeholder="Find a client" aria-label="Find a client">` : ''}</div><div class="card roster" role="table" aria-label="Clients"><div class="rrow rhead" role="row">${['Client', 'This week', 'Program', 'Last 4 weeks', 'Strength, 4 weeks', 'Meals, 7 days', 'Weight', 'Last active'].map(x => html`<span role="columnheader">${x}</span>`)}</div>
      ${list.map(c => { const f = facts(c); return html`<a class="rrow" role="row" data-name="${c.user.name.toLowerCase()}" ${search && !c.user.name.toLowerCase().includes(search) ? 'hidden' : ''} href="#/client/${c.user.id}"><span role="cell" class="who">${avatar(c)}<span><b>${c.user.name}</b><small>${f.p?.name || 'No plan yet'}</small>${doc(c, 'membership')?.status === 'active' && c.user.status === 'active' ? '' : statusPill(c)}</span></span>
        <span role="cell" data-l="This week">${f.wk ? html`<b>${f.wk.done.length} of ${f.wk.planned.length}</b>${chain(f.wk.done.length, f.wk.planned.length, `${f.wk.done.length} of ${f.wk.planned.length} sessions`)}` : '–'}</span>
        <span role="cell" data-l="Program">${f.program ? html`<b>${f.over ? 'Finished' : weekNumber(f.program) < 1 ? `Starts ${nice(f.program.start)}` : `Week ${weekNumber(f.program)} of ${lastWeek(f.program)}`}</b><small>${f.program.name}</small>` : '–'}</span>
        <span role="cell" data-l="Last 4 weeks"><b>${f.four?.share != null ? pct(f.four.share) : '–'}</b>${f.four?.share != null ? html`<small>${f.four.done} of ${f.four.due} sessions</small>` : ''}</span><span role="cell" data-l="Strength"><b class="${f.strength > 0.5 ? 'gain' : ''}">${f.strength == null ? '–' : `${signed(f.strength)}%`}</b></span>
        <span role="cell" data-l="Meals"><b>${pct(f.food)}</b></span><span role="cell" data-l="Weight"><b>${f.weight ? f.weight.toFixed(1) + ' kg' : '–'}</b>${f.change != null ? html`<small>${signed(f.change)} in a week</small>` : ''}</span><span role="cell" data-l="Active">${ago(f.active)}</span></a>`; })}</div></section>`}
    ${old.length ? html`<details class="more"><summary>Past clients (${old.length})</summary><ul class="card list">${old.map(c => html`<li><a class="linkrow" href="#/client/${c.user.id}/membership">${avatar(c)}<span><b>${c.user.name}</b></span>${icon('right', 'go')}</a></li>`)}</ul></details>` : ''}
    ${S.demo ? html`<p class="foot"><button data-do="demoReset">Reset the demo</button></p>` : ''}</div>`;
}

/* ---------- Replies ---------- */
function inbox() {
  const wait = at => { const n = diffDays(at, today()); return html`<p class="owed">${n > 0 ? `Waiting ${n} ${n === 1 ? 'day' : 'days'}` : 'Came in today'}</p>`; };
  const promise = c => { const p = planOf(c); return p ? html`<p class="muted small">${p.name}: you reply ${p.replies}.</p>` : ''; };
  const cs = active().flatMap(c => unanswered(c).map(x => ({ at: x.data.date || x.id, card: html`<div>${wait(x.data.date || x.id)}${checkinCard(c, x, true)}${promise(c)}</div>` })));
  const ls = active().flatMap(c => notesWaiting(c).map(l => ({ at: logDate(l), card: html`<div>${wait(logDate(l))}<article class="card pad ci"><header class="ci-who">${avatar(c)}<a href="#/client/${c.user.id}"><b>${c.user.name}</b></a><span class="muted">${l.data.name}, ${nice(logDate(l))}</span></header>${quote(firstName(c.user.name), l.data.note)}<button class="linkbtn" data-do="openLog" data-id="${c.user.id}" data-log="${l.id}">See the workout</button>${replyBox(c, 'log:' + l.id)}</article>${promise(c)}</div>` })));
  const all = [...cs, ...ls].sort((a, b) => a.at.localeCompare(b.at));
  return html`${head('Replies', all.length ? `${all.length} waiting, oldest first` : 'All caught up')}<div class="page page--wide">${all.length ? html`<div class="replies">${all.map(x => x.card)}</div>` : empty('Nothing waiting', 'New check-ins and workout notes land here.')}</div>`;
}

/* ---------- Videos ---------- */
/** Every exercise in any program, with the video each client gets when they tap Watch. */
function exerciseNames() {
  const map = new Map(), add = p => p && summary(p).names.forEach(n => { const [name, demo] = [n].flat(), k = norm(name), had = map.get(k) || { key: k, name, demo: '' }; if (youtubeId(demo)) had.demo = demo; map.set(k, had); });
  S.templates.forEach(t => add(t.data)); STARTER_PROGRAMS.forEach(t => add(t.make())); S.clients.forEach(c => { add(doc(c, 'program')); docs(c, 'pastprogram').forEach(p => add(p.data)); });
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}
let vidSearch = '';
function videos() {
  const all = exerciseNames(), set = all.filter(e => youtubeId(S.shared.videos?.[e.key]?.url) || e.demo).length;
  return html`${head('Exercise videos', 'Every exercise already opens a YouTube search, like in your sheets. Add a link here and that exact video plays inside the app, for every client.')}<div class="page page--wide"><div class="row-between wrap"><p><b>${set} of ${all.length}</b> have your own pick</p><input id="vfind" type="search" class="find" data-input="findVideo" value="${vidSearch}" placeholder="Find an exercise" aria-label="Find an exercise"></div>
    <ul class="card list vids">${all.map(e => { const id = youtubeId(S.shared.videos?.[e.key]?.url || e.demo); return html`<li data-name="${e.name.toLowerCase()}" ${vidSearch && !e.name.toLowerCase().includes(vidSearch) ? 'hidden' : ''}><button class="linkrow" data-do="editVideo" data-k="${e.key}" data-name="${e.name}">${icon(id ? 'check' : 'play', id ? 'lead' : 'go')}<span><b>${e.name}</b><span>${id ? 'Plays in the app' : 'Opens a YouTube search'}</span></span>${icon('edit', 'go')}</button></li>`; })}</ul></div>`;
}

/* ---------- Settings ---------- */
function settings() {
  const plans = Object.keys(PLANS).map(k => planWith({ plan: k }, S.shared));
  return html`${head('Settings')}<div class="page page--wide"><form data-submit="savePlans" class="card pad stack"><div><h2>What each plan gets</h2><p class="muted">Tick what opens in the app on each plan. Anything left off stays in view with a lock. Tapping it says it isn’t in their plan and which plan has it.</p></div>
      <div class="scroll"><table class="tbl plans"><thead><tr><th scope="col">In the app</th>${plans.map(p => html`<th scope="col">${p.name}</th>`)}</tr></thead><tbody>${Object.entries(FEATURES).map(([k, l]) => html`<tr><th scope="row">${l}</th>${plans.map(p => html`<td><label class="check"><input type="checkbox" name="${p.key}:${k}" ${p.can[k] ? 'checked' : ''}><span class="tick">${icon('check')}</span><span class="sr">${p.name} gets ${l}</span></label></td>`)}</tr>`)}
        <tr><th scope="row">How often you reply<small>Clients read it as “Calum replies …”</small></th>${plans.map(p => html`<td><textarea name="${p.key}:replies" rows="3" maxlength="80" aria-label="How often you reply to ${p.name}">${p.replies}</textarea></td>`)}</tr></tbody></table></div><button class="btn">Save plans</button></form>
    <div class="cols"><form data-submit="saveContact" class="card pad stack"><h2>Your links</h2><label>Your WhatsApp number<input name="whatsapp" inputmode="tel" value="${S.shared.whatsapp || ''}" placeholder="+33 6 12 34 56 78"><small>Only clients whose plan has WhatsApp can see it.</small></label>
      <label>Stripe billing page<input name="billing" type="url" value="${S.shared.billing || ''}" placeholder="https://billing.stripe.com/p/login/..."><small>Where clients update their card and get invoices.</small></label><button class="btn">Save links</button></form>
    <div class="card pad stack"><h2>Your login</h2><p class="muted">${S.me.email}</p>${S.demo ? html`<p class="muted">In the real app you change your password and sign out here.</p>` : html`<button class="btn btn--line" data-do="askPassword">Change my password</button><button class="btn btn--quiet" data-do="signOut">Sign out</button>`}</div></div></div>`;
}

/* ---------- Program editor ---------- */
let draft = null; // { key, program, kind }
export const unsavedProgram = () => !!draft?.dirty;
let fresh = false; // true when he's loading the next program rather than editing this one
const blankDay = n => ({ id: uid(), name: `Day ${n}`, warmup: '', cooldown: '', exercises: [blankEx()] });
const blankEx = () => ({ id: uid(), tag: '', name: '', sets: '3 x 10', load: '', rest: 90, note: '', demo: '' });
/* Saved programs come as a short summary, because a long one is big. The whole thing is fetched the first time it's opened. */
const whole = new Map();
async function wholeProgram(id) { if (!whole.has(id)) whole.set(id, (await call('GET', '/template/' + id)).program); return whole.get(id); }
async function saveTemplate(id, P) { await call('PUT', '/doc', { kind: 'template', id, data: P }); whole.set(id, clone(P)); setLocal(S.templates, 'template', id, summary(P)); }
let opening = '';
function openDraft(kind, id) {
  const key = kind + ':' + id;
  if (draft?.key === key) return draft;
  if (kind === 'template' && !whole.has(id) && S.templates.some(t => t.id === id)) {
    if (opening !== id) { opening = id; wholeProgram(id).then(render, e => { toast(e.message); go('#/programs'); }).finally(() => { opening = ''; }); }
    return null;
  }
  const src = kind === 'template' ? whole.get(id) : doc(find(id), 'program');
  draft = { key, kind, id, program: src && !fresh ? clone(src) : null, phase: src && src.start ? Math.max(0, src.phases.indexOf(phaseFor(src, clampWeek(src, weekNumber(src))))) : 0, dirty: false };
  return draft;
}
/** True when every week is written out on its own, like his long programs. */
const weekly = P => P.phases.length > 1 && P.phases.every(x => x.from === x.to);
const starters = () => STARTER_PROGRAMS.map(t => ({ id: t.id, p: t.make() })).filter(t => !S.templates.some(x => x.data.name === t.p.name));
let progSearch = '';
const saved = () => [...S.templates].sort((a, b) => a.data.name.localeCompare(b.data.name));
const shape = ({ weeks, days: [min, max] }) => `${weeks} ${weeks === 1 ? 'week' : 'weeks'}, ${min === max ? max : `${min} to ${max}`} ${max === 1 ? 'day' : 'days'} a week`;
const findBox = n => html`<div class="row-between wrap"><p><b>${n}</b> saved programs</p><input id="pfind" type="search" class="find" data-input="findProgram" value="${progSearch}" placeholder="Find a program" aria-label="Find a program"></div>`;
function programs() {
  return html`${head('Programs', 'Saved programs you can load for any client', '', html`<button class="btn btn--small" data-do="newTemplate">${icon('plus')} New</button>`)}<div class="page">${S.templates.length > 8 ? findBox(S.templates.length) : ''}${S.templates.length ? html`<ul class="card list progs-list">${saved().map(t => html`<li data-name="${t.data.name.toLowerCase()}" ${progSearch && !t.data.name.toLowerCase().includes(progSearch) ? 'hidden' : ''}><a class="linkrow" href="#/template/${t.id}"><span><b>${t.data.name}</b><span>${shape(t.data)}</span></span>${icon('right', 'go')}</a></li>`)}</ul>` : empty('No saved programs', 'Paste one from Google Sheets, or save a client’s program from its edit screen.')}${starters().length ? html`<section><div class="sec-head"><h2>From your Google Sheets</h2></div><ul class="card list">${starters().map(t => html`<li><button class="linkrow" data-do="addStarter" data-id="${t.id}"><span><b>${t.p.name}</b><span>${shape(summary(t.p))}. Tap to save it here, then edit it how you like</span></span>${icon('plus', 'go')}</button></li>`)}</ul></section>` : ''}</div>`;
}
function programEditor(kind, id) {
  const c = kind === 'program' && find(id);
  if (kind === 'program' && !c) return clients();
  const d = openDraft(kind, id), back = c ? `#/client/${id}/program` : '#/programs';
  if (!d) return html`${head('Saved program', '', back)}<div class="page">${empty('Opening it', 'Long programs take a second.')}</div>`;
  const P = d.program;
  if (!P) return html`${head(fresh && c ? 'The next program' : 'Add a program', c ? `For ${c.user.name}${fresh ? '. The one they’re on moves to their past programs, with everything they logged on it.' : ''}` : '', back)}<div class="page"><section class="card pad stack"><h3>Paste from Google Sheets</h3><p class="muted">Open the program tab, select all the rows, copy, then paste here. Blocks, days, supersets, sets, loads and your YouTube links fill in by themselves.</p>${pasteForm('pasteProgram')}</section>
    ${kind === 'program' ? html`<section class="card pad stack"><h3>Load a saved one</h3>${sourceList(id)}</section>` : ''}<section class="card pad stack"><h3>Start from scratch</h3><button class="btn btn--line" data-do="blankProgram">Build it here</button></section></div>`;
  const ph = P.phases[d.phase] || P.phases[0], pi = P.phases.indexOf(ph);
  return html`${head(c ? firstName(c.user.name) + '’s program' : 'Saved program', '', back)}<div class="page page--ed"><section class="card pad stack"><label>Program name<input id="pn" value="${P.name}" data-input="edProg" data-f="name"></label>
      ${c ? html`<label>Week 1 starts<input id="ps" type="date" value="${P.start || ''}" data-change="edProg" data-f="start"><small>${doc(c, 'program') && doc(c, 'program').pid !== P.pid ? 'Pick a later Monday and they finish the one they’re on first.' : 'Best on a Monday. Weeks run Monday to Sunday.'}</small></label>` : ''}<label>Notes they can read, one per line<textarea id="pnotes" rows="3" data-input="edNotes">${(P.notes || []).join('\n')}</textarea></label></section>
    <div class="row-between wrap"><div class="wraps">${seg(P.phases.map((x, i) => [String(i), weeksText(x.from, x.to)]), String(pi), 'pickPhase')}</div><button class="btn btn--small btn--line" data-do="addPhase">${icon('plus')} ${weekly(P) ? 'Add a week' : 'Add a block'}</button></div>
    <section class="card pad stack"><label>Block name<input id="phn" value="${ph.name}" data-input="edPhase" data-f="name"></label><div class="two"><label>From week<input id="phf" inputmode="numeric" value="${ph.from}" data-change="edPhase" data-f="from"></label><label>To week<input id="pht" inputmode="numeric" value="${ph.to}" data-change="edPhase" data-f="to"></label></div>${P.phases.length > 1 ? html`<button class="linkbtn danger" data-do="dropPhase">Remove this ${weekly(P) ? 'week' : 'block'}</button>` : ''}</section>
    ${ph.days.map((day, di) => html`<section class="card ed-day" data-day="${di}"><header class="pad"><label>Day ${di + 1}<input id="dn-${day.id}" value="${day.name}" data-input="edDay" data-f="name"></label>${[['warmup', 'Warm-up, one thing per line', 'Bike 5 min\nLight sets'], ['cooldown', 'Cool-down, one thing per line', 'Hamstring stretch 2 x 30 sec']].map(([k, l, ph2]) => html`<label>${l}<textarea id="d-${k}-${day.id}" rows="${Math.min(7, Math.max(2, (day[k] || '').split('\n').length))}" data-input="edDay" data-f="${k}" placeholder="${ph2}">${day[k] || ''}</textarea></label>`)}</header>
      <div class="ed-head" aria-hidden="true"><span>Order</span><span>Exercise</span><span>Sets x reps</span><span>Load or cue</span><span>Rest (sec)</span></div>
      ${day.exercises.map((e, i) => { const f = (k, l, ph2, mode = '') => html`<label class="f-${k}"><span>${l}</span><input id="e-${e.id}-${k}" value="${e[k] ?? ''}" data-input="edEx" data-f="${k}" data-i="${i}" placeholder="${ph2}" ${mode ? 'inputmode=numeric' : ''} autocomplete="off"></label>`; return html`<div class="ed-ex">${f('tag', 'Order', 'A1')}${f('name', 'Exercise', 'Back Squat')}${f('sets', 'Sets x reps', '4 x 8')}${f('load', 'Load or cue', 'Moderate')}${f('rest', 'Rest (sec)', '90', 'n')}<div class="ed-tools"><button class="iconbtn" data-do="moveEx" data-i="${i}" data-n="-1" aria-label="Move ${e.name} up" ${i ? '' : 'disabled'}>${icon('up')}</button><button class="iconbtn flip" data-do="moveEx" data-i="${i}" data-n="1" aria-label="Move ${e.name} down" ${i < day.exercises.length - 1 ? '' : 'disabled'}>${icon('up')}</button><button class="iconbtn" data-do="exMore" data-i="${i}" aria-label="More for ${e.name}">${icon('edit')}</button><button class="iconbtn" data-do="dropEx" data-i="${i}" aria-label="Remove ${e.name}">${icon('close')}</button></div></div>`; })}
      <div class="pad row-between"><button class="linkbtn" data-do="addEx">${icon('plus')} Add exercise</button>${ph.days.length > 1 ? html`<button class="linkbtn danger" data-do="dropDay">Remove day</button>` : ''}</div></section>`)}
    <button class="btn btn--line wide" data-do="addDay">${icon('plus')} Add a day</button><p class="muted small">Give two exercises the same letter, like A1 and A2, and the app runs them as a superset.</p>
    <div class="savebar"><button class="btn" data-do="saveProgram">Save${c ? ` for ${firstName(c.user.name)}` : ''}</button>${c ? html`<button class="btn btn--line" data-do="saveAsTemplate">Save a copy</button>` : html`<button class="btn btn--line" data-do="askDropTemplate">Delete</button>`}<button class="btn btn--quiet" data-do="replaceProgram">Paste a new one</button></div></div>`;
}
const sourceList = id => { const src = [...saved().map(t => ({ k: 't:' + t.id, n: t.data.name, s: shape(t.data) })), ...starters().map(t => ({ k: 's:' + t.id, n: t.p.name, s: 'From your Google Sheets' })), ...active().filter(c => c.user.id !== id && doc(c, 'program')).map(c => ({ k: 'c:' + c.user.id, n: doc(c, 'program').name, s: 'From ' + c.user.name }))];
  return src.length ? html`<ul class="list">${src.map(s => html`<li><button class="linkrow" data-do="useSource" data-k="${s.k}"><span><b>${s.n}</b><span>${s.s}</span></span>${icon('right', 'go')}</button></li>`)}</ul>` : html`<p class="muted">Nothing saved yet.</p>`; };
const pasteForm = action => html`<form data-submit="${action}" class="stack"><textarea name="text" rows="7" required aria-label="Paste your rows here" placeholder="Paste your rows here" class="mono" data-paste></textarea><button class="btn">Read it</button></form>`;

/* ---------- Meal plan editor ---------- */
let food2 = null;
function dietEditor(id) {
  const c = find(id);
  if (!c) return clients();
  if (food2?.id !== id) food2 = { id, diet: clone(doc(c, 'diet') || null) };
  const D = food2.diet, back = `#/client/${id}/food`;
  if (!D) return html`${head('Add a meal plan', `For ${c.user.name}`, back)}<div class="page"><section class="card pad stack"><h3>Paste from Google Sheets</h3><p class="muted">Copy your Diet Plan tab and paste it here. Then paste the Recipes tab and the Shopping List tab the same way on the next screen.</p>${pasteForm('pasteDiet')}</section>
    ${active().some(x => x !== c && doc(x, 'diet')) ? html`<section class="card pad stack"><h3>Copy from another client</h3><ul class="list">${active().filter(x => x !== c && doc(x, 'diet')).map(x => html`<li><button class="linkrow" data-do="copyDiet" data-id="${x.user.id}"><span><b>${x.user.name}</b><span>${doc(x, 'diet').targets.kcal} kcal, ${doc(x, 'diet').meals.length} meals</span></span>${icon('right', 'go')}</button></li>`)}</ul></section>` : ''}
    <section class="card pad stack"><h3>Load your starter plan</h3><ul class="list">${STARTER_DIETS.map(t => ({ id: t.id, d: t.make() })).map(t => html`<li><button class="linkrow" data-do="starterDiet" data-id="${t.id}"><span><b>${t.d.name}</b><span>${t.d.meals.length} meals with full recipes, and the shopping list</span></span>${icon('right', 'go')}</button></li>`)}</ul></section>
    <section class="card pad stack"><h3>Start from scratch</h3><button class="btn btn--line" data-do="blankDiet">Build it here</button></section></div>`;
  const t = D.targets, week = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return html`${head(`${firstName(c.user.name)}’s meal plan`, '', back)}<div class="page page--ed"><section class="card pad"><h3>Daily targets</h3><div class="five">${[['kcal', 'Calories'], ['p', 'Protein (g)'], ['c', 'Carbs (g)'], ['f', 'Fat (g)'], ['water', 'Water (L)']].map(([k, l]) => html`<label>${l}<input id="t-${k}" inputmode="decimal" value="${t[k] ?? ''}" data-input="edTarget" data-f="${k}"></label>`)}</div></section>
    <section><div class="sec-head"><h2>Meals</h2><button class="linkbtn" data-do="editMeal" data-id="">${icon('plus')} Add a meal</button></div>${D.slots.map(s => html`<h3 class="slot">${s}</h3><ul class="card list">${D.meals.filter(m => m.slot === s).map(m => html`<li><button class="linkrow" data-do="editMeal" data-id="${m.id}"><span><b>${m.name}</b><span>${m.kcal} kcal · ${m.p} g protein</span>${recipeGaps(m).length ? html`<em class="warn">Check: ${recipeGaps(m).slice(0, 3).join('. ')}</em>` : ''}</span>${icon('edit', 'go')}</button></li>`)}</ul>`)}</section>
    ${D.meals.length ? html`<section><div class="sec-head"><h2>The week</h2></div><div class="card scroll"><table class="wk"><thead><tr><th scope="col">Day</th>${D.slots.map(s => html`<th scope="col">${s}</th>`)}<th scope="col">kcal</th><th scope="col">Protein</th></tr></thead><tbody>${week.map(d => { const ms = D.slots.map(s => D.meals.find(m => m.id === D.week[d]?.[s]) || D.meals.find(m => m.slot === s)).filter(Boolean); return html`<tr><th scope="row">${d}</th>${D.slots.map(s => html`<td><select id="wk-${d}-${s}" aria-label="${d} ${s}" data-change="edWeek" data-d="${d}" data-s="${s}"><option value="">First option</option>${D.meals.filter(m => m.slot === s).map(m => html`<option value="${m.id}" ${D.week[d]?.[s] === m.id ? 'selected' : ''}>${m.name}</option>`)}</select></td>`)}<td>${sum(ms.map(m => m.kcal))}</td><td>${sum(ms.map(m => m.p))} g</td></tr>`; })}</tbody></table></div></section>` : ''}
    ${shopEditor(D)}
    <section class="card pad stack"><label>Good to know, one per line<textarea id="dnotes" rows="3" data-input="edDietNotes" placeholder="Expected rate: 0.5–0.75 kg per week">${(D.notes || []).map(([k, v]) => `${k}: ${v}`).join('\n')}</textarea></label><label>Tips, one per line<textarea id="tips" rows="4" data-input="edTips">${(D.tips || []).join('\n')}</textarea></label></section>
    <div class="savebar"><button class="btn" data-do="saveDiet">Save for ${firstName(c.user.name)}</button><button class="btn btn--line" data-do="pasteMore">Paste from Sheets</button></div></div>`;
}

/** The shopping list as plain lines, so it's quick to change: "Item | how much | used for | price". */
const shopLine = i => { const parts = [i.name, i.buy, i.used, i.price ? i.price.toFixed(2) : '']; while (parts.length > 1 && !parts.at(-1)) parts.pop(); return parts.join(' | '); };
const shopText = l => [...l.groups.flatMap(g => [g.name.toUpperCase(), ...g.items.map(shopLine), '']), ...(l.pantry.length ? ['PANTRY STAPLES', ...l.pantry.map(shopLine)] : [])].join('\n').trim();
function readShop(text) {
  const out = { groups: [], pantry: [] };
  let into = null;
  for (const line of text.split('\n').map(x => x.trim()).filter(Boolean)) {
    if (!line.includes('|') && line === line.toUpperCase()) {
      if (/^PANTRY/.test(line)) { into = out.pantry; continue; }
      into = []; out.groups.push({ name: line[0] + line.slice(1).toLowerCase(), items: into }); continue;
    }
    if (!into) { into = []; out.groups.push({ name: 'Shopping', items: into }); }
    const [name, buy = '', used = '', price = ''] = line.split('|').map(x => x.trim());
    into.push({ name, buy, used, price: num(price.replace(/[^\d.]/g, '')) || 0 });
  }
  out.groups = out.groups.filter(g => g.items.length);
  return out;
}
function shopEditor(D) {
  if (!D.meals.length) return '';
  const l = shoppingList(D), all = l.groups.flatMap(g => g.items);
  return html`<section class="card pad stack"><div class="row-between wrap"><h3>Shopping list</h3>${l.written ? html`<button class="linkbtn" data-do="autoShop">Add it up from the meals instead</button>` : ''}</div><p class="muted">${l.written ? `${all.length} things${cost(all) ? `, about $${cost(all).toFixed(2)} a week` : ''}. If you change the meals, check this still matches.` : 'Added up from the meals by itself. Edit it here, or paste your Shopping List tab, to use your own.'}</p>
    <label>One thing per line: item | how much | used for | price. Aisle names in CAPITALS.<textarea id="shoptext" rows="12" class="mono" data-change="edShop">${shopText(l)}</textarea></label></section>`;
}

/* ---------- actions ---------- */
const cur = () => { const ph = draft.program.phases[draft.phase] || draft.program.phases[0]; return { ph, day: el => ph.days[+el.closest('[data-day]').dataset.day] }; };
const redo = () => { draft.dirty = true; render(); };
async function busy(el, fn) { el.disabled = true; try { await fn(); } finally { el.disabled = false; } }
on({
  newClient() { sheet('Add a client', html`<form data-submit="addClient" class="stack"><label>Name<input name="name" required maxlength="80" autocomplete="off"></label><label>Email<input name="email" type="email" required autocomplete="off" autocapitalize="none"></label><label>Plan<select name="plan">${Object.entries(PLANS).map(([k, v]) => html`<option value="${k}" ${k === 'performance' ? 'selected' : ''}>${v.name}</option>`)}</select></label><div class="two"><label>Currency<select name="currency"><option>AUD</option><option>USD</option><option>EUR</option></select></label><label>Starts<input type="date" name="start" value="${today()}" required></label></div><label>Founding discount<select name="founding"><option value="0">None</option><option value="20">20% off (FOUNDING20)</option><option value="40">40% off for 3 months (FOUNDING40)</option></select></label><button class="btn">Add and get their link</button></form>`); },
  async addClient(f) {
    const e = f.elements, r = await call('POST', '/clients', { name: e.name.value.trim(), email: e.email.value.trim() });
    const m = { plan: e.plan.value, currency: e.currency.value, founding: +e.founding.value, status: 'active', start: e.start.value };
    await call('PUT', '/doc', { client: r.id, kind: 'membership', id: 'main', data: m });
    await load(); go('#/client/' + r.id); setTimeout(() => linkSheet(find(r.id), r.link), 60);
  },
  async invite(el) { const c = find(el.dataset.id); linkSheet(c, (await call('POST', `/clients/${c.user.id}/invite`)).link); },
  async copyText(el) { const t = $('#share-text').value; if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ text: t }); return; } catch (e) { if (e.name === 'AbortError') return; } } await navigator.clipboard.writeText(t); el.textContent = 'Copied'; },
  async sendReply(f) { const c = find(f.dataset.id); await coachSave(c, 'reply', f.dataset.key, { text: f.text.value.trim(), date: today() }); setEditing(''); closeSheet(); render(); toast(`Sent to ${firstName(c.user.name)}`); },
  editReply(el) { setEditing(el.dataset.k); render(); },
  findClient(el) { search = el.value.trim().toLowerCase(); document.querySelectorAll('.rrow[data-name]').forEach(r => { r.hidden = !r.dataset.name.includes(search); }); },
  findProgram(el) { progSearch = el.value.trim().toLowerCase(); document.querySelectorAll('.progs-list li').forEach(r => { r.hidden = !r.dataset.name.includes(progSearch); }); },
  findVideo(el) { vidSearch = el.value.trim().toLowerCase(); document.querySelectorAll('.vids li').forEach(r => { r.hidden = !r.dataset.name.includes(vidSearch); }); },
  editVideo(el) {
    const { k, name } = el.dataset, had = S.shared.videos?.[k]?.url || '', id = youtubeId(had);
    sheet(name, html`${id ? player(id, name) : ''}<form data-submit="saveVideo" data-k="${k}" data-name="${name}" class="stack"><ol class="steps"><li><span>Find one you like. <a href="${searchUrl(name)}" target="_blank" rel="noopener">Search YouTube for ${name}</a></span></li><li><span>On the video, press Share, then Copy link.</span></li><li><span>Paste it here and save.</span></li></ol><label>YouTube link<input name="url" type="url" value="${had}" placeholder="https://youtu.be/..." autocomplete="off"></label><button class="btn">Save</button>${had ? html`<button type="button" class="linkbtn danger" data-do="dropVideo" data-k="${k}">Go back to the YouTube search</button>` : ''}</form>`, { wide: true });
  },
  async saveVideo(f) { const url = f.url.value.trim(); if (!youtubeId(url)) throw new Error('That isn’t a link to one YouTube video. Press Share on the video, then Copy link.'); await saveShared({ videos: { ...S.shared.videos, [f.dataset.k]: { name: f.dataset.name, url } } }); closeSheet(); render(); toast('Saved. Every client gets this one now'); },
  async dropVideo(el) { const v = { ...S.shared.videos }; delete v[el.dataset.k]; await saveShared({ videos: v }); closeSheet(); render(); toast('Back to the YouTube search'); },
  async savePlans(f) { await saveShared({ plans: Object.fromEntries(Object.keys(PLANS).map(p => [p, { can: Object.keys(FEATURES).filter(k => f.elements[`${p}:${k}`].checked), replies: f.elements[`${p}:replies`].value.trim().replace(/\.$/, '') || PLANS[p].replies }])) }); render(); toast('Saved. It’s live for everyone now'); },
  async saveContact(f) {
    const billing = f.billing.value.trim(), wa = f.whatsapp.value.trim();
    if (billing && !/^https:\/\/[\w.-]*stripe\.com\//.test(billing)) throw new Error('The billing page needs to be a Stripe link.');
    if (wa && !/^\+\d/.test(wa)) throw new Error('Start the number with + and your country code, like +33 or +61.');
    await saveShared({ whatsapp: wa, billing }); render(); toast('Saved');
  },
  async archive(el) { const c = find(el.dataset.id); c.user = (await call('PUT', '/client/' + c.user.id, { status: el.dataset.to })).user; render(); toast(el.dataset.to === 'archived' ? 'Archived' : 'Welcome back'); },
  askDelete(el) { const c = find(el.dataset.id); confirmSheet(`Delete ${c.user.name}?`, 'This removes their login, workouts, food, check-ins and photos for good. It can’t be undone.', 'Delete everything', 'deleteClient', { id: c.user.id }); },
  async deleteClient(el) { await call('DELETE', '/client/' + el.dataset.id); S.clients = S.clients.filter(c => c.user.id !== el.dataset.id); closeSheet(); go('#/clients'); toast('Deleted'); },

  newTemplate() { draft = null; fresh = false; go('#/template/' + uid()); },
  async addStarter(el) { const P = { ...STARTER_PROGRAMS.find(x => x.id === el.dataset.id).make(), start: '' }, id = uid(); await saveTemplate(id, P); draft = null; go('#/template/' + id); toast('Saved to your programs'); },
  editProgram(el) { draft = null; fresh = false; go('#/program/' + el.dataset.id); },
  nextProgram(el) { draft = null; fresh = true; go('#/program/' + el.dataset.id); },
  reuseProgram(el) {
    const id = el.dataset.id, { ended, ...p } = clone(docs(find(id), 'pastprogram').map(d => d.data).sort((a, b) => b.start.localeCompare(a.start))[+el.dataset.i]);
    fresh = true; draft = { key: 'program:' + id, kind: 'program', id, program: { ...p, pid: uid(), start: nextStart(find(id)) }, phase: 0, dirty: true }; go('#/program/' + id);
  },
  pasteProgram(f) { const r = parseProgram(f.text.value); if (!r) throw new Error('No exercises found in that. Copy the rows with the day headings and exercises, then try again.'); draft.program = { ...r.program, pid: uid(), start: startFor() }; draft.phase = 0; redo(); scrollTo(0, 0); toast(`Found ${r.count} exercises over ${r.days} ${r.days === 1 ? 'day' : 'days'}. Check them, then save.`); },
  blankProgram() { draft.program = { pid: uid(), name: 'New program', start: startFor(), phases: [{ name: 'Block 1', from: 1, to: 4, days: [blankDay(1)] }] }; redo(); },
  async useSource(el) { const [k, id] = el.dataset.k.split(':'), mine = draft; el.disabled = true; let src; try { src = k === 't' && await wholeProgram(id); } finally { el.disabled = false; } if (draft !== mine) return; draft.program = { ...clone(k === 't' ? src : k === 's' ? STARTER_PROGRAMS.find(t => t.id === id).make() : doc(find(id), 'program')), pid: uid(), start: startFor() }; draft.phase = 0; redo(); scrollTo(0, 0); },
  replaceProgram() { draft.program = null; redo(); scrollTo(0, 0); },
  edProg(el) { draft.program[el.dataset.f] = el.value; draft.dirty = true; },
  edNotes(el) { draft.program.notes = el.value.split('\n').map(x => x.trim()).filter(Boolean); draft.dirty = true; },
  edPhase(el) { const { ph } = cur(), k = el.dataset.f; if (k === 'name') { ph.name = el.value; draft.dirty = true; return; } ph[k] = Math.max(1, Math.min(52, parseInt(el.value, 10) || ph[k])); redo(); },
  edDay(el) { cur().day(el)[el.dataset.f] = el.value; draft.dirty = true; },
  edEx(el) { const e = cur().day(el).exercises[+el.dataset.i], k = el.dataset.f; e[k] = k === 'rest' ? Math.max(0, num(el.value) || 0) : el.value; draft.dirty = true; },
  pickPhase(el) { draft.phase = +el.dataset.k; render(); },
  addPhase() { const P = draft.program, l = P.phases.at(-1), days = clone(l.days).map(d => ({ ...d, id: uid(), exercises: d.exercises.map(e => ({ ...e, id: uid() })) })); const one = weekly(P); P.phases.push({ name: one ? `Week ${l.to + 1}` : `Block ${P.phases.length + 1}`, from: l.to + 1, to: l.to + (one ? 1 : 4), days }); draft.phase = P.phases.length - 1; redo(); toast(`Copied the last ${one ? 'week' : 'block'} so you can change what you need`); },
  dropPhase() { draft.program.phases.splice(draft.phase, 1); draft.phase = 0; redo(); },
  addDay() { const { ph } = cur(); ph.days.push(blankDay(ph.days.length + 1)); redo(); },
  dropDay(el) { const { ph, day } = cur(); ph.days.splice(ph.days.indexOf(day(el)), 1); redo(); },
  addEx(el) { cur().day(el).exercises.push(blankEx()); redo(); },
  dropEx(el) { cur().day(el).exercises.splice(+el.dataset.i, 1); redo(); },
  moveEx(el) { const l = cur().day(el).exercises, i = +el.dataset.i, [x] = l.splice(i, 1); l.splice(i + +el.dataset.n, 0, x); redo(); },
  exMore(el) { const e = cur().day(el).exercises[+el.dataset.i]; draft.more = e; sheet(e.name || 'Exercise', html`<form data-submit="saveMore" class="stack"><label>Coaching note<textarea name="note" rows="3" maxlength="300" placeholder="Chest up, slow on the way down">${e.note}</textarea></label><label>YouTube link, just for this program<input name="demo" type="url" value="${e.demo}" placeholder="https://"></label><p class="muted small">To set one video for every client, use the Videos page instead.</p><button class="btn">Done</button></form>`); },
  saveMore(f) { const url = f.demo.value.trim(); if (url && !/^https:\/\//.test(url)) throw new Error('The link needs to start with https://'); draft.more.note = f.note.value.trim(); draft.more.demo = url; closeSheet(); redo(); },
  async saveProgram(el) { await busy(el, async () => {
    const P = tidy(draft.program);
    if (draft.kind === 'template') { await saveTemplate(draft.id, P); draft = null; go('#/programs'); toast('Saved'); return; }
    if (!P.start) throw new Error('Pick the date week 1 starts.');
    const c = find(draft.id); await swapProgram(c, P); draft = null; fresh = false; go(`#/client/${c.user.id}/program${P.start > today() && docs(c, 'pastprogram').length ? '/next' : ''}`); toast(P.start > today() ? `Ready to go on ${nice(P.start)}` : `${firstName(c.user.name)} can see it now`);
  }); },
  async saveAsTemplate(el) { await busy(el, async () => { const P = { ...tidy(draft.program), start: '' }; await saveTemplate(uid(), P); toast('Copy saved to Programs'); }); },
  askDropTemplate() { confirmSheet('Delete this program?', 'Clients who already have it keep their copy.', 'Delete', 'dropTemplate', { id: draft.id }); },
  async dropTemplate(el) { await call('DELETE', '/template/' + el.dataset.id); S.templates = S.templates.filter(t => t.id !== el.dataset.id); draft = null; closeSheet(); go('#/programs'); toast('Deleted'); },

  pasteDiet(f) { const r = parseDiet(f.text.value, food2.diet); if (!r) throw new Error('No meals found in that. Copy the rows with their headings (Slot, Meal, Calories), then try again.'); food2.diet = r.diet; closeSheet(); render(); scrollTo(0, 0); toast('Read it in. Check it, then save.'); },
  pasteMore() { sheet('Paste from Google Sheets', html`<p class="muted">Paste your Diet Plan tab to replace the meals, your Recipes tab to fill in the recipes, or your Shopping List tab to use that list.</p>${pasteForm('pasteDiet')}`, { wide: true }); },
  copyDiet(el) { food2.diet = clone(doc(find(el.dataset.id), 'diet')); render(); scrollTo(0, 0); },
  blankDiet() { food2.diet = { targets: { kcal: 2500, p: 180, c: 250, f: 75, water: 3 }, slots: ['Breakfast', 'Lunch', 'Snack', 'Dinner'], meals: [], week: {}, tips: [] }; render(); },
  edTarget(el) { food2.diet.targets[el.dataset.f] = num(el.value) || 0; },
  edTips(el) { food2.diet.tips = el.value.split('\n').map(s => s.trim()).filter(Boolean); },
  edWeek(el) { const w = food2.diet.week; (w[el.dataset.d] ||= {})[el.dataset.s] = el.value || undefined; render(); },
  editMeal(el) { const D = food2.diet, m = D.meals.find(x => x.id === el.dataset.id) || { id: '', slot: D.slots[0], name: '', kcal: '', p: '', c: '', f: '', prep: '', ingredients: '', method: '' };
    sheet(m.id ? 'Edit meal' : 'Add a meal', html`<form data-submit="saveMeal" data-id="${m.id}" class="stack"><label>Name<input name="name" required value="${m.name}" maxlength="80"></label><label>When<input name="slot" list="slots" required value="${m.slot}"><datalist id="slots">${D.slots.map(s => html`<option value="${s}">`)}</datalist></label><div class="four">${[['kcal', 'kcal'], ['p', 'Protein'], ['c', 'Carbs'], ['f', 'Fat']].map(([k, l]) => html`<label>${l}<input name="${k}" inputmode="decimal" value="${m[k]}"></label>`)}</div><label>When to make it<input name="prep" value="${m.prep || ''}" placeholder="Batch cook 4 serves on Sunday"></label><div class="two"><label>Prep (min)<input name="prepMins" inputmode="numeric" value="${m.prepMins || ''}"></label><label>Cooking (min)<input name="cookMins" inputmode="numeric" value="${m.cookMins || ''}"></label></div><label>Ingredients for one serve, one per line<textarea name="ingredients" rows="8" placeholder="180 g chicken breast">${m.ingredients}</textarea></label><label>Method, one step per line<textarea name="method" rows="9">${m.method}</textarea></label><label>Storing it<input name="keep" value="${m.keep || ''}" placeholder="Keeps 3 days in the fridge"></label><label>Swaps<input name="swap" value="${m.swap || ''}" placeholder="Swap the chicken for prawns"></label><button class="btn">Done</button>${m.id ? html`<button type="button" class="linkbtn danger" data-do="dropMeal" data-id="${m.id}">Remove this meal</button>` : ''}</form>`, { wide: true }); },
  saveMeal(f) { const D = food2.diet, e = f.elements, slot = e.slot.value.trim(), v = { slot, name: e.name.value.trim(), prep: e.prep.value.trim(), ingredients: e.ingredients.value, method: e.method.value, keep: e.keep.value.trim(), swap: e.swap.value.trim(), prepMins: num(e.prepMins.value) || 0, cookMins: num(e.cookMins.value) || 0 }, gaps = recipeGaps(v); for (const k of ['kcal', 'p', 'c', 'f']) v[k] = num(e[k].value) || 0; if (!D.slots.includes(slot)) D.slots.push(slot); const m = D.meals.find(x => x.id === f.dataset.id); if (m) Object.assign(m, v); else D.meals.push({ id: uid(), ...v }); closeSheet(); render(); if (gaps.length) toast(`Check it: ${gaps[0]}`); },
  dropMeal(el) { const D = food2.diet; D.meals = D.meals.filter(m => m.id !== el.dataset.id); for (const d of Object.values(D.week)) for (const s in d) if (d[s] === el.dataset.id) delete d[s]; D.slots = D.slots.filter(s => D.meals.some(m => m.slot === s)); closeSheet(); render(); },
  edDietNotes(el) { food2.diet.notes = el.value.split('\n').map(x => x.trim()).filter(Boolean).map(x => { const at = x.indexOf(':'); return at > 0 ? [x.slice(0, at).trim(), x.slice(at + 1).trim()] : ['Note', x]; }); },
  edShop(el) { const l = readShop(el.value); food2.diet.shopping = l.groups.length ? { note: food2.diet.shopping?.note || '', ...l } : null; render(); },
  autoShop() { food2.diet.shopping = null; render(); toast('Added up from the meals'); },
  starterDiet(el) { food2.diet = STARTER_DIETS.find(t => t.id === el.dataset.id).make(); render(); scrollTo(0, 0); },
  async saveDiet(el) { await busy(el, async () => { if (!food2.diet.meals.length) throw new Error('Add at least one meal first.'); const c = find(food2.id); await coachSave(c, 'diet', 'main', food2.diet); food2 = null; go(`#/client/${c.user.id}/food`); toast(`${firstName(c.user.name)} can see it now`); }); },
});
/** The Monday after what they're on now finishes, or this Monday when there's nothing to finish. */
const nextStart = c => { const p = c && currentProgram(c.docs); if (!p) return monday(today()); const end = addDays(monday(p.start), lastWeek(p) * 7); return end > today() ? end : monday(today()); };
const startFor = () => draft.kind === 'program' && fresh ? nextStart(find(draft.id)) : draft.program?.start || monday(today());
/** Saves a program. If it's a different one, the old one moves to their past programs with everything they logged on it. */
async function swapProgram(c, P) {
  const old = doc(c, 'program');
  if (old && (old.pid || '') !== (P.pid || '') && docs(c, 'log').some(l => logDate(l) >= monday(old.start) && allDays(old).some(d => d.id === l.data.dayId))) {
    const last = addDays(monday(old.start), lastWeek(old) * 7 - 1), before = addDays(P.start, -1);
    await coachSave(c, 'pastprogram', `${old.start}:${old.pid || 'first'}`, { ...old, ended: last < before ? last : before });
  }
  await coachSave(c, 'program', 'main', P);
}
function tidy(p) {
  const P = clone(p); P.name = P.name.trim() || 'Program';
  for (const ph of P.phases) { if (ph.to < ph.from) throw new Error(`“${ph.name}” ends before it starts. Check its weeks.`); for (const d of ph.days) { for (const k of ['warmup', 'cooldown']) d[k] = (d[k] || '').split('\n').map(x => x.trim()).filter(Boolean).join('\n'); d.exercises = d.exercises.filter(e => e.name.trim()).map(e => ({ ...e, name: e.name.trim() })); } ph.days = ph.days.filter(d => d.exercises.length); }
  P.phases = P.phases.filter(ph => ph.days.length).sort((a, b) => a.from - b.from);
  if (!P.phases.length) throw new Error('Add at least one exercise first.');
  return P;
}
function linkSheet(c, link) {
  const text = `Hey ${firstName(c.user.name)}, here’s your One Better Athletic app. Open this link on your phone and choose a password: ${link}`;
  sheet(`Send this to ${firstName(c.user.name)}`, html`<p class="muted">The link works once and lasts 7 days. Only send it to ${firstName(c.user.name)}.</p><textarea id="share-text" rows="5" readonly aria-label="Message to send">${text}</textarea><button class="btn wide mt" data-do="copyText">${matchMedia('(pointer: coarse)').matches ? 'Share it' : 'Copy the message'}</button>`);
}
/* Pasting straight from Google Sheets keeps the links behind each cell, so the Watch videos come across. */
document.addEventListener('paste', ev => {
  const box = ev.target.closest?.('textarea[data-paste]'), rich = ev.clipboardData?.getData('text/html') || '';
  if (!box || !/<table/i.test(rich)) return;
  const rows = cellsFromHtml(rich);
  if (!rows.length) return;
  ev.preventDefault(); box.value = toText(rows);
});
