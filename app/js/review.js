// Calum's side of form videos: watch a clip, write tips next to it. Built for a computer, works on a phone.
import { call, coachSave } from './api.js';
import { CLIP } from './core.js';
import { quote } from './client.js';
import { clipPlayer, clipRow, clipThumb, clock, newestClips, tips } from './clips.js';
import { avatar, clipsWaiting, doc, docs, find } from './roster.js';
import { doneLogs, logDate, norm, setAmount } from './training.js';
import { closeSheet, confirmSheet, empty, go, on, render, toast } from './ui.js';
import { $, addDays, firstName, html, icon, nice, today } from './util.js';

const drafts = {}; // tips he's typing, so a refresh doesn't lose them
let editing = '';
const tipsOn = (c, x) => doc(c, 'reply', 'clip:' + x.id);
/** What they lifted that day for the exercise in the clip. */
function liftedThen(c, x) {
  const log = doneLogs(docs(c, 'log')).find(l => logDate(l) === x.data.date && l.data.exercises.some(e => norm(e.name) === norm(x.data.exercise)));
  const e = log?.data.exercises.find(y => norm(y.name) === norm(x.data.exercise)), sets = e?.sets.filter(s => s.done) || [];
  return sets.length ? html`<div class="exlog"><b>That day</b><span class="muted">${e.scheme}</span><div class="chips">${sets.map(s => html`<span>${s.kg ? html`<b>${Math.round(s.kg * 100) / 100} kg</b> x ` : ''}${setAmount(s)}</span>`)}</div></div>` : '';
}
export function formTab(c, f, id) {
  const all = newestClips(c.docs), name = firstName(c.user.name);
  if (!all.length) return empty('No clips yet', `${name} can film a lift from any workout, or from the Train tab. You’ll see it here and under Replies.`);
  const x = all.find(y => y.id === id) || clipsWaiting(c)[0] || all[0], r = tipsOn(c, x), before = all.filter(y => y.data.at < x.data.at && norm(y.data.exercise) === norm(x.data.exercise) && tipsOn(c, y)).slice(0, 2);
  const box = html`<form data-submit="sendTips" data-id="${c.user.id}" data-clip="${x.id}" class="reply"><textarea id="tips" name="text" rows="6" maxlength="3000" required data-input="tipDraft" data-k="${x.id}" aria-label="Tips for ${c.user.name}" placeholder="What to keep, what to fix">${drafts[x.id] ?? r?.text ?? ''}</textarea>
    <div class="row-between wrap">${x.data.gone ? html`<span></span>` : html`<button type="button" class="btn btn--small btn--ghost" data-do="tipTime">Add the time I’m at</button>`}<button class="btn btn--small">${r ? 'Update tips' : 'Send tips'}</button></div>${x.data.gone ? '' : html`<p class="muted small">Write a time like 0:12 and ${name} can tap it to jump there.</p>`}</form>`;
  return html`<div class="cols cols--form"><div><section><div class="sec-head"><h2>${x.data.exercise}</h2><span>${nice(x.data.date, { weekday: 'long', day: 'numeric', month: 'long' })}</span></div>${clipPlayer(x, { frames: true })}</section></div>
    <div><section class="card pad ci">${x.data.note ? quote(name, x.data.note) : ''}${liftedThen(c, x)}
      ${r && editing !== x.id ? html`${quote('You', tips(r.text, !x.data.gone), true)}<button class="linkbtn" data-do="editTips" data-k="${x.id}">Edit tips</button>` : box}</section>
      ${before.length ? html`<section><div class="sec-head"><h2>What you said before</h2></div>${before.map(y => html`<a class="card pad before" href="#/client/${c.user.id}/form/${y.id}"><b>${nice(y.data.date)}</b><p>${tipsOn(c, y).text}</p></a>`)}</section>` : ''}
      <section><div class="sec-head"><h2>All clips</h2><span>${all.length}</span></div><ul class="card list cliplist">${all.map(y => clipRow(y, `#/client/${c.user.id}/form/${y.id}`, tipsOn(c, y), y === x))}</ul></section>
      ${x.data.gone ? '' : html`<p class="muted small">This video deletes itself on ${nice(addDays(x.data.date, CLIP.days))}. Your tips stay. <button class="linkbtn" data-do="askBinClip" data-id="${c.user.id}" data-clip="${x.id}">Delete it now</button></p>`}</div></div>`;
}
/** In Replies: the picture, their note, and one tap to the video. */
export const clipCard = (c, x) => html`<article class="card pad ci"><header class="ci-who">${avatar(c)}<a href="#/client/${c.user.id}"><b>${c.user.name}</b></a><span class="muted">Form video, ${nice(x.data.date)}</span></header>
  <a class="clipcard" href="#/client/${c.user.id}/form/${x.id}">${clipThumb(x)}<span><b>${x.data.exercise}</b>${x.data.note ? html`<q>${x.data.note}</q>` : ''}</span></a><a class="btn btn--small" href="#/client/${c.user.id}/form/${x.id}">${icon('play')} Watch and give tips</a></article>`;

on({
  tipDraft(el) { drafts[el.dataset.k] = el.value; },
  tipTime() {
    const v = $('#clip'), t = $('#tips'), at = clock(v?.currentTime || 0), start = t.value.slice(0, t.selectionStart), gap = start && !/\s$/.test(start) ? '\n' : '';
    v?.pause(); t.setRangeText(`${gap}${at} `, t.selectionStart, t.selectionEnd, 'end'); drafts[t.dataset.k] = t.value; t.focus();
  },
  editTips(el) { editing = el.dataset.k; render(); $('#tips')?.focus(); },
  async sendTips(f) { const c = find(f.dataset.id), id = f.dataset.clip; await coachSave(c, 'reply', 'clip:' + id, { text: f.text.value.trim(), date: today() }); delete drafts[id]; editing = ''; render(); toast(`Sent to ${firstName(c.user.name)}`); },
  askBinClip(el) { confirmSheet('Delete this clip?', 'The video and your tips on it go for good, for both of you.', 'Delete it', 'binClip', { id: `${el.dataset.id}/${el.dataset.clip}` }); },
  async binClip(el) { const [who, id] = el.dataset.id.split('/'), c = find(who); await call('DELETE', '/clip/' + id, { client: who }); c.docs = c.docs.filter(d => !(d.kind === 'clip' && d.id === id) && !(d.kind === 'reply' && d.id === 'clip:' + id)); closeSheet(); go(`#/client/${who}/form`); toast('Clip deleted'); },
});
