// Calum's side: who needs him today, replies, programs, videos, settings, and the program and meal plan editors.
// Each client's own page lives in profile.js.
import { S, call, coachSave, load, saveShared } from './api.js';
import { addNotes, addSpot, blockWith, canMove, joined, markBlocks, place, replaceWeeks, setTiming, takeOut, twinAt, twinDay, weeksOf, withoutDays } from './blocks.js';
import { CLIP, FEATURES, PLANS, planWith } from './core.js';
import { cost, lines, recipeGaps, shoppingList } from './food.js';
import { quote } from './client.js';
import { clientSheet, dietPicks, dropSaved, getWhole, GROUPS, hasWhole, LEVELS, programShelves, programTitle, saveDietPlan, saveTemplate, shape, showOnly, wholeDiet, wholeProgram, withoutShelf } from './library.js';
import { dietCards, dietPage, dropMealAlone, mealsPage, pickMeal, savedMeal, saveMealAlone } from './diets.js';
import { photoOf, PHOTOS, photoUrl, thumb } from './mealpics.js';
import { summary } from './pack.js';
import { cellsFromHtml, parseDiet, parseProgram, toText } from './parse.js';
import { logsIn, profile, showBlock } from './profile.js';
import { clipCard } from './review.js';
import { active, avatar, checkinCard, clipsWaiting, doc, docs, facts, find, flags, notesWaiting, pct, planOf, replyBox, setEditing, signed, statusPill, unanswered } from './roster.js';
import { STARTER_DIETS, STARTER_PROGRAMS } from './sample.js';
import { allDays, blocks, clampWeek, coreLast, currentProgram, groupKind, groups, isCore, lastWeek, logDate, ownWords, phaseFor, plainName, spotWords, stepOf, weekNumber, weeksText } from './training.js';
import { bar, chain, closeSheet, confirmSheet, empty, go, on, render, route, seg, sheet, toast } from './ui.js';
import { $, addDays, ago, clone, CURRENCY, diffDays, firstName, html, icon, monday, nice, num, sum, today, uid } from './util.js';
import { videos } from './videos.js';

export function coachTabs() {
  const n = sum(active().map(c => unanswered(c).length + notesWaiting(c).length + clipsWaiting(c).length));
  return [{ id: 'clients', label: 'Clients', icon: 'clients', match: ['client', 'program', 'diet'] }, { id: 'inbox', label: 'Replies', icon: 'inbox', badge: n || '' }, { id: 'programs', label: 'Programs', icon: 'book', match: ['template', 'dietplan'] },
    { id: 'videos', label: 'Videos', icon: 'play' }, { id: 'settings', label: 'Settings', icon: 'gear' }];
}
/** On a computer every client is one click away in the sidebar, with a dot on anyone who needs him. */
export const coachSide = ([page, id]) => html`<div class="side"><p>Clients</p>${active().map(c => { const n = flags(c).filter(x => x.rank < 3).length; return html`<a href="#/client/${c.user.id}" ${['client', 'program', 'diet'].includes(page) && id === c.user.id ? 'aria-current=page' : ''}>${avatar(c)}<span>${c.user.name}</span>${n ? html`<i title="Needs you"></i>` : ''}</a>`; })}<button data-do="newClient">${icon('plus')} Add client</button></div>`;
export function coachScreen([page, a, b, d]) {
  if (page === 'client') return profile(a, b, d);
  if (page === 'inbox') return inbox();
  if (page === 'programs' && a === 'diet' && b) return dietPage(b, d);
  if (page === 'programs') return programs(a);
  if (page === 'videos') return videos();
  if (page === 'settings') return settings();
  if (page === 'program' && (b === 'add' || b === 'swap')) return pickBlock(a, b, +d || 0);
  if (page === 'program' || page === 'template') return programEditor(page, a);
  if (page === 'diet' || page === 'dietplan') return dietEditor(page, a);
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
  const vs = active().flatMap(c => clipsWaiting(c).map(x => ({ at: x.data.date, card: html`<div>${wait(x.data.date)}${clipCard(c, x)}${promise(c)}</div>` })));
  const all = [...cs, ...ls, ...vs].sort((a, b) => a.at.localeCompare(b.at));
  return html`${head('Replies', all.length ? `${all.length} waiting, oldest first` : 'All caught up')}<div class="page page--wide">${all.length ? html`<div class="replies">${all.map(x => x.card)}</div>` : empty('Nothing waiting', 'New check-ins, workout notes and form videos land here.')}</div>`;
}

/* ---------- Settings ---------- */
const gb = n => n < 1e6 ? 'Nothing' : n < 1e8 ? `${Math.round(n / 1e6)} MB` : `${Math.round(n / 1e8) / 10} GB`;
function settings() {
  const plans = Object.keys(PLANS).map(k => planWith({ plan: k }, S.shared));
  return html`${head('Settings')}<div class="page page--wide"><form data-submit="savePlans" class="card pad stack"><div><h2>What each plan gets</h2><p class="muted">Tick what opens in the app on each plan. Anything left off stays in view with a lock. Tapping it says it isn’t in their plan and which plan has it.</p></div>
      <div class="scroll"><table class="tbl plans"><thead><tr><th scope="col">In the app</th>${plans.map(p => html`<th scope="col">${p.name}</th>`)}</tr></thead><tbody>${Object.entries(FEATURES).map(([k, l]) => html`<tr><th scope="row">${l}</th>${plans.map(p => html`<td><label class="check"><input type="checkbox" name="${p.key}:${k}" ${p.can[k] ? 'checked' : ''}><span class="tick">${icon('check')}</span><span class="sr">${p.name} gets ${l}</span></label></td>`)}</tr>`)}
        <tr><th scope="row">How often you reply<small>Clients read it as “Calum replies …”</small></th>${plans.map(p => html`<td><textarea name="${p.key}:replies" rows="3" maxlength="80" aria-label="How often you reply to ${p.name}">${p.replies}</textarea></td>`)}</tr></tbody></table></div><button class="btn">Save plans</button></form>
    <div class="cols"><form data-submit="saveContact" class="card pad stack"><h2>Your links</h2><label>Your WhatsApp number<input name="whatsapp" inputmode="tel" value="${S.shared.whatsapp || ''}" placeholder="+33 6 12 34 56 78"><small>Only clients whose plan has WhatsApp can see it.</small></label>
      <label>Stripe billing page<input name="billing" type="url" value="${S.shared.billing || ''}" placeholder="https://billing.stripe.com/p/login/..."><small>Where clients update their card and get invoices.</small></label><button class="btn">Save links</button></form>
    <div class="card pad stack"><h2>Your login</h2><p class="muted">${S.me.email}</p>${S.demo ? html`<p class="muted">In the real app you change your password and sign out here.</p>` : html`<button class="btn btn--line" data-do="askPassword">Change my password</button><button class="btn btn--quiet" data-do="signOut">Sign out</button>`}</div>
    ${S.space ? html`<div class="card pad stack"><h2>Space for form videos</h2>${bar(S.space.used, S.space.max, 'Space used')}<p><b>${gb(S.space.used)} used</b> of the ${gb(S.space.max)} the app allows itself.</p><p class="muted">Cloudflare gives you 10 GB free, and the app stops taking clips at ${gb(S.space.max)}, so this never costs you anything. Each video deletes itself after ${CLIP.days} days. Your tips stay.</p></div>` : ''}</div></div>`;
}

/* ---------- Program editor ---------- */
let draft = null; // { key, program, kind }
export const unsavedProgram = () => !!draft?.dirty;
let fresh = false; // true when he's loading the next program rather than editing this one
const blankDay = n => ({ id: uid(), name: `Session ${n}`, warmup: '', cooldown: '', exercises: [blankEx()] });
const EVERY = [2, 3, 4, 5, 6], RESTS = [0, 30, 45, 60, 90, 120, 180, 240];
/** When the next set starts. The first exercise of a letter decides it for the whole group, so the start times always add up. */
function timing(day, i) {
  const e = day.exercises[i], { items } = groups(day).find(g => g.items.includes(e)), kind = groupKind(items), step = stepOf(items), rest = Math.max(...items.map(x => x.rest || 0)), row = (v, text, on) => html`<option value="${v}" ${on ? 'selected' : ''}>${text}</option>`, some = (list, n) => list.includes(n) ? list : [...list, n].sort((a, b) => a - b);
  return html`<label class="f-rest"><span>Timing</span>${items[0] !== e ? html`<output>With ${isCore(e) ? 'the core' : items[0].tag}</output>` : kind.wod ? html`<output>${{ amrap: 'AMRAP', emom: 'EMOM', time: 'For time' }[kind.wod]}${kind.mins ? `, ${kind.mins} min` : ''}</output>`
    : html`<select id="e-${e.id}-rest" data-change="edTiming" data-i="${i}">${isCore(e) ? '' : some(EVERY, step || 3).map(n => row(`every:${n}`, `Every ${n} min`, step === n))}${some(RESTS, step ? 0 : rest).map(n => row(`rest:${n}`, n ? `Rest ${n} sec` : 'No rest', !step && rest === n))}</select>`}</label>`;
}
const blankEx = () => ({ id: uid(), tag: '', name: '', sets: '3 x 10', load: '', rest: 90, note: '', demo: '', fresh: true });
let opening = '';
function openDraft(kind, id) {
  const key = kind + ':' + id;
  if (draft?.key === key) return draft;
  if (kind === 'template' && !hasWhole(kind, id) && S.templates.some(t => t.id === id)) {
    if (opening !== id) { opening = id; wholeProgram(id).then(render, e => { toast(e.message); go('#/programs'); }).finally(() => { opening = ''; }); }
    return null;
  }
  const src = kind === 'template' ? getWhole(kind, id) : doc(find(id), 'program');
  draft = { key, kind, id, undo: [], program: src && !fresh ? markBlocks(clone(src)) : null, phase: src && src.start ? Math.max(0, src.phases.indexOf(phaseFor(src, clampWeek(src, weekNumber(src))))) : 0, dirty: false };
  return draft;
}
/** True when every week is written out on its own, like his long programs. */
const weekly = P => P.phases.length > 1 && P.phases.every(x => x.from === x.to);
const starters = () => STARTER_PROGRAMS.map(t => ({ id: t.id, p: t.make() })).filter(t => !S.templates.some(x => x.data.name === t.p.name));
const SHELF_TABS = [['', 'Training', 'Your programs, in 4-week blocks', 'newTemplate'], ['diet', 'Diets', 'Your base diet plans. Open one to go through it, then give it to a client.', 'newDietPlan'], ['meals', 'Meals', 'Every recipe in one place', 'newSaved']];
function programs(tab = '') {
  const [cur, , sub, act] = SHELF_TABS.find(t => t[0] === tab) || SHELF_TABS[0];
  const training = () => S.templates.length ? programShelves() : html`${empty('No saved programs', 'Paste one from Google Sheets, or save a client’s program from its edit screen.')}${starters().length ? html`<section><div class="sec-head"><h2>From your Google Sheets</h2></div><ul class="card list">${starters().map(t => html`<li><button class="linkrow" data-do="addStarter" data-id="${t.id}"><span><b>${t.p.name}</b><span>${shape(summary(t.p))}. Tap to save it here, then edit it how you like</span></span>${icon('plus', 'go')}</button></li>`)}</ul></section>` : ''}`;
  return html`${head('Programs', sub, '', html`<button class="btn btn--small" data-do="${act}">${icon('plus')} New</button>`)}<div class="page page--wide"><nav class="ctabs" aria-label="Programs">${SHELF_TABS.map(([k, l]) => html`<a href="#/programs${k && '/' + k}" ${k === cur ? 'aria-current=page' : ''}>${l}</a>`)}</nav>
    ${cur === 'diet' ? dietCards() : cur === 'meals' ? mealsPage() : training()}</div>`;
}
/** Choosing a block to add to a client's program, or to swap in for the one that starts in week `from`. */
function pickBlock(id, what, from) {
  const c = find(id), P = c && doc(c, 'program');
  if (!P) return programEditor('program', id);
  const plan = blockPlan(c, what, from), name = firstName(c.user.name);
  return html`${head(what === 'add' ? 'Add a block' : 'Swap the block', plan.over ? `${name}’s program has finished, so this starts a new one.` : `${what === 'add' ? 'It goes in' : 'The new one goes in'} from week ${plan.from}, ${nice(plan.date, { weekday: 'long', day: 'numeric', month: 'long' })}.${plan.after ? ' The blocks after it move along.' : ''} ${name}’s logged workouts stay.`, `#/client/${id}/program`)}<div class="page page--wide">${programShelves({ label: `${what === 'add' ? 'Add to' : 'Use for'} ${name}`, act: 'takeBlock' })}</div>`;
}
/** Where a block goes. A block they've already trained in keeps its weeks up to this one, so nothing they logged is lost. */
function blockPlan(c, what, start) {
  const P = doc(c, 'program'), last = lastWeek(P), now = weekNumber(P), date = w => addDays(monday(P.start), (w - 1) * 7);
  if (now > last) return { over: true };
  if (what === 'add') return { from: last + 1, to: last, date: date(last + 1) };
  const b = blocks(P).find(x => start >= x.from && start <= x.to) || blocks(P).at(-1), from = now < b.from ? b.from : logsIn(c, b) ? now + 1 : now;
  return { from, to: Math.max(b.to, from - 1), date: date(from), after: b.to < last };
}
function programEditor(kind, id) {
  const c = kind === 'program' && find(id);
  if (kind === 'program' && !c) return clients();
  const d = openDraft(kind, id), back = c ? `#/client/${id}/program` : '#/programs';
  if (!d) return html`${head('Saved program', '', back)}<div class="page">${empty('Opening it', 'Long programs take a second.')}</div>`;
  const P = d.program;
  const others = !P && c ? sourceList(id) : '';
  if (!P) return html`${head(fresh && c ? 'A different program' : 'Add a program', c ? `For ${c.user.name}${fresh ? currentProgram(c.docs)?.start > today() ? '. It takes the place of the one that hasn’t started yet.' : '. The one they’re on moves to their past programs, with everything they logged on it.' : ''}` : '', back)}<div class="page page--wide">${c && S.templates.length ? programShelves({ label: `Use for ${firstName(c.user.name)}`, act: 'startWith' }) : ''}<div class="sec-head"><h2>${c && S.templates.length ? 'Or bring one in' : 'Bring one in'}</h2></div><section class="card pad stack"><h3>Paste from Google Sheets</h3><p class="muted">Open the program tab, select all the rows, copy, then paste here. Blocks, days, supersets, sets, loads and your YouTube links fill in by themselves.</p>${pasteForm('pasteProgram')}</section>
    ${others ? html`<section class="card pad stack"><h3>Copy from another client</h3>${others}</section>` : ''}<section class="card pad stack"><h3>Start from scratch</h3><button class="btn btn--line" data-do="blankProgram">Build it here</button></section></div>`;
  const ph = P.phases[d.phase] || P.phases[0], pi = P.phases.indexOf(ph), parts = blocks(P), part = parts.find(x => x.phases.includes(ph)), byWeek = part.phases.length > 1, all = byWeek && !d.alone, title = x => ph.block?.name && x.name ? x.name : weeksText(x.from, x.to);
  return html`${head(c ? firstName(c.user.name) + '’s program' : programTitle(P), c || !P.type ? '' : `Block ${P.part || 1}, ${shape(summary(P))}`, back)}<div class="page page--ed"><section class="card pad stack">${c ? '' : html`<div class="formgrid"><label>Section<select id="pg" data-change="edShelf" data-f="group">${[['', 'Your own'], ...GROUPS.map(g => [g, g])].map(([v, l]) => html`<option value="${v}" ${(P.group || '') === v ? 'selected' : ''}>${l}</option>`)}</select></label>${P.group ? html`<label>Program<input id="pt" value="${P.type || ''}" data-change="edShelf" data-f="type" placeholder="Male Hypertrophy" maxlength="60"></label><label>Level<select id="pl" data-change="edShelf" data-f="level">${['', ...LEVELS].map(l => html`<option value="${l}" ${(P.level || '') === l ? 'selected' : ''}>${l || 'All levels'}</option>`)}</select></label><label>Block number<input id="pb" inputmode="numeric" value="${P.part || 1}" data-change="edShelf" data-f="part"></label>` : ''}</div>`}${c || !P.type ? html`<label>Program name<input id="pn" value="${P.name}" data-input="edProg" data-f="name"></label>` : ''}
      ${c ? html`<label>Week 1 starts<input id="ps" type="date" value="${P.start || ''}" data-change="edProg" data-f="start"><small>${doc(c, 'program') && doc(c, 'program').pid !== P.pid ? 'Pick a later Monday and they finish the one they’re on first.' : 'Best on a Monday. Weeks run Monday to Sunday.'}</small></label>` : ''}<label>Notes they can read, one per line<textarea id="pnotes" rows="2" data-input="edNotes">${(P.notes || []).join('\n')}</textarea></label></section>
    ${parts.length > 1 ? html`<nav class="blockstrip" aria-label="Blocks">${parts.map(x => html`<button data-do="pickPhase" data-k="${P.phases.indexOf(x.phases[0])}" id="edb-${x.from}" aria-pressed="${String(x === part)}"><b>${title(x)}</b><small>${weeksText(x.from, x.to)}</small></button>`)}</nav>` : ''}
    <div class="row-between wrap">${byWeek ? html`<div class="wraps">${seg(part.phases.map(x => [String(P.phases.indexOf(x)), weeksText(x.from, x.to)]), String(pi), 'pickPhase')}</div>` : html`<p class="phase-name">${weeksText(ph.from, ph.to)}</p>`}<div class="row-between"><button class="linkbtn" data-do="addPhase">${icon('plus')} ${byWeek ? 'Add a week' : 'Add a block'}</button>${P.phases.length > 1 ? html`<button class="linkbtn danger" data-do="dropPhase">Remove ${byWeek ? 'this week' : 'this block'}</button>` : ''}</div></div>
    ${byWeek ? html`<section class="card pad reach"><div><b>${all ? `Changes go to all ${part.phases.length} weeks` : `Changes stay in week ${ph.from}`}</b><p class="muted">${all ? `Names, order, adding, removing, warm-ups and notes change the whole block. Sets and loads change week ${ph.from}.` : 'The other weeks stay as they are.'}</p></div>${seg([['all', 'Whole block'], ['one', 'This week only']], all ? 'all' : 'one', 'reach')}</section>` : html`<section class="card pad stack"><label>Block name<input id="phn" value="${ph.name}" data-input="edPhase" data-f="name"></label><div class="two"><label>From week<input id="phf" inputmode="numeric" value="${ph.from}" data-change="edPhase" data-f="from"></label><label>To week<input id="pht" inputmode="numeric" value="${ph.to}" data-change="edPhase" data-f="to"></label></div></section>`}
    ${ph.days.map((day, di) => html`<section class="card ed-day" data-day="${di}"><header class="pad"><label>Session ${di + 1}<input id="dn-${day.id}" value="${day.name}" data-input="edDay" data-f="name"></label>${[['warmup', 'Warm-up, one thing per line', 'Bike 5 min\nLight sets'], ['cooldown', 'Cool-down, one thing per line', 'Hamstring stretch 2 x 30 sec']].map(([k, l, ph2]) => html`<label>${l}<textarea id="d-${k}-${day.id}" rows="${Math.min(7, Math.max(2, (day[k] || '').split('\n').length))}" data-input="edDay" data-f="${k}" placeholder="${ph2}">${day[k] || ''}</textarea></label>`)}</header>
      <div class="ed-head" aria-hidden="true"><span>Order</span><span>Exercise</span><span>Sets x reps</span><span>Load or cue</span><span>Timing</span></div>
      ${day.exercises.map((e, i) => { const f = (k, l, ph2, mode = '') => html`<label class="f-${k}"><span>${l}</span><input id="e-${e.id}-${k}" value="${e[k] ?? ''}" data-input="edEx" data-f="${k}" data-i="${i}" placeholder="${ph2}" ${mode ? 'inputmode=numeric' : ''} autocomplete="off"></label>`; return html`<div class="ed-ex">${f('tag', 'Order', 'A1')}${f('name', 'Exercise', 'Back Squat')}${f('sets', 'Sets x reps', '4 x 8')}${f('load', 'Load or cue', 'Weighted')}${timing(day, i)}<div class="ed-tools"><button class="iconbtn" id="up-${e.id}" data-do="moveEx" data-i="${i}" data-n="-1" aria-label="Move ${e.name} up" ${canMove(day.exercises, i, -1) ? '' : 'disabled'}>${icon('up')}</button><button class="iconbtn flip" id="dn-${e.id}" data-do="moveEx" data-i="${i}" data-n="1" aria-label="Move ${e.name} down" ${canMove(day.exercises, i, 1) ? '' : 'disabled'}>${icon('up')}</button><button class="iconbtn" data-do="exMore" data-i="${i}" aria-label="More for ${e.name}">${icon('edit')}</button><button class="iconbtn" data-do="dropEx" data-i="${i}" aria-label="Remove ${e.name}">${icon('close')}</button></div></div>`; })}
      <div class="pad row-between"><button class="linkbtn" data-do="addEx">${icon('plus')} Add exercise</button>${ph.days.length > 1 ? html`<button class="linkbtn danger" data-do="dropDay">Remove session</button>` : ''}</div></section>`)}
    <button class="btn btn--line wide" data-do="addDay">${icon('plus')} Add a session</button><p class="muted small">Give two exercises the same letter, like A1 and A2, and the app runs them as a superset. Write CORE as the order and it goes last. For a timed workout, start the first exercise’s note with one of these: “As many rounds as you can in 12 min.”, “EMOM for 12 min.”, “EMOM for 12 min, one exercise each minute.”, “For time, 12 min cap.” or “3 rounds for time, 12 min cap.”</p>
    <div class="savebar"><button class="btn" data-do="saveProgram">Save${c ? ` for ${firstName(c.user.name)}` : ''}</button><button class="btn btn--line" id="undo" data-do="undoEdit" ${d.undo.length ? '' : 'disabled'}>Undo</button>${c ? html`<button class="btn btn--line" data-do="saveAsTemplate">Save a copy</button>` : html`<button class="btn btn--line" data-do="askDropTemplate">Delete</button>`}<button class="btn btn--quiet" data-do="replaceProgram">Paste a new one</button></div></div>`;
}
const sourceList = id => { const src = [...(S.templates.length ? [] : starters().map(t => ({ k: 's:' + t.id, n: t.p.name, s: 'From your Google Sheets' }))), ...active().filter(c => c.user.id !== id && doc(c, 'program')).map(c => ({ k: 'c:' + c.user.id, n: doc(c, 'program').name, s: 'From ' + c.user.name }))];
  return src.length ? html`<ul class="list">${src.map(s => html`<li><button class="linkrow" data-do="useSource" data-k="${s.k}"><span><b>${s.n}</b><span>${s.s}</span></span>${icon('right', 'go')}</button></li>`)}</ul>` : ''; };
const pasteForm = action => html`<form data-submit="${action}" class="stack"><textarea name="text" rows="7" required aria-label="Paste your rows here" placeholder="Paste your rows here" class="mono" data-paste></textarea><button class="btn">Read it</button></form>`;

/* ---------- Meal plan editor ---------- */
let food2 = null; // { key, kind, id, diet }: a client's meal plan, or one of his saved ones
function dietEditor(kind, id) {
  const c = kind === 'diet' && find(id), key = kind + ':' + id, back = c ? `#/client/${id}/food` : S.diets.some(t => t.id === id) ? `#/programs/diet/${id}` : '#/programs/diet';
  if (kind === 'diet' && !c) return clients();
  if (food2?.key !== key && !c && !hasWhole(kind, id) && S.diets.some(t => t.id === id)) {
    if (opening !== key) { opening = key; wholeDiet(id).then(render, e => { toast(e.message); go(back); }).finally(() => { opening = ''; }); }
    return html`${head('Diet plan', '', back)}<div class="page">${empty('Opening it', 'It takes a second.')}</div>`;
  }
  if (food2?.key !== key) food2 = { key, kind, id, diet: clone((c ? doc(c, 'diet') : getWhole(kind, id)) || null) };
  const D = food2.diet, copies = active().filter(x => x !== c && doc(x, 'diet')), starter = STARTER_DIETS.map(t => ({ id: t.id, d: t.make() })).filter(t => !S.diets.some(x => x.data.name === t.d.name));
  if (!D) return html`${head(c ? 'Add a meal plan' : 'New diet plan', c ? `For ${c.user.name}` : 'It stays here for you to load for any client.', back)}<div class="page">${c && S.diets.length ? html`<section class="card pad stack"><h3>Load one of your diet plans</h3><p class="muted">Change it for ${firstName(c.user.name)} before you save. Your base plan stays as it is.</p>${dietPicks('loadDiet')}</section>` : ''}
    <section class="card pad stack"><h3>Paste from Google Sheets</h3><p class="muted">Copy your Diet Plan tab and paste it here. Then paste the Recipes tab and the Shopping List tab the same way on the next screen.</p>${pasteForm('pasteDiet')}</section>
    ${copies.length ? html`<section class="card pad stack"><h3>${c ? 'Copy from another client' : 'Copy a client’s plan'}</h3><ul class="list">${copies.map(x => html`<li><button class="linkrow" data-do="copyDiet" data-id="${x.user.id}"><span><b>${x.user.name}</b><span>${doc(x, 'diet').targets.kcal} kcal, ${doc(x, 'diet').meals.length} meals</span></span>${icon('right', 'go')}</button></li>`)}</ul></section>` : ''}
    ${starter.length ? html`<section class="card pad stack"><h3>Load your starter plan</h3><ul class="list">${starter.map(t => html`<li><button class="linkrow" data-do="starterDiet" data-id="${t.id}"><span><b>${t.d.name}</b><span>${t.d.meals.length} meals with full recipes, and the shopping list</span></span>${icon('right', 'go')}</button></li>`)}</ul></section>` : ''}
    <section class="card pad stack"><h3>Start from scratch</h3><button class="btn btn--line" data-do="blankDiet">Build it here</button></section></div>`;
  const t = D.targets, week = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return html`${head(c ? `${firstName(c.user.name)}’s meal plan` : 'Diet plan', '', back)}<div class="page page--ed"><section class="card pad stack"><label>Name<input id="dname" value="${D.name || ''}" data-input="edDietName" data-f="name" maxlength="80" placeholder="Fat loss, 2,300 kcal"></label>${c ? '' : html`<label>Who it suits, only you see this<input id="dabout" value="${D.about || ''}" data-input="edDietName" data-f="about" maxlength="160" placeholder="Men cutting on early starts. No beef mince."></label>`}</section><section class="card pad"><h3>Daily targets</h3><div class="five">${[['kcal', 'Calories'], ['p', 'Protein (g)'], ['c', 'Carbs (g)'], ['f', 'Fat (g)'], ['water', 'Water (L)']].map(([k, l]) => html`<label>${l}<input id="t-${k}" inputmode="decimal" value="${t[k] ?? ''}" data-input="edTarget" data-f="${k}"></label>`)}</div></section>
    <section><div class="sec-head"><h2>Meals</h2><span class="row-between"><button class="linkbtn" data-do="fromLibrary">${icon('plus')} From your meals</button><button class="linkbtn" data-do="editMeal" data-id="">${icon('plus')} New meal</button></span></div>${D.slots.map(s => html`<h3 class="slot">${s}</h3><ul class="card list">${D.meals.filter(m => m.slot === s).map(m => html`<li><button class="linkrow" data-do="editMeal" data-id="${m.id}">${thumb(m)}<span><b>${m.name}</b><span>${m.kcal} kcal · ${m.p} g protein</span>${recipeGaps(m).length ? html`<em class="warn">Check: ${recipeGaps(m).slice(0, 3).join('. ')}</em>` : ''}</span>${icon('edit', 'go')}</button></li>`)}</ul>`)}</section>
    ${D.meals.length ? html`<section><div class="sec-head"><h2>The week</h2></div><div class="card scroll"><table class="wk"><thead><tr><th scope="col">Day</th>${D.slots.map(s => html`<th scope="col">${s}</th>`)}<th scope="col">kcal</th><th scope="col">Protein</th></tr></thead><tbody>${week.map(d => { const ms = D.slots.map(s => D.meals.find(m => m.id === D.week[d]?.[s]) || D.meals.find(m => m.slot === s)).filter(Boolean); return html`<tr><th scope="row">${d}</th>${D.slots.map(s => html`<td><select id="wk-${d}-${s}" aria-label="${d} ${s}" data-change="edWeek" data-d="${d}" data-s="${s}"><option value="">First option</option>${D.meals.filter(m => m.slot === s).map(m => html`<option value="${m.id}" ${D.week[d]?.[s] === m.id ? 'selected' : ''}>${m.name}</option>`)}</select></td>`)}<td>${sum(ms.map(m => m.kcal))}</td><td>${sum(ms.map(m => m.p))} g</td></tr>`; })}</tbody></table></div></section>` : ''}
    ${shopEditor(D)}
    <section class="card pad stack"><label>Good to know, one per line<textarea id="dnotes" rows="3" data-input="edDietNotes" placeholder="Expected rate: 0.5–0.75 kg per week">${(D.notes || []).map(([k, v]) => `${k}: ${v}`).join('\n')}</textarea></label><label>Tips, one per line<textarea id="tips" rows="4" data-input="edTips">${(D.tips || []).join('\n')}</textarea></label></section>
    <div class="savebar"><button class="btn" data-do="saveDiet">Save${c ? ` for ${firstName(c.user.name)}` : ''}</button><button class="btn btn--line" data-do="pasteMore">Paste from Sheets</button>${c && S.diets.length ? html`<button class="btn btn--line" data-do="otherDiet">Load another plan</button>` : ''}${c ? '' : html`<button class="btn btn--line" data-do="askDropDiet">Delete</button>`}</div></div>`;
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
/* A meal's photo follows its name until Calum picks another one. */
const photoNow = m => html`<img src="${photoOf(m) ? photoUrl(photoOf(m), true) : '/app/img/food.webp'}" alt="" width="64" height="64"><span><b>Photo</b><span>${m.photo === 'none' ? 'No photo of its own' : !photoOf(m) ? 'Nothing matches the name yet. Tap to pick one' : m.photo ? 'You picked this one. Tap to change it' : 'Picked from the name. Tap to change it'}</span></span>`;
function photoPicker(m) {
  const one = (key, pic, label) => html`<label title="${label}"><input type="radio" name="photo" value="${key}" data-change="mealPhoto" ${(m.photo || '') === key ? 'checked' : ''}>${pic}<span class="sr">${label}</span></label>`;
  return html`<details class="fold mpick"><summary><span id="mp-now">${photoNow(m)}</span>${icon('down', 'go')}</summary><div>${one('', html`<b>Match the name</b>`, 'Match the name')}${one('none', html`<b>No photo</b>`, 'No photo')}${PHOTOS.map(([key, name]) => one(key, html`<img src="${photoUrl(key, true)}" alt="" loading="lazy">`, name))}</div></details>`;
}
/** The recipe part of a meal's form, the same for one in a plan and one in his library. */
const mealFields = (m, when) => html`<label>Name<input name="name" required value="${m.name}" maxlength="80" data-input="mealPhoto"></label>${photoPicker(m)}${when}<div class="four">${[['kcal', 'kcal'], ['p', 'Protein'], ['c', 'Carbs'], ['f', 'Fat']].map(([k, l]) => html`<label>${l}<input name="${k}" inputmode="decimal" value="${m[k]}"></label>`)}</div><label>When to make it<input name="prep" value="${m.prep || ''}" placeholder="Batch cook 4 serves on Sunday"></label><div class="two"><label>Prep (min)<input name="prepMins" inputmode="numeric" value="${m.prepMins || ''}"></label><label>Cooking (min)<input name="cookMins" inputmode="numeric" value="${m.cookMins || ''}"></label></div><label>Ingredients for one serve, one per line<textarea name="ingredients" rows="8" placeholder="180 g chicken breast">${m.ingredients}</textarea></label><label>Method, one step per line<textarea name="method" rows="9">${m.method}</textarea></label><label>Storing it<input name="keep" value="${m.keep || ''}" placeholder="Keeps 3 days in the fridge and freezes for up to 2 months"><small>Meal prep reads this. Start with “Best eaten fresh” for a meal to make on the day.</small></label><label>Swaps<input name="swap" value="${m.swap || ''}" placeholder="Swap the chicken for prawns"></label>`;
/** What he typed. The amounts shown beside each step only hold while the ingredients and steps are the ones they were worked out from. */
function readMeal(f, old) {
  const e = f.elements, v = { name: e.name.value.trim(), prep: e.prep.value.trim(), ingredients: e.ingredients.value, method: e.method.value, keep: e.keep.value.trim(), swap: e.swap.value.trim(), photo: e.photo.value, prepMins: num(e.prepMins.value) || 0, cookMins: num(e.cookMins.value) || 0 };
  for (const k of ['kcal', 'p', 'c', 'f']) v[k] = num(e[k].value) || 0;
  if (old?.uses && (lines(old.ingredients).length !== lines(v.ingredients).length || lines(old.method).length !== lines(v.method).length)) v.uses = null;
  return v;
}
const openSavedForm = (id, m) => sheet(id ? 'Edit meal' : 'New meal', html`<form data-submit="saveSaved" data-id="${id}" class="stack">${mealFields(m, html`<label>Kind<input name="kind" value="${m.kind || ''}" list="kinds" maxlength="40"><datalist id="kinds">${['Breakfast', 'Lower carb', 'Around training', 'Before training', 'Evening and snacks', 'Your own'].map(k => html`<option value="${k}">`)}</datalist></label>`)}<p class="muted small">Plans that already have this meal keep their own copy.</p><button class="btn">Save</button>${id ? html`<button type="button" class="linkbtn danger" data-do="askDropSaved" data-id="${id}">Delete this meal</button>` : ''}</form>`, { wide: true });
function shopEditor(D) {
  if (!D.meals.length) return '';
  const l = shoppingList(D), all = l.groups.flatMap(g => g.items);
  return html`<section class="card pad stack"><div class="row-between wrap"><h3>Shopping list</h3>${l.written ? html`<button class="linkbtn" data-do="autoShop">Add it up from the meals instead</button>` : ''}</div><p class="muted">${l.written ? `${all.length} things${cost(all) ? `, about $${cost(all).toFixed(2)} a week` : ''}. If you change the meals, check this still matches.` : 'Added up from the meals by itself. Edit it here, or paste your Shopping List tab, to use your own.'}</p>
    <label>One thing per line: item | how much | used for | price. Aisle names in CAPITALS.<textarea id="shoptext" rows="12" class="mono" data-change="edShop">${shopText(l)}</textarea></label></section>`;
}

/* ---------- actions ---------- */
const cur = () => { const ph = draft.program.phases[draft.phase] || draft.program.phases[0]; return { ph, day: el => ph.days[+el.closest('[data-day]').dataset.day] }; };
const redo = () => { draft.dirty = true; render(); };
/** The other weeks an edit reaches, unless he's changing this week only. */
const otherWeeks = ph => draft.alone ? [] : blockWith(draft.program, ph).filter(w => w !== ph);
const otherDays = (ph, day) => otherWeeks(ph).map(w => twinDay(ph, w, day)).filter(Boolean);
const everyWeek = ph => { const n = otherWeeks(ph).length + 1; return n > 1 ? ` in all ${n} weeks` : ''; };
/** Keeps the program as it was, so Undo can bring it back. Typing in one box counts once. */
function remember(box = '') {
  if (box && draft.box === box) return;
  draft.box = box; draft.undo.push(JSON.stringify([draft.program, draft.phase]));
  if (draft.undo.length > 40) draft.undo.shift();
  $('#undo')?.removeAttribute('disabled');
}
/** Opens the editor on a program that isn't saved yet. */
function editNew(kind, id, program) { fresh = false; draft = { key: `${kind}:${id}`, kind, id, undo: [], phase: 0, dirty: true, program: markBlocks(program) }; go(`#/${kind}/${id}`); }
const newFor = (c, P) => ({ ...withoutShelf(clone(P)), name: P.type || P.name, pid: uid(), start: nextStart(c), phases: weeksOf(P) });
async function saveProgramFor(c, P, week, words) { await coachSave(c, 'program', 'main', P); draft = null; showBlock(c, P, week); go(`#/client/${c.user.id}/program`); toast(words); }
async function putBlock(c, P, what, start) {
  const had = doc(c, 'program'), plan = had && blockPlan(c, what, start);
  if (!had || plan.over) { editNew('program', c.user.id, newFor(c, P)); toast(`Check the start date, then save it for ${firstName(c.user.name)}`); return; }
  const next = addNotes(replaceWeeks(had, plan.from, plan.to, weeksOf(P)), P.notes);
  await saveProgramFor(c, next, plan.from, `${programTitle(P)}${P.type ? `, block ${P.part || 1}` : ''} is in from ${nice(plan.date)}`);
}
/** Which sessions of a block they get, so he can leave out a day when someone moves up. It starts with the ones they had in the last block of the same program. */
let choosing = null;
function chooseDays(c, P, then) {
  const [{ days }] = P.phases, had = doc(c, 'program'), last = had && blocks(had).at(-1), same = P.type && last?.name?.startsWith([P.type, P.level].filter(Boolean).join(', ') + ', Block'), left = same ? last.days.map(plainName) : [];
  const seen = days.map(d => { const at = left.indexOf(plainName(d)); if (at >= 0) left.splice(at, 1); return at >= 0; }), ticks = same && !left.length ? seen : days.map(() => true);
  if (days.length < 2) return then(P);
  choosing = { P, then };
  sheet(`${programTitle(P)}${P.type ? `, block ${P.part || 1}` : ''}`, html`<form data-submit="takeDays" class="stack"><p class="muted">These are the sessions ${firstName(c.user.name)} gets each week. Untick one to leave it out.</p><div>${days.map((d, i) => html`<label class="check"><input type="checkbox" name="day" value="${i}" ${ticks[i] ? 'checked' : ''}><span class="tick">${icon('check')}</span><span>${d.name}</span></label>`)}</div><button class="btn">Use these for ${firstName(c.user.name)}</button></form>`);
}
let dropping = null;
async function busy(el, fn) { el.disabled = true; try { await fn(); } finally { el.disabled = false; } }
on({
  newClient() { sheet('Add a client', html`<form data-submit="addClient" class="stack"><label>Name<input name="name" required maxlength="80" autocomplete="off"></label><label>Email<input name="email" type="email" required autocomplete="off" autocapitalize="none"></label><label>Plan<select name="plan">${Object.entries(PLANS).map(([k, v]) => html`<option value="${k}" ${k === 'performance' ? 'selected' : ''}>${v.name}</option>`)}</select></label><div class="two"><label>Currency<select name="currency">${Object.keys(CURRENCY).map(x => html`<option>${x}</option>`)}</select></label><label>Starts<input type="date" name="start" value="${today()}" required></label></div><label>Founding discount<select name="founding"><option value="0">None</option><option value="20">20% off (FOUNDING20)</option><option value="40">40% off for 3 months (FOUNDING40)</option></select></label><button class="btn">Add and get their link</button></form>`); },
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
  async savePlans(f) { await saveShared({ plans: Object.fromEntries(Object.keys(PLANS).map(p => [p, { can: Object.keys(FEATURES).filter(k => f.elements[`${p}:${k}`].checked), seen: Object.keys(FEATURES), replies: f.elements[`${p}:replies`].value.trim().replace(/\.$/, '') || PLANS[p].replies }])) }); render(); toast('Saved. It’s live for everyone now'); },
  async saveContact(f) {
    const billing = f.billing.value.trim(), wa = f.whatsapp.value.trim();
    if (billing && !/^https:\/\/[\w.-]*stripe\.com\//.test(billing)) throw new Error('The billing page needs to be a Stripe link.');
    if (wa && !/^\+\d/.test(wa)) throw new Error('Start the number with + and your country code, like +33 or +61.');
    await saveShared({ whatsapp: wa, billing }); render(); toast('Saved');
  },
  async archive(el) { const c = find(el.dataset.id); c.user = (await call('PUT', '/client/' + c.user.id, { status: el.dataset.to })).user; render(); toast(el.dataset.to === 'archived' ? 'Archived' : 'Welcome back'); },
  askDelete(el) { const c = find(el.dataset.id); confirmSheet(`Delete ${c.user.name}?`, 'This removes their login, workouts, food, check-ins, photos and form videos for good. It can’t be undone.', 'Delete everything', 'deleteClient', { id: c.user.id }); },
  async deleteClient(el) { await call('DELETE', '/client/' + el.dataset.id); S.clients = S.clients.filter(c => c.user.id !== el.dataset.id); closeSheet(); go('#/clients'); toast('Deleted'); },

  newTemplate() { draft = null; fresh = false; go('#/template/' + uid()); },
  async addStarter(el) { const P = { ...STARTER_PROGRAMS.find(x => x.id === el.dataset.id).make(), start: '' }, id = uid(); await saveTemplate(id, P); draft = null; go('#/template/' + id); toast('Saved to your programs'); },
  editProgram(el) { draft = null; fresh = false; const d = openDraft('program', el.dataset.id), w = +el.dataset.w; if (w) d.phase = Math.max(0, d.program.phases.findIndex(x => w >= x.from && w <= x.to)); go('#/program/' + el.dataset.id); },
  nextProgram(el) { draft = null; fresh = true; go('#/program/' + el.dataset.id); },
  reuseProgram(el) {
    const id = el.dataset.id, { ended, ...p } = clone(docs(find(id), 'pastprogram').map(d => d.data).sort((a, b) => b.start.localeCompare(a.start))[+el.dataset.i]);
    editNew('program', id, { ...p, pid: uid(), start: nextStart(find(id)) });
  },
  pasteProgram(f) { const r = parseProgram(f.text.value); if (!r) throw new Error('No exercises found in that. Copy the rows with the day headings and exercises, then try again.'); draft.program = markBlocks({ ...r.program, pid: uid(), start: startFor() }); draft.phase = 0; redo(); scrollTo(0, 0); toast(`Found ${r.count} exercises over ${r.days} ${r.days === 1 ? 'day' : 'days'}. Check them, then save.`); },
  blankProgram() { draft.program = { pid: uid(), name: 'New program', start: startFor(), phases: [{ name: 'Block 1', from: 1, to: 4, days: [blankDay(1)] }] }; redo(); },
  useSource(el) { const [k, id] = el.dataset.k.split(':'); remember(); draft.program = markBlocks({ ...clone(k === 's' ? STARTER_PROGRAMS.find(t => t.id === id).make() : doc(find(id), 'program')), pid: uid(), start: startFor() }); draft.phase = 0; redo(); scrollTo(0, 0); },
  async startWith(el) { const c = find(route()[1]); await busy(el, async () => chooseDays(c, await wholeProgram(el.dataset.id), P => { editNew('program', c.user.id, newFor(c, P)); scrollTo(0, 0); })); },
  async takeBlock(el) { const [, id, what, from] = route(); await busy(el, async () => chooseDays(find(id), await wholeProgram(el.dataset.id), P => putBlock(find(id), P, what, +from || 0))); },
  giveProgram(el) { clientSheet('Give it to', 'giveProgramTo', el.dataset.id, 'train', c => { const P = doc(c, 'program'), plan = P && blockPlan(c, 'add'); return !P ? 'No program yet' : plan.over ? `Finished ${P.name}` : `Goes in after ${P.name}, from ${nice(plan.date)}`; }); },
  async giveProgramTo(el) { const c = find(el.dataset.client); await busy(el, async () => chooseDays(c, await wholeProgram(el.dataset.id), async P => { closeSheet(); await putBlock(c, P, 'add'); })); },
  async takeDays(f) {
    const keep = [...f.querySelectorAll('input:checked')].map(x => +x.value), { P, then } = choosing, out = P.phases[0].days.map((_, i) => i).filter(i => !keep.includes(i));
    if (!keep.length) throw new Error('Leave at least one session ticked.');
    closeSheet(); await then(out.length ? withoutDays(P, out) : P);
  },
  async copyProgram(el) { const P = await wholeProgram(el.dataset.id); editNew('template', uid(), { ...withoutShelf(clone(P)), name: `${P.name}, copy` }); },
  askDropBlock(el) {
    const c = find(el.dataset.id), P = doc(c, 'program'), b = blocks(P).find(x => +el.dataset.w === x.from), plan = blockPlan(c, 'swap', b.from), running = plan.from > b.from; dropping = { c, plan };
    confirmSheet(running ? 'End this block after this week?' : 'Remove this block?', `${running ? `Weeks ${plan.from} to ${b.to} come out.` : `${weeksText(b.from, b.to)} come out of ${firstName(c.user.name)}’s program.`}${plan.after ? ' The blocks after it move up.' : ''} Everything they logged stays, and the block stays in your programs.`, running ? 'End it' : 'Remove it', 'dropBlock');
  },
  async dropBlock() { const { c, plan } = dropping, P = replaceWeeks(doc(c, 'program'), plan.from, plan.to); closeSheet(); await saveProgramFor(c, P, Math.min(plan.from, lastWeek(P)), 'Done'); },
  replaceProgram() { remember(); draft.program = null; redo(); scrollTo(0, 0); },
  undoEdit() { const was = draft.undo.pop(); if (!was) return; [draft.program, draft.phase] = JSON.parse(was); draft.box = ''; redo(); toast('Undone'); },
  reach(el) { draft.alone = el.dataset.k === 'one'; draft.box = ''; render(); },
  edProg(el) { remember(el.id); draft.program[el.dataset.f] = el.value; draft.dirty = true; },
  edShelf(el) {
    remember(); const P = draft.program, k = el.dataset.f;
    P[k] = k === 'part' ? Math.max(1, Math.round(num(el.value) || 1)) : el.value.trim();
    if (!P.group) draft.program = withoutShelf(P); else { P.type ||= P.name; P.part ||= 1; }
    redo();
  },
  edNotes(el) { remember(el.id); draft.program.notes = el.value.split('\n').map(x => x.trim()).filter(Boolean); draft.dirty = true; },
  edPhase(el) { const { ph } = cur(), k = el.dataset.f; remember(k === 'name' ? el.id : ''); if (k === 'name') { ph.name = el.value; draft.dirty = true; return; } ph[k] = Math.max(1, Math.min(52, parseInt(el.value, 10) || ph[k])); redo(); },
  edDay(el) {
    remember(el.id); const { ph, day } = cur(), d = day(el), k = el.dataset.f, was = d[k] || '', twins = otherDays(ph, d), mins = /, \d+ min$/;
    for (const t of twins) if (k !== 'name') { if ((t[k] || '') === was) t[k] = el.value; } else t.name = mins.test(t.name) && mins.test(el.value) ? el.value.replace(mins, t.name.match(mins)[0]) : el.value;
    d[k] = el.value; draft.dirty = true;
  },
  edEx(el) {
    remember(el.id); const { ph, day } = cur(), d = day(el), i = +el.dataset.i, e = d.exercises[i], k = el.dataset.f, v = el.value;
    for (const t of otherDays(ph, d)) { const x = t.exercises[twinAt(d, t.exercises, i)]; if (x && (k === 'name' || k === 'tag' || e.fresh)) x[k] = v; }
    e[k] = v; draft.dirty = true;
  },
  edTiming(el) {
    remember(); const { ph, day } = cur(), d = day(el), i = +el.dataset.i, [k, n] = el.value.split(':'), to = { [k]: +n };
    for (const t of otherDays(ph, d)) { const at = twinAt(d, t.exercises, i); if (at >= 0) setTiming(t, at, to); }
    setTiming(d, i, to); redo(); toast(`Timing changed${everyWeek(ph)}`);
  },
  pickPhase(el) { draft.phase = +el.dataset.k; draft.box = ''; render(); },
  addPhase() {
    remember(); const P = draft.program, { ph } = cur(), part = blockWith(P, ph), one = part.length > 1, l = one ? part.at(-1) : P.phases.at(-1), copy = { ...clone(l), days: clone(l.days).map(d => ({ ...d, id: uid(), exercises: d.exercises.map(e => ({ ...e, id: uid() })) })) };
    if (one) draft.program = replaceWeeks(P, l.to + 1, l.to, [copy]); else P.phases.push({ ...copy, name: `Block ${P.phases.length + 1}`, from: l.to + 1, to: l.to + 4 });
    draft.phase = draft.program.phases.findIndex(x => x.from === l.to + 1); redo(); toast(`Copied the last ${one ? 'week' : 'block'} so you can change what you need`);
  },
  dropPhase() { remember(); const { ph } = cur(); draft.program = replaceWeeks(draft.program, ph.from, ph.to); draft.phase = Math.min(draft.phase, draft.program.phases.length - 1); redo(); toast('Removed. The weeks after it move up'); },
  addDay() { remember(); const { ph } = cur(), day = blankDay(ph.days.length + 1); for (const w of [ph, ...otherWeeks(ph)]) w.days.push(w === ph ? day : { ...clone(day), id: uid(), exercises: [blankEx()] }); redo(); toast(`Session added${everyWeek(ph)}`); },
  dropDay(el) { remember(); const { ph, day } = cur(), d = day(el); for (const w of otherWeeks(ph)) { const t = twinDay(ph, w, d); if (t && w.days.length > 1) w.days.splice(w.days.indexOf(t), 1); } const said = everyWeek(ph); ph.days.splice(ph.days.indexOf(d), 1); redo(); toast(`Session removed${said}`); },
  addEx(el) { remember(); const { ph, day } = cur(), d = day(el); let id = ''; for (const t of [...otherDays(ph, d), d]) { const { at, tag } = addSpot(t.exercises), e = { ...blankEx(), tag, note: t.exercises.some(x => stepOf([x])) ? 'New set every 3 min.' : '' }; t.exercises.splice(at, 0, e); id = e.id; } redo(); document.getElementById(`e-${id}-name`)?.focus(); },
  dropEx(el) { remember(); const { ph, day } = cur(), d = day(el), i = +el.dataset.i, name = d.exercises[i].name; for (const t of otherDays(ph, d)) { const at = twinAt(d, t.exercises, i); if (at >= 0) takeOut(t.exercises, at); } takeOut(d.exercises, i); redo(); toast(`${name || 'Exercise'} removed${everyWeek(ph)}`); },
  moveEx(el) {
    remember(); const { ph, day } = cur(), d = day(el), i = +el.dataset.i, to = i + +el.dataset.n;
    for (const t of otherDays(ph, d)) { const a = twinAt(d, t.exercises, i), b = twinAt(d, t.exercises, to); if (a >= 0 && b >= 0 && isCore(t.exercises[a]) === isCore(t.exercises[b])) place(t.exercises, a, b); }
    place(d.exercises, i, to); redo(); toast(`Moved${everyWeek(ph)}`);
  },
  exMore(el) { const { ph, day } = cur(), d = day(el), i = +el.dataset.i, e = d.exercises[i], n = otherWeeks(ph).length + 1; draft.more = { ph, d, i }; sheet(e.name || 'Exercise', html`<form data-submit="saveMore" class="stack"><label>Coaching note<textarea name="note" rows="3" maxlength="400" placeholder="Chest up, slow on the way down">${stepOf([e]) ? ownWords(e.note) : e.note}</textarea></label><label>YouTube link, just for this program<input name="demo" type="url" value="${e.demo}" placeholder="https://"></label><p class="muted small">To set one video for every client, use the Videos page instead.</p><button class="btn">Done</button>${n > 1 ? html`<button type="button" class="btn btn--line" data-do="sameSets">Use these sets and loads in all ${n} weeks</button>` : ''}</form>`); },
  saveMore(f) {
    const url = f.demo.value.trim(), { ph, d, i } = draft.more, e = d.exercises[i]; if (url && !/^https:\/\//.test(url)) throw new Error('The link needs to start with https://');
    remember(); const typed = f.note.value.trim(), v = { note: stepOf([e]) && !spotWords(typed) ? joined(spotWords(e.note), typed) : typed, demo: url };
    for (const t of otherDays(ph, d)) { const x = t.exercises[twinAt(d, t.exercises, i)]; if (x) for (const k of ['note', 'demo']) if ((x[k] || '') === (e[k] || '')) x[k] = v[k]; }
    Object.assign(e, v); closeSheet(); redo();
  },
  sameSets() { const { ph, d, i } = draft.more, { sets, load } = d.exercises[i]; remember(); for (const t of otherDays(ph, d)) { const x = t.exercises[twinAt(d, t.exercises, i)]; if (x) Object.assign(x, { sets, load }); } const said = everyWeek(ph); closeSheet(); redo(); toast(`Same sets${said}`); },
  async saveProgram(el) { await busy(el, async () => {
    const P = tidy(draft.program);
    if (draft.kind === 'template') { await saveTemplate(draft.id, P); showOnly([`${P.type}|${P.level || ''}`, 't:' + draft.id]); draft = null; go('#/programs'); toast('Saved'); return; }
    if (!P.start) throw new Error('Pick the date week 1 starts.');
    const c = find(draft.id); await swapProgram(c, P); draft = null; fresh = false; go(`#/client/${c.user.id}/program${P.start > today() && docs(c, 'pastprogram').length ? '/next' : ''}`); toast(P.start > today() ? `Ready to go on ${nice(P.start)}` : `${firstName(c.user.name)} can see it now`);
  }); },
  async saveAsTemplate(el) { await busy(el, async () => { const P = { ...withoutShelf(tidy(draft.program)), start: '', name: `${draft.program.name} (${firstName(find(draft.id).user.name)})` }; await saveTemplate(uid(), P); toast('Copy saved to Programs'); }); },
  askDropTemplate() { confirmSheet('Delete this program?', 'Clients who already have it keep their copy.', 'Delete', 'dropTemplate', { id: draft.id }); },
  async dropTemplate(el) { await dropSaved('template', el.dataset.id); draft = null; closeSheet(); go('#/programs'); toast('Deleted'); },

  pasteDiet(f) { const r = parseDiet(f.text.value, food2.diet); if (!r) throw new Error('No meals found in that. Copy the rows with their headings (Slot, Meal, Calories), then try again.'); food2.diet = r.diet; closeSheet(); render(); scrollTo(0, 0); toast('Read it in. Check it, then save.'); },
  pasteMore() { sheet('Paste from Google Sheets', html`<p class="muted">Paste your Diet Plan tab to replace the meals, your Recipes tab to fill in the recipes, or your Shopping List tab to use that list.</p>${pasteForm('pasteDiet')}`, { wide: true }); },
  copyDiet(el) { food2.diet = clone(doc(find(el.dataset.id), 'diet')); render(); scrollTo(0, 0); },
  blankDiet() { food2.diet = { targets: { kcal: 2500, p: 180, c: 250, f: 75, water: 3 }, slots: ['Breakfast', 'Lunch', 'Snack', 'Dinner'], meals: [], week: {}, tips: [] }; render(); },
  edTarget(el) { food2.diet.targets[el.dataset.f] = num(el.value) || 0; },
  edTips(el) { food2.diet.tips = el.value.split('\n').map(s => s.trim()).filter(Boolean); },
  edWeek(el) { const w = food2.diet.week; (w[el.dataset.d] ||= {})[el.dataset.s] = el.value || undefined; render(); },
  editMeal(el) {
    const D = food2.diet, m = D.meals.find(x => x.id === el.dataset.id) || { id: '', slot: D.slots[0], name: '', kcal: '', p: '', c: '', f: '', prep: '', ingredients: '', method: '' };
    sheet(m.id ? 'Edit meal' : 'Add a meal', html`<form data-submit="saveMeal" data-id="${m.id}" class="stack">${mealFields(m, html`<label>When<input name="slot" list="slots" required value="${m.slot}"><datalist id="slots">${D.slots.map(s => html`<option value="${s}">`)}</datalist></label>`)}<button class="btn">Done</button>${m.id ? html`<div class="row-between"><button type="button" class="linkbtn" data-do="keepMeal" data-id="${m.id}">Save a copy to your meals</button><button type="button" class="linkbtn danger" data-do="dropMeal" data-id="${m.id}">Remove this meal</button></div>` : ''}</form>`, { wide: true });
  },
  mealPhoto(el) { const e = el.form.elements; $('#mp-now').innerHTML = String(photoNow({ name: e.name.value, photo: e.photo.value })); },
  saveMeal(f) {
    const D = food2.diet, slot = f.elements.slot.value.trim(), m = D.meals.find(x => x.id === f.dataset.id), v = readMeal(f, m), gaps = recipeGaps(v);
    if (!D.slots.includes(slot)) D.slots.push(slot);
    if (m) Object.assign(m, v, { slot }); else D.meals.push({ id: uid(), ...v, slot });
    closeSheet(); render(); if (gaps.length) toast(`Check it: ${gaps[0]}`);
  },
  fromLibrary: () => pickMeal(),
  /* A saved meal goes in under the part of the day he picks. */
  takeMeal(el) { const m = savedMeal(el.dataset.id); sheet(m.name, html`<p class="muted">Which meal of the day is it for?</p><ul class="card list">${food2.diet.slots.map(s => html`<li><button class="linkrow" data-do="putMeal" data-id="${el.dataset.id}" data-slot="${s}"><span><b>${s}</b></span>${icon('plus', 'go')}</button></li>`)}</ul>`); },
  putMeal(el) { const D = food2.diet, { kind, ...m } = savedMeal(el.dataset.id); D.meals.push({ ...m, id: D.meals.some(x => x.id === el.dataset.id) ? uid() : el.dataset.id, slot: el.dataset.slot }); closeSheet(); render(); toast(`${m.name} added. Pick its days in the week below.`); },
  async keepMeal(el) { const { id, slot, ...m } = food2.diet.meals.find(x => x.id === el.dataset.id); await saveMealAlone(uid(), { ...m, kind: 'Your own' }); toast('Saved to your meals'); },
  newSaved() { openSavedForm('', { name: '', kcal: '', p: '', c: '', f: '', prep: '', ingredients: '', method: '', kind: 'Your own' }); },
  editSaved(el) { openSavedForm(el.dataset.id, savedMeal(el.dataset.id)); },
  async saveSaved(f) { const old = f.dataset.id && savedMeal(f.dataset.id), m = { ...old, ...readMeal(f, old), kind: f.elements.kind.value.trim() || 'Your own' }, gaps = recipeGaps(m); delete m.id; await saveMealAlone(f.dataset.id || uid(), m); closeSheet(); render(); toast(gaps.length ? `Saved. Check it: ${gaps[0]}` : 'Saved'); },
  askDropSaved(el) { confirmSheet('Delete this meal?', 'Plans that already have it keep their copy.', 'Delete', 'dropSavedMeal', { id: el.dataset.id }); },
  async dropSavedMeal(el) { await dropMealAlone(el.dataset.id); closeSheet(); render(); toast('Deleted'); },
  dropMeal(el) { const D = food2.diet; D.meals = D.meals.filter(m => m.id !== el.dataset.id); for (const d of Object.values(D.week)) for (const s in d) if (d[s] === el.dataset.id) delete d[s]; D.slots = D.slots.filter(s => D.meals.some(m => m.slot === s)); closeSheet(); render(); },
  edDietNotes(el) { food2.diet.notes = el.value.split('\n').map(x => x.trim()).filter(Boolean).map(x => { const at = x.indexOf(':'); return at > 0 ? [x.slice(0, at).trim(), x.slice(at + 1).trim()] : ['Note', x]; }); },
  edShop(el) { const l = readShop(el.value); food2.diet.shopping = l.groups.length ? { note: food2.diet.shopping?.note || '', ...l } : null; render(); },
  autoShop() { food2.diet.shopping = null; render(); toast('Added up from the meals'); },
  edDietName(el) { food2.diet[el.dataset.f] = el.value; },
  async loadDiet(el) { const { about, ...D } = clone(await wholeDiet(el.dataset.id)); food2.diet = D; closeSheet(); render(); scrollTo(0, 0); toast('Loaded. Change what you need, then save.'); },
  otherDiet() { sheet('Load another plan', html`<p class="muted">It replaces what’s on this screen. Nothing changes for them until you save.</p>${dietPicks('loadDiet')}`); },
  newDietPlan() { food2 = null; go('#/dietplan/' + uid()); },
  async copyDietPlan(el) { const D = clone(await wholeDiet(el.dataset.id)), id = uid(); food2 = { key: 'dietplan:' + id, kind: 'dietplan', id, diet: { ...D, name: `${D.name}, copy` } }; go('#/dietplan/' + id); },
  giveDiet(el) { clientSheet('Give it to', 'giveDietTo', el.dataset.id, 'eat', c => { const d = doc(c, 'diet'); return d ? `On ${d.name || 'a meal plan'} now. This one replaces it when you save` : 'No meal plan yet'; }); },
  async giveDietTo(el) { const id = el.dataset.client, { about, ...D } = clone(await wholeDiet(el.dataset.id)); closeSheet(); food2 = { key: 'diet:' + id, kind: 'diet', id, diet: D }; go('#/diet/' + id); toast(`Change what ${firstName(find(id).user.name)} needs, then save`); },
  askDropDiet() { confirmSheet('Delete this diet plan?', 'Clients who already have it keep their copy.', 'Delete', 'dropDiet', { id: food2.id }); },
  async dropDiet(el) { await dropSaved('dietplan', el.dataset.id); food2 = null; closeSheet(); go('#/programs/diet'); toast('Deleted'); },
  starterDiet(el) { food2.diet = STARTER_DIETS.find(t => t.id === el.dataset.id).make(); render(); scrollTo(0, 0); },
  async saveDiet(el) { await busy(el, async () => { if (!food2.diet.meals.length) throw new Error('Add at least one meal first.'); if (food2.kind === 'dietplan') { if (!food2.diet.name?.trim()) throw new Error('Give it a name first.'); await saveDietPlan(food2.id, food2.diet); const id = food2.id; food2 = null; go(`#/programs/diet/${id}`); toast('Saved'); return; } const c = find(food2.id); await coachSave(c, 'diet', 'main', food2.diet); food2 = null; go(`#/client/${c.user.id}/food`); toast(`${firstName(c.user.name)} can see it now`); }); },
});
/** This Monday, or next Monday once the week is nearly over. */
const thisStart = () => { const m = monday(today()); return today() >= addDays(m, 4) ? addDays(m, 7) : m; };
/** When a new program starts: after the one they're on, or in place of one that hasn't begun. */
const nextStart = c => { const p = c && currentProgram(c.docs), end = p && addDays(monday(p.start), lastWeek(p) * 7); return p?.start > today() ? p.start : end > today() ? end : thisStart(); };
const startFor = () => draft.kind === 'program' && fresh ? nextStart(find(draft.id)) : draft.program?.start || thisStart();
/** Saves a program. If it's a different one, the old one moves to their past programs with everything they logged on it. */
async function swapProgram(c, P) {
  const old = doc(c, 'program'), logged = () => docs(c, 'log').some(l => logDate(l) >= monday(old.start) && allDays(old).some(d => d.id === l.data.dayId));
  if (old && (old.pid || '') !== (P.pid || '') && (logged() || (old.start < P.start && P.start > today()))) { // with nothing logged it still runs until the new one starts
    const last = addDays(monday(old.start), lastWeek(old) * 7 - 1), before = addDays(P.start, -1);
    await coachSave(c, 'pastprogram', `${old.start}:${old.pid || 'first'}`, { ...old, ended: last < before ? last : before });
  }
  await coachSave(c, 'program', 'main', P);
}
function tidy(p) {
  const P = clone(p); P.name = (P.type ? `${programTitle(P)}, Block ${P.part || 1}` : P.name.trim()) || 'Program';
  for (const ph of P.phases) { if (ph.to < ph.from) throw new Error(`“${ph.name}” ends before it starts. Check its weeks.`); for (const d of ph.days) { for (const k of ['warmup', 'cooldown']) d[k] = (d[k] || '').split('\n').map(x => x.trim()).filter(Boolean).join('\n'); d.exercises = coreLast(d.exercises.filter(e => e.name.trim()).map(({ fresh, ...e }) => ({ ...e, name: e.name.trim(), tag: (e.tag || '').trim().toUpperCase() }))); } ph.days = ph.days.filter(d => d.exercises.length); }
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
