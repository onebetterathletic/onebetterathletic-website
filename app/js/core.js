// Shared rules for reading and writing coaching data.
// Runs on the server (Cloudflare Pages Function + D1) and in the browser demo
// (localStorage), so both behave the same way. No imports, no platform calls.

export const PLANS = {
  training: { name: 'Training Only', train: true, eat: false, whatsapp: false,
    price: { AUD: 229, EUR: 149, USD: 179 },
    includes: ['12-week program in three 4-week blocks', 'Demo for every exercise', 'Weekly check-ins'] },
  performance: { name: 'Athlete Performance', train: true, eat: true, whatsapp: true,
    price: { AUD: 349, EUR: 249, USD: 299 },
    includes: ['Season-aware program, updated monthly', 'Calorie and macro targets', 'Meal plan, recipes and shopping list', 'Weekly check-ins', 'WhatsApp access, replies within 24h on weekdays'] },
  nutrition: { name: 'Nutrition Only', train: false, eat: true, whatsapp: false,
    price: { AUD: 299, EUR: 179, USD: 249 },
    includes: ['Calorie and macro targets', 'Meal plan and recipes', 'Weekly shopping list', 'Weekly check-ins'] },
  elite: { name: '1-on-1 Elite', train: true, eat: true, whatsapp: true,
    price: { AUD: 699, EUR: 449, USD: 599 },
    includes: ['Everything in Athlete Performance', 'Weekly 30-minute video call', 'Weekly program changes', 'Video form checks', 'Same-day WhatsApp replies'] },
};

// kind: who may write it. Clients only ever read or write their own records.
const KINDS = {
  settings: 'client',    // units
  log: 'client',         // one workout, id = date
  day: 'client',         // meals, water, sleep, weight, id = date
  checkin: 'client',     // weekly check-in, id = the Monday of that week
  reply: 'coach',        // coach reply, id = log:<date> or checkin:<date>
  program: 'coach',
  diet: 'coach',
  membership: 'coach',
  profile: 'coach',      // goal, start weight
  private: 'coach-only', // coach's own notes, never sent to the client
  template: 'coach-only',
};
/** Starting photos every client adds before their program begins. Stored apart from everything else and only sent one at a time. */
export const PHOTOS = ['front', 'side', 'back'];
const PHOTO = /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_PHOTO = 900000;
const ID = /^[A-Za-z0-9:_-]{1,64}$/;
const MAX_BYTES = 200000;

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new ApiError(status, message); };

const publicUser = u => ({ id: u.id, name: u.name, email: u.email, role: u.role, status: u.status, joined: u.joined, lastSeen: u.lastSeen });
const membershipOf = docs => (docs.find(d => d.kind === 'membership') || {}).data;

function daysAgo(today, n) {
  const d = new Date(today + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

/**
 * store: { users(), user(id), saveUser(u), removeUser(id), docs(ownerId) (everything except photo images), doc(ownerId, kind, id), put(ownerId, kind, id, data), del(ownerId, kind, id) }
 * me: the signed-in user record
 */
export async function handle(store, me, method, path, body, today) {
  if (!me) fail(401, 'Please sign in.');
  const coach = me.role === 'coach';
  const [root, a, b] = path.split('/').filter(Boolean);

  if (method === 'GET' && root === 'state') {
    if (!coach) return clientState(store, me);
    const users = (await store.users()).filter(u => u.role === 'client');
    const from = daysAgo(today, 35);
    const clients = await Promise.all(users.map(async u => {
      const docs = (await store.docs(u.id)).filter(d => !['log', 'day'].includes(d.kind) || d.id >= from);
      return { user: publicUser(u), docs };
    }));
    const templates = (await store.docs(me.id)).filter(d => d.kind === 'template');
    return { me: publicUser(me), clients, templates };
  }

  if (method === 'GET' && root === 'client') {
    if (!coach) fail(403, 'Coach only.');
    const u = await store.user(a);
    if (!u || u.role !== 'client') fail(404, 'Client not found.');
    return { user: publicUser(u), docs: await store.docs(u.id) };
  }

  if (method === 'PUT' && root === 'doc') {
    const { kind, id, data } = body || {};
    const rule = KINDS[kind];
    if (!rule || typeof id !== 'string' || !ID.test(id)) fail(400, 'That could not be saved.');
    if (!data || typeof data !== 'object' || Array.isArray(data)) fail(400, 'That could not be saved.');
    if (JSON.stringify(data).length > MAX_BYTES) fail(413, 'That is too big to save.');
    let owner = me.id;
    if (coach) {
      if (kind !== 'template') {
        const u = await store.user(body.client);
        if (!u || u.role !== 'client') fail(404, 'Client not found.');
        if (rule === 'client') fail(403, 'Only the client can change this.');
        owner = u.id;
      }
    } else {
      if (rule !== 'client') fail(403, 'Only your coach can change this.');
      const m = membershipOf(await store.docs(me.id));
      if (m && m.locked) fail(403, 'Your access is paused.');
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
      const m = membershipOf(await store.docs(owner));
      if (m && m.locked) fail(403, 'Your access is paused.');
      const image = body && body.image;
      if (typeof image !== 'string' || image.length > MAX_PHOTO || !PHOTO.test(image)) fail(400, 'That photo could not be used. Try another one.');
      const profile = (await store.docs(owner)).find(d => d.kind === 'profile');
      if (profile && profile.data.noPhotos) fail(403, 'You don’t need to add photos.');
      if (body.consent !== true) fail(400, 'Please tick the box first.');
      await store.put(owner, 'photo', view, { image });
      await store.put(owner, 'photo-added', view, { date: today, consent: true });
      return { ok: true };
    }
  }

  if (method === 'DELETE' && root === 'template') {
    if (!coach) fail(403, 'Coach only.');
    await store.del(me.id, 'template', a);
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

async function clientState(store, me) {
  const all = (await store.docs(me.id)).filter(d => d.kind === 'photo-added' || (KINDS[d.kind] && KINDS[d.kind] !== 'coach-only'));
  const m = membershipOf(all);
  // A locked client still sees their membership so they can sort it out, and nothing else.
  const docs = m && m.locked ? all.filter(d => ['membership', 'settings'].includes(d.kind)) : all;
  return { me: publicUser(me), docs, locked: !!(m && m.locked) };
}
