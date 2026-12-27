// Reading a meal plan: what's on today, totals, shopping list.
import { addDays, DAYS, dayName, sum, weekOf } from './util.js';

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
/* Roughly when each meal is eaten, in hours. The ones with other names sit between their neighbours. */
const CLOCK = [[/breakfast|brekk/i, 7.5], [/smoko|morning tea|mid.?morning/i, 10], [/lunch/i, 12.5], [/arvo|afternoon/i, 15.5], [/dinner|\btea$/i, 18.5], [/pre.?bed|before bed|supper|treat|dessert/i, 20.5]];
export function mealTimes(slots) {
  const n = slots.length, even = slots.map((_, i) => n < 2 ? 12 : 7.5 + i * 12.5 / (n - 1));
  const at = slots.map(s => CLOCK.find(c => c[0].test(s))?.[1] ?? null);
  if (at.every(t => t == null)) return even;
  at.forEach((t, i) => { if (t != null) return; let j = i; while (j < n && at[j] == null) j++; const before = i ? at[i - 1] : 5, after = j < n ? at[j] : 22; at[i] = before + (after - before) / (j - i + 1); });
  return at.every((t, i) => !i || t > at[i - 1]) ? at : even;
}
/** The meal they should be up to at this time of day (in hours), and any before it they haven't ticked. */
export function upTo(diet, date, day, hour) {
  const meals = planFor(diet, date, day), at = mealTimes(meals.map(m => m.slot)), left = meals.filter(m => !m.done);
  let now = 0; meals.forEach((_, i) => { if (i && hour >= (at[i - 1] + at[i]) / 2) now = i; });
  const next = left.find(m => meals.indexOf(m) >= now) || left.at(-1) || null, i = meals.indexOf(next);
  return { meals, next, when: i === now ? 'now' : i > now ? 'later' : 'missed', behind: left.filter(m => meals.indexOf(m) < i), done: meals.length - left.length };
}
/** Days in a row with at least 80% of the meals ticked. Today only counts once it's there. */
export function streak(diet, date, dayAt) {
  const good = d => adherence(diet, d, dayAt(d)) >= 0.8; let n = good(date) ? 1 : 0;
  for (let d = addDays(date, -1); n < 366 && good(d); d = addDays(d, -1)) n++;
  return n;
}
const NOT_BOUGHT = /^((cold|hot|warm|boiling) )?water\b|^ice\b/i; // comes out of the tap
const FRACTION = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
const PLURAL = { cup: 'cups', slice: 'slices', scoop: 'scoops', bunch: 'bunches', tin: 'tins', tub: 'tubs', clove: 'cloves', handful: 'handfuls', punnet: 'punnets', pouch: 'pouches', can: 'cans', sachet: 'sachets' };
const tidyNumber = n => String(Math.round(n * 100) / 100);
/** "200 g cooked rice" x 4 -> 800 g. Same ingredient in two meals becomes one line. */
export function readIngredient(line) {
  const s = line.replace(/^per serve:\s*/i, '');
  const m = s.match(/^(\d+(?:\.\d+)?)?\s*([½¼¾⅓⅔])?\s*(kg|g|ml|l|tbsp|tsp|cups?|slices?|scoops?|bunch(?:es)?|tins?|tubs?|cloves?|handfuls?|punnets?|pouch(?:es)?|cans?|sachets?)?\b\.?\s*(?:of\s+)?(.*)$/i);
  let n = (m[1] ? +m[1] : 0) + (m[2] ? FRACTION[m[2]] : 0), unit = (m[3] || '').toLowerCase(), rest = m[4].trim();
  if (!n) { if (unit !== 'handful') return { n: 0, unit: '', rest: s }; n = 1; }
  if (/^x\s*\d/i.test(rest)) return { n, unit: 'x', rest: rest.replace(/^x\s*/i, '') };
  if (unit === 'kg') { n *= 1000; unit = 'g'; } if (unit === 'l') { n *= 1000; unit = 'ml'; }
  unit = Object.keys(PLURAL).find(k => unit === k || unit === PLURAL[k]) || unit;
  return { n, unit, rest };
}
export function shopping(diet, people = 1) {
  const count = new Map(), items = new Map();
  for (const d of DAYS) for (const slot of diet.slots) {
    const id = diet.week?.[d]?.[slot] || diet.meals.find(m => m.slot === slot)?.id;
    if (id) count.set(id, (count.get(id) || 0) + 1);
  }
  for (const [id, times] of count) {
    const meal = mealById(diet, id);
    if (!meal) continue;
    for (const line of lines(meal.ingredients)) {
      const x = readIngredient(line);
      x.rest = x.rest.replace(/\s*\([^)]*\)/g, '').replace(/^pinch of /i, '').replace(/, (uncooked|cooked|chopped|diced|sliced|grated|drained|cooled)\b.*$/i, '').trim(); // the shop doesn't need to know how it's cut
      if (NOT_BOUGHT.test(x.rest)) continue;
      const key = `${x.unit}|${singular(x.rest.toLowerCase())}`, had = items.get(key) || { key, ...x, n: 0, meals: [] };
      had.n += x.n * times * people;
      if (!had.meals.includes(meal.name)) had.meals.push(meal.name);
      items.set(key, had);
    }
  }
  return [...items.values()].map(x => { const amount = !x.n ? '' : x.unit === 'g' && x.n >= 1000 ? `${tidyNumber(x.n / 1000)} kg` : x.unit === 'ml' && x.n >= 1000 ? `${tidyNumber(x.n / 1000)} L` : x.unit === '' || x.unit === 'x' ? tidyNumber(x.n) : `${tidyNumber(x.n)} ${x.n > 1 ? PLURAL[x.unit] || x.unit : x.unit}`;
    const name = x.unit === '' && x.n > 1 ? many(x.rest) : x.rest; return { key: x.key, meals: x.meals, amount, name: name[0].toUpperCase() + name.slice(1) }; });
}
const AISLES = [
  ['Frozen', /frozen/i], ['Pantry', /(peanut|almond|cashew) butter|butter beans|coconut (milk|cream)|chicken stock|fish sauce|chocolate/i], ['Meat & fish', /chicken|beef|steak|mince|pork|lamb|turkey|ham\b|bacon|salmon|tuna|fish|barramundi|prawn|\beggs?\b/i],
  ['Dairy', /\bmilk\b|yoghurt|yogurt|cheese|butter|\bcream|feta/i],
  ['Pantry', /peanut butter|oil|sauce|honey|salt|pepper\b|spice|seasoning|whey|protein|cocoa|stock|vinegar|mayo|salsa|jam\b|syrup|nuts|almond|oats|\btin|cinnamon|paprika|cumin|coffee|splenda|stevia|sugar|xanthan|passata|kernels|drink|rice cakes|bubbles|flour|\bbeans\b(?!.*fresh)|lentils|chickpeas/i],
  ['Bread, rice & pasta', /bread|sourdough|wrap|tortilla|rice|pasta|noodle|bagel|roll|crispbread|couscous/i], ['Fruit & veg', /./]];
/** The week's shopping by aisle. Uses the list Calum wrote when there is one, and otherwise adds it up from the meals. For more people it's that many times over. */
export function shoppingList(diet, people = 1) {
  if (diet.shopping?.groups?.length) {
    const read = (g, k = 1) => g.items.map(i => ({ key: i.name.toLowerCase(), ...i, ...(k > 1 && { buy: i.buy && moreOf(i.buy, k), price: i.price * k }) }));
    return { note: diet.shopping.note || '', groups: diet.shopping.groups.map(g => ({ name: g.name, items: read(g, people) })), pantry: read({ items: diet.shopping.pantry || [] }), written: true };
  }
  const all = shopping(diet, people).map(x => ({ key: x.key, name: x.name, buy: x.amount, used: x.meals.join(', '), aisle: AISLES.find(a => a[1].test(x.name))[0] }));
  return { note: '', groups: ['Meat & fish', 'Dairy', 'Fruit & veg', 'Frozen', 'Bread, rice & pasta', 'Pantry'].map(name => ({ name, items: all.filter(x => x.aisle === name) })).filter(g => g.items.length), pantry: [], written: false };
}
export const cost = items => sum(items.map(i => +i.price || 0));

const many = w => /(s|x|ch|sh)$/i.test(w) ? w : /[^aeiou]y$/i.test(w) ? w.slice(0, -1) + 'ies' : /ato$/i.test(w) ? w + 'es' : w + 's';
const pretty = n => { const whole = Math.floor(n + 1e-6), part = Object.keys(FRACTION).find(k => Math.abs(n - whole - FRACTION[k]) < 0.02); return part ? (whole || '') + part : tidyNumber(n); };
/** One ingredient line for `k` serves: "½ red capsicum" for 4 is "2 red capsicums". */
export function scaleLine(line, k) {
  if (k === 1) return line;
  const at = line.indexOf('('), main = (at < 0 ? line : line.slice(0, at)).trim(), after = at < 0 ? '' : line.slice(at);
  const x = readIngredient(main), m = main.match(/^(?:\d+(?:\.\d+)?)?\s*[½¼¾⅓⅔]?/)[0];
  const inside = after.replace(/(\d+(?:\.\d+)?|[½¼¾⅓⅔])(\s*)([a-z]*)/gi, (all, n, gap, word) => { const v = (FRACTION[n] || +n) * k; return pretty(v) + gap + (word in PLURAL && v > 1 ? PLURAL[word] : word); }).replace(/\ba small handful/i, `${k} small handfuls`);
  if (!m.trim()) return line;
  const n = (parseFloat(m) || 0) + (FRACTION[m.trim().slice(-1)] || 0), v = n * k;
  let rest = main.slice(m.length).trim();
  if (x.unit && x.unit !== 'x') { const unit = rest.split(' ')[0]; rest = [v > 1 ? PLURAL[unit.toLowerCase()] || unit : unit, ...rest.split(' ').slice(1)].join(' '); }
  else if (!x.unit && n <= 1 && v > 1) { const [name, ...more] = rest.split(','); const w = name.split(' '); w[w.length - 1] = many(w.at(-1)); rest = [w.join(' '), ...more].join(','); }
  return `${pretty(v)} ${rest}${inside ? ' ' + inside : ''}`;
}
/** "500 g" for two people is "2 x 500 g", and "7" is "14". */
const moreOf = (buy, k) => /^\d+$/.test(buy.trim()) ? String(+buy * k) : /^\d+ x /.test(buy) ? buy.replace(/^\d+/, n => n * k) : `${k} x ${buy}`;
/** "180 g chicken breast, diced (about 1)" as { amount: "180 g", name: "Chicken breast, diced", more: "about 1" }, for `k` serves. */
export function amountOf(line, k = 1) {
  const s = scaleLine(line, k), at = s.indexOf('('), main = (at < 0 ? s : s.slice(0, at)).trim(), more = at < 0 ? '' : s.slice(at).replace(/^\(|\)$/g, '').replace(/\)\s*$/, '');
  const m = main.match(/^(\d+(?:\.\d+)?\s*[½¼¾⅓⅔]?|[½¼¾⅓⅔])\s*(x\s*\d+(?:\.\d+)?\s*(?:g|ml|kg|L)\b)?\s*((?:kg|g|ml|l|tbsp|tsp|cups?|slices?|scoops?|bunch(?:es)?|tins?|tubs?|cloves?|handfuls?|punnets?|pouch(?:es)?|cans?|sachets?)\b)?\s*(?:of\s+)?(.*)$/i);
  const cap = t => t ? t[0].toUpperCase() + t.slice(1) : '';
  if (!m || !m[4]) return { amount: '', name: cap(main), more };
  const big = +m[1] >= 1000 && { g: 'kg', ml: 'L' }[m[3]]; // 1200 g reads better as 1.2 kg
  return { amount: big ? `${tidyNumber(m[1] / 1000)} ${big}` : [m[1].replace(/\s+/g, ''), m[2], m[3]].filter(Boolean).join(' '), name: cap(m[4]), more };
}
/** A step for `k` serves. Only amounts written as "100 ml of water" change with it. */
export const scaleStep = (step, k) => k === 1 ? step : step.replace(/(\d+(?:\.\d+)?) (g|ml) of /g, (_, n, u) => n * k >= 1000 ? `${tidyNumber(n * k / 1000)} ${u === 'g' ? 'kg' : 'L'} of ` : `${tidyNumber(n * k)} ${u} of `);
/** What the Diet tab needs to know without opening the whole plan. */
export const dietSummary = d => ({ name: d.name || '', about: d.about || '', targets: d.targets || {}, meals: d.meals?.length || 0 });
export const lines = t => String(t || '').split('\n').map(s => s.trim()).filter(Boolean);
export const weekDates = weekOf;

/* Foods and seasonings a recipe can mention. Used to catch a step that needs something the ingredients never listed. */
const FOODS = ['almond', 'apple', 'avocado', 'bacon', 'banana', 'basil', 'beans', 'beef', 'berries', 'bread', 'broccoli', 'broccolini', 'butter', 'capsicum', 'carrot', 'cheese', 'chicken', 'chilli', 'chocolate', 'cinnamon', 'cocoa', 'coriander', 'corn', 'cream', 'cucumber', 'curry', 'egg', 'fajita seasoning', 'flour', 'garlic', 'ginger', 'ham', 'honey', 'hot sauce', 'lemon', 'lettuce', 'lime', 'mango', 'mayonnaise', 'milk', 'mince', 'mushroom', 'mustard', 'noodle', 'oats', 'oil', 'onion', 'paprika', 'parmesan', 'parsley', 'pasta', 'peanut butter', 'peas', 'pepper', 'pork', 'potato', 'prawn', 'rice', 'salad', 'salmon', 'salsa', 'salt', 'sesame', 'sourdough', 'soy sauce', 'spinach', 'steak', 'stock', 'sugar', 'sweet chilli', 'tomato', 'tortilla', 'tuna', 'turkey', 'vinegar', 'whey', 'yoghurt'];
const FILLER = /^(plain|low|light|lean|large|small|medium|grated|shaved|skinless|frozen|fresh|mixed|uncooked|cooked|about|skin|optional|handful|from|tins?|trimmed|such|dried|reduced|wholemeal|scoops?|pinch|tbsp|tsp|slices?|cups?|bunch|cloves?|springwater|fillets?|with|baby|bagged|dairy|squares|chopped|diced|sliced|brown|white|black|green|half|your|choice)$/;
const singular = w => w.replace(/ies$/, 'y').replace(/(o)es$/, '$1').replace(/s$/, '');
/** Slips in a recipe: listed but never used, or used but never listed. */
export function recipeGaps(m) {
  const list = lines(m.ingredients), how = String(m.method || '').toLowerCase(), have = String(m.ingredients || '').toLowerCase(), out = [];
  if (!list.length || !how.trim()) return list.length ? ['No method yet'] : ['No ingredients yet'];
  for (const l of list) {
    const words = (l.toLowerCase().split('(')[0].match(/\p{L}{3,}/gu) || []).filter(w => !FILLER.test(w));
    if (words.length && !words.some(w => how.includes(w) || how.includes(singular(w)))) out.push(`“${l}” is never used in the method`);
  }
  for (const f of FOODS) if (new RegExp(`\\b${f}`).test(how) && !have.includes(f) && !(f === 'pepper' && /pepper/.test(have))) out.push(`The method uses ${f}, but it isn’t in the ingredients`);
  return out;
}
