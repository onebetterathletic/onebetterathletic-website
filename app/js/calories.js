// How many calories someone needs, and which meal plan is closest. The studies behind each number are in SOURCES.

/** Day to day movement, training included (FAO/WHO/UNU activity levels). */
export const ACTIVITY = [
  ['1.4', 'Desk job, trains 1 or 2 times a week'], ['1.5', 'Desk job, trains 3 to 5 times a week'],
  ['1.65', 'On their feet all day, trains 3 to 5 times a week'], ['1.8', 'Athlete or physical job, trains most days'], ['2', 'Athlete training twice a day'], ['2.4', 'Pro rugby or full-time athlete'],
];
export const AIMS = [['lose', 'Lose fat'], ['hold', 'Stay the same weight'], ['gain', 'Put on weight']];
export const STYLES = [['regular', 'Regular person'], ['athlete', 'Athlete']];
const FLOOR = { woman: 1200, man: 1500 }; // going lower needs a doctor
export const RATE = { lose: [-1, -0.5], hold: [-0.25, 0.25], gain: [0.25, 0.5] }; // % of body weight a week
const near = (n, step) => Math.round(n / step) * step;

/** Calories burned at rest (Mifflin-St Jeor). */
export const resting = ({ sex, kg, cm, age }) => 10 * kg + 6.25 * cm - 5 * age + (sex === 'woman' ? -161 : 5);
/** Full-time players burn more than the formula says. Measured in rugby: men about 50 kcal per kg a day, women about twice their resting burn. */
const PRO = 2.4, burned = (who, activity) => activity < PRO ? resting(who) * activity : who.sex === 'woman' ? resting(who) * 2 : 50 * who.kg;
/** Their day in numbers, or null when something is missing. */
export function needs({ sex, kg, cm, age, activity = 1.5, aim = 'lose', style = 'regular', goalKg = 0 }) {
  if (!sex || !(kg > 30) || !(cm > 120) || !(age > 12)) return null;
  const burn = burned({ sex, kg, cm, age }, activity);
  let kcal = aim === 'lose' ? burn - Math.min(burn * 0.2, 500) : aim === 'gain' ? burn * 1.1 : burn;
  const low = aim === 'lose' && kcal < FLOOR[sex]; if (low) kcal = FLOOR[sex];
  // Protein goes by a healthy weight, so someone with a lot to lose isn't sent off to eat 300 g a day. A full-time athlete's weight is mostly muscle.
  const healthy = 27 * (cm / 100) ** 2, lean = activity >= PRO ? kg : Math.min(kg, aim === 'lose' && goalKg > 30 ? Math.max(goalKg, healthy * 0.8) : kg, Math.max(healthy, 50));
  const p = near(lean * (aim === 'lose' ? 2.2 : 1.8), 5), f = near(kcal * (style === 'athlete' ? 0.27 : 0.36) / 9, 5);
  kcal = near(kcal, 10);
  return { burn: near(burn, 10), kcal, p, f, c: Math.max(0, near((kcal - 4 * p - 9 * f) / 4, 5)), low, rate: RATE[aim].map(x => x * kg / 100) };
}
/** Which plans come closest, best first. One written for the right kind of person and the right goal counts for more than a few calories. */
export function closest(want, plans, style = 'regular', aim = '') {
  const off = d => Math.abs((d.targets?.kcal || 0) - want.kcal) + (d.style && d.style !== style ? 150 : 0) + (aim && d.aim && d.aim !== aim && d.style !== 'athlete' ? 75 : 0);
  return plans.filter(d => d.targets?.kcal).map(d => ({ ...d, gap: d.targets.kcal - want.kcal, off: off(d) })).sort((a, b) => a.off - b.off);
}
/** Is the plan right for what they want? */
export function verdict(want, kcal) {
  const gap = kcal - want.kcal, share = Math.abs(gap) / want.kcal;
  return { gap, level: share <= 0.05 ? 'good' : share <= 0.1 ? 'close' : 'off' };
}
/** Is the scale moving at the pace the studies recommend? `perWeek` in kg. */
export function pace(aim, kg, perWeek) {
  const pc = perWeek / kg * 100, [a, b] = RATE[aim];
  if (aim === 'hold') return Math.abs(pc) <= 0.25 ? 'good' : pc > 0 ? 'up' : 'down';
  if (aim === 'lose') return pc < a - 0.05 ? 'fast' : pc > b + 0.15 ? 'slow' : 'good';
  return pc > b + 0.1 ? 'fast' : pc < a - 0.1 ? 'slow' : 'good';
}
export const SOURCES = [
  ['Losing fat: 0.5 to 1% of body weight a week, with high protein', 'Helms and others, 2014', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4033492'],
  ['Losing slower kept more muscle than losing fast in athletes', 'Garthe and others, 2011', 'https://pubmed.ncbi.nlm.nih.gov/21558571/'],
  ['Bigger calorie cuts get in the way of building muscle, from about 500 a day', 'Murphy and Koehler, 2022', 'https://pubmed.ncbi.nlm.nih.gov/34623696/'],
  ['Putting on muscle: eat 10 to 20% more and gain 0.25 to 0.5% a week', 'Iraki and others, 2019', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6680710'],
  ['Protein: gains level off at about 1.6 g per kg a day', 'Morton and others, 2018', 'https://pubmed.ncbi.nlm.nih.gov/28698222/'],
  ['Athletes need more carbs: 5 to 7 g per kg on days with an hour of hard training', 'Thomas, Erdman and Burke, 2016', 'https://pubmed.ncbi.nlm.nih.gov/26891166/'],
  ['Rugby players burn about 50 kcal per kg a day', 'Skalitzky and others, 2025', 'https://doi.org/10.3390/jfmk10040474'],
  ['Young elite rugby players burned about 4,760 kcal a day in season', 'Smith and others, 2018', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5805815'],
  ['International women rugby players burned about 3,230 kcal a day, twice their resting burn', 'Wilson and others, 2024', 'https://eprints.leedsbeckett.ac.uk/id/eprint/11098'],
  ['Eating dinner earlier helped women lose more weight', 'Madjd and others, 2021', 'https://pubmed.ncbi.nlm.nih.gov/33172509/'],
];
