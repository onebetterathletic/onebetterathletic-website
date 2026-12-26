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
      const x = readIngredient(line);
      x.rest = x.rest.replace(/\s*\([^)]*\)/g, '').replace(/^pinch of /i, '').replace(/, (uncooked|cooked|chopped|diced|sliced|grated|drained|cooled)\b.*$/i, '').trim(); // the shop doesn't need to know how it's cut
      if (NOT_BOUGHT.test(x.rest)) continue;
      const key = `${x.unit}|${singular(x.rest.toLowerCase())}`, had = items.get(key) || { key, ...x, n: 0, meals: [] };
      had.n += x.n * times;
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
/** The week's shopping by aisle. Uses the list Calum wrote when there is one, and otherwise adds it up from the meals. */
export function shoppingList(diet) {
  if (diet.shopping?.groups?.length) {
    const read = g => g.items.map(i => ({ key: i.name.toLowerCase(), ...i }));
    return { note: diet.shopping.note || '', groups: diet.shopping.groups.map(g => ({ name: g.name, items: read(g) })), pantry: read({ items: diet.shopping.pantry || [] }), written: true };
  }
  const all = shopping(diet).map(x => ({ key: x.key, name: x.name, buy: x.amount, used: x.meals.join(', '), aisle: AISLES.find(a => a[1].test(x.name))[0] }));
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
