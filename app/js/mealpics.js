// A photo for every meal. Each meal finds one by its name, and Calum can pick another when he edits the meal.
import { html, icon } from './util.js';

/* First match wins, so the exact dishes come before the general ones. */
const PICS = [
  ['overnight-oats', 'Overnight oats', /overnight|bircher|chia|soaked oats/],
  ['french-toast', 'French toast', /french toast/],
  ['banana-bread', 'Banana bread', /banana (bread|loaf)|muffin/],
  ['egg-wrap', 'Egg wrap', /\b(eggs?|brekky|breakfast)\b.*\b(wrap|burrito)|\b(wrap|burrito)\b.*\beggs?\b/],
  ['omelette', 'Omelette', /omelett?e|frittata/],
  ['salmon-toast', 'Salmon toast', /(salmon|avo\w*).*(toast|bagel|sourdough)/],
  ['peanut-butter-toast', 'Peanut butter toast', /(peanut|nut butter|banana).*toast|toast.*(peanut|banana|honey|jam)/],
  ['bacon-eggs', 'Bacon and eggs', /bacon|fried eggs?/],
  ['fried-rice', 'Fried rice', /fried rice|nasi/],
  ['scrambled-eggs', 'Scrambled eggs', /\beggs?\b(?!.*(noodle|salad))/],
  ['pancakes', 'Pancakes', /pancake|waffle|crepe|pikelet/],
  ['yoghurt-banana', 'Yoghurt and banana', /yogh?urt.*banana|banana.*yogh?urt/],
  ['yoghurt-berries', 'Yoghurt and berries', /yogh?urt|yopro|granola|muesli(?! bar)|cottage cheese/],
  ['porridge', 'Oats', /\boats?\b|oatmeal|porridge|weet-?bix|cereal/],
  ['berry-smoothie', 'Smoothie', /smoothie/],
  ['rice-cakes', 'Rice cakes', /rice cakes?|corn thins|crispbread|cruskits|crackers/],
  ['hot-chocolate', 'Hot chocolate', /hot (choc|cocoa)|milo/],
  ['shake', 'Protein shake', /shake|whey|protein (drink|water)|glass of milk/],
  ['mousse', 'Chocolate mousse', /mousse|pudding|custard/],
  ['protein-balls', 'Protein balls', /(protein|bliss|energy) ?balls?|(protein|muesli) bar/],
  ['brownie', 'Brownie', /brownie|\bcake\b/],
  ['meatball-pasta', 'Meatballs and pasta', /meatballs?.*(pasta|spaghetti)|(pasta|spaghetti).*meatball/],
  ['meatballs', 'Meatballs', /meatball|rissole|kofta/],
  ['fajitas', 'Fajita wraps', /fajita.*(wrap|taco|tortilla)|fajitas/],
  ['chicken-beans', 'Chicken and green beans', /(chicken|turkey|pork|beef).*\bbeans\b|\bbeans\b.*(chicken|turkey)/],
  ['tacos', 'Tacos', /\btacos?\b(?!.*(bowl|mince|salad))/],
  ['taco-bowl', 'Taco mince bowl', /taco|nacho/],
  ['burrito-bowl', 'Burrito bowl', /burrito|mexican|poke/],
  ['chicken-wrap', 'Wrap', /wraps?\b|tortilla|\bpita\b|kebab|souvlaki|gyros/],
  ['burger', 'Burger', /burger/],
  ['sandwich', 'Sandwich', /sandwich|toastie|\brolls?\b|bagel|\btoast\b/],
  ['pasta-salad', 'Pasta salad', /(tuna|salad|cold).*pasta|pasta.*(salad|tuna)/],
  ['tuna-salad', 'Tuna salad', /tuna(?!.*rice)/],
  ['bolognese', 'Bolognese', /bolognese|spag|pasta|lasagne|penne|macaroni/],
  ['noodles', 'Noodles', /noodle|stir.?fry|chow mein|pad thai|ramen/],
  ['curry', 'Curry', /curry|butter chicken|tikka|masala|korma|chilli con/],
  ['soup', 'Soup', /soup|stew|broth|casserole/],
  ['salmon-rice', 'Salmon and rice', /(salmon|tuna|fish|barramundi|prawns?).*(rice|bowl)/],
  ['salmon-greens', 'Salmon and greens', /salmon|\bfish\b|barramundi|snapper|\bcod\b|prawns?/],
  ['steak-mash', 'Steak, potato and veg', /steak.*(mash|potato|veg|salad|broccoli|greens|beans)/],
  ['steak', 'Steak', /steak|\bbeef\b(?!.*rice)|lamb|roast (beef|pork)/],
  ['chicken-traybake', 'Chicken tray bake', /tray ?bake|roast(ed)? chicken|drumstick|chicken thighs?/],
  ['grilled-chicken-rice', 'Grilled chicken and rice', /(fajita|grilled|peri|lemon|bbq|cajun).*(chicken|turkey).*rice/],
  ['glazed-chicken', 'Honey soy chicken', /(honey|soy|teriyaki|sticky|sesame|sweet chilli).*(chicken|pork)(?!.*(rice|salad))/],
  ['chicken-rice', 'Chicken and rice', /(chicken|turkey|pork|beef|mince).*rice|rice bowl/],
  ['chicken-salad', 'Chicken salad', /salad/],
  ['chicken-veg', 'Chicken and veg', /chicken|turkey/],
  ['chocolate', 'Chocolate', /choc/],
  ['nuts', 'Nuts', /\bnuts\b|almonds|cashews|trail mix/],
  ['fruit', 'Fruit', /fruit|\b(apple|banana|orange|mango|berries|grapes|watermelon|kiwi)s?\b/],
];
export const PHOTOS = PICS.map(([key, name]) => [key, name]);
/** Which photo a meal shows: the one Calum picked, or the best match for its name. Empty means none. */
export function photoOf(meal) {
  if (meal.photo) return PICS.some(p => p[0] === meal.photo) ? meal.photo : '';
  const name = String(meal.name || '').toLowerCase();
  return PICS.find(p => p[2].test(name))?.[0] || '';
}
export const photoUrl = (key, small = false) => `/app/img/meals/${key}${small ? '-s' : ''}.webp`;
/** The little square photo beside a meal. */
export function thumb(meal) {
  const key = photoOf(meal);
  return key ? html`<img class="mthumb" src="${photoUrl(key, true)}" alt="" width="64" height="64" loading="lazy" decoding="async">` : html`<span class="mthumb mthumb--none">${icon('eat')}</span>`;
}
/** The big photo behind a title. A meal without one gets the plain kitchen shot. */
export const bigPhoto = meal => { const key = photoOf(meal); return key ? photoUrl(key) : '/app/img/food.webp'; };
