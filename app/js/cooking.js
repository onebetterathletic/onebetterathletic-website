// Meal prep: which meals get cooked on a cook day, how many serves of each, and where they're kept until they're eaten.
import { addUp, aisleOf, amountOf, amountText, lines, nameText, planFor } from './food.js';
import { addDays, DAYS, dayName, diffDays, sum } from './util.js';

const FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** The three ways to cook, with the days we suggest (Monday is 0). */
export const STYLES = {
  twice: { name: 'Twice a week', text: 'Two smaller cooks, so everything keeps in the fridge.', days: [2, 6], n: 2 },
  once: { name: 'Once a week', text: 'One big cook. The end of the week goes in the freezer.', days: [6], n: 1 },
  fresh: { name: 'Fresh every day', text: 'Nothing gets cooked ahead. Each day shows what to make.', days: [], n: 0 },
};
export const joined = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;
export const dayWords = days => joined([...days].sort((a, b) => a - b).map(i => FULL[i]));
export const isFresh = cook => cook?.style === 'fresh' || !cook?.days?.length;
/** "Twice a week, Wednesday and Sunday, for 2 people" */
export const cookWords = cook => !cook ? '' : `${isFresh(cook) ? STYLES.fresh.name : `${STYLES[cook.style]?.name || 'Cooks'}, ${dayWords(cook.days)}`}${cook.people > 1 ? `, for ${cook.people} people` : ''}`;

const isCookDay = (cook, date) => !isFresh(cook) && cook.days.includes(DAYS.indexOf(dayName(date)));
/** The first cook day after a date. */
const nextCook = (cook, date) => { for (let i = 1; i <= 7; i++) if (isCookDay(cook, addDays(date, i))) return addDays(date, i); return addDays(date, 7); };
/** The cook days to choose from: any in the next week, from today. */
export const cookDates = (cook, today) => Array.from({ length: 7 }, (_, i) => addDays(today, i)).filter(d => isCookDay(cook, d));
/** The days a cook feeds. A planned cook day feeds the days after it, up to and including the next one. Cooking on any other day starts with that same day. */
export function feeds(cook, on) {
  const first = isCookDay(cook, on) ? 1 : 0, last = diffDays(on, nextCook(cook, on));
  return Array.from({ length: last - first + 1 }, (_, i) => addDays(on, first + i));
}

/** How a meal keeps, read from its "Storing it" note: days in the fridge, whether it freezes, and which part of it that's about. */
export function storage(meal) {
  const keep = String(meal.keep || '').trim(), cooked = +meal.cookMins || 0, ready = /^best\b.*\bfresh\b/i.test(keep), days = keep ? +(keep.match(/(\d+) days?\b/) || [])[1] || 0 : cooked ? 3 : 0;
  const lead = (keep.match(/^The ([\w ,]+?) keeps? /) || [])[1], ice = (keep.match(/.*\bthe ([\w ]+?) freezes? /i) || [])[1];
  const part = [ice, lead].find(x => x && !/fridge/.test(x)) || '';
  return { ahead: !ready && days > 0 && (cooked > 0 || days > 2), days, freezes: !ready && /\bfreezes?\b/i.test(keep), part, tip: ready ? keep.replace(/^[^.]*\.\s*/, '').replace(/^It only takes [^.]*\.\s*/i, '') : keep };
}

/** Everything about one cook. `cook` is what gets made now, `later` is what's made on the day, because it's better fresh or won't keep that long. */
export function session(diet, dates, on, dayAt = () => null) {
  const by = new Map();
  for (const date of dates) for (const { meal, done } of planFor(diet, date, dayAt(date))) { if (done) continue; const x = by.get(meal.id) || { meal, dates: [] }; x.dates.push(date); by.set(meal.id, x); }
  const cook = [], later = [];
  for (const { meal, dates: when } of by.values()) {
    const s = storage(meal), fridge = when.filter(d => s.ahead && diffDays(on, d) <= s.days), rest = when.filter(d => !fridge.includes(d)), freezer = s.ahead && s.freezes ? rest : [], fresh = s.ahead && s.freezes ? [] : rest;
    if (fridge.length + freezer.length) cook.push({ meal, fridge, freezer, serves: fridge.length + freezer.length, part: s.part, tip: s.tip });
    if (fresh.length) later.push({ meal, dates: fresh, tip: s.ahead ? `Only keeps ${s.days} days, so make this one on the day.` : s.tip });
  }
  return { cook: cook.sort((a, b) => minutes(b.meal) - minutes(a.meal)), later: later.sort((a, b) => a.dates[0].localeCompare(b.dates[0])) };
}
export const minutes = m => (+m.prepMins || 0) + (+m.cookMins || 0);
/** A fair guess at the whole cook, to 5 minutes: the longest dish goes on first and the chopping happens around it, two things cooking at once, then 15 minutes to pack it all up. */
export const cookTime = meals => {
  if (!meals.length) return 0;
  const cooks = meals.map(m => +m.cookMins || 0), long = Math.max(...cooks);
  return Math.ceil((Math.max(...meals.map(minutes), sum(meals.map(m => +m.prepMins || 0)) + (sum(cooks) - long) / 2) + 15) / 5) * 5;
};
export const timeWords = n => n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ''}`;

const WHOLE = new Set(['', 'tin', 'can']); // you can't get half an egg or half a tin out
const SHELVES = ['Meat & fish', 'Dairy & eggs', 'Fruit & veg', 'Frozen', 'Bread, rice & pasta', 'Pantry'];
/** One list of everything to get out, in the full amounts: [{ name, items: [{ key, amount, name, used }] }]. */
export function getOut(list, people = 1) {
  const all = addUp(list.map(x => [x.meal, x.serves * people])).map(x => ({ key: x.key, amount: amountText(x, WHOLE.has(x.unit)), name: nameText(x, WHOLE.has(x.unit)), used: x.meals }));
  return SHELVES.map(name => ({ name, items: all.filter(x => aisleOf(x.name) === name) })).filter(g => g.items.length);
}
/** The main things in a meal for a number of serves, to put under its name: "720 g beef mince, 300 g basmati rice". */
export function mainAmounts(meal, serves) {
  const rows = lines(meal.ingredients).map(l => amountOf(l, serves)).filter(x => x.amount), big = rows.filter(x => ['Meat & fish', 'Bread, rice & pasta'].includes(aisleOf(x.name)) || /\beggs?\b|potato|tuna/i.test(x.name));
  return (big.length ? big : rows).slice(0, 3).map(x => { const name = x.name.split(',')[0]; return `${x.amount} ${name[0].toLowerCase()}${name.slice(1)}`; }).join(', ');
}
