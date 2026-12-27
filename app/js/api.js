// Talks to the server (or the in-browser demo), keeps a copy on the phone so
// nothing is lost when the gym has no signal, and sends saved changes when it returns.
import { demoCall, demoClip, demoUser, demoVideo } from './demo.js';
import { PACKED, pack, summary, unpack } from './pack.js';
import { today } from './util.js';

const CACHE = 'oba:cache', OUTBOX = 'oba:outbox';
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked: the server copy still saves */ } };

export const S = { demo: false, me: null, docs: [], locked: '', clients: [], templates: [], diets: [], shared: {}, space: null, offline: false, pending: 0 };

export class Fail extends Error { constructor(status, msg) { super(msg); this.status = status; } }

/** Programs travel packed. Everything else in the app only ever sees them opened up. */
const unpacked = docs => docs.map(d => PACKED.includes(d.kind) ? { ...d, data: unpack(d.data) } : d);
export async function call(method, path, body) {
  const r = await send(method, path, PACKED.includes(body?.kind) ? { ...body, data: pack(body.data) } : body);
  if (r.docs) r.docs = unpacked(r.docs);
  if (r.clients) for (const c of r.clients) c.docs = unpacked(c.docs);
  if (r.program) r.program = unpack(r.program);
  return r;
}
async function send(method, path, body) {
  if (S.demo) return demoCall(method, path, body);
  let res;
  try {
    res = await fetch('/api' + path, { method, credentials: 'same-origin', cache: 'no-store',
      headers: method === 'GET' ? {} : { 'content-type': 'application/json', 'x-oba': '1' },
      body: method === 'GET' ? undefined : JSON.stringify(body || {}) });
  } catch { throw new Fail(0, 'No connection right now.'); }
  const isJson = (res.headers.get('content-type') || '').includes('json');
  const data = isJson ? await res.json().catch(() => ({})) : null;
  if (!isJson || data.error === 'not_set_up') throw new Fail(503, 'not_set_up');
  if (!res.ok) throw new Fail(res.status, data.error || 'Something went wrong.');
  return data;
}

/** Where a form video plays from. */
export const clipUrl = id => S.demo ? demoClip(id) : '/api/clip/' + id;
/** Sends the video itself, once POST /clip has saved its place. progress(0 to 1). */
export function sendVideo(id, blob, progress, signal) {
  if (S.demo) return demoVideo(id, blob, progress);
  return new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.open('PUT', '/api/clip/' + id);
    x.setRequestHeader('x-oba', '1');
    x.upload.onprogress = e => { if (e.lengthComputable) progress(e.loaded / e.total); };
    x.onload = () => { let d = {}; try { d = JSON.parse(x.responseText); } catch { /* not from our server */ } if (x.status === 200 && d.ok) ok(); else no(new Fail(x.status, d.error || 'Something went wrong. Try again.')); };
    x.onerror = () => no(new Fail(0, 'No connection right now.'));
    x.onabort = () => no(new DOMException('Stopped', 'AbortError'));
    signal.addEventListener('abort', () => x.abort(), { once: true });
    x.send(blob);
  });
}

/** Turns the password into a key on the device. The password itself is never sent. */
export async function passwordKey(email, password) {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('oba:' + email.trim().toLowerCase()), iterations: 600000 }, k, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Returns 'ok', 'login' or 'offline'. Switches to the demo when no database is connected. */
export async function load() {
  try {
    apply(await call('GET', '/state'));
    S.offline = false;
    if (!S.demo && S.me.role === 'client') write(CACHE, { me: S.me, docs: S.docs, locked: S.locked, shared: S.shared });
    flush();
    return 'ok';
  } catch (e) {
    if (e.status === 503 && !S.demo) { S.demo = true; return load(); }
    if (e.status === 401) { localStorage.removeItem(CACHE); return 'login'; }
    const c = read(CACHE);
    S.offline = true;
    if (c) { apply(c); return 'ok'; }
    return 'offline';
  }
}
function apply(s) {
  S.me = s.me; S.locked = s.locked || ''; S.shared = s.shared || {}; S.space = s.space || null;
  S.docs = s.docs || []; S.clients = s.clients || [];
  S.templates = (s.templates || []).map(t => ({ ...t, data: summary(t.data) })); S.diets = s.diets || [];
  for (const p of outbox()) if (p.me === S.me.id) setLocal(S.docs, p.kind, p.id, p.data);
}

export function setLocal(docs, kind, id, data) {
  const d = docs.find(x => x.kind === kind && x.id === id);
  if (d) d.data = data; else docs.push({ kind, id, data });
}
export const getDoc = (kind, id = 'main', docs = S.docs) => docs.find(d => d.kind === kind && d.id === id)?.data;
export const allDocs = (kind, docs = S.docs) => docs.filter(d => d.kind === kind);

const outbox = () => S.demo ? [] : read(OUTBOX, []);

/** Client saves: shown straight away, kept on the phone, sent when there's signal. */
export function save(kind, id, data) {
  setLocal(S.docs, kind, id, data);
  if (S.demo) { call('PUT', '/doc', { kind, id, data }).catch(console.error); return; }
  write(CACHE, { me: S.me, docs: S.docs, locked: S.locked, shared: S.shared });
  const q = outbox().filter(p => !(p.kind === kind && p.id === id));
  q.push({ me: S.me.id, kind, id, data, n: Date.now() + Math.random() });
  write(OUTBOX, q); S.pending = q.length;
  clearTimeout(timer); timer = setTimeout(flush, 600);
}
let timer, busy = false;
export async function flush() {
  if (busy || S.demo || !S.me) return;
  busy = true;
  try {
    let p;
    while ((p = outbox().find(x => x.me === S.me.id))) {
      try { await call('PUT', '/doc', { kind: p.kind, id: p.id, data: p.data }); }
      catch (e) { if (!e.status || e.status >= 500 || e.status === 401 || e.status === 429) throw e; console.warn('Not saved:', p.kind, p.id, e.message); }
      write(OUTBOX, outbox().filter(x => x.n !== p.n));
    }
    S.offline = false;
  } catch { S.offline = true; clearTimeout(timer); timer = setTimeout(flush, 20000); }
  busy = false;
  S.pending = outbox().length;
  dispatchEvent(new Event('oba:sync'));
}
addEventListener('online', flush);
addEventListener('pagehide', flush);

/** Coach saves go straight to the server so errors are seen. */
export async function coachSave(client, kind, id, data) {
  await call('PUT', '/doc', { client: client.user.id, kind, id, data });
  setLocal(client.docs, kind, id, data);
}
let sending = Promise.resolve();
/**
 * One copy for every client: exercise videos, WhatsApp number, billing link.
 * Shown straight away and sent one at a time, so two quick changes can't undo each other.
 */
export function saveShared(change, undo) {
  const before = Object.fromEntries(Object.keys(change).map(k => [k, S.shared[k]]));
  S.shared = { ...S.shared, ...change };
  const sent = sending.catch(() => {}).then(() => call('PUT', '/doc', { kind: 'shared', id: 'main', data: S.shared }));
  sending = sent;
  return sent.catch(e => { S.shared = { ...S.shared, ...(undo ? undo(S.shared) : before) }; throw e; });
}
export async function logout() {
  await flush();
  await call('POST', '/logout').catch(() => {});
  [CACHE, OUTBOX, 'oba:active', 'oba:shop'].forEach(k => localStorage.removeItem(k));
}
export { demoUser, read, write, today };
