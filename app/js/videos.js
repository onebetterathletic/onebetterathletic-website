// The Videos page: the video each exercise plays, with a quick way for Calum to check it or swap it.
import { S, call, saveShared } from './api.js';
import { summary } from './pack.js';
import { doc, docs } from './roster.js';
import { STARTER_PROGRAMS } from './sample.js';
import { norm } from './training.js';
import { closeSheet, empty, on, render, seg, sheet, toast } from './ui.js';
import { $, html, icon } from './util.js';
import { isShort, player, searchUrl, youtubeId } from './video.js';

let search = '', show = 'todo', tray = null, open = null; // open = the card in the sheet: { names, id, skipped }

/** Every exercise in any program, with the video each client gets when they tap Watch. */
function exercises() {
  const map = new Map(), add = p => p && summary(p).names.forEach(n => { const [name, demo] = [n].flat(), k = norm(name), had = map.get(k) || { key: k, name, demo: '' }; if (youtubeId(demo)) had.demo = demo; map.set(k, had); });
  S.templates.forEach(t => add(t.data)); STARTER_PROGRAMS.forEach(t => add(t.make())); S.clients.forEach(c => { add(doc(c, 'program')); docs(c, 'pastprogram').forEach(p => add(p.data)); });
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}
/** One card per video. Exercises that share one (Back Squat, BB Squat) are checked together. */
function cards() {
  const map = new Map();
  for (const e of exercises()) {
    const v = S.shared.videos?.[e.key], url = youtubeId(v?.url) ? v.url : e.demo, id = youtubeId(url), at = id || e.key;
    const c = map.get(at) || { at, id, url, names: [], ok: true };
    c.names.push(e); c.ok &&= !!v?.ok; map.set(at, c);
  }
  // Called by its plainest name: Hip Thrust, not 1 1/2 BB Hip Thrust.
  const plain = e => e.name.length + (/\d/.test(e.name) ? 40 : 0);
  return [...map.values()].map(c => ({ ...c, names: c.names.sort((a, b) => plain(a) - plain(b)), state: !c.id ? 'none' : c.ok ? 'done' : 'todo' })).sort((a, b) => a.names[0].name.localeCompare(b.names[0].name));
}
const about = id => { const [title, by, views, short] = tray?.info?.[id] || []; return { title, by, views, short }; };
const count = n => n >= 1e6 ? `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0).replace('.0', '')}M views` : n >= 1000 ? `${Math.round(n / 1000)}k views` : n ? `${n} views` : '';
const line = id => { const a = about(id); return [count(a.views), a.by].filter(Boolean).join(' · '); };
const name = id => about(id).title || (tray?.ready ? 'Your own link' : '');
const linkTo = id => about(id).short ? `https://www.youtube.com/shorts/${id}` : `https://youtu.be/${id}`;
const thumb = (id, tall) => html`<img src="https://i.ytimg.com/vi/${id}/${tall ? 'oar2' : 'hqdefault'}.jpg" data-yt="${id}" alt="" loading="lazy" decoding="async" referrerpolicy="origin">`;
// Not every Short has the tall picture. This one always exists.
document.addEventListener('error', ev => { const t = ev.target; if (t.dataset?.yt && !t.src.endsWith('/hqdefault.jpg')) t.src = `https://i.ytimg.com/vi/${t.dataset.yt}/hqdefault.jpg`; }, true);

const hit = c => !search || c.names.some(e => e.name.toLowerCase().includes(search));
const others = c => c.names.length > 1 ? html`<small class="also">Also ${c.names.slice(1).map(e => e.name).join(', ')}</small>` : '';
const card = c => c.id ? html`<li class="vcard" data-at="${c.at}"><button class="vthumb" data-do="openVideo" data-at="${c.at}" aria-label="Watch the video for ${c.names[0].name}">${thumb(c.id, isShort(c.url))}<span>${icon('play')}</span></button>
    <div><b>${c.names[0].name}</b>${others(c)}<p>${name(c.id)}</p><small>${line(c.id)}</small></div>
    <footer>${c.state === 'done' ? html`<button class="btn btn--small btn--quiet" data-do="videoUndo" data-at="${c.at}">${icon('check')} Checked</button>` : html`<button class="btn btn--small" data-do="videoGood" data-at="${c.at}">${icon('check')} Looks good</button>`}<button class="btn btn--small btn--ghost" data-do="openVideo" data-at="${c.at}">Change</button></footer></li>`
  : html`<li class="vcard vcard--none" data-at="${c.at}"><div><b>${c.names[0].name}</b><p>Watch opens a YouTube search</p></div><footer><button class="btn btn--small btn--ghost" data-do="openVideo" data-at="${c.at}">Add a video</button></footer></li>`;

export function videos() {
  if (!tray) { tray = {}; call('GET', '/options').then(r => { tray = { ...r.options, ready: true }; render(); }).catch(() => { tray = null; }); }
  return html`<header class="head"><div class="head-row"><h1>Exercise videos</h1></div><p>This is what plays when a client taps Watch. Check each one, then tap Looks good or change it.</p></header><div class="page page--wide">
    <div class="row-between wrap"><div id="vtabs">${tabs()}</div><input id="vfind" type="search" class="find" data-input="findVideo" value="${search}" placeholder="Find an exercise" aria-label="Find an exercise"></div><div id="vlist">${results()}</div></div>`;
}
const tabs = (all = cards(), n = k => all.filter(c => c.state === k).length) => seg([['todo', `To check ${n('todo')}`], ['done', `Checked ${n('done')}`], ['none', `No video ${n('none')}`]], search ? '' : show, 'videoTab');
function results() {
  const list = cards().filter(c => (search || c.state === show) && hit(c));
  if (list.length) return html`<ul class="vgrid">${list.map(card)}</ul>`;
  if (search) return empty('No exercise by that name', 'Check the spelling, or try one word of it.');
  return show === 'todo' ? empty('All checked', 'New exercises land here when you add them to a program.') : show === 'none' ? empty('Every exercise has a video', 'New ones without a video show up here.') : empty('Nothing checked yet', 'Tap Looks good on a video and it moves here.');
}

const find = at => cards().find(c => c.at === at);
/** Saved straight away. If it doesn't reach the server, only these exercises go back to how they were. */
function keep(names, value) {
  const put = (all, get) => { const v = { ...all }; for (const e of names) { const x = get(e); if (x) v[e.key] = x; else delete v[e.key]; } return v; }, had = S.shared.videos || {};
  return saveShared({ videos: put(had, e => value && { name: e.name, ...value }) }, now => ({ videos: put(now.videos, e => had[e.key]) })).catch(e => { render(); throw e; });
}
const good = c => keep(c.names, { url: c.url, ok: 1 });

function videoSheet(c, id = c.id) {
  open = { ...(open || {}), at: c.at, id };
  const picks = [...new Set([c.id, ...c.names.flatMap(e => tray?.picks?.[e.key] || [])])].filter(Boolean), mine = id === c.id, left = cards().filter(x => x.state === 'todo').length, tall = id && (mine ? isShort(c.url) : !!about(id).short);
  sheet(c.names[0].name, html`<div class="vsheet ${id ? '' : 'vsheet--none'}">${id ? player(id, c.names[0].name, tall) : ''}<div class="stack">
    ${c.names.length > 1 ? html`<p class="muted">Also plays for ${c.names.slice(1).map(e => e.name).join(', ')}.</p>` : ''}
    ${id ? html`<div><p><b>${name(id)}</b></p><p class="muted small">${line(id)}</p></div>
    ${mine ? html`<button class="btn" data-do="videoNext" data-at="${c.at}">${icon('check')} ${c.state === 'done' ? 'Keep it' : left > 1 ? 'Looks good, next one' : 'Looks good'}</button>${c.state === 'todo' && left > 1 ? html`<button class="btn btn--quiet" data-do="videoSkip" data-at="${c.at}">Skip for now</button>` : ''}` : html`<button class="btn" data-do="videoUse" data-at="${c.at}" data-id="${id}">${icon('swap')} Use this one</button>`}` : ''}
    ${c.names.length > 1 ? html`<label>Change it for<select name="who" data-change="videoWho"><option value="">All ${c.names.length} exercises</option>${c.names.map(e => html`<option value="${e.key}" ${open.who === e.key ? 'selected' : ''}>Only ${e.name}</option>`)}</select></label>` : ''}
    ${picks.length > 1 ? html`<div><h3>Or pick another</h3><div class="vpicks">${picks.map(p => html`<button data-do="videoTry" data-at="${c.at}" data-id="${p}" aria-pressed="${String(p === id)}" aria-label="${name(p)}">${thumb(p, p === c.id ? isShort(c.url) : about(p).short)}<small>${count(about(p).views) || 'Views not shown'}</small></button>`)}</div></div>` : ''}
    <form data-submit="saveVideo" data-at="${c.at}" class="stack"><label>${id ? 'Or paste your own YouTube link' : 'Paste a YouTube link'}<input name="url" type="url" placeholder="https://youtube.com/shorts/..." autocomplete="off"><small><a href="${searchUrl(c.names[0].name)}" target="_blank" rel="noopener">Search YouTube</a>, open the video, press Share, then Copy link.</small></label>
      <button class="btn btn--line">Save my link</button></form>
    ${c.names.some(e => S.shared.videos?.[e.key]) ? html`<button class="linkbtn danger" data-do="dropVideo" data-at="${c.at}">Take this video off</button>` : ''}</div></div>`, { wide: true });
}
/** The exercises a change is for: all that share the video, or the one he chose. */
const chosen = c => { const one = c.names.filter(e => e.key === open?.who); return one.length ? one : c.names; };

on({
  videoTab(el) { show = el.dataset.k; search = ''; render(); scrollTo(0, 0); },
  findVideo(el) { search = el.value.trim().toLowerCase(); $('#vtabs').innerHTML = tabs(); $('#vlist').innerHTML = results(); },
  openVideo(el) { open = { skipped: [] }; videoSheet(find(el.dataset.at)); },
  videoTry(el) { videoSheet(find(el.dataset.at), el.dataset.id); },
  videoWho(el) { open.who = el.value; },
  async videoGood(el) { const c = find(el.dataset.at), saved = good(c); render(); await saved; },
  async videoUndo(el) { const c = find(el.dataset.at), saved = keep(c.names, { url: c.url }); render(); toast('Back in To check'); await saved; },
  async videoNext(el) {
    const c = find(el.dataset.at), was = c.state, saved = good(c);
    if (was === 'done') closeSheet(); else next();
    render(); await saved;
  },
  videoSkip(el) { open.skipped = [...(open.skipped || []), el.dataset.at]; next(el.dataset.at); },
  async videoUse(el) {
    const c = find(el.dataset.at), id = el.dataset.id, who = chosen(c), saved = keep(who, { url: linkTo(id), ok: 1 });
    toast(`${who.length > 1 ? `${who.length} exercises play` : `${who[0].name} plays`} this one now`);
    if (c.state === 'todo') next(c.at); else closeSheet();
    render(); await saved;
  },
  async saveVideo(f) {
    const url = f.url.value.trim(), c = find(f.dataset.at);
    if (!youtubeId(url)) throw new Error('That isn’t a link to one YouTube video. Press Share on the video, then Copy link.');
    await keep(chosen(c), { url, ok: 1 }); closeSheet(); render(); toast('Saved. Every client gets this one now');
  },
  async dropVideo(el) { const c = find(el.dataset.at); await keep(chosen(c), null); closeSheet(); render(); toast('Taken off. Watch opens a YouTube search'); },
});
/** Straight on to the next one to check, so a run of them is one tap each. */
function next(after) {
  const skipped = open?.skipped || [], left = cards().filter(c => c.state === 'todo' && hit(c)), rest = left.filter(c => !skipped.includes(c.at) && c.at !== after);
  if (!rest.length) { closeSheet(); if (!left.length) toast('All checked'); return; }
  open = { skipped }; videoSheet(rest[0]); $('#sheet').scrollTop = 0;
}
