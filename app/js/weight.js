// Body weight: every weigh-in, the 7-day average, and where it's heading.
import { S, allDocs, getDoc } from './api.js';
import { empty, lineChart, on, render, seg, trend } from './ui.js';
import { addDays, clamp, diffDays, html, LB, nice, sum, today } from './util.js';

/** Every weigh-in, oldest first. A morning weigh-in wins over the number in that day's check-in. */
export function weights(docs = S.docs) {
  const m = new Map();
  for (const d of allDocs('checkin', docs)) if (d.data.weight) m.set(d.data.date, d.data.weight);
  for (const d of allDocs('day', docs)) if (d.data.weight) m.set(d.id, d.data.weight);
  return [...m].map(([date, v]) => ({ date, v })).sort((a, b) => a.date.localeCompare(b.date));
}
/** Where the weight lands in `days` days if the last four weeks carry on: a straight line through them, and a range as wide as the weigh-ins are bouncy. */
export function heading(points, days = 14, now = today()) {
  const last = points.at(-1);
  if (!last || diffDays(last.date, now) > 10) return null;
  const near = points.filter(p => diffDays(p.date, last.date) <= 28), n = near.length;
  if (n < 5 || diffDays(near[0].date, last.date) < 10) return null;
  const x = near.map(p => diffDays(near[0].date, p.date)), mx = sum(x) / n, my = sum(near.map(p => p.v)) / n, sxx = sum(x.map(v => (v - mx) ** 2));
  const slope = sum(x.map((v, i) => (v - mx) * (near[i].v - my))) / sxx, off = sum(x.map((v, i) => (near[i].v - my - slope * (v - mx)) ** 2)), at = diffDays(near[0].date, now) + days;
  const v = my + slope * (at - mx), half = clamp(1.64 * Math.sqrt(off / (n - 2) * (1 / n + (at - mx) ** 2 / sxx)), 0.3, 2);
  return { date: addDays(now, days), v, lo: v - half, hi: v + half, week: slope * 7 };
}
const RANGES = [['30', '30 days', 30], ['90', '3 months', 90], ['all', 'All', 9999]];
let range = '30';
/** The chart and what it means. `wide` is Calum's view of a client. */
export function weightPanel(docs, u, wide = false) {
  const raw = weights(docs), show = v => u === 'lb' ? v * LB : v, conv = p => ({ ...p, v: show(p.v) }), f = v => show(v).toFixed(1), all = trend(raw);
  if (!raw.length) return empty('No weigh-ins yet', 'Log one and the chart starts here.');
  const start = getDoc('profile', 'main', docs)?.startWeight || raw[0].v, now = all.at(-1).v, diff = now - start, long = diffDays(raw[0].date, today()) > 35;
  const since = addDays(today(), -(RANGES.find(r => r[0] === range) || RANGES[0])[2]), inside = p => !long || p.date >= since, recent = all.filter(inside).length > 1 ? inside : () => true;
  const go = heading(raw), text = go && `${f(go.lo)} to ${f(go.hi)} ${u}`, they = wide ? 'they’ll' : 'you’ll';
  return html`${go ? html`<p class="heading"><span>${Math.abs(go.week) < 0.1 ? 'Holding steady.' : `${go.week < 0 ? 'Coming down' : 'Going up'} about ${f(Math.abs(go.week))} ${u} a week.`} If it carries on like this, ${they} be around <b>${text}</b> on ${nice(go.date, { day: 'numeric', month: 'long' })}.</span></p>` : ''}
    <div class="card pad"><div class="bignum"><b>${f(now)}<small> ${u}</small></b><span>7-day average</span><em>${Math.abs(diff) < 0.05 ? 'Same as at the start' : `${diff < 0 ? 'Down' : 'Up'} ${f(Math.abs(diff))} ${u} since the start`}</em></div>
    ${long ? html`<div class="chart-range">${seg(RANGES, range, 'weightRange')}</div>` : ''}${lineChart(all.filter(recent).map(conv), { fmt: (v, axis) => axis ? String(v) : `${v.toFixed(1)} ${u}`, label: 'Body weight, 7-day average', dots: raw.filter(recent).map(conv), wide, ahead: go && { date: go.date, v: show(go.v), lo: show(go.lo), hi: show(go.hi), text } })}
    <p class="muted small">The line is ${wide ? 'the' : 'your'} 7-day average. The dots are single weigh-ins, which bounce around with food and water.${go ? ' The shaded part is a guess from the last four weeks.' : raw.length < 5 ? ' After five weigh-ins you’ll also see where it’s heading.' : ''}</p></div>`;
}
/** The change over the last 30 days, for the small card on the Eat page. */
export function lately(points) {
  const t = trend(points), last = t.at(-1);
  if (!last) return null;
  const near = t.filter(p => diffDays(p.date, last.date) <= 30);
  return { now: last.v, points: near, days: diffDays(near[0].date, last.date), diff: last.v - near[0].v };
}
on({ weightRange(el) { range = el.dataset.k; render(); } });
