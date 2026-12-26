// A program laid out the way Calum writes it in his sheets: week, session, set by set, with his start times and notes.
import { groupKind, groups, isCore, parseSets } from './training.js';
import { lines } from './food.js';
import { html } from './util.js';
import { watchButton } from './video.js';

const SHORT = [[/^bodyweight or/i, ''], [/^bodyweight$/i, 'BW'], [/^weighted$/i, 'W'], [/^heavier$/i, 'W+'], [/^band$/i, 'B']];
const short = s => { const hit = SHORT.find(([re]) => re.test(s)); return hit?.[1] || s; };

/** The load for every set, in his shorthand. Null when it's one instruction for the whole exercise. */
export function setLoads(load, n) {
  const text = (load || '').trim(), pct = text.replace(/ of 1RM$/i, ''), on = text.match(/^(.*?),? heavier on sets? ([\d, and]+)$/i);
  if (!text) return [];
  if (on) { const at = on[2].match(/\d+/g).map(Number); return Array.from({ length: n }, (_, i) => at.includes(i + 1) ? 'W+' : short(on[1])); }
  const parts = pct.split(',').map(s => s.trim());
  if (/^[\d%–-]+$/.test(parts[0]) && parts.length <= n) return parts.map(short);
  if (parts.length === n && n > 1) return parts.map(short);
  return short(text) !== text ? Array(n).fill(short(text)) : null;
}
const swapOf = note => note.match(/\bSwap: ([^.]+)\.?/)?.[1] || '';
const every = note => +(note.match(/^New set every (\d+) min\b/)?.[1] || 0);
const plain = note => note.replace(/^New set every \d+ min\.? ?/, '').replace(/ ?\bSwap: [^.]+\.?/, '').trim();
const restText = s => s % 60 === 0 && s >= 60 ? `${s / 60} min` : s > 60 ? `${Math.floor(s / 60)} min ${s % 60} sec` : `${s} sec`;

/** One session as he writes it. */
export function sessionTable(day, week, n) {
  const parts = groups(day), rows = parts.flatMap(g => g.items).map(e => parseSets(e.sets)), wide = r => r.length > 5, cols = Math.max(3, ...rows.filter(r => !wide(r)).map(r => r.length));
  let clock = 0, timed = true;
  const list = (name, text) => lines(text).length ? html`<tr class="part"><th colspan="${cols + 3}">${name}</th></tr><tr class="prep"><td colspan="${cols + 3}"><ul>${lines(text).map(l => html`<li>${l}</li>`)}</ul></td></tr>` : '';
  const block = g => {
    const kind = groupKind(g.items), step = every(g.items[0].note || ''), sets = parseSets(g.items[0].sets).length, last = g.items.at(-1).rest || 0;
    if (!step) timed = false; // without his timing the later start times can't be known
    const times = step && timed ? Array.from({ length: Math.min(sets, cols) }, (_, i) => `${clock + i * step} min`) : [];
    if (step && timed) clock += (sets - 1) * step + step + 2;
    const core = isCore(g.items[0]);
    return html`${core || kind.amrap ? html`<tr class="part"><th colspan="${cols + 3}">${core ? 'Core' : kind.label}</th></tr>` : ''}
      ${times.length ? html`<tr class="clock"><th scope="row">Start time</th><td></td>${Array.from({ length: cols }, (_, i) => html`<td>${times[i] || ''}</td>`)}<td>New set every ${step} min</td></tr>` : step ? html`<tr class="clock"><th scope="row">Start time</th><td></td><td colspan="${cols + 1}">New set every ${step} min</td></tr>` : ''}
      ${g.items.map(e => exercise(e, cols))}
      ${last >= 60 && !core && !kind.amrap && g !== parts.at(-1) ? html`<tr class="between"><th scope="row" colspan="${cols + 3}">Rest: ${restText(last)}</th></tr>` : ''}`;
  };
  return html`<section class="card sheetlike session"><header><h3>${week} / Session ${n}: ${day.name}</h3></header><div class="scroll"><table>
    ${list('Warm up', day.warmup)}<tr class="part"><th colspan="${cols + 3}">Main session</th></tr>
    <tr class="titles"><th scope="col">Exercises</th><th scope="col">Set</th>${Array.from({ length: cols }, (_, i) => html`<th scope="col">${i + 1}</th>`)}<th scope="col">Notes</th></tr>
    ${parts.map(block)}${list('Cool down', day.cooldown)}</table></div></section>`;
}
function exercise(e, cols) {
  const sets = parseSets(e.sets), n = sets.length, long = n > cols, loads = setLoads(e.load, n), swap = swapOf(e.note || ''), note = plain(e.note || '');
  const word = s => s.type === 'drop' ? `${s.reps ? `${s.reps} ` : ''}drop set` : String(s.target).replace(/ each$/, ' ea');
  const two = !!e.load, cell = list => long ? html`<td colspan="${cols}">${list}</td>` : Array.from({ length: cols }, (_, i) => html`<td>${list[i] ?? ''}</td>`);
  return html`<tr class="ex"><th scope="row" ${two ? 'rowspan=2' : ''}><span>${e.tag && !isCore(e) ? html`<i>${e.tag}</i>` : ''}${e.name}</span>${swap ? html`<small>(${swap})</small>` : ''}${watchButton(e)}</th><td>Reps</td>${long ? cell(e.sets) : cell(sets.map(word))}<td class="notes" ${two ? 'rowspan=2' : ''}>${note}</td></tr>
    ${two ? html`<tr class="load"><td>${/%.* of 1RM/i.test(e.load) ? 'Load % 1RM' : /%/.test(e.load) ? 'Load %' : 'Load'}</td>${loads && !long ? cell(loads) : html`<td colspan="${cols}">${e.load}</td>`}</tr>` : ''}`;
}
