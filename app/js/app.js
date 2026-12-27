// Starts the app: signs in, picks the client or coach side, and routes between screens.
import { S, call, flush, load, logout, passwordKey, demoUser } from './api.js';
import { on, render, route, setRenderer, sheet, tick, toast, go, closeSheet } from './ui.js';
import { $, html, icon, firstName, today } from './util.js';
import { clientScreen, clientTabs } from './client.js';
import { coachScreen, coachSide, coachTabs, unsavedProgram } from './coach.js';
import { unsavedHabits } from './habitplan.js';
import { sendingClip } from './clips.js';
import { workoutScreen, startTicking } from './workout.js';

const app = $('#app');
let status = 'loading', lastRoute = '';

setRenderer(() => {
  const [page, a] = route();
  const paint = (body, cls = '') => { app.className = cls; app.innerHTML = String(body); };
  if (page === 'join' && !S.demo) return paint(joinScreen(a), 'door');
  if (status === 'loading') return;
  if (status === 'offline') return paint(html`<main class="door-in"><h1>No connection</h1><p>Check your signal, then try again.</p><button class="btn" data-do="retry">Try again</button></main>`, 'door');
  if (page === 'setup') return paint(setupScreen(a), 'door');
  if (status === 'login') return paint(loginScreen(), 'door');
  const coach = S.me.role === 'coach';
  document.body.classList.toggle('is-coach', coach);
  if (!coach && page === 'workout' && !S.locked) return paint(workoutScreen(), 'gym');
  const tabs = coach ? coachTabs() : clientTabs();
  const here = (tabs.find(t => t.id === page || t.match?.includes(page)) || tabs[0]).id;
  const body = coach ? coachScreen(route()) : clientScreen(route());
  paint(html`${S.demo ? demoBar() : ''}<div class="shell">
    <main id="main" tabindex="-1">${S.offline ? html`<p class="offline">No signal. Everything you log is saved on this phone and sent when you’re back.</p>` : ''}${body}</main>
    <nav class="tabs" aria-label="Main">${coach ? html`<img class="tabs-logo" src="/assets/oba-horizontal_on-dark.svg" alt="One Better Athletic">` : ''}${tabs.map(t => html`<a href="#/${t.id}" id="tab-${t.id}" ${t.id === here ? 'aria-current=page' : ''}>${icon(t.icon)}<span>${t.label}</span>${t.locked ? html`<i class="tab-lock">${icon('lock')}<span class="sr">Not in your plan</span></i>` : ''}${t.badge ? html`<em>${t.badge}</em>` : ''}</a>`)}
    ${coach ? coachSide(route()) : ''}${coach && !S.demo ? html`<button class="tabs-out" data-do="signOut">Sign out</button>` : ''}</nav></div>`, coach ? 'coach' : 'client');
});

const demoBar = () => html`<div class="demo"><span>Demo<i>, made-up people</i></span><label class="sr" for="demo-as">View as</label><select id="demo-as" data-change="demoAs">${demoUser.list().map(u => html`<option value="${u.id}" ${u.id === demoUser.id ? 'selected' : ''}>${u.role === 'coach' ? 'Coach view (you)' : `Client: ${firstName(u.name)}${u.id === 'nina' ? ' · day one' : ''}`}</option>`)}</select></div>`;

const door = (title, text, body) => html`<div class="door-pic"><img src="/app/img/welcome.webp" alt=""><img class="door-logo" src="/app/img/mark.svg" alt="One Better Athletic"></div><main class="door-in"><h1>${title}</h1><p>${text}</p>${body}</main>`;
const loginScreen = () => door('Welcome back.', 'Sign in with the email Calum set you up with.', html`<form data-submit="signIn" class="stack">
  <label>Email<input id="li-email" name="email" type="email" autocomplete="username" inputmode="email" autocapitalize="none" required></label>
  <label>Password<input id="li-pass" name="password" type="password" autocomplete="current-password" required></label>
  <button class="btn">Sign in</button></form><p class="small muted">Forgot your password? Message Calum for a new link.</p>`);
/** A new password typed twice, with rules that tick themselves off. Kept in one place so every form asks the same way. */
const newPassword = (id, label, min) => html`<label>${label}<input id="${id}" name="password" type="password" autocomplete="new-password" minlength="${min}" data-input="checkPassword" required aria-describedby="${id}-rules"></label>
  <ul class="rules" id="${id}-rules"><li data-rule="long">${tick(false)}At least ${min} characters</li><li data-rule="capital">${tick(false)}A capital letter</li><li data-rule="number">${tick(false)}A number</li></ul>
  <label>Confirm password<input id="${id}-again" name="confirm" type="password" autocomplete="new-password" data-input="checkPassword" required aria-describedby="${id}-same"></label>
  <ul class="rules" id="${id}-same"><li data-rule="same">${tick(false)}Both passwords match</li></ul>
  <label class="check"><input id="${id}-show" type="checkbox" data-change="showPassword">${tick(false)}<span>Show password</span></label>`;
const passwordRules = f => {
  const a = f.password.value, b = f.confirm.value;
  return { long: a.length >= f.password.minLength, capital: /\p{Lu}/u.test(a), number: /\d/.test(a), same: b !== '' && a === b };
};
const passwordProblem = ok => !ok.long ? 'Make it a bit longer.' : !ok.capital ? 'Add a capital letter.' : !ok.number ? 'Add a number.' : '';
const chosenPassword = f => {
  const ok = passwordRules(f), problem = passwordProblem(ok) || (ok.same ? '' : 'Both passwords need to match.');
  if (problem) throw new Error(problem);
  return f.password.value;
};
let invite = null;
function joinScreen(token) {
  if (!invite || invite.token !== token) {
    invite = { token };
    call('GET', '/join/' + encodeURIComponent(token)).then(r => Object.assign(invite, r), e => { invite.error = e.message === 'not_set_up' ? 'This invite link isn’t ready yet.' : e.message; }).then(render);
  }
  if (invite.error) return door('Link not working', invite.error, html`<a class="btn" href="#/today">Go to sign in</a>`);
  if (!invite.email) return door('One moment', 'Opening your invite.', '');
  return door(`Welcome, ${firstName(invite.name)}.`, 'Choose a password and you’re in.', html`<form data-submit="join" class="stack">
    <label>Email<input value="${invite.email}" type="email" autocomplete="username" readonly></label>
    ${newPassword('jn-pass', 'New password', 10)}
    <button class="btn">Start</button></form>`);
}
const setupScreen = code => door('Welcome, coach.', 'Choose your login. You only do this once. Pick a password you don’t use anywhere else.', html`<form data-submit="setup" class="stack">
  ${code ? html`<input type="hidden" name="code" value="${code}">` : html`<label>Setup code<input name="code" autocomplete="off" required></label>`}<label>Your name<input name="name" value="Calum Gahan" required></label>
  <label>Email<input name="email" type="email" autocomplete="username" required></label>
  ${newPassword('su-pass', 'Password', 12)}
  <button class="btn">Create my login</button></form>`);

async function start() { status = await load(); render(); scrollTo(0, 0); }
on({
  retry: start,
  async signIn(f) { const email = f.email.value; await call('POST', '/login', { email, key: await passwordKey(email, f.password.value) }); await start(); },
  async join(f) { await call('POST', '/join/' + invite.token, { key: await passwordKey(invite.email, chosenPassword(f)) }); history.replaceState(null, '', '#/today'); await start(); },
  async setup(f) { const email = f.email.value; await call('POST', '/setup', { code: f.code.value.trim(), name: f.name.value, email, key: await passwordKey(email, chosenPassword(f)) }); history.replaceState(null, '', '#/clients'); await start(); },
  checkPassword({ form: f }) {
    const ok = passwordRules(f);
    for (const rule in ok) $(`[data-rule=${rule}] .tick`, f).classList.toggle('on', ok[rule]);
    f.password.setCustomValidity(passwordProblem(ok));
    f.confirm.setCustomValidity(ok.same ? '' : 'Both passwords need to match.');
  },
  showPassword({ form: f, checked }) { for (const i of f.querySelectorAll('[autocomplete$=password]')) i.type = checked ? 'text' : 'password'; },
  async signOut() { await flush(); if (S.pending) throw new Error('Some of what you logged hasn’t been sent yet. Get back online first, then sign out.'); await logout(); S.me = null; S.docs = []; status = 'login'; closeSheet(); history.replaceState(null, '', '#/'); render(); },
  askPassword() { sheet('Change my password', html`<form data-submit="savePassword" class="stack"><input type="hidden" autocomplete="username" value="${S.me.email}"><label>Password now<input name="old" type="password" autocomplete="current-password" required></label>${newPassword('cp-pass', 'New password', S.me.role === 'coach' ? 12 : 10)}<button class="btn">Change it</button></form>`); },
  async savePassword(f) { const e = S.me.email; await call('POST', '/password', { old: await passwordKey(e, f.old.value), key: await passwordKey(e, chosenPassword(f)) }); closeSheet(); toast('Password changed. Other phones and computers are signed out'); },
  async demoAs(el) { demoUser.set(el.value); history.replaceState(null, '', '#/'); await start(); },
  async demoReset() { demoUser.reset(); localStorage.removeItem('oba:active'); localStorage.removeItem('oba:setup'); closeSheet(); await start(); toast('Demo is back to the start.'); },
});
addEventListener('hashchange', () => {
  closeSheet();
  const now = route().join('/');
  render();
  if (now !== lastRoute) { scrollTo(0, 0); $('#main')?.focus({ preventScroll: true }); }
  lastRoute = now;
});
addEventListener('oba:sync', () => { if (!$('#sheet').open && !document.activeElement?.matches('input,textarea,select')) render(); });
// Coming back to the app after a while: fetch anything new (a reply, a new program).
let hidden = 0, hiddenOn = today();
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { hidden = Date.now(); hiddenOn = today(); return; }
  if (Date.now() - hidden > 60000 && status === 'ok' && route()[0] !== 'workout' && !$('#sheet').open && !document.activeElement?.matches('input,textarea')) { status = await load(); render(); if (S.me?.role === 'client' && hiddenOn !== today()) go('#/today'); } // a new day opens on the home page
});
// People leave the app open for days. When there's a newer release, move to it, but never while they're in the middle of something.
const RELEASE = import.meta.url.match(/\/app\/v\/(\d+)\//)?.[1];
let looked = Date.now();
const changed = el => el.type === 'checkbox' || el.type === 'radio' ? el.checked !== el.defaultChecked : el.options ? [...el.options].some(o => o.defaultSelected && !o.selected) : el.type !== 'hidden' && el.value !== el.defaultValue;
const busy = () => route()[0] === 'workout' || $('#sheet').open || unsavedProgram() || unsavedHabits() || sendingClip() || document.activeElement?.matches('input,textarea,select') || [...document.querySelectorAll('#app input,#app textarea,#app select')].some(changed);
async function newRelease() {
  if (!RELEASE || document.hidden || Date.now() - looked < 30000) return;
  looked = Date.now();
  const page = await fetch('/app/', { cache: 'no-store' }).then(r => r.text()).catch(() => '');
  const live = page.match(/\/app\/v\/(\d+)\/js\/app\.js/)?.[1];
  if (!live || live === RELEASE || sessionStorage.getItem('oba:release') === live || busy()) return;
  sessionStorage.setItem('oba:release', live);
  await flush();
  location.reload();
}
addEventListener('focus', newRelease);
addEventListener('hashchange', newRelease);
document.addEventListener('visibilitychange', newRelease);
start();
startTicking();
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }).catch(() => {});
export { go };
