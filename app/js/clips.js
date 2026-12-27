// Form videos: film a lift, send it, read Calum's tips. Comes with 1-on-1, unless Calum opens it to another plan in Settings.
import { S, allDocs, call, clipUrl, getDoc, sendVideo, setLocal } from './api.js';
import { can, lockedPanel, plan } from './access.js';
import { CLIP } from './core.js';
import { quote } from './client.js';
import { allDays, currentProgram, norm } from './training.js';
import { bar, closeSheet, confirmSheet, go, keepAwake, letSleep, on, render, seg, sheet, toast } from './ui.js';
import { $, ago, clamp, html, icon, nice, today } from './util.js';
import { shrink, warmUp } from './shrink.js';

export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const newestClips = docs => allDocs('clip', docs).sort((a, b) => b.data.at - a.data.at);

/* ---------- Watching ---------- */
const thumbs = {};
/** Pictures come one at a time, after the page is up. */
function loadThumbs() {
  for (const box of document.querySelectorAll('[data-thumb]')) {
    const id = box.dataset.thumb, show = src => { const i = new Image(); i.alt = ''; i.src = src; box.prepend(i); };
    if (!id || box.querySelector('img')) continue;
    if (thumbs[id]) show(thumbs[id]); else call('GET', `/clip/${id}/thumb`).then(r => { thumbs[id] = r.image; show(r.image); }).catch(() => {});
  }
}
export function clipThumb(x) {
  queueMicrotask(loadThumbs);
  return html`<span class="cthumb" data-thumb="${x.data.gone ? '' : x.id}">${icon(x.data.gone ? 'film' : 'play')}${x.data.gone ? '' : html`<small>${clock(x.data.secs)}</small>`}</span>`;
}
/** The video, with slow motion. `frames` adds buttons to go through it a frame at a time. */
export function clipPlayer(x, { frames = false } = {}) {
  if (x.data.gone) return html`<div class="card pad gone">${icon('film')}<p>The video was deleted after ${CLIP.days} days. The tips stay here.</p></div>`;
  return html`<div class="clipbox"><video id="clip" class="clip" src="${clipUrl(x.id)}#t=0.001" controls playsinline preload="metadata" aria-label="${x.data.exercise}, ${nice(x.data.date)}"></video>
    <div class="clipbar">${seg([['1', 'Normal'], ['0.5', 'Slow'], ['0.25', 'Slowest']], '1', 'clipSpeed')}${frames ? html`<div class="frames"><button class="btn btn--small btn--ghost" data-do="clipStep" data-n="-1" aria-label="Back one frame">${icon('left')}</button><button class="btn btn--small btn--ghost" data-do="clipStep" data-n="1" aria-label="Forward one frame">${icon('right')}</button></div>` : ''}</div></div>`;
}
/** Calum's tips. A time he wrote, like 0:12, jumps the video there. */
export const tips = (text, playable) => playable ? text.split(/(\b\d{1,2}:[0-5]\d\b)/).map((t, i) => i % 2 ? html`<button class="jump" data-do="clipJump" data-t="${t}">${t}</button>` : t) : text;
// A video that won't stream still gets one more go, fetched whole.
document.addEventListener('error', ev => {
  const v = ev.target;
  if (v?.id !== 'clip' || !v.getAttribute('src').startsWith('/api/')) return;
  const src = v.getAttribute('src').split('#')[0], sorry = text => { v.replaceWith(Object.assign(document.createElement('p'), { className: 'card pad muted', textContent: text })); };
  v.removeAttribute('src');
  fetch(src, { credentials: 'same-origin' }).then(async r => {
    if (!r.ok) throw new Error(r.status === 404 ? 'This video has been deleted. The tips stay here.' : 'The video didn’t load. Check your signal and open it again.');
    v.dataset.whole = '1'; v.src = URL.createObjectURL(await r.blob());
    v.addEventListener('error', () => sorry('This browser can’t play that clip. Try it on your phone, or in Safari.'), { once: true });
  }).catch(e => sorry(e instanceof TypeError ? 'The video didn’t load. Check your signal and open it again.' : e.message));
}, true);

/* ---------- The client's page ---------- */
const answered = x => getDoc('reply', 'clip:' + x.id);
export const clipRow = (x, href, had, on = false) => html`<li class="${on ? 'is-on' : ''}"><a class="linkrow cliprow" href="${href}">${clipThumb(x)}<span><b>${x.data.exercise}</b><span>${ago(x.data.date)}</span></span>${had ? html`<em class="pill pill--gold">Tips</em>` : x.data.gone ? '' : html`<em class="pill">Waiting</em>`}${icon('right', 'go')}</a></li>`;
const HOW = ['Stand the phone up side-on to you, at hip height, 2 to 3 metres away.', 'Get your whole body and the bar in the shot.', `Film one hard set. Up to ${CLIP.secs === 60 ? 'a minute' : `${CLIP.secs} seconds`} is plenty.`, 'Keep other people out of the shot.'];
const KEEP = `Only you and Calum can see your clips. The video deletes itself after ${CLIP.days} days, and his tips stay.`;
export function formScreen(id, seen) {
  const head = (title, sub, back) => html`<header class="head"><a class="back" href="${back}">${icon('left')} Back</a><h1>${title}</h1>${sub ? html`<p>${sub}</p>` : ''}</header>`;
  if (!can('form')) return html`${head('Form videos', '', '#/train')}<div class="page">${lockedPanel('form')}</div>`;
  const list = newestClips(), x = id && list.find(c => c.id === id);
  if (!x) return html`${head('Form videos', 'Film a lift and Calum tells you what to fix.', '#/train')}<div class="page">${jobCard() || html`<button class="btn wide" data-do="film">${icon('film')} Send a clip</button>`}
    ${list.length ? html`<ul class="card list">${list.map(c => clipRow(c, `#/form/${c.id}`, answered(c)))}</ul>` : ''}
    <section class="card pad"><h3>How to film it</h3><ul class="tips">${HOW.map(t => html`<li>${t}</li>`)}</ul></section><p class="muted small">${KEEP}</p></div>`;
  const r = answered(x);
  if (r) seen(r, 'clip:' + x.id);
  return html`${head(x.data.exercise, nice(x.data.date, { weekday: 'long', day: 'numeric', month: 'long' }), '#/form')}<div class="page">${clipPlayer(x)}
    ${r ? quote('Calum', tips(r.text, !x.data.gone), true) : html`<p class="muted">Calum watches it and puts his tips here. He replies ${plan().replies}.</p>`}${x.data.note ? quote('You', x.data.note) : ''}
    <button class="linkbtn" data-do="askDropClip" data-id="${x.id}">Delete this clip</button></div>`;
}
/** On the Train page: the last two, and a way to send another. */
export function clipsOnTrain() {
  if (!can('form')) return '';
  const list = newestClips();
  return html`<section><div class="sec-head"><h2>Form videos</h2>${list.length ? html`<a href="#/form">See all</a>` : ''}</div>${jobCard()}${list.length ? html`<ul class="card list">${list.slice(0, 2).map(c => clipRow(c, `#/form/${c.id}`, answered(c)))}</ul>` : J ? '' : html`<p class="muted">Not sure about a lift? Film it and Calum tells you what to fix.</p>`}${J ? '' : html`<button class="btn btn--line wide" data-do="film">${icon('film')} Send a clip</button>`}</section>`;
}
/** Under each exercise in a workout. */
export function filmButton(name) {
  if (!can('form')) return '';
  if (J && norm(J.exercise) === norm(name)) return html`<button class="addset" data-do="showJob">${icon('film')} ${J.step === 'stuck' ? 'Clip didn’t send' : 'Sending your clip'}</button>`;
  const sent = newestClips().some(c => c.data.date === today() && norm(c.data.exercise) === norm(name));
  return html`<button class="addset" data-do="film" data-name="${name}">${sent ? html`${icon('check')} Clip sent` : html`${icon('film')} Film for Calum`}</button>`;
}

/* ---------- Sending ---------- */
let D = null; // what they're putting together: { exercise, file, url, secs, start, note }
let J = null; // the one on its way: { step: 'ready' | 'send' | 'stuck', exercise, note, file, start, share, made, id, error, stop }
/** True while a clip is on its way, so the app doesn't restart itself in the middle. */
export const sendingClip = () => !!J || !!D?.file;
const forget = () => { if (D?.url) URL.revokeObjectURL(D.url); D = null; };
const names = () => { const p = currentProgram(S.docs); return p ? [...new Map(allDays(p).flatMap(d => d.exercises).map(e => [norm(e.name), e.name])).values()].sort((a, b) => a.localeCompare(b)) : []; };
const fileInput = label => html`${label}<input type="file" accept="video/*" class="sr" data-change="clipPicked">`;
function draftSheet() {
  const list = names(), long = D.secs > CLIP.secs + 1;
  sheet(D.fixed ? D.exercise : 'Send a clip', html`<form data-submit="sendClip" class="stack">
    ${D.fixed ? '' : html`<label>Which exercise?<select name="pick" data-change="clipExercise" required><option value="">Pick one</option>${list.map(n => html`<option ${n === D.exercise ? 'selected' : ''}>${n}</option>`)}<option value="+" ${D.other || !list.length ? 'selected' : ''}>Something else</option></select></label>
      <label id="clip-other" ${D.other || !list.length ? '' : 'hidden'}>Name it<input name="other" maxlength="80" value="${D.other ? D.exercise : ''}" data-input="clipOther" placeholder="Front squat"></label>`}
    ${D.file ? html`<video id="clip-mine" class="clip clip--small" src="${D.url}#t=0.001" controls playsinline muted preload="metadata"></video>
      ${long ? html`<label>Your clip is ${clock(D.secs)}. Slide to the minute Calum should see.<input type="range" name="start" min="0" max="${Math.floor(D.secs - CLIP.secs)}" step="1" value="${D.start}" data-input="clipStart"><small id="clip-span">${span()}</small></label>` : ''}
      <label>Anything he should look at? (optional)<textarea name="note" rows="2" maxlength="600" data-input="clipNote" placeholder="My knees cave in on the last few">${D.note}</textarea></label>
      <button class="btn">Send to Calum</button><label class="btn btn--quiet filepick">${fileInput('Use a different clip')}</label>`
    : html`<label class="btn filepick">${fileInput(html`${icon('film')} Film it or pick a clip`)}</label><ul class="tips">${HOW.map(t => html`<li>${t}</li>`)}</ul>`}
    <p class="muted small">${KEEP}</p></form>`);
}
const span = () => `From ${clock(D.start)} to ${clock(Math.min(D.secs, D.start + CLIP.secs))}`;
const doing = () => J.step === 'ready' ? 'Making it smaller' : 'Sending';
const jobBar = () => html`<div class="row-between"><b data-clip="doing">${doing()}</b><span class="muted" data-clip="pct">${Math.round(J.share * 100)}%</span></div><div data-clip="bar">${bar(J.share, 1, 'Progress')}</div>`;
const jobCard = () => !J ? '' : J.step === 'stuck' ? html`<button class="notice notice--due" data-do="showJob">${icon('film')}<span><b>${J.exercise} didn’t send</b>${J.error}</span>${icon('right', 'go')}</button>` : html`<button class="card pad jobcard" data-do="showJob"><b>${J.exercise}</b>${jobBar()}</button>`;
function jobSheet() {
  sheet(J.exercise, html`<div id="clip-job" class="stack">${J.step === 'stuck' ? html`<p>${J.error}</p><button class="btn" data-do="retryClip">Try again</button><button class="btn btn--quiet" data-do="stopClip">Throw it away</button>`
    : html`${jobBar()}<p class="muted">You can carry on in the app. Just don’t close it until this is done.</p><button class="btn btn--line" data-do="closeSheet">Carry on</button><button class="btn btn--quiet" data-do="stopClip">Stop sending</button>`}</div>`);
}
/** Redraws whatever shows the job, without touching something they're typing in. */
function redraw() {
  const inSheet = $('#sheet').open && $('#clip-job');
  if (inSheet) { if (J) jobSheet(); else closeSheet(); }
  if (!document.activeElement?.matches('#app input, #app textarea, #app select')) render();
}
function progress(share) {
  if (!J) return;
  J.share = clamp(share, 0, 1);
  const pct = `${Math.round(J.share * 100)}%`;
  document.querySelectorAll('[data-clip=pct]').forEach(n => { n.textContent = pct; });
  document.querySelectorAll('[data-clip=bar] span').forEach(n => { n.style.width = pct; });
}
async function run() {
  const job = J, { signal } = job.stop = new AbortController(), mine = f => (...a) => { if (J === job) f(...a); };
  keepAwake();
  try {
    if (!job.made) { job.step = 'ready'; job.share = 0; redraw(); job.made = await shrink(job.file, { start: job.start, progress: mine(progress), signal }); job.file = null; }
    if (J !== job) return;
    job.step = 'send'; job.share = 0; redraw();
    const { blob, type, secs, thumb } = job.made, about = { exercise: job.exercise, note: job.note, secs: Math.round(secs * 10) / 10 };
    for (let again = false; ; again = true) {
      job.id ||= (await call('POST', '/clip', { ...about, type, thumb, size: blob.size })).id;
      try { await sendVideo(job.id, blob, mine(progress), signal); break; }
      catch (e) { if (e.status !== 404 || again) throw e; job.id = ''; } // it sat too long and lost its place, so take a new one
    }
    if (J !== job) return;
    thumbs[job.id] = thumb;
    setLocal(S.docs, 'clip', job.id, { ...about, date: today(), at: Date.now() });
    J = null; redraw(); toast(`Sent. Calum’s tips on your ${job.exercise} will show up here`);
  } catch (e) {
    if (J !== job || e.name === 'AbortError') return;
    console.warn(e);
    job.offline = e.status === 0; job.step = 'stuck'; job.error = job.offline ? 'No connection right now. Your clip is safe here, so keep the app open and try again.' : e.message;
    redraw();
  } finally { if (location.hash !== '#/workout') letSleep(); }
}
addEventListener('online', () => { if (J?.step === 'stuck' && J.offline) run(); });

on({
  film(el) { if (J) return jobSheet(); const { name } = el.dataset; forget(); D = { exercise: name || '', fixed: !!name, other: false, file: null, url: '', secs: 0, start: 0, note: '' }; warmUp(); draftSheet(); },
  showJob() { if (J) jobSheet(); },
  clipExercise(el) { D.other = el.value === '+'; D.exercise = D.other ? '' : el.value; const o = $('#clip-other'); o.hidden = !D.other; if (D.other) $('input', o).focus(); },
  clipOther(el) { D.other = true; D.exercise = el.value.trim(); },
  clipNote(el) { D.note = el.value; },
  clipStart(el) { D.start = +el.value; $('#clip-span').textContent = span(); $('#clip-mine').currentTime = D.start; },
  async clipPicked(el) {
    const file = el.files[0]; el.value = '';
    if (!file) return;
    if (D.url) URL.revokeObjectURL(D.url);
    Object.assign(D, { file, url: URL.createObjectURL(file), secs: 0, start: 0 });
    D.secs = await new Promise(done => { const v = document.createElement('video'); v.preload = 'metadata'; v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? v.duration : 0); v.onerror = () => done(0); setTimeout(() => done(0), 4000); v.src = D.url; });
    draftSheet();
  },
  sendClip() {
    if (!D.exercise) throw new Error('Pick which exercise it is.');
    if (!D.file) throw new Error('Film it or pick a clip first.');
    const { exercise, note, file, start } = D;
    J = { exercise, note: note.trim(), file, start, share: 0, step: 'ready', id: '', made: null }; forget(); jobSheet(); run();
  },
  retryClip() { if (J?.step === 'stuck') run(); },
  stopClip() { const j = J; J = null; j?.stop?.abort(); closeSheet(); redraw(); },
  askDropClip(el) { confirmSheet('Delete this clip?', 'The video and Calum’s tips on it go for good.', 'Delete it', 'dropClip', { id: el.dataset.id }); },
  async dropClip(el) { const { id } = el.dataset; await call('DELETE', '/clip/' + id); S.docs = S.docs.filter(d => !(d.kind === 'clip' && d.id === id) && !(d.kind === 'reply' && d.id === 'clip:' + id)); closeSheet(); go('#/form'); toast('Clip deleted'); },
  clipSpeed(el) { const v = $('#clip'); if (!v) return; v.playbackRate = v.defaultPlaybackRate = +el.dataset.k; el.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String(b === el))); if (v.paused) v.play().catch(() => {}); },
  clipStep(el) { const v = $('#clip'); if (!v) return; v.pause(); v.currentTime = clamp(v.currentTime + +el.dataset.n / 30, 0, v.duration || 0); },
  clipJump(el) { const v = $('#clip'), [m, s] = el.dataset.t.split(':'); if (!v) return; v.pause(); v.currentTime = +m * 60 + +s; v.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); },
});
