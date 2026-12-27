// What this client's plan opens up, and the "not in your plan" message for the rest.
import { S, getDoc, save } from './api.js';
import { planThatHas, planWith } from './core.js';
import { closeSheet, on, render, sheet, toast } from './ui.js';
import { ago, html, icon, today } from './util.js';

export const member = () => getDoc('membership') || { plan: 'training', currency: 'AUD', status: 'active', start: today() };
export const plan = () => planWith(getDoc('membership'), S.shared);
export const can = feature => !!plan().can[feature];
export const units = () => getDoc('settings')?.units || 'kg';
export const dayDoc = (date = today()) => getDoc('day', date) || {};
export const saveDay = (date, change) => save('day', date, { ...dayDoc(date), ...change });

/** What someone without the feature reads when they tap it. */
const LOCKED = {
  train: ['Training', 'A program written for you, a video for every exercise, and your strength tracked week by week.'],
  eat: ['Food', 'Calorie and protein targets, a meal plan, full recipes and a shopping list for the week.'],
  habits: ['Habits', 'Calum picks a few daily habits for you, you tick them off, and you both see how consistent you are.'],
  form: ['Form videos', 'Film a lift, send it from the app, and Calum watches it and tells you what to fix.'],
  checkin: ['Weekly check-ins', 'A few questions every Sunday, and Calum adjusts your plan around your answers.'],
  notes: ['Replies to workout notes', 'Leave a note after a workout and Calum answers it here.'],
  whatsapp: ['WhatsApp with Calum', 'Message Calum directly whenever something comes up.'],
  call: ['Weekly video call', 'Thirty minutes with Calum every week to go through your training and food.'],
};
export function lockedPanel(feature) {
  const mine = plan(), better = planThatHas(feature, mine, S.shared), asked = getDoc('ask', feature), [name, text] = LOCKED[feature], plural = ['habits', 'form', 'checkin', 'notes'].includes(feature);
  return html`<div class="locked"><span class="locked-badge">${icon('lock')}</span><h2>${name} ${plural ? 'aren’t' : 'isn’t'} part of your plan</h2>
    <p>You’re on <b>${mine.name}</b>.${better ? html` ${name} ${plural ? 'come' : 'comes'} with <b>${better.name}</b>.` : ''}</p><p class="muted">${text}</p>
    ${asked ? html`<p class="asked">${icon('check')} You asked Calum about this ${ago(asked.date).toLowerCase()}.</p>` : html`<button class="btn wide" data-do="askUpgrade" data-k="${feature}">Ask Calum about it</button>`}
    <button class="btn btn--line wide" data-do="included">See what’s in my plan</button></div>`;
}
on({
  lockedInfo(el) { sheet('Not in your plan', lockedPanel(el.dataset.k)); },
  askUpgrade(el) { save('ask', el.dataset.k, { date: today() }); closeSheet(); render(); toast('Calum can see you asked'); },
  included() {
    const p = plan(), rows = [['train', 'Training program'], ['eat', 'Food, recipes and shopping list'], ['habits', 'Habit tracker'], ['form', 'Form videos'], ['checkin', 'Weekly check-in'], ['notes', 'Replies to workout notes'], ['whatsapp', 'WhatsApp with Calum'], ['call', 'Weekly video call']];
    sheet(p.name, html`<ul class="ticks">${p.includes.map(x => html`<li>${icon('check')}${x}</li>`)}</ul><p class="muted">Calum replies ${p.replies}.</p>
      ${rows.some(([k]) => !p.can[k]) ? html`<h3>Not in your plan</h3><ul class="card list">${rows.filter(([k]) => !p.can[k]).map(([k, l]) => html`<li><button class="linkrow" data-do="lockedInfo" data-k="${k}">${icon('lock', 'lead')}<span><b>${l}</b></span>${icon('right', 'go')}</button></li>`)}</ul>` : ''}`);
  },
});
