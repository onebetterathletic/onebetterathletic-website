// Shared screen plumbing: actions, sheets, toasts, charts and small pieces.
import { $, html, icon, nice, clamp, diffDays } from './util.js';

const actions = {};
export const on = map => Object.assign(actions, map);
let renderer = () => {};
export const setRenderer = fn => { renderer = fn; };
export function render() {
  const id = document.activeElement?.id, y = scrollY;
  renderer();
  scrollTo(0, y);
  for (const now of [$('.weeks [aria-pressed=true]'), $('.ctabs [aria-current]')]) if (now) now.parentElement.scrollLeft = now.offsetLeft - now.parentElement.clientWidth / 2 + now.offsetWidth / 2;
  if (id) document.getElementById(id)?.focus({ preventScroll: true });
}
export const go = hash => { if (location.hash === hash) render(); else location.hash = hash; };
export const route = () => location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);

async function run(name, el, ev) {
  const fn = actions[name];
  if (!fn) return;
  try { await fn(el, ev); } catch (e) { console.error(e); toast(e.message || 'Something went wrong.'); }
}
document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-do]');
  if (el && !el.disabled) run(el.dataset.do, el, ev);
});
document.addEventListener('submit', async ev => {
  const f = ev.target.closest('form[data-submit]');
  if (!f) return;
  ev.preventDefault();
  const b = $('button:not([type=button])', f);
  if (b) b.disabled = true;
  await run(f.dataset.submit, f, ev);
  if (b) b.disabled = false;
});
for (const type of ['input', 'change']) document.addEventListener(type, ev => {
  const el = ev.target.closest(`[data-${type}]`);
  if (el) run(el.dataset[type], el, ev);
});
document.addEventListener('focusin', ev => { if (ev.target.matches('input[data-select]')) ev.target.select(); });

/* The screen stays on while they train or cook. */
let awake = null;
export async function keepAwake() { if (awake || !navigator.wakeLock || document.hidden) return; try { awake = await navigator.wakeLock.request('screen'); awake.addEventListener('release', () => { awake = null; }); } catch { awake = null; } }
export const letSleep = () => { awake?.release(); awake = null; };

/* Bottom sheet: phone-app style panel for details and forms. */
export function sheet(title, body, { wide = false } = {}) {
  const d = $('#sheet');
  d.className = wide ? 'sheet sheet--wide' : 'sheet';
  d.innerHTML = html`<div class="sheet-head"><h2>${title}</h2><button class="iconbtn" data-do="closeSheet" aria-label="Close">${icon('close')}</button></div><div class="sheet-body">${body}</div>`;
  if (!d.open) d.showModal();
  d.scrollTop = 0;
}
/** Closing only hides the panel, and a hidden video keeps talking, so the player goes too. */
const stopVideo = () => { const d = $('#sheet'); if (!d.open) for (const f of d.querySelectorAll('iframe')) f.remove(); };
export const closeSheet = () => { const d = $('#sheet'); if (d.open) d.close(); stopVideo(); };
on({ closeSheet });
$('#sheet').addEventListener('close', stopVideo); // Esc and the phone's back button close it without asking us
$('#sheet').addEventListener('click', ev => { if (ev.target.id === 'sheet') closeSheet(); });

let toastTimer;
export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}
export const confirmSheet = (title, text, label, action, data = {}) => sheet(title, html`<p class="muted">${text}</p>
  <div class="stack mt"><button class="btn btn--danger" data-do="${action}" data-id="${data.id || ''}">${label}</button><button class="btn btn--quiet" data-do="closeSheet">Keep it as it is</button></div>`);

/** Brand mark for progress: one chain link per session, gold when it's done. */
export function chain(done, total, label) {
  const w = 34, step = 25, n = Math.max(total, 1);
  const link = i => html`<rect x="${2 + i * step}" y="2" width="${w}" height="20" rx="10" class="${i < done ? 'on' : ''}"/>`;
  return html`<svg class="chain" viewBox="0 0 ${step * (n - 1) + w + 4} 24" style="aspect-ratio:${step * (n - 1) + w + 4}/24" role="img" aria-label="${label}">
    ${Array.from({ length: n }, (_, i) => i).filter(i => i >= done).map(link)}${Array.from({ length: Math.min(done, n) }, (_, i) => link(i))}</svg>`;
}
export const bar = (value, target, label) => html`<div class="bar" role="img" aria-label="${label}"><span style="width:${target ? clamp(value / target * 100, 0, 100) : 0}%"></span></div>`;
/** A circle that fills up. parts: [[class, share of the whole circle]], drawn one after the other. */
export function ring(parts, inner, label, cls = '') {
  const C = 2 * Math.PI * 43, gap = parts.filter(p => p[1] > 0.02).length > 1 ? 2 : 0; let from = 0;
  const arcs = parts.map(([k, share]) => { const len = Math.max(0, Math.min(share, 1 - from) * C - gap), at = from; from += share; return len < 0.5 ? '' : html`<circle class="${k}" cx="50" cy="50" r="43" stroke-dasharray="${len.toFixed(1)} ${C.toFixed(1)}" transform="rotate(${(at * 360 - 90).toFixed(1)} 50 50)"/>`; });
  return html`<div class="ring ${cls}" role="img" aria-label="${label}"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="43"/>${arcs}</svg><div aria-hidden="true">${inner}</div></div>`;
}
export const tick = done => html`<span class="tick ${done ? 'on' : ''}">${icon('check')}</span>`;
export const seg = (items, current, action) => html`<div class="seg" role="tablist">${items.map(([k, label]) => html`<button role="tab" id="seg-${k}" aria-selected="${String(k === current)}" data-do="${action}" data-k="${k}">${label}</button>`)}</div>`;
export const empty = (title, text) => html`<div class="empty"><b>${title}</b><p>${text}</p></div>`;

/** One line over time. points: [{date, v}]; dots: raw readings shown faintly behind a trend; ahead: { date, v, lo, hi, text }, where it's heading; whole: always show 0 to 100. */
export function lineChart(points, { fmt = v => v, label = '', dots = null, wide = false, ahead = null, whole = false } = {}) {
  if (points.length < 2) return html`<p class="muted small">The chart starts once there are two entries.</p>`;
  const W = wide ? 700 : 340, H = wide ? 230 : 170, L = 38, R = 12, T = 14, B = 24;
  const all = [...[...points, ...(dots || [])].map(p => p.v), ...(ahead ? [ahead.lo, ahead.hi] : []), ...(whole ? [0, 100] : [])];
  let lo = Math.min(...all), hi = Math.max(...all);
  const step = [0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000].find(s => (hi - lo) / s <= (wide ? 4 : 3)) || 500;
  lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step; if (lo === hi) hi = lo + step;
  const d0 = points[0].date, end = ahead ? ahead.date : points.at(-1).date, span = Math.max(1, diffDays(d0, end));
  const x = d => L + diffDays(d0, d) / span * (W - L - R), y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const ticks = []; for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(Math.round(v * 100) / 100);
  const last = points.at(-1);
  const spots = points.map(p => ({ x: +x(p.date).toFixed(1), y: +y(p.v).toFixed(1), t: `${fmt(p.v)} · ${nice(p.date)}` })), now = x(last.date), far = W - R, mid = v => y(v).toFixed(1);
  if (ahead) spots.push({ x: far, y: +mid(ahead.v), t: `${ahead.text} · ${nice(ahead.date)}` });
  const data = JSON.stringify(spots);
  return html`<div class="chart" data-chart="${data}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}: ${fmt(points[0].v)} on ${nice(d0)}, ${fmt(last.v)} on ${nice(last.date)}${ahead ? `, heading for ${ahead.text} on ${nice(ahead.date)}` : ''}">
    ${ticks.map(v => html`<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 3.5}" text-anchor="end">${fmt(v, true)}</text>`)}
    ${now - L > 60 || !ahead ? html`<text x="${L}" y="${H - 6}">${nice(d0)}</text>` : ''}<text x="${far}" y="${H - 6}" text-anchor="end">${nice(end)}</text>
    ${ahead ? html`<line class="now" x1="${now}" x2="${now}" y1="${T}" y2="${H - B}"/>${far - now > 88 ? html`<text x="${now}" y="${H - 6}" text-anchor="middle">Now</text>` : ''}<polygon class="ahead" points="${now.toFixed(1)},${mid(last.v)} ${far},${mid(ahead.hi)} ${far},${mid(ahead.lo)}"/><line class="ahead-line" x1="${now}" y1="${y(last.v)}" x2="${far}" y2="${y(ahead.v)}"/>` : ''}
    ${(dots || []).map(p => html`<circle class="dot" cx="${x(p.date)}" cy="${y(p.v)}" r="2.5"/>`)}
    <polyline class="line" points="${points.map(p => `${x(p.date).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')}"/>
    <circle class="end" cx="${x(last.date)}" cy="${y(last.v)}" r="4.5"/>${ahead ? html`<circle class="ahead-end" cx="${far}" cy="${y(ahead.v)}" r="4"/>` : ''}
    <g class="hover" hidden><line y1="${T}" y2="${H - B}"/><circle r="4.5"/></g></svg><div class="tip" hidden></div></div>`;
}
function chartMove(ev) {
  const c = ev.target.closest?.('.chart');
  document.querySelectorAll('.chart').forEach(o => { if (o !== c) { $('.tip', o).hidden = true; $('.hover', o).setAttribute('hidden', ''); } });
  if (!c) return;
  const svg = $('svg', c), box = svg.getBoundingClientRect(), k = box.width / svg.viewBox.baseVal.width;
  const pts = JSON.parse(c.dataset.chart), mx = (ev.clientX - box.left) / k;
  const p = pts.reduce((a, b) => Math.abs(b.x - mx) < Math.abs(a.x - mx) ? b : a);
  const g = $('.hover', c), tip = $('.tip', c);
  g.removeAttribute('hidden');
  const l = $('line', g); l.setAttribute('x1', p.x); l.setAttribute('x2', p.x);
  const o = $('circle', g); o.setAttribute('cx', p.x); o.setAttribute('cy', p.y);
  tip.hidden = false; tip.textContent = p.t;
  tip.style.left = clamp(p.x * k, 55, box.width - 55) + 'px';
}
document.addEventListener('pointermove', chartMove);
document.addEventListener('pointerdown', chartMove);

export function spark(points, W = 76, H = 26) {
  if (points.length < 2) return '';
  const v = points.map(p => p.v), lo = Math.min(...v), hi = Math.max(...v);
  const pts = v.map((n, i) => `${(3 + i / (v.length - 1) * (W - 8)).toFixed(1)},${(H - 4 - (hi === lo ? 0.5 : (n - lo) / (hi - lo)) * (H - 8)).toFixed(1)}`);
  const [cx, cy] = pts.at(-1).split(',');
  return html`<svg class="spark ${W > 76 ? 'spark--wide' : ''}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><polyline points="${pts.join(' ')}"/><circle cx="${cx}" cy="${cy}" r="3"/></svg>`;
}
/** Seven-day average, so one heavy dinner doesn't look like a trend. */
export function trend(points) {
  return points.map(p => { const w = points.filter(q => { const d = diffDays(q.date, p.date); return d >= 0 && d < 7; }); return { date: p.date, v: w.reduce((a, q) => a + q.v, 0) / w.length }; });
}
