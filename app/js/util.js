// Small helpers shared by every screen.

class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const out = v => v == null || v === false || v === true ? '' : v instanceof Safe ? v.s : Array.isArray(v) ? v.map(out).join('') : String(v).replace(/[&<>"']/g, c => ESC[c]);
/** Tagged template that escapes everything except nested html`...`. */
export const html = (parts, ...vals) => new Safe(parts.reduce((s, p, i) => s + out(vals[i - 1]) + p));

export const $ = (sel, root = document) => root.querySelector(sel);
export const uid = () => Math.random().toString(36).slice(2, 9);
export const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
export const sum = a => a.reduce((x, y) => x + y, 0);
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
export const clone = o => JSON.parse(JSON.stringify(o));

/* Dates are plain YYYY-MM-DD strings in the client's own time zone. Weeks start on Monday. */
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => iso(new Date());
export const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
export const diffDays = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
export const monday = s => addDays(s, -((toDate(s).getDay() + 6) % 7));
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const dayName = s => DAYS[(toDate(s).getDay() + 6) % 7];
export const weekOf = s => DAYS.map((_, i) => addDays(monday(s), i));
export const nice = (s, opts = { day: 'numeric', month: 'short' }) => toDate(s).toLocaleDateString('en-GB', opts);
export const niceLong = s => nice(s, { weekday: 'long', day: 'numeric', month: 'long' });
export function ago(s) {
  if (!s) return 'Not yet';
  const n = diffDays(s, today());
  return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : n < 14 ? `${n} days ago` : nice(s);
}
export function addMonths(s, n) {
  const d = toDate(s), day = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return iso(d);
}

/* Weights are stored in kg and shown in the client's unit. */
export const LB = 2.20462;
export const showKg = (kg, units) => kg == null ? '' : units === 'lb' ? String(Math.round(kg * LB * 2) / 2) : String(Math.round(kg * 100) / 100);
export const readKg = (v, units) => { const n = num(v); return n == null ? null : units === 'lb' ? Math.round(n / LB * 1000) / 1000 : n; };

/** Every currency a plan is sold in. Each plan in core.js needs a price for each of these. */
export const CURRENCY = { AUD: 'A$', USD: 'US$', EUR: '€', GBP: '£' };
export const money = (n, cur) => (CURRENCY[cur] || '') + (Number.isInteger(n) ? n : n.toFixed(2));

const P = {
  today: '<path d="M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z"/>',
  cal: '<path d="M4 6h16v14H4zM4 10.5h16M8.5 3.5V8M15.5 3.5V8"/>',
  train: '<path d="M3 9.5v5M6 7v10M18 7v10M21 9.5v5M6 12h12"/>',
  eat: '<path d="M7 3v7a2.5 2.5 0 0 0 5 0V3M9.5 3v18M17 21v-7M17 14c-2 0-3-1.8-3-5 0-3.5 1.5-6 3-6z"/>',
  progress: '<path d="M4 20V4M4 20h16M8 15l4-5 3 3 5-7"/>',
  you: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  right: '<path d="m9 5 7 7-7 7"/>', left: '<path d="m15 5-7 7 7 7"/>', down: '<path d="m5 9 7 7 7-7"/>',
  play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>',
  swap: '<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>',
  clients: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c.6-3.6 3.200-5.5 6.5-5.5s5.900 1.900 6.5 5.5M16 5.300a3.5 3.5 0 0 1 0 6.400M18 14.800c2 .7 3.200 2.5 3.5 5.200"/>',
  inbox: '<path d="M4 5h16v14H4zM4 14h4.5l1.5 2.5h4l1.5-2.5H20"/>',
  book: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11"/>',
  water: '<path d="M12 3.5c3.5 4.200 5.5 7 5.5 10a5.5 5.5 0 0 1-11 0c0-3 2-5.800 5.5-10z"/>',
  sleep: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  scale: '<path d="M4 5h16v15H4zM8.5 9.5a5 5 0 0 1 7 0L12 13z"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.010M4 12h.010M4 18h.010"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>', lock: '<path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
  note: '<path d="M4 5h16v11H10l-4 4v-4H4z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M5.300 18.700l1.800-1.800M16.900 7.100l1.800-1.800"/>',
  shoe: '<path d="M3.5 7v10.500h17V15c0-1.500-1-2.400-2.500-2.800L13 10.700 10.200 6.500C8.500 8.500 6 8.300 3.500 7zM3.500 14.200h17"/>',
  phone: '<path d="M7 3h10v18H7zM11 17.800h2"/>',
  fruit: '<path d="M12 8c-2-2-7-1.500-7 4 0 4.500 3 8.500 5 8.500 1 0 1.200-.5 2-.5s1 .5 2 .5c2 0 5-4 5-8.500 0-5.500-5-6-7-4zM12 8c0-2 1-4 3-4.500"/>',
  stretch: '<circle cx="12" cy="4.500" r="2"/><path d="M12 9v6M12 9.500 5.500 6M12 9.500 18.500 6M12 15l-4 5.500M12 15l4 5.500"/>',
  film: '<path d="M3 7h12v10H3zM15 10.8l6-3.300v9l-6-3.300"/>',
  glass: '<path d="M7 3h10l-1 7a4 4 0 0 1-8 0zM12 14v6M8.500 20.500h7"/>',
  box: '<path d="M5 9h14l-1.200 11H6.200zM3.500 5.500h17V9h-17zM10 12.500h4"/>',
  snow: '<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M5.6 18.4l2.2-2.2M16.2 7.8l2.2-2.2"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
};
export const icon = (name, cls = '') => new Safe(`<svg class="i ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`);
export const firstName = n => String(n || '').split(' ')[0];
export const initials = n => String(n || '').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
