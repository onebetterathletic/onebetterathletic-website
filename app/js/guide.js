// The calorie guide on Calum's side: what someone needs to lose, hold or gain, whether their plan fits, and which saved plan is closest.
import { S, coachSave, read, write } from './api.js';
import { ACTIVITY, AIMS, closest, needs, pace, RATE, SOURCES, STYLES, verdict } from './calories.js';
import { heading, lately, weights } from './weight.js';
import { doc, find, thousands } from './roster.js';
import { on, render, toast } from './ui.js';
import { firstName, html, icon, num } from './util.js';

/** "182 cm", "1.82 m" or 6'0" as centimetres. */
export function heightCm(text) {
  const s = String(text ?? '').trim(), feet = s.match(/^(\d)\s*(?:'|’|ft|feet)\s*(\d{1,2})?/i), n = num(s.replace(/[^\d.,]/g, ''));
  return feet ? Math.round((+feet[1] * 12 + (+feet[2] || 0)) * 2.54) : n ? Math.round(n < 3 ? n * 100 : n) : null;
}
/** What we know about a client, from their page and their latest weigh-ins. */
export function whoIs(c) {
  const p = doc(c, 'profile') || {}, kg = lately(weights(c.docs))?.now || num(p.startWeight), goal = num(p.goalWeight);
  return { sex: p.sex || '', age: num(p.age), cm: heightCm(p.height), kg: kg && Math.round(kg * 10) / 10, goalKg: goal || 0, activity: p.activity || '1.5', style: p.eats || 'regular', aim: p.aim || (!goal || !kg || Math.abs(goal - kg) < 1 ? 'hold' : goal < kg ? 'lose' : 'gain') };
}
let own = null; // the numbers typed in on the Diets page, for working out a plan before someone is a client
const mine = () => own ||= { sex: '', age: '', cm: '', kg: '', activity: '1.5', style: 'regular', aim: 'lose', ...read('oba:guide', null) };

const pick = (id, k, label, items, cur) => html`<label>${label}<select id="${id}-${k}" data-change="guideSet" data-k="${k}">${items.map(([v, l]) => html`<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${l}</option>`)}</select></label>`;
const box = (id, k, label, v, eg) => html`<label>${label}<input id="${id}-${k}" data-change="guideSet" data-k="${k}" inputmode="decimal" value="${v || ''}" placeholder="${eg}" autocomplete="off"></label>`;
const kcal = n => `${thousands(n)} kcal`;
const DOING = { lose: 'losing fat', hold: 'staying the same weight', gain: 'putting on weight' }, TITLE = { lose: 'To lose fat', hold: 'To stay the same', gain: 'To put on weight' };
/** What to do about the plan they're on. */
function planLine(want, aim, diet, name) {
  const v = verdict(want, +diet.targets.kcal), size = thousands(Math.abs(v.gap));
  return v.level === 'good' ? ['good', `${name}’s plan is right for ${DOING[aim]}`, `It’s ${kcal(diet.targets.kcal)}, within 5% of what the numbers say.`]
    : [v.level, `${name}’s plan is ${v.level === 'close' ? 'a little ' : ''}${v.gap > 0 ? 'high' : 'low'} for ${DOING[aim]}`, `It’s ${kcal(diet.targets.kcal)}, which is ${size} ${v.gap > 0 ? 'over' : 'under'}. ${v.level === 'close' ? 'Fine to start on. Watch the scales for two weeks.' : 'Swap to one of the closest plans below, or change the meals.'}`];
}
/** The scales have the last word, once there are enough weigh-ins. */
function scaleLine(aim, kg, docs) {
  const go = heading(weights(docs)); if (!go) return null;
  const p = pace(aim, kg, go.week), moved = `${Math.abs(go.week) < 0.05 ? 'holding steady' : `${go.week < 0 ? 'down' : 'up'} ${Math.abs(go.week).toFixed(1)} kg a week`}`;
  const say = { lose: { good: ['good', 'On pace', ''], slow: ['close', 'Slower than planned', 'Check their ticks first. If they’re eating to plan, take off about 150 kcal.'], fast: ['off', 'Faster than planned', 'Going this fast can cost muscle. Add about 150 kcal.'] },
    gain: { good: ['good', 'On pace', ''], slow: ['close', 'Slower than planned', 'Check their ticks first. If they’re eating to plan, add about 150 kcal.'], fast: ['off', 'Faster than planned', 'More of it will be fat at this speed. Take off about 150 kcal.'] },
    hold: { good: ['good', 'Holding, as planned', ''], up: ['close', 'Creeping up', 'Take off about 150 kcal if that isn’t the plan.'], down: ['close', 'Coming down', 'Add about 150 kcal if that isn’t the plan.'] } }[aim][p];
  return [say[0], say[1], `The last four weeks: ${moved}. ${say[2]}`.trim()];
}
const line = x => x && html`<div class="verdict verdict--${x[0]}">${icon(x[0] === 'good' ? 'check' : 'note')}<span><b>${x[1]}</b>${x[2]}</span></div>`;
/** The card. With a client it fills itself in and remembers what's changed. */
export function guide(c = null) {
  const id = c ? 'g' + c.user.id : 'g', w = c ? whoIs(c) : mine(), want = needs({ ...w, activity: +w.activity, goalKg: +w.goalKg }), name = c && firstName(c.user.name), diet = c && doc(c, 'diet');
  const miss = [[w.sex, 'man or woman'], [w.kg, 'weight'], [w.cm, 'height'], [w.age, 'age']].filter(x => !x[0]).map(x => x[1]), other = want && AIMS.map(([a]) => [a, needs({ ...w, activity: +w.activity, goalKg: +w.goalKg, aim: a })]).filter(x => x[0] !== w.aim);
  const plans = S.diets.map(t => ({ id: t.id, ...t.data })), near = want ? closest(want, plans.filter(p => !/free/i.test(p.group || '')), w.style, w.aim).slice(0, 3) : [], range = want && want.rate.map(x => Math.abs(x)).sort((a, b) => a - b).map(x => x.toFixed(1)), pc = RATE[w.aim].map(Math.abs).sort((a, b) => a - b);
  return html`<section class="card pad guide" data-guide="${c ? c.user.id : ''}"><div class="sec-head"><h2>${c ? `How much should ${name} eat?` : 'How much should they eat?'}</h2></div>
    <div class="formgrid guide-in">${pick(id, 'sex', 'Man or woman', [['', 'Pick one'], ['man', 'Man'], ['woman', 'Woman']], w.sex)}${box(id, 'age', 'Age', w.age, '28')}${box(id, 'cm', 'Height (cm)', w.cm, '182')}${box(id, 'kg', 'Weight (kg)', w.kg, '86')}${pick(id, 'activity', 'How active', ACTIVITY, w.activity)}${pick(id, 'style', 'Eats like', STYLES, w.style)}${pick(id, 'aim', 'Goal', AIMS, w.aim)}</div>
    ${!want ? html`<p class="muted">Add their ${miss.length > 1 ? `${miss.slice(0, -1).join(', ')} and ${miss.at(-1)}` : miss[0] || 'real numbers'} to see it.</p>` : html`
    <div class="guide-out"><div><small>${TITLE[w.aim]}</small><p class="guide-n">${thousands(want.kcal)}<span> kcal a day</span></p><p>${want.p} g protein, ${want.c} g carbs, ${want.f} g fat</p></div>
      <p class="guide-why">${c ? 'They burn' : 'That person burns'} about ${kcal(want.burn)} a day, training included. ${w.aim === 'hold' ? 'The scales should stay within a quarter of a percent a week.' : `Aim for ${range[0]} to ${range[1]} kg ${w.aim === 'lose' ? 'off' : 'on'} a week, which is ${pc[0]} to ${pc[1]}% of their weight.`}${want.low ? ' This is the lowest to go without a doctor.' : ''} ${other.map(([a, x]) => `${TITLE[a]}: ${kcal(x.kcal)}.`).join(' ')}</p></div>
    ${diet?.targets?.kcal ? line(planLine(want, w.aim, diet, name)) : ''}${c ? line(scaleLine(w.aim, w.kg, c.docs)) : ''}
    ${near.length ? html`<div class="near"><h3>Closest plans</h3><ul>${near.map(p => html`<li><a href="#/programs/diet/${p.id}"><b>${p.name}</b><span>${Math.abs(p.gap) < 25 ? 'Right on it' : `${thousands(Math.abs(p.gap))} kcal ${p.gap > 0 ? 'over' : 'under'}`}</span></a>${c ? html`<button class="btn btn--small btn--line" data-do="giveDietTo" data-id="${p.id}" data-client="${c.user.id}">Use it</button>` : ''}</li>`)}</ul></div>` : ''}`}
    <details class="fold guide-src"><summary><span>Where these numbers come from</span>${icon('down', 'go')}</summary><div><p>Calories burned use the Mifflin-St Jeor formula times how active they are. A full-time male rugby player is worked out at 50 kcal per kg instead, because that’s what studies measured. It’s an estimate, so two weeks of weigh-ins beat it.</p>
      <p>Fat loss takes off 20%, up to 500 a day. Putting on weight adds 10%. Protein is 2.2 g per kg when losing fat and 1.8 g otherwise.</p>
      <p>A regular person gets about 36% of calories from fat and fewer carbs, mostly before and after training. An athlete gets more carbs. When calories and protein match, studies find lower carb and balanced diets lose about the same, so this way of eating works as well, not faster.</p>
      <ul class="tips">${SOURCES.map(([what, who, url]) => html`<li>${what}. <a href="${url}" target="_blank" rel="noopener">${who}</a></li>`)}</ul></div></details></section>`;
}
on({
  async guideSet(el) {
    const id = el.closest('[data-guide]').dataset.guide, k = el.dataset.k, v = ['sex', 'activity', 'style', 'aim'].includes(k) ? el.value : k === 'cm' ? heightCm(el.value) : num(el.value);
    if (!id) { own = { ...mine(), [k]: v }; write('oba:guide', own); render(); return; }
    const c = find(id), change = { cm: { height: v ? `${v} cm` : '' }, style: { eats: v }, kg: weights(c.docs).length ? null : { startWeight: v } }[k];
    if (k === 'kg' && !change) { toast('This one comes from their weigh-ins'); render(); return; }
    await coachSave(c, 'profile', 'main', { ...doc(c, 'profile'), ...(change || { [k]: v }) }); render();
  },
});
