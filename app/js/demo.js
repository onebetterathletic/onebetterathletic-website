// The demo: made-up clients and numbers, saved only in this browser.
import { handle, PHOTOS } from './core.js';
import { addDays, clone, DAYS, monday, today, weekOf } from './util.js';
import { parseSets } from './training.js';

const KEY = 'oba:demo2';
let mem = null;
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* keep going in memory */ } };
function data() {
  if (mem) return mem;
  try { mem = JSON.parse(localStorage.getItem(KEY)); } catch { mem = null; }
  if (!mem || !mem.users) { mem = seed(); persist(); }
  return mem;
}
export const demoUser = {
  get id() { return data().as || 'john'; },
  set(id) { data().as = id; persist(); },
  list: () => data().users,
  reset() { const as = data().as; mem = seed(); mem.as = as; persist(); },
};

const store = {
  users: async () => clone(data().users),
  user: async id => clone(data().users.find(u => u.id === id) || null),
  async saveUser(u) { Object.assign(data().users.find(x => x.id === u.id), u); persist(); },
  async removeUser(id) { const d = data(); d.users = d.users.filter(u => u.id !== id); delete d.docs[id]; persist(); },
  docs: async o => clone((data().docs[o] || []).filter(d => d.kind !== 'photo')),
  doc: async (o, k, i) => clone((data().docs[o] || []).find(d => d.kind === k && d.id === i) || null),
  async put(o, kind, id, value) {
    const list = data().docs[o] ||= [];
    const d = list.find(x => x.kind === kind && x.id === id);
    if (d) d.data = clone(value); else list.push({ kind, id, data: clone(value) });
    persist();
  },
  async del(o, kind, id) { data().docs[o] = (data().docs[o] || []).filter(d => !(d.kind === kind && d.id === id)); persist(); },
};

export async function demoCall(method, path, body) {
  const me = await store.user(demoUser.id) || await store.user('coach');
  if (method === 'POST' && path === '/clients') {
    const id = 'c' + Date.now().toString(36);
    data().users.push({ id, role: 'client', name: body.name, email: body.email, status: 'invited', joined: today(), lastSeen: null });
    data().docs[id] = []; persist();
    return { id, link: 'https://onebetterathletic.com/app/#/join/demo-link' };
  }
  if (method === 'POST' && path.endsWith('/invite')) return { link: 'https://onebetterathletic.com/app/#/join/demo-link' };
  if (method === 'POST' && path === '/logout') return { ok: true };
  if (me.lastSeen !== today()) { me.lastSeen = today(); await store.saveUser(me); }
  return clone(await handle(store, me, method, path, body, today()));
}

/* ---------- made-up data ---------- */
function rng(seedNo) { let a = seedNo; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

const ex = (tag, name, sets, load, rest = 90, note = '') => ({ id: (tag + name).toLowerCase().replace(/[^a-z0-9]/g, ''), tag, name, sets, load, rest, note, demo: '' });
function sampleProgram(start) {
  const days = p => [
    { id: p + '1', name: 'Lower Strength', warmup: 'Bike 5 min, hips and ankles, 2 light squat sets', exercises: [
      ex('A1', 'Back Squat', p === 'a' ? '4 x 8' : '5 x 5', p === 'a' ? 'Leave 2 reps in the tank' : 'Heavier than block 1', 150), ex('A2', 'Pogo Hops', '4 x 15', 'Bodyweight, quick feet', 150),
      ex('B1', 'Romanian Deadlift', '3 x 10', 'Slow on the way down', 90), ex('B2', 'Side Plank', '3 x 30 sec ea', 'Bodyweight', 60), ex('C1', 'Walking Lunge', '3 x 12 ea', 'Dumbbells', 90)] },
    { id: p + '2', name: 'Upper Push & Pull', warmup: 'Band pull-aparts, scap push-ups, light bench', exercises: [
      ex('A1', 'Bench Press', p === 'a' ? '4 x 8' : '5 x 5', 'Pause on the chest', 120), ex('A2', 'Chest-Supported Row', '4 x 10', 'Squeeze at the top', 120),
      ex('B1', 'Half-Kneeling Press', '3 x 10 ea', 'One dumbbell', 75), ex('B2', 'Lat Pulldown', '3 x 12', 'Moderate', 75), ex('C1', 'Farmer Carry', '3 x 40 sec', 'Heavy', 60)] },
    { id: p + '3', name: 'Speed & Conditioning', warmup: 'Skips, A-runs, 3 build-up sprints', exercises: [
      ex('A1', 'Box Jump', '4 x 4', 'Full reset each rep', 90), ex('B1', 'Sled Push', '5 x 20 sec', 'Fast and heavy', 90), ex('C1', 'Assault Bike', '6 x 30 sec', 'Hard, 30 sec easy between', 30)] },
    { id: p + '4', name: 'Full Body Power', warmup: 'Row 5 min, hinges, light trap bar set', exercises: [
      ex('A1', 'Trap Bar Deadlift', p === 'a' ? '4 x 6' : '5 x 4', 'Drive the floor away', 150), ex('B1', 'Incline Dumbbell Press', '3 x 10', 'Moderate', 90), ex('B2', 'Single-Arm Row', '3 x 10 ea', 'Moderate', 90), ex('C1', 'Pallof Press', '3 x 12 ea', 'Cable or band', 45)] },
  ];
  return { name: 'Pre-Season Strength', start, phases: [{ name: 'Build the base', from: 1, to: 4, days: days('a') }, { name: 'Heavier, lower reps', from: 5, to: 8, days: days('b') }] };
}
const BASE = { 'Back Squat': 100, 'Romanian Deadlift': 80, 'Walking Lunge': 16, 'Bench Press': 77.5, 'Chest-Supported Row': 60, 'Half-Kneeling Press': 18, 'Lat Pulldown': 55, 'Farmer Carry': 32, 'Trap Bar Deadlift': 130, 'Incline Dumbbell Press': 28, 'Single-Arm Row': 32, 'Pallof Press': 15, 'Sled Push': 80 };

const meal = (id, slot, name, prep, time, kcal, p, c, f, ingredients, method) => ({ id, slot, name, prep, time, kcal, p, c, f, ingredients, method });
function sampleDiet(kcal, protein) {
  const meals = [
    meal('eggs', 'Breakfast', 'Eggs, sourdough and berries', '10 min', '10 min', 540, 36, 45, 23, '3 eggs\n2 slices sourdough\n10 g butter\n1 cup berries', 'Scramble the eggs in the butter over a low heat.\nToast the sourdough.\nServe with the berries on the side.'),
    meal('yog', 'Breakfast', 'Greek yoghurt, honey and banana', 'No cooking', '3 min', 480, 38, 62, 9, '300 g Greek yoghurt\n1 banana\n1 tbsp honey\n30 g oats', 'Stir the oats through the yoghurt.\nTop with banana and honey.'),
    meal('beefrice', 'Lunch', 'Beef and rice bowl', 'Cook 4 serves on Sunday', '25 min', 680, 52, 74, 18, '180 g lean beef strips\n200 g cooked rice\n1 cup cucumber and tomato\n1 tbsp soy sauce', 'Fry the beef in a hot pan for 4 minutes.\nAdd the soy sauce and toss.\nServe over rice with the salad.'),
    meal('wrap', 'Lunch', 'Chicken and avocado wraps', '10 min', '10 min', 640, 50, 58, 22, '160 g cooked chicken\n2 wraps\n½ avocado\nHandful of lettuce', 'Mash the avocado onto the wraps.\nAdd chicken and lettuce, then roll.'),
    meal('shake', 'Snack', 'Protein shake and an apple', 'Grab and go', '2 min', 290, 32, 36, 3, '1 scoop whey\n250 ml milk\n1 apple', 'Shake the whey and milk.\nEat the apple on the side.'),
    meal('steak', 'Dinner', 'Steak, potatoes and green beans', '25 min', '25 min', 690, 55, 56, 25, '220 g rump steak\n300 g potatoes\n100 g green beans\n10 g butter', 'Boil the potatoes for 15 minutes.\nCook the steak 3 to 4 minutes each side, then rest it for 5.\nSteam the beans and finish everything with the butter.'),
    meal('salmon', 'Dinner', 'Salmon, rice and mango salsa', '20 min', '20 min', 670, 44, 70, 22, '170 g salmon\n200 g cooked rice\n½ mango\nLime and coriander', 'Pan-fry the salmon 4 minutes skin side down, then 3 on the other side.\nDice the mango with lime and coriander.\nServe over the rice.'),
    meal('choc', 'Treat', 'Dark chocolate and strawberries', 'No cooking', '1 min', 180, 3, 18, 11, '25 g dark chocolate\n1 cup strawberries', 'That’s it. Enjoy it.'),
  ];
  const week = {};
  DAYS.forEach((d, i) => { week[d] = { Breakfast: i > 4 ? 'eggs' : 'yog', Lunch: i % 2 ? 'wrap' : 'beefrice', Snack: 'shake', Dinner: i % 2 ? 'salmon' : 'steak', Treat: 'choc' }; });
  return { targets: { kcal, p: protein, c: 260, f: 75, water: 3 }, slots: ['Breakfast', 'Lunch', 'Snack', 'Dinner', 'Treat'], meals, week,
    tips: ['Swap any lunch for any other lunch, and any dinner for any other dinner.', 'Prep twice a week: Sunday and Wednesday.'] };
}

function seed() {
  const t = today(), thisMon = monday(t), start = addDays(thisMon, -28);
  const users = [
    { id: 'coach', role: 'coach', name: 'Calum Gahan', email: 'coach@example.com', status: 'active', joined: start, lastSeen: t },
    { id: 'john', role: 'client', name: 'John Dory', email: 'john@example.com', status: 'active', joined: addDays(start, -3), lastSeen: t },
    { id: 'maya', role: 'client', name: 'Maya Brooks', email: 'maya@example.com', status: 'active', joined: addDays(start, -3), lastSeen: addDays(t, -1) },
    { id: 'sam', role: 'client', name: 'Sam Keller', email: 'sam@example.com', status: 'active', joined: addDays(start, 9), lastSeen: t },
    { id: 'theo', role: 'client', name: 'Theo Laurent', email: 'theo@example.com', status: 'active', joined: addDays(start, -40), lastSeen: addDays(t, -6) },
    { id: 'nina', role: 'client', name: 'Nina Park', email: 'nina@example.com', status: 'active', joined: t, lastSeen: t },
  ];
  const docs = { coach: [{ kind: 'template', id: 'preseason', data: sampleProgram('') }] };
  const person = (id, o) => {
    const r = rng(o.seed), list = docs[id] = [];
    const put = (kind, i, value) => list.push({ kind, id: i, data: value });
    put('profile', 'main', { goal: o.goal, startWeight: o.from });
    put('membership', 'main', { plan: o.plan, currency: o.cur, founding: o.founding, status: o.status || 'active', start: o.start, whatsapp: '' });
    for (const v of o.photos || []) put('photo-added', v, { date: o.start, consent: true, sample: true });
    const program = o.train && sampleProgram(o.fresh ? thisMon : start), diet = o.kcal && sampleDiet(o.kcal, o.protein);
    if (program) put('program', 'main', program);
    if (diet) put('diet', 'main', diet);
    if (o.fresh) return;
    for (let w = 0; w <= 4; w++) {
      const week = weekOf(addDays(start, w * 7));
      if (program) {
        const phase = program.phases[w < 4 ? 0 : 1];
        [0, 1, 3, 4].forEach((di, i) => {
          const date = week[di];
          if (date >= t || (o.stops && date > addDays(t, -o.stops)) || r() > o.effort) return;
          const day = phase.days[i];
          put('log', date, { dayId: day.id, name: day.name, week: w + 1, started: 0, minutes: 48 + Math.round(r() * 20), finished: true, feel: 3 + Math.round(r() * 2),
            note: w === 3 && i === 0 ? 'Last set of squats was a grind but got it.' : '',
            exercises: day.exercises.map(e => ({ id: e.id, name: e.name, scheme: e.sets, sets: parseSets(e.sets).map(s => {
              const b = BASE[e.name] ? Math.round(BASE[e.name] * o.strong * (w < 4 ? 1 : 1.08) / 2.5) * 2.5 + w * 2.5 : null;
              return s.secs ? { kg: b, secs: s.secs, done: true } : { kg: b, reps: s.reps - (r() > 0.93 ? 1 : 0), done: true };
            }) })) });
        });
      }
      week.forEach((date, di) => {
        if (date > t || (o.stops && date > addDays(t, -o.stops))) return;
        const past = date < t, d = { meals: {}, water: past ? Math.round((2 + r() * 1.5) * 4) / 4 : 0.75 };
        if (past) d.sleep = Math.round((6.5 + r() * 2) * 2) / 2;
        if (diet) diet.slots.forEach((slot, si) => { if (past ? r() < o.food : si === 0) d.meals[slot] = { done: true }; });
        if (past && [0, 2, 4].includes(di)) d.weight = Math.round((o.from - o.drop * (w * 7 + di) / 7 + (r() - 0.5) * 0.9) * 10) / 10;
        put('day', date, d);
      });
      if (w < 4 && !(o.stops && w === 3)) {
        const id = week[0];
        put('checkin', id, { date: week[6], weight: Math.round((o.from - o.drop * (w + 1)) * 10) / 10, sleep: 3 + Math.round(r() * 2), energy: 3 + Math.round(r() * 2), hunger: 2 + Math.round(r() * 2), stress: 2 + Math.round(r() * 2), training: 4, note: o.notes[w] || '' });
        if (w < 3 || o.replied) put('reply', 'checkin:' + id, { text: o.replies[w] || 'Good week. Keep it rolling.', date: addDays(week[6], 1) });
      }
    }
  };
  person('john', { seed: 7, goal: '100 kg down to 85 kg, and keep my strength', plan: 'performance', cur: 'AUD', founding: true, start: addDays(start, -3), train: true, kcal: 2700, protein: 200, effort: 0.95, food: 0.88, strong: 1, from: 100, drop: 0.6,
    notes: ['First week done. Legs are cooked.', 'Slept better this week.', 'Busy at work but got every session in.', 'Feeling strong. Can we push the bench a bit more?'], replies: ['Great start. The soreness settles by week two.', 'Sleep is where the gains happen. Keep it up.', 'That’s the standard. Next week we go again.'] });
  person('maya', { seed: 21, goal: 'Get faster for touch footy season', plan: 'training', cur: 'AUD', founding: true, start: addDays(start, -3), train: true, effort: 0.8, food: 0, strong: 0.6, from: 66, drop: 0.05, photos: PHOTOS, replied: true, notes: ['Loved the sprints.', '', 'Missed one, had a wedding.', 'Back on it.'], replies: [] });
  person('sam', { seed: 33, goal: 'Eat better around shift work', plan: 'nutrition', cur: 'EUR', start: addDays(start, 9), kcal: 2300, protein: 170, effort: 0, food: 0.7, strong: 1, from: 84, drop: 0.4, photos: PHOTOS, notes: ['', '', 'Night shifts were tough.', 'Easier this week. Prep helped a lot.'], replies: [] });
  person('theo', { seed: 45, goal: 'Come back stronger after a long off-season', plan: 'performance', cur: 'EUR', status: 'due', start: addDays(start, -40), train: true, kcal: 2900, protein: 190, effort: 0.7, food: 0.5, strong: 0.9, from: 92, drop: 0.1, stops: 6, photos: PHOTOS, notes: ['Good.', 'Travelled for work.', ''], replies: [] });
  person('nina', { seed: 3, goal: 'First proper program', plan: 'performance', cur: 'USD', founding: true, start: t, train: true, kcal: 2200, protein: 150, from: 68, fresh: true });
  return { as: 'john', users, docs };
}
