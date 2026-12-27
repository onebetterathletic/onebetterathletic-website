// A program laid out the way Calum writes it in his sheets: week, session, set by set, with his start times and notes.
import { isCore, ownWords, parseSets, timeline } from './training.js';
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
const plain = note => ownWords(note).replace(/ ?\bSwap: [^.]+\.?/, '').trim();
const restText = s => s % 60 === 0 && s >= 60 ? `${s / 60} min` : s > 60 ? `${Math.floor(s / 60)} min ${s % 60} sec` : `${s} sec`;

/** One session as he writes it. The clock under each lift is his: every start time, when it finishes, then the rest before the next one. */
export function sessionTable(day, week, n) {
  const parts = timeline(day), rows = day.exercises.map(e => parseSets(e.sets)), wide = r => r.length > 5, cols = Math.max(3, ...rows.filter(r => !wide(r)).map(r => r.length));
  const list = (name, text) => lines(text).length ? html`<tr class="part"><th colspan="${cols + 3}">${name}</th></tr><tr class="prep"><td colspan="${cols + 3}"><ul>${lines(text).map(l => html`<li>${l}</li>`)}</ul></td></tr>` : '';
  const starts = g => {
    const every = g.step ? `New set every ${g.step} min` : '', cells = g.at === null ? 0 : g.step ? g.rounds : g.mins || g.core || g.kind.wod ? 1 : 0;
    if (!cells) return every ? html`<tr class="clock"><th scope="row">Start time</th><td></td><td colspan="${cols + 1}">${every}</td></tr>` : '';
    return html`<tr class="clock"><th scope="row">Start time</th><td></td>${cells > cols ? html`<td colspan="${cols}">${Array.from({ length: cells }, (_, i) => g.at + i * g.step).join(', ')} min</td>` : Array.from({ length: cols }, (_, i) => html`<td>${i < cells ? `${g.at + i * g.step} min` : ''}</td>`)}<td>${every}</td></tr>`;
  };
  const after = g => {
    const last = g === parts.at(-1), rest = g.items.at(-1).rest || 0;
    if (g.end !== null && g.at !== null) return `Finish: ${g.end} min${g.gap ? `. Rest ${g.gap} min` : ''}`;
    return !g.step && !g.core && !g.kind.wod && !last && rest >= 60 ? `Rest ${restText(rest)} between sets` : '';
  };
  const block = g => html`${g.core || g.kind.wod ? html`<tr class="part"><th colspan="${cols + 3}">${g.core ? 'Core' : g.kind.label}</th></tr>` : ''}${starts(g)}
      ${g.items.map(e => exercise(e, cols))}
      ${after(g) ? html`<tr class="between"><th scope="row" colspan="${cols + 3}">${after(g)}</th></tr>` : ''}`;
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
