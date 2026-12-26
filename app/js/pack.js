// Long programs repeat the same names, sets and notes hundreds of times. They're sent and stored packed:
// every piece of text once, with numbers pointing at it. That makes an 18-week program about four times smaller.
export const PACKED = ['program', 'pastprogram', 'template'];

/** What the Programs and Videos pages need to know without opening the whole program. */
export function summary(p) {
  const shelf = Object.fromEntries(SHELF.filter(k => p?.[k]).map(k => [k, p[k]]));
  if (!p?.phases) return { name: p?.name || '', weeks: p?.weeks || 0, days: p?.days || [0, 0], names: p?.names || [], ...shelf };
  const seen = new Map(), perWeek = p.phases.map(ph => ph.days.length);
  for (const e of p.phases.flatMap(ph => ph.days).flatMap(d => d.exercises)) seen.set(nameKey(e), e.demo ? [e.name, e.demo] : e.name);
  return { name: p.name, weeks: Math.max(...p.phases.map(ph => ph.to)), days: [Math.min(...perWeek), Math.max(...perWeek)], names: [...seen.values()], ...shelf };
}
/** Where a saved program sits in the library: Men, Male Cutting, Beginner, block 1. */
export const SHELF = ['group', 'type', 'level', 'part'];
const nameKey = e => `${e.name}\n${e.demo || ''}`;

export function pack(p) {
  if (!p?.phases) return p;
  const { phases, ...top } = p, s = summary(p), nameAt = new Map(s.names.map((n, i) => [Array.isArray(n) ? n.join('\n') : `${n}\n`, i])), text = [], at = new Map();
  const put = v => { const k = String(v ?? ''); if (!at.has(k)) { at.set(k, text.length); text.push(k); } return at.get(k); };
  const plan = phases.map(ph => [ph.name, ph.from, ph.to, ph.days.map(d => [d.id, put(d.name), put(d.warmup), put(d.cooldown), d.exercises.map((e, i) => {
    const row = [nameAt.get(nameKey(e)), e.tag || '', put(e.sets), put(e.load), e.rest ?? 90, put(e.note)];
    if (e.id !== exId(d.id, i)) row.push(e.id);
    return row;
  })]), ...(ph.block ? [ph.block] : [])]);
  return { ...top, ...s, text, plan };
}
/** Anything that isn't packed comes back as it was. */
export function unpack(p) {
  if (!p?.plan) return p;
  const { weeks, days, names, text, plan, ...top } = p;
  return { ...top, phases: plan.map(([name, from, to, ds, block]) => ({ name, from, to, ...(block && { block }), days: ds.map(([id, n, w, c, rows]) => ({ id, name: text[n], warmup: text[w], cooldown: text[c],
    exercises: rows.map(([x, tag, sets, load, rest, note, own], i) => ({ id: own ?? exId(id, i), tag, name: [names[x]].flat()[0], sets: text[sets], load: text[load], rest, note: text[note], demo: Array.isArray(names[x]) ? names[x][1] : '' })) })) })) };
}
const exId = (day, i) => `${day}x${i}`;
