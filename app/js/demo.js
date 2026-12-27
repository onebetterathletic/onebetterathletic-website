// The demo: made-up clients and numbers, saved only in this browser.
import { clipLanded, handle, PHOTOS } from './core.js';
import { addDays, clone, monday, today, toDate, weekOf } from './util.js';
import { dietSummary } from './food.js';
import { summary } from './pack.js';
import { cuttingDiet, cuttingProgram } from './sample.js';
import { norm, parseSets, phaseFor } from './training.js';

const KEY = 'oba:demo9';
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
  bills: async () => [],
  users: async () => clone(data().users),
  user: async id => clone(data().users.find(u => u.id === id) || null),
  async saveUser(u) { Object.assign(data().users.find(x => x.id === u.id), u); persist(); },
  async removeUser(id) { const d = data(); d.users = d.users.filter(u => u.id !== id); delete d.docs[id]; d.clips = d.clips.filter(c => c.owner !== id); persist(); },
  docs: async (o, from = '') => clone((data().docs[o] || []).filter(d => !['photo', 'clip-thumb'].includes(d.kind) && (!['log', 'day'].includes(d.kind) || d.id >= from))),
  doc: async (o, k, i) => clone((data().docs[o] || []).find(d => d.kind === k && d.id === i) || null),
  templates: async o => (data().docs[o] || []).filter(d => d.kind === 'template').map(d => ({ kind: d.kind, id: d.id, data: clone(summary(d.data)) })),
  diets: async o => (data().docs[o] || []).filter(d => d.kind === 'dietplan').map(d => ({ kind: d.kind, id: d.id, data: clone(dietSummary(d.data)) })),
  meals: async o => (data().docs[o] || []).filter(d => d.kind === 'meal').map(d => ({ kind: d.kind, id: d.id, data: clone(d.data) })),
  async put(o, kind, id, value) {
    const list = data().docs[o] ||= [];
    const d = list.find(x => x.kind === kind && x.id === id);
    if (d) d.data = clone(value); else list.push({ kind, id, data: clone(value) });
    persist();
  },
  async del(o, kind, id) { data().docs[o] = (data().docs[o] || []).filter(d => !(d.kind === kind && d.id === id)); persist(); },
  clip: async id => clone(data().clips.find(c => c.id === id) || null),
  clips: async o => clone(data().clips.filter(c => c.owner === o)),
  clipSpace: async () => data().clips.reduce((n, c) => n + c.size, 0),
  oldClips: async (cut, stale) => clone(data().clips.filter(c => c.added < cut || (!c.ready && c.added < stale))),
  async addClip(c, limit) {
    if (await store.clipSpace() + c.size > limit.total || (await store.clips(c.owner)).length >= limit.each) return null;
    const id = 'c' + Date.now().toString(36);
    data().clips.push({ ...c, id, added: Date.now(), ready: false }); persist();
    return id;
  },
  async removeVideo(id) { data().clips = data().clips.filter(c => c.id !== id); delete films[id]; persist(); },
};
/* Clips sent in the demo stay in this tab. After a refresh, the drawn example plays instead. */
const films = {};
export const demoClip = id => films[id] || '/app/img/demo-squat.mp4';
export async function demoVideo(id, blob, progress) {
  for (let i = 1; i <= 5; i++) { await new Promise(r => setTimeout(r, 120)); progress(i / 5); }
  const c = data().clips.find(x => x.id === id);
  films[id] = URL.createObjectURL(blob); c.ready = true; persist();
  await clipLanded(store, c);
}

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

/** One program at three levels in two 4-week blocks, made from the starter program. */
function demoLibrary() {
  const base = cuttingProgram(), out = [];
  for (const level of ['Beginner', 'Intermediate', 'Experienced']) for (const part of [1, 2]) {
    const ph = base.phases[part - 1] || base.phases[0], cutDown = e => level === 'Beginner' ? { ...e, sets: e.sets.replace(/^(\d+) x/, '3 x') } : { ...e };
    out.push({ kind: 'template', id: `fat-loss-${level.toLowerCase()}-${part}`, data: { group: 'Men', type: 'Fat Loss', level, part, name: `Fat Loss, ${level}, Block ${part}`, start: '', notes: base.notes || [], phases: [1, 2, 3, 4].map(w => ({ name: `Week ${w}`, from: w, to: w, days: clone(ph.days).slice(0, level === 'Beginner' ? 3 : 9).map((d, i) => ({ ...d, id: `${level[0]}${part}w${w}d${i}`, exercises: d.exercises.map(cutDown) })) })) } });
  }
  return [...out, { kind: 'template', id: 'preseason', data: sampleProgram('') }];
}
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
  return { pid: 'preseason', name: 'Pre-Season Strength', start, phases: [{ name: 'Build the base', from: 1, to: 4, days: days('a') }, { name: 'Heavier, lower reps', from: 5, to: 8, days: days('b') }] };
}
const BASE = { 'Back Squat': 100, 'Romanian Deadlift': 80, 'Walking Lunge': 16, 'Bench Press': 77.5, 'Chest-Supported Row': 60, 'Half-Kneeling Press': 18, 'Lat Pulldown': 55, 'Farmer Carry': 32, 'Trap Bar Deadlift': 130, 'Incline Dumbbell Press': 28, 'Single-Arm Row': 32, 'Pallof Press': 15, 'Sled Push': 80,
  'Single-Leg Calf Raise': 20, 'Bulgarian Split Squat': 17.5, 'Heel-Elevated Goblet Squat': 24, 'Leg Extension': 50, 'Double-Leg Calf Raise': 80, 'Incline Barbell Bench': 70, 'DB External Rotation Complex': 5, 'Full-Range DB Fly': 8, 'DB Upright Chest Raise': 10, 'Cable Fly': 15, 'Decline DB Bench (drop set)': 40, 'Plate Squeeze Press': 10,
  'Incline DB Row + Pause': 26, 'DB Shrug + Band': 32, 'Underhand Chin-Up': 2.5, 'Straight-Arm Pulldown': 30, 'Double-Tap Bench Pull': 50, 'Single-Arm Tripod Row': 34, 'Single-Arm High-Elbow Row': 24, 'Renegade Row': 15, 'T-Bar Row + 2 sec Pause': 50, 'Seated Cable Row + Pause': 55,
  'Strict BB Military Press': 50, 'Forward-Leaning DB Press': 18, 'DB Lateral Raise': 10, 'DB Front Raise': 10, 'Rear Delt Fly': 10, 'Arnold Press': 18, 'Upright Row': 30, 'Landmine Press': 30, 'BB Head Scraper': 25, 'Close-Grip Bench': 65, 'DB Skull Crusher': 12, 'Reverse Curl': 25, '21s': 20, 'Tricep Extension': 25, 'Rope Cable Curl': 25 };
const LIGHT = /raise|fly|rotation|curl|skull|pallof|squeeze|extension|pulldown|half-kneeling|lunge|scraper|21s/i;
/** What someone would have lifted that day: up a little every few weeks, small jumps on small lifts, pyramids and drop sets as written. */
function weightsFor(name, scheme, sets, w, strong, r) {
  const base = BASE[name];
  if (!base) return sets.map(() => null);
  const small = LIGHT.test(name), step = small ? 1 : 2.5, up = Math.floor((w - 1) * (small ? 0.18 : 0.45) + r() * 0.8) * step, low = sets[0]?.reps <= 6 && !small ? 1.05 : 1;
  const top = Math.max(step, Math.round(base * strong * low / step) * step + up), pyramid = /^\d+, /.test(scheme) && !/drop set/.test(name);
  return sets.map((s, i) => s.type === 'drop' ? Math.round(top * 0.7 / step) * step : /drop set/.test(name) ? Math.max(10, top - i * 10) : pyramid ? top - [10, 5, 0, 0][i] : top);
}

/** A few real YouTube videos, so the Videos page can be tried out. Name, then the pick and two others: id, title, channel, views. */
const DEMO_VIDEOS = [
  ['Back Squat', ['PPmvh7gBTi0', 'Do You Have A Perfect Squat? (Find Out)', 'Jeff Nippard', 15000000], ['BdWvFej9DR0', 'Different squat stances target different muscle groups:', 'ArielYu_Fit', 18000000], ['MLoZuAkIyZI', 'Best Squat Tutorial Ever Made', 'Davis Diley', 10000000]],
  ['Bench Press', ['_FkbD0FhgVE', 'Perfect Bench Press Form (DO THIS!)', 'Andrew Kwong (DeltaBolic)', 59000000], ['PTzUJkPrrDw', 'Bench Press Form Guide', 'Andrew Kwong (DeltaBolic)', 24000000], ['hWbUlkb5Ms4', 'How To Bench Press With Perfect Technique (5 Steps)', 'Jeff Nippard', 14000000]],
  ['Lat Pulldown', ['bNmvKpJSWKM', 'The PERFECT Lat Pulldown (DO THIS!)', 'Andrew Kwong (DeltaBolic)', 16000000], ['hnSqbBk15tw', 'Stop Messing Up Your Lat Pulldowns', 'Jeff Nippard', 16000000], ['S481pmnNTYY', 'FIX THIS Lat Pulldown Mistake', 'Andrew Kwong (DeltaBolic)', 13000000]],
  ['Pallof Press', ['nQMSMaPm9PA', 'How to Actually Target Your Whole Core with Pallof Press. Training program link ', 'Gymbro001 | Workout Form & Muscle Growth', 185000], ['CEvBwkCxP1o', 'Try this pallof press for great rotational strength for athletes or anyone', 'Dr. Rob Jones', 311000], ['P1H4IzD9rbQ', 'How to PROPERLY Pallof Press', 'Colossus Fitness', 132000]],
  ['Romanian Deadlift', ['5rIqP63yWFg', 'RDL Tutorial: 3 Simple Steps', 'Davis Diley', 11000000], ['CBOhr6H7BEY', 'RDL Tips', 'ArielYu_Fit', 7200000], ['Wou9zVQrAfs', 'Romanian vs Stiff-Leg Deadlift (KNOW THE DIFFERENCE!)', 'Andrew Kwong (DeltaBolic)', 6600000]],
  ['Side Plank', ['fzLeV8X0Gb8', 'Side Plank', 'Onnit Academy', 922000], ['Ye7G1wQCMgk', 'Side Plank Form Fix (Most People Do This WRONG)', 'jackedaakash', 418000]],
  ['Sled Push', ['irHpYfOVReY', 'Hyrox sled push dos & don’ts', 'Rachelokfit', 151000], ['NbssXzTxZxU', 'Don’t let the sled push ruin your Hyrox race', 'Lhea Terzaki', 25000], ['kkbK5xuLwE0', 'This Woman’s Strength Is INSANE! Heavy Sled Push', 'ATHENA MUSCLE OFFICIAL', 30000]],
  ['Trap Bar Deadlift', ['kpyCkyVIxjI', 'How to Do a Trap Bar Deadlift', 'Phil Daru', 213549], ['y5yEmMKdW6I', 'Trap Bar Deadlift Form Guide: Setup & Technique Tips', 'Pure Motion Fitness', 17123], ['vxLvY_gLcjs', 'Trap Bar Deadlift: Proper Form (Hex Bar)', 'Train with Erika', 9900]],
  ['Bulgarian Split Squat', ['uBSoEWZu07k', 'Bulgarian Split Squat – Key Tips for Glute-Focused', 'ArielYu_Fit', 7700000], ['uODWo4YqbT8', 'How to Bulgarian Split Squat | 3 Simple Steps', 'Davis Diley', 7100000], ['or1frhkjBDc', 'Bulgarian Split Squat Setup & Form Tips (DO THIS!)', 'Andrew Kwong (DeltaBolic)', 6600000]],
  ['Wall Sit', ['RIFMRMwCUjE', 'Wall Sit | Leg Strength Exercise for Adults 40+', 'Train With David P', 254000], ['x51GG9ZbghU', 'Wall Sit Progression for Women Over 40 | 4 Levels From Beginner to Single-Leg', 'Women’s Strength Academy NYC', 69000], ['WHy4tF8mtlw', 'Wall Sits: 5 Powerful Benefits for Stronger Legs, Knee Stability & Healthy Aging', 'Ladyshieldssfit', 43000]],
  ['Leg Extension', ['iQ92TuvBqRo', 'The Perfect Leg Extension', 'Andrew Kwong (DeltaBolic)', 9400000], ['ztNBgrGy6FQ', 'A Better Way To Do Leg Extensions', 'Jeff Nippard', 10000000], ['b9i5mXA_qsk', 'Leg Extension Mistakes (FIX THESE!)', 'Andrew Kwong (DeltaBolic)', 7300000]],
  ['Arnold Press', ['GQw1vg_aFjY', '"Common Arnold Press Mistakes You Must Avoid!"', 'KC FITNESS', 132000], ['_96_cVzpPGE', 'Let’s talk about the Arnold Press @ArnoldSchwarzenegger The best exercise for sh', 'Ulisses World', 16000], ['JCKxzc08S00', 'How To: Standing Arnold Press', 'Tom Houpt', 10000]],
  ['Renegade Row', ['0lj8lL2p9Z0', 'Renegade Rows Pro Tip', 'Mobility Doc', 31000], ['V7lEcsoQYhM', 'Pro Tip - Renegade Rows', 'Mobility Doc', 29000], ['p5l2Qe6r9dw', 'Renegade Row to Push Up', 'FIT Sisters - Lucy & Rosie', 15000]],
  ['Upright Row', ['nKTV99_OH3k', '"Top 5 Upright Row Mistakes to Avoid | Improve Your Form Fast!"', 'KC FITNESS', 11000000], ['pK-oFqPIsv4', 'Upright Rows: Stay Injury Free', 'Hazzytrainer', 668000], ['ud9mCf6i_D4', 'Upright Rows: Avoid This', 'Hazzytrainer', 515000]],
];
const demoVideos = () => ({
  videos: Object.fromEntries(DEMO_VIDEOS.map(([name, [id]], i) => [norm(name), { name, url: `https://www.youtube.com/shorts/${id}`, ...(i < 3 && { ok: 1 }) }])),
  options: { picks: Object.fromEntries(DEMO_VIDEOS.map(([name, ...v]) => [norm(name), v.map(x => x[0])])), info: Object.fromEntries(DEMO_VIDEOS.flatMap(([, ...v]) => v.map(([id, ...rest]) => [id, [...rest, 1]]))) },
});

function seed() {
  const t = today(), thisMon = monday(t), start = addDays(thisMon, -28);
  const users = [
    { id: 'coach', role: 'coach', name: 'Calum Gahan', email: 'coach@example.com', status: 'active', joined: start, lastSeen: t },
    { id: 'john', role: 'client', name: 'John Dory', email: 'john@example.com', status: 'active', joined: addDays(start, -59), lastSeen: t },
    { id: 'maya', role: 'client', name: 'Maya Brooks', email: 'maya@example.com', status: 'active', joined: addDays(start, -3), lastSeen: addDays(t, -1) },
    { id: 'sam', role: 'client', name: 'Sam Keller', email: 'sam@example.com', status: 'active', joined: addDays(start, 9), lastSeen: t },
    { id: 'theo', role: 'client', name: 'Theo Laurent', email: 'theo@example.com', status: 'active', joined: addDays(start, -40), lastSeen: addDays(t, -6) },
    { id: 'leo', role: 'client', name: 'Leo Marsh', email: 'leo@example.com', status: 'active', joined: addDays(start, -28), lastSeen: t },
    { id: 'nina', role: 'client', name: 'Nina Park', email: 'nina@example.com', status: 'active', joined: t, lastSeen: t },
  ];
  const docs = { coach: [...demoLibrary(), { kind: 'dietplan', id: 'cut2300', data: { ...cuttingDiet(), about: 'Men losing fat on early starts', group: 'Lose fat' } }, ...cuttingDiet().meals.map(({ id, slot, ...m }) => ({ kind: 'meal', id, data: { ...m, kind: 'Your own' } })), { kind: 'shared', id: 'main', data: { whatsapp: '', billing: '', videos: demoVideos().videos, plans: {} } }, { kind: 'shared', id: 'options', data: demoVideos().options }] };
  const person = (id, o) => {
    const r = rng(o.seed), list = docs[id] = [];
    const put = (kind, i, value) => list.push({ kind, id: i, data: value });
    put('profile', 'main', { goal: o.goal, startWeight: o.from, ...o.about });
    put('membership', 'main', { plan: o.plan, currency: o.cur, founding: o.founding, status: o.status || 'active', start: o.start });
    if (o.note) put('private', 'main', { text: o.note });
    if (o.ask) put('ask', o.ask, { date: addDays(t, -1) });
    for (const v of o.photos || []) put('photo-added', v, { date: o.start, consent: true, sample: true });
    const program = o.cut ? cuttingProgram(start) : o.train && sampleProgram(o.fresh ? thisMon : start), diet = o.cut || o.food || o.eats ? cuttingDiet() : null;
    const before = o.earlier && { ...sampleProgram(o.earlier), ended: addDays(o.earlier, 55) };
    if (program) put('program', 'main', program);
    if (before) put('pastprogram', `${before.start}:${before.pid}`, before);
    if (diet) put('diet', 'main', diet);
    if (o.habits) put('habits', 'main', { list: o.habits.map(({ kept, ...h }) => h) });
    if (o.fresh) return;
    if (diet) put('settings', 'main', { cook: { style: 'twice', days: [2, 6], people: 1 } });
    const first = o.earlier || start, weeks = Math.round((toDate(start) - toDate(first)) / 6048e5) + 4, slots = [[0], [0, 3], [0, 2, 4], [0, 1, 3, 4], [0, 1, 2, 3, 4]];
    for (let w = 0; w <= weeks; w++) {
      const week = weekOf(addDays(first, w * 7)), left = weeks - w, P = before && week[0] < start ? before : program;
      if (P) {
        const wn = Math.round((toDate(week[0]) - toDate(monday(P.start))) / 6048e5) + 1, days = phaseFor(P, wn).days;
        slots[days.length - 1].forEach((di, i) => {
          const date = week[di];
          if (date >= t || (o.stops && date > addDays(t, -o.stops)) || r() > o.effort) return;
          const day = days[i];
          put('log', date, { dayId: day.id, pid: P.pid, name: day.name, week: wn, planned: days.length, started: 0, minutes: 48 + Math.round(r() * 20), finished: true, feel: 2 + Math.round(r() * 2),
            note: left === 1 && i === 0 ? 'Last set of squats was a grind but got it.' : left === 6 && i === 2 ? 'Shoulder felt a bit tight on the presses, fine by the end.' : '',
            exercises: day.exercises.map(e => {
              const plan = parseSets(e.sets), kg = weightsFor(e.name, e.sets, plan, P === before ? wn : wn + (before ? 3 : 0), o.strong, r);
              return { id: e.id, name: e.name, scheme: e.sets, sets: plan.map((s, si) => s.secs ? { kg: kg[si], secs: s.secs, done: true } : { kg: kg[si], reps: s.type === 'drop' ? 12 : s.reps == null ? null : s.reps - (si === plan.length - 1 && r() > 0.85 ? 1 : 0), done: true }) };
            }) });
        });
      }
      week.forEach((date, di) => {
        if (date > t || (o.stops && date > addDays(t, -o.stops))) return;
        const past = date < t, d = { meals: {}, water: past ? Math.round((2 + r() * 1.5) * 4) / 4 : 0.75 };
        if (past) d.sleep = Math.round((6.5 + r() * 2) * 2) / 2;
        if (diet) diet.slots.forEach((slot, si) => { if (past ? r() < o.food : si === 0) d.meals[slot] = { done: true }; });
        if (o.cut && past && di === 5 && w % 3 === 1) d.extras = [{ name: 'Two stubbies after work', kcal: 290, p: 2 }];
        if (o.cut && past && di === 4 && left < 3) d.meals.Treat = { done: true, id: 'mousse' };
        if (past && [0, 2, 4].includes(di)) d.weight = Math.round((o.from - o.drop * (w * 7 + di) / 7 + (r() - 0.5) * 0.9) * 10) / 10;
        for (const h of o.habits || []) if (past && !h.auto && date >= h.plan[0].from && r() < h.kept + w * 0.02) (d.habits ||= {})[h.id] = 1;
        put('day', date, d);
      });
      if (left > 0 && !(o.stops && left === 1)) {
        const id = week[0], n = o.notes.length - left;
        put('checkin', id, { date: week[6], weight: Math.round((o.from - o.drop * (w + 1)) * 10) / 10, sleep: 3 + Math.round(r() * 2), energy: 3 + Math.round(r() * 2), hunger: 2 + Math.round(r() * 2), stress: 2 + Math.round(r() * 2), training: 3 + Math.round(r() * 2), note: o.notes[n] || '' });
        if (left > 1 || o.replied) put('reply', 'checkin:' + id, { text: o.replies[n] || 'Good week. Keep it rolling.', date: addDays(week[6], 1) });
      }
    }
  };
  person('john', { seed: 7, goal: '100 kg down to 85 kg, and keep my strength', plan: 'performance', cur: 'AUD', founding: true, start: addDays(start, -59), earlier: addDays(start, -56), cut: true, train: true, effort: 0.93, food: 0.88, strong: 1, from: 100, drop: 0.6,
    about: { age: 24, height: '184 cm', goalWeight: 85, city: 'Brisbane', job: 'Tradie, on site from 6 am', days: '5 a week', gym: 'Full gym', injuries: 'None', avoid: 'Beef mince', likes: 'Chocolate' }, note: 'Responds well to heavier bench work. Eats on site, so lunch has to travel.',
    notes: ['First week done. Legs are cooked.', 'Slept better this week.', 'Busy at work but got every session in.', 'Feeling strong. Can we push the bench a bit more?'], replies: ['Great start. The soreness settles by week two.', 'Sleep is where the gains happen. Keep it up.', 'That’s the standard. Next week we go again.'] });
  person('maya', { seed: 21, ask: 'eat', about: { age: 27, city: 'Melbourne', job: 'Nurse, rotating shifts', days: '4 a week', injuries: 'Old ankle sprain, cleared to train' }, goal: 'Get faster for touch footy season', plan: 'training', cur: 'AUD', founding: true, start: addDays(start, -3), train: true, effort: 0.8, food: 0, strong: 0.6, from: 66, drop: 0.05, photos: PHOTOS, replied: true, notes: ['Loved the sprints.', '', 'Missed one, had a wedding.', 'Back on it.'], replies: [] });
  person('sam', { seed: 33, goal: 'Eat better around shift work', plan: 'nutrition', cur: 'EUR', start: addDays(start, 9), effort: 0, food: 0.7, strong: 1, from: 84, drop: 0.4, photos: PHOTOS, notes: ['', '', 'Night shifts were tough.', 'Easier this week. Prep helped a lot.'], replies: [] });
  person('theo', { seed: 45, goal: 'Come back stronger after a long off-season', plan: 'performance', cur: 'EUR', status: 'due', start: addDays(start, -40), train: true, effort: 0.7, food: 0.5, strong: 0.9, from: 92, drop: 0.1, stops: 6, photos: PHOTOS, notes: ['Good.', 'Travelled for work.', ''], replies: [] });
  const daily = (id, name, note, kept, more = {}, from = addDays(start, -28)) => ({ id, name, note, ...(more.auto && { auto: more.auto }), kept, plan: [{ from, days: more.days || null, ...(more.n && { n: more.n }) }] });
  person('leo', { seed: 58, goal: 'Stay match fit while running a business', plan: 'elite', cur: 'AUD', start: addDays(start, -28), earlier: addDays(start, -28), train: true, eats: true, effort: 0.9, food: 0.8, strong: 1.1, from: 91, drop: 0.25, photos: PHOTOS, replied: true,
    about: { age: 34, height: '186 cm', city: 'Sydney', job: 'Runs a building company', days: '4 a week', gym: 'Full gym', injuries: 'None' }, notes: ['Good first week on the habits.', 'Long days on site, still got the walks in.', '', 'Sleeping better since the phone went away.'], replies: ['Love it. Keep the walks after dinner.', 'That’s the hard week done. Nice work.'],
    habits: [daily('protein', 'Protein at every meal', 'A palm-sized serve at breakfast, lunch and dinner.', 0.78), daily('water', 'Drink 2.5 L of water', 'Keep a bottle in the ute.', 0, { auto: 'water', n: 2.5 }), daily('steps', 'Walk 8,000 steps', 'A walk after dinner usually gets you there.', 0.72), daily('phone', 'Phone down 2 hours before bed', 'Charge it in another room so you’re not tempted.', 0.6, { days: [0, 1, 2, 3, 6] }, addDays(start, -7))] });
  person('nina', { seed: 3, goal: 'First proper program', plan: 'performance', cur: 'USD', founding: true, start: t, train: true, eats: true, from: 68, fresh: true });
  const clips = [['clipsquat1', 9, 'Knees feel like they cave in on the last few.', 'Good depth and a strong brace.\n0:03 Your chest drops as you come out of the bottom. Drive your back into the bar first.\n0:05 Much better on this one. Keep that.'], ['clipsquat2', 1, 'Tried to keep my chest up like you said. Better?', '']].map(([id, back, note, text]) => {
    const date = addDays(t, -back), at = toDate(date).getTime(), about = { exercise: 'Back Squat', note, secs: 8, date, at };
    docs.leo.push({ kind: 'clip', id, data: about }, { kind: 'clip-thumb', id, data: { image: '/app/img/demo-squat.webp' } });
    if (text) docs.leo.push({ kind: 'reply', id: 'clip:' + id, data: { text, date } });
    return { id, owner: 'leo', size: 19e6, type: 'video/mp4', data: about, thumb: '', added: at, ready: true };
  });
  return { as: 'john', users, docs, clips };
}
