// Calum's side: who needs him today, each client in full, and the program and meal plan editors.
import { S, allDocs, call, coachSave, getDoc, load, setLocal } from './api.js';
import { PLANS, PHOTOS } from './core.js';
import { adherence, eaten } from './food.js';
import { answers, loadPhotos, logBody, membershipFacts, photosNeeded, quote, silhouette, strengthPanel, weightPanel, weights } from './client.js';
import { parseDiet, parseProgram } from './parse.js';
import { clampWeek, doneLogs, groups, lastWeek, logDate, parseSets, phaseFor, weekNumber, weekSessions } from './training.js';
import { FEEL } from './workout.js';
import { chain, closeSheet, confirmSheet, empty, go, on, render, seg, sheet, toast, trend } from './ui.js';
import { $, addDays, ago, clone, dayName, diffDays, firstName, html, icon, initials, monday, money, nice, num, sum, today, uid, weekOf } from './util.js';

const active = () => S.clients.filter(c => c.user.status !== 'archived');
const find = id => S.clients.find(c => c.user.id === id);
const doc = (c, kind, id) => getDoc(kind, id, c.docs);
const docs = (c, kind) => allDocs(kind, c.docs);
const planOf = c => PLANS[doc(c, 'membership')?.plan];
const unanswered = c => docs(c, 'checkin').filter(x => !doc(c, 'reply', 'checkin:' + x.id) && diffDays(x.id, today()) < 28);
const notesWaiting = c => doneLogs(docs(c, 'log')).filter(l => l.data.note && !doc(c, 'reply', 'log:' + l.id) && diffDays(logDate(l), today()) < 10);

export function coachTabs() {
  const n = sum(active().map(c => unanswered(c).length + notesWaiting(c).length));
  return [{ id: 'clients', label: 'Clients', icon: 'clients', match: ['client', 'program', 'diet'] }, { id: 'inbox', label: 'Replies', icon: 'inbox', badge: n || '' }, { id: 'programs', label: 'Programs', icon: 'book', match: ['template'] }];
}
export function coachScreen([page, a, b]) {
  if (page === 'client') return client(a, b);
  if (page === 'inbox') return inbox();
  if (page === 'programs') return programs();
  if (page === 'program' || page === 'template') return programEditor(page, a);
  if (page === 'diet') return dietEditor(a);
  return clients();
}
const head = (title, sub = '', back = '', extra = '') => html`<header class="head">${back ? html`<a class="back" href="${back}">${icon('left')} Back</a>` : ''}<div class="head-row"><h1>${title}</h1>${extra}</div>${sub ? html`<p>${sub}</p>` : ''}</header>`;

/* ---------- numbers ---------- */
function facts(c) {
  const p = planOf(c), program = p?.train && doc(c, 'program'), diet = p?.eat && doc(c, 'diet'), logs = docs(c, 'log');
  const wk = program && weekNumber(program) >= 1 ? weekSessions(program, logs) : null;
  const days = Array.from({ length: 7 }, (_, i) => addDays(today(), -i - 1));
  const joined = doc(c, 'membership')?.start || c.user.joined, counted = days.filter(d => d >= joined);
  const food = diet && counted.length ? sum(counted.map(d => adherence(diet, d, doc(c, 'day', d)))) / counted.length : null;
  const t = trend(weights(c.docs)), w = t.at(-1), before = t.filter(x => diffDays(x.date, today()) >= 7).at(-1);
  const touch = [...logs.map(logDate), ...docs(c, 'day').map(d => d.id), ...docs(c, 'checkin').map(d => d.data.date)].filter(d => d <= today()).sort().at(-1);
  return { p, program, diet, wk, food, weight: w?.v, change: w && before ? w.v - before.v : null, active: touch || c.user.lastSeen };
}
/** Reasons a client needs attention, most urgent first. */
function flags(c) {
  const f = facts(c), m = doc(c, 'membership'), out = [], add = (rank, text, href, icn) => out.push({ rank, text, href, icn, c });
  const base = `#/client/${c.user.id}`;
  if (!m) add(1, 'No plan set yet', base + '/membership', 'edit');
  if (m?.status === 'due') add(0, 'Payment didn’t go through', base + '/membership', 'note');
  for (const x of unanswered(c)) add(2, `Check-in from ${nice(x.data.date || x.id)} is waiting for a reply`, '#/inbox', 'inbox');
  for (const l of notesWaiting(c)) add(3, `Left a note on ${l.data.name}`, '#/inbox', 'note');
  if (f.p?.train && !doc(c, 'program')) add(1, 'Needs a program', `#/program/${c.user.id}`, 'train');
  if (f.p?.eat && !doc(c, 'diet')) add(1, 'Needs a meal plan', `#/diet/${c.user.id}`, 'eat');
  if (f.program && clampWeek(f.program, 99) - weekNumber(f.program) <= 0) add(2, weekNumber(f.program) > lastWeek(f.program) ? 'Program has finished' : 'Last week of the program', `#/program/${c.user.id}`, 'train');
  const missing = photosNeeded(c.docs);
  if (missing.length && c.user.status === 'active') add(4, missing.length === 3 ? 'No starting photos yet' : `Missing ${missing.join(' and ')} photo`, base, 'you');
  if (c.user.status === 'active' && f.active && diffDays(f.active, today()) >= 4) add(1, `Nothing logged for ${diffDays(f.active, today())} days`, base, 'today');
  if (c.user.status === 'invited') add(4, 'Hasn’t opened the invite yet', base + '/membership', 'you');
  return out;
}
const statusPill = c => { const m = doc(c, 'membership'); if (c.user.status === 'invited') return html`<em class="pill">Invited</em>`; if (!m) return html`<em class="pill pill--due">No plan</em>`; return html`<em class="pill pill--${m.locked ? 'due' : m.status}">${m.locked ? 'Locked' : membershipFacts(m).label}</em>`; };
const avatar = c => html`<span class="avatar" aria-hidden="true">${initials(c.user.name)}</span>`;
const pct = v => v == null ? '–' : Math.round(v * 100) + '%';
const signed = v => v == null ? '' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`;

/* ---------- Clients ---------- */
function clients() {
  const list = active(), need = list.flatMap(flags).sort((a, b) => a.rank - b.rank), old = S.clients.filter(c => c.user.status === 'archived');
  const byClient = [...new Map(need.map(n => [n.c.user.id, need.filter(x => x.c === n.c)])).values()];
  return html`${head('Clients', `${list.length} ${list.length === 1 ? 'person' : 'people'} on the books`, '', html`<button class="btn btn--small" data-do="newClient">${icon('plus')} Add client</button>`)}<div class="page page--wide">
    ${!list.length ? empty('No clients yet', 'Add your first one. You’ll get an invite link to send them.') : html`
    <section><div class="sec-head"><h2>Needs you</h2><span>${byClient.length ? `${byClient.length} of ${list.length} clients` : ''}</span></div>${byClient.length ? html`<div class="needs">${byClient.map(ns => html`<article class="card need"><header>${avatar(ns[0].c)}<b>${ns[0].c.user.name}</b></header><ul>${ns.slice(0, 4).map(n => html`<li><a href="${n.href}">${icon(n.icn)}<span>${n.text}</span>${icon('right', 'go')}</a></li>`)}</ul></article>`)}</div>` : html`<div class="card pad">Nobody’s waiting on you. Go train.</div>`}</section>
    <section><div class="sec-head"><h2>This week</h2></div><div class="card roster" role="table" aria-label="Clients this week"><div class="rrow rhead" role="row"><span role="columnheader">Client</span><span role="columnheader">Sessions this week</span><span role="columnheader">Meals, last 7 days</span><span role="columnheader">Weight</span><span role="columnheader">Last active</span></div>
      ${list.map(c => { const f = facts(c); return html`<a class="rrow" role="row" href="#/client/${c.user.id}"><span role="cell" class="who">${avatar(c)}<span><b>${c.user.name}</b><small>${f.p?.name || 'No plan yet'}</small></span>${statusPill(c)}</span>
        <span role="cell" data-l="Sessions">${f.wk ? html`${chain(f.wk.done.length, f.wk.planned.length, `${f.wk.done.length} of ${f.wk.planned.length}`)}<small>${f.wk.done.length} of ${f.wk.planned.length}</small>` : '–'}</span>
        <span role="cell" data-l="Meals"><b>${pct(f.food)}</b></span><span role="cell" data-l="Weight"><b>${f.weight ? f.weight.toFixed(1) + ' kg' : '–'}</b>${f.change != null ? html`<small>${signed(f.change)} in a week</small>` : ''}</span><span role="cell" data-l="Active">${ago(f.active)}</span></a>`; })}</div></section>`}
    ${old.length ? html`<details class="more"><summary>Past clients (${old.length})</summary><ul class="card list">${old.map(c => html`<li><a class="linkrow" href="#/client/${c.user.id}/membership">${avatar(c)}<span><b>${c.user.name}</b></span>${icon('right', 'go')}</a></li>`)}</ul></details>` : ''}
    ${S.demo ? html`<p class="foot"><button data-do="demoReset">Reset the demo</button></p>` : ''}</div>`;
}

/* ---------- One client ---------- */
const full = new WeakSet(); // clients whose whole history has been fetched
function client(id, tab = 'overview') {
  const c = find(id);
  if (!c) return html`${head('Not found', '', '#/clients')}`;
  if (!full.has(c)) { full.add(c); call('GET', '/client/' + id).then(r => { c.docs = r.docs; c.user = r.user; if (!document.activeElement?.matches('input,textarea,select') && !$('#sheet').open) render(); }).catch(e => { full.delete(c); toast(e.message); }); }
  const f = facts(c), tabs = [['overview', 'Overview'], f.p?.train && ['training', 'Training'], f.p?.eat && ['food', 'Food'], ['checkins', 'Check-ins'], ['membership', 'Membership']].filter(Boolean);
  const cur = tabs.some(t => t[0] === tab) ? tab : 'overview';
  return html`${head(c.user.name, doc(c, 'profile')?.goal || 'No goal added yet', '#/clients', statusPill(c))}<div class="page page--wide">
    <nav class="ctabs" aria-label="${c.user.name}">${tabs.map(([k, l]) => html`<a href="#/client/${id}/${k}" ${k === cur ? 'aria-current=page' : ''}>${l}</a>`)}</nav>${{ overview, training, food, checkins, membership }[cur](c, f)}</div>`;
}
function overview(c, f) {
  const fl = flags(c), logs = doneLogs(docs(c, 'log')), note = doc(c, 'private')?.text || '', noP = doc(c, 'profile')?.noPhotos;
  queueMicrotask(() => { document.querySelectorAll('[data-photo] .pose').forEach(p => { p.innerHTML = silhouette(p.parentElement.dataset.photo); }); loadPhotos('/photo/' + c.user.id, c.docs); });
  const missing = photosNeeded(c.docs);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today(), -i - 1)).map(d => doc(c, 'day', d)).filter(Boolean), avg = k => { const v = days.map(d => d[k]).filter(x => x != null); return v.length ? sum(v) / v.length : null; };
  return html`<div class="cols"><div>
    ${fl.length ? html`<ul class="card list needlist">${fl.map(n => html`<li><a class="linkrow" href="${n.href}">${icon(n.icn, 'lead')}<span><b>${n.text}</b></span>${icon('right', 'go')}</a></li>`)}</ul>` : ''}
    <dl class="stats stats--card">${f.wk ? html`<div><dt>Sessions this week</dt><dd>${f.wk.done.length}<small> of ${f.wk.planned.length}</small></dd></div>` : ''}${f.food != null ? html`<div><dt>Meals ticked, 7 days</dt><dd>${pct(f.food)}</dd></div>` : ''}<div><dt>Sleep, 7 days</dt><dd>${avg('sleep')?.toFixed(1) ?? '–'}<small> h</small></dd></div><div><dt>Water, 7 days</dt><dd>${avg('water')?.toFixed(1) ?? '–'}<small> L</small></dd></div></dl>
    <section><div class="sec-head"><h2>Body weight</h2></div>${weightPanel(c.docs, 'kg')}</section></div>
    <div><section><div class="sec-head"><h2>Your notes</h2></div><div class="card pad"><textarea id="pnote" rows="4" data-change="saveNote" data-id="${c.user.id}" aria-label="Private notes about ${c.user.name}" placeholder="Only you see this. Injuries, likes, what to change next.">${note}</textarea></div></section>
    ${logs[0] ? html`<section><div class="sec-head"><h2>Last workout</h2><a href="#/client/${c.user.id}/training">All training</a></div><ul class="card list"><li><button class="linkrow" data-do="openLog" data-id="${c.user.id}" data-log="${logs[0].id}"><span><b>${logs[0].data.name}</b><span>${ago(logDate(logs[0]))}, ${logs[0].data.minutes} min</span></span>${icon('right', 'go')}</button></li></ul></section>` : ''}
    <section><div class="sec-head"><h2>Starting photos</h2>${noP ? '' : html`<span>${3 - missing.length} of 3</span>`}</div>${noP ? html`<div class="card pad row-between"><p>Not needed for ${firstName(c.user.name)}.</p><button class="btn btn--small btn--line" data-do="needPhotos" data-id="${c.user.id}" data-v="">Ask for them</button></div>` : html`<div class="shots shots--sm">${PHOTOS.map(v => html`<div class="shot" data-photo="${v}"><span class="pose"></span><span class="shot-label">${missing.includes(v) ? 'No ' + v + ' yet' : v[0].toUpperCase() + v.slice(1)}</span></div>`)}</div>
      ${missing.length ? html`<p class="muted small">${firstName(c.user.name)} sees a reminder on their Today screen until all three are in. <button class="linkbtn" data-do="needPhotos" data-id="${c.user.id}" data-v="1">Not needed for this client</button></p>` : ''}`}</section></div></div>`;
}
let weekSel = {};
function training(c, f) {
  const p = f.program, logs = docs(c, 'log'), id = c.user.id;
  if (!p) return html`${empty('No program yet', 'Paste one from your Google Sheet, load a saved one, or build it here.')}<a class="btn wide-sm" href="#/program/${id}">Add a program</a>`;
  const now = clampWeek(p, weekNumber(p)), w = weekSel[id] || now, wk = weekSessions(p, logs, addDays(monday(p.start), (w - 1) * 7)), ph = phaseFor(p, w);
  return html`<div class="card pad row-between"><div><b>${p.name}</b><p class="muted">${weekNumber(p) < 1 ? `Starts ${nice(p.start)}` : `Week ${now} of ${lastWeek(p)}, started ${nice(p.start)}`}</p></div><a class="btn btn--small btn--line" href="#/program/${id}">${icon('edit')} Edit program</a></div>
    <div class="weeks" role="group" aria-label="Pick a week">${Array.from({ length: lastWeek(p) }, (_, i) => i + 1).map(n => { const s = weekSessions(p, logs, addDays(monday(p.start), (n - 1) * 7)); return html`<button id="cw-${n}" class="${s.done.length >= s.planned.length ? 'full' : ''}" aria-pressed="${String(n === w)}" data-do="coachWeek" data-id="${id}" data-n="${n}"><small>Week</small>${n}${n === now ? html`<i>Now</i>` : ''}</button>`; })}</div>
    <div class="cols"><section><div class="sec-head"><h2>${ph.name}</h2><span>${wk.done.length} of ${wk.planned.length} done</span></div><ul class="card list">${ph.days.map((d, i) => { const l = wk.isDone(d); return html`<li><button class="linkrow" ${l ? '' : 'disabled'} data-do="openLog" data-id="${id}" data-log="${l?.id || ''}"><span class="tick ${l ? 'on' : ''}">${l ? icon('check') : i + 1}</span><span><b>${d.name}</b><span>${l ? `${dayName(logDate(l))}, ${l.data.minutes} min${l.data.note ? ', left a note' : ''}` : 'Not done'}</span></span>${l ? icon('right', 'go') : ''}</button></li>`; })}</ul></section>
    <section><div class="sec-head"><h2>Strength</h2></div>${strengthPanel(c.docs, 'kg')}</section></div>`;
}
function food(c, f) {
  const d = f.diet, id = c.user.id;
  if (!d) return html`${empty('No meal plan yet', 'Paste your Diet Plan tab from Google Sheets and it fills in here.')}<a class="btn wide-sm" href="#/diet/${id}">Add a meal plan</a>`;
  const days = Array.from({ length: 14 }, (_, i) => addDays(today(), -i));
  return html`<div class="card pad row-between"><div><b>${d.targets.kcal || '–'} kcal, ${d.targets.p || '–'} g protein</b><p class="muted">${d.targets.c || '–'} g carbs, ${d.targets.f || '–'} g fat, ${d.targets.water || '–'} L water</p></div><a class="btn btn--small btn--line" href="#/diet/${id}">${icon('edit')} Edit meal plan</a></div>
    <section><div class="sec-head"><h2>Last 14 days</h2></div><div class="card roster roster--food" role="table" aria-label="Food, last 14 days"><div class="rrow rhead" role="row"><span role="columnheader">Day</span><span role="columnheader">Meals ticked</span><span role="columnheader">Calories</span><span role="columnheader">Protein</span></div>${days.map(x => { const dd = doc(c, 'day', x), t = eaten(d, x, dd); return html`<div class="rrow" role="row"><span role="cell"><b>${x === today() ? 'Today' : nice(x, { weekday: 'short', day: 'numeric', month: 'short' })}</b>${dd?.extras?.length ? html`<small>+ ${dd.extras.map(e => e.name).join(', ')}</small>` : ''}</span><span role="cell" data-l="Meals">${pct(adherence(d, x, dd))}</span><span role="cell" data-l="kcal">${t.kcal ? Math.round(t.kcal).toLocaleString('en-GB') : '–'}</span><span role="cell" data-l="Protein">${t.p ? Math.round(t.p) + ' g' : '–'}</span></div>`; })}</div></section>`;
}
const replyBox = (c, key, had) => html`<form data-submit="sendReply" data-id="${c.user.id}" data-key="${key}" class="reply"><textarea name="text" rows="3" maxlength="3000" required aria-label="Reply to ${c.user.name}" placeholder="Write your reply">${had || ''}</textarea><button class="btn btn--small">${had ? 'Update reply' : 'Send reply'}</button></form>`;
let editing = '';
const checkinCard = (c, x, withName) => { const r = doc(c, 'reply', 'checkin:' + x.id), prev = docs(c, 'checkin').filter(y => y.id < x.id).sort((a, b) => b.id.localeCompare(a.id))[0], key = 'checkin:' + x.id;
  const change = x.data.weight && prev?.data.weight ? x.data.weight - prev.data.weight : null;
  return html`<article class="card pad ci">${withName ? html`<header class="ci-who">${avatar(c)}<a href="#/client/${c.user.id}"><b>${c.user.name}</b></a><span class="muted">Check-in, ${nice(x.data.date || x.id)}</span></header>` : html`<h3>Week of ${nice(x.id)}</h3>`}${answers(x.data, 'kg')}${change != null ? html`<p class="muted small">${Math.abs(change) < 0.05 ? 'Same weight as' : `${change < 0 ? 'Down' : 'Up'} ${Math.abs(change).toFixed(1)} kg since`} the last check-in.</p>` : ''}${x.data.note ? quote(firstName(c.user.name), x.data.note) : ''}
    ${r && editing !== c.user.id + key ? html`${quote('You', r.text, true)}<button class="linkbtn" data-do="editReply" data-k="${c.user.id + key}">Edit reply</button>` : replyBox(c, key, r?.text)}</article>`; };
const checkins = c => { const l = docs(c, 'checkin').sort((a, b) => b.id.localeCompare(a.id)); return l.length ? html`<div class="narrow stack">${l.map(x => checkinCard(c, x))}</div>` : empty('No check-ins yet', `${firstName(c.user.name)} gets a prompt every Sunday.`); };

function inbox() {
  const cs = active().flatMap(c => unanswered(c).map(x => ({ at: x.data.date || x.id, card: checkinCard(c, x, true) }))), ls = active().flatMap(c => notesWaiting(c).map(l => ({ at: logDate(l), card: html`<article class="card pad ci"><header class="ci-who">${avatar(c)}<a href="#/client/${c.user.id}"><b>${c.user.name}</b></a><span class="muted">${l.data.name}, ${nice(logDate(l))}</span></header>${quote(firstName(c.user.name), l.data.note)}<button class="linkbtn" data-do="openLog" data-id="${c.user.id}" data-log="${l.id}">See the workout</button>${replyBox(c, 'log:' + l.id)}</article>` })));
  const all = [...cs, ...ls].sort((a, b) => a.at.localeCompare(b.at));
  return html`${head('Replies', all.length ? `${all.length} waiting, oldest first` : 'All caught up')}<div class="page"><div class="stack">${all.length ? all.map(x => x.card) : empty('Nothing waiting', 'New check-ins and workout notes land here.')}</div></div>`;
}
function membership(c) {
  const m = doc(c, 'membership') || { plan: 'performance', currency: 'AUD', status: 'active', start: today() }, saved = !!doc(c, 'membership'), f = membershipFacts(m), p = doc(c, 'profile') || {}, id = c.user.id;
  const opt = (v, l, cur) => html`<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`;
  return html`<div class="cols"><form class="card pad stack" data-submit="saveMembership" data-id="${id}"><h3>Membership</h3>
      <label>Plan<select name="plan">${Object.entries(PLANS).map(([k, v]) => opt(k, v.name, m.plan))}</select></label>
      <div class="two"><label>Currency<select name="currency">${['AUD', 'USD', 'EUR'].map(x => opt(x, x, m.currency))}</select></label><label>Started<input type="date" name="start" value="${m.start}" required></label></div>
      <div class="two"><label>Status<select name="status">${opt('active', 'Active', m.status)}${opt('due', 'Payment due', m.status)}${opt('paused', 'Paused', m.status)}${opt('ending', 'Ending', m.status)}</select></label><label>Ends (if ending)<input type="date" name="ends" value="${m.ends || ''}"></label></div>
      <label class="check"><input type="checkbox" name="founding" ${m.founding ? 'checked' : ''}><span class="tick">${icon('check')}</span>Founding member, 20% off</label>
      <label class="check"><input type="checkbox" name="locked" ${m.locked ? 'checked' : ''}><span class="tick">${icon('check')}</span><span>Lock access<small>They only see their membership until you unlock it.</small></span></label>
      <label>Their goal<input name="goal" value="${p.goal || ''}" maxlength="160" placeholder="100 kg down to 85 kg"></label>
      <label>Starting weight (kg)<input name="startWeight" inputmode="decimal" value="${p.startWeight || ''}"></label>
      <label>Your WhatsApp number, shown to this client (optional)<input name="whatsapp" inputmode="tel" value="${m.whatsapp || ''}" placeholder="+33 6 12 34 56 78"></label>
      <label>Stripe billing link (optional)<input name="billing" type="url" value="${m.billing || ''}" placeholder="https://billing.stripe.com/..."></label>
      <button class="btn">Save</button></form>
    <div class="stack">${saved ? html`<div class="card pad"><h3>Right now</h3><p>${f.p.name}, ${money(f.price, f.cur)} a month.</p><p class="muted">${f.inMin ? `Month ${f.month} of the 3-month minimum, which ends ${nice(f.minEnd)}.` : `Past the minimum. Month ${f.month}.`} ${m.status === 'active' ? `Next payment ${nice(f.next)}.` : ''}</p></div>` : ''}
      <div class="card pad"><h3>Login</h3><p class="muted">${c.user.email}</p><button class="btn btn--line wide mt" data-do="invite" data-id="${id}">${c.user.status === 'invited' ? 'Get a new invite link' : 'Get a new password link'}</button></div>
      <div class="card pad"><h3>When they finish</h3>${c.user.status === 'archived' ? html`<p class="muted">Archived. They can’t sign in.</p><div class="stack mt"><button class="btn btn--line" data-do="archive" data-id="${id}" data-to="active">Bring them back</button><button class="btn btn--danger" data-do="askDelete" data-id="${id}">Delete everything</button></div>` : html`<p class="muted">Archiving signs them out and keeps their history.</p><button class="btn btn--line wide mt" data-do="archive" data-id="${id}" data-to="archived">Archive ${firstName(c.user.name)}</button>`}</div></div></div>`;
}

/* ---------- Program editor ---------- */
let draft = null; // { key, program, kind }
const blankDay = n => ({ id: uid(), name: `Day ${n}`, warmup: '', exercises: [blankEx()] });
const blankEx = () => ({ id: uid(), tag: '', name: '', sets: '3 x 10', load: '', rest: 90, note: '', demo: '' });
function openDraft(kind, id) {
  const key = kind + ':' + id;
  if (draft?.key === key) return draft;
  const src = kind === 'template' ? S.templates.find(t => t.id === id)?.data : doc(find(id), 'program');
  draft = { key, kind, id, program: src ? clone(src) : null, phase: src && src.start ? Math.max(0, src.phases.indexOf(phaseFor(src, clampWeek(src, weekNumber(src))))) : 0, dirty: false };
  return draft;
}
function programs() {
  return html`${head('Programs', 'Saved programs you can load for any client', '', html`<button class="btn btn--small" data-do="newTemplate">${icon('plus')} New</button>`)}<div class="page">${S.templates.length ? html`<ul class="card list">${S.templates.map(t => html`<li><a class="linkrow" href="#/template/${t.id}"><span><b>${t.data.name}</b><span>${lastWeek(t.data)} weeks, ${Math.max(...t.data.phases.map(p => p.days.length))} days a week</span></span>${icon('right', 'go')}</a></li>`)}</ul>` : empty('No saved programs', 'Paste one from Google Sheets, or save a client’s program from its edit screen.')}</div>`;
}
function programEditor(kind, id) {
  const c = kind === 'program' && find(id);
  if (kind === 'program' && !c) return clients();
  const d = openDraft(kind, id), back = c ? `#/client/${id}/training` : '#/programs', P = d.program;
  if (!P) return html`${head('Add a program', c ? `For ${c.user.name}` : '', back)}<div class="page"><section class="card pad stack"><h3>Paste from Google Sheets</h3><p class="muted">Open the program tab, select all the rows, copy, then paste here. Phases, days, supersets, sets and loads fill in by themselves.</p>${pasteForm('pasteProgram')}</section>
    ${kind === 'program' ? html`<section class="card pad stack"><h3>Load a saved one</h3>${sourceList(id)}</section>` : ''}<section class="card pad stack"><h3>Start from scratch</h3><button class="btn btn--line" data-do="blankProgram">Build it here</button></section></div>`;
  const ph = P.phases[d.phase] || P.phases[0], pi = P.phases.indexOf(ph);
  return html`${head(c ? firstName(c.user.name) + '’s program' : 'Saved program', '', back)}<div class="page page--ed"><section class="card pad stack"><label>Program name<input id="pn" value="${P.name}" data-input="edProg" data-f="name"></label>
      ${c ? html`<label>Week 1 starts<input id="ps" type="date" value="${P.start || ''}" data-change="edProg" data-f="start"></label>` : ''}</section>
    <div class="row-between wrap">${seg(P.phases.map((x, i) => [String(i), `Weeks ${x.from}–${x.to}`]), String(pi), 'pickPhase')}<button class="btn btn--small btn--line" data-do="addPhase">${icon('plus')} Add a block</button></div>
    <section class="card pad stack"><label>Block name<input id="phn" value="${ph.name}" data-input="edPhase" data-f="name"></label><div class="two"><label>From week<input id="phf" inputmode="numeric" value="${ph.from}" data-change="edPhase" data-f="from"></label><label>To week<input id="pht" inputmode="numeric" value="${ph.to}" data-change="edPhase" data-f="to"></label></div>${P.phases.length > 1 ? html`<button class="linkbtn danger" data-do="dropPhase">Remove this block</button>` : ''}</section>
    ${ph.days.map((day, di) => html`<section class="card ed-day" data-day="${di}"><header class="pad"><label>Day ${di + 1}<input id="dn-${day.id}" value="${day.name}" data-input="edDay" data-f="name"></label><label>Warm-up<input id="dw-${day.id}" value="${day.warmup}" data-input="edDay" data-f="warmup" placeholder="Bike 5 min, light sets"></label></header>
      <div class="ed-head" aria-hidden="true"><span>Order</span><span>Exercise</span><span>Sets x reps</span><span>Load or cue</span><span>Rest (sec)</span></div>
      ${day.exercises.map((e, i) => { const n = parseSets(e.sets).length; const f = (k, l, ph2, mode = '') => html`<label class="f-${k}"><span>${l}</span><input id="e-${e.id}-${k}" value="${e[k] ?? ''}" data-input="edEx" data-f="${k}" data-i="${i}" placeholder="${ph2}" ${mode ? 'inputmode=numeric' : ''} autocomplete="off"></label>`; return html`<div class="ed-ex">${f('tag', 'Order', 'A1')}${f('name', 'Exercise', 'Back Squat')}${f('sets', 'Sets x reps', '4 x 8')}${f('load', 'Load or cue', 'Moderate')}${f('rest', 'Rest (sec)', '90', 'n')}<div class="ed-tools"><button class="iconbtn" data-do="moveEx" data-i="${i}" data-n="-1" aria-label="Move ${e.name} up" ${i ? '' : 'disabled'}>${icon('up')}</button><button class="iconbtn flip" data-do="moveEx" data-i="${i}" data-n="1" aria-label="Move ${e.name} down" ${i < day.exercises.length - 1 ? '' : 'disabled'}>${icon('up')}</button><button class="iconbtn" data-do="exMore" data-i="${i}" aria-label="More for ${e.name}">${icon('edit')}</button><button class="iconbtn" data-do="dropEx" data-i="${i}" aria-label="Remove ${e.name}">${icon('close')}</button></div></div>`; })}
      <div class="pad row-between"><button class="linkbtn" data-do="addEx">${icon('plus')} Add exercise</button>${ph.days.length > 1 ? html`<button class="linkbtn danger" data-do="dropDay">Remove day</button>` : ''}</div></section>`)}
    <button class="btn btn--line wide" data-do="addDay">${icon('plus')} Add a day</button><p class="muted small">Give two exercises the same letter, like A1 and A2, and the app runs them as a superset.</p>
    <div class="savebar"><button class="btn" data-do="saveProgram">Save${c ? ` for ${firstName(c.user.name)}` : ''}</button>${c ? html`<button class="btn btn--line" data-do="saveAsTemplate">Save a copy</button>` : html`<button class="btn btn--line" data-do="askDropTemplate">Delete</button>`}<button class="btn btn--quiet" data-do="replaceProgram">Paste a new one</button></div></div>`;
}
const sourceList = id => { const src = [...S.templates.map(t => ({ k: 't:' + t.id, n: t.data.name, s: 'Saved program' })), ...active().filter(c => c.user.id !== id && doc(c, 'program')).map(c => ({ k: 'c:' + c.user.id, n: doc(c, 'program').name, s: 'From ' + c.user.name }))];
  return src.length ? html`<ul class="list">${src.map(s => html`<li><button class="linkrow" data-do="useSource" data-k="${s.k}"><span><b>${s.n}</b><span>${s.s}</span></span>${icon('right', 'go')}</button></li>`)}</ul>` : html`<p class="muted">Nothing saved yet.</p>`; };
const pasteForm = action => html`<form data-submit="${action}" class="stack"><textarea name="text" rows="7" required aria-label="Paste your rows here" placeholder="Paste your rows here" class="mono"></textarea><button class="btn">Read it</button></form>`;

/* ---------- Meal plan editor ---------- */
let food2 = null;
function dietEditor(id) {
  const c = find(id);
  if (!c) return clients();
  if (food2?.id !== id) food2 = { id, diet: clone(doc(c, 'diet') || null) };
  const D = food2.diet, back = `#/client/${id}/food`;
  if (!D) return html`${head('Add a meal plan', `For ${c.user.name}`, back)}<div class="page"><section class="card pad stack"><h3>Paste from Google Sheets</h3><p class="muted">Copy your Diet Plan tab and paste it here. Then you can paste the Recipes tab on the next screen.</p>${pasteForm('pasteDiet')}</section>
    ${active().some(x => x !== c && doc(x, 'diet')) ? html`<section class="card pad stack"><h3>Copy from another client</h3><ul class="list">${active().filter(x => x !== c && doc(x, 'diet')).map(x => html`<li><button class="linkrow" data-do="copyDiet" data-id="${x.user.id}"><span><b>${x.user.name}</b><span>${doc(x, 'diet').targets.kcal} kcal, ${doc(x, 'diet').meals.length} meals</span></span>${icon('right', 'go')}</button></li>`)}</ul></section>` : ''}
    <section class="card pad stack"><h3>Start from scratch</h3><button class="btn btn--line" data-do="blankDiet">Build it here</button></section></div>`;
  const t = D.targets, week = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return html`${head(`${firstName(c.user.name)}’s meal plan`, '', back)}<div class="page page--ed"><section class="card pad"><h3>Daily targets</h3><div class="five">${[['kcal', 'Calories'], ['p', 'Protein (g)'], ['c', 'Carbs (g)'], ['f', 'Fat (g)'], ['water', 'Water (L)']].map(([k, l]) => html`<label>${l}<input id="t-${k}" inputmode="decimal" value="${t[k] ?? ''}" data-input="edTarget" data-f="${k}"></label>`)}</div></section>
    <section><div class="sec-head"><h2>Meals</h2><button class="linkbtn" data-do="editMeal" data-id="">${icon('plus')} Add a meal</button></div>${D.slots.map(s => html`<h3 class="slot">${s}</h3><ul class="card list">${D.meals.filter(m => m.slot === s).map(m => html`<li><button class="linkrow" data-do="editMeal" data-id="${m.id}"><span><b>${m.name}</b><span>${m.kcal} kcal · ${m.p} g protein${m.ingredients ? '' : ' · no recipe yet'}</span></span>${icon('edit', 'go')}</button></li>`)}</ul>`)}</section>
    ${D.meals.length ? html`<section><div class="sec-head"><h2>The week</h2></div><div class="card scroll"><table class="wk"><thead><tr><th scope="col">Day</th>${D.slots.map(s => html`<th scope="col">${s}</th>`)}<th scope="col">kcal</th><th scope="col">Protein</th></tr></thead><tbody>${week.map(d => { const ms = D.slots.map(s => D.meals.find(m => m.id === D.week[d]?.[s]) || D.meals.find(m => m.slot === s)).filter(Boolean); return html`<tr><th scope="row">${d}</th>${D.slots.map(s => html`<td><select id="wk-${d}-${s}" aria-label="${d} ${s}" data-change="edWeek" data-d="${d}" data-s="${s}"><option value="">First option</option>${D.meals.filter(m => m.slot === s).map(m => html`<option value="${m.id}" ${D.week[d]?.[s] === m.id ? 'selected' : ''}>${m.name}</option>`)}</select></td>`)}<td>${sum(ms.map(m => m.kcal))}</td><td>${sum(ms.map(m => m.p))} g</td></tr>`; })}</tbody></table></div></section>` : ''}
    <section class="card pad"><label>Tips, one per line<textarea id="tips" rows="4" data-input="edTips">${(D.tips || []).join('\n')}</textarea></label></section>
    <div class="savebar"><button class="btn" data-do="saveDiet">Save for ${firstName(c.user.name)}</button><button class="btn btn--line" data-do="pasteMore">Paste from Sheets</button></div></div>`;
}

/* ---------- actions ---------- */
const cur = () => { const ph = draft.program.phases[draft.phase] || draft.program.phases[0]; return { ph, day: el => ph.days[+el.closest('[data-day]').dataset.day] }; };
const redo = () => { draft.dirty = true; render(); };
async function busy(el, fn) { el.disabled = true; try { await fn(); } finally { el.disabled = false; } }
on({
  newClient() { sheet('Add a client', html`<form data-submit="addClient" class="stack"><label>Name<input name="name" required maxlength="80" autocomplete="off"></label><label>Email<input name="email" type="email" required autocomplete="off" autocapitalize="none"></label><label>Plan<select name="plan">${Object.entries(PLANS).map(([k, v]) => html`<option value="${k}" ${k === 'performance' ? 'selected' : ''}>${v.name}</option>`)}</select></label><div class="two"><label>Currency<select name="currency"><option>AUD</option><option>USD</option><option>EUR</option></select></label><label>Starts<input type="date" name="start" value="${today()}" required></label></div><label class="check"><input type="checkbox" name="founding"><span class="tick">${icon('check')}</span>Founding member, 20% off</label><button class="btn">Add and get their link</button></form>`); },
  async addClient(f) {
    const e = f.elements, r = await call('POST', '/clients', { name: e.name.value.trim(), email: e.email.value.trim() });
    const m = { plan: e.plan.value, currency: e.currency.value, founding: e.founding.checked, status: 'active', start: e.start.value };
    await call('PUT', '/doc', { client: r.id, kind: 'membership', id: 'main', data: m });
    await load(); go('#/client/' + r.id); setTimeout(() => linkSheet(find(r.id), r.link), 60);
  },
  async invite(el) { const c = find(el.dataset.id); linkSheet(c, (await call('POST', `/clients/${c.user.id}/invite`)).link); },
  async copyText(el) { const t = $('#share-text').value; if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ text: t }); return; } catch (e) { if (e.name === 'AbortError') return; } } await navigator.clipboard.writeText(t); el.textContent = 'Copied'; },
  coachWeek(el) { weekSel[el.dataset.id] = +el.dataset.n; render(); },
  openLog(el) {
    const c = find(el.dataset.id), l = docs(c, 'log').find(x => x.id === el.dataset.log), r = doc(c, 'reply', 'log:' + l.id);
    sheet(l.data.name, html`<p class="muted">${c.user.name}, ${nice(logDate(l), { weekday: 'long', day: 'numeric', month: 'long' })}. ${l.data.minutes} min${l.data.feel ? `, felt ${FEEL[l.data.feel - 1].toLowerCase()}` : ''}.</p>${l.data.note ? quote(firstName(c.user.name), l.data.note) : ''}${logBody(l, 'kg')}<h3>Your reply</h3>${replyBox(c, 'log:' + l.id, r?.text)}`, { wide: true });
  },
  async sendReply(f) { const c = find(f.dataset.id); await coachSave(c, 'reply', f.dataset.key, { text: f.text.value.trim(), date: today() }); editing = ''; closeSheet(); render(); toast(`Sent to ${firstName(c.user.name)}`); },
  editReply(el) { editing = el.dataset.k; render(); },
  async saveNote(el) { await coachSave(find(el.dataset.id), 'private', 'main', { text: el.value }); toast('Note saved'); },
  async needPhotos(el) { const c = find(el.dataset.id); await coachSave(c, 'profile', 'main', { ...doc(c, 'profile'), noPhotos: !!el.dataset.v }); render(); },
  async saveMembership(f) {
    const c = find(f.dataset.id), e = f.elements, bill = e.billing.value.trim();
    if (bill && !/^https:\/\/[\w.-]*stripe\.com\//.test(bill)) throw new Error('The billing link needs to be a Stripe link.');
    if (e.status.value === 'ending' && !e.ends.value) throw new Error('Add the date their plan ends.');
    await coachSave(c, 'membership', 'main', { ...doc(c, 'membership'), plan: e.plan.value, currency: e.currency.value, start: e.start.value, status: e.status.value, ends: e.ends.value || null, founding: e.founding.checked, locked: e.locked.checked, whatsapp: e.whatsapp.value.trim(), billing: bill });
    await coachSave(c, 'profile', 'main', { ...doc(c, 'profile'), goal: e.goal.value.trim(), startWeight: num(e.startWeight.value) });
    render(); toast('Saved');
  },
  async archive(el) { const c = find(el.dataset.id); c.user = (await call('PUT', '/client/' + c.user.id, { status: el.dataset.to })).user; render(); toast(el.dataset.to === 'archived' ? 'Archived' : 'Welcome back'); },
  askDelete(el) { const c = find(el.dataset.id); confirmSheet(`Delete ${c.user.name}?`, 'This removes their login, workouts, food, check-ins and photos for good. It can’t be undone.', 'Delete everything', 'deleteClient', { id: c.user.id }); },
  async deleteClient(el) { await call('DELETE', '/client/' + el.dataset.id); S.clients = S.clients.filter(c => c.user.id !== el.dataset.id); closeSheet(); go('#/clients'); toast('Deleted'); },

  newTemplate() { draft = null; go('#/template/' + uid()); },
  pasteProgram(f) { const r = parseProgram(f.text.value); if (!r) throw new Error('No exercises found in that. Copy the rows with the day headings and exercises, then try again.'); draft.program = { ...r.program, start: draft.program?.start || monday(today()) }; draft.phase = 0; redo(); scrollTo(0, 0); toast(`Found ${r.count} exercises over ${r.days} days. Check them, then save.`); },
  blankProgram() { draft.program = { name: 'New program', start: monday(today()), phases: [{ name: 'Block 1', from: 1, to: 4, days: [blankDay(1)] }] }; redo(); },
  useSource(el) { const [k, id] = el.dataset.k.split(':'); draft.program = { ...clone(k === 't' ? S.templates.find(t => t.id === id).data : doc(find(id), 'program')), start: monday(today()) }; draft.phase = 0; redo(); scrollTo(0, 0); },
  replaceProgram() { draft.program = null; redo(); scrollTo(0, 0); },
  edProg(el) { draft.program[el.dataset.f] = el.value; draft.dirty = true; },
  edPhase(el) { const { ph } = cur(), k = el.dataset.f; if (k === 'name') { ph.name = el.value; return; } ph[k] = Math.max(1, Math.min(52, parseInt(el.value, 10) || ph[k])); redo(); },
  edDay(el) { cur().day(el)[el.dataset.f] = el.value; },
  edEx(el) { const e = cur().day(el).exercises[+el.dataset.i], k = el.dataset.f; e[k] = k === 'rest' ? Math.max(0, num(el.value) || 0) : el.value; },
  pickPhase(el) { draft.phase = +el.dataset.k; render(); },
  addPhase() { const P = draft.program, l = P.phases.at(-1), days = clone(l.days).map(d => ({ ...d, id: uid(), exercises: d.exercises.map(e => ({ ...e, id: uid() })) })); P.phases.push({ name: `Block ${P.phases.length + 1}`, from: l.to + 1, to: l.to + 4, days }); draft.phase = P.phases.length - 1; redo(); toast('Copied the last block so you can change what you need'); },
  dropPhase() { draft.program.phases.splice(draft.phase, 1); draft.phase = 0; redo(); },
  addDay() { const { ph } = cur(); ph.days.push(blankDay(ph.days.length + 1)); redo(); },
  dropDay(el) { const { ph, day } = cur(); ph.days.splice(ph.days.indexOf(day(el)), 1); redo(); },
  addEx(el) { cur().day(el).exercises.push(blankEx()); redo(); },
  dropEx(el) { cur().day(el).exercises.splice(+el.dataset.i, 1); redo(); },
  moveEx(el) { const l = cur().day(el).exercises, i = +el.dataset.i, [x] = l.splice(i, 1); l.splice(i + +el.dataset.n, 0, x); redo(); },
  exMore(el) { const e = cur().day(el).exercises[+el.dataset.i]; draft.more = e; sheet(e.name || 'Exercise', html`<form data-submit="saveMore" class="stack"><label>Coaching note<textarea name="note" rows="3" maxlength="300" placeholder="Chest up, slow on the way down">${e.note}</textarea></label><label>Demo video link<input name="demo" type="url" value="${e.demo}" placeholder="https://"></label><p class="muted small">Leave the link empty and the Demo button searches YouTube for the exercise.</p><button class="btn">Done</button></form>`); },
  saveMore(f) { const url = f.demo.value.trim(); if (url && !/^https:\/\//.test(url)) throw new Error('The link needs to start with https://'); draft.more.note = f.note.value.trim(); draft.more.demo = url; closeSheet(); redo(); },
  async saveProgram(el) { await busy(el, async () => {
    const P = tidy(draft.program);
    if (draft.kind === 'template') { await call('PUT', '/doc', { kind: 'template', id: draft.id, data: P }); setLocal(S.templates, 'template', draft.id, P); draft = null; go('#/programs'); toast('Saved'); return; }
    if (!P.start) throw new Error('Pick the date week 1 starts.');
    const c = find(draft.id); await coachSave(c, 'program', 'main', P); draft = null; go(`#/client/${c.user.id}/training`); toast(`${firstName(c.user.name)} can see it now`);
  }); },
  async saveAsTemplate(el) { await busy(el, async () => { const P = { ...tidy(draft.program), start: '' }, id = uid(); await call('PUT', '/doc', { kind: 'template', id, data: P }); setLocal(S.templates, 'template', id, P); toast('Copy saved to Programs'); }); },
  askDropTemplate() { confirmSheet('Delete this program?', 'Clients who already have it keep their copy.', 'Delete', 'dropTemplate', { id: draft.id }); },
  async dropTemplate(el) { await call('DELETE', '/template/' + el.dataset.id); S.templates = S.templates.filter(t => t.id !== el.dataset.id); draft = null; closeSheet(); go('#/programs'); toast('Deleted'); },

  pasteDiet(f) { const r = parseDiet(f.text.value, food2.diet); if (!r) throw new Error('No meals found in that. Copy the rows with their headings (Slot, Meal, Calories), then try again.'); food2.diet = r.diet; closeSheet(); render(); scrollTo(0, 0); toast('Read it in. Check it, then save.'); },
  pasteMore() { sheet('Paste from Google Sheets', html`<p class="muted">Paste your Diet Plan tab to replace the meals, or your Recipes tab to add ingredients and methods to the meals already here.</p>${pasteForm('pasteDiet')}`, { wide: true }); },
  copyDiet(el) { food2.diet = clone(doc(find(el.dataset.id), 'diet')); render(); scrollTo(0, 0); },
  blankDiet() { food2.diet = { targets: { kcal: 2500, p: 180, c: 250, f: 75, water: 3 }, slots: ['Breakfast', 'Lunch', 'Snack', 'Dinner'], meals: [], week: {}, tips: [] }; render(); },
  edTarget(el) { food2.diet.targets[el.dataset.f] = num(el.value) || 0; },
  edTips(el) { food2.diet.tips = el.value.split('\n').map(s => s.trim()).filter(Boolean); },
  edWeek(el) { const w = food2.diet.week; (w[el.dataset.d] ||= {})[el.dataset.s] = el.value || undefined; render(); },
  editMeal(el) { const D = food2.diet, m = D.meals.find(x => x.id === el.dataset.id) || { id: '', slot: D.slots[0], name: '', kcal: '', p: '', c: '', f: '', prep: '', ingredients: '', method: '' };
    sheet(m.id ? 'Edit meal' : 'Add a meal', html`<form data-submit="saveMeal" data-id="${m.id}" class="stack"><label>Name<input name="name" required value="${m.name}" maxlength="80"></label><label>When<input name="slot" list="slots" required value="${m.slot}"><datalist id="slots">${D.slots.map(s => html`<option value="${s}">`)}</datalist></label><div class="four">${[['kcal', 'kcal'], ['p', 'Protein'], ['c', 'Carbs'], ['f', 'Fat']].map(([k, l]) => html`<label>${l}<input name="${k}" inputmode="decimal" value="${m[k]}"></label>`)}</div><label>Prep<input name="prep" value="${m.prep || ''}" placeholder="10 min"></label><label>Ingredients, one per line<textarea name="ingredients" rows="5">${m.ingredients}</textarea></label><label>Method, one step per line<textarea name="method" rows="5">${m.method}</textarea></label><button class="btn">Done</button>${m.id ? html`<button type="button" class="linkbtn danger" data-do="dropMeal" data-id="${m.id}">Remove this meal</button>` : ''}</form>`, { wide: true }); },
  saveMeal(f) { const D = food2.diet, e = f.elements, slot = e.slot.value.trim(), v = { slot, name: e.name.value.trim(), prep: e.prep.value.trim(), ingredients: e.ingredients.value, method: e.method.value }; for (const k of ['kcal', 'p', 'c', 'f']) v[k] = num(e[k].value) || 0; if (!D.slots.includes(slot)) D.slots.push(slot); const m = D.meals.find(x => x.id === f.dataset.id); if (m) Object.assign(m, v); else D.meals.push({ id: uid(), ...v }); closeSheet(); render(); },
  dropMeal(el) { const D = food2.diet; D.meals = D.meals.filter(m => m.id !== el.dataset.id); for (const d of Object.values(D.week)) for (const s in d) if (d[s] === el.dataset.id) delete d[s]; D.slots = D.slots.filter(s => D.meals.some(m => m.slot === s)); closeSheet(); render(); },
  async saveDiet(el) { await busy(el, async () => { if (!food2.diet.meals.length) throw new Error('Add at least one meal first.'); const c = find(food2.id); await coachSave(c, 'diet', 'main', food2.diet); food2 = null; go(`#/client/${c.user.id}/food`); toast(`${firstName(c.user.name)} can see it now`); }); },
});
function tidy(p) {
  const P = clone(p); P.name = P.name.trim() || 'Program';
  for (const ph of P.phases) { if (ph.to < ph.from) throw new Error(`“${ph.name}” ends before it starts. Check its weeks.`); for (const d of ph.days) d.exercises = d.exercises.filter(e => e.name.trim()).map(e => ({ ...e, name: e.name.trim() })); ph.days = ph.days.filter(d => d.exercises.length); }
  P.phases = P.phases.filter(ph => ph.days.length).sort((a, b) => a.from - b.from);
  if (!P.phases.length) throw new Error('Add at least one exercise first.');
  return P;
}
function linkSheet(c, link) {
  const text = `Hey ${firstName(c.user.name)}, here’s your One Better Athletic app. Open this link on your phone and choose a password: ${link}`;
  sheet(`Send this to ${firstName(c.user.name)}`, html`<p class="muted">The link works once and lasts 7 days. Only send it to ${firstName(c.user.name)}.</p><textarea id="share-text" rows="5" readonly aria-label="Message to send">${text}</textarea><button class="btn wide mt" data-do="copyText">${matchMedia('(pointer: coarse)').matches ? 'Share it' : 'Copy the message'}</button>`);
}
export { weekOf, groups };
