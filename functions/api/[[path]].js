// Coaching app API. Needs a D1 database bound as DB (see app/README.md).
// Without the binding it answers 503 "not_set_up" and the app shows its demo.
// Form videos need an R2 bucket bound as VIDEOS. The limits that keep it free are CLIP in app/js/core.js.
import { ApiError, CLIP, clipLanded, handle, mustBeOpen } from '../../app/js/core.js';

const COOKIE = '__Host-oba';
const SESSION_DAYS = 60;
const INVITE_DAYS = 7;
const enc = new TextEncoder();

const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const random = (n = 32) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

// The browser already stretches the password (600,000 rounds, see js/api.js) and
// sends the result. This second salted pass means a leaked database can't be replayed.
async function hashKey(key, salt) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 5000 }, k, 256));
}
function same(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
});
const cookie = (value, age) => `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
const readCookie = req => ((req.headers.get('cookie') || '').match(new RegExp('(?:^|; )' + COOKIE + '=([a-f0-9]{64})')) || [])[1];

const TABLES = [
  `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK (role IN ('coach','client')), name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'invited', joined TEXT NOT NULL, last_seen TEXT, salt TEXT, hash TEXT)`,
  'CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id)',
  'CREATE TABLE IF NOT EXISTS invites (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS attempts (key TEXT NOT NULL, at INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS attempts_key ON attempts(key, at)',
  `CREATE TABLE IF NOT EXISTS docs (owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL,
    updated INTEGER NOT NULL, PRIMARY KEY (owner_id, kind, id)) WITHOUT ROWID`,
  // What Stripe last told us about each customer. at = when the event happened, so a late, older one is ignored.
  'CREATE TABLE IF NOT EXISTS billing (customer TEXT PRIMARY KEY, email TEXT, status TEXT, next TEXT, ends TEXT, at INTEGER NOT NULL)',
  // One row for every form video taking up space, or about to. A row only goes once its video is deleted, so the sizes always add up to at least what's stored.
  `CREATE TABLE IF NOT EXISTS clips (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id), size INTEGER NOT NULL, type TEXT NOT NULL, added INTEGER NOT NULL,
    ready INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL, thumb TEXT NOT NULL DEFAULT '')`,
];
let ready = null; // the tables make themselves the first time a new database is used
const prepare = db => ready ||= db.batch(TABLES.map(t => db.prepare(t))).catch(e => { ready = null; throw e; });

const row = r => r && ({ id: r.id, role: r.role, name: r.name, email: r.email, status: r.status, joined: r.joined, lastSeen: r.last_seen });

const clipRow = r => r && ({ id: r.id, owner: r.owner_id, size: r.size, type: r.type, added: r.added, ready: !!r.ready, data: JSON.parse(r.data), thumb: r.thumb });

function d1Store(db, bucket) {
  return {
    async bills() { return (await db.prepare('SELECT * FROM billing').all()).results; },
    async users() { return (await db.prepare('SELECT * FROM users ORDER BY name').all()).results.map(row); },
    async user(id) { return row(await db.prepare('SELECT * FROM users WHERE id = ?').bind(String(id)).first()); },
    async saveUser(u) { await db.prepare('UPDATE users SET name = ?, status = ? WHERE id = ?').bind(u.name, u.status, u.id).run();
      if (u.status === 'archived') await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id).run(); },
    async removeUser(id) {
      const { results } = await db.prepare('SELECT id FROM clips WHERE owner_id = ?').bind(id).all();
      if (results.length) await bucket.delete(results.map(r => r.id));
      await db.batch(['clips WHERE owner_id', 'docs WHERE owner_id', 'sessions WHERE user_id', 'invites WHERE user_id', 'users WHERE id']
        .map(t => db.prepare(`DELETE FROM ${t} = ?`).bind(id)));
    },
    async docs(owner, from = '') {
      const { results } = await db.prepare("SELECT kind, id, data, updated FROM docs WHERE owner_id = ? AND kind NOT IN ('photo', 'clip-thumb') AND (kind NOT IN ('log', 'day') OR id >= ?)").bind(owner, from).all();
      return results.map(r => ({ kind: r.kind, id: r.id, data: JSON.parse(r.data), updated: r.updated }));
    },
    async doc(owner, kind, id) {
      const r = await db.prepare('SELECT data FROM docs WHERE owner_id = ? AND kind = ? AND id = ?').bind(owner, kind, id).first();
      return r && { kind, id, data: JSON.parse(r.data) };
    },
    async templates(owner) { // packed programs carry their own summary (see app/js/pack.js), so the database can leave the rest behind
      const { results } = await db.prepare(`SELECT id, CASE WHEN json_type(data, '$.plan') IS NULL THEN data
        ELSE json_object('name', json_extract(data, '$.name'), 'weeks', json_extract(data, '$.weeks'), 'days', json_extract(data, '$.days'), 'names', json_extract(data, '$.names'),
          'group', json_extract(data, '$.group'), 'type', json_extract(data, '$.type'), 'level', json_extract(data, '$.level'), 'part', json_extract(data, '$.part')) END AS data
        FROM docs WHERE owner_id = ? AND kind = 'template'`).bind(owner).all();
      return results.map(r => ({ kind: 'template', id: r.id, data: JSON.parse(r.data) }));
    },
    async diets(owner) {
      const { results } = await db.prepare(`SELECT id, json_extract(data, '$.name') AS name, json_extract(data, '$.about') AS about, json_extract(data, '$.targets') AS targets, json_array_length(data, '$.meals') AS meals,
        json_extract(data, '$.group') AS grp, json_extract(data, '$.style') AS style, json_extract(data, '$.aim') AS aim, json_extract(data, '$.train') AS train, json_extract(data, '$.photos') AS photos
        FROM docs WHERE owner_id = ? AND kind = 'dietplan'`).bind(owner).all();
      return results.map(r => ({ kind: 'dietplan', id: r.id, data: { name: r.name || '', about: r.about || '', targets: JSON.parse(r.targets || '{}'), meals: r.meals || 0, group: r.grp || '', style: r.style || '', aim: r.aim || '', train: JSON.parse(r.train || 'null'), photos: JSON.parse(r.photos || '[]') } }));
    },
    async meals(owner) {
      const { results } = await db.prepare("SELECT id, data FROM docs WHERE owner_id = ? AND kind = 'meal'").bind(owner).all();
      return results.map(r => ({ kind: 'meal', id: r.id, data: JSON.parse(r.data) }));
    },
    async put(owner, kind, id, data) {
      await db.prepare(`INSERT INTO docs (owner_id, kind, id, data, updated) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (owner_id, kind, id) DO UPDATE SET data = excluded.data, updated = excluded.updated`)
        .bind(owner, kind, id, JSON.stringify(data), Date.now()).run();
    },
    async del(owner, kind, id) { await db.prepare('DELETE FROM docs WHERE owner_id = ? AND kind = ? AND id = ?').bind(owner, kind, id).run(); },
    async clip(id) { return clipRow(await db.prepare('SELECT * FROM clips WHERE id = ?').bind(String(id)).first()); },
    async clips(owner) { return (await db.prepare('SELECT * FROM clips WHERE owner_id = ?').bind(owner).all()).results.map(clipRow); },
    async clipSpace() { return (await db.prepare('SELECT COALESCE(SUM(size), 0) AS n FROM clips').first()).n; },
    async oldClips(cut, stale) { return (await db.prepare('SELECT * FROM clips WHERE added < ? OR (ready = 0 AND added < ?)').bind(cut, stale).all()).results.map(clipRow); },
    /** One statement checks the limits and saves the place, so two uploads at once can't both take the last of the space. */
    async addClip({ owner, size, type, data, thumb }, limit) {
      if (!bucket) throw new ApiError(503, 'Form videos aren’t switched on yet.');
      const id = random(8), r = await db.prepare(`INSERT INTO clips (id, owner_id, size, type, added, ready, data, thumb) SELECT ?1, ?2, ?3, ?4, ?5, 0, ?6, ?7
        WHERE (SELECT COALESCE(SUM(size), 0) FROM clips) + ?3 <= ?8 AND (SELECT COUNT(*) FROM clips WHERE owner_id = ?2) < ?9`)
        .bind(id, owner, size, type, Date.now(), JSON.stringify(data), thumb, limit.total, limit.each).run();
      return r.meta.changes ? id : null;
    },
    async removeVideo(id) {
      if (!bucket) throw new ApiError(503, 'Form videos aren’t switched on yet.');
      await bucket.delete(id);
      await db.prepare('DELETE FROM clips WHERE id = ?').bind(id).run();
    },
  };
}

async function startSession(db, userId) {
  const token = random();
  await db.prepare('INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)')
    .bind(await sha(token), userId, Date.now() + SESSION_DAYS * 864e5).run();
  return cookie(token, SESSION_DAYS * 86400);
}

async function newInvite(db, userId, origin) {
  const token = random();
  await db.batch([
    db.prepare('DELETE FROM invites WHERE user_id = ?').bind(userId),
    db.prepare('INSERT INTO invites (token_hash, user_id, expires) VALUES (?, ?, ?)').bind(await sha(token), userId, Date.now() + INVITE_DAYS * 864e5),
  ]);
  return `${origin}/app/#/join/${token}`;
}

// Slows down password guessing. limits: { key: tries allowed per 15 minutes }
async function throttle(db, limits) {
  const keys = Object.keys(limits);
  await db.prepare('DELETE FROM attempts WHERE at < ?').bind(Date.now() - 15 * 60e3).run();
  for (const k of keys) {
    const { n } = await db.prepare('SELECT COUNT(*) AS n FROM attempts WHERE key = ?').bind(k).first();
    if (n >= limits[k]) throw new ApiError(429, 'Too many tries. Wait 15 minutes, then try again.');
  }
  await db.batch(keys.map(k => db.prepare('INSERT INTO attempts (key, at) VALUES (?, ?)').bind(k, Date.now())));
}

const cleanEmail = e => String(e || '').trim().toLowerCase();
const validEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 200;
const validKey = k => typeof k === 'string' && /^[a-f0-9]{64}$/.test(k);

export async function onRequest({ request, env }) {
  try {
    if (!env.DB) return json({ error: 'not_set_up' }, 503);
    await prepare(env.DB);
    return await route(request, env);
  } catch (e) {
    if (e instanceof ApiError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'Something went wrong. Please try again.' }, 500);
  }
}

/* ---------- Stripe ---------- */
/** Stripe signs every message with a secret only Stripe and this server know. */
async function signed(raw, header, secret) {
  const parts = String(header || '').split(',').map(x => x.trim().split('='));
  const t = (parts.find(p => p[0] === 't') || [])[1];
  if (!t || Math.abs(Date.now() / 1000 - +t) > 300) return false;
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const want = hex(await crypto.subtle.sign('HMAC', k, enc.encode(`${t}.${raw}`)));
  return parts.some(p => p[0] === 'v1' && same(p[1], want));
}
const dayOf = secs => secs ? new Date(secs * 1000).toISOString().slice(0, 10) : null;
/** Turns a Stripe event into { customer, email, status, next, ends }, or null when it says nothing about access. */
function billingFrom(type, o) {
  if (type === 'invoice.paid' || type === 'invoice.payment_failed') {
    if (!(o.subscription || o.parent?.subscription_details?.subscription)) return null; // a one-off invoice, not the membership
    const line = o.lines?.data?.at(-1);
    return { customer: o.customer, email: o.customer_email, status: type === 'invoice.paid' ? 'active' : 'due', next: type === 'invoice.paid' ? dayOf(line?.period?.end) : null, ends: null };
  }
  if (type === 'customer.subscription.deleted') return { customer: o.customer, status: 'ended', next: null, ends: dayOf(o.ended_at) };
  if (type === 'customer.subscription.updated') {
    const until = dayOf(o.current_period_end || o.items?.data?.[0]?.current_period_end), leaving = o.cancel_at_period_end || o.cancel_at;
    const status = { active: 'active', trialing: 'active', past_due: 'due', unpaid: 'due', canceled: 'ended' }[o.status];
    return status ? { customer: o.customer, status: status === 'active' && leaving ? 'ending' : status, next: until, ends: leaving ? dayOf(o.cancel_at) || until : null } : null;
  }
  return null;
}
async function stripeEvent(request, env) {
  const raw = await request.text();
  if (!env.STRIPE_WEBHOOK_SECRET || !await signed(raw, request.headers.get('stripe-signature'), env.STRIPE_WEBHOOK_SECRET)) throw new ApiError(400, 'Not from Stripe.');
  const ev = JSON.parse(raw), b = billingFrom(ev.type, ev.data?.object || {});
  if (b && b.customer) {
    await env.DB.prepare(`INSERT INTO billing (customer, email, status, next, ends, at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (customer) DO UPDATE SET email = COALESCE(excluded.email, email),
        status = CASE WHEN excluded.at >= at THEN excluded.status ELSE status END, next = CASE WHEN excluded.at >= at THEN COALESCE(excluded.next, next) ELSE next END,
        ends = CASE WHEN excluded.at >= at THEN excluded.ends ELSE ends END, at = MAX(excluded.at, at)`)
      .bind(String(b.customer), b.email ? cleanEmail(b.email) : null, b.status, b.next, b.ends, ev.created || 0).run();
  }
  return json({ received: true });
}

/* ---------- Form videos ---------- */
/** Takes the video for a place that was just saved. It has to be exactly the size that was promised. */
async function takeVideo(request, env, store, me, id) {
  const c = await store.clip(id);
  if (!c || c.owner !== me.id) throw new ApiError(404, 'That upload timed out. Send the clip again.');
  if (c.ready) return json({ ok: true }); // it landed last time and only the answer got lost
  if (!request.body || +request.headers.get('content-length') !== c.size || c.size > CLIP.bytes) throw new ApiError(400, 'That clip didn’t arrive in one piece. Send it again.');
  const saved = await env.VIDEOS.put(id, request.body, { httpMetadata: { contentType: c.type } });
  // If its place was given up while it was still uploading, the video can't stay either.
  const r = saved?.size === c.size && await env.DB.prepare('UPDATE clips SET ready = 1 WHERE id = ? AND ready = 0').bind(id).run();
  if (!r || !r.meta.changes) { await env.VIDEOS.delete(id); throw new ApiError(400, 'That clip didn’t arrive in one piece. Send it again.'); }
  await clipLanded(store, c);
  await env.DB.prepare("UPDATE clips SET thumb = '' WHERE id = ?").bind(id).run();
  return json({ ok: true });
}
/** Plays a video, a piece at a time when the browser asks for that. iPhones always do. */
async function playVideo(request, env, store, me, id) {
  const c = await store.clip(id), gone = () => new ApiError(404, 'That clip isn’t there any more.');
  if (!c || !c.ready || (me.role !== 'coach' && c.owner !== me.id)) throw gone();
  const headers = { 'content-type': c.type, 'accept-ranges': 'bytes', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-disposition': 'inline' };
  const m = (request.headers.get('range') || '').match(/^bytes=(\d*)-(\d*)$/);
  let from = 0, to = c.size - 1;
  if (m && (m[1] || m[2])) {
    if (m[1]) { from = +m[1]; if (m[2]) to = Math.min(to, +m[2]); } else from = Math.max(0, c.size - +m[2]);
    if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${c.size}` } });
    headers['content-range'] = `bytes ${from}-${to}/${c.size}`;
  }
  const o = await env.VIDEOS.get(id, { range: { offset: from, length: to - from + 1 } });
  if (!o) throw gone();
  return new Response(o.body, { status: headers['content-range'] ? 206 : 200, headers: { ...headers, 'content-length': String(to - from + 1) } });
}

async function route(request, env) {
  const db = env.DB;
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api/, '');
  const method = request.method;
  if (method === 'POST' && path === '/stripe') return stripeEvent(request, env);
  const video = path.match(/^\/clip\/([a-f0-9]{16})$/), upload = video && method === 'PUT';
  let body = null;
  if (method !== 'GET') {
    // Other websites can't send this header, so they can't act as a signed-in client.
    if (request.headers.get('x-oba') !== '1') throw new ApiError(403, 'Blocked.');
  }
  if (method !== 'GET' && !upload) {
    const text = await request.text();
    if (text.length > 1000000) throw new ApiError(413, 'That is too big to save.');
    try { body = text ? JSON.parse(text) : {}; } catch { throw new ApiError(400, 'Bad request.'); }
  }
  const ip = request.headers.get('cf-connecting-ip') || 'local';

  if (method === 'POST' && path === '/login') {
    const email = cleanEmail(body.email);
    const here = `e:${email}|${ip}`;
    await throttle(db, { [here]: 10, ['i:' + ip]: 40, ['e:' + email]: 100 });
    const u = await db.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
    const hash = await hashKey(validKey(body.key) ? body.key : 'x', (u && u.salt) || 'none');
    if (!u || !u.hash || u.status === 'archived' || !same(hash, u.hash)) throw new ApiError(401, 'That email or password isn’t right.');
    await db.prepare('DELETE FROM attempts WHERE key = ?').bind(here).run();
    return json({ ok: true }, 200, { 'set-cookie': await startSession(db, u.id) });
  }

  if (path.startsWith('/join/')) {
    const token = path.slice(6);
    if (!/^[a-f0-9]{64}$/.test(token)) throw new ApiError(404, 'This invite link isn’t valid.');
    const th = await sha(token);
    const inv = await db.prepare('SELECT i.user_id, u.name, u.email FROM invites i JOIN users u ON u.id = i.user_id WHERE i.token_hash = ? AND i.expires > ?').bind(th, Date.now()).first();
    if (!inv) throw new ApiError(404, 'This invite link has expired or was already used. Ask Calum for a new one.');
    if (method === 'GET') return json({ name: inv.name, email: inv.email });
    if (!validKey(body.key)) throw new ApiError(400, 'Choose a password.');
    const salt = random(16);
    await db.batch([
      db.prepare("UPDATE users SET salt = ?, hash = ?, status = 'active' WHERE id = ?").bind(salt, await hashKey(body.key, salt), inv.user_id),
      db.prepare('DELETE FROM invites WHERE user_id = ?').bind(inv.user_id),
      db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(inv.user_id),
    ]);
    return json({ ok: true }, 200, { 'set-cookie': await startSession(db, inv.user_id) });
  }

  // One time only: makes the coach login. Needs the SETUP_CODE secret and an empty coach seat.
  if (method === 'POST' && path === '/setup') {
    await throttle(db, { ['s:' + ip]: 5 });
    const taken = await db.prepare("SELECT id FROM users WHERE role = 'coach'").first();
    if (taken || !env.SETUP_CODE || !same(await sha(String(body.code || '')), await sha(env.SETUP_CODE))) throw new ApiError(403, 'Setup isn’t available.');
    const email = cleanEmail(body.email);
    if (!validEmail(email) || !validKey(body.key)) throw new ApiError(400, 'Check the email and password.');
    const id = random(8), salt = random(16);
    await db.prepare("INSERT INTO users (id, role, name, email, status, joined, salt, hash) VALUES (?, 'coach', ?, ?, 'active', ?, ?, ?)")
      .bind(id, String(body.name || 'Coach').slice(0, 80), email, new Date().toISOString().slice(0, 10), salt, await hashKey(body.key, salt)).run();
    return json({ ok: true }, 200, { 'set-cookie': await startSession(db, id) });
  }

  const token = readCookie(request);
  const th = token && await sha(token);
  const found = th && await db.prepare('SELECT u.*, s.expires FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires > ?').bind(th, Date.now()).first(), me = found && row(found);
  if (!me || me.status === 'archived') throw new ApiError(401, 'Please sign in.');

  if (method === 'POST' && path === '/logout') {
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(th).run();
    return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
  }

  if (method === 'POST' && path === '/password') {
    await throttle(db, { ['p:' + me.id]: 8 });
    const u = await db.prepare('SELECT salt, hash FROM users WHERE id = ?').bind(me.id).first();
    if (!same(await hashKey(validKey(body.old) ? body.old : 'x', u.salt || 'none'), u.hash)) throw new ApiError(403, 'That isn’t your password right now.');
    if (!validKey(body.key)) throw new ApiError(400, 'Choose a new password.');
    const salt = random(16);
    await db.batch([db.prepare('UPDATE users SET salt = ?, hash = ? WHERE id = ?').bind(salt, await hashKey(body.key, salt), me.id), db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(me.id, th)]);
    return json({ ok: true });
  }

  if (method === 'POST' && path === '/clients') {
    if (me.role !== 'coach') throw new ApiError(403, 'Coach only.');
    const email = cleanEmail(body.email), name = String(body.name || '').trim().slice(0, 80);
    if (!name || !validEmail(email)) throw new ApiError(400, 'Add a name and a valid email.');
    if (await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first()) throw new ApiError(409, 'Someone already uses that email.');
    const id = random(8);
    await db.prepare("INSERT INTO users (id, role, name, email, status, joined) VALUES (?, 'client', ?, ?, 'invited', ?)")
      .bind(id, name, email, new Date().toISOString().slice(0, 10)).run();
    return json({ id, link: await newInvite(db, id, url.origin) });
  }

  const invite = path.match(/^\/clients\/([a-f0-9]+)\/invite$/);
  if (method === 'POST' && invite) {
    if (me.role !== 'coach') throw new ApiError(403, 'Coach only.');
    const u = await db.prepare("SELECT id FROM users WHERE id = ? AND role = 'client'").bind(invite[1]).first();
    if (!u) throw new ApiError(404, 'Client not found.');
    return json({ link: await newInvite(db, u.id, url.origin) });
  }

  const today = new Date().toISOString().slice(0, 10), store = d1Store(db, env.VIDEOS);
  if (method === 'POST' && path === '/clip') await throttle(db, { ['c:' + me.id]: 20 });
  if (video && (upload || method === 'GET')) {
    if (!env.VIDEOS) throw new ApiError(503, 'Form videos aren’t switched on yet.');
    if (me.role !== 'coach' && !(await mustBeOpen(store, me, today)).form) throw new ApiError(403, 'That isn’t part of your plan.');
    return upload ? takeVideo(request, env, store, me, video[1]) : playVideo(request, env, store, me, video[1]);
  }
  if (method === 'GET' && path === '/state' && me.lastSeen !== today) {
    await db.prepare('UPDATE users SET last_seen = ? WHERE id = ?').bind(today, me.id).run();
  }
  // Opening the app starts their 60 days again, so nobody who uses it has to sign in twice. Once a day is enough.
  const until = Date.now() + SESSION_DAYS * 864e5, renew = method === 'GET' && path === '/state' && found.expires < until - 864e5;
  if (renew) await db.prepare('UPDATE sessions SET expires = ? WHERE token_hash = ?').bind(until, th).run();
  return json(await handle(store, me, method, path, body, today), 200, renew ? { 'set-cookie': cookie(token, SESSION_DAYS * 86400) } : {});
}
