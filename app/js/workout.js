// The workout screen: tick sets, rest timer, last time's numbers, finish.
import { S, allDocs, getDoc, read, save, write } from './api.js';
import { can, plan } from './access.js';
import { closeSheet, go, on, render, sheet, toast, bar, chain } from './ui.js';
import { $, ago, firstName, html, icon, readKg, showKg, sum, today, clamp } from './util.js';
import { allDays, bestOf, currentProgram, exerciseHistory, groups, lastScore, lastTime, nextLoad, norm, ownWords, parseSets, scoreText, setAmount, timeline, upNext, volume, weekNumber, clampWeek, weekSessions, wodKey, e1rm } from './training.js';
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
const scores = () => Object.values(A.scores || {});
const record = done => ({ dayId: A.dayId, pid: A.pid || '', name: A.name, week: A.week, planned: A.planned, started: A.started, finished: done, minutes: Math.max(1, Math.round(((A.last || Date.now()) - A.started) / 60000)), ...(scores().length && { scores: scores() }),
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
  const gs = timeline(A);
  const current = gs.findIndex(g => g.items.some(e => e.sets.some(s => !s.done)));
  keepAwake();
  return html`<header class="gym-top"><button class="iconbtn" data-do="leaveWorkout" aria-label="Back, keeps your workout open">${icon('down')}</button>
      <div><b>${A.name}</b><span><span id="elapsed">${clock(Date.now() - A.started)}</span> · ${done} of ${total} sets</span></div>
      <button class="btn btn--small ${done === total ? '' : 'btn--ghost'}" data-do="askFinish">Finish</button>${bar(done, total, `${done} of ${total} sets done`)}</header>
    <main id="main" tabindex="-1" class="gym-main">
    ${allDocs('log').some(l => l.data.finished) ? '' : html`<section class="hint"><h3>Your first workout</h3><ul><li>${icon('edit')}Type the weight you used. Next time it’s filled in for you.</li><li>${icon('check')}Tap the tick after each set. The timer tells you when the next one starts.</li><li>${icon('play')}Not sure how to do one? Tap Watch.</li></ul></section>`}
    ${routine('warm', 'Warm-up', A.warmup)}
    ${gs.map((g, i) => groupCard(g, i, current))}
    ${routine('cool', 'Cool-down', A.cooldown)}
    <button class="btn wide" data-do="askFinish">Finish workout</button></main>
    <div id="rest" class="rest" ${A.timer ? '' : 'hidden'}>${restBar()}</div>`;
}
const routine = (k, name, text) => text ? html`<button class="warm ${A[k] ? 'is-done' : ''}" id="${k}" data-do="tickRoutine" data-k="${k}" aria-pressed="${String(!!A[k])}"><span class="tick ${A[k] ? 'on' : ''}">${icon('check')}</span><span><b>${name}</b>${text.split('\n').map(x => html`<span>${x}</span>`)}</span></button>` : '';
const running = g => A.timer?.kind === 'wod' && A.timer.key === g.key;
const SCORED = { amrap: ['Rounds', 'Extra reps'], time: ['Minutes', 'Seconds'] };
/** What to do in this group, in one or two sentences. */
function howTo(g) {
  const { kind, items, step } = g, many = items.length > 1, rest = Math.max(...items.map(e => e.rest || 0)), ladder = items.some(e => e.sets.length > 1);
  if (kind.wod === 'amrap') return 'Go down the list, then start again from the top until the time is up. Then put in how far you got.';
  if (kind.wod === 'emom') return kind.turns ? 'One exercise each minute, in order, then back to the top. Rest for whatever is left of the minute.' : `${many ? 'One set of each' : 'One set'} every minute. Rest for whatever is left of the minute.`;
  if (kind.wod === 'time') return `${kind.rounds > 1 ? `Go down the list ${kind.rounds} times` : ladder && many ? 'One set of each, then the next set of each, until it’s all done' : 'Get it all done'} as fast as you can with good form.`;
  if (step) return many ? `One set of each, back to back. A new round starts every ${step} min.` : `A new set starts every ${step} min.`;
  return many ? `One set of each, back to back${rest ? `, then rest ${restText(rest)}` : ', no rest in between'}.` : '';
}
function groupCard(g, i, current) {
  const complete = g.items.every(e => e.sets.every(s => s.done)) && !running(g), got = A.scores?.[g.key], { kind } = g;
  if (complete && !A.open[g.key]) return html`${SCORED[kind.wod] && !got ? scoreBox(g) : ''}<button class="gdone" id="g-${g.key}" data-do="openGroup" data-k="${g.key}"><span class="tick on">${icon('check')}</span><span>${got ? html`<b>${scoreText(got)}</b> ` : ''}${g.items.map(e => e.name).join(' + ')}</span><small>Edit</small></button>`;
  const text = howTo(g), was = SCORED[kind.wod] && lastScore(allDocs('log'), wodKey(g), A.id.slice(0, 10));
  return html`<section class="group ${i === current ? 'is-now' : ''}" id="group-${g.key}">
    ${text ? html`<div class="pair"><p>${kind.wod || g.items.length > 1 ? html`<b>${kind.label}</b>. ` : ''}${text}</p>${was ? html`<p class="was">Last time: ${scoreText(was)}</p>` : ''}${kind.wod && !running(g) && !complete ? html`<button class="btn btn--small" id="wod-${g.key}" data-do="startWod" data-k="${g.key}">${icon('play')} Start the clock</button>` : ''}</div>` : ''}
    ${g.items.map(exercise)}</section>${got && complete ? scoreBox(g) : ''}`;
}
/** Where they put how a timed workout went. */
const scoreBox = g => { const got = A.scores?.[g.key], [a, b] = SCORED[g.kind.wod]; return html`<form class="score" id="score-${g.key}" data-submit="saveScore" data-k="${g.key}"><b>${g.kind.wod === 'amrap' ? 'How many rounds did you get?' : 'What was your time?'}</b><div>${[['a', a], ['b', b]].map(([k, l]) => html`<label>${l}<input name="${k}" id="sc-${g.key}-${k}" inputmode="numeric" autocomplete="off" data-select value="${got?.[k] ?? ''}" placeholder="0"></label>`)}<button class="btn">Save</button></div></form>`; };
const restText = s => s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} sec` : ''}` : `${s} sec`;
const COLUMN = { m: 'Metres', km: 'Km', laps: 'Laps', cal: 'Cals' };
function exercise(e) {
  const u = units(), { up } = history(e), timed = e.sets.some(s => s.secs), what = timed ? 'Sec' : COLUMN[e.sets[0].unit] || 'Reps';
  return html`<article class="exc" data-ex="${e.id}"><header><h2>${e.name}</h2>${watchButton(e)}</header>
    <p class="target"><b>${e.scheme || 'As written'}</b>${e.load ? html` · ${e.load}` : ''}</p>${ownWords(e.note) ? html`<p class="cue">${ownWords(e.note)}</p>` : ''}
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
/** Where a timed workout is right now: what to show, how full the bar is, and `part`, which changes when it should beep. */
function wodNow(t) {
  const ms = Date.now() - t.start, all = t.mins * 60000;
  if (ms < 0) return { label: 'Get ready', time: clock(-ms + 999), full: 1, part: -1 };
  if (t.wod === 'emom') { const n = Math.floor(ms / 60000); return { label: `Minute ${Math.min(n + 1, t.mins)} of ${t.mins}${t.names.length > 1 ? `: ${t.names[n % t.names.length]}` : ''}`, time: clock(60999 - ms % 60000), full: 1 - ms % 60000 / 60000, part: n }; }
  return t.wod === 'amrap' && all ? { label: 'Time left', time: clock(all - ms + 999), full: 1 - ms / all, part: 0 } : { label: t.mins ? `${t.mins} min cap` : 'Your time', time: clock(ms), full: all ? 1 - ms / all : 1, part: 0 };
}
function restBar() {
  if (!A?.timer) return '';
  const t = A.timer, w = t.kind === 'wod' && wodNow(t);
  return html`<div class="rest-fill" style="transform:scaleX(${w ? clamp(w.full, 0, 1) : clamp((t.end - Date.now()) / 1000 / t.total, 0, 1)})"></div>
    <div class="rest-in"><div><span id="rest-l">${w ? w.label : t.kind === 'work' ? 'Go' : t.label || 'Rest'}</span><b id="rest-n">${w ? w.time : clock(left() * 1000)}</b></div>
    ${t.kind === 'rest' ? html`<button data-do="restBy" data-s="-15" aria-label="15 seconds less">−15</button><button data-do="restBy" data-s="15" aria-label="15 seconds more">+15</button>` : ''}
    ${w && t.wod === 'time' ? html`<button class="btn btn--small" data-do="wodDone">Done</button>` : html`<button class="btn btn--small" data-do="skipRest">${w ? 'Stop' : t.kind === 'work' ? 'Done' : 'Skip'}</button>`}</div>`;
}
function setTimer(t) { A.timer = t; write(KEY, A); const r = $('#rest'); if (r) { r.hidden = !t; r.innerHTML = String(restBar()); } }
const startRest = (secs, label) => setTimer(secs ? { kind: 'rest', label, total: secs, end: Date.now() + secs * 1000 } : null);
let beeped = null;
export function startTicking() {
  setInterval(() => {
    if (!A) return;
    const e = $('#elapsed'); if (e) e.textContent = clock(Date.now() - A.started);
    const t = A.timer;
    if (!t) return;
    const w = t.kind === 'wod' && wodNow(t), n = $('#rest-n'), l = $('#rest-l'), f = $('.rest-fill');
    if (n) n.textContent = w ? w.time : clock(left() * 1000);
    if (w && l && l.textContent !== w.label) l.textContent = w.label;
    if (f) f.style.transform = `scaleX(${w ? clamp(w.full, 0, 1) : clamp((t.end - Date.now()) / 1000 / t.total, 0, 1)})`;
    if (w && beeped !== null && beeped !== w.part && Date.now() < t.end) buzz();
    beeped = w ? w.part : null;
    if (Date.now() >= t.end) endTimer(true);
  }, 250);
}
function endTimer(natural) {
  const t = A.timer;
  if (!t) return;
  if (natural && Date.now() - t.end < 5000) buzz();
  if (t.kind === 'work') { A.timer = null; const e = A.exercises.find(x => x.id === t.ex); finishSet(e, t.i); }
  else if (t.kind === 'wod') { if (natural) finishWod(t.mins, 0, true); else { setTimer(null); render(); } }
  else { if (t.label) A.began = Date.now(); setTimer(null); }
}
/** The clock ran out, or they finished: everything in it is done. */
function finishWod(a, b, capped = false) {
  const t = A.timer, g = timeline(A).find(x => x.key === t.key), gap = g?.gap || 0;
  A.timer = null; A.last = Date.now();
  if (!g) { store(); render(); return; }
  g.items.forEach(e => e.sets.forEach((s, i) => { if (s.kg == null) s.kg = ghost(e, i); if (s.got == null) s.got = s.secs || s.reps || null; s.done = true; }));
  delete A.open[g.key];
  if (t.wod === 'time') (A.scores ||= {})[g.key] = { key: wodKey(g), name: g.kind.label, wod: 'time', a, b, ...(capped && { capped }) };
  store(); render();
  if (allSets().some(x => !x.done)) startRest(gap * 60, afterLabel(g));
  $(`#score-${CSS.escape(g.key)}, #g-${CSS.escape(g.key)}`)?.scrollIntoView({ block: 'center' });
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
const afterLabel = g => { const list = timeline(A), next = list[list.findIndex(x => x.key === g.key) + 1]; return next?.core ? 'Core starts in' : next?.kind.wod ? 'Next part in' : 'Next exercise in'; };
/** Rest after a round. With "New set every 4 min" it runs until the next start time, so the session keeps to Calum's clock. After the last round it's his 2 min on top. */
function restAfter(g, i, last) {
  if (!g.step) return [Math.max(...g.items.map(x => x.rest || 0))];
  const guess = sum(g.items.map(x => Math.max(45, x.sets[i]?.secs || 0))), took = A.began ? (Date.now() - A.began) / 1000 : 0; A.began = null;
  const work = took > 15 && took < g.step * 60 - 45 ? took : guess;
  return [Math.max(30, Math.round(g.step * 60 - work)) + (last ? g.gap * 60 : 0), last ? afterLabel(g) : g.items.length > 1 ? 'Next round in' : 'Next set in'];
}
function finishSet(e, i) {
  const s = e.sets[i];
  if (s.kg == null) s.kg = ghost(e, i);
  if (s.got == null) s.got = s.secs || s.reps || null;
  s.done = true; A.last = Date.now();
  const g = timeline(A).find(x => x.items.includes(e)), timing = A.timer?.kind === 'wod';
  // In a superset, rest only starts once the round is finished.
  const roundOpen = g.items.some(x => x !== e && x.sets[i] && !x.sets[i].done);
  const more = allSets().some(x => !x.done);
  const groupDone = g.items.every(x => x.sets.every(y => y.done));
  if (groupDone) delete A.open[g.key];
  const { best } = history(e);
  const now = e1rm({ kg: s.kg, reps: s.got, secs: s.secs });
  if (best && now > best + 0.01) { seen[e.id].best = now; toast(`New best: ${e.name}, ${showKg(s.kg, units())} ${units()} x ${s.got}`); }
  navigator.vibrate?.(15);
  if (!timing) A.timer = null;
  store(); render();
  if (more && !roundOpen && !timing && !g.kind.wod) startRest(...restAfter(g, i, groupDone));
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
  startWod(el) {
    unlockSound(); const g = timeline(A).find(x => x.key === el.dataset.k), { kind } = g, start = Date.now() + 10000;
    A.timer = { kind: 'wod', key: g.key, wod: kind.wod, mins: kind.mins, names: kind.turns ? g.items.map(e => e.name) : [], start, end: kind.mins ? start + kind.mins * 60000 : start + 10800000 }; beeped = null;
    write(KEY, A); render();
  },
  wodDone() { const s = Math.max(0, Math.round((Date.now() - A.timer.start) / 1000)); if (s < 1) endTimer(false); else finishWod(Math.floor(s / 60), s % 60); },
  saveScore(f) {
    const g = timeline(A).find(x => x.key === f.dataset.k), n = k => clamp(parseInt(f.elements[k].value, 10) || 0, 0, 999), a = n('a'), b = n('b');
    if (!a && !b) throw new Error('Type how you went first.');
    (A.scores ||= {})[g.key] = { key: wodKey(g), name: g.kind.label, wod: g.kind.wod, a, b: g.kind.wod === 'time' ? Math.min(b, 59) : b }; delete A.open[g.key]; store(); render();
  },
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
    ${log.scores?.length ? html`<h2>Your scores</h2><ul class="pbs">${log.scores.map(x => html`<li><b>${x.name}</b><span>${scoreText(x)}</span></li>`)}</ul>` : ''}
    ${pbs.length ? html`<h2>New bests</h2><ul class="pbs">${pbs.map(p => html`<li><b>${p.name}</b><span>${showKg(p.kg, u)} ${u} x ${p.reps}</span></li>`)}</ul>` : ''}
    <p class="muted">Calum can see this workout now.</p><button class="btn wide" data-do="closeDone">Back to today</button></main>`;
}
