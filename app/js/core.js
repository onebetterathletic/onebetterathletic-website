// Shared rules for reading and writing coaching data.
// Runs on the server (Cloudflare Pages Function + D1) and in the browser demo
// (localStorage), so both behave the same way. No imports, no platform calls.

/** Everything a plan can open up. Calum can change which plan gets what in Settings. */
export const FEATURES = {
  train: 'Training program', eat: 'Meal plan, recipes and shopping list', habits: 'Habit tracker', form: 'Form videos', checkin: 'Weekly check-in',
  notes: 'Replies to workout notes', whatsapp: 'WhatsApp with Calum', call: 'Weekly video call',
};
const WEEKLY = 'once a week, on your check-in';
export const PLANS = {
  training: { name: 'Training Only', price: { AUD: 159, EUR: 99, GBP: 89, USD: 109 }, can: ['train', 'checkin'], replies: WEEKLY,
    includes: [['train', '12-week program in three 4-week blocks'], ['train', 'Month-to-month updates to fit your needs'], ['train', 'A video for every exercise'], ['checkin', 'Weekly check-in, answered by Calum']] },
  nutrition: { name: 'Nutrition Only', price: { AUD: 159, EUR: 99, GBP: 89, USD: 109 }, can: ['eat', 'checkin'], replies: WEEKLY,
    includes: [['eat', 'Calorie and macro targets'], ['eat', 'Meal plan and recipes'], ['eat', 'Weekly shopping list'], ['eat', 'Month-to-month updates to your calories and macros'], ['checkin', 'Weekly check-in, answered by Calum']] },
  performance: { name: 'Athlete Performance', price: { AUD: 259, EUR: 159, GBP: 139, USD: 169 }, can: ['train', 'eat', 'checkin', 'notes'], replies: 'within 24 hours on weekdays',
    includes: [['train', 'Season-aware program, updated month to month to adjust to your needs'], ['train', 'A video for every exercise'], ['eat', 'Calorie and macro targets'], ['eat', 'Meal plan, recipes and shopping list'], ['checkin', 'Weekly check-in, answered by Calum'], ['notes', 'Questions about your plan answered in the app']] },
  elite: { name: '1-on-1 Elite', price: { AUD: 699, EUR: 449, GBP: 409, USD: 599 }, can: ['train', 'eat', 'habits', 'form', 'checkin', 'notes', 'whatsapp', 'call'], replies: 'the same day',
    includes: [['train', 'Program changes whenever you need them'], ['form', 'Form reviews on video'], ['eat', 'Meal plan, recipes and shopping list'], ['habits', 'Daily habits picked for you, ticked off in the app'], ['checkin', 'Weekly check-in, answered by Calum'], ['notes', 'Replies to your workout notes'], ['whatsapp', 'WhatsApp with Calum'], ['call', 'Weekly 30-minute video call']] },
};
const FIRST = ['train', 'eat', 'checkin', 'notes', 'whatsapp', 'call']; // everything there was to tick before Settings kept a list of what he'd seen
/** One client's plan with what it opens up. `shared.plans` holds anything Calum has changed. */
export function planWith(m, shared) {
  const key = PLANS[m?.plan] ? m.plan : 'training', base = PLANS[key], set = shared?.plans?.[key] || {}, on = Array.isArray(set.can) ? [...set.can, ...base.can.filter(k => !(set.seen || FIRST).includes(k))] : base.can; // something new follows the plan until he's saved his own choice
  const extra = Object.keys(FEATURES).filter(k => on.includes(k) && !base.can.includes(k)).map(k => FEATURES[k]);
  return { ...base, key, can: Object.fromEntries(Object.keys(FEATURES).map(k => [k, on.includes(k)])), replies: set.replies || base.replies,
    includes: [...base.includes.filter(([k]) => on.includes(k)).map(x => x[1]), ...extra] };
}
/** Percent off for a founding member: 20 for as long as they stay, or 40 for their first 3 months. Older records say true, which meant 20. Elite has no discount. */
export const foundingOff = m => m?.plan === 'elite' ? 0 : m?.founding === true ? 20 : +m?.founding || 0;
/** The cheapest plan that opens `feature` and keeps what they already have. */
export function planThatHas(feature, now, shared) {
  const all = Object.keys(PLANS).map(k => planWith({ plan: k }, shared)).filter(p => p.can[feature] && p.key !== now.key).sort((a, b) => a.price.AUD - b.price.AUD);
  return all.find(p => Object.keys(now.can).every(k => !now.can[k] || p.can[k])) || all[0] || null;
}

// kind: who may write it. Clients only ever read or write their own records.
const KINDS = {
  settings: 'client',    // units
  log: 'client',         // one workout, id = date
  day: 'client',         // meals, water, sleep, weight, habits, id = date
  checkin: 'client',     // weekly check-in, id = the Monday of that week
  ask: 'client',         // asked for something outside their plan, id = the feature
  clip: 'server',        // a form video they sent: which exercise, their note. Made when the video lands, never typed in
  reply: 'coach',        // coach reply, id = log:<date>, checkin:<date> or clip:<id>
  program: 'coach',
  pastprogram: 'coach',  // a program they've moved on from, id = start date and program id
  habits: 'coach',       // the daily habits he picked, ticked off in their day
  diet: 'coach',         // targets, meals, week, recipes, shopping list
  membership: 'coach',
  profile: 'coach',      // goal, start weight, about them
  private: 'coach-only', // coach's own notes, never sent to the client
  template: 'coach-only',
  dietplan: 'coach-only', // a saved meal plan he can load for any client
  meal: 'coach-only',    // one of his recipes, to put in any plan
  shared: 'coach-only',  // exercise videos, WhatsApp number, billing link: one copy, every client reads it
};
const OWN = ['template', 'dietplan', 'meal', 'shared']; // kept on the coach's own record
/** Starting photos every client adds before their program begins. Stored apart from everything else and only sent one at a time. */
export const PHOTOS = ['front', 'side', 'back'];
const PHOTO = /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_PHOTO = 900000;
/**
 * Form videos. These limits keep the video space inside Cloudflare's free 10 GB, so it never costs anything:
 * a clip is at most `secs` long and `bytes` big, each client has at most `each` saved, a video goes after `days`,
 * and the server refuses anything that would take the total past `total`.
 */
export const CLIP = { secs: 60, bytes: 30e6, each: 10, days: 30, total: 5e9 };
const CLIP_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];
const ID = /^[A-Za-z0-9:_-]{1,64}$/;
const MAX_BYTES = 200000;

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new ApiError(status, message); };

const publicUser = u => ({ id: u.id, name: u.name, email: u.email, role: u.role, status: u.status, joined: u.joined, lastSeen: u.lastSeen });
const membershipOf = docs => (docs.find(d => d.kind === 'membership') || {}).data;

/** Why a client is locked out, or '' when they're fine. A missed payment locks by itself unless the coach keeps access on. */
export function lockReason(m, today) {
  if (!m || m.access === 'open') return '';
  if (m.access === 'locked') return 'coach';
  if (m.status === 'due') return 'payment';
  return m.status === 'ended' || (m.status === 'ending' && m.ends && m.ends < today) ? 'ended' : '';
}
/** Stripe's word wins over what was typed in, except when the coach has paused someone. */
function withBilling(user, docs, bills) {
  const m = membershipOf(docs);
  if (!m || m.status === 'paused') return docs;
  const email = String(m.payEmail || user.email).trim().toLowerCase();
  const b = bills.filter(x => x.email === email).sort((x, y) => (y.status === 'active') - (x.status === 'active') || y.at - x.at)[0];
  return b ? docs.map(d => d.kind === 'membership' ? { ...d, data: { ...d.data, status: b.status, ends: b.ends || null, next: b.next || null, stripe: true } } : d) : docs;
}

/** Only the videos for exercises in their own programs, so the app stays quick on a phone. */
function theirVideos(videos, docs) {
  const names = docs.filter(d => d.kind === 'program' || d.kind === 'pastprogram').flatMap(({ data: p }) => p.names || (p.phases || []).flatMap(ph => ph.days).flatMap(d => d.exercises).map(e => e.name));
  const keys = new Set(names.map(n => String([n].flat()[0]).toLowerCase().replace(/[^a-z0-9]/g, '')));
  return Object.fromEntries(Object.entries(videos).filter(([k]) => keys.has(k)).map(([k, v]) => [k, { url: v.url }]));
}
function daysAgo(today, n) {
  const d = new Date(today + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

/**
 * store: { bills() (what Stripe last told us, one per customer), users(), user(id), saveUser(u), removeUser(id), docs(ownerId, from) (everything except pictures; with `from`, only workouts and days since that date), doc(ownerId, kind, id), templates(ownerId) (saved programs: name, weeks, days a week, exercise names and where they sit in the library), meals(ownerId) (saved recipes), diets(ownerId) (saved meal plans: name, targets and number of meals), put(ownerId, kind, id, data), del(ownerId, kind, id),
 *   and for form videos: clip(id), clips(ownerId), clipSpace() (bytes), oldClips(before, unfinishedBefore), addClip(clip, limits) (its new id, or null when it doesn't fit), removeVideo(id) }
 * me: the signed-in user record
 */
export async function handle(store, me, method, path, body, today) {
  if (!me) fail(401, 'Please sign in.');
  const coach = me.role === 'coach';
  const [root, a, b] = path.split('/').filter(Boolean);

  if (method === 'GET' && root === 'state') {
    if (!coach) return clientState(store, me, today);
    const bills = await store.bills();
    const users = (await store.users()).filter(u => u.role === 'client');
    const from = daysAgo(today, 35);
    await sweepClips(store, today);
    const clients = await Promise.all(users.map(async u => {
      const docs = await store.docs(u.id, from);
      return { user: publicUser(u), docs: withBilling(u, docs, bills) };
    }));
    return { me: publicUser(me), clients, templates: await store.templates(me.id), diets: await store.diets(me.id), shared: sharedOf([await store.doc(me.id, 'shared', 'main')]), space: { used: await store.clipSpace(), max: CLIP.total } };
  }

  // One saved program or meal plan in full. The lists above only carry names, because a long one is big.
  if (method === 'GET' && (root === 'template' || root === 'dietplan')) {
    if (!coach) fail(403, 'Coach only.');
    const d = await store.doc(me.id, root, a);
    if (!d) fail(404, `That ${root === 'template' ? 'program' : 'meal plan'} isn’t there any more.`);
    return root === 'template' ? { program: d.data } : { diet: d.data };
  }
  // His recipes, all at once, for the Meals page.
  if (method === 'GET' && root === 'meals') {
    if (!coach) fail(403, 'Coach only.');
    return { meals: await store.meals(me.id) };
  }
  // Other videos to pick from on the Videos page.
  if (method === 'GET' && root === 'options') {
    if (!coach) fail(403, 'Coach only.');
    return { options: (await store.doc(me.id, 'shared', 'options'))?.data || {} };
  }

  if (method === 'GET' && root === 'client') {
    if (!coach) fail(403, 'Coach only.');
    const u = await store.user(a);
    if (!u || u.role !== 'client') fail(404, 'Client not found.');
    return { user: publicUser(u), docs: withBilling(u, await store.docs(u.id), await store.bills()) };
  }

  if (method === 'PUT' && root === 'doc') {
    const { kind, id, data } = body || {};
    const rule = KINDS[kind];
    if (!rule || typeof id !== 'string' || !ID.test(id)) fail(400, 'That could not be saved.');
    if (!data || typeof data !== 'object' || Array.isArray(data)) fail(400, 'That could not be saved.');
    if (JSON.stringify(data).length > MAX_BYTES) fail(413, 'That is too big to save.');
    let owner = me.id;
    if (coach) {
      if (!OWN.includes(kind)) {
        const u = await store.user(body.client);
        if (!u || u.role !== 'client') fail(404, 'Client not found.');
        if (rule !== 'coach' && rule !== 'coach-only') fail(403, 'Only the client can change this.');
        owner = u.id;
      }
    } else {
      if (rule !== 'client') fail(403, 'Only your coach can change this.');
      const can = await mustBeOpen(store, me, today), need = { log: 'train', checkin: 'checkin' }[kind];
      if (need && !can[need]) fail(403, 'That isn’t part of your plan.');
    }
    await store.put(owner, kind, id, data);
    return { ok: true };
  }

  // /photo/<front|side|back>?  A coach adds the client: /photo/<client>/<view>
  if (root === 'photo') {
    const view = coach ? b : a;
    if (!PHOTOS.includes(view)) fail(404, 'Not found.');
    let owner = me.id;
    if (coach) {
      const u = await store.user(a);
      if (!u || u.role !== 'client') fail(404, 'Client not found.');
      owner = u.id;
    }
    if (method === 'GET') {
      const d = await store.doc(owner, 'photo', view);
      if (!d) fail(404, 'No photo yet.');
      return { image: d.data.image };
    }
    if (coach) fail(403, 'Only the client can change this.');
    if (method === 'DELETE') { await store.del(owner, 'photo', view); await store.del(owner, 'photo-added', view); return { ok: true }; }
    if (method === 'PUT') {
      await mustBeOpen(store, me, today);
      const image = body && body.image;
      if (typeof image !== 'string' || image.length > MAX_PHOTO || !PHOTO.test(image)) fail(400, 'That photo could not be used. Try another one.');
      const profile = await store.doc(owner, 'profile', 'main');
      if (profile && profile.data.noPhotos) fail(403, 'You don’t need to add photos.');
      if (body.consent !== true) fail(400, 'Please tick the box first.');
      await store.put(owner, 'photo', view, { image });
      await store.put(owner, 'photo-added', view, { date: today, consent: true });
      return { ok: true };
    }
  }

  // A form video. The video itself is saved and played by the server (or the demo); this is everything around it.
  if (root === 'clip') {
    if (!coach && method !== 'DELETE' && !(await mustBeOpen(store, me, today)).form) fail(403, 'That isn’t part of your plan.');
    if (method === 'POST' && !a) return newClip(store, me, body, today);
    const c = await store.clip(a);
    if (method === 'DELETE') {
      const owner = coach ? c?.owner || body.client : me.id;
      if (!owner || (c && c.owner !== owner) || !await store.doc(owner, 'clip', a)) fail(404, GONE);
      if (c) await dropVideo(store, c);
      await store.del(owner, 'clip', a); await store.del(owner, 'reply', 'clip:' + a);
      return { ok: true };
    }
    if (method === 'GET' && b === 'thumb') {
      const d = c && (coach || c.owner === me.id) && await store.doc(c.owner, 'clip-thumb', a);
      if (!d) fail(404, GONE);
      return { image: d.data.image };
    }
  }

  if (method === 'DELETE' && ['template', 'dietplan', 'meal'].includes(root)) {
    if (!coach) fail(403, 'Coach only.');
    await store.del(me.id, root, a);
    return { ok: true };
  }

  if (method === 'PUT' && root === 'client') {
    if (!coach) fail(403, 'Coach only.');
    const u = await store.user(a);
    if (!u || u.role !== 'client') fail(404, 'Client not found.');
    if (typeof body.name === 'string' && body.name.trim()) u.name = body.name.trim().slice(0, 80);
    if (['active', 'archived', 'invited'].includes(body.status)) u.status = body.status;
    await store.saveUser(u);
    return { user: publicUser(u) };
  }

  if (method === 'DELETE' && root === 'client') {
    if (!coach) fail(403, 'Coach only.');
    const u = await store.user(a);
    if (!u || u.role !== 'client') fail(404, 'Client not found.');
    await store.removeUser(u.id);
    return { ok: true };
  }

  fail(404, 'Not found.');
}

/* ---------- Form videos ---------- */
const GONE = 'That clip isn’t there any more.';
const text = (v, max) => String(v || '').trim().slice(0, max);
/** Checks a clip against every limit and saves its place. The video follows on its own, straight after. */
async function newClip(store, me, body, today) {
  if (me.role === 'coach') fail(403, 'Only a client can send a clip.');
  const { size, secs, type, thumb } = body || {}, exercise = text(body?.exercise, 80);
  if (!exercise) fail(400, 'Pick which exercise it is.');
  if (!CLIP_TYPES.includes(type) || !Number.isInteger(size) || size < 1 || !(secs > 0)) fail(400, 'That clip could not be used. Try another one.');
  if (size > CLIP.bytes || secs > CLIP.secs + 1) fail(413, `Clips can be up to ${CLIP.secs} seconds. Send a shorter one.`);
  if (thumb && (typeof thumb !== 'string' || thumb.length > 90000 || !PHOTO.test(thumb))) fail(400, 'That clip could not be used. Try another one.');
  await sweepClips(store, today);
  // Full already? The oldest one Calum has answered makes way. His tips stay.
  const mine = (await store.clips(me.id)).sort((x, y) => x.added - y.added);
  if (mine.length >= CLIP.each) {
    const old = (await Promise.all(mine.map(async c => await store.doc(me.id, 'reply', 'clip:' + c.id) && c))).find(Boolean);
    if (!old) fail(409, `You have ${CLIP.each} clips waiting. Once Calum answers one, you can send more.`);
    await retire(store, old, today);
  }
  const data = { exercise, note: text(body.note, 600), secs: Math.round(secs * 10) / 10, date: today, at: Date.now() };
  const id = await store.addClip({ owner: me.id, size, type, data, thumb: thumb || '' }, CLIP);
  if (!id) fail(507, 'The video space is full right now. Try again tomorrow.');
  return { id };
}
/** The video is safely stored, so now it shows up for both of them. */
export async function clipLanded(store, c) {
  if (c.thumb) await store.put(c.owner, 'clip-thumb', c.id, { image: c.thumb });
  await store.put(c.owner, 'clip', c.id, c.data);
}
/** Deletes the video and its picture. */
async function dropVideo(store, c) {
  await store.removeVideo(c.id);
  await store.del(c.owner, 'clip-thumb', c.id);
}
/** The video goes, the exercise, the note and Calum's tips stay. */
async function retire(store, c, today) {
  await dropVideo(store, c);
  const d = await store.doc(c.owner, 'clip', c.id);
  if (d) await store.put(c.owner, 'clip', c.id, { ...d.data, gone: today });
}
/** Clears out videos past their time, and places held by uploads that never finished. */
async function sweepClips(store, today) {
  for (const c of await store.oldClips(Date.now() - CLIP.days * 864e5, Date.now() - 36e5)) await retire(store, c, today).catch(e => console.error('Clip not cleared yet', c.id, e));
}

const BILLING = 'https://billing.stripe.com/p/login/bJe7sKeDLfjr9bbfOW0Ny00'; // where clients update their card, until the coach saves another link in Settings
const sharedOf = docs => ({ billing: BILLING, ...(docs.find(d => d && d.kind === 'shared') || {}).data });
const coachShared = async store => { const coach = (await store.users()).find(u => u.role === 'coach'); return coach ? sharedOf([await store.doc(coach.id, 'shared', 'main')]) : {}; };
/** Stops a locked client, and hands back what their plan lets them do. */
export async function mustBeOpen(store, me, today) {
  const m = membershipOf(withBilling(me, [await store.doc(me.id, 'membership', 'main')].filter(Boolean), await store.bills()));
  if (lockReason(m, today)) fail(403, 'Your access is paused.');
  return planWith(m, await coachShared(store)).can;
}
async function clientState(store, me, today) {
  const mine = withBilling(me, await store.docs(me.id), await store.bills());
  const all = mine.filter(d => d.kind === 'photo-added' || (KINDS[d.kind] && KINDS[d.kind] !== 'coach-only'));
  const m = membershipOf(all), locked = lockReason(m, today), { videos = {}, whatsapp = '', billing = '', plans = {} } = await coachShared(store), can = planWith(m, { plans }).can;
  // Locked clients see their membership so they can sort it out, and nothing else. Everyone else gets what their plan covers.
  const docs = locked ? all.filter(d => ['membership', 'settings'].includes(d.kind)) : all.filter(d => (can.train || !['program', 'pastprogram'].includes(d.kind)) && (can.eat || d.kind !== 'diet') && (can.habits || d.kind !== 'habits') && (can.form || d.kind !== 'clip'));
  return { me: publicUser(me), docs, locked, shared: locked ? { billing, plans } : { videos: can.train ? theirVideos(videos, docs) : {}, whatsapp: can.whatsapp ? whatsapp : '', billing, plans } };
}
