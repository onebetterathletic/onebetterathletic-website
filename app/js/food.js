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
export function shopping(diet) {
  const count = new Map();
  for (const d of DAYS) for (const slot of diet.slots) {
    const id = diet.week?.[d]?.[slot];
    if (id) count.set(id, (count.get(id) || 0) + 1);
  }
  return [...count].map(([id, n]) => ({ meal: mealById(diet, id), n })).filter(x => x.meal);
}
export const lines = t => String(t || '').split('\n').map(s => s.trim()).filter(Boolean);
export const weekDates = weekOf;
