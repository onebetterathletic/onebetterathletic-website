// Turns rows copied from Calum's Google Sheets into a program or a meal plan.
import { coreLast } from './training.js';
import { DAYS, num, uid } from './util.js';

/** Google Sheets puts tab-separated text on the clipboard, with quotes round cells that hold line breaks. */
export function readCells(text) {
  const rows = [[]];
  let cell = '', q = false;
  const s = String(text).replace(/\r\n?/g, '\n');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && cell === '') q = true;
    else if (c === '\t') { rows.at(-1).push(cell.trim()); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell.trim()); cell = ''; rows.push([]); }
    else cell += c;
  }
  rows.at(-1).push(cell.trim());
  return tidyRows(rows);
}
const tidyRows = rows => rows.map(r => { const at = r.findIndex(Boolean); return at < 0 ? [] : r[0] === '' ? r.slice(1) : r; });

/** The table Google Sheets also puts on the clipboard. It has the links behind the cells, which the plain text loses. */
export function cellsFromHtml(html) {
  const table = new DOMParser().parseFromString(html, 'text/html').querySelector('table'), rows = [];
  if (!table) return rows;
  for (const tr of table.rows) {
    const cells = [];
    for (const td of tr.cells) {
      td.querySelectorAll('br').forEach(b => b.replaceWith('\n'));
      const text = td.textContent.replace(/\u00a0/g, ' ').trim(), link = td.dataset.sheetsHyperlink || td.querySelector('a[href^="https://"]')?.getAttribute('href') || '';
      cells.push(link && (!text || /watch|video|demo|▶/i.test(text)) ? link : text);
      for (let i = 1; i < td.colSpan; i++) cells.push('');
    }
    rows.push(cells);
  }
  return rows;
}
/** Cells back to the plain text a spreadsheet copies, so what he pasted can be read and checked in the box. */
export const toText = rows => rows.map(r => r.map(c => /[\t\n"]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c).join('\t').trimEnd()).join('\n');
const SMALL = /^(the|a|an|and|of|for|to|in|on|with|or)$/i;
const title = s => s.replace(/\p{L}[\p{L}'’]*/gu, (w, at) => at && SMALL.test(w) ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase());

export function parseProgram(text) {
  const rows = readCells(text);
  const program = { name: '', phases: [], notes: [] };
  let phase = null, day = null, cols = null;
  const newPhase = (name, from, to) => { phase = { name, from, to, days: [] }; program.phases.push(phase); day = null; };
  for (const r of rows) {
    const a = r[0] || '';
    if (!a) continue;
    let m;
    if ((m = a.match(/^phase\s*\d+/i))) {
      const w = a.match(/weeks?\s*(\d+)\s*[–—-]\s*(\d+)/i);
      const last = phase ? phase.to : 0;
      const bits = a.split('·').map(s => s.trim());
      newPhase(title(bits[2] || bits[0]), w ? +w[1] : last + 1, w ? +w[2] : last + 4);
    } else if ((m = a.match(/^day\s*(\d+)\s*[·:–—-]?\s*(.*)$/i)) && !r.slice(1).some(Boolean)) {
      if (!phase) newPhase('Block 1', 1, 4);
      day = { id: uid(), name: title(m[2] || `Day ${m[1]}`), warmup: '', cooldown: '', exercises: [] };
      phase.days.push(day); cols = null;
    } else if (/^warm-?\s?up/i.test(a) && day) day.warmup = a.replace(/^warm-?\s?up\s*:?\s*/i, '');
    else if (/^cool-?\s?down/i.test(a) && day) day.cooldown = a.replace(/^cool-?\s?down\s*:?\s*/i, '');
    else if (/^exercise$/i.test(a)) cols = r.map(c => c.toLowerCase());
    else if (day && r.slice(1).some(Boolean)) {
      const at = re => cols ? cols.findIndex(c => re.test(c)) : -1;
      const get = (i, d) => r[i >= 0 ? i : d] || '';
      const t = a.match(/^([A-Z]{1,2}\d{1,2}|CORE)[.)\s:-]+(.+)$/);
      const demo = get(at(/demo|video/), 99);
      day.exercises.push({ id: uid(), tag: t ? t[1] : '', name: (t ? t[2] : a).trim(),
        sets: get(at(/sets|reps/), cols ? 99 : 1), load: get(at(/load|weight|target/), cols ? 99 : 2),
        note: get(at(/note/), 99), demo: /^https:\/\//.test(demo) ? demo : '', rest: num(get(at(/rest/), 99)) || 90 });
    } else if (/^(how to use|progression|note)/i.test(a)) program.notes.push(...a.replace(/^(how to use|progression|notes?)\s*:\s*/i, '').replace(/\.\s+/g, '.\n').split('\n').filter(x => !/yellow|tap ▶/i.test(x)).map(x => x[0].toUpperCase() + x.slice(1)));
    else if (!program.name && !phase) program.name = title(a);
  }
  program.phases = program.phases.filter(p => p.days.length);
  for (const d of program.phases.flatMap(p => p.days)) d.exercises = coreLast(d.exercises);
  if (!program.name) program.name = 'New program';
  const count = program.phases.flatMap(p => p.days).reduce((n, d) => n + d.exercises.length, 0);
  return count ? { program, days: program.phases.reduce((n, p) => n + p.days.length, 0), count } : null;
}

/** Paste the Diet Plan tab, the Recipes tab or the Shopping List tab, one after the other. `base` keeps what was already there. */
export function parseDiet(text, base) {
  const rows = readCells(text);
  const diet = base ? JSON.parse(JSON.stringify(base)) : { targets: {}, slots: [], meals: [], week: {}, tips: [] };
  const known = n => diet.meals.find(m => m.name.toLowerCase() === String(n).toLowerCase());
  const range = s => { const n = String(s).replace(/(\d),(\d{3})/g, '$1$2').match(/\d+(?:\.\d+)?/g); return n ? Math.round((+n[0] + +(n[1] && /[–—-]/.test(s) ? n[1] : n[0])) / 2 * 10) / 10 : null; };
  let mode = '', head = null, found = 0, freshMeals = false, aisle = null;
  const TICK = /^(true|false|☐|☑|✓)$/i, dollars = v => num(String(v || '').replace(/[^\d.]/g, '')) || 0;
  for (const r of rows) {
    const a = r[0] || '', low = a.toLowerCase();
    if (/^got it$/i.test(a) && /^item$/i.test(r[1] || '')) { // the shopping list, or its pantry table further down
      if (mode !== 'pantry') { mode = 'shop'; diet.shopping = { note: diet.shopping?.note || '', groups: [], pantry: [] }; aisle = null; }
      continue;
    }
    if (/^pantry staples/i.test(a)) { mode = 'pantry'; continue; }
    if (/^cost summary/i.test(a)) { mode = 'done'; continue; }
    if (mode === 'shop' || mode === 'pantry') {
      const [name, buy = '', used = '', price = ''] = TICK.test(a) ? r.slice(1) : a ? r : r.slice(1);
      if (!name || /total$/i.test(name)) continue;
      if (!buy && !used && !price) { aisle = { name: title(name), items: [] }; diet.shopping.groups.push(aisle); continue; }
      const item = { name, buy, used, price: dollars(price) };
      if (mode === 'pantry') diet.shopping.pantry.push(item);
      else { if (!aisle) { aisle = { name: 'Shopping', items: [] }; diet.shopping.groups.push(aisle); } aisle.items.push(item); }
      found++; continue;
    }
    if (!a || mode === 'done') continue;
    if (/^prices are estimates/i.test(a)) { (diet.shopping ||= { groups: [], pantry: [] }).note = a.replace(/\s*Tick items.*$/i, ''); continue; }
    if (/^goal:/i.test(a)) { diet.name = a.split('·')[0].replace(/^goal:\s*/i, '').trim(); continue; }
    if (r[1] && low === 'slot') { mode = 'meals'; head = r.map(c => c.toLowerCase()); if (!freshMeals) { diet.meals = []; diet.slots = []; diet.week = {}; freshMeals = true; } continue; }
    if (r[1] && low === 'day') { mode = 'week'; head = r; continue; }
    if (r[1] && low === 'recipe') { mode = 'recipes'; head = r.map(c => c.toLowerCase()); continue; }
    if (!r[1]) { if (/^•/.test(a)) diet.tips.push(a.replace(/^•\s*/, '')); else mode = ''; continue; }
    const col = re => r[head ? head.findIndex(c => re.test(c)) : -1] || '';
    if (mode === 'meals') {
      const slot = title(a);
      if (!diet.slots.includes(slot)) diet.slots.push(slot);
      diet.meals.push({ id: uid(), slot, name: r[1], prep: col(/prep/), kcal: num(col(/cal/)) || 0, p: num(col(/protein/)) || 0, c: num(col(/carb/)) || 0, f: num(col(/fat/)) || 0, ingredients: '', method: '' });
      found++;
    } else if (mode === 'week') {
      const d = DAYS.find(x => low.startsWith(x.toLowerCase()));
      if (d) { diet.week[d] = {}; head.forEach((h, i) => { const slot = title(h || ''); const meal = diet.slots.includes(slot) && known(r[i]); if (meal) diet.week[d][slot] = meal.id; }); found++; }
    } else if (mode === 'recipes') {
      const m = known(a);
      if (m) { m.time = col(/time/); m.ingredients = col(/ingredient/); m.method = col(/method/); found++; }
    } else {
      const key = { calories: 'kcal', protein: 'p', carbs: 'c', fat: 'f', water: 'water' }[low];
      if (key && range(r[1])) { diet.targets[key] = range(r[1]); if (key !== 'kcal') (diet.ranges ||= {})[key] = r[1]; found++; }
      else if (/^(expected rate|check-in rule)/.test(low)) diet.notes = [...(diet.notes || []).filter(n => n[0] !== a), [a, r[1]]];
    }
  }
  return found ? { diet, found } : null;
}
