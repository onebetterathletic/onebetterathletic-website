// The workout screen: tick sets, rest timer, last time's numbers, finish.
import { S, allDocs, getDoc, read, save, write } from './api.js';
import { can, plan } from './access.js';
import { closeSheet, go, on, render, sheet, toast, bar, chain } from './ui.js';
import { $, ago, firstName, html, icon, readKg, showKg, sum, today, clamp } from './util.js';
import { allDays, bestOf, currentProgram, exerciseHistory, groupKind, groups, lastTime, nextLoad, norm, parseSets, setAmount, upNext, volume, weekNumber, clampWeek, weekSessions, e1rm } from './training.js';
import { watchButton } from './video.js';

const KEY = 'oba:active';
export const FEEL = ['Easy', 'Moderate', 'Hard', 'Very hard', 'Max effort'];
let A = read(KEY, null);
let finished = null;                 // summary shown after saving
const units = () => getDoc('settings')?.units || 'kg';
const store = () => { write(KEY, A); if (A) save('log', A.id, record(false)); };
export const activeWorkout = () => A && A.me === S.me?.id ? A : null;

export function beginWorkout(day) {
  const up = upNext(S.docs), program = up && allDays(up).includes(day) ? up : currentProgram(S.docs);
  const logs = allDocs('log');
  let id = today(), n = 2;
  while (logs.some(l => l.id === id && l.data.finished)) id = `${today()}-${n++}`;
  A = { me: S.me.id, id, pid: program.pid || '', dayId: day.id, name: day.name, warmup: day.warmup, cooldown: day.cooldown, week: clampWeek(program, weekNumber(program)), planned: weekSessions(program, logs).planned.length, started: Date.now(), warm: false, cool: false, open: {},
    exercises: day.exercises.map(e => ({ ...e, sets: parseSets(e.sets).map(t => ({ ...t, kg: null, got: null, done: false })), scheme: e.sets })) };
  finished = null; seen = null;
  unlockSound();
  write(KEY, A);
  go('#/workout');
}
const record = done => ({ dayId: A.dayId, pid: A.pid || '', name: A.name, week: A.week, planned: A.planned, started: A.started, finished: done, minutes: Math.max(1, Math.round(((A.last || Date.now()) - A.started) / 60000)),
  exercises: A.exercises.map(e => ({ id: e.id, name: e.name, scheme: e.scheme, sets: e.sets.map(s => s.secs ? { kg: s.kg, secs: s.got ?? s.secs, done: s.done } : { kg: s.kg, reps: s.got ?? s.reps ?? null, ...(s.unit && { unit: s.unit }), ...(s.text && s.got == null && { text: s.text }), done: s.done }) })) });

let seen = null; // last-time lookups for this workout
function history(e) {
  seen ||= {};
  if (!seen[e.id]) {
    const prev = lastTime(allDocs('log'), e.name, A.id.slice(0, 10));
    const best = Math.max(0, ...allDocs('log').filter(l => l.data.finished).flatMap(l => (l.data.exercises || []).filter(x => x.name.toLowerCase() === e.name.toLowerCase()).map(x => bestOf(x.sets))));
    seen[e.id] = { prev, best, up: nextLoad({ sets: e.scheme }, prev, units()) };
  }
  return seen[e.id];
}
/** What we suggest for a set: what they just typed, else last time (plus the step up they earned). */
function ghost(e, i) {
  for (let j = i - 1; j >= 0; j--) if (e.sets[j].kg != null) return e.sets[j].kg;
  const { prev, up } = history(e);
  const p = prev && (prev.sets[i] || prev.sets.at(-1));
  return p && p.kg != null ? p.kg + (up || 0) : null;
}
function lastLine(e) {
  const { prev } = history(e);
  if (!prev) return e.sets.some(s => s.secs || s.unit) || /body\s?weight/i.test(e.load || '') ? 'First time doing this one.' : 'First time doing this one. Start with a weight you can control.';
  const u = units(), kgs = [...new Set(prev.sets.map(s => s.kg))];
  if (kgs.length === 1) return `Last time: ${kgs[0] ? showKg(kgs[0], u) + ' ' + u + ' for ' : ''}${prev.sets.map(setAmount).join(', ')}`;
  return `Last time: ${prev.sets.map(s => `${showKg(s.kg, u) || '-'} x ${setAmount(s)}`).join(', ')}`;
}
const allSets = () => A.exercises.flatMap(e => e.sets);

export function workoutScreen() {
  if (finished) return doneScreen();
  if (!activeWorkout()) { queueMicrotask(() => go('#/train')); return ''; }
  const done = allSets().filter(s => s.done).length, total = allSets().length;
  const gs = groups(A);
  const current = gs.findIndex(g => g.items.some(e => e.sets.some(s => !s.done)));
  keepAwake();
  return html`<header class="gym-top"><button class="iconbtn" data-do="leaveWorkout" aria-label="Back, keeps your workout open">${icon('down')}</button>
      <div><b>${A.name}</b><span><span id="elapsed">${clock(Date.now() - A.started)}</span> · ${done} of ${total} sets</span></div>
      <button class="btn btn--small ${done === total ? '' : 'btn--ghost'}" data-do="askFinish">Finish</button>${bar(done, total, `${done} of ${total} sets done`)}</header>
    <main id="main" tabindex="-1" class="gym-main">
    ${allDocs('log').some(l => l.data.finished) ? '' : html`<section class="hint"><h3>Your first workout</h3><ul><li>${icon('edit')}Type the weight you used. Next time it’s filled in for you.</li><li>${icon('check')}Tap the tick after each set. Your rest timer starts by itself.</li><li>${icon('play')}Not sure how to do one? Tap Watch.</li></ul></section>`}
    ${routine('warm', 'Warm-up', A.warmup)}
    ${gs.map((g, i) => groupCard(g, i, current))}
    ${routine('cool', 'Cool-down', A.cooldown)}
    <button class="btn wide" data-do="askFinish">Finish workout</button></main>
    <div id="rest" class="rest" ${A.timer ? '' : 'hidden'}>${restBar()}</div>`;
}
const routine = (k, name, text) => text ? html`<button class="warm ${A[k] ? 'is-done' : ''}" id="${k}" data-do="tickRoutine" data-k="${k}" aria-pressed="${String(!!A[k])}"><span class="tick ${A[k] ? 'on' : ''}">${icon('check')}</span><span><b>${name}</b>${text.split('\n').map(x => html`<span>${x}</span>`)}</span></button>` : '';
function groupCard(g, i, current) {
  const complete = g.items.every(e => e.sets.every(s => s.done));
  if (complete && !A.open[g.key]) return html`<button class="gdone" id="g-${g.key}" data-do="openGroup" data-k="${g.key}"><span class="tick on">${icon('check')}</span><span>${g.items.map(e => e.name).join(' + ')}</span><small>Edit</small></button>`;
  const rest = Math.max(...g.items.map(e => e.rest || 0)), kind = groupKind(g.items);
  return html`<section class="group ${i === current ? 'is-now' : ''}" id="group-${g.key}">
    ${kind.amrap ? html`<p class="pair"><b>${kind.label}</b>. Go down the list, then start again from the top. Tick each one on your first round, and put how many rounds you got in the note at the end.</p>`
      : g.items.length > 1 ? html`<p class="pair"><b>${kind.label}</b>. One set of each, back to back${rest ? `, then rest ${restText(rest)}` : ', no rest in between'}.</p>` : ''}
    ${g.items.map(exercise)}</section>`;
}
const restText = s => s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} sec` : ''}` : `${s} sec`;
const COLUMN = { m: 'Metres', km: 'Km', laps: 'Laps', cal: 'Cals' };
function exercise(e) {
  const u = units(), { up } = history(e), timed = e.sets.some(s => s.secs), what = timed ? 'Sec' : COLUMN[e.sets[0].unit] || 'Reps';
  return html`<article class="exc" data-ex="${e.id}"><header><h2>${e.name}</h2>${watchButton(e)}</header>
    <p class="target"><b>${e.scheme || 'As written'}</b>${e.load ? html` · ${e.load}` : ''}</p>${e.note ? html`<p class="cue">${e.note}</p>` : ''}
    <p class="last">${lastLine(e)}${history(e).prev ? html` <button data-do="liftHistory" data-name="${e.name}">All</button>` : ''}</p>${up ? html`<p class="up">${icon('up')} You hit every rep last time, so go up ${showKg(up, u)} ${u}.</p>` : ''}
    <div class="sets"><div class="row rowhead"><span>Set</span><span>${u}</span><span>${what}</span><span class="sr">Done</span></div>
    ${e.sets.map((s, i) => html`<div class="row ${s.done ? 'is-done' : ''}"><span class="n">${s.type === 'drop' ? 'Drop' : i + 1}</span>
      <input id="kg-${e.id}-${i}" inputmode="decimal" autocomplete="off" data-select data-change="setKg" data-i="${i}" aria-label="${e.name}, set ${i + 1}, weight in ${u}" value="${s.kg != null ? showKg(s.kg, u) : ''}" placeholder="${showKg(ghost(e, i), u) || '–'}">
      <input id="rp-${e.id}-${i}" class="${s.text?.length > 7 ? 'long' : ''}" inputmode="numeric" autocomplete="off" data-select data-change="setReps" data-i="${i}" aria-label="${e.name}, set ${i + 1}, ${s.secs ? 'seconds' : what.toLowerCase()}" value="${s.got ?? ''}" placeholder="${s.secs || s.reps || (s.text?.length < 10 ? s.text : '–')}">
      ${s.secs && !s.done ? html`<button class="tickbtn go" id="tk-${e.id}-${i}" data-do="startWork" data-i="${i}" aria-label="Start the ${s.secs} second timer for set ${i + 1}">${icon('play')}</button>`
      : html`<button class="tickbtn ${s.done ? 'on' : ''}" id="tk-${e.id}-${i}" data-do="tickSet" data-i="${i}" aria-pressed="${String(s.done)}" aria-label="Set ${i + 1} done">${icon('check')}</button>`}</div>`)}
    </div><button class="addset" data-do="addSet">${icon('plus')} Add a set</button></article>`;
}

/* timer */
const clock = ms => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600); return (h ? h + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0'); };
const left = () => Math.max(0, Math.ceil((A.timer.end - Date.now()) / 1000));
function restBar() {
  if (!A?.timer) return '';
  const t = A.timer;
  return html`<div class="rest-fill" style="transform:scaleX(${clamp((t.end - Date.now()) / 1000 / t.total, 0, 1)})"></div>
    <div class="rest-in"><div><span>${t.kind === 'work' ? 'Go' : 'Rest'}</span><b id="rest-n">${clock(left() * 1000)}</b></div>
    ${t.kind === 'work' ? '' : html`<button data-do="restBy" data-s="-15" aria-label="15 seconds less">−15</button><button data-do="restBy" data-s="15" aria-label="15 seconds more">+15</button>`}
    <button class="btn btn--small" data-do="skipRest">${t.kind === 'work' ? 'Done' : 'Skip'}</button></div>`;
}
function setTimer(t) { A.timer = t; write(KEY, A); const r = $('#rest'); if (r) { r.hidden = !t; r.innerHTML = String(restBar()); } }
const startRest = secs => setTimer(secs ? { kind: 'rest', total: secs, end: Date.now() + secs * 1000 } : null);
export function startTicking() {
  setInterval(() => {
    if (!A) return;
    const e = $('#elapsed'); if (e) e.textContent = clock(Date.now() - A.started);
    if (!A.timer) return;
    const n = $('#rest-n'); if (n) n.textContent = clock(left() * 1000);
    const f = $('.rest-fill'); if (f) f.style.transform = `scaleX(${clamp((A.timer.end - Date.now()) / 1000 / A.timer.total, 0, 1)})`;
    if (Date.now() >= A.timer.end) endTimer(true);
  }, 250);
}
function endTimer(natural) {
  const t = A.timer;
  if (!t) return;
  if (natural && Date.now() - t.end < 5000) buzz();
  if (t.kind === 'work') { A.timer = null; const e = A.exercises.find(x => x.id === t.ex); finishSet(e, t.i); } else setTimer(null);
}
let audio;
function unlockSound() { try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch { /* no sound on this device */ } }
function buzz() {
  navigator.vibrate?.([180, 90, 180]);
  if (!audio) return;
  [0, 0.22].forEach(at => { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; o.connect(g).connect(audio.destination);
    g.gain.setValueAtTime(0.0001, audio.currentTime + at); g.gain.exponentialRampToValueAtTime(0.25, audio.currentTime + at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + at + 0.18); o.start(audio.currentTime + at); o.stop(audio.currentTime + at + 0.2); });
}
let lock = null;
async function keepAwake() { if (lock || !navigator.wakeLock || document.hidden) return; try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch { lock = null; } }
const letSleep = () => { lock?.release(); lock = null; };
document.addEventListener('visibilitychange', () => { if (!document.hidden && activeWorkout() && location.hash === '#/workout') keepAwake(); });

const exOf = el => A.exercises.find(e => e.id === el.closest('[data-ex]').dataset.ex);
function finishSet(e, i) {
  const s = e.sets[i];
  if (s.kg == null) s.kg = ghost(e, i);
  if (s.got == null) s.got = s.secs || s.reps || null;
  s.done = true; A.last = Date.now();
  const g = groups(A).find(x => x.items.includes(e));
  // In a superset, rest only starts once the round is finished.
  const roundOpen = g.items.some(x => x !== e && x.sets[i] && !x.sets[i].done);
  const more = allSets().some(x => !x.done);
  const groupDone = g.items.every(x => x.sets.every(y => y.done));
  if (groupDone) delete A.open[g.key];
  const { best } = history(e);
  const now = e1rm({ kg: s.kg, reps: s.got, secs: s.secs });
  if (best && now > best + 0.01) { seen[e.id].best = now; toast(`New best: ${e.name}, ${showKg(s.kg, units())} ${units()} x ${s.got}`); }
  navigator.vibrate?.(15);
  A.timer = null;
  store(); render();
  if (more && !roundOpen) startRest(Math.max(...g.items.map(x => x.rest || 0)));
  if (groupDone && more) $('.is-now')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
on({
  leaveWorkout: () => go('#/today'),
  tickRoutine(el) { A[el.dataset.k] = !A[el.dataset.k]; write(KEY, A); render(); },
  openGroup(el) { A.open[el.dataset.k] = true; render(); },
  setKg(el) { const e = exOf(el), i = +el.dataset.i; e.sets[i].kg = readKg(el.value, units()); store();
    e.sets.forEach((s, j) => { const n = $(`#kg-${CSS.escape(e.id)}-${j}`); if (n && s.kg == null) n.placeholder = showKg(ghost(e, j), units()) || '–'; }); },
  setReps(el) { const e = exOf(el), n = parseInt(el.value, 10); e.sets[+el.dataset.i].got = Number.isFinite(n) ? clamp(n, 0, 9999) : null; store(); },
  tickSet(el) {
    unlockSound();
    const e = exOf(el), i = +el.dataset.i;
    if (e.sets[i].done) { e.sets[i].done = false; setTimer(null); store(); render(); } else finishSet(e, i);
  },
  startWork(el) { unlockSound(); const e = exOf(el), i = +el.dataset.i, secs = e.sets[i].got || e.sets[i].secs; setTimer({ kind: 'work', ex: e.id, i, total: secs, end: Date.now() + secs * 1000 }); },
  addSet(el) { const e = exOf(el), last = e.sets.at(-1); e.sets.push({ target: last.target, reps: last.reps, secs: last.secs, unit: last.unit, text: last.text, kg: null, got: null, done: false }); A.open[groups(A).find(g => g.items.includes(e)).key] = true; store(); render(); },
  restBy(el) { A.timer.end += +el.dataset.s * 1000; A.timer.total = Math.max(A.timer.total, left()); setTimer(left() > 0 ? A.timer : null); },
  skipRest: () => endTimer(false),
  askFinish() {
    const open = allSets().filter(s => !s.done).length;
    if (open === allSets().length) return sheet('Nothing ticked yet', html`<p class="muted">Tick a set as you finish it. If you opened this by mistake, you can close the workout.</p><div class="stack mt"><button class="btn" data-do="closeSheet">Keep training</button><button class="btn btn--quiet" data-do="dropWorkout">Close this workout</button></div>`);
    sheet('How did that feel?', html`${open ? html`<p class="note-line">You have ${open} ${open === 1 ? 'set' : 'sets'} not ticked. That’s fine, they’ll show as skipped.</p>` : ''}
      <form data-submit="saveWorkout" class="stack"><fieldset class="feel"><legend class="sr">Effort</legend>${FEEL.map((l, i) => html`<label><input type="radio" name="feel" value="${i + 1}" required><span>${l}</span></label>`)}</fieldset>
      <label>Note to Calum (optional)<textarea name="note" rows="3" maxlength="1000" placeholder="Anything that hurt, felt great or got swapped"></textarea><small>${can('notes') ? `Calum replies ${plan().replies}.` : can('checkin') ? 'Calum reads these with your weekly check-in.' : 'Saved with this workout.'}</small></label>
      <button class="btn">Save workout</button><button type="button" class="btn btn--quiet" data-do="closeSheet">Keep training</button></form>`);
  },
  liftHistory(el) {
    const u = units(), h = exerciseHistory(allDocs('log')).find(x => x.key === norm(el.dataset.name));
    sheet(el.dataset.name, html`<p class="muted">What you did last time, and the times before.</p><ul class="card list">${h.sessions.slice(-8).reverse().map(x => html`<li class="exlog"><b>${ago(x.date)}</b><span class="muted">${x.scheme}</span><div class="chips">${x.sets.map(q => html`<span>${q.kg ? html`<b>${showKg(q.kg, u)}</b> x ` : ''}${setAmount(q)}</span>`)}</div></li>`)}</ul>`);
  },
  dropWorkout() { A = null; write(KEY, null); letSleep(); closeSheet(); go('#/train'); },
  saveWorkout(f) {
    seen = null;
    const pbs = A.exercises.flatMap(e => { const { best } = history(e), top = record(true).exercises.find(x => x.id === e.id).sets.filter(x => x.done).sort((a, b) => e1rm(b) - e1rm(a))[0]; return best && top && e1rm(top) > best + 0.01 ? [{ name: e.name, kg: top.kg, reps: top.reps }] : []; });
    const log = { ...record(true), feel: +f.feel.value, note: f.note.value.trim() };
    save('log', A.id, log);
    const program = currentProgram(S.docs), wk = weekSessions(program, allDocs('log'));
    finished = { log, pbs, done: wk.done.length, total: wk.planned.length };
    A = null; write(KEY, null); letSleep(); closeSheet(); $('#toast').classList.remove('show'); render(); scrollTo(0, 0);
  },
  closeDone() { finished = null; go('#/today'); },
});
function doneScreen() {
  const { log, pbs, done, total } = finished, u = units(), v = volume(log);
  return html`<main id="main" tabindex="-1" class="fin"><p class="fin-day">${log.name}</p><h1>One better.</h1>
    <div class="fin-chain">${chain(done, total, `${done} of ${total} sessions this week`)}<p>${done >= total ? `All ${total} sessions done this week, ${firstName(S.me.name)}.` : `${done} of ${total} sessions done this week.`}</p></div>
    <dl class="stats"><div><dt>Time</dt><dd>${log.minutes}<small> min</small></dd></div><div><dt>Sets</dt><dd>${sum(log.exercises.map(e => e.sets.filter(s => s.done).length))}</dd></div><div><dt>Lifted</dt><dd>${Math.round(u === 'lb' ? v * 2.20462 : v).toLocaleString('en-GB')}<small> ${u}</small></dd></div></dl>
    ${pbs.length ? html`<h2>New bests</h2><ul class="pbs">${pbs.map(p => html`<li><b>${p.name}</b><span>${showKg(p.kg, u)} ${u} x ${p.reps}</span></li>`)}</ul>` : ''}
    <p class="muted">Calum can see this workout now.</p><button class="btn wide" data-do="closeDone">Back to today</button></main>`;
}
