// Reading a meal plan: what's on today, totals, shopping list.
import { DAYS, dayName, sum, weekOf } from './util.js';

export const mealById = (diet, id) => diet.meals.find(m => m.id === id);
export function planFor(diet, date, day) {
  const base = diet.week?.[dayName(date)] || {};
  return diet.slots.map(slot => {
    const saved = day?.meals?.[slot] || {};
    const meal = mealById(diet, saved.id) || mealById(diet, base[slot]) || diet.meals.find(m => m.slot === slot);
    return meal && { slot, meal, done: !!saved.done, swapped: !!saved.id && saved.id !== base[slot] };
  }).filter(Boolean);
}
export function eaten(diet, date, day) {
  const items = [...planFor(diet, date, day).filter(p => p.done).map(p => p.meal), ...(day?.extras || [])];
  const t = k => sum(items.map(m => +m[k] || 0));
  return { kcal: t('kcal'), p: t('p'), c: t('c'), f: t('f'), count: items.length };
}
/** Share of planned meals ticked, 0 to 1. */
export function adherence(diet, date, day) {
  const p = planFor(diet, date, day);
  return p.length ? p.filter(x => x.done).length / p.length : 0;
}
const FRACTION = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
const PLURAL = { cup: 'cups', slice: 'slices', scoop: 'scoops', bunch: 'bunches', tin: 'tins', tub: 'tubs', clove: 'cloves', handful: 'handfuls', punnet: 'punnets', pouch: 'pouches' };
const tidyNumber = n => String(Math.round(n * 100) / 100);
/** "200 g cooked rice" x 4 -> 800 g. Same ingredient in two meals becomes one line. */
export function readIngredient(line) {
  const s = line.replace(/^per serve:\s*/i, '');
  const m = s.match(/^(\d+(?:\.\d+)?)?\s*([½¼¾⅓⅔])?\s*(kg|g|ml|l|tbsp|tsp|cups?|slices?|scoops?|bunch(?:es)?|tins?|tubs?|cloves?|handfuls?|punnets?|pouch(?:es)?)?\b\.?\s*(?:of\s+)?(.*)$/i);
  let n = (m[1] ? +m[1] : 0) + (m[2] ? FRACTION[m[2]] : 0), unit = (m[3] || '').toLowerCase(), rest = m[4].trim();
  if (!n) { if (unit !== 'handful') return { n: 0, unit: '', rest: s }; n = 1; }
  if (/^x\s*\d/i.test(rest)) return { n, unit: 'x', rest: rest.replace(/^x\s*/i, '') };
  if (unit === 'kg') { n *= 1000; unit = 'g'; } if (unit === 'l') { n *= 1000; unit = 'ml'; }
  unit = Object.keys(PLURAL).find(k => unit === k || unit === PLURAL[k]) || unit;
  return { n, unit, rest };
}
export function shopping(diet) {
  const count = new Map(), items = new Map();
  for (const d of DAYS) for (const slot of diet.slots) {
    const id = diet.week?.[d]?.[slot] || diet.meals.find(m => m.slot === slot)?.id;
    if (id) count.set(id, (count.get(id) || 0) + 1);
  }
  for (const [id, times] of count) {
    const meal = mealById(diet, id);
    if (!meal) continue;
    for (const line of lines(meal.ingredients)) {
      const x = readIngredient(line), key = `${x.unit}|${x.rest.toLowerCase()}`, had = items.get(key) || { key, ...x, n: 0, meals: [] };
      had.n += x.n * times;
      if (!had.meals.includes(meal.name)) had.meals.push(meal.name);
      items.set(key, had);
    }
  }
  return [...items.values()].map(x => ({ key: x.key, meals: x.meals, text: !x.n ? x.rest : x.unit === 'g' && x.n >= 1000 ? `${tidyNumber(x.n / 1000)} kg ${x.rest}` : x.unit === 'ml' && x.n >= 1000 ? `${tidyNumber(x.n / 1000)} L ${x.rest}`
    : x.unit === '' || x.unit === 'x' ? `${tidyNumber(x.n)} x ${x.rest}` : `${tidyNumber(x.n)} ${x.n > 1 ? PLURAL[x.unit] || x.unit : x.unit} ${x.rest}` }));
}
export const lines = t => String(t || '').split('\n').map(s => s.trim()).filter(Boolean);
export const weekDates = weekOf;
