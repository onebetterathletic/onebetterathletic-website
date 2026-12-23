// Coaching app API. Needs a D1 database bound as DB (see app/README.md).
// Without the binding it answers 503 "not_set_up" and the app shows its demo.
import { handle, ApiError } from '../../app/js/core.js';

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

const row = r => r && ({ id: r.id, role: r.role, name: r.name, email: r.email, status: r.status, joined: r.joined, lastSeen: r.last_seen });

function d1Store(db) {
  return {
    async users() { return (await db.prepare('SELECT * FROM users ORDER BY name').all()).results.map(row); },
    async user(id) { return row(await db.prepare('SELECT * FROM users WHERE id = ?').bind(String(id)).first()); },
    async saveUser(u) { await db.prepare('UPDATE users SET name = ?, status = ? WHERE id = ?').bind(u.name, u.status, u.id).run();
      if (u.status === 'archived') await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id).run(); },
    async removeUser(id) {
      await db.batch(['docs WHERE owner_id', 'sessions WHERE user_id', 'invites WHERE user_id', 'users WHERE id']
        .map(t => db.prepare(`DELETE FROM ${t} = ?`).bind(id)));
    },
    async docs(owner) {
      const { results } = await db.prepare("SELECT kind, id, data, updated FROM docs WHERE owner_id = ? AND kind != 'photo'").bind(owner).all();
      return results.map(r => ({ kind: r.kind, id: r.id, data: JSON.parse(r.data), updated: r.updated }));
    },
    async doc(owner, kind, id) {
      const r = await db.prepare('SELECT data FROM docs WHERE owner_id = ? AND kind = ? AND id = ?').bind(owner, kind, id).first();
      return r && { kind, id, data: JSON.parse(r.data) };
    },
    async put(owner, kind, id, data) {
      await db.prepare(`INSERT INTO docs (owner_id, kind, id, data, updated) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (owner_id, kind, id) DO UPDATE SET data = excluded.data, updated = excluded.updated`)
        .bind(owner, kind, id, JSON.stringify(data), Date.now()).run();
    },
    async del(owner, kind, id) { await db.prepare('DELETE FROM docs WHERE owner_id = ? AND kind = ? AND id = ?').bind(owner, kind, id).run(); },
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
    return await route(request, env);
  } catch (e) {
    if (e instanceof ApiError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'Something went wrong. Please try again.' }, 500);
  }
}

async function route(request, env) {
  const db = env.DB;
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api/, '');
  const method = request.method;
  let body = null;
  if (method !== 'GET') {
    // Other websites can't send this header, so they can't act as a signed-in client.
    if (request.headers.get('x-oba') !== '1') throw new ApiError(403, 'Blocked.');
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
  const me = th && row(await db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires > ?').bind(th, Date.now()).first());
  if (!me || me.status === 'archived') throw new ApiError(401, 'Please sign in.');

  if (method === 'POST' && path === '/logout') {
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(th).run();
    return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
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

  const today = new Date().toISOString().slice(0, 10);
  if (method === 'GET' && path === '/state' && me.lastSeen !== today) {
    await db.prepare('UPDATE users SET last_seen = ? WHERE id = ?').bind(today, me.id).run();
  }
  return json(await handle(d1Store(db), me, method, path, body, today));
}
