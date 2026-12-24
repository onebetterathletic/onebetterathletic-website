// Exercise videos. One Calum picked plays inside the app. Anything else opens a YouTube search for that exercise.
import { S } from './api.js';
import { norm } from './training.js';
import { on, sheet } from './ui.js';
import { html, icon } from './util.js';

/** The id inside any kind of YouTube link: watch, youtu.be, shorts, embed. */
export function youtubeId(url) {
  const m = String(url || '').match(/^https:\/\/(?:www\.|m\.)?(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/);
  return m ? m[1] : '';
}
export const searchUrl = name => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(name + ' exercise form').replace(/%20/g, '+');
/** Calum's pick for every client first, then the link written on this exercise, then a search. */
export function videoFor(ex, shared = S.shared) {
  const picked = shared.videos?.[norm(ex.name)]?.url, own = /^https:\/\//.test(ex.demo || '') ? ex.demo : '', id = youtubeId(picked) || youtubeId(own);
  return { id, url: id ? `https://www.youtube.com/watch?v=${id}` : picked || own || searchUrl(ex.name) };
}
export function watchButton(ex, label = 'Watch') {
  const v = videoFor(ex);
  return v.id ? html`<button class="watch" data-do="watch" data-v="${v.id}" data-name="${ex.name}" aria-label="Watch a video of ${ex.name}">${icon('play')} ${label}</button>`
    : html`<a class="watch" href="${v.url}" target="_blank" rel="noopener" aria-label="Watch ${ex.name} on YouTube">${icon('play')} ${label}</a>`;
}
export const player = (id, name) => html`<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0" title="${name}" allow="accelerometer; autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
on({
  watch(el) { const { v, name } = el.dataset; sheet(name, html`${player(v, name)}<a class="linkbtn" href="https://www.youtube.com/watch?v=${v}" target="_blank" rel="noopener">Open in YouTube</a>`, { wide: true }); },
});
