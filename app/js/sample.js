// Calum's own starter program and meal plan, from his Google Sheets template. Ready to load for any client.

/* tag | exercise | YouTube search | weeks 1-4 sets | weeks 1-4 load | weeks 5-8 sets | weeks 5-8 load */
const CUT = {
  'Lower Body': { warmup: ['Incline treadmill walk 5 min, dynamic stretch (lowers)', 'Incline treadmill walk 5 min, dynamic stretch (lowers). Wall sit calf raise 30–45 sec, wall-leaning tib raise 45 sec'], rows: `
A1|Back Squat|Back squat|12, 10, 8, 8|60–80%|10, 8, 6, 6|70–85%
A2|Single-Leg Calf Raise|Single leg calf raise|4 x 20|20 kg DB|4 x 15|25–30 kg DB
B1|Bulgarian Split Squat|Bulgarian split squat|4 x 10 ea|15–25 kg DBs|4 x 8 ea|20–30 kg DBs
B2|Wall Sit|Wall sit|4 x 1 min|Bodyweight|4 x 75 sec|Bodyweight
C1|Romanian Deadlift|Romanian deadlift|4 x 10|20 kg, tempo 3-2-1|4 x 8|+10 kg, tempo 3-1-1
C2|Heel-Elevated Goblet Squat|Heel elevated goblet squat|4 x 10|Moderate|4 x 12|+2.5–5 kg
D1|Leg Extension|Leg extension|4 x 12 + 1 drop set|Moderate|4 x 10 + 2 drop sets|Heavier start
D2|Double-Leg Calf Raise|Calf raise|4 x 20|Moderate|4 x 25|Moderate` },
  Chest: { warmup: ['Pull-up hang / scap flexes, dynamic stretch (uppers)'], rows: `
A1|Incline Barbell Bench|Incline barbell bench press|12, 10, 8, 8|60–80%|10, 8, 6, 6|70–85%
A2|DB External Rotation Complex|Dumbbell external rotation|4 x 10 ea|Light|4 x 12 ea|Light
B1|Full-Range DB Fly|Dumbbell chest fly|4 x 10|8 kg (light)|4 x 12|10 kg
B2|DB Upright Chest Raise|Dumbbell chest raise|4 x 10|10–15 kg|4 x 12|12.5–17.5 kg
C1|Pallof Press|Pallof press|4 x 10 ea|Band/cable|4 x 12 ea|Heavier band
C2|Cable Fly|Cable fly|4 x 12|Moderate|4 x 15|Moderate
D1|Decline DB Bench (drop set)|Decline dumbbell bench press|6, 6, 6|40, 30, 20 kg|8, 8, 8|40, 30, 20 kg
D2|Plate Squeeze Press|Plate squeeze press|4 x 12|10–15 kg|4 x 15|15–20 kg` },
  Back: { warmup: ['Pull-up hang / scap flexes, dynamic stretch (uppers)'], rows: `
A1|Incline DB Row + Pause|Chest supported dumbbell row|4 x 10|Moderate|4 x 8|+2.5–5 kg
A2|DB Shrug + Band|Dumbbell shrug|4 x 20|Moderate|4 x 20|Heavier
B1|Underhand Chin-Up|Chin up|4 x 8|+0 to +10 kg|4 x 6|+5 to +15 kg
B2|Straight-Arm Pulldown|Straight arm pulldown|4 x 12|Band assist if needed|4 x 15|Add load if easy
C1|Double-Tap Bench Pull|Bench pull|4 x 8|Moderate||
C1|Single-Arm Tripod Row|Single arm tripod row|||4 x 10 ea|Moderate
C2|Single-Arm High-Elbow Row|High elbow row|4 x 10|Moderate|4 x 12|Moderate
D1|Renegade Row|Renegade row|4 x 10 ea|15 kg, controlled||
D1|T-Bar Row + 2 sec Pause|T bar row|||4 x 8|Heavy, 2 sec pause
D2|Seated Cable Row + Pause|Seated cable row|4 x 10|Moderate|4 x 12|Moderate` },
  Shoulders: { warmup: ['Pull-up hang / scap flexes, dynamic stretch (uppers)'], rows: `
A1|Strict BB Military Press|Barbell overhead press|4 x 8|50–60 kg|5 x 5|55–65 kg
A2|Forward-Leaning DB Press|Dumbbell shoulder press|4 x 12|Moderate|4 x 10|Heavier
B1|DB Lateral Raise|Dumbbell lateral raise|3 x 10|10 kg|4 x 12|10–12.5 kg
B2|DB Front Raise|Dumbbell front raise|3 x 10|10 kg|3 x 12|10–12.5 kg
B3|Rear Delt Fly|Rear delt fly|3 x 10|10 kg|4 x 12|10–12.5 kg
C1|Arnold Press|Arnold press|4 x 10|Moderate|4 x 8|Heavier
C2|Upright Row|Upright row|4 x 12|Moderate|4 x 10|Heavier
D1|Landmine Press|Landmine press|4 x 10|Moderate|4 x 8 ea|Single arm
D2|BB Head Scraper|Barbell halo|4 x 20 ea|25 kg|4 x 20 ea|30 kg` },
  'Arms & Core': { warmup: ['Pull-up hang / scap flexes, dynamic stretch (uppers)'], rows: `
A1|Close-Grip Bench|Close grip bench press|12, 10, 8, 8|60–80%|10, 8, 6, 6|70–85%
A2|DB Skull Crusher|Dumbbell skull crusher|4 x 10|Moderate|4 x 8|Heavier
B1|Reverse Curl|Reverse curl|4 x 10|Moderate|4 x 12|Moderate
B2|21s|Bicep curl 21s|4 x 21|Light|4 x 21|+2.5 kg
C1|Tricep Extension|Cable tricep extension|4 x 12|Moderate|4 x 15|Moderate
C2|Rope Cable Curl|Rope cable curl|4 x 12|Moderate|4 x 15|Moderate
CORE|Front Plank|Front plank|4 x 45 sec|No rest between|5 x 60 sec|No rest between
CORE|Side Plank|Side plank|4 x 20 sec ea||5 x 30 sec ea|
CORE|Reverse Crunch|Reverse crunch|4 x 10||5 x 15|
CORE|Mountain Climbers|Mountain climbers|4 x 20||5 x 30|
CORE|V-Sit|V sit|4 x 10 ea||5 x 12 ea|` },
};
export const youtube = q => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q).replace(/%20/g, '+');
export function cuttingProgram(start = '') {
  const days = ph => Object.entries(CUT).map(([name, d], di) => ({ id: `cut${ph}${di + 1}`, name, warmup: d.warmup[ph] || d.warmup[0],
    exercises: d.rows.trim().split('\n').map(r => r.split('|')).filter(r => r[3 + ph * 2]).map(([tag, ex, q, ...v], i) => ({ id: `c${ph}${di}${i}`, tag, name: ex, sets: v[ph * 2], load: v[ph * 2 + 1], rest: 90, note: '', demo: youtube(q + ' exercise form') })) }));
  return { pid: 'cut8', name: '8-Week Cutting Program', start, notes: ['When you hit the top of the rep range on every set with good form, add 2.5 kg next week.', 'Weeks 5 to 8 drop the reps and push the load.', 'A1 and A2 are a superset. Do them back to back, then rest.'],
    phases: [{ name: 'Build the Base', from: 1, to: 4, days: days(0) }, { name: 'Heavier, Lower Reps', from: 5, to: 8, days: days(1) }] };
}

/* ---------- meal plan ---------- */
/* Amounts are for one serve. Calories and macros are worked out from standard food values, so treat them as close estimates. */
const R = (id, slot, name, prep, mins, macros, ingredients, method, keep, swap) => ({ id, slot, name, prep, prepMins: mins[0], cookMins: mins[1], kcal: macros[0], p: macros[1], c: macros[2], f: macros[3], ingredients: ingredients.trim(), method: method.trim(), keep, swap });
const MEALS = [
  R('oats', 'Breakfast', 'Protein overnight oats', 'Make 2–3 jars the night before', [5, 0], [515, 50, 60, 8], `
60 g rolled oats
30 g whey protein, chocolate or vanilla (1 scoop)
200 ml skim milk
100 g plain low-fat Greek yoghurt
80 g frozen mixed berries
Pinch of salt`, `
Put the oats, whey protein and salt in a jar or container that holds at least 500 ml. Stir them while they're dry so the protein doesn't clump.
Pour in the skim milk, put the lid on and shake for 20 seconds. Scrape any dry oats off the bottom with a spoon and stir again.
Spoon the Greek yoghurt on top, then add the frozen berries. Don't thaw them, they soften overnight.
Put the lid back on and leave the jar in the fridge for at least 6 hours, or overnight.
Stir it through and eat it cold, straight from the jar. If it's too thick, loosen it with a splash of milk.`,
    'Keeps 3 days in the fridge with the lid on. Make 3 jars on Sunday and 2 on Wednesday.', 'Use any berries you like, or half a sliced banana added in the morning.'),
  R('brekkywrap', 'Breakfast', 'Egg & ham brekky wrap', '10 min, weekends', [3, 7], [545, 41, 32, 28], `
3 large eggs
1 tbsp skim milk
50 g shaved ham
1 wholemeal wrap
20 g light grated cheese
20 g baby spinach (a small handful)
Olive oil spray
Salt and pepper
Hot sauce (optional)`, `
Crack the eggs into a bowl. Add the skim milk and a pinch of salt and pepper, then whisk until it's all one colour.
Warm the wrap in a dry non-stick pan over a medium heat, about 20 seconds a side. Lay it on a plate.
Spray the same pan with olive oil and pour in the eggs. Leave them for 20 seconds, then gently push them from the edges into the middle until they're just set, about 2 minutes.
Sprinkle the cheese down the middle of the wrap, then add the ham, the spinach and the hot eggs. The heat melts the cheese and softens the spinach.
Add hot sauce if you like it. Fold in both sides and roll the wrap up tightly.
For a crisp finish, put it back in the pan with the join facing down for 1 minute, until golden. Eat it hot.`,
    'Best eaten fresh.', 'Swap the ham for 50 g of smoked salmon or leftover chicken.'),
  R('yoghurt', 'Smoko', 'Greek yoghurt & banana', 'Grab and go', [2, 0], [210, 18, 32, 1], `
170 g plain low-fat Greek yoghurt
1 banana
Pinch of cinnamon (optional)`, `
Spoon the Greek yoghurt into a small container with a lid, or grab a single 170 g tub.
Keep it cold in the fridge or the esky until you're ready to eat.
Slice the banana over the top and add the cinnamon if you're using it. On the road, just eat the banana on the side.`,
    'Portion out 3 tubs of yoghurt at once. Add the banana on the day so it doesn’t go brown.', 'Swap the banana for an apple, a mango cheek or a cup of berries.'),
  R('ricebowl', 'Lunch', 'Sweet chilli chicken rice bowl', 'Batch cook 4 serves on Sunday for Sun–Wed', [10, 25], [575, 50, 77, 6], `
180 g chicken breast
70 g jasmine rice, uncooked (about 200 g cooked)
150 g frozen stir-fry vegetables
1 tbsp sweet chilli sauce
2 tsp salt-reduced soy sauce
Olive oil spray
Salt and pepper`, `
Rinse the rice in a sieve under cold water until the water runs clear. Put it in a pot with one and a half times as much cold water as rice (1½ cups of water for each cup of rice).
Bring it to the boil, put the lid on and turn the heat to its lowest for 12 minutes. Take it off the heat and leave it, lid on, for 10 minutes.
While the rice cooks, cut the chicken breast into 2 cm cubes and season it with salt and pepper.
Heat a large non-stick pan or wok over a high heat and spray it with olive oil. Cook the chicken in one layer for 6 to 8 minutes, turning it, until it's golden and there's no pink in the middle. If you're making 4 serves, cook it in two batches. Move it to a clean bowl.
Put the stir-fry vegetables in the same pan, straight from the freezer. Cook for 4 minutes, stirring, until they're hot and the water has cooked off.
Return the chicken to the pan, add the sweet chilli sauce and soy sauce, and toss for 1 minute until everything is sticky and coated.
Fluff the rice with a fork, divide it between your bowls or containers and spoon the chicken and vegetables on top.`,
    'Lid on and into the fridge within an hour of cooking. Eat within 3 days, or freeze it for up to 2 months. Reheat until it’s steaming hot all the way through.', 'Swap the chicken for lean pork strips or peeled prawns. Prawns only need 3 minutes in the pan.'),
  R('tunapasta', 'Lunch', 'Tuna pasta salad', 'Batch cook 3 serves on Wednesday for Thu–Sat', [10, 12], [575, 48, 73, 9], `
80 g dried pasta spirals
2 x 95 g tins tuna in springwater
60 g corn kernels from a tin
½ red capsicum
20 g baby spinach (a small handful)
1 tbsp light mayonnaise
1 tsp lemon juice
Salt and pepper`, `
Bring a large pot of salted water to the boil. Cook the pasta for the time on the packet, usually 10 to 12 minutes, until it's just firm in the middle.
Drain the pasta and rinse it under cold water until it's completely cold. Shake off as much water as you can so the dressing doesn't go runny.
While the pasta cooks, drain the tuna and the corn well. Cut the capsicum into 1 cm pieces and roughly chop the spinach.
In a large bowl, mix the mayonnaise and lemon juice with a pinch of salt and pepper.
Add the cold pasta, corn, capsicum and spinach and stir until everything is coated. Fold the tuna in last so it stays in chunks.
Eat it straight away, or divide it between containers and put them in the fridge.`,
    'Keeps 3 days in the fridge. Eat it cold and keep it in the esky until lunch.', 'Swap the tuna for 150 g of cooked chicken breast, or two tins of salmon.'),
  R('shake', 'Arvo Snack', 'Protein shake & apple', 'Shaker bottle in the ute', [2, 0], [290, 34, 34, 2], `
30 g whey protein (1 scoop)
250 ml skim milk
1 apple`, `
Pour the skim milk into your shaker first. Powder on top of milk mixes far better than milk on top of powder.
Add the whey protein, close the lid tightly and shake hard for 30 seconds.
Drink the shake and eat the apple with it.`,
    'For work, carry the dry whey in the shaker and add cold milk when you’re ready. Don’t leave a mixed shake out of the fridge.', 'Use water instead of milk to save about 90 kcal. Any piece of fruit works in place of the apple.'),
  R('traybake', 'Dinner', 'Honey soy chicken tray bake', 'One tray. Cook 2 serves and keep one', [10, 35], [625, 49, 69, 15], `
200 g skinless chicken thigh fillets
250 g potatoes
150 g broccoli
1 tbsp honey
1 tbsp salt-reduced soy sauce
1 clove garlic
Olive oil spray
Black pepper`, `
Heat the oven to 200°C (180°C fan-forced) and line a large tray with baking paper.
Scrub the potatoes, leave the skin on and cut them into 2 cm cubes. Spread them over the tray, spray with olive oil, add some black pepper and roast for 15 minutes.
While they roast, crush the garlic into a bowl and stir in the honey and soy sauce. Cut each chicken thigh into 3 pieces and turn them in the sauce until they're coated.
Cut the broccoli into small florets.
Take the tray out and turn the potatoes. Add the chicken, pour over any sauce left in the bowl and roast for 12 minutes.
Add the broccoli, turn everything through the juices and roast for a final 8 minutes. It's ready when the chicken has no pink in the middle and the potatoes are golden.
Rest it for 2 minutes, then serve with the sticky juices from the tray spooned over the top.`,
    'The second serve keeps 3 days in the fridge, so Monday’s is ready for Thursday. Reheat until it’s steaming hot.', 'Swap the broccoli for green beans, or the potatoes for sweet potatoes.'),
  R('salmon', 'Dinner', 'Salmon, rice & broccolini', 'Ready in 30 min', [5, 25], [560, 40, 48, 22], `
150 g salmon fillet, skin on
50 g jasmine rice, uncooked (about 150 g cooked)
1 bunch broccolini
2 tsp salt-reduced soy sauce
½ lemon
Olive oil spray
Salt and pepper`, `
Rinse the rice in a sieve until the water runs clear. Put it in a small pot with one and a half times as much cold water as rice. Bring it to the boil, put the lid on, turn the heat to its lowest for 12 minutes, then leave it off the heat with the lid on for 10 minutes.
While the rice rests, pat the salmon dry with paper towel and season both sides with salt and pepper. Dry skin is what makes it crisp.
Trim the ends off the broccolini.
Heat a non-stick pan over a medium-high heat and spray it with olive oil. Put the salmon in with the skin facing down, press it flat for 10 seconds, then leave it for 4 to 5 minutes until the skin is crisp.
Turn the salmon and cook it for 2 to 3 minutes more, until it flakes when you press it. Move it to a plate to rest.
Put the broccolini in the same pan with 2 tablespoons of water, cover it and steam for 3 minutes, until it's bright green and just tender.
Serve the salmon on the rice with the broccolini on the side. Spoon over the soy sauce and squeeze the lemon over the top.`,
    'Best eaten fresh. Cooked rice keeps 3 days in the fridge, so make extra if it helps.', 'Short on time? Use half a microwave rice pouch. Barramundi works in place of salmon.'),
  R('steak', 'Dinner', 'Steak, potato mash & salad', 'Ready in 30 min', [10, 20], [540, 52, 45, 16], `
200 g rump steak, fat trimmed
250 g potatoes
2 tbsp skim milk
60 g bagged salad mix
1 tsp olive oil
½ lemon
Olive oil spray
Salt and pepper`, `
Peel the potatoes and cut them into 3 cm chunks. Put them in a pot, cover them with cold water, add a pinch of salt and bring it to the boil. Simmer for 15 minutes, until a knife slides straight through.
While they cook, pat the steak dry with paper towel, spray both sides with olive oil and season with salt and pepper.
Heat a heavy pan over a high heat until it's very hot. Cook the steak for 3 minutes a side for medium-rare or 4 minutes a side for medium, for a steak about 2 cm thick.
Put the steak on a plate and rest it for 5 minutes. This keeps the juices in the meat.
Drain the potatoes, put them back in the hot pot for 1 minute to dry out, then add the skim milk and mash until smooth. Season with salt and pepper.
Toss the salad mix with the olive oil and a squeeze of lemon.
Slice the steak across the grain and serve it with the mash and salad. Pour any juices from the plate over the top.`,
    'Best eaten fresh. Leftover mash keeps 3 days in the fridge.', 'Swap the rump for sirloin or porterhouse, or the mash for 200 g of cooked rice.'),
  R('fajita', 'Dinner', 'Chicken fajita wraps', 'Ready in 25 min', [10, 12], [690, 57, 76, 16], `
180 g chicken breast
2 wholemeal wraps
1 red capsicum
½ brown onion
1 tbsp fajita seasoning
2 tbsp tomato salsa
1 tbsp light sour cream
Olive oil spray`, `
Slice the chicken breast into strips about 1 cm thick. Put them in a bowl with the fajita seasoning and turn them until they're coated.
Cut the capsicum and the onion into thin strips.
Heat a large non-stick pan over a high heat and spray it with olive oil. Cook the chicken for 5 to 6 minutes, turning it, until it's browned and there's no pink in the middle. Move it to a plate.
Spray the pan again and cook the capsicum and onion for 4 minutes, until they're soft with a bit of colour. Return the chicken to the pan and toss it all together.
Warm the wraps in a dry pan for 20 seconds a side, or in the microwave for 20 seconds.
Divide the chicken, capsicum and onion between the wraps, top with the salsa and sour cream, then roll them up and eat them hot.`,
    'The cooked filling keeps 3 days in the fridge. Warm the wraps when you’re ready to eat.', 'Swap the chicken for 180 g of lean beef strips. They only need 3 minutes in the pan.'),
  R('choc', 'Treat', 'Chocolate (25 g)', '4 squares, every day', [1, 0], [134, 2, 14, 8], `
25 g milk chocolate, such as Dairy Milk (about 4 squares)`, `
Break 25 g off the block. Weigh it the first time so you know how many squares that is for your brand.
Put the rest of the chocolate away before you sit down.
Have it after dinner. It's in your plan, so enjoy it.`,
    '', 'Swap it for the chocolate protein mousse any night you want something bigger.'),
  R('mousse', 'Treat', 'Chocolate protein mousse', 'Swap for the chocolate any night', [5, 0], [230, 30, 16, 5], `
170 g plain low-fat Greek yoghurt
15 g chocolate whey protein (½ scoop)
1 tsp cocoa powder
10 g milk chocolate`, `
Mix the whey protein and cocoa powder together in a bowl and break up any lumps.
Add 2 spoonfuls of the Greek yoghurt and stir it into a smooth, thick paste.
Add the rest of the yoghurt and whisk for 30 seconds, until it's smooth and one colour.
Finely chop the milk chocolate and sprinkle it over the top.
Eat it now, or put it in the fridge for 10 minutes to thicken.`,
    'Keeps 2 days in the fridge. Add the chopped chocolate just before you eat it.', 'Swap the chopped chocolate for a handful of raspberries.'),
];
const item = s => { const [name, buy, used, price] = s.split('|'); return { name, buy, used, price: +price }; };
const items = t => t.trim().split('\n').map(item);
export function cuttingDiet() {
  const day = (Breakfast, Lunch, Dinner) => ({ Breakfast, Smoko: 'yoghurt', Lunch, 'Arvo Snack': 'shake', Dinner, Treat: 'choc' });
  return {
    name: 'Fat-loss plan, 2,300 kcal', targets: { kcal: 2300, p: 190, c: 265, f: 55, water: 3.5 },
    ranges: { p: '180–200 g', c: '250–280 g, most of it around training and work', f: '45–65 g', water: '3–4 L, more on hot days' },
    notes: [['Expected rate', '0.5–0.75 kg per week'], ['Check-in rule', 'Weigh in 3 mornings a week. If the weekly average hasn’t dropped after 2 weeks, cut 50 g of cooked rice or pasta from lunch.']],
    slots: ['Breakfast', 'Smoko', 'Lunch', 'Arvo Snack', 'Dinner', 'Treat'], meals: MEALS.map(m => ({ ...m })),
    week: { Mon: day('oats', 'ricebowl', 'traybake'), Tue: day('oats', 'ricebowl', 'salmon'), Wed: day('oats', 'ricebowl', 'steak'), Thu: day('oats', 'tunapasta', 'traybake'), Fri: day('oats', 'tunapasta', 'fajita'), Sat: day('brekkywrap', 'tunapasta', 'steak'), Sun: day('brekkywrap', 'ricebowl', 'salmon') },
    tips: ['Prep twice a week: Sunday (chicken, rice, 3 jars of oats) and Wednesday (tuna pasta, 2 jars of oats). About 45 minutes each.', 'Chocolate is part of the plan. Have it after dinner so it doesn’t turn into the whole block.', 'Swaps are fine: any lunch can swap with any other lunch, and any dinner with any other dinner.', 'Drinks: water, black coffee, diet soft drink. Keep beer to the weekend and count 2 stubbies as your treat that night.', 'Servo or takeaway day: pick a grilled chicken wrap, poke bowl or Subway 6-inch with chicken, and skip the arvo shake.'],
    shopping: {
      note: 'Prices are estimates for Woolworths in Brisbane, October 2026. Aldi is about 11.5% cheaper (CHOICE, March 2026).', currency: '$',
      groups: [
        { name: 'Meat & fish', items: items(`Chicken breast fillets|1 kg|Rice bowls, fajitas|11.5
Chicken thigh fillets, skinless|500 g|Tray bake x2|8
Salmon fillets, skin on|2 pack (about 300 g)|Salmon dinners x2|12
Rump steak|400 g|Steak dinners x2|10
Tuna in springwater, 95 g tins|6 tins|Tuna pasta x3|9
Free-range eggs|1 dozen|Weekend wraps|6.5
Shaved ham|200 g|Weekend wraps|5`) },
        { name: 'Dairy', items: items(`Greek yoghurt, plain low-fat|2 x 1 kg tubs|Smoko, oats, mousse|11
Skim milk|2 x 2 L|Oats, shakes, mash|6.2
Light grated cheese|250 g|Weekend wraps|5
Light sour cream|300 ml|Fajitas|3`) },
        { name: 'Fruit & veg', items: items(`Bananas|7|Smoko|4.5
Apples|7 (1 kg bag)|Arvo snack|5
Lemons|3|Salmon, steak salad, tuna pasta|3
Potatoes|2 kg bag|Tray bake, mash|5
Broccolini|2 bunches|Salmon dinners|6
Broccoli|1 head|Tray bake|3
Red capsicums|3|Fajitas, tuna pasta|4.5
Brown onion|1|Fajitas|0.5
Garlic|1 bulb|Tray bake|1
Baby spinach|1 bag (120 g)|Weekend wraps, tuna pasta|3.5
Salad mix|1 bag (120 g)|Steak dinners|4`) },
        { name: 'Frozen', items: items(`Frozen mixed berries|500 g|Oats|5.5
Frozen stir-fry vegetables|1 kg|Rice bowls|4.5`) },
        { name: 'Bread', items: items('Wholemeal wraps|8 pack|Weekend wraps, fajitas|4') },
        { name: 'Treat', items: items('Milk chocolate, such as Dairy Milk|180 g block|Daily chocolate|6') },
      ],
      pantry: items(`Whey protein|1 kg tub (about 3 weeks)|Oats, shakes, mousse|45
Rolled oats|1 kg|Overnight oats|2.8
Jasmine rice|1 kg|Rice bowls, salmon|3.5
Pasta spirals|500 g|Tuna pasta|1.8
Corn kernels|420 g tin|Tuna pasta|1.8
Sweet chilli sauce|1 bottle|Rice bowls|3
Salt-reduced soy sauce|1 bottle|Rice bowls, tray bake, salmon|3
Honey|500 g|Tray bake|5.5
Light mayonnaise|1 jar|Tuna pasta|4
Tomato salsa|1 jar|Fajitas|4
Fajita seasoning|1 sachet|Fajitas|1.5
Cocoa powder|1 tin|Mousse|5
Olive oil spray|1 can|Cooking|4
Olive oil|1 small bottle|Steak salad|6
Salt and black pepper|1 of each|Everything|4`),
    },
  };
}
export const STARTER_PROGRAMS = [{ id: 'cut8', make: cuttingProgram }];
export const STARTER_DIETS = [{ id: 'cut2300', make: cuttingDiet }];
