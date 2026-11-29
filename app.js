'use strict';

/* ---------- constants ---------- */

const KEY = 'ppl-overload-v1';
const APP_VERSION = '55 (Nov 2026)';
// The unit you chose in Settings. Bodyweight and totals are stored in kg and shown in this unit.
const units = () => (state?.settings?.units === 'lb' ? 'lb' : 'kg');
const r1 = v => Math.round(v * 10) / 10;
const inUnits = kgValue => (units() === 'lb' ? kgValue / LB : kgValue);

/* ---------- programs ----------
 * A program is an ordered list of day slots that you rotate through. A slot knows its name, colour (1–5, from the
 * categorical palette), the muscles it's responsible for (used by the weekly set check), extra muscles whose
 * exercises also fit that day (for picker suggestions), and its recommended big lifts. Slots are shared between
 * programs where they mean the same thing (Legs), so history from any program keeps its label and colour.
 */
const SLOTS = {
  push: { label: 'Push', title: 'Push day', focus: 'Chest, shoulders, triceps', c: 1,
    muscles: ['chest', 'frontDelts', 'sideDelts', 'triceps'], extra: ['abs'], rec: ['Barbell Bench Press'] },
  pull: { label: 'Pull', title: 'Pull day', focus: 'Back, rear delts, biceps', c: 2,
    muscles: ['lats', 'upperBack', 'rearDelts', 'biceps'], extra: ['forearms', 'abs', 'lowerBack'], rec: ['Deadlift'] },
  legs: { label: 'Legs', title: 'Leg day', focus: 'Quads, hamstrings, glutes, calves', c: 3,
    muscles: ['quads', 'hamstrings', 'glutes', 'calves'], extra: ['adductors', 'abductors', 'abs', 'lowerBack'], rec: ['Back Squat'] },
  upper: { label: 'Upper', title: 'Upper body', focus: 'Chest, back, shoulders, arms', c: 1,
    muscles: ['chest', 'lats', 'upperBack', 'frontDelts', 'sideDelts', 'rearDelts', 'biceps', 'triceps'], extra: ['forearms', 'abs'], rec: ['Barbell Bench Press'] },
  lower: { label: 'Lower', title: 'Lower body', focus: 'Quads, hamstrings, glutes, calves, core', c: 3,
    muscles: ['quads', 'hamstrings', 'glutes', 'calves'], extra: ['adductors', 'abductors', 'abs', 'lowerBack'], rec: ['Back Squat', 'Deadlift'] },
  fullA: { label: 'Full A', title: 'Full body A', focus: 'Squat, bench, row, leg curl', c: 1,
    muscles: ['chest', 'lats', 'upperBack', 'frontDelts', 'sideDelts', 'quads', 'hamstrings', 'glutes', 'biceps', 'triceps'],
    extra: ['forearms', 'calves', 'abs', 'rearDelts', 'adductors', 'abductors', 'lowerBack'], rec: ['Back Squat', 'Barbell Bench Press'] },
  fullB: { label: 'Full B', title: 'Full body B', focus: 'Deadlift, incline press, pulldown, leg press', c: 2,
    muscles: ['chest', 'lats', 'upperBack', 'frontDelts', 'sideDelts', 'quads', 'hamstrings', 'glutes', 'biceps', 'triceps'],
    extra: ['forearms', 'calves', 'abs', 'rearDelts', 'adductors', 'abductors', 'lowerBack'], rec: ['Deadlift'] },
  chestBack: { label: 'Chest/Back', title: 'Chest & back', focus: 'Chest, lats, upper back', c: 1,
    muscles: ['chest', 'lats', 'upperBack'], extra: ['abs', 'lowerBack', 'rearDelts'], rec: ['Barbell Bench Press', 'Deadlift'] },
  shoulderArms: { label: 'Delts/Arms', title: 'Shoulders & arms', focus: 'Delts, biceps, triceps', c: 2,
    muscles: ['frontDelts', 'sideDelts', 'rearDelts', 'biceps', 'triceps'], extra: ['forearms', 'abs', 'upperBack'], rec: ['Overhead Press'] },
  chest: { label: 'Chest', title: 'Chest day', focus: 'Chest', c: 1,
    muscles: ['chest'], extra: ['abs', 'frontDelts', 'triceps'], rec: ['Barbell Bench Press'] },
  back: { label: 'Back', title: 'Back day', focus: 'Lats, upper back, lower back', c: 2,
    muscles: ['lats', 'upperBack'], extra: ['abs', 'lowerBack', 'rearDelts'], rec: ['Deadlift'] },
  shoulders: { label: 'Shoulders', title: 'Shoulder day', focus: 'Front, side and rear delts', c: 4,
    muscles: ['frontDelts', 'sideDelts', 'rearDelts'], extra: ['abs', 'upperBack'], rec: ['Overhead Press'] },
  arms: { label: 'Arms', title: 'Arm day', focus: 'Biceps, triceps', c: 5,
    muscles: ['biceps', 'triceps'], extra: ['forearms', 'abs'], rec: [] },
};

// sessions = the weekly options offered; def = the default. Two sessions of each day a week makes the first the AMRAP test.
const PROGRAMS = {
  ppl: { name: 'Push/Pull/Legs', days: ['push', 'pull', 'legs'], sessions: [3, 6], def: 6,
    about: 'Pushing muscles, pulling muscles, then legs. The classic split, run once or twice a week.' },
  ul: { name: 'Upper/Lower', days: ['upper', 'lower'], sessions: [2, 4], def: 4,
    about: 'Upper body and lower body on alternate days. Simple, with each muscle trained twice a week at four days.' },
  full: { name: 'Full body', days: ['fullA', 'fullB'], sessions: [2, 3], def: 3,
    about: 'Every session trains the whole body, alternating two workouts. Good for three days a week or a busy schedule.' },
  arnold: { name: 'Arnold split', days: ['chestBack', 'shoulderArms', 'legs'], sessions: [3, 6], def: 6,
    about: 'Chest with back, shoulders with arms, then legs. Made famous by Arnold Schwarzenegger and usually run twice a week.' },
  bro: { name: 'Bro split', days: ['chest', 'back', 'shoulders', 'arms', 'legs'], sessions: [5], def: 5,
    about: 'One muscle group a day, five days a week. Lots of work per muscle in each session, each muscle once a week.' },
};

// How often each muscle gets trained per week, at a given number of sessions.
const muscleFreq = (id, n) => (id === 'full' ? n : n / PROGRAMS[id].days.length);

// Starting plan for each program day, by exercise name. Names of a switched-away version resolve to the one in use.
// Checked against the weekly set count: each program's main muscles land near or above 10 sets a week at its
// default days (full body ~9–10 on big muscles in both of its alternating weeks; 1×-a-week splits run lower by design).
const DEFAULT_PLANS = {
  'ppl:push': ['Barbell Bench Press', 'Overhead Press', 'Incline Dumbbell Press', 'Lateral Raise', 'Triceps Pushdown (cable)', 'Pec Deck'],
  'ppl:pull': ['Deadlift', 'Lat Pulldown', 'Seated Cable Row', 'Reverse Fly', 'Barbell Curl'],
  'ppl:legs': ['Back Squat', 'Leg Press', 'Leg Curl', 'Leg Extension', 'Standing Calf Raise', 'Hip Adduction', 'Hip Abduction'],
  'ul:upper': ['Barbell Bench Press', 'Barbell Row', 'Incline Dumbbell Press', 'Lat Pulldown', 'Lateral Raise', 'Barbell Curl', 'Triceps Pushdown (cable)'],
  'ul:lower': ['Back Squat', 'Romanian Deadlift', 'Leg Press', 'Leg Curl', 'Standing Calf Raise', 'Plank'],
  'full:fullA': ['Back Squat', 'Barbell Bench Press', 'Barbell Row', 'Leg Curl', 'Lateral Raise', 'Barbell Curl', 'Standing Calf Raise'],
  'full:fullB': ['Deadlift', 'Incline Dumbbell Press', 'Lat Pulldown', 'Leg Press', 'Overhead Press', 'Triceps Pushdown (cable)', 'Face Pull'],
  'arnold:chestBack': ['Barbell Bench Press', 'Deadlift', 'Incline Dumbbell Press', 'Lat Pulldown', 'Barbell Row', 'Dumbbell Fly'],
  'arnold:shoulderArms': ['Overhead Press', 'Lateral Raise', 'Reverse Fly', 'Barbell Curl', 'Triceps Pushdown (cable)', 'Hammer Curl', 'Overhead Triceps Extension'],
  'arnold:legs': ['Back Squat', 'Romanian Deadlift', 'Leg Press', 'Leg Curl', 'Leg Extension', 'Standing Calf Raise'],
  'bro:chest': ['Barbell Bench Press', 'Incline Dumbbell Press', 'Dips', 'Cable Crossover', 'Pec Deck'],
  'bro:back': ['Deadlift', 'Lat Pulldown', 'Barbell Row', 'Seated Cable Row', 'Straight-Arm Pulldown'],
  'bro:shoulders': ['Overhead Press', 'Lateral Raise', 'Cable Lateral Raise', 'Reverse Fly', 'Face Pull'],
  'bro:arms': ['Barbell Curl', 'Close-Grip Bench Press', 'Hammer Curl', 'Skull Crusher', 'Preacher Curl', 'Triceps Pushdown (cable)'],
  'bro:legs': ['Back Squat', 'Romanian Deadlift', 'Leg Press', 'Leg Curl', 'Leg Extension', 'Standing Calf Raise'],
};

const prog = () => PROGRAMS[state.settings.program] || PROGRAMS.ppl;
const DAYS_NOW = () => prog().days;
const slot = id => SLOTS[id] || { label: id, title: id, focus: '', c: 1, muscles: [], extra: [], rec: [] };
const dayLabel = id => slot(id).label;
const dayColor = id => `var(--d${slot(id).c})`;
const dotCls = id => `dot c${slot(id).c}`;
// Day buttons are tinted with their day's colour (solid when picked), so they need the colour and its text colour.
const dayVars = id => `--dc:var(--d${slot(id).c});--dco:var(--on-d${slot(id).c})`;
const sessionsPerWeek = () => state.settings.sessions || prog().def;
// Every muscle the current program is responsible for, in program order, without repeats.
const programMuscles = () => [...new Set(DAYS_NOW().flatMap(d => slot(d).muscles))];

// Exercise library groups, by an exercise's first main muscle.
const REGIONS = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core', 'Other'];
const REGION_OF = {
  chest: 'Chest', lats: 'Back', upperBack: 'Back', lowerBack: 'Back', frontDelts: 'Shoulders', sideDelts: 'Shoulders',
  rearDelts: 'Shoulders', biceps: 'Arms', forearms: 'Arms', triceps: 'Arms', quads: 'Legs', hamstrings: 'Legs', glutes: 'Legs',
  adductors: 'Legs', abductors: 'Legs', calves: 'Legs', abs: 'Core',
};
const REGION_NAME = { 'Deadlift': 'Back', 'Trap Bar Deadlift': 'Back', 'Wrist Curl': 'Arms' };
const DAY_MS = 864e5;

// [day, name, sets, reps, AMRAP target to move up, increment kg, rest s, kind, in default template, alternative to, progression]
// progression: weight (default), 'reps' for bodyweight moves, 'time' for holds (reps are then seconds).
// kind: 'main' = recommended big lift, 'compound', 'iso'. Rest: 3 min for main lifts, 2–2.5 compounds, 1.5 isolation.
const CATALOGUE = [
  ['push', 'Barbell Bench Press', 3, 8, 12, 2.5, 180, 'main', 1],
  ['push', 'Overhead Press', 3, 8, 12, 2.5, 180, 'compound', 1],
  ['push', 'Incline Dumbbell Press', 3, 10, 15, 2, 150, 'compound', 1],
  ['push', 'Lateral Raise', 3, 12, 20, 1, 90, 'iso', 1],
  ['push', 'Triceps Pushdown (cable)', 3, 12, 18, 2.5, 90, 'iso', 1],
  ['push', 'Overhead Triceps Extension', 3, 12, 18, 2.5, 90, 'iso', 0, 'Triceps Pushdown (cable)'],
  ['push', 'Pec Deck', 3, 12, 18, 5, 90, 'iso', 1],
  ['push', 'Dumbbell Fly', 3, 12, 18, 2, 90, 'iso', 0, 'Pec Deck'],
  ['push', 'Machine Chest Press', 3, 10, 15, 5, 120, 'compound', 0],
  ['push', 'Dips (added weight)', 3, 8, 12, 2.5, 150, 'compound', 0],
  ['push', 'Dumbbell Bench Press', 3, 8, 12, 2, 150, 'compound', 0],
  ['push', 'Incline Barbell Bench Press', 3, 8, 12, 2.5, 150, 'compound', 0],
  ['push', 'Close-Grip Bench Press', 3, 8, 12, 2.5, 150, 'compound', 0],
  ['push', 'Seated Dumbbell Shoulder Press', 3, 10, 15, 2, 150, 'compound', 0],
  ['push', 'Machine Shoulder Press', 3, 10, 15, 5, 120, 'compound', 0],
  ['push', 'Cable Lateral Raise', 3, 12, 20, 1.25, 90, 'iso', 0],
  ['push', 'Cable Crossover', 3, 12, 18, 2.5, 90, 'iso', 0],
  ['push', 'Skull Crusher', 3, 10, 15, 2.5, 90, 'iso', 0],
  ['push', 'Triceps Rope Pushdown', 3, 12, 18, 2.5, 90, 'iso', 0],
  ['push', 'Dips', 3, 8, 12, 0, 120, 'compound', 0, null, 'reps'],
  ['push', 'Push-up', 3, 12, 16, 0, 90, 'compound', 0, null, 'reps'],
  ['pull', 'Deadlift', 3, 5, 8, 5, 180, 'main', 1],
  ['pull', 'Lat Pulldown', 3, 10, 15, 2.5, 120, 'compound', 1],
  ['pull', 'Pull-up (added weight)', 3, 6, 10, 2.5, 150, 'compound', 0, 'Lat Pulldown'],
  ['pull', 'Seated Cable Row', 3, 10, 15, 2.5, 120, 'compound', 1],
  ['pull', 'Reverse Fly', 3, 15, 20, 2.5, 90, 'iso', 1],
  ['pull', 'Barbell Curl', 3, 10, 15, 2.5, 90, 'iso', 1],
  ['pull', 'Preacher Curl', 3, 10, 15, 2.5, 90, 'iso', 0, 'Barbell Curl'],
  ['pull', 'Barbell Row', 3, 8, 12, 2.5, 150, 'compound', 0],
  ['pull', 'Face Pull', 3, 15, 20, 2.5, 90, 'iso', 0],
  ['pull', 'Hammer Curl', 3, 10, 15, 2, 90, 'iso', 0],
  ['pull', 'Trap Bar Deadlift', 3, 5, 8, 5, 180, 'compound', 0, 'Deadlift'],
  ['pull', 'Chin-up (added weight)', 3, 6, 10, 2.5, 150, 'compound', 0],
  ['pull', 'One-Arm Dumbbell Row', 3, 10, 15, 2, 120, 'compound', 0],
  ['pull', 'Chest-Supported Row', 3, 10, 15, 2.5, 120, 'compound', 0],
  ['pull', 'T-Bar Row', 3, 8, 12, 2.5, 150, 'compound', 0],
  ['pull', 'Close-Grip Lat Pulldown', 3, 10, 15, 2.5, 120, 'compound', 0],
  ['pull', 'Straight-Arm Pulldown', 3, 12, 18, 2.5, 90, 'iso', 0],
  ['pull', 'Rear Delt Cable Fly', 3, 15, 20, 1.25, 90, 'iso', 0, 'Reverse Fly'],
  ['pull', 'Dumbbell Shrug', 3, 12, 18, 2, 90, 'iso', 0],
  ['pull', 'Incline Dumbbell Curl', 3, 10, 15, 1, 90, 'iso', 0],
  ['pull', 'Cable Curl', 3, 12, 18, 2.5, 90, 'iso', 0],
  ['pull', 'Dumbbell Curl', 3, 10, 15, 1, 90, 'iso', 0, 'Barbell Curl'],
  ['pull', 'Barbell Shrug', 3, 12, 18, 5, 90, 'iso', 0],
  ['pull', 'Pull-up', 3, 5, 8, 0, 150, 'compound', 0, 'Lat Pulldown', 'reps'],
  ['pull', 'Chin-up', 3, 6, 9, 0, 150, 'compound', 0, null, 'reps'],
  ['pull', 'Assisted Pull-up', 3, 8, 12, 5, 120, 'compound', 0, 'Pull-up', 'assist'],
  ['legs', 'Back Squat', 3, 8, 12, 5, 180, 'main', 1],
  ['legs', 'Leg Press', 3, 10, 15, 10, 150, 'compound', 1],
  ['legs', 'Leg Curl', 3, 12, 16, 5, 90, 'iso', 1],
  ['legs', 'Leg Extension', 3, 12, 16, 5, 90, 'iso', 1],
  ['legs', 'Standing Calf Raise', 3, 12, 20, 5, 90, 'iso', 1],
  ['legs', 'Hip Adduction', 3, 12, 18, 5, 90, 'iso', 1],
  ['legs', 'Hip Abduction', 3, 12, 18, 5, 90, 'iso', 1],
  ['legs', 'Romanian Deadlift', 3, 8, 12, 5, 150, 'compound', 0],
  ['legs', 'Hack Squat', 3, 10, 15, 5, 150, 'compound', 0],
  ['legs', 'Bulgarian Split Squat', 3, 10, 15, 2, 120, 'compound', 0],
  ['legs', 'Front Squat', 3, 6, 10, 2.5, 180, 'compound', 0],
  ['legs', 'Goblet Squat', 3, 10, 15, 2, 120, 'compound', 0],
  ['legs', 'Smith Machine Squat', 3, 8, 12, 5, 150, 'compound', 0],
  ['legs', 'Hip Thrust', 3, 10, 15, 5, 120, 'compound', 0],
  ['legs', 'Walking Lunge', 3, 10, 15, 2, 120, 'compound', 0],
  ['legs', 'Stiff-Leg Deadlift', 3, 8, 12, 5, 150, 'compound', 0],
  ['legs', 'Dumbbell Romanian Deadlift', 3, 10, 15, 2, 120, 'compound', 0, 'Romanian Deadlift'],
  ['legs', 'Plank', 3, 30, 45, 0, 60, 'iso', 0, null, 'time'],
  ['legs', 'Cable Crunch', 3, 12, 18, 2.5, 90, 'iso', 0],
  ['legs', 'Machine Crunch', 3, 12, 18, 5, 90, 'iso', 0, 'Cable Crunch'],
  ['legs', 'Pallof Press', 3, 10, 15, 2.5, 60, 'iso', 0],
  ['legs', 'Hanging Leg Raise', 3, 8, 12, 0, 90, 'iso', 0, null, 'reps'],
  ['legs', 'Hanging Knee Raise', 3, 10, 15, 0, 90, 'iso', 0, 'Hanging Leg Raise', 'reps'],
  ['legs', 'Ab Wheel Rollout', 3, 8, 12, 0, 90, 'iso', 0, null, 'reps'],
  ['legs', 'Decline Sit-up', 3, 10, 15, 0, 90, 'iso', 0, null, 'reps'],
  ['legs', 'Crunch', 3, 15, 25, 0, 60, 'iso', 0, null, 'reps'],
  ['legs', 'Russian Twist', 3, 20, 30, 0, 60, 'iso', 0, null, 'reps'],
  ['legs', 'Side Plank', 3, 20, 40, 0, 60, 'iso', 0, null, 'time'],
  ['push', 'Arnold Press', 3, 10, 15, 2, 120, 'compound', 0],
  ['push', 'Front Raise', 3, 12, 18, 1, 90, 'iso', 0],
  ['pull', 'Upright Row', 3, 10, 15, 2.5, 90, 'compound', 0],
  ['pull', 'Wrist Curl', 3, 15, 20, 1, 60, 'iso', 0],
  ['legs', 'Glute Bridge', 3, 10, 15, 5, 120, 'compound', 0, 'Hip Thrust'],
  ['legs', 'Cable Kickback', 3, 12, 18, 2.5, 60, 'iso', 0],
  ['legs', 'Back Extension', 3, 10, 15, 0, 90, 'compound', 0, null, 'reps'],
  ['legs', 'Seated Leg Curl', 3, 12, 16, 5, 90, 'iso', 0, 'Leg Curl'],
  ['legs', 'Seated Calf Raise', 3, 12, 20, 5, 90, 'iso', 0, 'Standing Calf Raise'],
  ['legs', 'Leg Press Calf Raise', 3, 15, 20, 10, 90, 'iso', 0, 'Standing Calf Raise'],
];

const MUSCLES = {
  chest: 'Chest', frontDelts: 'Front delts', sideDelts: 'Side delts', rearDelts: 'Rear delts', triceps: 'Triceps',
  biceps: 'Biceps', forearms: 'Forearms', lats: 'Lats', upperBack: 'Upper back & traps', lowerBack: 'Lower back', abs: 'Core & abs', quads: 'Quads',
  hamstrings: 'Hamstrings', glutes: 'Glutes', adductors: 'Adductors', abductors: 'Abductors', calves: 'Calves',
};

// Primary muscles count a full set, secondary ones half a set (the usual convention for weekly set counts).
const P = (p, s = []) => ({ p, s });
const PRESS = P(['chest'], ['frontDelts', 'triceps']);
const ROW = P(['upperBack', 'lats'], ['biceps', 'rearDelts']);
const PULLDOWN = P(['lats'], ['biceps', 'upperBack']);
const SQUAT = P(['quads', 'glutes'], ['adductors', 'lowerBack']);
const HINGE = P(['hamstrings', 'glutes'], ['lowerBack']);
const MUSCLE_MAP = {
  'Barbell Bench Press': PRESS, 'Incline Dumbbell Press': PRESS, 'Machine Chest Press': PRESS, 'Dumbbell Bench Press': PRESS,
  'Incline Barbell Bench Press': PRESS, 'Dips (added weight)': P(['chest', 'triceps'], ['frontDelts']),
  'Close-Grip Bench Press': P(['triceps', 'chest'], ['frontDelts']),
  'Overhead Press': P(['frontDelts'], ['sideDelts', 'triceps']), 'Seated Dumbbell Shoulder Press': P(['frontDelts'], ['sideDelts', 'triceps']),
  'Machine Shoulder Press': P(['frontDelts'], ['sideDelts', 'triceps']),
  'Lateral Raise': P(['sideDelts']), 'Cable Lateral Raise': P(['sideDelts']),
  'Triceps Pushdown (cable)': P(['triceps']), 'Overhead Triceps Extension': P(['triceps']), 'Skull Crusher': P(['triceps']), 'Triceps Rope Pushdown': P(['triceps']),
  'Pec Deck': P(['chest']), 'Dumbbell Fly': P(['chest']), 'Cable Crossover': P(['chest']),
  'Deadlift': P(['hamstrings', 'glutes', 'lowerBack'], ['quads', 'upperBack']), 'Trap Bar Deadlift': P(['quads', 'glutes'], ['hamstrings', 'lowerBack', 'upperBack']),
  'Lat Pulldown': PULLDOWN, 'Pull-up (added weight)': PULLDOWN, 'Close-Grip Lat Pulldown': PULLDOWN, 'Chin-up (added weight)': P(['lats', 'biceps'], ['upperBack']),
  'Straight-Arm Pulldown': P(['lats']),
  'Seated Cable Row': ROW, 'One-Arm Dumbbell Row': ROW, 'Chest-Supported Row': ROW, 'T-Bar Row': ROW, 'Barbell Row': P(['upperBack', 'lats'], ['biceps', 'rearDelts', 'lowerBack']),
  'Reverse Fly': P(['rearDelts'], ['upperBack']), 'Rear Delt Cable Fly': P(['rearDelts'], ['upperBack']), 'Face Pull': P(['rearDelts'], ['upperBack']),
  'Dumbbell Shrug': P(['upperBack']), 'Barbell Shrug': P(['upperBack']), 'Dumbbell Curl': P(['biceps']),
  'Dumbbell Romanian Deadlift': HINGE,
  'Dips': P(['chest', 'triceps'], ['frontDelts']), 'Push-up': PRESS, 'Pull-up': PULLDOWN,
  'Chin-up': P(['lats', 'biceps'], ['upperBack']), 'Plank': P(['abs']), 'Assisted Pull-up': PULLDOWN,
  'Barbell Curl': P(['biceps']), 'Preacher Curl': P(['biceps']), 'Hammer Curl': P(['biceps'], ['forearms']), 'Incline Dumbbell Curl': P(['biceps']), 'Cable Curl': P(['biceps']),
  'Back Squat': SQUAT, 'Front Squat': SQUAT, 'Hack Squat': SQUAT, 'Smith Machine Squat': SQUAT, 'Goblet Squat': SQUAT,
  'Leg Press': P(['quads'], ['glutes', 'adductors']), 'Leg Extension': P(['quads']),
  'Bulgarian Split Squat': P(['quads', 'glutes'], ['adductors']), 'Walking Lunge': P(['quads', 'glutes'], ['adductors']),
  'Romanian Deadlift': HINGE, 'Stiff-Leg Deadlift': HINGE, 'Hip Thrust': P(['glutes'], ['hamstrings']),
  'Leg Curl': P(['hamstrings']), 'Seated Leg Curl': P(['hamstrings']),
  'Standing Calf Raise': P(['calves']), 'Seated Calf Raise': P(['calves']), 'Leg Press Calf Raise': P(['calves']),
  'Hip Adduction': P(['adductors']), 'Hip Abduction': P(['abductors']),
  'Arnold Press': P(['frontDelts'], ['sideDelts', 'triceps']), 'Front Raise': P(['frontDelts']),
  'Upright Row': P(['sideDelts', 'upperBack'], ['biceps']), 'Glute Bridge': P(['glutes'], ['hamstrings']),
  'Cable Kickback': P(['glutes']), 'Back Extension': P(['lowerBack'], ['glutes', 'hamstrings']),
  'Wrist Curl': P(['forearms']),
  ...Object.fromEntries(['Cable Crunch', 'Machine Crunch', 'Pallof Press', 'Hanging Leg Raise', 'Hanging Knee Raise', 'Ab Wheel Rollout', 'Decline Sit-up', 'Crunch', 'Russian Twist', 'Side Plank'].map(n => [n, P(['abs'])])),
};

// Exercises done with a pair of dumbbells. They start as weight per dumbbell, the way gym dumbbells are labelled.
const DB_PAIR = new Set(['Arnold Press', 'Front Raise', 'Wrist Curl', 'Incline Dumbbell Press', 'Dumbbell Fly', 'Dumbbell Bench Press', 'Seated Dumbbell Shoulder Press', 'Lateral Raise',
  'Hammer Curl', 'Incline Dumbbell Curl', 'Dumbbell Shrug', 'Bulgarian Split Squat', 'Walking Lunge', 'Dumbbell Curl',
  'Dumbbell Romanian Deadlift']);

// Two versions of one movement, shown as a single exercise with a switch. Only one version is visible at a time
// (the other is `hidden`), and each keeps its own weight and progression because they're different strengths.
// ratio (barbell/dumbbell pairs) = dumbbell load (all dumbbells, kg) ÷ barbell load, used to carry the weight over
// the first time you switch. Dumbbell bench 1RM is about 17% below barbell (Saeterbakken et al. 2011), so presses use
// 0.83; the rest are coaching rules of thumb. The first AMRAP on the new version corrects any error.
const VARIANTS = [
  ['Barbell Bench Press', 'Dumbbell Bench Press', 0.83],
  ['Incline Barbell Bench Press', 'Incline Dumbbell Press', 0.83],
  ['Overhead Press', 'Seated Dumbbell Shoulder Press', 0.83],
  ['Barbell Row', 'One-Arm Dumbbell Row', 0.5],
  ['Barbell Curl', 'Dumbbell Curl', 0.85],
  ['Romanian Deadlift', 'Dumbbell Romanian Deadlift', 0.8],
  ['Barbell Shrug', 'Dumbbell Shrug', 0.9],
  ['Dips', 'Dips (added weight)', null, ['Bodyweight', 'Weighted']],
  ['Pull-up', 'Pull-up (added weight)', null, ['Bodyweight', 'Weighted']],
  ['Chin-up', 'Chin-up (added weight)', null, ['Bodyweight', 'Weighted']],
];

// The first catalogue column (the exercise's original Push/Pull/Legs day) now only feeds `tpl`, the "in the
// default template" flag that decides which version of a pair is shown on a fresh install.
const fromCatalogue = ([, name, sets, reps, target, inc, rest, kind, tpl, alt, pr]) => newExercise({
  name, sets, reps, target, inc, rest, kind, tpl: !!tpl, alt, load: DB_PAIR.has(name) ? 'each' : 'single',
  ...(pr ? { prog: pr, gap: target - reps } : {}),
  ...(pr === 'reps' || pr === 'time' ? { weight: 0 } : {}),
});

// Shows one version of each pair: the one in a plan (`inUse`), else the one trained most recently, else the first listed.
function initVariants(exs, inUse = e => e.inPlan || e.tpl) {
  const lastLog = e => e.log.length ? new Date(e.log[e.log.length - 1].d).getTime() : 0;
  for (const [a, b] of VARIANTS) {
    const ea = exs.find(e => e.name === a), eb = exs.find(e => e.name === b);
    if (!ea || !eb || ea.hidden || eb.hidden) continue;
    const showB = (inUse(eb) && !inUse(ea)) || (!inUse(ea) && !inUse(eb) && lastLog(eb) > lastLog(ea));
    const hide = showB ? ea : eb;
    hide.hidden = true;
    hide.inPlan = false;
  }
  return exs;
}

// The exercise to use for a name: that exercise, or the version of it you've switched to.
function resolveName(name) {
  const e = state.exercises.find(x => x.name === name);
  if (!e) return null;
  return e.hidden ? state.exercises.find(x => x.name === variantOf(e)?.name && !x.hidden) || null : e;
}

const regionOf = e => REGION_NAME[e.name] || REGION_OF[musclesOf(e.id, e.name)?.p[0]] || e.region || 'Other';

/* ---------- plans ----------
 * state.plans['program:day'] = ordered exercise ids. Plans belong to the program, weights belong to the exercise,
 * so switching programs keeps every weight and gives each program its own plans.
 */
const planKey = (id, p = state.settings.program) => `${p}:${id}`;
function ensurePlans(p = state.settings.program) {
  for (const d of PROGRAMS[p].days) {
    const k = planKey(d, p);
    if (!state.plans[k]) state.plans[k] = [...new Set((DEFAULT_PLANS[k] || []).map(resolveName).filter(Boolean).map(e => e.id))];
  }
}
const planIds = id => state.plans[planKey(id)] || [];
const planList = id => planIds(id).map(byId).filter(e => e && !e.hidden);
const inAnyPlan = e => Object.values(state.plans).some(ids => ids.includes(e.id));
// Every exercise in the current program's plans, without repeats (for setup and weights).
const programExercises = () => [...new Set(DAYS_NOW().flatMap(planList))];
function setPlan(id, ids) { state.plans[planKey(id)] = [...new Set(ids)]; }

// Does an exercise suit this day? Its main muscles are ones the day trains, or it's one of the day's big lifts.
function fitsSlot(e, id) {
  const s = slot(id), mm = musclesOf(e.id, e.name);
  if (s.rec.some(n => n === e.name || n === variantOf(e)?.name)) return true;
  return !!mm && mm.p.some(m => s.muscles.includes(m) || s.extra.includes(m));
}
// The day's recommended big lifts, as the versions currently in use.
const recFor = id => slot(id).rec.map(resolveName).filter(Boolean);

// The Zeed mark (a Z with a dot, after the Arabic letter ز), the same shapes as icons/icon.svg. Drawn in currentColor.
const MARK_PATH = 'M324.1 325.4L616.0 325.4L617.9 331.0L620.1 336.4L622.7 341.7L625.5 346.9L628.6 351.9L632.0 356.7L635.6 361.4L639.5 365.8L643.6 370.1L647.9 374.1L652.4 377.9L657.1 381.4L662.0 384.7L667.1 387.7L672.3 390.4L677.7 392.9L683.1 395.0L688.7 396.9L694.4 398.5L700.2 399.7L706.0 400.7L711.8 401.3L717.7 401.7L723.6 401.7L410.8 714.4L681.5 714.4L658.8 809.0L226.9 809.0L249.6 714.4L544.8 425.3L300.1 425.3Z';
const MARK_DOT = [720.9, 291.3, 76.2];
const MARK_BOX = [220, 208, 584, 608]; // x, y, width, height around the mark
const markSvg = (cls = 'mark') => `<svg class="${cls}" viewBox="${MARK_BOX.join(' ')}" aria-hidden="true"><path d="${MARK_PATH}"/><circle cx="${MARK_DOT[0]}" cy="${MARK_DOT[1]}" r="${MARK_DOT[2]}"/></svg>`;

const ICON = {
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
  hold: '<svg viewBox="0 0 24 24"><path d="M6 9h12M6 15h12"/></svg>',
  skip: '<svg viewBox="0 0 24 24"><path d="M7 12h10"/></svg>',
  chev: '<svg class="chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
  mvUp: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  mvDown: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
  flame: '<svg viewBox="0 0 24 24"><path d="M12 3c1 3.5 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2 .8-3.3 2-4.5.3 1.6 1 2.4 2 3 .2-3-.5-6 1-9z"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  trophy: '<svg viewBox="0 0 24 24"><path d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H5v1a3 3 0 0 0 3 3M16 6h3v1a3 3 0 0 1-3 3M12 13v4M8 20h8"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
};

/* ---------- helpers ---------- */

const $ = (s, r = document) => r.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const r2 = n => Math.round(n * 100) / 100;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => (Math.round(n * 100) / 100).toLocaleString(undefined, { maximumFractionDigits: 2 });
const kg = n => `${fmt(r1(inUnits(n || 0)))} ${units()}`; // takes kilograms

/* ---------- units and dumbbell loads ----------
 * Each exercise stores weights in its own unit ('kg', or 'lb' for machines labelled in pounds) so progression
 * steps land exactly on what the machine has. Totals across exercises (volume, bodyweight ratios) convert to kg.
 * load: 'single' (barbell, machine, one dumbbell), 'each' (pair, weight per dumbbell) or 'total' (pair, both added up).
 * The increment is per dumbbell, so logging totals doubles the jump.
 */
const LB = 0.45359237;
const unitOf = x => (x?.unit === 'lb' ? 'lb' : 'kg');
const loadOf = x => x?.load || 'single';
const stepOf = e => (loadOf(e) === 'total' ? e.inc * 2 : e.inc);
const toKg = (x, w) => (unitOf(x) === 'lb' ? w * LB : w);
// Total load moved, for volume. Assisted moves count bodyweight minus the help, when bodyweight is logged.
// Weights and reps can't go below zero; a minus sign typed into a number box would otherwise be saved as is.
const nonNeg = v => Math.max(0, Number(v) || 0);
const loadKg = (x, w) => (isAssist(x)
  ? Math.max(0, (state.body?.length ? state.body[state.body.length - 1].w : 0) - toKg(x, w))
  : toKg(x, w) * (loadOf(x) === 'each' ? 2 : 1));
const unitLabel = x => `${unitOf(x)}${isAssist(x) ? ' assist' : loadOf(x) === 'each' ? ' each' : loadOf(x) === 'total' ? ' total' : ''}`;
// A weight far above or below the last one is usually a typo (100 for 10, or the wrong unit), so the app asks first.
// With nothing to compare against, it asks when the load is beyond what almost anyone lifts.
function jumpWarning(x, before, after) {
  if (!(after > 0) || isBW(x)) return null;
  const step = stepOf(x) || 2.5, u = unitLabel(x);
  if (before > 0) {
    if (after > before * 1.5 && after - before >= 3 * step) return `${fmt(after)} ${u} is a big jump from ${fmt(before)} ${u}. Is that right?`;
    if (after < before * 0.5 && before - after >= 3 * step) return `${fmt(after)} ${u} is less than half of ${fmt(before)} ${u}. Is that right?`;
    return null;
  }
  if (isAssist(x)) return null;
  const bw = latestBW(), kg = loadKg(x, after);
  return kg > (bw ? bw * 3 : 300) ? `${fmt(after)} ${u} is heavier than almost anyone lifts. Is that right?` : null;
}
const signed = (x, d) => (d >= 0 ? `+${wt(x, d)}` : `−${wt(x, -d)}`);

/* ---------- bodyweight progression ----------
 * Bodyweight moves progress by reps (holds like the plank by seconds) instead of weight. The "level" is the reps
 * (or seconds) per set; the AMRAP target sits `gap` above it.
 */
const progOf = x => x?.prog || 'weight';
const isBW = x => progOf(x) === 'reps' || progOf(x) === 'time';
// Assisted moves (machine or band): the weight is the help you get, so progress means lowering it.
const isAssist = x => progOf(x) === 'assist';
const levelOf = ex => (isBW(ex) ? ex.reps : ex.weight);
const gapOf = ex => ex.gap ?? Math.max(1, (ex.target - ex.reps) || 4);
const repUnit = x => (progOf(x) === 'time' ? 's' : 'reps');
const rx = e => `${e.sets} × ${e.reps}${progOf(e) === 'time' ? ' s' : ''}`;
const wt = (x, w) => (isBW(x) ? `${fmt(w || 0)} ${repUnit(x)}` : `${fmt(w || 0)} ${unitLabel(x)}`);
// Unit info for a logged entry: the exercise's current settings, falling back to what the entry recorded.
const unitSrc = en => byId(en.exId) || en;

function setLevel(ex, v, why, date = new Date()) {
  if (isBW(ex)) { ex.reps = v; ex.target = v + gapOf(ex); } else ex.weight = v;
  ex.log.push({ d: date.toISOString(), w: v, why });
}

// The other version of an exercise (barbell ↔ dumbbell, bodyweight ↔ weighted), if it has one.
function variantOf(ex) {
  for (const [a, b, ratio, labels = ['Barbell', 'Dumbbells']] of VARIANTS) {
    if (ex?.name === a) return { name: b, toDb: true, ratio, labels, side: 0 };
    if (ex?.name === b) return { name: a, toDb: false, ratio, labels, side: 1 };
  }
  return null;
}

// Starting point on the other version: its own level if you've trained it before; otherwise your current weight
// carried over through the ratio (rounded down to that exercise's step), or the default reps / no added weight
// when switching between bodyweight and weighted.
function variantWeight(from, w, to, v) {
  if (to && to.log.length && levelOf(to) != null) return { w: levelOf(to), estimated: false };
  if (to && isBW(to)) return { w: to.reps, estimated: true };
  if (v.ratio == null) return { w: 0, estimated: true };
  const target = to || { unit: unitOf(from), load: DB_PAIR.has(v.name) ? 'each' : 'single', inc: 2.5 };
  const kgTotal = loadKg(from, w) * (v.toDb ? v.ratio : 1 / v.ratio);
  const raw = (unitOf(target) === 'lb' ? kgTotal / LB : kgTotal) / (loadOf(target) === 'each' ? 2 : 1);
  const step = stepOf(target) || 0.5;
  return { w: Math.max(0, r2(Math.floor(raw / step + 1e-9) * step)), estimated: true };
}

// Switches an exercise to its other version: that one takes its place in every plan (same spot) and gets a starting
// level if it's new. `w` is the weight being used now, which may differ from the saved one mid-workout.
function switchVariant(ex, w = levelOf(ex)) {
  const v = variantOf(ex);
  let to = state.exercises.find(e => e.name === v.name);
  if (!to) {
    to = fromCatalogue(CATALOGUE.find(c => c[1] === v.name));
    state.exercises.push(to);
  }
  const t = variantWeight(ex, w, to, v);
  if (t.estimated) {
    to.log = [];
    setLevel(to, t.w, 'start');
  }
  to.hidden = false;
  ex.hidden = true;
  for (const k of Object.keys(state.plans)) {
    state.plans[k] = [...new Set(state.plans[k].map(id => (id === ex.id ? to.id : id)))];
  }
  return { to, ...t };
}

function variantToggle(ex, ctx, i) {
  const v = variantOf(ex);
  if (!v) return '';
  return `<span class="eq-seg" role="group" aria-label="Version">${v.labels.map((l, k) => k === v.side
    ? `<button class="on" aria-pressed="true">${l}</button>`
    : `<button data-action="variant" data-id="${ex.id}" data-ctx="${ctx}"${i != null ? ` data-e="${i}"` : ''}>${l}</button>`).join('')}</span>`;
}

// Changes the unit (kg ↔ lb) or dumbbell load (each ↔ total) of an exercise and converts its whole history to match.
function convertExercise(ex, { unit = unitOf(ex), load = loadOf(ex) }) {
  let f = 1;
  if (unit !== unitOf(ex)) f *= unit === 'lb' ? 1 / LB : LB;
  const pair = l => l === 'each' || l === 'total';
  if (pair(load) && pair(loadOf(ex)) && load !== loadOf(ex)) f *= load === 'total' ? 2 : 0.5;
  const q = unit === 'lb' ? 0.5 : 0.25;
  const c = w => (w == null ? w : Math.round(w * f / q) * q);
  if (unit !== unitOf(ex)) {
    // Remember the step used in each unit so switching back and forth returns to it.
    ex.incs = { ...ex.incs, [unitOf(ex)]: ex.inc };
    const toLb = { 1: 2.5, 1.25: 2.5, 2: 5, 2.5: 5, 5: 10, 10: 20 }, toKgInc = { 2.5: 1.25, 5: 2.5, 10: 5, 20: 10 };
    ex.inc = ex.incs[unit] ?? (unit === 'lb' ? (toLb[ex.inc] || Math.max(2.5, Math.round(ex.inc / LB / 2.5) * 2.5))
      : (toKgInc[ex.inc] || Math.max(0.5, Math.round(ex.inc * LB * 4) / 4)));
  }
  ex.weight = c(ex.weight);
  ex.log.forEach(l => { l.w = c(l.w); });
  ex.unit = unit;
  ex.load = load;
  const fix = en => { if (en.exId === ex.id) { en.weight = c(en.weight); en.unit = unit; en.load = load; en.inc = stepOf(ex); } };
  state.sessions.forEach(s => {
    s.entries.forEach(fix);
    s.outcomes.forEach(o => { if (o.exId === ex.id) { o.from = c(o.from); o.to = c(o.to); } });
  });
  state.active?.entries.forEach(fix);
}
// Switches everything to kg or lb: each exercise and its history and goal, with working weights rounded to something
// you can load. Bodyweight moves only change their label, since what they store is reps.
function applyUnits(unit) {
  state.settings.units = unit;
  state.exercises.forEach(ex => {
    if (unitOf(ex) === unit) return;
    if (isBW(ex)) { ex.unit = unit; return; }
    const g = state.goals.find(x => x.exId === ex.id), factor = unit === 'lb' ? 1 / LB : LB;
    convertExercise(ex, { unit });
    // Lifts that move in big jumps land on 5 lb or 2.5 kg; lighter ones on the finer 2.5 lb or 1 kg.
    const q = unit === 'lb' ? (ex.inc >= 5 ? 5 : 2.5) : (ex.inc >= 2.5 ? 2.5 : 1), snap = w => (w ? Math.round(w / q) * q : w);
    const raw = ex.weight;
    ex.weight = snap(ex.weight);
    // Wherever the current weight appears in history, round it the same way, so your last test still counts.
    const same = v => (v === raw ? ex.weight : v);
    ex.log.forEach(l => { l.w = same(l.w); });
    state.sessions.forEach(s => {
      s.entries.forEach(en => { if (en.exId === ex.id) en.weight = same(en.weight); });
      s.outcomes.forEach(o => { if (o.exId === ex.id) { o.from = same(o.from); o.to = same(o.to); } });
    });
    state.active?.entries.forEach(en => { if (en.exId === ex.id) en.weight = same(en.weight); });
    if (g) { g.start = snap(g.start * factor); g.target = snap(g.target * factor); }
  });
  save();
}
const dShort = d => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const dLong = d => new Date(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const byId = id => state.exercises.find(e => e.id === id);
const epley = (w, reps) => w * (1 + reps / 30);

/* ---------- progression ----------
 * Rep-scaled (default), modelled on APRE (Mann et al. 2010): the AMRAP result sets next session's load.
 *   reps >= target       → up. New weight is the one Epley predicts you'd hit for the middle of the
 *                          reps..target range, rounded down to the increment, at least one increment.
 *   reps..target-1       → hold (counts towards the stall deload).
 *   fewer than reps      → too heavy. Drop to the weight Epley predicts for the prescribed reps.
 * Rep-max equations lose accuracy at high reps (Reynolds et al. 2006), so reps past the cap aren't counted;
 * the next test corrects any remaining gap.
 */
const EST_REP_CAP = 15;
const repCap = en => Math.max(EST_REP_CAP, en.target + 3);
const weightFor = (w, reps, n, cap) => w * (1 + Math.min(reps, cap) / 30) / (1 + n / 30);

// Assisted moves run the same rule on the load you actually lift (bodyweight minus assistance), then turn the
// result back into assistance. Without a logged bodyweight it assumes 75 kg; only the size of each step depends on it.
function assistProgression(en, reps) {
  const bw = (state.body.length ? state.body[state.body.length - 1].w : 75) / (unitOf(en) === 'lb' ? LB : 1);
  const step = en.inc || 0.5, eff = Math.max(step, bw - en.weight);
  const r = progression({ ...en, prog: 'weight', weight: eff }, reps);
  const to = Math.min(bw, Math.max(0, r2(Math.round((bw - r.to) / step) * step)));
  if (r.status === 'up') return { status: 'up', to: Math.max(0, Math.min(to, r2(en.weight - step))) };
  if (r.status === 'down') return { status: 'down', to: Math.max(to, r2(en.weight + step)) };
  return { status: 'hold', to: en.weight };
}

function progression(en, reps) {
  if (isAssist(en)) return assistProgression(en, reps);
  const w = en.weight, step = en.inc || 0.5;
  const scaled = state.settings.progression !== 'fixed';
  if (reps >= en.target) {
    if (!scaled) return { status: 'up', to: r2(w + step) };
    const goal = Math.round((en.reps + en.target) / 2);
    const jump = Math.floor((weightFor(w, reps, goal, repCap(en)) - w) / step + 1e-9) * step;
    return { status: 'up', to: r2(w + Math.max(step, jump)) };
  }
  if (scaled && reps < en.reps) {
    const drop = Math.round((w - weightFor(w, reps, en.reps, repCap(en))) / step) * step;
    return { status: 'down', to: r2(Math.max(0, w - Math.max(step, drop))) };
  }
  return { status: 'hold', to: w };
}

/* Bodyweight: hit the target and next session's reps per set become about 75% of what you managed (at least +1),
 * which keeps working sets 2–3 reps short of failure, the effort range RIR-based training recommends (Helms et al. 2016).
 * Fall below the prescribed reps and it drops to about 85% of what you got. Holds work the same in 5 s steps.
 */
function repProgression(en, r) {
  const q = progOf(en) === 'time' ? 5 : 1;
  const round = v => Math.max(q, Math.round(v / q) * q);
  if (r >= en.target) return { status: 'up', to: Math.max(en.reps + q, round(r * 0.75)) };
  if (r < en.reps) return { status: 'down', to: Math.max(q, Math.min(en.reps - q, round(r * 0.85))) };
  return { status: 'hold', to: en.reps };
}

const progressFor = (en, r) => (isBW(en) ? repProgression(en, r) : progression(en, r));

// Rep counts at or above target grouped by the result they lead to, e.g. 12–13 → 62.5, 14 → 65, 15+ → 67.5.
function ladder(en) {
  const out = [];
  const q = progOf(en) === 'time' ? 5 : 1, top = isBW(en) ? en.target + 5 * q : repCap(en);
  for (let r = en.target; r <= top; r += q) {
    const to = progressFor(en, r).to, last = out[out.length - 1];
    if (last && last.to === to) last.hi = r; else out.push({ lo: r, hi: r, to });
  }
  // Bodyweight ladders are short and evenly stepped, so show them whole; weight ladders keep the first three and the top.
  const trimmed = out.length > 4 && !isBW(en) ? [...out.slice(0, 3), out[out.length - 1]] : out;
  return trimmed.map((s, i) => `${i === trimmed.length - 1 ? `${s.lo}+` : s.lo === s.hi ? s.lo : `${s.lo}–${s.hi}`} → <b>${fmt(s.to)}</b>`).join(' · ');
}

function weekStart(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

function relDays(d) {
  const a = new Date(); a.setHours(0, 0, 0, 0);
  const b = new Date(d); b.setHours(0, 0, 0, 0);
  const n = Math.round((a - b) / DAY_MS);
  return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : `${n} days ago`;
}

function sessionVolume(s) {
  return Math.round(s.entries.reduce((t, en) => t + en.sets.reduce((u, st) => u + (st.done ? nonNeg(st.reps) * Math.max(0, loadKg(unitSrc(en), en.weight)) : 0), 0), 0));
}

const musclesOf = (exId, name) => byId(exId)?.muscles || MUSCLE_MAP[byId(exId)?.name || name] || null;

// The most recent logged entry for an exercise, optionally only from sessions before `before`.
function lastEntry(exId, before = Infinity) {
  for (let i = state.sessions.length - 1; i >= 0; i--) {
    const s = state.sessions[i];
    if (new Date(s.date).getTime() >= before) continue;
    const en = s.entries.find(x => x.exId === exId && x.sets.some(st => st.done));
    if (en) return { date: s.date, en };
  }
  return null;
}

// Best estimated max, heaviest weight and most reps at each weight, from the given sessions.
function bestsFor(exId, sessions) {
  const b = { e1rm: 0, heavy: 0, heavyReps: 0, maxReps: 0, sets: [] };
  for (const s of sessions) {
    for (const en of s.entries) {
      if (en.exId !== exId) continue;
      for (const st of en.sets) {
        if (!st.done || !(st.reps > 0)) continue;
        if (st.reps <= 20) b.e1rm = Math.max(b.e1rm, epley(en.weight, st.reps));
        if (en.weight > b.heavy || (en.weight === b.heavy && st.reps > b.heavyReps)) { b.heavy = en.weight; b.heavyReps = st.reps; }
        b.maxReps = Math.max(b.maxReps, st.reps);
        b.sets.push({ w: en.weight, reps: st.reps, d: s.date });
      }
    }
  }
  return b;
}

// Records set in a session, compared with everything logged before it. A first-ever session sets the baseline, not a record.
function findPRs(session, earlier) {
  const prs = [];
  for (const en of session.entries) {
    const before = bestsFor(en.exId, earlier);
    if (!before.sets.length) continue;
    const now = bestsFor(en.exId, [session]);
    if (!now.sets.length) continue;
    if (isBW(unitSrc(en))) {
      if (now.maxReps > before.maxReps) {
        prs.push({ exId: en.exId, name: en.name, text: progOf(unitSrc(en)) === 'time' ? `longest hold: ${now.maxReps} s` : `most reps in a set: ${now.maxReps}` });
      }
      continue;
    }
    if (isAssist(unitSrc(en))) {
      const lightest = Math.min(...now.sets.map(x => x.w)), prevLight = Math.min(...before.sets.map(x => x.w));
      if (lightest < prevLight) prs.push({ exId: en.exId, name: en.name, text: `least assistance yet: ${wt(unitSrc(en), lightest)}` });
      continue;
    }
    if (!(en.weight > 0)) continue;
    // Being told to lift a heavier weight isn't a record on its own; a better estimated max or more reps than ever at a weight is.
    const top = now.sets.reduce((a, x) => (epley(x.w, x.reps) > epley(a.w, a.reps) ? x : a));
    const bestReps = Math.max(...now.sets.map(x => x.reps));
    const atWeight = before.sets.filter(x => x.w >= en.weight);
    const prevReps = Math.max(0, ...atWeight.map(x => x.reps));
    let text = '';
    const X = unitSrc(en);
    if (now.e1rm > before.e1rm * 1.005) text = `new best estimated max: ~${wt(X, Math.round(now.e1rm))} (${wt(X, top.w)} × ${top.reps})`;
    else if (atWeight.length && bestReps > prevReps) text = `most reps ever at ${wt(X, en.weight)} or more: ${bestReps}`;
    if (text) prs.push({ exId: en.exId, name: en.name, text });
  }
  return prs;
}

// Sets and sessions per muscle for the week starting `ws`.
function muscleWeek(ws) {
  const from = ws.getTime(), to = from + 7 * DAY_MS;
  const out = Object.fromEntries(Object.keys(MUSCLES).map(m => [m, { sets: 0, sessions: new Set() }]));
  for (const s of state.sessions) {
    const t = new Date(s.date).getTime();
    if (t < from || t >= to) continue;
    for (const en of s.entries) {
      const mm = musclesOf(en.exId, en.name), n = en.sets.filter(x => x.done).length;
      if (!mm || !n) continue;
      mm.p.forEach(m => { out[m].sets += n; out[m].sessions.add(s.id); });
      mm.s.forEach(m => { out[m].sets += n / 2; });
    }
  }
  return out;
}

/* ---------- state ---------- */

function fresh() {
  return {
    v: 10,
    setupDone: false,
    settings: { program: 'ppl', sessions: null, rest: 'auto', deloadAfter: 3, deloadPct: 10, progression: 'scaled', deloadEvery: 6 },
    exercises: initVariants(CATALOGUE.map(fromCatalogue)),
    plans: {},       // 'program:day' → ordered exercise ids
    sessions: [],
    active: null,
    body: [],        // bodyweight log: { d, w }
    deload: null,    // { start, end } while a deload week is running
    lastDeload: null,
    snooze: {},      // prompt → date it may show again
    lastBackup: null,
    goals: [],       // { id, exId, start, target, by, created }
    extras: [],      // cardio and rest days: { id, d, type: 'cardio' | 'rest', kind, mins }
    seenIntro: false,
  };
}

function newExercise(o) {
  return {
    id: uid(), name: 'New exercise', sets: 3, reps: 10, target: 15, inc: 2.5, rest: 120, kind: 'compound',
    weight: null, amrap: true, misses: 0, log: [], ...o,
  };
}

// Brings saved data (or an imported backup) up to the current shape.
function upgrade(s) {
  const d = fresh();
  s = { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) } };
  if ((s.v || 1) < 2) s.exercises = s.exercises.map(e => ({ rest: 120, kind: 'compound', inPlan: true, ...e }));
  if ((s.v || 1) < 3) {
    // New catalogue entries arrive unticked; anything already there (including your edits) is left alone.
    const have = new Set(s.exercises.map(e => e.name.toLowerCase()));
    s.exercises.push(...CATALOGUE.filter(c => !have.has(c[1].toLowerCase())).map(c => ({ ...fromCatalogue(c), inPlan: false })));
    s.v = 3;
  }
  if (s.v < 4) {
    s.exercises.forEach(e => { e.load = e.load || (DB_PAIR.has(e.name) ? 'each' : 'single'); });
    s.v = 4;
  }
  if (s.v < 5) {
    const have = new Set(s.exercises.map(e => e.name.toLowerCase()));
    s.exercises.push(...CATALOGUE.filter(c => !have.has(c[1].toLowerCase())).map(c => ({ ...fromCatalogue(c), inPlan: false })));
    s.v = 5;
  }
  if (s.v < 6) {
    // Bodyweight exercises arrive, and each barbell/dumbbell (or bodyweight/weighted) pair becomes one visible exercise.
    const have = new Set(s.exercises.map(e => e.name.toLowerCase()));
    s.exercises.push(...CATALOGUE.filter(c => !have.has(c[1].toLowerCase())).map(c => ({ ...fromCatalogue(c), inPlan: false })));
    initVariants(s.exercises);
    s.v = 6;
  }
  if (s.v < 7) {
    const have = new Set(s.exercises.map(e => e.name.toLowerCase()));
    s.exercises.push(...CATALOGUE.filter(c => !have.has(c[1].toLowerCase())).map(c => ({ ...fromCatalogue(c), inPlan: false })));
    s.v = 7;
  }
  if (s.v < 8) {
    // Programs arrive. Your Push/Pull/Legs plans (and their order) become the PPL program's plans; exercises stop
    // belonging to a day. Custom exercises keep a library group based on the day they were on.
    s.settings.program = s.settings.program || 'ppl';
    s.settings.sessions ??= (s.settings.perWeek === 1 ? 3 : 6);
    s.plans = s.plans || {};
    if (s.setupDone) {
      for (const d of ['push', 'pull', 'legs']) {
        s.plans[`ppl:${d}`] ??= s.exercises.filter(e => e.day === d && e.inPlan && !e.hidden).map(e => e.id);
      }
    }
    s.exercises.forEach(e => {
      if (!e.region && e.day && !MUSCLE_MAP[e.name] && !e.muscles) e.region = { push: 'Chest', pull: 'Back', legs: 'Legs' }[e.day];
      delete e.inPlan;
      delete e.day;
    });
    delete s.settings.perWeek;
    s.v = 8;
  }
  if (s.v < 9) {
    // Core exercises arrive in the library. Your plans are left as they are.
    const have = new Set(s.exercises.map(e => e.name.toLowerCase()));
    s.exercises.push(...CATALOGUE.filter(c => !have.has(c[1].toLowerCase())).map(c => {
      const { day, inPlan, ...e } = fromCatalogue(c);
      return e;
    }));
    s.v = 9;
  }
  if (s.v < 10) {
    // A few more exercises arrive in the library.
    const have = new Set(s.exercises.map(e => e.name.toLowerCase()));
    s.exercises.push(...CATALOGUE.filter(c => !have.has(c[1].toLowerCase())).map(c => {
      const { day, inPlan, ...e } = fromCatalogue(c);
      return e;
    }));
    s.v = 10;
  }
  if (s.setupDone) s.seenIntro = true; // the walkthrough is for first launch only
  return s;
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return upgrade(JSON.parse(raw));
  } catch (e) { /* fall through to a fresh state */ }
  return fresh();
}

// Fills in any program day that has no plan yet, from the defaults. Runs whenever state is loaded or replaced.
function ready(s) {
  state = s;
  if (!PROGRAMS[state.settings.program]) state.settings.program = 'ppl';
  state.profile = state.profile || {}; // optional age and lifting experience, for goal suggestions
  // Older versions saved a negative weight or rep count if a minus sign was typed; put any such values back to zero.
  const fixEntries = list => (list || []).forEach(en => {
    if (en.weight < 0) en.weight = 0;
    (en.sets || []).forEach(st => { if (st.reps < 0) st.reps = 0; });
  });
  state.sessions.forEach(x => fixEntries(x.entries));
  fixEntries(state.active?.entries);
  state.exercises.forEach(e => { if (e.weight < 0) e.weight = 0; (e.log || []).forEach(l => { if (l.w < 0) l.w = 0; }); });
  ensurePlans();
  return state;
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch (e) { toast('Could not save. Storage may be full or blocked.'); }
}

let state;
ready(load());
const ui = { tab: 'today', day: null, test: null, progDay: null, exId: null };

// <option>s for an exercise <select>, grouped by body region.
function exerciseOptions(list, selectedId) {
  return REGIONS.map(r => {
    const xs = list.filter(e => regionOf(e) === r);
    return xs.length ? `<optgroup label="${r}">${xs.map(e => `<option value="${e.id}" ${e.id === selectedId ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</optgroup>` : '';
  }).join('');
}

function setWeight(ex, w, why, date = new Date()) {
  ex.weight = w;
  ex.log.push({ d: date.toISOString(), w, why });
}

/* ---------- goals ----------
 * Goals are steps, not deadlines. Every lift always has a next step (one increment up), and a bigger target is shown
 * as the ladder of steps to it. state.goals holds { id, exId, start, target, created }.
 */
const goalFor = exId => state.goals.find(g => g.exId === exId);
const stepSize = ex => (isBW(ex) ? (progOf(ex) === 'time' ? 5 : 1) : stepOf(ex) || 2.5);
// The level after this one: one increment heavier (less assistance on assisted moves), or more reps.
const nextLevel = (ex, from = levelOf(ex) || 0) => (isAssist(ex) ? Math.max(0, r2(from - stepSize(ex))) : r2(from + stepSize(ex)));
const reached = (ex, level, target) => (isAssist(ex) ? level <= target : level >= target);
// Every step from just above `from` up to the target.
function rungs(ex, from, target) {
  const out = [];
  let v = from;
  while (!reached(ex, v, target) && out.length < 200) {
    const n = nextLevel(ex, v);
    if (n === v) break;
    v = reached(ex, n, target) ? target : n;
    out.push(v);
  }
  return out;
}
// Your last set from the latest test at the current weight: the reps that count towards the next step.
function repProgress(ex) {
  const bw = isBW(ex), level = levelOf(ex) || 0;
  for (let i = state.sessions.length - 1; i >= 0; i--) {
    const en = state.sessions[i].entries.find(x => x.exId === ex.id);
    if (!en || !en.amrap) continue;
    if ((bw ? en.reps : en.weight) !== level) break;
    const last = en.sets[en.sets.length - 1];
    if (last?.done) return { have: last.reps, need: ex.target };
  }
  return { have: 0, need: ex.target };
}
function repBar(ex) {
  const { have, need } = repProgress(ex), u = repUnit(ex);
  if (!(need > 0)) return '';
  const bar = need <= 20
    ? `<span class="rdots">${Array.from({ length: need }, (_, i) => `<i class="${i < have ? 'on' : ''}"></i>`).join('')}</span>`
    : `<span class="bar"><i style="width:${Math.min(100, have / need * 100)}%"></i></span>`;
  const text = !have ? `Hit ${need} ${u} on your last set on a test day to move up.`
    : have >= need ? 'Target hit.' : `${have} of ${need} ${u} on your last test. ${need - have} more and you move up.`;
  return `${bar}<small>${text}</small>`;
}
// A rough range of how long a level is away, or '' when there isn't enough to go on.
function awayText(ex, level) {
  const p = goalPlan(ex);
  if (p.error) return '';
  const m = monthsToEff(p, p.toEff(level));
  if (m == null || m > 36) return 'a long game';
  if (m < 3) {
    const lo = Math.max(1, Math.round(m * 4.345 * 0.6)), hi = Math.max(lo + 2, Math.round(m * 4.345 * 1.5));
    return `about ${lo}–${hi} weeks`;
  }
  const at = k => new Date(Date.now() + k * MONTH_MS), mon = d => d.toLocaleDateString(undefined, { month: 'short' });
  const a = at(m * 0.85), b = at(m * 1.25);
  return a.getFullYear() === b.getFullYear() ? `${mon(a)}–${mon(b)} ${b.getFullYear()}` : `${mon(a)} ${a.getFullYear()} – ${mon(b)} ${b.getFullYear()}`;
}
// Landmarks worth aiming for above `above`: plate loads and bodyweight multiples on barbell lifts, else round numbers.
function landmarks(ex, above) {
  if (isBW(ex) || isAssist(ex)) return [];
  const lb = unitOf(ex) === 'lb', bw = latestBW(), step = stepSize(ex);
  const out = new Map();
  if (ex.kind === 'main' && loadOf(ex) === 'single') {
    (lb ? [135, 225, 315, 405, 495] : [60, 100, 140, 180, 220]).forEach((v, i) => out.set(v, `${['one', 'two', 'three', 'four', 'five'][i]} plate${i ? 's' : ''} a side`));
    if (bw) {
      [[1, 'your bodyweight'], [1.5, '1.5× bodyweight'], [2, '2× bodyweight']].forEach(([k, label]) => {
        const v = Math.round((lb ? bw / LB : bw) * k / step) * step;
        if (!out.has(v)) out.set(v, label);
      });
    }
  } else {
    const round = lb ? 25 : loadOf(ex) === 'each' ? 5 : 10;
    for (let k = 1; k <= 3; k++) out.set((Math.floor(above / round) + k) * round, '');
  }
  return [...out].filter(([v]) => v > above).sort((a, b) => a[0] - b[0]).slice(0, 3);
}
function goalInfo(g) {
  const ex = byId(g.exId);
  if (!ex) return null;
  const cur = levelOf(ex) ?? 0, steps = rungs(ex, g.start, g.target);
  const done = reached(ex, cur, g.target);
  const cleared = done ? steps.length : steps.filter(v => reached(ex, cur, v)).length;
  return { ex, cur, steps, cleared, done };
}
// The lift on the Today card: the day's lift if it has a goal, else any unfinished goal, else the day's lift.
function focusLift(dayLift) {
  if (dayLift && goalFor(dayLift.id) && !goalInfo(goalFor(dayLift.id)).done) return dayLift;
  const open = state.goals.map(goalInfo).find(i => i && !i.done);
  return open ? open.ex : dayLift;
}
function stepCard(ex) {
  const g = goalFor(ex.id), i = g && goalInfo(g);
  return `<button class="tl col step-tile" data-action="goalSheet" data-id="${ex.id}">
    <small>Next step · ${esc(ex.name)}</small><b>${wt(ex, nextLevel(ex))}</b>${repBar(ex)}
    ${i && !i.done ? `<small class="step-goal">Step ${i.cleared + 1} of ${i.steps.length} to ${wt(ex, g.target)}</small>` : ''}
  </button>`;
}

/* ---------- goal planner ----------
 * Suggests realistic targets and dates, and says how consistent you'd need to be for the goal you pick. What it
 * rests on:
 *  - Training level matters most. Strength rises fastest in the first months and slows as you get stronger, which
 *    is consistent across training studies. No single study gives a monthly rate per level, so PLAN_RATE holds
 *    estimates checked against two anchors: trained men added about 6.5% to their bench in 8 weeks of heavy training
 *    (Schoenfeld et al. 2015), and competitive powerlifters, well past beginner level, added about 10.5–12.8 kg a year
 *    to their bench in competition (Latella et al., 1,896 lifters). The intermediate rate gives roughly +25% a year from
 *    an early-intermediate bench, faster in percentage terms than competitive lifters. Your own progress then counts.
 *    The rate eases off over time (halving over two years) rather than dropping at a level boundary.
 *  - Age: older lifters gain less muscle from the same training (Peterson, Sen & Gordon 2011, 49 studies), so the
 *    rate is scaled down from 40.
 *  - Sex: men and women make similar relative strength gains, women larger in the upper body (Roberts, Nuckols &
 *    Krieger 2020). So sex only decides which strength standards place your level, not the rate.
 *  - Frequency: training a muscle more often gave bigger strength gains, mostly through more weekly volume (Grgic
 *    et al. 2018: effect sizes 0.74, 0.82, 0.93 and 1.08 for 1, 2, 3 and 4+ times a week). FREQ_FACTOR uses those.
 *  - Breaks: strength holds for about three weeks off and then declines (Bosquet et al. 2013 and later reviews), so
 *    every estimate assumes no gap longer than that.
 */
const PLAN_RATE = [0.06, 0.04, 0.025, 0.0125, 0.006]; // monthly gain in working weight, Beginner to Elite
const FREQ_FACTOR = [0.74, 0.74, 0.82, 0.93, 1.08].map(v => v / 0.82); // by times a week each muscle is trained
// Lifting experience, and the level it implies. Most people past three years are intermediate rather than advanced,
// so it sits halfway between; strength standards, when they can be used, place you more precisely.
const EXP_OPTIONS = [['0', 'Under 6 months'], ['1', '6–12 months'], ['2', '1–3 years'], ['3', 'Over 3 years']];
const EXP_LEVEL = [0, 1, 2, 2.5];
// The monthly rate for a level, which may fall between two (2.5 is halfway from Intermediate to Advanced).
const rateFor = lvl => { const i = Math.floor(lvl), f = lvl - i; return PLAN_RATE[i] + f * ((PLAN_RATE[i + 1] ?? PLAN_RATE[i]) - PLAN_RATE[i]); };
const MONTH_MS = 30.44 * DAY_MS;
const dYear = d => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

// Your level, from strength standards if bodyweight, sex and an estimated max are known, else from how long you've lifted.
function trainingLevel(ex) {
  const bw = latestBW(), sex = state.settings.standards, th = sex && STANDARDS[sex][ex.name];
  const best = bestsFor(ex.id, state.sessions).e1rm;
  if (th && bw && best && !isBW(ex)) {
    const ratio = toKg(ex, best) / bw;
    // A level with a fraction: how far you are between this level's line and the next, so the rate eases off
    // smoothly as you get stronger instead of halving the moment you cross a line.
    const i = Math.max(0, th.filter(t => ratio >= t).length - 1);
    const lvl = ratio < th[0] ? 0 : i >= th.length - 1 ? th.length - 1 : i + (ratio - th[i]) / (th[i + 1] - th[i]);
    return { lvl, name: LEVELS[ratio < th[0] ? 0 : i], why: `${ratio.toFixed(2)}× bodyweight on ${sex === 'men' ? "men's" : "women's"} standards` };
  }
  const exp = state.profile.exp;
  if (exp != null) return { lvl: EXP_LEVEL[exp], why: `lifting ${EXP_OPTIONS[exp][1].toLowerCase()}` };
  const first = Math.min(Date.now(), ...state.sessions.map(s => new Date(s.date).getTime()));
  const m = (Date.now() - first) / MONTH_MS;
  return { lvl: m < 6 ? 0 : m < 12 ? 1 : m < 36 ? 2 : 3, why: `${m < 1 ? 'under a month' : `about ${Math.round(m)} months`} of training logged here`, guess: true };
}

const ageFactor = a => (!a || a < 40 ? 1 : a < 50 ? 0.85 : a < 60 ? 0.75 : 0.65);

// Everything needed to project an exercise forward. Assisted moves are projected on the load you actually lift
// (bodyweight minus assistance), so they need a logged bodyweight.
function goalPlan(ex) {
  const bw = latestBW(), assist = isAssist(ex);
  if (assist && !bw) return { error: 'Log your bodyweight on the Profile tab to get suggestions for assisted exercises.' };
  const toEff = v => (assist ? bw - toKg(ex, v) : v), fromEff = v => (assist ? (bw - v) / (unitOf(ex) === 'lb' ? LB : 1) : v);
  const cur = levelOf(ex) || 0;
  if (!(toEff(cur) > 0)) return { error: 'Do a session with this exercise first, so there is a starting point.' };
  const level = trainingLevel(ex), age = state.profile.age;
  const freq = Math.max(1, Math.min(4, Math.round(muscleFreq(state.settings.program, sessionsPerWeek()))));
  const prior = rateFor(level.lvl) * ageFactor(age) * FREQ_FACTOR[freq];
  // Your own pace over the last 16 weeks, once there are about four weeks and three changes to go on. It drives the
  // near term and fades over the following months towards the typical rate. A faster pace than typical counts in full
  // after three months of it; a slower one counts for less, since a stall is often temporary. Capped in case of typos.
  const recent = ex.log.filter(l => Date.now() - new Date(l.d).getTime() < 16 * 7 * DAY_MS);
  let own = null, boost = 0;
  if (recent.length >= 3) {
    const months = (Date.now() - new Date(recent[0].d).getTime()) / MONTH_MS, a = toEff(recent[0].w), b = toEff(cur);
    if (months >= 0.9 && a > 0) {
      own = Math.max(0, Math.min(Math.max(0.06, 2 * prior), Math.pow(b / a, 1 / months) - 1));
      boost = (own - prior) * Math.min(1, months / 3) * (own > prior ? 1 : 0.4);
    }
  }
  const planned = sessionsPerWeek(), firstDone = state.sessions.length ? new Date(state.sessions[0].date).getTime() : Date.now();
  const weeks = Math.min(8, (Date.now() - firstDone) / (7 * DAY_MS));
  const done = state.sessions.filter(s => Date.now() - new Date(s.date).getTime() < weeks * 7 * DAY_MS).length;
  const adherence = weeks >= 2 ? Math.min(1, done / (planned * weeks)) : null;
  return { ex, cur, eff: toEff(cur), toEff, fromEff, boost, own, prior, level, age, freq, planned, adherence, lower: assist };
}

// The monthly rate `m` months from now: the typical rate, easing off as time goes on, plus what your recent pace adds.
const rateAt = (p, m) => Math.max(0, p.prior / (1 + m / 24) + p.boost * Math.exp(-m / 4));
// Projected effective load after `months` of full consistency; the monthly rate tapers as the months go by.
function projectEff(p, months) {
  let w = p.eff;
  for (let m = 0; m < months; m += 0.25) w *= 1 + rateAt(p, m) * 0.25;
  return w;
}
function monthsToEff(p, eff) {
  let w = p.eff, m = 0;
  while (w < eff && m < 120) { w *= 1 + rateAt(p, m) * 0.25; m += 0.25; }
  return w >= eff ? m : null;
}
// A target rounded to what you can load: the nearest step for the exercise (whole reps for bodyweight moves).
function roundTarget(p, v) {
  const step = isBW(p.ex) ? 1 : stepOf(p.ex) || 2.5;
  return Math.round(v / step) * step;
}

const rung = (cls, mark, label, note) => `<li class="${cls}"><i>${mark}</i><span>${label}</span><small>${note}</small></li>`;

// The ladder to a goal: every step when there are few, else the next three, two checkpoints and the target.
function stepsLadder(ex, g) {
  const i = goalInfo(g), n = i.steps.length, next = i.cleared;
  let show = i.steps.map((_, k) => k);
  if (n > 8) {
    const mid = Math.round((next + n - 1) / 2), late = Math.round((mid + n - 1) / 2);
    show = [...new Set([next - 1, next, next + 1, next + 2, mid, late, n - 1])].filter(k => k >= 0 && k < n).sort((a, b) => a - b);
  }
  const dated = new Set([next, n - 1, ...(n > 3 ? [Math.round((next + n - 1) / 2)] : [])]);
  return `<ul class="ladder">${show.map(k => {
    const v = i.steps[k], done = k < i.cleared;
    return rung(done ? 'done' : k === next ? 'now' : '', done ? '✓' : k + 1, wt(ex, v), done ? '' : dated.has(k) ? awayText(ex, v) : '');
  }).join('')}</ul>`;
}

// With no bigger goal: where you started, where you are, the next step and the landmarks above.
function pathLadder(ex) {
  const cur = levelOf(ex) || 0, next = nextLevel(ex), start = ex.log[0]?.w;
  return `<ul class="ladder">
    ${start != null && start !== cur ? rung('done', '✓', wt(ex, start), 'where you started') : ''}
    ${rung('done', '✓', wt(ex, cur), 'you are here')}
    ${rung('now', '', wt(ex, next), 'next')}
    ${landmarks(ex, next).map(([v, label]) => rung('', '', wt(ex, v), label)).join('')}
  </ul>`;
}

// Long-range ranges, kept out of the way, with the optional details that sharpen them.
function estimateHtml(ex, open) {
  const p = goalPlan(ex);
  const rows = p.error ? `<p class="hint">${p.error}</p>` : [[8 / 4.345, 'In 8 weeks'], [6, 'In 6 months'], [12, 'In a year']].map(([m, label]) => {
    const gain = projectEff(p, m) - p.eff;
    const [a, b] = [0.75, 1.3].map(k => Math.max(0, roundTarget(p, p.fromEff(p.eff + gain * k))));
    return `<div class="row between est"><span>${label}</span><b>${a === b ? wt(ex, a) : `${fmt(Math.min(a, b))}–${wt(ex, Math.max(a, b))}`}</b></div>`;
  }).join('');
  return `<details class="gmore" id="gEst" ${open ? 'open' : ''}><summary>Long-range estimate</summary>
    ${rows}
    <p class="hint small">A rough range if you keep training, based on your level, age, how often you train and your recent progress. People often beat it.</p>
    <div class="form">
      <label class="field">Age<input type="number" inputmode="numeric" min="13" max="99" value="${state.profile.age ?? ''}" placeholder="optional" data-bind="profAge"></label>
      <label class="field">Lifting for<select data-bind="profExp"><option value="">Not set</option>${EXP_OPTIONS.map(([v, l]) => `<option value="${v}" ${String(state.profile.exp ?? '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field full">Strength standards<select data-bind="profSex"><option value="">Not set</option><option value="men" ${state.settings.standards === 'men' ? 'selected' : ''}>Men's</option><option value="women" ${state.settings.standards === 'women' ? 'selected' : ''}>Women's</option></select></label>
    </div>
  </details>`;
}

function goalSheetHtml(exId, estimateOpen) {
  const list = state.exercises.filter(e => e.log.length && !e.hidden);
  const ex = byId(exId) || list.find(e => e.kind === 'main') || list[0];
  if (!ex) return '<h2>Your next step</h2><p class="empty">Set a starting weight for an exercise first.</p>';
  const g = goalFor(ex.id), i = g && goalInfo(g), open = i && !i.done;
  const cur = levelOf(ex) || 0, start = ex.log[0]?.w ?? cur, gain = r2(isAssist(ex) ? start - cur : cur - start);
  const best = !isBW(ex) && !isAssist(ex) ? bestsFor(ex.id, state.sessions).e1rm : 0;
  const away = awayText(ex, nextLevel(ex));
  const sessionsNeeded = Math.max(1, Math.round(sessionsPerWeek() * 0.7));
  const picks = landmarks(ex, nextLevel(ex));
  const toGo = open ? i.steps.length - i.cleared : 0;
  return `
  <h2>${open ? `Goal: ${wt(ex, g.target)}` : esc(ex.name)}</h2>
  <div class="form"><label class="field full">Exercise<select id="gEx" data-bind="goalEx">${exerciseOptions(list, ex.id)}</select></label></div>
  <div class="since">
    <div><b>${gain > 0 ? `${isAssist(ex) ? '−' : '+'}${fmt(gain)} ${isBW(ex) ? repUnit(ex) : unitOf(ex)}` : wt(ex, cur)}</b><small>${gain > 0 ? 'since you started' : 'where you are'}</small></div>
    ${best ? `<div><b>${wt(ex, Math.round(best))}</b><small>estimated max</small></div>` : ''}
  </div>
  <div class="next-step"><small>Next step</small><b>${wt(ex, nextLevel(ex))}</b>${repBar(ex)}${away && away !== 'a long game' ? `<small>At your pace, ${away.startsWith('about') ? `${away} away` : `around ${away}`}.</small>` : ''}</div>
  ${i && i.done ? `<p class="streak-note">You reached your goal of <b>${wt(ex, g.target)}</b>. Pick the next one below.</p>` : ''}
  <h3>${open ? `${toGo} step${toGo === 1 ? '' : 's'} to go` : 'Your path'}</h3>
  ${open ? stepsLadder(ex, g) : pathLadder(ex)}
  ${open ? `<p class="hint">One step at a time. Dates are rough and update as you train. About ${sessionsNeeded} or more sessions a week keeps you moving.</p>` : ''}
  <details class="gmore"><summary>${g ? 'Change your goal' : 'Aim for a bigger target'}</summary>
    ${picks.length ? `<div class="picks">${picks.map(([v]) => `<button class="btn small" data-action="goalPick" data-t="${v}">${wt(ex, v)}</button>`).join('')}</div>` : ''}
    <div class="form"><label class="field full">Target (${isBW(ex) ? `${repUnit(ex)} per set` : unitLabel(ex)})<input id="gTarget" type="number" inputmode="decimal" step="0.5" min="0" value="${open ? g.target : ''}" placeholder="now ${fmt(cur)}"></label></div>
    <button class="btn primary block" data-action="saveGoal">Show me the steps</button>
    ${g ? `<button class="btn ghost block small danger-text" data-action="removeGoal" data-id="${g.id}">Remove goal</button>` : ''}
  </details>
  ${estimateHtml(ex, estimateOpen)}`;
}

// After a workout: the lifts you're following (a goal, or a main lift) that just climbed a step.
function stepsClearedHtml(s) {
  const ups = s.outcomes.filter(o => o.status === 'up' && byId(o.exId) && (goalFor(o.exId) || byId(o.exId).kind === 'main')).slice(0, 3);
  return ups.map(o => {
    const ex = byId(o.exId), g = goalFor(o.exId), i = g && goalInfo(g);
    const art = isBW(ex) || isAssist(ex) ? '' : badgeSvg({ id: `step-${o.exId}`, tier: i?.done ? 'gold' : 'silver', shape: 'plate', num: o.to, unit: unitOf(ex).toUpperCase(), earned: true }, 84);
    const where = i ? (i.done ? 'Goal reached!' : `Step ${i.cleared} of ${i.steps.length} towards ${wt(ex, g.target)}.`) : '';
    return `<div class="step-done">${art}<div><b>${wt(ex, o.to)} unlocked</b><small>${esc(o.name)}. ${where}</small>
      <small>Next step: <strong>${wt(ex, nextLevel(ex, o.to))}</strong></small></div></div>`;
  }).join('');
}

/* ---------- cardio and rest days ---------- */
const CARDIO = ['Run', 'Walk', 'Cycle', 'Swim', 'Row', 'Stairs', 'Sport', 'Other'];
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
function extrasThisWeek() {
  const ws = weekStart(new Date()).getTime();
  return state.extras.filter(x => new Date(x.d).getTime() >= ws);
}

function cardioSheetHtml() {
  return `
  <h2>Log cardio</h2>
  <div class="form">
    <label class="field">Type<select id="cKind">${CARDIO.map(k => `<option>${k}</option>`).join('')}</select></label>
    <label class="field">Minutes<input id="cMins" type="number" inputmode="numeric" min="1" placeholder="30"></label>
    <label class="field full">Day<input id="cDay" type="date" value="${new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)}"></label>
  </div>
  <button class="btn primary block" data-action="saveCardio">Save</button>`;
}

function daySheetHtml(t) {
  const ss = state.sessions.filter(s => sameDay(s.date, t)), xs = state.extras.filter(x => sameDay(x.d, t));
  return `
  <h2>${dLong(t)}</h2>
  ${ss.map(s => `<button class="hist" style="margin-top:10px;background:var(--surface-2);box-shadow:none" data-action="openSession" data-id="${s.id}">
    <span class="${dotCls(s.day)}"></span><div><b>${dayLabel(s.day)}</b><small>${kg(sessionVolume(s))} lifted</small></div>${ICON.chev}</button>`).join('')}
  <div class="detail">${xs.map(x => `<div class="line"><div><b>${x.type === 'rest' ? 'Rest day' : esc(x.kind)}</b>${x.mins ? `<small>${x.mins} min</small>` : ''}</div>
    <button class="btn small" data-action="removeExtra" data-id="${x.id}">Remove</button></div>`).join('')}</div>`;
}

/* ---------- program logic ---------- */

// The day after your most recent session of this program, in rotation; the first day if you haven't done one yet.
function nextDay() {
  const days = DAYS_NOW();
  for (let i = state.sessions.length - 1; i >= 0; i--) {
    const k = days.indexOf(state.sessions[i].day);
    if (k >= 0) return days[(k + 1) % days.length];
  }
  return days[0];
}

function sessionsThisWeek() {
  const ws = weekStart(new Date()).getTime();
  return state.sessions.filter(s => new Date(s.date).getTime() >= ws);
}

// The first time a day comes up in a week is its AMRAP test; a repeat that week is a volume day. Programs that run
// each day once a week therefore test every session.
function testDue(day) {
  return !sessionsThisWeek().some(s => s.day === day && s.test);
}

// Days still to come this week after the one you're about to do, in rotation order (for the weekly set check).
function upcomingDays(day) {
  const days = DAYS_NOW(), left = Math.max(0, sessionsPerWeek() - sessionsThisWeek().length - 1);
  const k = Math.max(0, days.indexOf(day));
  return Array.from({ length: left }, (_, i) => days[(k + 1 + i) % days.length]);
}

const restFor = e => state.settings.rest === 'auto' ? (e.rest || 120) : Number(state.settings.rest) || 0;
const inPlan = day => planList(day);

// Rough session length in minutes: warm-up, ~3 s a rep plus set-up per set, and the rest after every set.
function estimateRaw(exs, test = true) {
  return exs.reduce((t, e) => {
    const warm = e.kind === 'main' ? 300 : e.kind === 'compound' ? 120 : 30;
    const perRep = progOf(e) === 'time' ? 1 : 3; // holds are already in seconds
    const work = e.sets * (20 + e.reps * perRep) + (test && e.amrap ? (e.target - e.reps) * perRep : 0);
    return t + warm + work + e.sets * (restFor(e) || 60);
  }, 0) / 60;
}

// How long your recent sessions actually took against their estimate (median of the last 6), so the estimate learns your pace.
function paceFactor() {
  const r = state.sessions.filter(s => s.est > 0 && s.start).slice(-6)
    .map(s => (new Date(s.date) - s.start) / 60000 / s.est).filter(x => x > 0.3 && x < 3).sort((a, b) => a - b);
  return r.length < 2 ? 1 : Math.min(1.5, Math.max(0.7, r[Math.floor(r.length / 2)]));
}

const estimateMin = (exs, test) => Math.max(5, Math.round(estimateRaw(exs, test) * paceFactor() / 5) * 5);

/* ---------- deload weeks ----------
 * Coaches typically programme a lighter week of 5–7 days every 4–6 weeks, mostly by cutting volume and effort
 * (Bell et al. 2022). During one, sessions keep the same weights with half the sets and no AMRAP test.
 */
function inDeload() {
  if (state.deload && Date.now() >= state.deload.end) {
    state.lastDeload = state.deload.end;
    state.deload = null;
    save();
  }
  return !!state.deload;
}

function deloadDue() {
  const every = state.settings.deloadEvery;
  if (!every || inDeload() || !state.sessions.length) return false;
  if (state.snooze.deload && Date.now() < state.snooze.deload) return false;
  const since = Math.max(state.lastDeload || 0, new Date(state.sessions[0].date).getTime());
  return Date.now() - since >= every * 7 * DAY_MS;
}

function backupDue() {
  if (!state.sessions.length) return false;
  if (state.snooze.backup && Date.now() < state.snooze.backup) return false;
  const since = state.lastBackup || new Date(state.sessions[0].date).getTime();
  return Date.now() - since >= 30 * DAY_MS;
}

function makeEntry(e, test) {
  const amrap = test && e.amrap;
  const sets = inDeload() ? Math.max(1, Math.ceil(e.sets / 2)) : e.sets;
  return {
    exId: e.id, name: e.name, weight: Number(e.weight) || 0, reps: e.reps, target: e.target, inc: stepOf(e), amrap, rest: e.rest, kind: e.kind,
    unit: unitOf(e), load: loadOf(e), prog: progOf(e),
    sets: Array.from({ length: sets }, (_, i) => ({ reps: amrap && i === sets - 1 ? '' : e.reps, done: false })),
  };
}

function startWorkout(day, test, ids) {
  if (inDeload()) test = false;
  const exs = [...new Set(ids)].map(byId).filter(Boolean); // keeps the order given
  state.active = {
    id: uid(), day, program: state.settings.program, test, start: Date.now(), est: estimateRaw(exs, test) * (inDeload() ? 0.6 : 1),
    entries: exs.map(e => makeEntry(e, test)),
  };
  save();
  window.scrollTo(0, 0);
  render();
}

function finishWorkout() {
  const a = state.active;
  if (!a.entries.some(en => en.sets.some(s => s.done))) {
    if (confirm('No sets are ticked off. Discard this workout?')) discardWorkout();
    return;
  }
  if (hold.iv) stopHold(true);
  snapshot(); // lets the summary offer "Undo finish", which also rolls back the weight changes
  const now = new Date();
  const { deloadAfter, deloadPct } = state.settings;
  const outcomes = [];

  for (const en of a.entries) {
    const ex = byId(en.exId);
    if (!ex || !en.amrap) continue;
    const last = en.sets[en.sets.length - 1];
    const reps = parseInt(last.reps, 10);
    const bw = isBW(en);
    const base = { exId: en.exId, name: en.name, from: bw ? en.reps : en.weight, target: en.target, prescribed: en.reps };
    if (!last.done || isNaN(reps)) {
      outcomes.push({ ...base, status: 'skipped', to: levelOf(ex) });
      continue;
    }
    const next = progressFor(en, reps);
    if (next.status !== 'hold') {
      setLevel(ex, next.to, next.status, now);
      ex.misses = 0;
      outcomes.push({ ...base, status: next.status, reps, to: next.to });
    } else {
      ex.misses = (ex.misses || 0) + 1;
      if (deloadAfter > 0 && ex.misses >= deloadAfter) {
        const q = bw ? (progOf(en) === 'time' ? 5 : 1) : (stepOf(ex) || 0.5);
        // Assisted moves deload by adding help rather than removing weight.
        const to = isAssist(en)
          ? r2(Math.ceil(base.from * (1 + deloadPct / 100) / q - 1e-9) * q) || q
          : Math.max(bw ? q : 0, r2(Math.floor(base.from * (1 - deloadPct / 100) / q + 1e-9) * q));
        setLevel(ex, to, 'deload', now);
        outcomes.push({ ...base, status: 'deload', reps, to, misses: ex.misses });
        ex.misses = 0;
      } else {
        // Keep the weight actually used, in case it was changed mid-session.
        if (!bw && en.weight !== ex.weight) setWeight(ex, en.weight, 'edit', now);
        outcomes.push({ ...base, status: 'hold', reps, to: base.from, misses: ex.misses });
      }
    }
  }

  const session = {
    id: a.id, date: now.toISOString(), start: a.start, est: a.est, day: a.day, program: a.program || state.settings.program, test: a.test,
    ...(a.energy ? { energy: a.energy } : {}), ...(a.note ? { note: a.note } : {}),
    entries: a.entries.map(en => ({
      exId: en.exId, name: en.name, weight: en.weight, reps: en.reps, target: en.target, inc: en.inc, amrap: en.amrap, unit: en.unit, load: en.load, prog: en.prog,
      sets: en.sets.map(s => ({ reps: Number(s.reps) || 0, done: s.done })),
    })),
    outcomes,
  };
  session.prs = findPRs(session, state.sessions);
  state.sessions.push(session);
  state.active = null;
  ui.day = null; ui.test = null;
  stopRest();
  save();
  render();
  // Celebrate a new streak milestone once; otherwise note when this workout kept the streak going.
  const milestone = pendingMilestone();
  if (milestone) { state.celebrated = milestone[0]; save(); }
  const ws = weekStats();
  const extended = !milestone && ws.thisWeek === streakMin() && ws.streak > 1 ? ws.streak : 0;
  const fresh = newBadges();
  markBadgesSeen();
  openFinish({ id: session.id, milestone, extended, fresh });
  if (milestone || session.prs.length || fresh.length || stepsClearedHtml(session)) confetti();
}

function discardWorkout() {
  if (hold.iv) { clearInterval(hold.iv); hold.iv = null; }
  state.active = null;
  stopRest();
  save();
  render();
}

/* ---------- views ---------- */

function setTitle(t) { $('#title').textContent = t; }

function render() {
  // Settings opens from Profile, so the Profile tab stays lit there.
  const lit = ui.tab === 'settings' ? 'profile' : ui.tab;
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === lit));
  $('.tabbar').hidden = !state.setupDone;
  const v = $('#view');
  applyTheme();
  // The app takes on the colour of the day you're on; screens without a day use the next workout's colour.
  document.body.dataset.c = state.setupDone ? slot(state.active?.day || ui.day || nextDay()).c : '';
  if (!state.setupDone) v.innerHTML = state.seenIntro ? viewSetup() : viewIntro();
  else if (ui.tab === 'today') v.innerHTML = state.active ? viewActive() : viewToday();
  else if (ui.tab === 'progress') { v.innerHTML = viewProgress(); drawCharts(); }
  else if (ui.tab === 'history') v.innerHTML = viewHistory();
  else if (ui.tab === 'profile') { v.innerHTML = viewProfile(); drawCharts(); }
  else if (ui.tab === 'settings') v.innerHTML = viewSettings();
  else v.innerHTML = viewProgram();
  ui.pop = null; // the tick animation plays once, on the render right after the tap
  tickElapsed();
  keepAwake();
}

// "How it works" in Settings: [icon, title, text]
const INTRO = [
  ['<svg viewBox="0 0 24 24"><path d="M3 10v4M6.5 7v10M17.5 7v10M21 10v4M6.5 12h11"/></svg>', 'Pick a program',
    'Push/pull/legs, upper/lower, full body, the Arnold split or a bro split. Zeed rotates through its days. Before each one you tick the exercises you\'re doing, and it remembers your choices.'],
  [ICON.up, 'Your last set decides the weight',
    'On test days the last set of each exercise is an AMRAP: as many reps as you can. Beat the target and the weight goes up next time, by more the further you beat it. Fall short and it holds or drops.'],
  [ICON.check, 'Tick as you go',
    'Weights and reps are filled in for you. Tick each set and a rest timer starts. Switch between barbell and dumbbells, kg and lb, or swap an exercise if the machine is taken.'],
  ['<svg viewBox="0 0 24 24"><path d="M4 19h16M6 15l4-5 3 3 5-7"/></svg>', 'Watch it add up',
    'Charts, records, a muscle map, goals and a streak show your progress. Everything is stored on this phone, so export a backup now and then.'],
];

// First launch: a black or off-white welcome (following the phone), then three short screens that show rather than tell.
function viewIntro() {
  setTitle('Welcome');
  const k = Math.min(ui.intro || 0, 3);
  if (!k) {
    return `<div class="onb"><div class="onb-in">
      <div class="onb-mid">${markSvg('mark onb-mark')}<b class="onb-name">Zeed</b><p>A little more every day.</p>
        <div class="onb-dots" aria-hidden="true">${[1, 2, 3, 4, 5].map(n => `<i style="background:var(--d${n})"></i>`).join('')}</div></div>
      <button class="onb-main" data-action="introNext">Get started</button>
      <button class="onb-link" data-action="import">I have a backup</button>
    </div></div>`;
  }
  const progress = `
    <div class="onb-card"><small>Barbell Bench Press · 60 kg</small><b>12 reps</b>
      <div class="onb-reps">${'<i></i>'.repeat(12)}</div><small>Target hit on your last set.</small></div>
    <span class="onb-arrow" aria-hidden="true">↓</span>
    <div class="onb-card"><small>Next time</small><b>62.5 kg</b></div>`;
  const ladder = `<ol class="onb-card onb-ladder">${[['60 kg', 'where you started', 'done'], ['62.5 kg', 'you are here', 'done'], ['65 kg', 'next step', 'next'], ['70 kg', '', ''], ['80 kg', 'your goal', '']]
    .map(([w, note, cls]) => `<li class="${cls}"><i>${cls === 'done' ? '✓' : ''}</i><b>${w}</b><small>${note}</small></li>`).join('')}</ol>`;
  const shelf = [{ sym: 'streak', num: 8, tier: 'silver' }, { sym: 'squat', num: 100, tier: 'silver' }, { sym: 'liftoff', of: 1 }, { sym: 'night', of: 1 }, { sym: 'legday', of: 1 }]
    .map(b => badgeSvg({ of: 6, tier: 'gold', earned: true, ...b }, 84)).join('');
  const [art, title, text] = [
    [progress, 'Your last set decides', 'On test days, do as many good reps as you can. Beat the target and the weight goes up next time. No guesswork.'],
    [ladder, 'One step at a time', 'Every lift has a next step. Set a bigger goal and Zeed shows you the ladder to it.'],
    [`<div class="onb-shelf">${shelf}</div>`, 'Show up. Collect them.', 'Badges for consistency, big lifts and a few surprises. Everything stays on your phone, so export a backup now and then.'],
  ][k - 1];
  return `<div class="onb"><div class="onb-in onb-${k}">
    <div class="onb-bars">${[1, 2, 3].map(n => `<button data-action="introStep" data-v="${n}" class="${n <= k ? 'on' : ''}" aria-label="Screen ${n} of 3"></button>`).join('')}</div>
    <div class="onb-mid">${art}<h2>${title}</h2><p>${text}</p></div>
    <button class="onb-main" data-action="${k === 3 ? 'introDone' : 'introNext'}">${k === 3 ? 'Choose my program' : 'Next'}</button>
    ${k === 3 ? '<span class="onb-link" aria-hidden="true">&nbsp;</span>' : '<button class="onb-link" data-action="introDone">Skip</button>'}
  </div></div>`;
}

// 'auto' follows the phone's light/dark setting; the others force a theme. 'black' was renamed Focus (Black is new).
// The default looks take on the colour of the day you're on; Mono is black and white; Colour, Vivid and Soft are the
// older colour themes.
const THEMES = ['auto', 'light', 'dark', 'pure', 'focus', 'mono', 'color', 'vivid', 'soft'];
const THEME_NAMES = { auto: 'System', light: 'Light', dark: 'Dark', pure: 'Black', focus: 'Focus', mono: 'Mono', color: 'Colour', vivid: 'Vivid', soft: 'Soft' };
function themeNow() {
  const t = state.settings.theme;
  return t === 'black' ? 'focus' : THEMES.includes(t) ? t : 'auto';
}
function applyTheme() {
  const t = themeNow();
  if (t !== 'auto') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
}

// A short burst of confetti in the open sheet, for records and streak milestones.
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div');
  box.className = 'confetti';
  const cols = ['var(--d1)', 'var(--d2)', 'var(--d3)', 'var(--warn)'];
  box.innerHTML = Array.from({ length: 28 }, (_, i) => `<i style="left:${Math.random() * 100}%;background:${cols[i % 4]};animation-delay:${Math.random() * 0.35}s;animation-duration:${1.1 + Math.random() * 0.9}s;transform:rotate(${Math.random() * 360}deg)"></i>`).join('');
  $('#finish .fin-in').prepend(box);
  setTimeout(() => box.remove(), 2600);
}

// Weekly set-up of a program: "6 days a week · each muscle 2× a week", plus what the sessions setting means.
function freqText(id, n) {
  const f = muscleFreq(id, n), per = n / PROGRAMS[id].days.length;
  return `${n} days a week · each muscle ${Number.isInteger(f) ? f : f.toFixed(1)}× a week${per > 1 ? ' · first of each day is the AMRAP test' : ''}`;
}

// Program cards, used in setup and in the Program tab.
function programCards(current, action) {
  return Object.entries(PROGRAMS).map(([id, p]) => `
    <button class="prog-card ${id === current ? 'on' : ''}" data-action="${action}" data-p="${id}">
      <span class="prog-days">${p.days.map(d => `<i class="${dotCls(d)}"></i>`).join('')}</span>
      <b>${p.name}</b>
      <small>${p.days.map(dayLabel).join(' · ')}</small>
      <small class="muted">${p.sessions.join(' or ')} days a week</small>
    </button>`).join('');
}

function sessionsSeg(action) {
  const p = prog(), n = sessionsPerWeek();
  return p.sessions.length > 1
    ? `<div class="seg">${p.sessions.map(v => `<button data-action="${action}" data-n="${v}" class="${v === n ? 'on' : ''}">${v} days a week</button>`).join('')}</div>`
    : '';
}

function viewSetup() {
  setTitle('Welcome');
  const p = prog(), id = state.settings.program, n = sessionsPerWeek();
  return `
  <section class="card intro">
    <h2>Pick a program. Add weight when you earn it.</h2>
    <p>On test days the last set of every exercise is an <b>AMRAP</b> set: as many reps as you can with good form.
    Hit the rep target and that exercise moves up next time, and the more reps you beat it by, the bigger the jump. Land in your rep range and you stay. Fall below it and the weight drops.</p>
  </section>
  <h3 class="month">Units</h3>
  <div class="seg">${['kg', 'lb'].map(u => `<button data-action="setUnits" data-v="${u}" class="${units() === u ? 'on' : ''}">${u === 'lb' ? 'Pounds (lb)' : 'Kilograms (kg)'}</button>`).join('')}</div>
  <h3 class="month">Program</h3>
  <div class="prog-grid">${programCards(id, 'setupProgram')}</div>
  <section class="card">
    <h3>${p.name}</h3>
    <p class="hint" style="margin-top:4px">${p.about}</p>
    ${sessionsSeg('setupSessions') ? `<div style="margin-top:12px">${sessionsSeg('setupSessions')}</div>` : ''}
    <p class="hint">${freqText(id, n)}.${muscleFreq(id, n) < 2 ? ' Training each muscle about twice a week tends to build more muscle than once a week, though total weekly sets matter most. The weekly set check helps you keep those up.' : ''}</p>
  </section>
  <h3 class="month">Starting weights</h3>
  ${DAYS_NOW().map(d => `
  <section class="card">
    <h3 class="dayh"><span class="${dotCls(d)}"></span>${slot(d).title} <small>${slot(d).focus} · about ${estimateMin(inPlan(d))} min</small></h3>
    ${inPlan(d).map(e => `
    <label class="setup-row">
      <span><b>${esc(e.name)}</b><small>${rx(e)} · move up at ${e.target} ${isBW(e) ? repUnit(e) : 'reps'}</small></span>
      ${isBW(e) ? `<span class="muted pkw">${progOf(e) === 'time' ? 'Hold' : 'Bodyweight'}</span>` : `<span class="wt-in"><input type="number" inputmode="decimal" step="0.5" min="0" placeholder="0"
        data-bind="setupW" data-id="${e.id}" value="${e.weight ?? ''}"><em>${unitLabel(e)}</em></span>`}
    </label>`).join('')}
  </section>`).join('')}
  <p class="hint pad">Start with a weight you could do for two or three more reps than the set asks for. An exercise on more than one day shares one weight.
  Before each session you can swap in other exercises from the library. You'll be asked for their starting weight the first time you pick them, and you can change program later in the Program tab.</p>
  <button class="btn primary block" data-action="finishSetup">Start training</button>`;
}

function viewToday() {
  setTitle('Today');
  const nd = nextDay();
  const day = ui.day || nd;
  const deload = inDeload();
  const test = !deload && (ui.test ?? testDue(day));
  const exs = inPlan(day);
  const week = sessionsThisWeek().length, goal = sessionsPerWeek();
  const last = state.sessions[state.sessions.length - 1];
  const mins = Math.max(5, Math.round(estimateMin(exs, test) * (deload ? 0.6 : 1) / 5) * 5);
  const st = weekStats(), left = streakMin() - st.thisWeek;
  // Featured lift: the day's recommended big lift (whichever version is in use), else the first exercise in the plan.
  const lift = [...recFor(day), ...exs].find(e => e && e.log.length);
  const follow = focusLift(lift); // the lift on the next-step card
  const mw = muscleWeek(weekStart(new Date()));
  const ms = programMuscles().map(m => ({ m, sets: mw[m].sets }));
  const xw = extrasThisWeek(), cardioMin = xw.reduce((t, x) => t + (x.mins || 0), 0), restDays = xw.filter(x => x.type === 'rest').length;
  const weeks = Math.round((Date.now() - Math.max(state.lastDeload || 0, new Date(state.sessions[0]?.date || Date.now()).getTime())) / (7 * DAY_MS));
  const banners = [
    deloadDue() && `<section class="card prompt">
      <h3>Time for a deload week?</h3>
      <p class="hint">You've trained hard for ${weeks} weeks. A lighter week (half the sets, same weights, no AMRAP) lets fatigue clear so you keep progressing.</p>
      <div class="btnrow"><button class="btn small primary" data-action="deloadStart">Start deload week</button><button class="btn small" data-action="snooze" data-k="deload" data-days="7">Not now</button></div>
    </section>`,
    deload && `<section class="card prompt">
      <h3>Deload week</h3>
      <p class="hint">Until ${dLong(state.deload.end)}: half the sets, same weights, no AMRAP. Normal training resumes after.</p>
      <div class="btnrow"><button class="btn small" data-action="deloadEnd">End deload early</button></div>
    </section>`,
    backupDue() && `<section class="card prompt">
      <h3>Monthly backup</h3>
      <p class="hint">Your workouts live only on this phone. Save a backup to Files or iCloud Drive so they survive a lost or replaced phone.</p>
      <div class="btnrow"><button class="btn small primary" data-action="export">Back up now</button><button class="btn small" data-action="snooze" data-k="backup" data-days="3">Later</button></div>
    </section>`,
  ].filter(Boolean).join('');
  return `
  ${banners}
  <div class="seg days ${DAYS_NOW().length > 3 ? 'many' : ''}">${DAYS_NOW().map(d => `<button data-action="pickDay" data-day="${d}" class="${d === day ? 'on' : ''}" style="${dayVars(d)}">
    <span class="${dotCls(d)}"></span>${dayLabel(d)}${d === nd ? ' <small>next</small>' : ''}</button>`).join('')}</div>
  <div class="home">
    <section class="hero">
      <div class="row between">
        <div><h2>${slot(day).title}</h2><p>${exs.length} exercise${exs.length === 1 ? '' : 's'} · about ${mins} min${last ? ` · last workout ${relDays(last.date).toLowerCase()}` : ''}</p></div>
        ${deload ? '<span class="pill static">Deload</span>'
          : `<button class="pill" data-action="toggleTest" aria-pressed="${test}">${test ? 'AMRAP test' : 'Volume day'}</button>`}
      </div>
      <div class="btnrow">
        <button class="btn" data-action="pick">${ICON.play}Start</button>
        ${repeatIds(day).length ? `<button class="btn quiet" data-action="repeatLast" data-day="${day}">Repeat last</button>` : ''}
      </div>
    </section>

    ${follow ? stepCard(follow) : ''}

    <button class="tl" data-action="tab" data-tab="history" aria-label="${week} of ${goal} workouts this week">
      <svg class="ring" viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="29"/><circle class="fg" ${week ? '' : 'visibility="hidden"'} cx="36" cy="36" r="29" stroke-dasharray="${Math.min(1, week / goal) * 182.2} 182.2" transform="rotate(-90 36 36)"/></svg>
      <span><b>${week}/${goal}</b><small>this week</small></span>
    </button>
    <button class="tl" data-action="tab" data-tab="history">
      <span class="flame ${st.streak ? 'lit' : ''}">${ICON.flame}</span>
      <span><b>${st.streak} week${st.streak === 1 ? '' : 's'}</b><small>${left > 0 && state.sessions.length ? `${left} more ${st.streak ? 'keeps it' : 'starts one'}` : 'streak'}</small></span>
    </button>

    <button class="tl col wide" data-action="tab" data-tab="progress">
      <small>Sets per muscle this week · ${ms.filter(x => x.sets >= 10).length} of ${ms.length} at 10+</small>
      <span class="mbars">${ms.map(x => `<i class="${x.sets >= 10 ? 'ok' : x.sets > 0 ? 'low' : ''}" style="height:${Math.max(6, Math.min(100, x.sets / 20 * 100))}%" title="${MUSCLES[x.m]}: ${fmt(Math.round(x.sets))}"></i>`).join('')}</span>
    </button>

    <div class="tl wide between">
      <span><b>${cardioMin ? `${cardioMin} min cardio` : 'Cardio and rest'}</b><small>${restDays ? `${restDays} rest day${restDays > 1 ? 's' : ''} this week` : cardioMin ? 'this week' : 'Log what you do outside lifting'}</small></span>
      <span class="btnrow"><button class="btn small" data-action="cardioSheet">Cardio</button><button class="btn small" data-action="logRest">Rest day</button></span>
    </div>
  </div>`;
}

// Small step line of an exercise's working weight (or reps) for the home tile.
function sparkline(ex) {
  const pts = ex.log.map(l => l.w);
  if (pts.length < 2) return '<small>No changes yet</small>';
  const lo = Math.min(...pts), hi = Math.max(...pts), n = pts.length;
  const X = i => (i / n) * 100, Y = v => 24 - (hi === lo ? 0.5 : (v - lo) / (hi - lo)) * 20;
  const d = pts.map((v, i) => (i ? `H${X(i)}V${Y(v)}` : `M0,${Y(v)}`)).join('') + 'H100';
  return `<svg class="spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`;
}

function viewActive() {
  const a = state.active;
  setTitle(slot(a.day).title);
  const all = a.entries.flatMap(en => en.sets);
  return `
  <div class="active-head">
    <span class="pill static ${a.test ? 'on' : ''}">${a.test ? 'AMRAP test' : 'Volume day'}</span>
    <span class="muted"><span id="elapsed">0:00</span>${a.est ? ` of ~${Math.round(a.est * paceFactor() / 5) * 5} min` : ''} · ${all.filter(s => s.done).length}/${all.length} sets</span>
  </div>
  ${inDeload() ? '<p class="banner">Deload week: half the sets, same weights, no AMRAP.</p>' : ''}
  ${a.entries.map(entryCard).join('')}
  <button class="btn block small" data-action="addToWorkout">+ Add exercise</button>
  <section class="card notes">
    <h3>How did it go?</h3>
    <div class="energy">${ENERGY.map((l, k) => `<button data-action="energy" data-v="${k + 1}" class="${a.energy === k + 1 ? 'on' : ''}">${l}</button>`).join('')}</div>
    <textarea data-bind="sessNote" rows="2" placeholder="Optional note: sleep, how a lift felt, gym was busy…">${esc(a.note || '')}</textarea>
  </section>
  <button class="btn primary block" data-action="finish">Finish workout</button>
  <button class="btn ghost block danger-text" data-action="discard">Discard workout</button>`;
}

// Exercises from your last session of this day, in the same order. A version you've since switched away from is
// replaced by the one you now use.
function repeatIds(day) {
  const last = [...state.sessions].reverse().find(s => s.day === day);
  if (!last) return [];
  const ids = last.entries.map(en => {
    const e = byId(en.exId);
    if (!e) return null;
    return e.hidden ? state.exercises.find(x => x.name === variantOf(e)?.name && !x.hidden)?.id : e.id;
  });
  return [...new Set(ids.filter(Boolean))];
}

// "Machine taken": other exercises that hit the same muscles, best match first.
function swapOptions(en) {
  const mine = musclesOf(en.exId, en.name);
  if (!mine) return [];
  const inSession = new Set(state.active.entries.map(x => x.exId));
  return state.exercises.filter(e => !e.hidden && !inSession.has(e.id)).map(e => {
    const mm = musclesOf(e.id, e.name);
    if (!mm) return null;
    const both = (a, b) => a.filter(m => b.includes(m)).length;
    const score = 3 * both(mine.p, mm.p) + both(mine.p, mm.s) + both(mine.s, mm.p);
    return both(mine.p, mm.p) ? { e, score: score + (fitsSlot(e, state.active.day) ? 0.5 : 0) } : null;
  }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, 8).map(x => x.e);
}

function swapHtml(i) {
  const en = state.active.entries[i], opts = swapOptions(en);
  return `
  <h2>Swap ${esc(en.name)}</h2>
  <p class="sub">Machine taken? These work the same muscles. Swapped for today only; your plan stays the same.</p>
  ${opts.length ? opts.map(e => `
    <div class="add-row"><span><b>${esc(e.name)}</b><small>${rx(e)}${!needsStart(e) && !isBW(e) ? ` · ${wt(e, e.weight)}` : ''} · ${regionOf(e)}</small></span>
    ${needsStart(e) ? `<span class="wt-in"><input type="number" inputmode="decimal" step="0.5" min="0" placeholder="${unitOf(e)}" data-bind="pickW" data-id="${e.id}" aria-label="Starting weight"></span>` : ''}
    <button class="btn small" data-action="swapEntry" data-e="${i}" data-id="${e.id}">Swap</button></div>`).join('')
    : '<p class="empty">No close matches in the catalogue.</p>'}`;
}

function lastDone(id) {
  for (let i = state.sessions.length - 1; i >= 0; i--) {
    if (state.sessions[i].entries.some(en => en.exId === id)) return state.sessions[i].date;
  }
  return null;
}

// Pre-session picker: your plan (ticked), then exercises that suit this day, then the rest of the library folded away.
function pickerHtml(day, test) {
  const plan = planList(day), inPlanSet = new Set(plan.map(e => e.id));
  const rest = state.exercises.filter(e => !e.hidden && !inPlanSet.has(e.id));
  const fits = rest.filter(e => fitsSlot(e, day)), others = rest.filter(e => !fitsSlot(e, day));
  const row = e => pickRow(e, day, inPlanSet.has(e.id));
  const group = (label, list) => list.length ? `<h3 class="pick-h">${label}</h3>${list.map(row).join('')}` : '';
  return `
  <h2><span class="${dotCls(day)}"></span> ${slot(day).title}</h2>
  <p class="sub">${test ? 'AMRAP test' : 'Volume day'} · tick what you're doing today. Your picks are remembered for next time.</p>
  <div class="picklist">
    ${group('Your plan', plan)}
    ${group(`More for ${dayLabel(day)} · compound`, fits.filter(e => e.kind !== 'iso'))}
    ${group(`More for ${dayLabel(day)} · isolation`, fits.filter(e => e.kind === 'iso'))}
    ${others.length ? `<details class="more pick-more"><summary>Everything else (${others.length})</summary>
      ${REGIONS.map(r => group(r, others.filter(e => regionOf(e) === r))).join('')}</details>` : ''}
  </div>
  <p class="hint" id="pickNote"></p>
  <button class="btn primary block" data-action="startPicked" data-day="${day}" id="pickGo">Start</button>`;
}

function pickRow(e, day, ticked) {
  const last = lastDone(e.id);
  const rec = slot(day).rec.some(n => n === e.name || n === variantOf(e)?.name);
  return `
    <label class="pick-row">
      <input type="checkbox" data-bind="pickToggle" data-id="${e.id}" ${ticked ? 'checked' : ''}>
      ${muscleThumb(e.id, e.name) || '<span></span>'}
      <span class="pk"><b>${esc(e.name)}${rec ? ' <span class="tag good">Recommended</span>' : ''}</b>
        <small>${rx(e)}, up from ${e.target}${isBW(e) ? ` ${repUnit(e)}` : ''} · rest ${restFor(e) ? mmss(restFor(e)) : 'off'}${e.alt ? ` · alt. to ${esc(e.alt)}` : ''}${last ? ` · last ${dShort(last)}` : ''}</small>
        ${variantToggle(e, 'pick')}</span>
      ${isBW(e)
        ? (e.log.length ? `<span class="muted pkw">${wt(e, e.reps)}/set</span>`
          : `<span class="wt-in"><input type="number" inputmode="numeric" min="1" value="${e.reps}" data-bind="pickReps" data-id="${e.id}" aria-label="Starting ${repUnit(e)} per set"><em>${repUnit(e)}</em></span>`)
        : e.weight == null
          ? `<span class="wt-in"><input type="number" inputmode="decimal" step="0.5" min="0" placeholder="${unitOf(e)}" data-bind="pickW" data-id="${e.id}" aria-label="Starting weight"></span>`
          : `<span class="muted pkw">${wt(e, e.weight)}</span>`}
    </label>`;
}

const needsStart = e => !isBW(e) && e.weight == null;

function pickedIds() {
  return [...document.querySelectorAll('[data-bind="pickToggle"]')].filter(c => c.checked).map(c => c.dataset.id);
}

function updatePicker() {
  const day = $('#pickGo').dataset.day, test = ui.test ?? testDue(day);
  const ids = pickedIds(), exs = ids.map(byId);
  const go = $('#pickGo');
  go.disabled = !ids.length;
  go.textContent = ids.length ? `Start ${ids.length} exercise${ids.length > 1 ? 's' : ''} · about ${estimateMin(exs, test)} min` : 'Pick at least one exercise';
  // The day's big lifts (as the version in use) that aren't picked.
  const missing = recFor(day).filter(e => !ids.includes(e.id));
  $('#pickNote').innerHTML = (missing.length
    ? `<b>${missing.map(e => esc(e.name)).join(', ')}</b> ${missing.length > 1 ? 'are' : 'is'} recommended for this day. Squats, deadlifts and the big presses are the multi-joint lifts that drive most strength gains, so keep ${missing.length > 1 ? 'them' : 'it'} in if you can.`
    : '') + volumeNudgeHtml(day, ids);
  document.querySelectorAll('.pick-row').forEach(r => r.classList.toggle('on', $('input[type=checkbox]', r).checked));
}

// Sets per muscle from a list of exercises (main muscles count a full set, helping muscles half).
function setsFrom(exs, out = {}) {
  exs.forEach(e => {
    const mm = e && musclesOf(e.id, e.name);
    if (!mm) return;
    const n = inDeload() ? Math.ceil(e.sets / 2) : e.sets;
    mm.p.forEach(m => { out[m] = (out[m] || 0) + n; });
    mm.s.forEach(m => { out[m] = (out[m] || 0) + n / 2; });
  });
  return out;
}

/* Weekly volume nudge: sets already done this week, plus today's picks, plus the plans of the days still to come this
 * week in rotation. Muscles this day is responsible for that are heading under 10 sets (the low end of the 10–20
 * range) get flagged with an exercise to add. */
function volumeNudgeHtml(day, ids) {
  if (inDeload()) return '';
  const done = muscleWeek(weekStart(new Date()));
  const projected = setsFrom(ids.map(byId));
  upcomingDays(day).forEach(d => setsFrom(planList(d), projected));
  const low = slot(day).muscles.map(m => ({ m, end: done[m].sets + (projected[m] || 0) })).filter(x => x.end < 10);
  if (!low.length) return '';
  const rows = low.map(({ m, end }) => {
    const pool = state.exercises.filter(e => !e.hidden && !ids.includes(e.id) && musclesOf(e.id, e.name)?.p.includes(m));
    const add = pool.find(e => !needsStart(e)) || pool[0];
    return `<span class="nudge"><b>${MUSCLES[m]}</b> ~${fmt(Math.round(end))} sets${add ? ` <button data-action="nudgeAdd" data-id="${add.id}">+ ${esc(add.name)}</button>` : ''}</span>`;
  }).join('');
  return `<span class="nudges"><span>Heading for under 10 sets this week:</span>${rows}</span>`;
}

function goalHtml(en) {
  if (isBW(en)) {
    const u = repUnit(en), q = progOf(en) === 'time' ? 5 : 1;
    return `Last set: ${progOf(en) === 'time' ? 'hold as long as you can' : 'as many reps as you can'}. ${en.reps}–${en.target - q} holds, under ${en.reps} drops.<br>Move up: ${ladder(en)} ${u} per set`;
  }
  if (state.settings.progression === 'fixed') {
    return `Last set: as many reps as you can. <b>${en.target}+</b> moves you to <b>${wt(en, r2(en.weight + en.inc))}</b>.`;
  }
  return `Last set: as many reps as you can. ${en.reps}–${en.target - 1} holds, under ${en.reps} goes lighter.<br>Move up: ${ladder(en)} ${unitLabel(en)}`;
}

function entryCard(en, i) {
  const last = en.sets[en.sets.length - 1];
  const amrapReps = parseInt(last.reps, 10);
  let result = '';
  if (en.amrap && last.done && !isNaN(amrapReps) && isBW(en)) {
    const next = repProgression(en, amrapReps), u = repUnit(en);
    result = {
      up: `<p class="result"><span class="ic good">${ICON.up}</span>${amrapReps} ${u}. Next time ${next.to} ${u} per set.</p>`,
      hold: `<p class="result"><span class="ic">${ICON.hold}</span>${amrapReps} of ${en.target} ${u}. Staying at ${en.reps} per set.</p>`,
      down: `<p class="result"><span class="ic warn">${ICON.down}</span>${amrapReps} ${u}, under ${en.reps}. ${next.to} per set next time.</p>`,
    }[next.status];
  } else if (en.amrap && last.done && !isNaN(amrapReps)) {
    const next = progression(en, amrapReps);
    result = {
      up: `<p class="result"><span class="ic good">${ICON.up}</span>${amrapReps} reps. ${signed(en, r2(next.to - en.weight))}, ${wt(en, next.to)} next time.</p>`,
      hold: `<p class="result"><span class="ic">${ICON.hold}</span>${amrapReps} of ${en.target} reps. Staying at ${wt(en, en.weight)}.</p>`,
      down: `<p class="result"><span class="ic warn">${ICON.down}</span>${amrapReps} reps, under ${en.reps}. ${wt(en, next.to)} next time.</p>`,
    }[next.status];
  }
  const a = state.active;
  const ssFirst = en.ss && a.entries[i + 1], ssSecond = a.entries[i - 1]?.ss;
  const prev = lastEntry(en.exId, a.start);
  const note = byId(en.exId)?.note;
  return `
  <section class="card ex ${en.sets.every(s => s.done) ? 'complete' : ''} ${ssFirst ? 'ss-a' : ''} ${ssSecond ? 'ss-b' : ''}" id="en-${i}">
    ${ssFirst ? '<span class="ss-tag">Superset · no rest until the next exercise</span>' : ''}
    <div class="ex-top">
      ${muscleThumb(en.exId, en.name)}
      <h3>${esc(en.name)}</h3>
      ${isBW(en) ? (variantOf(byId(en.exId)) ? '' : `<span class="bw-tag">${progOf(en) === 'time' ? 'Hold' : 'Bodyweight'}</span>`) : `
      <input class="wt-box" type="number" inputmode="decimal" step="0.5" min="0" value="${en.weight}"
        data-bind="enW" data-e="${i}" aria-label="Weight for ${esc(en.name)}">
      <span class="toggles">
        <button class="unit-t" data-action="exUnit" data-id="${en.exId}" aria-label="Switch between kilograms and pounds">${unitOf(en)}</button>
        ${loadOf(en) !== 'single' ? `<button class="unit-t" data-action="exLoad" data-id="${en.exId}" aria-label="Switch between per dumbbell and total">${loadOf(en) === 'each' ? 'each' : 'total'}</button>` : ''}
      </span>`}
      <button class="more" data-action="entryMenu" data-e="${i}" aria-label="Exercise options">${ICON.more}</button>
    </div>
    ${variantOf(byId(en.exId)) ? `<div class="eq-line">${variantToggle(byId(en.exId), 'card', i)}</div>` : ''}
    ${unitOf(en) === 'lb' && !isBW(en) ? `<p class="last" id="conv-${i}">${convHtml(en)}</p>` : ''}
    ${isBar(byId(en.exId) || en) ? `<p class="last plates" id="plates-${i}">${platesHtml(en, en.weight)}</p>` : ''}
    ${prev ? `<p class="last">Last time (${dShort(prev.date)}): ${isBW(en) ? '' : `${wt(en, prev.en.weight)} × `}${prev.en.sets.filter(s => s.done).map(s => s.reps).join(' · ')}${isBW(en) ? ` ${repUnit(en)}` : ''}</p>` : ''}
    ${note ? `<p class="note">${esc(note)}</p>` : ''}
    ${en.amrap ? `<p class="goal" id="goal-${i}">${goalHtml(en)}</p>` : ''}
    <div class="sets">${en.sets.map((s, j) => {
      const am = en.amrap && j === en.sets.length - 1;
      const time = progOf(en) === 'time', running = hold.iv && hold.e === i && hold.s === j;
      return `<div class="set ${s.done ? 'done' : ''} ${am ? 'amrap' : ''} ${time ? 'timed' : ''} ${ui.pop === `${i}-${j}` ? 'pop' : ''}">
        <span class="sn">${am ? (time ? 'Max hold' : 'AMRAP') : `Set ${j + 1}`}</span>
        <label class="reps"><input type="number" inputmode="numeric" min="0" placeholder="${am ? '?' : en.reps}" value="${running ? Math.floor((Date.now() - hold.start) / 1000) : s.reps}"
          data-bind="setR" data-e="${i}" data-s="${j}" aria-label="${time ? 'Seconds' : 'Reps'}"><em>${time ? 'sec' : 'reps'}</em></label>
        ${time ? `<button class="hold-btn ${running ? 'on' : ''}" data-action="holdTimer" data-e="${i}" data-s="${j}" aria-label="${running ? 'Stop timer' : 'Start timer'}">${running ? '■' : '▶'}</button>` : ''}
        <button class="check" data-action="toggleSet" data-e="${i}" data-s="${j}" aria-pressed="${s.done}" aria-label="Set done">${ICON.check}</button>
      </div>`;
    }).join('')}</div>
    ${result}
  </section>`;
}

const convHtml = en => units() === 'lb' ? '' : `${wt(en, en.weight)} = <b>${fmt(Math.round(toKg(en, en.weight) * 10) / 10)} kg</b>`;

// Plate calculator for barbell lifts: the heaviest plates first, per side, on your bar.
const BARBELL = new Set(['Barbell Bench Press', 'Overhead Press', 'Barbell Row', 'Barbell Curl', 'Back Squat', 'Deadlift',
  'Romanian Deadlift', 'Incline Barbell Bench Press', 'Close-Grip Bench Press', 'Front Squat', 'Stiff-Leg Deadlift',
  'Barbell Shrug', 'Hip Thrust']);
const isBar = e => !isBW(e) && !isAssist(e) && (e.bar ?? BARBELL.has(e.name));
function platesHtml(e, w) {
  const lb = unitOf(e) === 'lb', u = unitOf(e);
  const bar = lb ? 45 : (state.settings.bar ?? 20);
  const sizes = lb ? [45, 35, 25, 10, 5, 2.5] : [25, 20, 15, 10, 5, 2.5, 1.25];
  if (!(w > 0)) return '';
  if (w < bar) return `Lighter than the ${bar} ${u} bar`;
  let side = r2((w - bar) / 2);
  const out = [];
  for (const p of sizes) while (side >= p - 1e-9) { out.push(p); side = r2(side - p); }
  return `<b>${out.length ? `Each side: ${out.map(fmt).join(' + ')}` : 'Empty bar'}</b> on a ${bar} ${u} bar${side > 0.01 ? ` · ${fmt(r2(side * 2))} ${u} can't be loaded` : ''}`;
}

function entryMenuHtml(i) {
  const a = state.active, en = a.entries[i], ex = byId(en.exId);
  return `
  <h2>${esc(en.name)}</h2>
  <div class="menu">
    <button data-action="entrySwap" data-e="${i}">Machine taken? Swap exercise</button>
    <button data-action="entryMove" data-e="${i}" data-dir="-1" ${i === 0 ? 'disabled' : ''}>Move up</button>
    <button data-action="entryMove" data-e="${i}" data-dir="1" ${i === a.entries.length - 1 ? 'disabled' : ''}>Move down</button>
    <button data-action="entrySuperset" data-e="${i}" ${i === a.entries.length - 1 ? 'disabled' : ''}>${en.ss ? 'Unlink superset' : `Superset with ${esc(a.entries[i + 1]?.name || 'next exercise')}`}</button>
    <button data-action="entrySet" data-e="${i}" data-dir="1">Add a set</button>
    <button data-action="entrySet" data-e="${i}" data-dir="-1" ${en.sets.length <= 1 ? 'disabled' : ''}>Remove last set</button>
    ${ex && !isBW(ex) ? `<button data-action="exUnit" data-id="${ex.id}">Switch to ${unitOf(ex) === 'lb' ? 'kilograms (kg)' : 'pounds (lb)'} for this exercise</button>` : ''}
    ${ex && !isBW(ex) && loadOf(ex) !== 'single' ? `<button data-action="exLoad" data-id="${ex.id}">Log ${loadOf(ex) === 'each' ? 'total of both dumbbells' : 'weight per dumbbell'}</button>` : ''}
    <button data-action="entryRemove" data-e="${i}" class="danger-text">Remove from today</button>
  </div>
  ${ex ? `<label class="field full" style="margin-top:16px">Note (seat height, grip, cues…)
    <textarea id="fNote" rows="2" placeholder="Shown every time you do this exercise">${esc(ex.note || '')}</textarea></label>
  <button class="btn primary block" data-action="saveNote" data-id="${ex.id}">Save note</button>` : ''}`;
}

// A row of the library with an Add button (and a starting-weight box the first time), for sheets that add exercises.
function addRow(e, action, extra = '') {
  return `
      <div class="add-row"><span><b>${esc(e.name)}</b><small>${rx(e)}${!needsStart(e) && !isBW(e) ? ` · ${wt(e, e.weight)}` : ''}</small></span>
      ${needsStart(e) ? `<span class="wt-in"><input type="number" inputmode="decimal" step="0.5" min="0" placeholder="${unitOf(e)}" data-bind="pickW" data-id="${e.id}" aria-label="Starting weight"></span>` : ''}
      <button class="btn small" data-action="${action}" data-id="${e.id}" ${extra}>Add</button></div>`;
}

// The library for an "add exercise" sheet: what suits the day first, then everything else by body region.
function librarySheet(day, exclude, action, extra = '') {
  const list = state.exercises.filter(e => !e.hidden && !exclude.has(e.id));
  const fits = list.filter(e => fitsSlot(e, day));
  return `
  ${fits.length ? `<h3 class="pick-h">Good for ${dayLabel(day)}</h3>${fits.map(e => addRow(e, action, extra)).join('')}` : ''}
  ${REGIONS.map(r => {
    const xs = list.filter(e => !fits.includes(e) && regionOf(e) === r);
    return xs.length ? `<h3 class="pick-h">${r}</h3>${xs.map(e => addRow(e, action, extra)).join('')}` : '';
  }).join('')}`;
}

function addToWorkoutHtml() {
  const a = state.active;
  return `
  <h2>Add exercise</h2>
  <p class="sub">Added for this workout only.</p>
  ${librarySheet(a.day, new Set(a.entries.map(en => en.exId)), 'addEntry')}`;
}

function outcomeLi(o) {
  const n = state.settings.deloadAfter, X = unitSrc(o);
  const u = isBW(X) ? repUnit(X) : 'reps', ps = isBW(X) ? ' per set' : '';
  const rows = {
    up: ['good', ICON.up, isAssist(X) && o.to === 0
      ? `${o.reps} ${u} (target ${o.target}). No assistance needed any more: switch to bodyweight pull-ups.`
      : `${o.reps} ${u} (target ${o.target}). ${signed(X, r2(o.to - o.from))}, next time ${wt(X, o.to)}${ps}.`, '<span class="tag good">Up</span>'],
    down: ['warn', ICON.down, `${o.reps} ${u}, under the ${o.prescribed ?? ''} prescribed. ${isAssist(X) ? 'More help' : isBW(X) ? 'Easier' : 'Lighter'} next time: ${wt(X, o.to)}${ps}.`, `<span class="tag warn">${isBW(X) || isAssist(X) ? 'Easier' : 'Lighter'}</span>`],
    hold: ['', ICON.hold, `${o.reps} of ${o.target} ${u}. Stays at ${wt(X, o.to)}${ps}${n ? `, miss ${o.misses} of ${n}` : ''}.`, '<span class="tag">Hold</span>'],
    deload: ['warn', ICON.down, `${o.reps} of ${o.target} ${u}, ${o.misses} misses in a row. Reset to ${wt(X, o.to)}${ps}.`, '<span class="tag warn">Deload</span>'],
    skipped: ['', ICON.skip, `AMRAP set not logged. ${isBW(X) ? 'Reps' : 'Weight'} unchanged.`, '<span class="tag">Skipped</span>'],
  }[o.status];
  return `<li><span class="ic ${rows[0]}">${rows[1]}</span><div><b>${esc(o.name)}</b><small>${rows[2]}</small></div>${rows[3]}</li>`;
}

const ENERGY = ['Drained', 'Low', 'OK', 'Good', 'Great'];

/* ---------- workout done: two full screens in the day's colour ----------
 * 1: what you did, anything to celebrate and what moves up. 2: share it, rate it, add a note.
 * The boxes are see-through tints that look the same in every theme. */
let fin = null;

function openFinish(data) {
  fin = { ...data, step: 1 };
  document.body.classList.add('finishing');
  drawFinish();
}

function closeFinish() {
  fin = null;
  $('#finish').hidden = true;
  $('#finish').innerHTML = '';
  document.body.classList.remove('finishing');
}

// Dark text on light day colours (lime, yellow), white on the rest.
function isLight(colour) {
  const m = /^#([0-9a-f]{6})$/i.exec(colour);
  if (!m) return false;
  const [r, g, b] = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16) / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45;
}

function drawFinish() {
  const s = state.sessions.find(x => x.id === fin.id), el = $('#finish');
  if (!s) return closeFinish();
  const colour = cardTint(slot(s.day).c);
  el.style.setProperty('--day', colour);
  el.classList.toggle('light', isLight(colour));
  el.hidden = false;
  el.innerHTML = `<div class="fin-in">
    <div class="fin-bars">${[1, 2].map(n => `<button data-action="finStep" data-v="${n}" class="${n <= fin.step ? 'on' : ''}" aria-label="Screen ${n} of 2"></button>`).join('')}</div>
    ${fin.step === 1 ? finishSummary(s) : finishShare(s)}
  </div>`;
  el.scrollTop = 0;
  drawThumbs();
}

function finishSummary(s) {
  const mins = Math.max(1, Math.round((new Date(s.date) - s.start) / 60000));
  const sets = s.entries.reduce((n, en) => n + en.sets.filter(st => st.done).length, 0);
  const volume = Math.round(inUnits(sessionVolume(s)));
  const ups = s.outcomes.filter(o => o.status === 'up'), rest = s.outcomes.filter(o => o.status !== 'up');
  const prs = new Map((s.prs || []).map(p => [p.exId, p]));
  // Records on lifts in the "moving up" list are tagged there; any others are listed on their own.
  const others = (s.prs || []).filter(p => !ups.some(o => o.exId === p.exId));
  const same = rest.every(o => o.status === 'hold' || o.status === 'skipped');
  const line = !s.test ? 'Volume day in the bank.' : ups.length ? 'You added a little more.' : 'Same weights next time. Beat the reps.';
  return `
  <h2>${slot(s.day).title} done</h2>
  <p class="fin-line">${line}</p>
  <div class="fin-stats">
    <div class="fin-box"><b>${mins} min</b><small>time</small></div>
    <div class="fin-box"><b>${fmt(volume)}</b><small>${units()} lifted</small></div>
    <div class="fin-box"><b>${sets}</b><small>set${sets === 1 ? '' : 's'}</small></div>
  </div>
  ${fin.milestone ? celebrateHtml(fin.milestone) : ''}
  ${stepsClearedHtml(s)}
  ${newBadgesHtml(fin.fresh)}
  ${fin.extended ? `<p class="fin-box fin-note">That's ${streakMin()} workouts this week. Your streak is now <b>${fin.extended} weeks</b>.</p>` : ''}
  ${ups.length ? `<h3>${ups.length} moving up</h3>${ups.map(o => upRow(o, prs.has(o.exId))).join('')}` : ''}
  ${others.length ? prsHtml({ prs: others }) : ''}
  ${rest.length ? `<details class="fin-rest"><summary>${rest.length} ${same ? 'staying the same' : 'not moving up'} · tap to see</summary>
    <ul class="outcomes fin-box">${rest.map(outcomeLi).join('')}</ul></details>` : ''}
  ${!s.test ? '<p class="fin-small">Weights stay the same until your next test day.</p>' : ''}
  <div class="fin-foot"><button class="fin-main" data-action="finStep" data-v="2">Next</button></div>`;
}

function upRow(o, pr) {
  const X = unitSrc(o), en = state.sessions.find(x => x.id === fin.id).entries.find(e => e.exId === o.exId);
  const did = isBW(X) ? `${o.reps} ${repUnit(X)}` : `${wt(X, en ? en.weight : o.from)} × ${o.reps} reps`;
  const next = isAssist(X) && o.to === 0 ? 'No help' : wt(X, o.to);
  return `<div class="fin-box fin-up"><div><b>${esc(o.name)}${pr ? ' <em>PR</em>' : ''}</b><small>${did}</small></div><strong>${next}</strong></div>`;
}

function finishShare(s) {
  return `
  <h2>Share it</h2>
  <button class="fin-card" data-action="shareWorkout" data-id="${s.id}" aria-label="Open the summary picture"><canvas data-thumb="${s.id}"></canvas></button>
  <label class="fin-soft">Add my own photo<input type="file" accept="image/*" data-bind="finPhoto" hidden></label>
  <div class="energy fin-energy" role="group" aria-label="How did it feel?">${ENERGY.map((l, k) => `<button data-action="finEnergy" data-v="${k + 1}" class="${s.energy === k + 1 ? 'on' : ''}" aria-pressed="${s.energy === k + 1}">${l}</button>`).join('')}</div>
  <textarea class="fin-box" data-bind="finNote" rows="2" placeholder="Add a note…" aria-label="Note about this workout">${esc(s.note || '')}</textarea>
  <div class="fin-foot">
    <button class="fin-main" data-action="finShare">Share picture</button>
    <button class="fin-link" data-action="finDone">Done</button>
    ${undoSnap ? '<button class="fin-link small" data-action="undo">Undo finish (back to the workout)</button>' : ''}
  </div>`;
}

// Saves a rating or note made on the done screen, and keeps it if you then undo the finish.
function finSet(key, value) {
  const s = state.sessions.find(x => x.id === fin.id);
  if (!s) return;
  if (value) s[key] = value; else delete s[key];
  save();
  if (undoSnap) {
    const snap = JSON.parse(undoSnap);
    if (snap.active?.id === s.id) { snap.active[key] = value || undefined; undoSnap = JSON.stringify(snap); }
  }
}

function prsHtml(s) {
  if (!s.prs?.length) return '';
  return `<div class="prs"><h3><span class="ic gold">${ICON.trophy}</span>${s.prs.length} personal record${s.prs.length > 1 ? 's' : ''}</h3>
    ${s.prs.map(p => `<p><b>${esc(p.name)}</b><small>${esc(p.text)}</small></p>`).join('')}</div>`;
}

function viewHistory() {
  setTitle('History');
  if (!state.sessions.length) return '<section class="card"><p class="empty">Finished workouts show up here.</p></section>';
  let month = '';
  return calendarHtml(ui.calOffset || 0) + [...state.sessions].reverse().map(s => {
    const m = new Date(s.date).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const head = m !== month ? `<h3 class="month">${m}</h3>` : '';
    month = m;
    const ups = s.outcomes.filter(o => o.status === 'up').length;
    return `${head}<button class="hist" data-action="openSession" data-id="${s.id}">
      <span class="${dotCls(s.day)}"></span>
      <div><b>${dayLabel(s.day)} ${s.test ? '<span class="tag">AMRAP</span>' : ''}</b>
      <small>${dLong(s.date)} · ${kg(sessionVolume(s))}${ups ? ` · ${ups} up` : ''}${s.energy ? ` · ${ENERGY[s.energy - 1]}` : ''}</small></div>${ICON.chev}</button>`;
  }).join('');
}

// Streak = weeks in a row with at least 3 workouts (or every session, for a program planned at fewer than 3 a week),
// counting this week once it gets there. `goal` is the program's planned sessions, shown as this week's target.
const streakMin = () => Math.min(3, sessionsPerWeek());
function weekStats() {
  const goal = sessionsPerWeek(), counts = new Map(), STREAK_MIN = streakMin();
  if (!state.sessions.length) return { goal, thisWeek: 0, streak: 0, avg: null };
  state.sessions.forEach(s => { const k = weekStart(s.date).getTime(); counts.set(k, (counts.get(k) || 0) + 1); });
  const ws = weekStart(new Date()), thisWeek = counts.get(ws.getTime()) || 0;
  let streak = thisWeek >= STREAK_MIN ? 1 : 0;
  const w = new Date(ws);
  w.setDate(w.getDate() - 7);
  while ((counts.get(w.getTime()) || 0) >= STREAK_MIN) { streak++; w.setDate(w.getDate() - 7); }
  const firstWeek = weekStart(state.sessions[0].date).getTime();
  let n = 0, total = 0;
  const v = new Date(ws);
  for (let k = 0; k < 8; k++) {
    v.setDate(v.getDate() - 7);
    if (v.getTime() < firstWeek) break;
    n++; total += counts.get(v.getTime()) || 0;
  }
  return { goal, thisWeek, streak, avg: n ? total / n : null };
}

// Streak milestones and their messages. Past a year, every 13 weeks (a quarter) gets one.
const MILESTONES = [
  [2, 'Two weeks in a row', 'Two straight weeks with {n}+ workouts. That\'s how a habit starts.'],
  [4, 'A whole month!', 'You\'ve been on a streak for an entire month. Good job, keep it rolling.'],
  [8, 'Two months strong', 'Eight weeks in a row with {n}+ workouts. This is where real progress shows up.'],
  [12, 'Three months straight', 'Twelve weeks of showing up. Most people never get this far. Great work.'],
  [26, 'Half a year!', 'Six months of consistent training. That\'s a lifestyle now, not a phase.'],
  [52, 'A full year!', 'Fifty-two weeks in a row. An incredible year of training. Be proud of this one.'],
];
function milestoneFor(weeks) {
  return MILESTONES.find(([w]) => w === weeks)
    || (weeks > 52 && weeks % 13 === 0 ? [weeks, `${weeks} weeks straight`, `${Math.round(weeks / 52 * 10) / 10} years of {n}+ workouts every week. Outstanding consistency.`] : null);
}

// The milestone you've just reached and haven't been congratulated on yet. A broken streak starts the count again.
function pendingMilestone() {
  const { streak } = weekStats();
  if (streak < (state.celebrated || 0)) { state.celebrated = 0; save(); }
  const m = [...MILESTONES.map(x => x[0]), ...(streak > 52 && streak % 13 === 0 ? [streak] : [])]
    .filter(w => w <= streak).pop();
  return m && m > (state.celebrated || 0) ? milestoneFor(m) : null;
}

function celebrateHtml(m) {
  return `<div class="celebrate"><span class="ic gold">${ICON.trophy}</span><div><b>${m[1]}</b><small>${m[2].replace('{n}', streakMin())}</small></div></div>`;
}

function calendarHtml(off) {
  const now = new Date(), first = new Date(now.getFullYear(), now.getMonth() + off, 1);
  const y = first.getFullYear(), m = first.getMonth(), days = new Date(y, m + 1, 0).getDate(), lead = (first.getDay() + 6) % 7;
  const byDate = {};
  state.sessions.forEach(s => { const d = new Date(s.date); if (d.getFullYear() === y && d.getMonth() === m) (byDate[d.getDate()] ||= []).push(s); });
  const isToday = d => off === 0 && d === now.getDate();
  const cells = [...Array(lead).fill('<span></span>'), ...Array.from({ length: days }, (_, k) => {
    const d = k + 1, ss = byDate[d] || [];
    const xs = state.extras.filter(x => sameDay(x.d, new Date(y, m, d)));
    return ss.length || xs.length
      ? `<button class="cal-d ${ss.length ? 'has' : 'soft'} ${isToday(d) ? 'today' : ''}" data-action="openDay" data-t="${new Date(y, m, d, 12).getTime()}" aria-label="${d}: ${[...ss.map(s => dayLabel(s.day)), ...xs.map(x => (x.type === 'rest' ? 'Rest day' : x.kind))].join(', ')}">${d}<span class="cal-dots">${ss.map(s => `<i class="${dotCls(s.day)}"></i>`).join('')}${xs.map(x => `<i class="dot ${x.type}"></i>`).join('')}</span></button>`
      : `<span class="cal-d ${isToday(d) ? 'today' : ''}">${d}</span>`;
  })].join('');
  const st = weekStats();
  return `<section class="card">
    <div class="row between"><button class="mv" data-action="calMonth" data-dir="-1" aria-label="Previous month">${ICON.mvUp.replace('M6 15l6-6 6 6', 'M15 6l-6 6 6 6')}</button>
      <h3>${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3>
      <button class="mv" data-action="calMonth" data-dir="1" ${off >= 0 ? 'disabled' : ''} aria-label="Next month">${ICON.mvUp.replace('M6 15l6-6 6 6', 'M9 6l6 6-6 6')}</button></div>
    <div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<span class="cal-h">${d}</span>`).join('')}${cells}</div>
    <div class="stats3 cal-stats">
      <div><b>${st.thisWeek}/${st.goal}</b><small>this week</small></div>
      <div><b>${st.streak}</b><small>week streak (${streakMin()}+ a week)</small></div>
      <div><b>${st.avg == null ? '–' : fmt(Math.round(st.avg * 10) / 10)}</b><small>per week, last 8</small></div>
    </div>
    <div class="legend"><span><i class="dot cardio"></i>Cardio</span><span><i class="dot rest"></i>Rest day</span></div>
    <button class="btn block small" data-action="monthSummary">${first.toLocaleDateString(undefined, { month: 'long' })} summary</button>
  </section>`;
}

// A month in review: sessions, consistency, weight gains, records, muscle balance and energy.
function monthSummaryHtml(off) {
  const now = new Date(), from = new Date(now.getFullYear(), now.getMonth() + off, 1), to = new Date(from.getFullYear(), from.getMonth() + 1, 1);
  const inMonth = d => { const t = new Date(d).getTime(); return t >= from.getTime() && t < to.getTime(); };
  const ss = state.sessions.filter(s => inMonth(s.date));
  const title = from.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  if (!ss.length) return `<h2>${title}</h2><p class="empty">No workouts this month.</p>`;
  const weeks = Math.max(1, ((Math.min(to, now) - from) / DAY_MS) / 7);
  // Sessions per day, in the order they first appear (works across programs if you switched mid-month).
  const byDay = [...new Set(ss.map(s => s.day))].map(d => `${ss.filter(s => s.day === d).length} ${dayLabel(d)}`).join(' · ');
  const vol = ss.reduce((t, s) => t + sessionVolume(s), 0);
  const mins = ss.filter(s => s.start).map(s => (new Date(s.date) - s.start) / 60000).filter(m => m > 1 && m < 300);
  const gains = state.exercises.map(e => {
    const inM = e.log.filter(l => inMonth(l.d));
    if (!inM.length) return null;
    const before = [...e.log].reverse().find(l => new Date(l.d) < from) || e.log[0];
    const end = inM[inM.length - 1].w, start = before.w;
    const better = isAssist(e) ? start - end : end - start;
    return better > 0 ? { e, start, end, pct: start ? Math.abs(end - start) / start : 0 } : null;
  }).filter(Boolean).sort((a, b) => b.pct - a.pct);
  const ups = state.exercises.reduce((n, e) => n + e.log.filter(l => l.why === 'up' && inMonth(l.d)).length, 0);
  const prs = ss.flatMap(s => s.prs || []);
  const sets = Object.keys(MUSCLES).map(m => ({ m, perWeek: 0 }));
  ss.forEach(s => s.entries.forEach(en => {
    const mm = musclesOf(en.exId, en.name), n = en.sets.filter(x => x.done).length;
    if (!mm) return;
    sets.forEach(x => { if (mm.p.includes(x.m)) x.perWeek += n / weeks; else if (mm.s.includes(x.m)) x.perWeek += n / 2 / weeks; });
  }));
  const trained = sets.filter(x => x.perWeek > 0).sort((a, b) => b.perWeek - a.perWeek);
  const under = sets.filter(x => programMuscles().includes(x.m) && x.perWeek < 10).sort((a, b) => a.perWeek - b.perWeek);
  const en = ss.filter(s => s.energy);
  const avgE = en.length ? en.reduce((t, s) => t + s.energy, 0) / en.length : null;
  return `
  <h2>${title}</h2>
  <p class="sub">Your month in review</p>
  <div class="tiles" style="margin-top:12px">
    <div class="tile"><small>Workouts</small><b>${ss.length}</b></div>
    <div class="tile"><small>Per week</small><b>${fmt(Math.round(ss.length / weeks * 10) / 10)}</b></div>
    <div class="tile"><small>Weight increases</small><b>${ups}</b></div>
    <div class="tile"><small>Lifted</small><b>${bigKg(vol)}</b></div>
  </div>
  <p class="hint">${byDay}${mins.length ? ` · about ${Math.round(mins.reduce((a, b) => a + b, 0) / mins.length)} min a session` : ''}</p>
  ${(() => {
    const xs = state.extras.filter(x => inMonth(x.d)), cm = xs.reduce((t, x) => t + (x.mins || 0), 0), rd = xs.filter(x => x.type === 'rest').length;
    return xs.length ? `<p class="hint" style="margin-top:4px">${[cm && `${cm} min of cardio`, rd && `${rd} rest day${rd > 1 ? 's' : ''} logged`].filter(Boolean).join(' · ')}</p>` : '';
  })()}
  ${gains.length ? `<h3 class="sum-h">Biggest gains</h3><div class="detail">${gains.slice(0, 5).map(g => `<div class="line"><div><b>${esc(g.e.name)}</b></div><span>${wt(g.e, g.start)} → ${wt(g.e, g.end)}${g.pct ? ` <span class="up-txt">${isAssist(g.e) ? '−' : '+'}${Math.round(g.pct * 100)}%</span>` : ''}</span></div>`).join('')}</div>` : ''}
  ${prs.length ? `<h3 class="sum-h">${prs.length} personal record${prs.length > 1 ? 's' : ''}</h3><div class="detail">${prs.slice(0, 8).map(p => `<div class="line"><div><b>${esc(p.name)}</b><small>${esc(p.text)}</small></div></div>`).join('')}</div>` : ''}
  <h3 class="sum-h">Muscle balance (sets a week)</h3>
  <p class="hint" style="margin-top:4px">Most: ${trained.slice(0, 3).map(x => `${MUSCLES[x.m]} ${fmt(Math.round(x.perWeek))}`).join(' · ') || '–'}</p>
  ${under.length ? `<p class="hint" style="margin-top:4px">Under 10: ${under.slice(0, 4).map(x => `${MUSCLES[x.m]} ${fmt(Math.round(x.perWeek))}`).join(' · ')}</p>` : '<p class="hint" style="margin-top:4px">Every main muscle averaged 10+ sets a week.</p>'}
  ${avgE ? `<h3 class="sum-h">Energy</h3><p class="hint" style="margin-top:4px">Average: <b>${ENERGY[Math.round(avgE) - 1]}</b> across ${en.length} rated session${en.length > 1 ? 's' : ''}.</p>` : ''}
  <button class="btn primary block" data-action="shareMonth">Summary picture</button>`;
}

function sessionDetailHtml(s) {
  return `
  <h2><span class="${dotCls(s.day)}"></span> ${slot(s.day).title}</h2>
  <p class="sub">${dLong(s.date)} · ${s.test ? 'AMRAP test' : 'Volume day'} · ${kg(sessionVolume(s))}</p>
  ${shareCta(s)}
  <div class="detail">${s.entries.map(en => `
    <div class="line"><div><b>${esc(en.name)}</b><small>${en.sets.filter(x => x.done).map(x => x.reps).join(' · ') || 'not done'}${isBW(unitSrc(en)) ? ` ${repUnit(unitSrc(en))}` : ''}${en.amrap ? ' (last set AMRAP)' : ''}</small></div>
    <span>${isBW(unitSrc(en)) ? 'Bodyweight' : wt(unitSrc(en), en.weight)}</span></div>`).join('')}
  </div>
  ${s.energy || s.note ? `<p class="hint">${s.energy ? `Energy: <b>${ENERGY[s.energy - 1]}</b>` : ''}${s.energy && s.note ? ' · ' : ''}${s.note ? esc(s.note) : ''}</p>` : ''}
  ${prsHtml(s)}
  ${s.outcomes.length ? `<ul class="outcomes">${s.outcomes.map(outcomeLi).join('')}</ul>` : ''}
  <button class="btn block" data-action="editSession" data-id="${s.id}">Edit workout</button>
  <button class="btn ghost block danger-text" data-action="deleteSession" data-id="${s.id}">Delete workout</button>`;
}

function editSessionHtml(s) {
  return `
  <h2>Edit workout</h2>
  <p class="sub">${dLong(s.date)} · leave a set blank if you didn't do it</p>
  ${s.entries.map((en, i) => `
    <div class="edit-en">
      <div class="ex-top"><b>${esc(en.name)}</b>
        ${isBW(unitSrc(en)) ? '' : `<label class="wt-in"><input type="number" inputmode="decimal" step="0.5" min="0" value="${en.weight}" data-es="${i}" data-k="w" aria-label="Weight"><em>${unitLabel(unitSrc(en))}</em></label>`}</div>
      <div class="edit-sets">${en.sets.map((st, j) => `
        <label class="reps"><input type="number" inputmode="numeric" min="0" value="${st.done ? st.reps : ''}" data-es="${i}" data-k="r" data-s="${j}"
          aria-label="Set ${j + 1} reps"><em>${en.amrap && j === en.sets.length - 1 ? 'AMRAP' : `set ${j + 1}`}</em></label>`).join('')}</div>
    </div>`).join('')}
  <div class="form">
    <label class="field">Energy<select id="fEnergy"><option value="">Not rated</option>${ENERGY.map((l, k) => `<option value="${k + 1}" ${s.energy === k + 1 ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="field full">Note<textarea id="fSessNote" rows="2">${esc(s.note || '')}</textarea></label>
  </div>
  <button class="btn primary block" data-action="saveSession" data-id="${s.id}">Save changes</button>`;
}

// Applies edits to a finished workout. If it's still the latest workout for an exercise, its weight change is redone
// from the corrected AMRAP; if later workouts already built on it, only the log is corrected.
function saveSession(s) {
  for (const inp of document.querySelectorAll('[data-es][data-k="w"]')) {
    const en = s.entries[inp.dataset.es], msg = jumpWarning(unitSrc(en), en.weight, nonNeg(inp.value));
    if (msg && !confirm(`${en.name}: ${msg}`)) return false;
  }
  s.energy = Number($('#fEnergy')?.value) || undefined;
  s.note = $('#fSessNote')?.value.trim() || undefined;
  document.querySelectorAll('[data-es]').forEach(inp => {
    const en = s.entries[inp.dataset.es];
    if (inp.dataset.k === 'w') en.weight = nonNeg(inp.value);
    else {
      const st = en.sets[inp.dataset.s];
      st.done = inp.value !== '';
      st.reps = nonNeg(inp.value);
    }
  });
  const t = new Date(s.date).getTime();
  let frozen = 0;
  s.outcomes = s.outcomes.map(o => {
    const en = s.entries.find(x => x.exId === o.exId), ex = byId(o.exId);
    if (!en || !ex) return o;
    const last = en.sets[en.sets.length - 1];
    const bw = isBW(ex), prescribed = en.reps ?? o.prescribed ?? ex.reps;
    const base = { ...o, from: bw ? prescribed : en.weight };
    const later = state.sessions.some(x => new Date(x.date).getTime() > t && x.entries.some(y => y.exId === o.exId));
    const pe = { weight: en.weight, reps: prescribed, target: en.target, inc: stepOf(ex), prog: progOf(ex) };
    const next = last.done ? progressFor(pe, last.reps) : { status: 'skipped', to: base.from };
    if (later) { frozen++; return { ...base, status: next.status, reps: last.reps, to: next.to }; }
    // Undo what this workout changed, then apply the corrected result.
    while (ex.log.length > 1 && ex.log[ex.log.length - 1].d === s.date) ex.log.pop();
    const prev = ex.log[ex.log.length - 1]?.w ?? base.from;
    if (bw) { ex.reps = prev; ex.target = prev + gapOf(ex); } else ex.weight = prev;
    if (next.status !== 'hold' && next.status !== 'skipped') setLevel(ex, next.to, next.status, new Date(s.date));
    else if (!bw && en.weight !== ex.weight) setWeight(ex, en.weight, 'edit', new Date(s.date));
    ex.misses = next.status === 'hold' ? Math.max(1, ex.misses || 0) : 0;
    return { ...base, status: next.status, reps: last.reps, to: levelOf(ex), misses: ex.misses };
  });
  s.prs = findPRs(s, state.sessions.filter(x => new Date(x.date).getTime() < t));
  save();
  toast(frozen ? 'Saved. Later workouts already set the current weights, so those stay as they are.' : 'Workout updated');
}

// One line describing an exercise's numbers, for lists.
const exLine = e => `${isBW(e) ? (progOf(e) === 'time' ? 'Hold' : 'Bodyweight') : e.weight == null ? 'No weight yet' : wt(e, e.weight)} · ${rx(e)} · ${e.amrap ? `up from ${e.target} ${repUnit(e)}` : 'no AMRAP'}`;

function viewProgram() {
  setTitle('Program');
  const p = prog(), id = state.settings.program;
  const d = DAYS_NOW().includes(ui.progDay) ? ui.progDay : DAYS_NOW()[0];
  const plan = planList(d);
  const lib = state.exercises.filter(e => !e.hidden);
  return `
  <section class="card">
    <div class="row between"><div><small class="muted">Your program</small><h2 style="margin-top:2px">${p.name}</h2></div>
      <span class="prog-days big">${p.days.map(x => `<i class="${dotCls(x)}"></i>`).join('')}</span></div>
    <p class="hint">${freqText(id, sessionsPerWeek())}.</p>
    ${sessionsSeg('sessions') ? `<div style="margin-top:12px">${sessionsSeg('sessions')}</div>` : ''}
    <details class="more"><summary>Change program</summary>
      <p class="hint">Your weights, history and records all carry over. Each program keeps its own plans, so switching back later picks up where you left off.</p>
      <div class="prog-grid" style="margin-top:12px">${programCards(id, 'programSheet')}</div>
    </details>
  </section>

  <h3 class="month">Plans</h3>
  <div class="seg days ${DAYS_NOW().length > 3 ? 'many' : ''}">${DAYS_NOW().map(x => `<button data-action="progDay" data-day="${x}" class="${x === d ? 'on' : ''}" style="${dayVars(x)}"><span class="${dotCls(x)}"></span>${dayLabel(x)}</button>`).join('')}</div>
  <section class="card">
    <div class="row between"><div><h3>${slot(d).title}</h3><p class="sub">${slot(d).focus} · about ${estimateMin(plan)} min</p></div></div>
    <ul class="exlist" style="margin-top:8px">${plan.map((e, i) => `<li>
      <button class="open" data-action="editEx" data-id="${e.id}"><b>${esc(e.name)}</b><small>${exLine(e)}</small></button>
      <span class="mvs">
        <button class="mv" data-action="planMove" data-day="${d}" data-id="${e.id}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move up">${ICON.mvUp}</button>
        <button class="mv" data-action="planMove" data-day="${d}" data-id="${e.id}" data-dir="1" ${i === plan.length - 1 ? 'disabled' : ''} aria-label="Move down">${ICON.mvDown}</button>
        <button class="mv" data-action="planRemove" data-day="${d}" data-id="${e.id}" aria-label="Remove from this day">×</button>
      </span>
    </li>`).join('') || '<li><p class="empty">Nothing in this day\'s plan yet.</p></li>'}</ul>
    <div class="btnrow" style="margin-top:10px">
      <button class="btn small" data-action="planAddSheet" data-day="${d}">+ Add to ${dayLabel(d)}</button>
      <button class="btn small ghost" data-action="resetPlan" data-day="${d}">Reset to default</button>
    </div>
  </section>

  <h3 class="month">Exercise library</h3>
  <section class="card">
    <p class="hint" style="margin-top:0">Every exercise, with its own weight and settings. An exercise used on several days, or in several programs, shares one weight.</p>
    ${REGIONS.map(r => {
      const xs = lib.filter(e => regionOf(e) === r);
      return xs.length ? `<details class="more lib"><summary>${r} <small class="muted">${xs.length}</small></summary>
        <ul class="exlist">${xs.map(e => `<li><button class="open" data-action="editEx" data-id="${e.id}"><b>${esc(e.name)}</b>
          <small>${exLine(e)}${DAYS_NOW().filter(x => planIds(x).includes(e.id)).map(x => ` · <span class="tag">${dayLabel(x)}</span>`).join('')}</small></button></li>`).join('')}</ul></details>` : '';
    }).join('')}
    <button class="btn block small" data-action="addEx">+ New exercise</button>
  </section>`;
}

// Preview of a program before switching: its days, what each trains, its default plan, and the weekly options.
function programSheetHtml(id) {
  const p = PROGRAMS[id], current = id === state.settings.program;
  const n = current ? sessionsPerWeek() : p.def;
  return `
  <h2>${p.name}</h2>
  <p class="sub">${p.about}</p>
  <div class="detail">${p.days.map(d => {
    const names = (state.plans[planKey(d, id)] || []).map(byId).filter(e => e && !e.hidden).map(e => e.name);
    const list = names.length ? names : (DEFAULT_PLANS[planKey(d, id)] || []).map(nm => resolveName(nm)?.name || nm);
    return `<div class="line"><div><b><span class="${dotCls(d)}"></span> ${slot(d).title}</b><small>${esc(list.join(', '))}</small></div></div>`;
  }).join('')}</div>
  <p class="hint">${p.sessions.length > 1 ? `Run ${p.sessions.join(' or ')} days a week.` : `${p.sessions[0]} days a week.`} ${muscleFreq(id, p.def) < 2
    ? 'Each muscle gets one session a week. Training a muscle about twice a week tends to build more muscle than once, though total weekly sets matter most; the weekly set check helps keep those up.'
    : `At ${p.def} days each muscle gets about ${muscleFreq(id, p.def)} sessions a week, which tends to suit muscle growth.`}</p>
  ${current ? '<p class="hint"><b>This is your current program.</b></p>'
    : `<div class="btnrow" style="margin-top:12px">${p.sessions.map(v => `<button class="btn ${v === n ? 'primary' : ''}" data-action="switchProgram" data-p="${id}" data-n="${v}">Switch · ${v} days</button>`).join('')}</div>
    <p class="hint">Weights, history, records and goals all carry over.</p>`}`;
}

function howHtml() {
  const ex = { weight: 60, reps: 8, target: 12, inc: 2.5 };
  const rows = [6, 7, 8, 10, 12, 13, 14, 15, 18].map(r => {
    const n = progression(ex, r);
    const label = { up: `+${fmt(r2(n.to - ex.weight))}`, hold: 'same', down: `−${fmt(r2(ex.weight - n.to))}` }[n.status];
    return `<tr><td>${r}</td><td>${fmt(n.to)} kg</td><td class="${n.status === 'up' ? 'up-txt' : 'muted'}">${label}</td></tr>`;
  }).join('');
  return `
  <h2>How progression works</h2>
  <p class="hint">On test days your last set of each exercise is AMRAP. The reps you get decide next session's weight, and the further you are from the target, the bigger the change.</p>
  <ul class="how">
    <li><b>Target or more:</b> the weight goes up. Zeed estimates your max from the set and picks the weight you'd hit for the middle of your rep range. More reps means a bigger jump, and the minimum is one increment.</li>
    <li><b>Between prescribed reps and target:</b> same weight. Beat the reps next time.</li>
    <li><b>Fewer than prescribed:</b> too heavy, so it drops to a weight you can do for the prescribed reps.</li>
    <li><b>Bodyweight moves</b> (push-ups, dips, pull-ups, chin-ups) progress by reps, and planks by seconds. Hit the target and next time's reps per set become about 75% of your AMRAP (at least +1), which keeps working sets 2–3 reps short of failure. When the reps get high, switch the exercise to <b>Weighted</b> and it progresses by added weight instead.</li>
    <li><b>Stalled:</b> after ${state.settings.deloadAfter || 'several'} holds in a row it deloads ${state.settings.deloadPct}% so you can build back up.</li>
  </ul>
  <h3 style="margin-top:16px">Example: 60 kg, 3 × 8, target 12</h3>
  <table class="lifts" style="margin-top:8px"><thead><tr><th>AMRAP reps</th><th>Next time</th><th>Change</th></tr></thead><tbody>${rows}</tbody></table>
  <h3 style="margin-top:18px">Why this works</h3>
  <ul class="how">
    <li>This follows <b>APRE</b> (autoregulatory progressive resistance exercise), where the reps on a max-reps set set the next load in bands. In a 6-week study of college football players, APRE produced bigger bench and squat gains than linear periodization (Mann et al., 2010).</li>
    <li>Adjusting load to performance (autoregulation) has done as well as or better than fixed percentages in reviews (Zhang et al., 2021; Hickmott et al., 2022). In a 12-week squat study it beat fixed loading (Graham &amp; Cleather).</li>
    <li>Rest: with <b>Auto</b> the timer gives 3 min on squat, deadlift and bench, 2–2.5 min on other compounds and 1.5 min on isolation work. In trained men, 3 min rests built more strength and muscle than 1 min (Schoenfeld et al., 2016), and ACSM guidelines recommend 2–3 min for big multi-joint lifts.</li>
    <li>Max estimates from rep counts get less accurate past about 10 reps (Reynolds et al., 2006). Reps beyond ${EST_REP_CAP} (or 3 past a high target) aren't counted, and because the AMRAP comes after your other sets, the estimate errs low. If you're still underloaded, the next test moves you up again.</li>
  </ul>
  <button class="btn primary block" data-action="closeSheet">Got it</button>`;
}

function editExHtml(e) {
  return `
  <h2>${e.name === 'New exercise' && !e.log.length ? 'New exercise' : 'Edit exercise'}</h2>
  ${variantOf(e) ? `<div class="eq-line">${variantToggle(e, 'edit')}</div>` : ''}
  <div class="form">
    <label class="field full">Name<input id="fName" value="${esc(e.name)}" autocomplete="off"></label>
    <div class="field full">In your ${esc(prog().name)} plan for
      <span class="chips">${DAYS_NOW().map(d => `<label class="chip"><input type="checkbox" data-plan-day="${d}" ${planIds(d).includes(e.id) ? 'checked' : ''}><span><i class="${dotCls(d)}"></i>${dayLabel(d)}</span></label>`).join('')}</span></div>
    <label class="field">Progresses by<select id="fProg">${[['weight', 'Weight'], ['reps', 'Reps (bodyweight)'], ['time', 'Hold time'], ['assist', 'Assistance (lower is better)']].map(([v, l]) => `<option value="${v}" ${progOf(e) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    ${isBW(e) ? '' : `
    <label class="field">Units<select id="fUnit">${['kg', 'lb'].map(u => `<option value="${u}" ${unitOf(e) === u ? 'selected' : ''}>${u === 'kg' ? 'Kilograms (kg)' : 'Pounds (lb)'}</option>`).join('')}</select></label>
    <label class="field">Weight logged as<select id="fLoad">${[['single', 'One weight'], ['each', 'Per dumbbell'], ['total', 'Both dumbbells total']].map(([v, l]) => `<option value="${v}" ${loadOf(e) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <p class="hint full" style="margin:0">Changing units or per dumbbell/total converts this exercise's history too. Increases are per dumbbell, so logging totals doubles each jump.</p>
    <label class="field">Current weight (${unitLabel(e)})<input id="fWeight" type="number" inputmode="decimal" step="0.5" min="0" value="${e.weight ?? ''}"></label>`}
    <label class="field">Sets<input id="fSets" type="number" inputmode="numeric" min="1" max="10" value="${e.sets}"></label>
    <label class="field">${progOf(e) === 'time' ? 'Seconds' : 'Reps'} per set<input id="fReps" type="number" inputmode="numeric" min="1" value="${e.reps}"></label>
    <label class="toggle"><span>AMRAP last set on test days<small>Turn off for exercises you don't want to progress automatically.</small></span><input id="fAmrap" type="checkbox" ${e.amrap ? 'checked' : ''}></label>
    <label class="field">Move up at (${repUnit(e)})<input id="fTarget" type="number" inputmode="numeric" min="1" value="${e.target}"></label>
    ${isBW(e) ? '' : `<label class="field">Increase by (${unitOf(e)}${loadOf(e) === 'single' ? '' : ' per dumbbell'})<input id="fInc" type="number" inputmode="decimal" step="0.25" min="0" value="${e.inc}"></label>`}
    <label class="field">Rest between sets<select id="fRest">${[60, 90, 120, 150, 180, 240].map(v => `<option value="${v}" ${v === (e.rest || 120) ? 'selected' : ''}>${mmss(v)}</option>`).join('')}</select></label>
    ${isBW(e) || isAssist(e) ? '' : `<label class="toggle"><span>Uses a barbell<small>Shows which plates to load on each side.</small></span><input id="fBar" type="checkbox" ${isBar(e) ? 'checked' : ''}></label>`}
    ${MUSCLE_MAP[e.name] && !e.muscles ? '' : `<label class="field full">Main muscle (for the body map)<select id="fMuscle">
      <option value="">None</option>${Object.entries(MUSCLES).map(([k, v]) => `<option value="${k}" ${e.muscles?.p[0] === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label class="field full">Library group (used if no main muscle is set)<select id="fRegion">${REGIONS.map(r => `<option ${regionOf(e) === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>`}
    <label class="field full">Note<textarea id="fNote" rows="2" placeholder="Seat height, grip, cues…">${esc(e.note || '')}</textarea></label>
  </div>
  <button class="btn primary block" data-action="saveEx" data-id="${e.id}">Save</button>
  <button class="btn ghost block danger-text" data-action="deleteEx" data-id="${e.id}">Delete exercise</button>`;
}

/* ---------- progress / analytics ---------- */

function exerciseSeries(ex) {
  const weight = ex.log.map(l => ({ x: new Date(l.d).getTime(), y: l.w, why: l.why }));
  if (weight.length && Date.now() - weight[weight.length - 1].x > DAY_MS / 2) {
    weight.push({ x: Date.now(), y: levelOf(ex), why: 'now' });
  }
  const amrap = [], e1rm = [];
  for (const s of state.sessions) {
    const en = s.entries.find(x => x.exId === ex.id);
    if (!en) continue;
    const t = new Date(s.date).getTime();
    const last = en.sets[en.sets.length - 1];
    if (en.amrap && last.done) amrap.push({ x: t, y: last.reps, target: en.target, w: en.weight });
    if (isBW(ex) || isAssist(ex)) {
      // Bodyweight and assisted: chart the best set instead of an estimated max.
      const top = Math.max(0, ...en.sets.filter(x => x.done).map(x => x.reps));
      if (top > 0) e1rm.push({ x: t, y: top });
      continue;
    }
    const best = en.sets.filter(x => x.done && x.reps > 0 && x.reps <= 20).reduce((m, x) => Math.max(m, epley(en.weight, x.reps)), 0);
    if (best > 0 && en.weight > 0) e1rm.push({ x: t, y: r2(best) });
  }
  return { weight, amrap, e1rm };
}

// Weight lifted per week, split by the current program's days. Days from a program you used before share colours
// with the current ones, so they're folded into one grey "Earlier program" stack. `days` lists what appears, in order.
const OTHER = '_other';
const volColor = d => (d === OTHER ? 'var(--line)' : dayColor(d));
const volLabel = d => (d === OTHER ? 'Earlier program' : dayLabel(d));
function weeklyVolume(weeks = 10) {
  const ws = weekStart(new Date()).getTime();
  const cols = Array.from({ length: weeks }, (_, i) => ({ x: ws - (weeks - 1 - i) * 7 * DAY_MS, parts: {} }));
  const seen = new Set();
  for (const s of state.sessions) {
    const t = weekStart(s.date).getTime();
    const c = cols.find(c => Math.abs(c.x - t) < DAY_MS);
    if (!c) continue;
    const k = DAYS_NOW().includes(s.day) ? s.day : OTHER;
    c.parts[k] = (c.parts[k] || 0) + Math.round(inUnits(sessionVolume(s)));
    seen.add(k);
  }
  const days = [...(seen.has(OTHER) ? [OTHER] : []), ...DAYS_NOW().filter(d => seen.has(d))];
  cols.forEach(c => { c.total = Object.values(c.parts).reduce((a, b) => a + b, 0); });
  return { cols, days };
}

function viewProgress() {
  setTitle('Progress');
  // Only exercises you've set a weight for or trained; a switched-away version only if you actually trained it.
  const trained = new Set(state.sessions.flatMap(s => s.entries.map(en => en.exId)));
  const tracked = state.exercises.filter(e => e.log.length && (!e.hidden || trained.has(e.id)));
  if (!ui.exId || !tracked.some(e => e.id === ui.exId)) {
    const withData = tracked.find(e => state.sessions.some(s => s.entries.some(en => en.exId === e.id)));
    ui.exId = (withData || tracked[0] || {}).id;
  }
  const ex = byId(ui.exId);
  const ups = state.exercises.reduce((n, e) => n + e.log.filter(l => l.why === 'up').length, 0);
  const tests = state.sessions.flatMap(s => s.outcomes.filter(o => o.status !== 'skipped'));
  const hitRate = tests.length ? Math.round(100 * tests.filter(o => o.status === 'up').length / tests.length) : null;
  const weekAgo = Date.now() - 7 * DAY_MS;
  const vol7 = state.sessions.filter(s => new Date(s.date).getTime() >= weekAgo).reduce((t, s) => t + sessionVolume(s), 0);

  const tiles = `
  <div class="tiles">
    <div class="tile"><small>Workouts</small><b>${state.sessions.length}</b></div>
    <div class="tile"><small>Weight increases</small><b>${ups}</b></div>
    <div class="tile"><small>AMRAP hit rate</small><b>${hitRate === null ? '–' : hitRate + '%'}</b></div>
    <div class="tile"><small>Lifted, last 7 days</small><b>${bigKg(vol7)}</b></div>
  </div>`;
  if (!ex) return tiles + muscleCard();

  const bw = isBW(ex), u = repUnit(ex);
  const start = ex.log.length ? ex.log[0].w : levelOf(ex);
  const change = start > 0 ? Math.round(100 * (levelOf(ex) - start) / start) : null;

  return `${tiles}
  ${muscleCard()}
  <div class="picker">
    <select class="pick" data-bind="pickEx" aria-label="Exercise">${exerciseOptions(tracked, ex.id)}</select>
  </div>
  <div class="headline"><b>${wt(ex, levelOf(ex))}${bw ? ' per set' : ''}</b>
    <span>${unitOf(ex) === 'lb' && !bw && units() === 'kg' ? `(${fmt(Math.round(toKg(ex, ex.weight) * 10) / 10)} kg) ` : ''}${change === null ? `current working ${bw ? u : 'weight'}` : `from ${wt(ex, start)}${change ? `, <span class="up-txt">${change > 0 ? '+' : ''}${change}%</span>` : ''}`}</span></div>

  ${(() => {
    const g = goalFor(ex.id), i = g && goalInfo(g);
    return `<div class="goal-line"><span>Next step: <b>${wt(ex, nextLevel(ex))}</b>${i && !i.done ? ` · goal ${wt(ex, g.target)}` : i ? ' · goal reached' : ''}</span>
      <button class="btn small" data-action="goalSheet" data-id="${ex.id}">See path</button></div>`;
  })()}
  <section class="card chart-card"><h3>${bw ? (u === 's' ? 'Hold per set' : 'Reps per set') : isAssist(ex) ? 'Assistance' : 'Working weight'}</h3><p class="sub">${isAssist(ex) ? 'Steps down each time you hit the AMRAP target. Lower is better.' : 'Steps up each time you hit the AMRAP target'}</p><div class="chart" id="cWeight"></div></section>
  <section class="card chart-card"><h3>${u === 's' ? 'Max hold' : 'AMRAP reps'}</h3><p class="sub">Last set on test days against the target</p><div class="chart" id="cAmrap"></div>
    <div class="legend"><span><i style="background:var(--accent)"></i>Target hit</span><span><i style="background:var(--muted);opacity:.45"></i>Missed</span><span><i style="height:0;border-top:2px dashed var(--text-2);border-radius:0"></i>Target</span></div></section>
  <section class="card chart-card"><h3>${bw || isAssist(ex) ? 'Best set' : 'Estimated 1-rep max'}</h3><p class="sub">${bw || isAssist(ex) ? `Most ${u === 's' ? 'seconds' : 'reps'} in one set each session` : 'Best set each session (Epley formula)'}</p><div class="chart" id="cE1rm"></div></section>
  <section class="card chart-card"><h3>Weekly volume</h3><p class="sub">Weight × reps across all exercises, last 10 weeks</p><div class="chart" id="cVol"></div>
    <div class="legend">${weeklyVolume().days.map(d => `<span><i style="background:${volColor(d)}"></i>${volLabel(d)}</span>`).join('')}</div></section>

  <section class="card"><h3>All lifts</h3>
    <table class="lifts"><thead><tr><th>Exercise</th><th>Start</th><th>Now</th><th>Change</th></tr></thead><tbody>
    ${tracked.map(e => {
      const s0 = e.log[0].w;
      const diff = r2((levelOf(e) || 0) - (s0 || 0));
      const tag = isBW(e) ? repUnit(e) : unitOf(e) === 'lb' ? 'lb' : '';
      return `<tr class="${e.id === ex.id ? 'sel' : ''}" data-action="pickExRow" data-id="${e.id}"><td>${esc(e.name)}${tag ? ` <small class="muted">${tag}</small>` : ''}</td>
        <td>${fmt(s0 || 0)}</td><td>${fmt(levelOf(e) || 0)}</td><td class="${diff > 0 ? 'up-txt' : 'muted'}">${diff > 0 ? '+' : ''}${fmt(diff)}</td></tr>`;
    }).join('')}
    </tbody></table></section>
  ${recordsCard()}
  <p class="hint" style="text-align:center">Strength level and bodyweight are on your <a href="#" data-action="tab" data-tab="profile">Profile</a>.</p>`;
}

/* Strength levels: best estimated max ÷ bodyweight, against the bodyweight multiples used by common strength
 * standards (beginner to elite). A rough guide to where you stand, not a test result. */
const STANDARDS = {
  men: { 'Back Squat': [0.75, 1, 1.5, 2, 2.5], 'Barbell Bench Press': [0.5, 0.75, 1, 1.5, 2], 'Deadlift': [1, 1.25, 1.75, 2.5, 3], 'Overhead Press': [0.35, 0.55, 0.75, 1, 1.25] },
  women: { 'Back Squat': [0.5, 0.75, 1.25, 1.5, 2], 'Barbell Bench Press': [0.25, 0.5, 0.75, 1, 1.5], 'Deadlift': [0.5, 1, 1.25, 1.75, 2.5], 'Overhead Press': [0.2, 0.35, 0.5, 0.75, 1] },
};
const LEVELS = ['Beginner', 'Novice', 'Intermediate', 'Advanced', 'Elite'];

function strengthCard() {
  const bw = latestBW(), pick = state.settings.standards;
  const seg = `<div class="seg mini">${[['men', "Men's"], ['women', "Women's"]].map(([v, l]) => `<button data-action="standards" data-v="${v}" class="${pick === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  let body;
  if (!bw) body = '<p class="hint">Log your bodyweight below to see where your squat, bench, deadlift and overhead press stand.</p>';
  else if (!pick) body = '<p class="hint">Choose which standards to compare against.</p>';
  else {
    const rows = Object.entries(STANDARDS[pick]).map(([name, th]) => {
      const ex = state.exercises.find(e => e.name === name);
      const best = ex && bestsFor(ex.id, state.sessions).e1rm;
      if (!best) return '';
      const ratio = toKg(ex, best) / bw;
      const lvl = th.filter(t => ratio >= t).length - 1;
      const next = th[lvl + 1];
      const lo = lvl >= 0 ? th[lvl] : 0, pct = next ? Math.min(100, (ratio - lo) / (next - lo) * 100) : 100;
      return `<div class="lvl"><div class="row between"><b>${esc(name)}</b><span>${ratio.toFixed(2)}× · <b>${lvl >= 0 ? LEVELS[lvl] : 'Below beginner'}</b></span></div>
        <div class="lvlbar"><span style="width:${pct}%"></span></div>
        <small>${next ? `${LEVELS[lvl + 1]} at ${next}× (about ${wt(ex, Math.round(next * bw / (unitOf(ex) === 'lb' ? LB : 1)))} estimated max)` : 'Top level reached'}</small></div>`;
    }).join('');
    body = rows || '<p class="hint">Do a test day with squat, bench, deadlift or overhead press to see your level.</p>';
  }
  return `<section class="card"><div class="row between"><h3>Strength level</h3>${seg}</div>${body}
    ${bw && pick ? '<p class="hint">Estimated max divided by your latest bodyweight, compared with the bodyweight multiples common strength standards use. A rough guide.</p>' : ''}</section>`;
}

const latestBW = () => state.body.length ? state.body[state.body.length - 1].w : null;

function recordsCard() {
  const bw = latestBW();
  const rows = state.exercises.map(e => ({ e, b: bestsFor(e.id, state.sessions) })).filter(r => r.b.sets.length)
    .sort((a, b) => (b.e.kind === 'main') - (a.e.kind === 'main'));
  if (!rows.length) return '';
  return `<section class="card"><h3>Records</h3>
    <table class="lifts"><thead><tr><th>Exercise</th><th>Heaviest</th><th>Est. max</th>${bw ? '<th>× body</th>' : ''}</tr></thead><tbody>
    ${rows.map(({ e, b }) => `<tr><td>${esc(e.name)}${unitOf(e) === 'lb' && !isBW(e) ? ' <small class="muted">lb</small>' : ''}</td>
      ${isBW(e) ? `<td>${b.maxReps} ${repUnit(e)}</td><td>–</td>`
        : isAssist(e) ? `<td>${fmt(Math.min(...b.sets.map(x => x.w)))} assist</td><td>–</td>`
        : `<td>${fmt(b.heavy)} × ${b.heavyReps}</td><td>${fmt(Math.round(b.e1rm))}</td>`}
      ${bw ? `<td>${e.kind === 'main' && !isBW(e) ? `${(toKg(e, b.e1rm) / bw).toFixed(2)}×` : '–'}</td>` : ''}</tr>`).join('')}
    </tbody></table>
    ${bw ? '<p class="hint">× body is estimated max divided by your latest bodyweight, shown for squat, deadlift and bench.</p>' : ''}</section>`;
}

function bodyCard() {
  const bw = latestBW(), first = state.body[0]?.w;
  const today = new Date().toISOString().slice(0, 10);
  const loggedToday = state.body.some(x => x.d.slice(0, 10) === today);
  const diff = bw && first ? r2(bw - first) : 0;
  return `<section class="card chart-card"><h3>Bodyweight</h3>
    ${bw ? `<div class="pstats bw3">
      <div><b>${kg(first)}</b><small>start · ${dShort(state.body[0].d)}</small></div>
      <div><b>${kg(bw)}</b><small>now</small></div>
      <div><b>${diff > 0 ? '+' : diff < 0 ? '−' : ''}${fmt(r1(inUnits(Math.abs(diff))))} ${units()}</b><small>change</small></div>
    </div>` : '<p class="sub">Weigh in now and then, ideally in the morning</p>'}
    ${state.body.length ? '<div class="chart" id="cBody"></div>' : ''}
    <div class="row" style="margin-top:10px"><label class="wt-in"><input id="bwIn" type="number" inputmode="decimal" step="0.1" min="0" placeholder="${bw ? r1(inUnits(bw)) : units()}"><em>${units()}</em></label>
      <button class="btn small" data-action="logBW">${loggedToday ? 'Update today' : 'Log weight'}</button></div></section>`;
}

/* ---------- profile ----------
 * You at a glance: badges for consistency, records and strength, records on your main lifts, strength level as a
 * multiple of bodyweight, bodyweight from start to now, and a few details about you. Settings sit behind the gear.
 */
// Your longest run of weeks with enough workouts (the same rule as the streak).
function bestStreak() {
  if (!state.sessions.length) return 0;
  const counts = new Map(), min = streakMin();
  state.sessions.forEach(s => { const k = weekStart(s.date).getTime(); counts.set(k, (counts.get(k) || 0) + 1); });
  const w = weekStart(state.sessions[0].date), end = weekStart(new Date()).getTime();
  let best = 0, run = 0;
  while (w.getTime() <= end) {
    run = (counts.get(w.getTime()) || 0) >= min ? run + 1 : 0;
    best = Math.max(best, run);
    w.setDate(w.getDate() + 7);
  }
  return best;
}

// The heaviest set you've done on an exercise, in kg (dumbbells counted as the pair).
const heaviestKg = name => {
  const e = state.exercises.find(x => x.name === name && !isBW(x));
  return e ? loadKg(e, bestsFor(e.id, state.sessions).heavy || 0) : 0;
};

/* Badges. Eight families that level up (bronze to platinum), and one-off badges with a bit of personality. Every
 * badge is the same frame with its own symbol (icons/badges.png); earned ones are metal with the level on them,
 * locked ones an outline with a ring filling as you get closer. */
const TIERS = {
  bronze: ['#e3a565', '#9a5b26'], silver: ['#eef1f4', '#8e979f'], gold: ['#ffd866', '#c68a0c'], platinum: ['#e6f3ff', '#7e9fd1'],
};
const TIER_NAMES = ['bronze', 'silver', 'gold', 'platinum'];
// One-off badges each have their own colour (light, dark, symbol); the levelled ones keep the metals.
const ONE_COLORS = {
  comeback: ['#7ee0a8', '#159a66', '#06281a'], week: ['#8fd3ff', '#2f7fe6', '#071d3d'], balanced: ['#7ff0e0', '#0f9f9a', '#032b2a'],
  rest: ['#8f86ff', '#3b2a9e', '#ffffff'], early: ['#ffd36b', '#ff7a3d', '#3d1500'],
  night: ['#4a4f8f', '#14163a', '#ffe08a'], big3: ['#ff7ac8', '#a5177f', '#ffffff'], over: ['#fff07a', '#f5a400', '#3a2600'],
  hat: ['#c79bff', '#6a2fc2', '#ffffff'], revenge: ['#ff8a5c', '#c3161c', '#ffffff'], liftoff: ['#6fb6ff', '#1b3fae', '#ffffff'],
  ownweight: ['#ffb38a', '#e2562b', '#331004'], statue: ['#dfe6ee', '#7d8b9c', '#16202c'], legday: ['#a8f06a', '#4c9a12', '#132b02'],
  weekend: ['#ff9ec0', '#d12b6c', '#ffffff'], fresh: ['#c6f78a', '#2fae4e', '#0b2c10'], engine: ['#ff8f9c', '#d81f4a', '#ffffff'],
  explorer: ['#9be8c8', '#1f7a63', '#ffffff'], diary: ['#f5d9a8', '#b07a3c', '#2e1a04'], round: ['#a6c8ff', '#4b62e0', '#ffffff'],
  palindrome: ['#e5b3ff', '#8b3fd1', '#ffffff'], zeed: ['#3a3d44', '#0f1113', '#ffffff'],
  scale: ['#b8f1ff', '#2aa7c9', '#06303b'],
};
// Cell of each symbol in the symbol image (4 across). The Zeed mark is drawn from its own path.
const SYMBOLS = ['streak', 'workouts', 'up', 'bench', 'squat', 'deadlift', 'ohp', 'total', 'comeback', 'week', 'balanced', 'goal', 'rest', 'early', 'night', 'big3', 'over', 'hat', 'revenge', 'liftoff', 'ownweight', 'statue', 'legday', 'weekend', 'fresh', 'engine', 'explorer', 'diary', 'round', 'palindrome', 'scale'];

// Lift levels follow plates on the bar, in your unit.
const LIFT_LEVELS = {
  bench: { ex: 'Barbell Bench Press', kg: [40, 60, 80, 100, 120, 140], lb: [95, 135, 185, 225, 275, 315] },
  squat: { ex: 'Back Squat', kg: [60, 100, 140, 180, 220], lb: [135, 225, 315, 405, 495] },
  deadlift: { ex: 'Deadlift', kg: [60, 100, 140, 180, 220, 260], lb: [135, 225, 315, 405, 495, 585] },
  ohp: { ex: 'Overhead Press', kg: [30, 40, 50, 60, 80, 100], lb: [65, 95, 115, 135, 185, 225] },
};

// Every goal ever reached. Setting a new goal or removing one keeps the ones already climbed.
const reachedGoals = () => new Set([...(state.goalsDone || []), ...state.goals.filter(g => goalInfo(g)?.done).map(g => g.id)]);
const keepReachedGoals = () => { state.goalsDone = [...reachedGoals()]; };
function badgeFamilies() {
  const lb = units() === 'lb';
  const ups = state.exercises.reduce((n, e) => n + e.log.filter(l => l.why === 'up').length, 0);
  const lifted = inUnits(state.sessions.reduce((t, s) => t + sessionVolume(s), 0));
  const lift = (key, title) => {
    const f = LIFT_LEVELS[key], bw = latestBW(), best = heaviestKg(f.ex);
    return { key, sym: key, title, levels: f[units()], unit: units(), have: Math.round(inUnits(best) * 10) / 10,
      what: `The heaviest ${f.ex.toLowerCase()} set you've done.${bw && best ? ` Right now that's ${(best / bw).toFixed(2)}× your bodyweight.` : ''}` };
  };
  return [
    { key: 'streak', sym: 'streak', title: 'Consistency', levels: [2, 4, 8, 16, 30, 52], unit: 'weeks', have: bestStreak(), what: `Weeks in a row with ${streakMin()}+ workouts.` },
    { key: 'workouts', sym: 'workouts', title: 'Workouts', levels: [1, 10, 25, 50, 100, 200, 365], unit: 'workouts', have: state.sessions.length, what: 'Workouts finished.' },
    { key: 'up', sym: 'up', title: 'Moving up', levels: [1, 10, 25, 50, 100], unit: 'increases', have: ups, what: 'Times an exercise moved up.' },
    lift('bench', 'Bench press'), lift('squat', 'Squat'), lift('deadlift', 'Deadlift'), lift('ohp', 'Overhead press'),
    { key: 'total', sym: 'total', title: 'Total lifted', levels: lb ? [25000, 100000, 250000, 1000000, 2500000] : [10000, 50000, 100000, 500000, 1000000], unit: units(), have: Math.round(lifted),
      what: `Every rep, added up. A blue whale weighs about ${lb ? '330,000 lb' : '150,000 kg'}.` },
    { key: 'goal', sym: 'goal', title: 'Called it', names: ['Called it', 'Told you so', 'Fortune teller', 'Time traveller'], levels: [1, 3, 5, 10], unit: 'goals',
      have: Math.max(reachedGoals().size, (state.badgesSeen || []).includes('one-goal') ? 1 : 0), what: 'Goals reached by climbing every step.' },
  ];
}

// More one-offs: performance, habits, and three secret ones that stay hidden until earned.
// Each is [key, title, what, met, have, need, unit, secret].
function moreOneOffs() {
  const ss = state.sessions;
  const entries = ss.flatMap(s => s.entries);
  const done = en => en.sets.filter(x => x.done && x.reps > 0);
  const nameOf = en => byId(en.exId)?.name || en.name;
  const legWeeks = new Set(ss.filter(s => slot(s.day).muscles.includes('quads')).map(s => weekStart(s.date).getTime()));
  let legRun = 0;
  for (const k of legWeeks) {
    let n = 0;
    const w = new Date(k);
    while (legWeeks.has(w.getTime())) { n++; w.setDate(w.getDate() + 7); }
    legRun = Math.max(legRun, n);
  }
  const weekends = new Set(ss.filter(s => [0, 6].includes(new Date(s.date).getDay())).map(s => weekStart(s.date).getTime())).size;
  const cardio = state.extras.filter(x => x.type === 'cardio').length;
  const tried = new Set(entries.filter(en => done(en).length).map(en => en.exId)).size;
  const notes = ss.filter(s => s.note).length;
  const bw = latestBW(), bench = heaviestKg('Barbell Bench Press');
  const revenge = state.exercises.some(e => {
    const fell = e.log.findIndex(l => l.why === 'down' || l.why === 'deload');
    return fell >= 0 && e.log.slice(fell + 1).some(l => l.why === 'up');
  });
  const mirrored = w => { const t = String(w); return w >= 100 && t === [...t].reverse().join(''); };
  // Weigh-ins in consecutive weeks: the habit, never the number on the scale.
  let weighRun = 0, run = 0, prev = null;
  [...new Set(state.body.map(b => weekStart(b.d).getTime()))].sort((a, b) => a - b).forEach(k => {
    run = prev !== null && Math.round((k - prev) / (7 * DAY_MS)) === 1 ? run + 1 : 1;
    prev = k;
    weighRun = Math.max(weighRun, run);
  });
  return [
    ['over', 'Overachiever', 'Beat an AMRAP target by 5 reps or more.', ss.some(s => s.outcomes.some(o => o.reps - o.target >= 5))],
    ['hat', 'Hat trick', 'Three personal records in one workout.', ss.some(s => (s.prs?.length || 0) >= 3)],
    ['revenge', 'Redemption arc', 'Move up again on a lift that had dropped you back.', revenge],
    ['liftoff', 'Lift-off', 'Your first unassisted pull-up or chin-up.', entries.some(en => ['Pull-up', 'Chin-up'].includes(nameOf(en)) && done(en).length)],
    ['ownweight', 'Pick on someone your size', 'Bench press your bodyweight. Log your bodyweight on Profile.', !!bw && bench >= bw - 0.01],
    ['statue', 'Plank you very much', 'Hold a plank for 2 minutes.', entries.some(en => nameOf(en) === 'Plank' && done(en).some(x => x.reps >= 120))],
    ['legday', 'Never skip leg day', 'Train legs eight weeks in a row.', legRun >= 8, legRun, 8, 'weeks'],
    ['weekend', 'Weekend warrior', 'Train on 10 weekends.', weekends >= 10, weekends, 10, 'weekends'],
    ['fresh', 'New year, new me', 'Train in the first week of January.', ss.some(s => { const d = new Date(s.date); return d.getMonth() === 0 && d.getDate() <= 7; })],
    ['engine', 'Engine', 'Log 10 cardio sessions.', cardio >= 10, cardio, 10, 'sessions'],
    ['explorer', 'Explorer', 'Try 25 different exercises.', tried >= 25, tried, 25, 'exercises'],
    ['diary', 'Dear diary', 'Add a note to 10 workouts.', notes >= 10, notes, 10, 'notes'],
    ['scale', 'Weigh to go', 'Log your bodyweight every week for four weeks.', weighRun >= 4, weighRun, 4, 'weeks'],
    ['round', 'Oddly satisfying', `Finish a workout on an exact thousand ${units()} lifted.`, ss.some(s => { const v = Math.round(inUnits(sessionVolume(s))); return v > 0 && v % 1000 === 0; }), null, null, '', true],
    ['palindrome', 'Mirror image', 'Lift a weight that reads the same both ways, such as 101.', entries.some(en => done(en).length && mirrored(en.weight)), null, null, '', true],
    ['zeed', 'Zeeded', 'Add weight to five exercises in one workout.', ss.some(s => s.outcomes.filter(o => o.status === 'up').length >= 5), null, null, '', true],
  ];
}

// One-off badges. Once earned they stay, even if what earned them changes later.
function oneOffs() {
  const ss = state.sessions, perWeek = new Map();
  ss.forEach(s => { const k = weekStart(s.date).getTime(); perWeek.set(k, (perWeek.get(k) || 0) + 1); });
  const balanced = [...perWeek.keys()].some(k => { const m = muscleWeek(new Date(k)); return programMuscles().every(x => m[x].sets >= 10); });
  const big3 = ['bench', 'squat', 'deadlift'].reduce((t, k) => t + heaviestKg(LIFT_LEVELS[k].ex), 0);
  const deloadDone = !!state.lastDeload && !(state.deload && Date.now() < state.deload.end) && ss.some(s => new Date(s.date).getTime() > state.lastDeload);
  const hour = s => new Date(s.start || s.date).getHours();
  return [
    ['comeback', 'We\'re so back', 'Train again after two weeks or more away.', ss.some((s, i) => i && new Date(s.date) - new Date(ss[i - 1].date) >= 14 * DAY_MS)],
    ['week', 'Full week', `Do every planned session in one week.`, [...perWeek.values()].some(n => n >= sessionsPerWeek())],
    ['balanced', 'Well rounded', 'Every main muscle at 10+ sets in one week.', balanced],
    ['rest', 'Strategic napping', 'Take a deload week and come back. Rest builds strength too.', deloadDone],
    ['early', 'Early bird', 'Start a workout before 7 in the morning.', ss.some(s => hour(s) < 7 && hour(s) >= 3)],
    ['night', 'Night owl', 'Start a workout at 9 in the evening or later.', ss.some(s => hour(s) >= 21)],
    ['big3', 'Big three club', `Bench, squat and deadlift bests adding up to ${units() === 'lb' ? '1,000 lb' : '454 kg'}.`, big3 >= 453.5,
      Math.round(inUnits(big3)), units() === 'lb' ? 1000 : 454, units()],
    ...moreOneOffs(),
  ];
}

// Every badge there is to earn, one entry per level.
function badges() {
  const seen = new Set(state.badgesSeen || []);
  const out = [];
  for (const f of badgeFamilies()) {
    f.levels.forEach((need, i) => out.push({
      id: `${f.key}-${i}`, family: f.key, sym: f.sym, title: f.names ? f.names[i] : f.title, level: i, of: f.levels.length, need, have: f.have, unit: f.unit, what: f.what,
      tier: TIER_NAMES[Math.round(i * 3 / (f.levels.length - 1))], earned: f.have >= need - 0.01,
    }));
  }
  for (const [key, title, what, met, have, need, unit, secret] of oneOffs()) {
    const earned = met || seen.has(`one-${key}`), hidden = secret && !earned;
    out.push({ id: `one-${key}`, family: `one-${key}`, sym: hidden ? null : key, secret: hidden, title: hidden ? 'Secret' : title,
      what: hidden ? 'A hidden badge. Keep training and you might find it.' : what, level: 0, of: 1, tier: 'gold', have: have ?? (met ? 1 : 0), need: need ?? 1,
      unit: unit || '', earned });
  }
  return out;
}

// For each family: the highest level earned (top) and the next one to aim for (next).
function badgeStatus() {
  const by = new Map();
  for (const b of badges()) {
    const s = by.get(b.family) || { top: null, next: null, all: [] };
    s.all.push(b);
    if (b.earned) s.top = b; else if (!s.next) s.next = b;
    by.set(b.family, s);
  }
  return [...by.values()];
}

const shortNum = n => (n >= 1e6 ? `${n / 1e6}M` : n >= 10000 ? `${n / 1000}K` : fmt(n));
const HEX = 'M50 4 L90 27 Q93 29 93 33 V75 Q93 79 90 81 L50 104 L10 81 Q7 79 7 75 V33 Q7 29 10 27 Z';
// The symbol, tinted: the white symbol image is used as a mask over a flat colour.
/* Badge symbols are cut from one sheet (badge-art.js) and coloured on a canvas, then placed as ordinary images.
 * (An SVG mask around the sheet is not drawn reliably by iPhone Safari.) */
const sheet = new Image();
const symbolUrls = new Map();
function symbolUrl(i, colour) {
  const key = `${i} ${colour}`;
  if (!symbolUrls.has(key)) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const x = cv.getContext('2d');
    x.drawImage(sheet, (i % 4) * 256, Math.floor(i / 4) * 256, 256, 256, 0, 0, 256, 256);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = colour;
    x.fillRect(0, 0, 256, 256);
    symbolUrls.set(key, cv.toDataURL('image/png'));
  }
  return symbolUrls.get(key);
}
// Symbols asked for before the sheet has loaded are filled in when it arrives.
sheet.onload = () => document.querySelectorAll('image[data-sym]').forEach(el => el.setAttribute('href', symbolUrl(+el.dataset.sym, el.dataset.colour)));
sheet.src = typeof BADGE_ART === 'string' ? BADGE_ART : 'icons/badges.png';

function symbolSvg(name, x, y, size, fill, opacity) {
  if (name === 'zeed') return `<svg x="${x + size * 0.13}" y="${y + size * 0.13}" width="${size * 0.74}" height="${size * 0.74}" viewBox="${MARK_BOX.join(' ')}" fill="${fill}" opacity="${opacity}"><path d="${MARK_PATH}"/><circle cx="${MARK_DOT[0]}" cy="${MARK_DOT[1]}" r="${MARK_DOT[2]}"/></svg>`;
  if (!name) return `<text x="${x + size / 2}" y="${y + size * 0.82}" text-anchor="middle" font-family="Saira, sans-serif" font-style="italic" font-weight="800" font-size="${size}" fill="${fill}" opacity="${opacity}">?</text>`;
  const i = SYMBOLS.indexOf(name);
  // A locked badge's symbol is a faint grey that shows on light and dark.
  const locked = fill === 'currentColor', colour = locked ? '#8b909a' : fill;
  const ready = sheet.complete && sheet.naturalWidth > 0;
  return `<image x="${x}" y="${y}" width="${size}" height="${size}" opacity="${locked ? 0.55 : opacity}" data-sym="${i}" data-colour="${colour}"${ready ? ` href="${symbolUrl(i, colour)}"` : ''}/>`;
}

let badgeUid = 0;
function badgeSvg(b, size = 72) {
  const fun = b.of === 1 && ONE_COLORS[b.sym];
  const uid = `bdg${++badgeUid}`, [c1, c2] = fun || TIERS[b.tier || 'silver'];
  const one = b.of === 1, label = b.need != null && !one ? shortNum(b.need) : b.num != null ? fmt(b.num) : '';
  const unit = (b.unit || '').toUpperCase();
  if (!b.earned) {
    const pct = Math.max(0, Math.min(1, b.have / b.need)), C = 2 * Math.PI * 49;
    return `<svg class="bsvg locked" viewBox="0 0 100 108" width="${size}" height="${size * 1.08}" aria-hidden="true">
      <path d="${HEX}" fill="none" stroke="currentColor" stroke-width="2.5" opacity=".18"/>
      <path d="${HEX}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" pathLength="100" stroke-dasharray="${(pct * 100).toFixed(1)} 100" opacity="${pct > 0.02 ? 1 : 0}"/>
      ${symbolSvg(b.sym, one ? 27 : 31, one ? 31 : 27, one ? 46 : 38, 'currentColor', 0.3, uid)}
      ${label ? `<text x="50" y="81" text-anchor="middle" font-family="Saira, sans-serif" font-style="italic" font-weight="800" font-size="14" fill="currentColor" opacity=".4">${label}</text>` : ''}</svg>`;
  }
  const ink = fun ? fun[2] : '#16110a';
  const centre = b.sym || b.secret ? symbolSvg(b.sym, one ? 26 : 31, one ? 30 : 26, one ? 48 : 38, ink, 0.9, uid)
    : `<text x="50" y="60" text-anchor="middle" font-family="Saira, sans-serif" font-style="italic" font-weight="800" font-size="30" fill="${ink}">${label}</text>`;
  const foot = b.sym || b.secret ? (label ? `<text x="50" y="81" text-anchor="middle" font-family="Saira, sans-serif" font-style="italic" font-weight="800" font-size="14" fill="${ink}">${label}</text>` : '')
    : `<text x="50" y="76" text-anchor="middle" font-family="Saira, sans-serif" font-style="italic" font-weight="800" font-size="11" fill="${ink}" opacity=".7">${unit}</text>`;
  return `<svg class="bsvg" viewBox="0 0 100 108" width="${size}" height="${size * 1.08}" aria-hidden="true">
    <defs><linearGradient id="${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
    <path d="${HEX}" fill="url(#${uid})"/>
    <path d="${HEX}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2" transform="translate(50 54) scale(.88) translate(-50 -54)"/>
    ${centre}${foot}</svg>`;
}

const amountText = (b, v) => `${fmt(v)}${b.unit ? ` ${v === 1 ? b.unit.replace(/s$/, '') : b.unit}` : ''}`;
const levelText = b => (b.of > 1 ? `${amountText(b, b.need)}` : 'One-off');

function badgeTile(b, seen) {
  const progress = b.earned ? (b.of > 1 ? `Level ${b.level + 1} of ${b.of}` : 'Earned') : b.of > 1 || b.unit ? `${amountText(b, Math.min(b.have, b.need))} of ${fmt(b.need)}` : 'Locked';
  return `<button class="badge ${b.earned ? 'on' : ''} ${b.earned && !seen.has(b.id) ? 'fresh' : ''}" data-action="badgeSheet" data-id="${b.id}"><span class="bshine">${badgeSvg(b)}</span><b>${b.title}</b><small>${progress}</small></button>`;
}

function badgesCard() {
  const status = badgeStatus(), seen = new Set(state.badgesSeen || []);
  const all = status.flatMap(s => s.all), earned = status.filter(s => s.top).map(s => s.top);
  // The three you're closest to.
  const nextUp = status.map(s => s.next).filter(b => b && !b.secret).sort((a, b) => b.have / b.need - a.have / a.need).slice(0, 3);
  const rest = status.map(s => s.next).filter(b => b && !nextUp.includes(b));
  const grid = list => `<div class="badges">${list.map(b => badgeTile(b, seen)).join('')}</div>`;
  return `<section class="card"><div class="row between"><h3>Badges</h3><small class="muted">${all.filter(b => b.earned).length} of ${all.length}</small></div>
    ${nextUp.length ? `<h4 class="bgroup">Next up</h4>${grid(nextUp)}` : ''}
    ${earned.length ? `<h4 class="bgroup">Earned</h4>${grid(earned)}` : ''}
    ${rest.length ? `<details class="gmore"><summary>See all</summary>${grid(rest)}</details>` : ''}
  </section>`;
}

// Tap a badge: a big version, what it's for, and every level.
function badgeSheetHtml(id) {
  const s = badgeStatus().find(x => x.all.some(b => b.id === id));
  if (!s) return '';
  const b = s.all.find(x => x.id === id), seen = state.badgeDates || {};
  const left = s.next ? Math.max(0, s.next.need - s.next.have) : 0;
  const numeric = b.of > 1 || b.unit;
  return `<div class="badge-detail ${b.earned ? 'on' : ''}">${badgeSvg(b, 150)}
    <h2>${b.title}</h2>
    <p class="sub">${b.of > 1 ? `Level ${b.level + 1} of ${b.of} · ${b.tier[0].toUpperCase()}${b.tier.slice(1)}` : b.earned ? 'Earned' : 'Locked'}${seen[b.id] ? ` · ${dYear(seen[b.id])}` : ''}</p>
    <p>${b.what}</p>
    ${s.next && numeric ? `<div class="lvlbar"><span style="width:${Math.min(100, s.next.have / s.next.need * 100)}%"></span></div>
      <p class="hint">${amountText(b, r2(left))} to ${b.of > 1 ? `the next level (${amountText(b, s.next.need)})` : 'go'}.</p>` : ''}
    ${b.of > 1 ? `<div class="level-row">${s.all.map(x => `<span class="${x.earned ? 'on' : ''}">${x.earned ? '✓ ' : ''}${shortNum(x.need)}</span>`).join('')}</div>` : ''}
  </div>
  <button class="btn primary block" data-action="closeSheet">${b.earned ? 'Nice' : 'Keep going'}</button>`;
}

// Badges earned since you last saw them: shown on the workout-done screen (the highest level per family), then marked seen.
function newBadges() {
  // When this badge set first arrives, what you've already earned counts as seen, so it doesn't all pop up at once.
  if (!state.badgesV2) { state.badgesV2 = true; state.badgesSeen = badges().filter(b => b.earned).map(b => b.id); save(); return []; }
  keepReachedGoals();
  const seen = new Set(state.badgesSeen || []);
  if (seen.has('one-goal')) seen.add('goal-0'); // the old single goal badge is now the first level
  const fresh = new Map();
  badges().filter(b => b.earned && !seen.has(b.id)).forEach(b => fresh.set(b.family, b));
  return [...fresh.values()];
}
function markBadgesSeen() {
  const before = new Set(state.badgesSeen || []), earned = badges().filter(b => b.earned).map(b => b.id);
  state.badgeDates = state.badgeDates || {};
  earned.filter(id => !before.has(id)).forEach(id => { state.badgeDates[id] = new Date().toISOString(); });
  state.badgesSeen = [...new Set([...before, ...earned])];
  save();
}
const newBadgesHtml = list => (list.length ? `<div class="new-badges"><h3>New badge${list.length > 1 ? 's' : ''}!</h3><div class="nb-row">${list.slice(0, 4).map(b => `
  <button class="nb" data-action="badgeSheet" data-id="${b.id}"><span class="bshine">${badgeSvg(b, 84)}</span><b>${b.title}</b><small>${levelText(b)}</small></button>`).join('')}</div></div>` : '');

// Records on the main lifts you actually do: heaviest set, estimated max and when, plus × bodyweight.
function mainLiftsCard() {
  const bw = latestBW();
  const rows = state.exercises.filter(e => e.kind === 'main' && !isBW(e) && !isAssist(e))
    .map(e => ({ e, b: bestsFor(e.id, state.sessions) })).filter(r => r.b.sets.length && r.b.e1rm > 0);
  if (!rows.length) return '<section class="card"><h3>Main lifts</h3><p class="hint">Your records on squat, bench, deadlift and other main lifts show up here after a session.</p></section>';
  return `<section class="card"><h3>Main lifts</h3>
    ${rows.map(({ e, b }) => {
      const top = b.sets.reduce((a, s) => (epley(s.w, s.reps) > epley(a.w, a.reps) ? s : a), b.sets[0]);
      const ratio = bw ? toKg(e, b.e1rm) / bw : null;
      return `<div class="lift"><div><b>${esc(e.name)}</b><small>Best set ${wt(e, top.w)} × ${top.reps}${top.d ? ` · ${dShort(top.d)}` : ''}</small></div>
        <div class="lift-n"><b>${wt(e, Math.round(b.e1rm))}</b><small>est. max${ratio ? ` · ${ratio.toFixed(2)}× body` : ''}</small></div></div>`;
    }).join('')}
    <p class="hint">Estimated max from your best set (Epley formula).${bw ? ' × body is that divided by your latest bodyweight.' : ' Log your bodyweight below to see it as a multiple of bodyweight.'}</p></section>`;
}

function viewProfile() {
  setTitle('Profile');
  const n = state.sessions.length, ws = weekStats(), best = bestStreak();
  const prs = state.sessions.reduce((t, s) => t + (s.prs?.length || 0), 0);
  const since = n ? new Date(state.sessions[0].date).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : null;
  const pf = state.profile;
  return `
  <section class="card profile-head">
    <button class="gear" data-action="tab" data-tab="settings" aria-label="Settings">${ICON.gear}</button>
    ${markSvg('mark big')}
    <h2>${pf.name ? esc(pf.name) : 'Your profile'}</h2>
    <p class="sub">${since ? `Training with Zeed since ${since}` : 'Your first workout starts the story'} · ${prog().name}</p>
    <div class="pstats">
      <div><b>${n}</b><small>workouts</small></div>
      <div><b>${ws.streak}</b><small>week streak</small></div>
      <div><b>${best}</b><small>best streak</small></div>
      <div><b>${prs}</b><small>records</small></div>
    </div>
  </section>
  ${badgesCard()}
  ${mainLiftsCard()}
  ${strengthCard()}
  ${bodyCard()}
  <section class="card"><h3>About you</h3>
    <p class="hint" style="margin-top:0">Optional. Used for strength levels and realistic goal suggestions, and stays on this phone.</p>
    <div class="form">
      <label class="field full">Name<input type="text" maxlength="40" value="${esc(pf.name || '')}" placeholder="optional" data-bind="profName"></label>
      <label class="field">Age<input type="number" inputmode="numeric" min="13" max="99" value="${pf.age ?? ''}" placeholder="optional" data-bind="profAge"></label>
      <label class="field">Lifting for<select data-bind="profExp"><option value="">Not set</option>${EXP_OPTIONS.map(([v, l]) => `<option value="${v}" ${String(pf.exp ?? '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    </div>
  </section>`;
}

function viewSettings() {
  setTitle('Settings');
  const st = state.settings;
  const opt = (vals, cur, label) => vals.map(v => `<option value="${v}" ${v === cur ? 'selected' : ''}>${label(v)}</option>`).join('');
  return `
  <button class="btn small ghost back" data-action="tab" data-tab="profile">‹ Profile</button>
  <section class="card">
    <h3>Training</h3>
    <div class="setting"><span><b>Units</b><small>For weights, bodyweight and totals. A single exercise can still differ (a machine marked the other way).</small></span>
      <select class="pick" data-bind="units">${opt(['kg', 'lb'], units(), v => (v === 'lb' ? 'Pounds (lb)' : 'Kilograms (kg)'))}</select></div>
    <div class="setting"><span><b>Progression</b><small>How the AMRAP set changes the weight · <a href="#" data-action="howProgress">How it works</a></small></span>
      <select class="pick" data-bind="progression">${opt(['scaled', 'fixed'], st.progression, v => v === 'scaled' ? 'Scaled by reps' : 'Fixed step')}</select></div>
    <div class="setting"><span><b>Rest timer</b><small>Starts when you tick a set. Auto is 3 min for main lifts, 2–2.5 for other compounds, 1.5 for isolation.</small></span>
      <select class="pick" data-bind="rest">${opt(['auto', 0, 90, 120, 150, 180], st.rest, v => v === 'auto' ? 'Auto' : v ? mmss(v) : 'Off')}</select></div>
    <div class="setting"><span><b>Barbell weight</b><small>For the plate calculator (kg lifts). Pound lifts use a 45 lb bar.</small></span>
      <select class="pick" data-bind="bar">${opt([20, 15, 10], st.bar ?? 20, v => `${v} kg`)}</select></div>
    <div class="setting"><span><b>Keep screen on</b><small>During workouts, so the rest timer and beep keep working. iPhone web apps pause when the phone locks.</small></span>
      <select class="pick" data-bind="awake">${opt(['on', 'off'], st.awake === false ? 'off' : 'on', v => v === 'on' ? 'On' : 'Off')}</select></div>
  </section>
  <section class="card">
    <h3>Deloads</h3>
    <div class="setting"><span><b>Suggest a deload week</b><small>A prompt on Today after this many weeks of training. You choose whether to take it.</small></span>
      <select class="pick" data-bind="deloadEvery">${opt([0, 4, 5, 6, 8], st.deloadEvery, v => v ? `Every ${v} weeks` : 'Never')}</select></div>
    <div class="setting"><span><b>Deload after</b><small>Missed AMRAP targets in a row</small></span>
      <select class="pick" data-bind="deloadAfter">${opt([0, 2, 3, 4, 5], st.deloadAfter, v => v ? `${v} misses` : 'Never')}</select></div>
    <div class="setting"><span><b>Deload by</b><small>Weight drop when it triggers</small></span>
      <select class="pick" data-bind="deloadPct">${opt([5, 10, 15, 20], st.deloadPct, v => `${v}%`)}</select></div>
  </section>
  <section class="card">
    <h3>Appearance</h3>
    <div class="setting"><span><b>Theme</b><small>Zeed takes on the colour of the day you're on. System follows your phone; Black is pure black; Focus is pure black with larger numbers. Mono is black and white only. Colour, Vivid and Soft are the original colour themes.</small></span>
      <select class="pick" data-bind="theme">${opt(THEMES, themeNow(), v => THEME_NAMES[v])}</select></div>
    <div class="setting"><span><b>Strength standards</b><small>Which standards place your strength level. Men and women gain strength at similar relative rates, so this doesn't change goal pacing.</small></span>
      <select class="pick" data-bind="profSex"><option value="">Not set</option><option value="men" ${st.standards === 'men' ? 'selected' : ''}>Men's</option><option value="women" ${st.standards === 'women' ? 'selected' : ''}>Women's</option></select></div>
  </section>
  <section class="card">
    <h3>Your data</h3>
    <p class="hint" style="margin-top:0">Everything is stored on this phone only. Export a backup now and then.</p>
    <div class="btnrow" style="margin-top:12px">
      <button class="btn small" data-action="export">Export backup</button>
      <button class="btn small" data-action="import">Import backup</button>
    </div>
    <button class="btn block small" data-action="csv">Export workouts as CSV (for spreadsheets)</button>
    <button class="btn block small" data-action="replayIntro">How Zeed works</button>
    <p class="hint" style="text-align:center">Zeed version ${APP_VERSION}</p>
    <button class="btn ghost block small danger-text" data-action="reset">Erase everything</button>
  </section>`;
}

// Front and back figure, drawn as the left half around x = 80 and mirrored. Shading: none, hit in one session,
// hit in two or more sessions (as a primary muscle). '' entries are anatomy detail that never shades.
const SILHOUETTE = 'M80 42 L73 42 C73 48 73 51 71 53 C64 56 57 57 52 60 C45 63 41 69 41 78 C39 92 38 108 37 126 '
  + 'C35 138 33 150 32 166 C30 174 30 182 33 189 C36 192 40 190 41 185 C42 178 42 172 43 166 C45 152 47 140 49 128 '
  + 'C50 116 52 102 55 90 C55 102 57 114 60 126 C57 136 54 146 54 156 C52 176 53 198 57 218 C54 232 54 248 59 266 '
  + 'C60 272 60 276 58 282 C55 287 56 291 62 291 L72 291 C74 286 72 280 70 274 C72 258 73 242 71 224 '
  + 'C73 204 76 184 79 164 L80 163 Z';
const FOREARM = 'M38 130 C36 142 34 154 34 164 L41 165 C43 152 46 141 48 131 C45 128 41 128 38 130 Z';
const SIDE_DELT = 'M52 59.5 C45 61 41 68 41 79 L44.5 80 C44.5 70 47 63 52 59.5 Z';
const BODY_FRONT = [
  ['upperBack', 'M72 50 C68 54 62 56 56 58 C62 59.5 68 59.5 73 58.5 Z'],
  ['sideDelts', SIDE_DELT],
  ['frontDelts', 'M53 60 C48 62 45 68 45 80 C49 78 53 75 57 70 C58 65 57 61 53 60 Z'],
  ['chest', 'M79 61 C71 59 62 61 58 66 C56 73 56 81 59 88 C65 93 73 94 79 91 Z'],
  ['biceps', 'M45 84 C43 94 42 106 43 118 C45 121 48 120 49 117 C51 106 52 96 53 88 C51 85 48 83 45 84 Z'],
  ['forearms', FOREARM],
  ['', 'M60 96 C60 108 61 120 63 130 C65 137 68 142 71.5 145 L71.5 97 C67 95.5 63 95 60 96 Z'],
  ['abs', 'M73 96 H79 V105 H73 Z M73 107 H79 V116 H73 Z M73 118 H79 V127 H73 Z M73 129 H79 V147 C76 145 74 140 73 134 Z'],
  ['quads', 'M56 160 C54 178 55 198 59 214 C62 219 68 219 70 214 C73 198 75 180 75 164 C69 160 62 158 56 160 Z'],
  ['adductors', 'M76.5 165 C77.5 178 76.5 192 74 206 C77 200 78.8 188 79.3 176 L79.3 165 Z'],
  ['', 'M60 219 C60 225 62 229 65 229 C68 229 70 225 70 219 C67 221 63 221 60 219 Z'],
  ['calves', 'M58 234 C56 246 57 258 60 268 C63 268 66 266 67 262 C69 252 70 242 69 233 C65 231 61 231 58 234 Z'],
];
const BODY_BACK = [
  ['upperBack', 'M80 44 C77 50 70 55 58 59 C62 62 68 68 73 80 C76 90 78.5 100 80 108 Z'],
  ['sideDelts', SIDE_DELT],
  ['rearDelts', 'M53 60 C48 62 45 68 45 79 C49 77 54 73 58 69 C58 64 57 61 53 60 Z'],
  ['triceps', 'M44 83 C42 94 42 106 43 118 C46 121 49 120 50 117 C51 106 52 96 53 88 C50 84 47 82 44 83 Z'],
  ['forearms', FOREARM],
  ['lats', 'M58 72 C62 78 68 88 72 100 C75 112 76 124 76 134 C70 132 64 126 61 116 C58 104 57 88 58 72 Z'],
  ['lowerBack', 'M75 114 C74 124 74 136 75.5 146 L79.3 148 L79.3 112 Z'],
  ['abductors', 'M57 142 C54 147 54 153 57 158 C62 156 67 151 70 145 C66 141 61 140 57 142 Z'],
  ['glutes', 'M58 154 C55 164 58 176 67 180 C74 181 78 178 79.3 174 L79.3 151 C72 149 64 150 58 154 Z'],
  ['hamstrings', 'M57 184 C56 196 58 208 61 216 C65 219 70 218 72 214 C75 202 76 192 76.5 183 C70 185 63 186 57 184 Z'],
  ['calves', 'M58 228 C55 238 56 250 60 260 C64 263 69 261 70 254 C72 246 72 236 70 227 C66 225 61 225 58 228 Z'],
];

const mirrored = d => `<path d="${d}"/><path d="${d}" transform="translate(160 0) scale(-1 1)"/>`;

// Small figure for an exercise: main muscles in the accent colour, helping muscles lighter. Shows the front or back,
// cropped to the upper or lower body, whichever holds the first main muscle.
const BACK_MUSCLES = new Set(['upperBack', 'rearDelts', 'triceps', 'lats', 'lowerBack', 'abductors', 'glutes', 'hamstrings']);
const LEG_MUSCLES = new Set(['quads', 'hamstrings', 'glutes', 'adductors', 'abductors', 'calves']);
function muscleThumb(exId, name) {
  const mm = musclesOf(exId, name);
  if (!mm) return '';
  const lead = mm.p[0], shapes = BACK_MUSCLES.has(lead) ? BODY_BACK : BODY_FRONT;
  const cls = m => (mm.p.includes(m) ? 'p' : mm.s.includes(m) ? 's' : '');
  return `<svg class="mthumb" viewBox="${LEG_MUSCLES.has(lead) ? '30 138 100 156' : '30 6 100 156'}" aria-hidden="true">
    <g class="sil"><ellipse cx="80" cy="26" rx="12.5" ry="16.5"/>${mirrored(SILHOUETTE)}</g>
    ${shapes.filter(([m]) => m && cls(m)).map(([m, d]) => `<g class="${cls(m)}">${mirrored(d)}</g>`).join('')}</svg>`;
}

function figure(shapes, x, lvl) {
  return `<g transform="translate(${x} 0)">
    <g class="sil"><ellipse cx="80" cy="26" rx="12.5" ry="16.5"/>${mirrored(SILHOUETTE)}</g>
    ${shapes.map(([m, d]) => m
      ? `<g class="bm h${lvl(m)}" data-action="muscle" data-m="${m}"><title>${MUSCLES[m]}</title>${mirrored(d)}</g>`
      : `<g class="bm-detail">${mirrored(d)}</g>`).join('')}
  </g>`;
}

function muscleCard() {
  const ws = weekStart(new Date());
  if (ui.mWeek) ws.setDate(ws.getDate() - 7);
  const data = muscleWeek(ws);
  const lvl = m => Math.min(2, data[m].sessions.size);
  const svg = `<svg class="bodymap" viewBox="14 4 292 304" role="img" aria-label="Muscles trained this week">
    ${figure(BODY_FRONT, 0, lvl)}${figure(BODY_BACK, 160, lvl)}
    <text x="80" y="305" text-anchor="middle">Front</text><text x="240" y="305" text-anchor="middle">Back</text></svg>`;
  const hit = Object.keys(MUSCLES).filter(m => data[m].sessions.size).length;
  const rows = Object.keys(MUSCLES).map(m => {
    const sets = data[m].sets;
    return `<tr data-action="muscle" data-m="${m}"><td>${MUSCLES[m]}</td><td>${data[m].sessions.size || '–'}</td><td>${sets ? fmt(r2(sets)) : '–'}</td>
      <td class="setbar"><span class="band"></span><span class="fill" style="width:${Math.min(100, sets / 25 * 100)}%"></span></td></tr>`;
  }).join('');
  return `<section class="card">
    <div class="row between"><h3>Muscles ${ui.mWeek ? 'last week' : 'this week'}</h3>
      <div class="seg mini">${['This week', 'Last week'].map((l, i) => `<button data-action="mWeek" data-w="${i}" class="${(ui.mWeek || 0) === i ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div class="bodywrap">${svg}</div>
    <div class="legend center"><span><i class="lg h0"></i>Not trained</span><span><i class="lg h1"></i>Once</span><span><i class="lg h2"></i>Twice or more</span></div>
    <p class="minfo" id="mInfo"><b>${hit} of ${Object.keys(MUSCLES).length}</b> muscle groups trained. Tap a muscle for details.</p>
    <details class="more"><summary>Sets per muscle</summary>
      <table class="lifts msets"><thead><tr><th>Muscle</th><th>Sessions</th><th>Sets</th><th>10–20 sets</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="hint">Research on muscle growth points to roughly 10–20 hard sets per muscle per week (the shaded band). Main muscles count a full set, helping muscles half a set.</p>
    </details>
  </section>`;
}

function drawCharts() {
  if ($('#cBody')) {
    lineChart($('#cBody'), {
      pts: state.body.map(b => ({ x: new Date(b.d).getTime(), y: r1(inUnits(b.w)) })), color: 'var(--accent)', label: 'Bodyweight',
      tip: p => `<b>${fmt(p.y)} ${units()}</b><br>${dShort(p.x)}`,
    });
  }
  const ex = byId(ui.exId);
  if (!ex || !$('#cWeight')) return; // the exercise charts only exist on Progress (Profile only has the bodyweight chart)
  const color = 'var(--accent)';
  const { weight, amrap, e1rm } = exerciseSeries(ex);
  const why = { start: isBW(ex) ? 'Start' : 'Starting weight', up: 'Moved up', down: isBW(ex) ? 'Too hard, lowered' : 'Too heavy, lowered', deload: 'Deload', edit: 'Edited', now: 'Today' };

  lineChart($('#cWeight'), {
    pts: weight, step: true, color, label: `${ex.name} working weight`,
    ref: goalFor(ex.id) && { y: goalFor(ex.id).target, label: `Goal ${wt(ex, goalFor(ex.id).target)}` },
    tip: p => `<b>${wt(ex, p.y)}</b><br>${why[p.why] || ''} · ${dShort(p.x)}`,
  });
  barChart($('#cAmrap'), {
    bars: amrap.map(p => ({ ...p, color: p.y >= p.target ? color : 'var(--muted)', dim: p.y < p.target })),
    ref: ex.target, label: `${ex.name} AMRAP reps`,
    tip: p => `<b>${p.y} ${isBW(ex) ? repUnit(ex) : 'reps'}</b>${isBW(ex) ? '' : ` @ ${wt(ex, p.w)}`}<br>${p.y >= p.target ? 'Hit' : 'Missed'} target ${p.target} · ${dShort(p.x)}`,
  });
  lineChart($('#cE1rm'), {
    pts: e1rm, color, label: `${ex.name} estimated one-rep max`,
    tip: p => `<b>${isAssist(ex) ? `${p.y} reps` : `${isBW(ex) ? '' : '~'}${wt(ex, Math.round(p.y))}`}</b><br>${dShort(p.x)}`,
  });
  stackChart($('#cVol'), weeklyVolume());
}

/* ---------- SVG charts ---------- */

function niceTicks(lo, hi, n = 4) {
  const raw = (hi - lo) / n || 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const out = [];
  for (let v = Math.floor(lo / step) * step; v <= Math.ceil(hi / step) * step + step / 1e6; v += step) out.push(r2(v));
  return out;
}

const tickLabel = v => v >= 10000 ? `${r2(v / 1000)}k` : fmt(v);

function axisY(ticks, Y, m, W) {
  return ticks.map(v => `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/>
    <text class="ax" x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end">${tickLabel(v)}</text>`).join('');
}

function axisX(x0, x1, H, m, W, label = dShort) {
  return `<text class="ax" x="${m.l}" y="${H - 4}">${label(x0)}</text>
    <text class="ax" x="${W - m.r}" y="${H - 4}" text-anchor="end">${label(x1)}</text>`;
}

function hover(host, svg, anchors, W, html, focus) {
  const tip = document.createElement('div');
  tip.className = 'tip';
  host.appendChild(tip);
  const at = e => {
    const r = svg.getBoundingClientRect();
    const x = (e.clientX - r.left) * W / r.width;
    let bi = 0;
    anchors.forEach((a, i) => { if (Math.abs(a - x) < Math.abs(anchors[bi] - x)) bi = i; });
    tip.innerHTML = html(bi);
    tip.classList.add('on');
    const px = anchors[bi] * r.width / W, tw = tip.offsetWidth;
    tip.style.left = `${Math.max(0, Math.min(r.width - tw, px - tw / 2))}px`;
    focus(bi);
  };
  const off = () => { tip.classList.remove('on'); focus(-1); };
  svg.addEventListener('pointermove', at);
  svg.addEventListener('pointerdown', at);
  svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') off(); });
  host._off = off;
}

function lineChart(host, { pts, step, color, tip, label, ref }) {
  if (!pts.length) { host.innerHTML = '<p class="empty">No data yet. Log a workout with this exercise.</p>'; return; }
  const W = Math.max(260, host.clientWidth), H = 180, m = { l: 40, r: 12, t: 40, b: 22 };
  let x0 = pts[0].x, x1 = pts[pts.length - 1].x;
  if (x1 - x0 < DAY_MS) { x0 -= 3 * DAY_MS; x1 += 3 * DAY_MS; }
  const ys = pts.map(p => p.y);
  let lo = Math.min(...ys, ref?.y ?? Infinity), hi = Math.max(...ys, ref?.y ?? -Infinity);
  if (hi - lo < 1) { lo -= 2.5; hi += 2.5; }
  lo = Math.max(0, lo);
  const t = niceTicks(lo, hi), y0 = t[0], y1 = t[t.length - 1];
  const X = v => m.l + (v - x0) / (x1 - x0) * (W - m.l - m.r);
  const Y = v => m.t + (1 - (v - y0) / (y1 - y0)) * (H - m.t - m.b);
  const d = pts.map((p, i) => i === 0 ? `M${X(p.x)},${Y(p.y)}` : step ? `H${X(p.x)}V${Y(p.y)}` : `L${X(p.x)},${Y(p.y)}`).join('');
  const marks = pts.length <= 40 ? pts.map(p => `<circle class="mk" cx="${X(p.x)}" cy="${Y(p.y)}" r="4" fill="${color}"/>`).join('') : '';
  const base = H - m.b, area = pts.length > 1 ? `<path class="area" d="${d}V${base}H${X(pts[0].x)}Z" fill="${color}"/>` : '';
  const goal = ref ? `<line class="ref" x1="${m.l}" x2="${W - m.r}" y1="${Y(ref.y)}" y2="${Y(ref.y)}"/><text class="reflabel" x="${W - m.r}" y="${Y(ref.y) - 5}" text-anchor="end">${esc(ref.label)}</text>` : '';
  host.innerHTML = `<svg class="viz" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="${esc(label)}">
    ${axisY(t, Y, m, W)}${axisX(x0, x1, H, m, W)}${area}${goal}
    <line class="xh" x1="-99" x2="-99" y1="${m.t - 6}" y2="${H - m.b}"/>
    <path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    ${marks}<circle class="hl" r="6" cx="-99" cy="-99" fill="${color}"/></svg>`;
  const svg = $('svg', host), xh = $('.xh', svg), hl = $('.hl', svg);
  hover(host, svg, pts.map(p => X(p.x)), W, i => tip(pts[i]), i => {
    const x = i < 0 ? -99 : X(pts[i].x);
    xh.setAttribute('x1', x); xh.setAttribute('x2', x);
    hl.setAttribute('cx', x); hl.setAttribute('cy', i < 0 ? -99 : Y(pts[i].y));
  });
}

// Bar path with 4px rounded top, flat on the baseline.
function barPath(x, y, w, base) {
  const h = base - y, r = Math.min(4, w / 2, h);
  if (h <= 0) return '';
  return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${base}Z`;
}

function barChart(host, { bars, ref, tip, label }) {
  bars = bars.slice(-16);
  if (!bars.length) { host.innerHTML = '<p class="empty">No AMRAP sets logged for this exercise yet.</p>'; return; }
  const W = Math.max(260, host.clientWidth), H = 180, m = { l: 32, r: 12, t: 40, b: 22 };
  const t = niceTicks(0, Math.max(ref || 0, ...bars.map(b => b.y)) * 1.05), y1 = t[t.length - 1];
  const Y = v => m.t + (1 - v / y1) * (H - m.t - m.b);
  const band = (W - m.l - m.r) / bars.length, bw = Math.min(26, band - 2);
  const cx = i => m.l + band * i + band / 2;
  const rects = bars.map((b, i) => `<path class="bar" d="${barPath(cx(i) - bw / 2, Y(b.y), bw, Y(0))}" fill="${b.color}" ${b.dim ? 'fill-opacity=".45"' : ''}/>`).join('');
  const refY = Y(ref);
  host.innerHTML = `<svg class="viz" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="${esc(label)}">
    ${axisY(t, Y, m, W)}${axisX(bars[0].x, bars[bars.length - 1].x, H, m, W)}
    ${rects}<line class="base" x1="${m.l}" x2="${W - m.r}" y1="${Y(0)}" y2="${Y(0)}"/>
    ${ref ? `<line class="ref" x1="${m.l}" x2="${W - m.r}" y1="${refY}" y2="${refY}"/>` : ''}</svg>`;
  const svg = $('svg', host), els = svg.querySelectorAll('.bar');
  hover(host, svg, bars.map((_, i) => cx(i)), W, i => tip(bars[i]), i => {
    svg.classList.toggle('focusing', i >= 0);
    els.forEach((el, j) => el.classList.toggle('f', j === i));
  });
}

function stackChart(host, { cols, days }) {
  if (!cols.some(c => c.total > 0)) { host.innerHTML = '<p class="empty">No workouts in the last 10 weeks.</p>'; return; }
  const W = Math.max(260, host.clientWidth), H = 190, m = { l: 40, r: 12, t: 40, b: 22 };
  const t = niceTicks(0, Math.max(...cols.map(c => c.total))), y1 = t[t.length - 1];
  const Y = v => m.t + (1 - v / y1) * (H - m.t - m.b);
  const band = (W - m.l - m.r) / cols.length, bw = Math.min(30, band - 4);
  const cx = i => m.l + band * i + band / 2;
  const GAP = 2;
  const segs = cols.map((c, i) => {
    let acc = 0, out = '';
    const top = days.filter(d => c.parts[d] > 0).pop();
    for (const d of days) {
      const v = c.parts[d];
      if (!v) continue;
      const yb = Y(acc), yt = Y(acc + v);
      acc += v;
      const x = cx(i) - bw / 2, base = yb - (acc - v > 0 ? GAP : 0);
      out += d === top
        ? `<path d="${barPath(x, yt, bw, base)}" fill="${volColor(d)}"/>`
        : `<rect x="${x}" y="${yt}" width="${bw}" height="${Math.max(0, base - yt)}" fill="${volColor(d)}"/>`;
    }
    return `<g class="bar">${out}</g>`;
  }).join('');
  host.innerHTML = `<svg class="viz" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="Weekly volume by day">
    ${axisY(t, Y, m, W)}${axisX(cols[0].x, cols[cols.length - 1].x, H, m, W, x => `wk ${dShort(x)}`)}
    ${segs}<line class="base" x1="${m.l}" x2="${W - m.r}" y1="${Y(0)}" y2="${Y(0)}"/></svg>`;
  const svg = $('svg', host), els = svg.querySelectorAll('.bar');
  hover(host, svg, cols.map((_, i) => cx(i)), W, i => {
    const c = cols[i];
    return `<b>Week of ${dShort(c.x)}</b><br>${days.filter(d => c.parts[d]).map(d => `${volLabel(d)} ${fmt(c.parts[d])}`).join(' · ') || 'Rest week'}${c.total ? `<br>Total ${fmt(c.total)} ${units()}` : ''}`;
  }, i => {
    svg.classList.toggle('focusing', i >= 0);
    els.forEach((el, j) => el.classList.toggle('f', j === i));
  });
}

/* ---------- sheet, toast, timers ---------- */

function openSheet(html) {
  $('#sheet .panel').innerHTML = `<button class="x" data-action="closeSheet" aria-label="Close">×</button>${html}`;
  $('#sheet').hidden = false;
  drawThumbs();
}

// A tappable preview of a workout's summary picture, shown on the workout-done screen and in History.
const shareCta = s => `<button class="share-cta" data-action="shareWorkout" data-id="${s.id}">
  <canvas data-thumb="${s.id}" aria-hidden="true"></canvas>
  <span><b>Share this workout</b><small>A picture of your numbers for your story or a chat. Add your own photo to show off your lifts.</small><em>Make the picture</em></span>
</button>`;
// Draws each preview once Saira has loaded (canvas only uses a web font after that).
function drawThumbs() {
  const cvs = [...document.querySelectorAll('canvas[data-thumb]')];
  if (!cvs.length) return;
  document.fonts.load('italic 800 40px Saira').catch(() => {}).then(() => {
    cvs.forEach(cv => { const s = state.sessions.find(x => x.id === cv.dataset.thumb); if (s) drawCard(cv, workoutCard(s)); });
  });
}
function closeSheet() { $('#sheet').hidden = true; }

// Undo: risky actions save a snapshot first and show a toast with an Undo button for a few seconds.
let undoSnap = null;
const snapshot = () => { undoSnap = JSON.stringify(state); };

let toastT;
function toast(msg, undo = false) {
  const t = $('#toast');
  t.innerHTML = esc(msg) + (undo ? ' <button data-action="undo">Undo</button>' : '');
  t.classList.toggle('has-btn', undo);
  clearTimeout(toastT);
  t.classList.add('on');
  toastT = setTimeout(() => t.classList.remove('on', 'has-btn'), undo ? 6000 : 2400);
}

/* Hold timer for timed sets (planks): tap ▶ to start, tap again to stop. The seconds go into the set, it's ticked,
 * and the rest timer starts. It beeps once you reach the set's goal. */
const hold = { e: null, s: null, start: 0, iv: null, beeped: false };
function tickHold() {
  const en = state.active?.entries[hold.e];
  if (!en) return stopHold(false);
  const secs = Math.floor((Date.now() - hold.start) / 1000);
  const inp = $(`[data-bind="setR"][data-e="${hold.e}"][data-s="${hold.s}"]`);
  if (inp) inp.value = secs;
  const goal = en.amrap && hold.s === en.sets.length - 1 ? en.target : en.reps;
  if (!hold.beeped && secs >= goal) { hold.beeped = true; beep(); }
}
function stopHold(record) {
  clearInterval(hold.iv);
  hold.iv = null;
  const en = state.active?.entries[hold.e];
  if (record && en) {
    const st = en.sets[hold.s];
    st.reps = Math.floor((Date.now() - hold.start) / 1000);
    st.done = true;
    save();
    startRest(restFor(en));
  }
  hold.e = hold.s = null;
  if (state.active) render();
}

// Rest timer: counts down after each ticked set, beeps at zero, then counts up so you can see how far over you are.
// The end time is saved with the workout, so the timer is still right if iOS suspends or reloads the app.
const rest = { end: 0, iv: null, beeped: false };
function startRest(sec) {
  if (sec) runRest(Date.now() + sec * 1000);
}
function runRest(end) {
  rest.end = end;
  rest.beeped = end <= Date.now();
  if (state.active) { state.active.restEnd = end; save(); }
  clearInterval(rest.iv);
  rest.iv = setInterval(showRest, 250);
  showRest();
}
function showRest() {
  const left = Math.ceil((rest.end - Date.now()) / 1000);
  if (left < -600) return stopRest();
  $('#restBar').hidden = false;
  $('#restBar').classList.toggle('go', left <= 0);
  $('#restLabel').textContent = left > 0 ? 'Rest' : 'Next set';
  $('#restTime').textContent = left > 0 ? mmss(left) : `+${mmss(-left)}`;
  if (left <= 0 && !rest.beeped) {
    rest.beeped = true;
    if (left > -5) beep(); // don't beep late after the app was in the background
  }
}

// Keeps the screen on during a workout (Screen Wake Lock API, iOS 16.4+), since iOS pauses web apps when the phone locks.
let wakeLock = null;
async function keepAwake() {
  const want = !!state.active && state.settings.awake !== false && document.visibilityState === 'visible';
  try {
    if (want && !wakeLock && 'wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!want && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch (e) { /* not supported or denied */ }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  keepAwake();
  tickElapsed();
  if (state.active?.restEnd && !$('#restBar').hidden) showRest();
});

let actx;
function primeAudio() {
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch (e) { /* no audio */ }
}
function beep() {
  navigator.vibrate?.(300);
  if (!actx) return;
  [0, 0.3].forEach(t => {
    const o = actx.createOscillator(), g = actx.createGain(), at = actx.currentTime + t;
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.35, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
    o.connect(g).connect(actx.destination);
    o.start(at); o.stop(at + 0.22);
  });
}
function stopRest() {
  clearInterval(rest.iv);
  $('#restBar').hidden = true;
  if (state.active?.restEnd) { delete state.active.restEnd; save(); }
}

function tickElapsed() {
  const el = $('#elapsed');
  if (el && state.active) el.textContent = mmss(Math.floor((Date.now() - state.active.start) / 1000));
}
setInterval(tickElapsed, 1000);

/* ---------- data import / export ---------- */

// Hands a file to the iPhone share sheet (Save to Files, AirDrop…), or downloads it where sharing isn't available.
// Resolves false if the person cancelled.
async function shareFile(name, text, type, title) {
  const blob = text instanceof Blob ? text : new Blob([text], { type });
  try {
    const file = new File([blob], name, { type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title });
      return true;
    }
  } catch (e) { if (e.name === 'AbortError') return false; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return true;
}

async function exportData() {
  const ok = await shareFile(`zeed-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(state), 'application/json', 'Zeed backup');
  if (ok) backedUp();
}

/* Shareable image: a 1080 × 1080 square (the size that shares everywhere). A stripe in the day's colour runs along
 * the Z's diagonal behind the title, then three stat tiles, then a list (top sets, or biggest gains for a month), and
 * the Zeed mark with "Add a little more." at the foot. (Your own photo has its own styles: drawPhotoCard.)
 * c = { title, sub, color, stats: [[value, label]] (3), listTitle, rows: [[left, right, pr]] } */
function drawCard(cv, c) {
  const W = 1080, H = 1080;
  cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  const font = (px, w = 600) => `${w} ${px}px -apple-system, "Segoe UI", Roboto, sans-serif`;
  const brand = px => `italic 800 ${px}px Saira, -apple-system, "Segoe UI", sans-serif`; // Saira ExtraBold Italic
  const box = (bx, by, bw, bh, r) => { x.beginPath(); if (x.roundRect) x.roundRect(bx, by, bw, bh, r); else x.rect(bx, by, bw, bh); x.fill(); };
  const fit = (t, max) => {
    if (x.measureText(t).width <= max) return t;
    while (t.length > 1 && x.measureText(`${t}…`).width > max) t = t.slice(0, -1);
    return `${t}…`;
  };
  // Text in the brand font that shrinks until it fits, down to `min` pixels, and only then gets cut off.
  const shrink = (t, px, min, max) => { x.font = brand(px); while (px > min && x.measureText(t).width > max) x.font = brand(px -= 2); return fit(t, max); };
  const right = (t, X, Y) => x.fillText(t, X - x.measureText(t).width, Y);

  x.fillStyle = '#0f1113'; x.fillRect(0, 0, W, H);
  // The stripe, along the Z's diagonal, kept to the top so it never runs under the numbers.
  x.save(); x.beginPath(); x.rect(0, 0, W, 330); x.clip(); x.translate(W * 0.62, 150); x.rotate(-0.78);
  x.fillStyle = c.color; x.fillRect(-900, -120, 1800, 240);
  x.fillStyle = 'rgba(255,255,255,.1)'; x.fillRect(-900, 135, 1800, 20); x.restore();

  x.fillStyle = '#fff'; x.fillText(shrink(c.title.toUpperCase(), 104, 60, W - 160), 80, 175);
  x.font = font(32); x.globalAlpha = 0.85; x.fillText(fit(c.sub, W - 160), 84, 228); x.globalAlpha = 1;

  const n = c.stats.length, gap = 20, bw = (W - 160 - gap * (n - 1)) / n;
  c.stats.forEach(([v, l], i) => {
    const bx = 80 + i * (bw + gap);
    x.fillStyle = 'rgba(255,255,255,.1)'; box(bx, 300, bw, 150, 24);
    x.fillStyle = '#fff'; x.fillText(shrink(String(v), 66, 34, bw - 48), bx + 26, 382);
    x.fillStyle = '#b4b8bf'; x.font = font(28); x.fillText(fit(l, bw - 48), bx + 26, 425);
  });

  x.fillStyle = '#b4b8bf'; x.font = font(26, 700); x.fillText(c.listTitle, 80, 520);
  let y = 580;
  for (const [left, rightText, pr] of c.rows.slice(0, 6)) {
    x.fillStyle = pr ? '#fff' : 'rgba(255,255,255,.28)'; box(80, y - 30, 8, 38, 4);
    x.font = brand(34); const rw = rightText ? x.measureText(rightText).width : 0;
    x.fillStyle = '#fff'; if (rightText) right(rightText, W - 80, y);
    x.font = font(34); const name = fit(left, W - 80 - rw - 40 - 106 - (pr ? 80 : 0)); x.fillText(name, 106, y);
    if (pr) {
      const nw = x.measureText(name).width;
      x.fillStyle = '#fff'; box(106 + nw + 14, y - 28, 60, 34, 17);
      x.fillStyle = c.color; x.font = brand(22); x.fillText('PR', 106 + nw + 29, y - 4);
    }
    y += 72;
  }

  // Footer: the Zeed mark (its dot in the day's colour), the name, and the slogan.
  const mh = 46, mk = mh / MARK_BOX[3];
  x.save(); x.translate(80, H - 112); x.scale(mk, mk); x.translate(-MARK_BOX[0], -MARK_BOX[1]);
  x.fillStyle = '#fff'; x.fill(new Path2D(MARK_PATH));
  x.fillStyle = c.color; x.beginPath(); x.arc(MARK_DOT[0], MARK_DOT[1], MARK_DOT[2], 0, Math.PI * 2); x.fill(); x.restore();
  x.fillStyle = '#fff'; x.font = brand(36); x.fillText('Zeed', 80 + MARK_BOX[2] * mk + 12, H - 76);
  x.font = font(28); x.globalAlpha = 0.8; right('Add a little more.', W - 80, H - 78); x.globalAlpha = 1;
}

/* With your own photo there are three styles to swipe between, each keeping the top of the photo clear:
 * a record (your best new lift, huge), what you added (with your lifts underneath) and the total you moved. */
const PHOTO_STYLES = { record: 'Record', added: 'Added', total: 'Total' };
// "About an elephant": rough everyday weights in kilograms, lightest first.
const HEFTS = [[180, 'a gorilla', 'gorillas'], [450, 'a grand piano', 'grand pianos'], [700, 'a dairy cow', 'dairy cows'],
  [1200, 'a small car', 'small cars'], [2300, 'a white rhino', 'white rhinos'], [6000, 'an elephant', 'elephants'],
  [12000, 'a double-decker bus', 'double-decker buses'], [30000, 'a humpback whale', 'humpback whales']];
function heftOf(v) {
  const h = HEFTS.filter(x => v >= x[0] * 0.9).pop();
  if (!h) return '';
  const n = Math.max(1, Math.round(v / h[0]));
  return `That's about ${n === 1 ? h[1] : `${n} ${h[2]}`}`;
}
const photoStyles = p => [p.record && 'record', p.added > 0 && 'added', 'total'].filter(Boolean);
// The big number and the small unit beside it, for one lift.
const liftParts = (X, w, reps) => (isBW(X) ? [fmt(reps), repUnit(X)] : [fmt(w || 0), unitLabel(X)]);

// What a workout's photo styles show: your lifts (records first, then heaviest), the weight added and the best record.
function workoutPhoto(s) {
  const prs = new Set((s.prs || []).map(p => p.exId));
  const lifts = s.entries.map(en => {
    const X = unitSrc(en), done = en.sets.filter(st => st.done && st.reps > 0);
    if (!done.length) return null;
    const top = done.reduce((a, b) => (b.reps > a.reps ? b : a));
    const [big, unit] = liftParts(X, en.weight, top.reps);
    return { en, X, name: en.name, big, unit, reps: isBW(X) ? '' : `× ${top.reps}`, pr: prs.has(en.exId),
      heft: isBW(X) || isAssist(X) ? 0 : loadKg(X, en.weight) };
  }).filter(Boolean).sort((a, b) => b.pr - a.pr || b.heft - a.heft);
  // Weight added for next time: every increase (or assistance removed), in your unit. Extra reps aren't weight.
  const added = r1((s.outcomes || []).reduce((t, o) => {
    const X = unitSrc(o);
    return o.status === 'up' && !isBW(X) ? t + inUnits(toKg(X, Math.abs(o.to - o.from))) : t;
  }, 0));
  let record = null;
  const best = lifts.find(l => l.pr);
  if (best) {
    const { en, X } = best, at = new Date(s.date).getTime();
    const before = bestsFor(en.exId, state.sessions.filter(x => x.id !== s.id && new Date(x.date).getTime() < at));
    let note;
    if (isBW(X)) note = progOf(X) === 'time' ? 'Your longest hold yet' : 'Your most reps in a set';
    else if (isAssist(X)) note = 'Your least assistance yet';
    else if (en.weight > before.heavy) note = `${wt(X, r2(en.weight - before.heavy))} more than you've lifted before`;
    else if (bestsFor(en.exId, [s]).e1rm > before.e1rm * 1.005) note = 'Your best estimated max yet';
    else note = 'Your most reps ever at this weight';
    record = { ...best, note };
  }
  const sets = s.entries.reduce((n, en) => n + en.sets.filter(st => st.done).length, 0);
  return { day: slot(s.day).title, kg: sessionVolume(s), sets, mins: Math.max(1, Math.round((new Date(s.date) - s.start) / 60000)),
    added, records: (s.prs || []).length, lifts, record };
}

function drawPhotoCard(cv, c, photo, style) {
  const W = 1080, p = c.photo;
  cv.width = W; cv.height = W;
  const x = cv.getContext('2d');
  const B = px => `italic 800 ${px}px Saira, -apple-system, "Segoe UI", sans-serif`;
  const S = px => `600 ${px}px -apple-system, "Segoe UI", Roboto, sans-serif`;
  const soft = 'rgba(255,255,255,.78)';
  const hex = c.color.replace('#', '');
  // The day's colour, lightened enough to read as text on the shaded photo.
  const tint = /^[0-9a-f]{6}$/i.test(hex) ? `rgb(${[0, 2, 4].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.55 + 255 * 0.45)).join(',')})` : '#fff';
  const widthOf = (t, font) => { x.font = font; return x.measureText(t).width; };
  const fit = (t, font, max) => {
    if (widthOf(t, font) <= max) return t;
    while (t.length > 1 && x.measureText(`${t}…`).width > max) t = t.slice(0, -1);
    return `${t}…`;
  };
  const text = (t, X, Y, font, col = '#fff', align = 'left') => {
    x.font = font; x.fillStyle = col; x.textAlign = align; x.fillText(t, X, Y);
    const w = x.measureText(t).width; x.textAlign = 'left'; return w;
  };
  // Shrinks the brand font until the text fits.
  const sizeFor = (t, px, min, max) => { while (px > min && widthOf(t, B(px)) > max) px -= 2; return px; };
  const line = Y => { x.fillStyle = 'rgba(255,255,255,.28)'; x.fillRect(64, Y, 952, 2); };
  const tagWidth = label => Math.max(68, widthOf(label, B(32)) + 30) + 14;
  const tag = (label, X, Y) => {
    const w = tagWidth(label) - 14;
    x.fillStyle = '#b8e62e'; x.beginPath(); x.moveTo(X + 14, Y - 32); x.lineTo(X + w + 14, Y - 32); x.lineTo(X + w, Y + 6); x.lineTo(X, Y + 6); x.closePath(); x.fill();
    text(label, X + w / 2 + 7, Y - 2, B(32), '#14240a', 'center');
  };
  // A huge number with its unit beside it, shrunk together to fit.
  const hero = (num, unit, Y, px, max) => {
    const k = Math.min(1, max / (widthOf(num, B(px)) + 14 + widthOf(unit, B(px * 0.36))));
    const w = text(num, 58, Y, B(px * k));
    text(unit, 72 + w, Y, B(px * 0.36 * k));
  };

  // Your photo, cropped to the square. Only the lower part is shaded, so the top stays as you took it.
  x.fillStyle = '#0f1113'; x.fillRect(0, 0, W, W);
  const k = Math.max(W / photo.width, W / photo.height);
  x.drawImage(photo, (W - photo.width * k) / 2, (W - photo.height * k) / 2, photo.width * k, photo.height * k);
  const g = x.createLinearGradient(0, 300, 0, W);
  g.addColorStop(0, 'rgba(8,9,12,0)'); g.addColorStop(0.3, 'rgba(8,9,12,.52)'); g.addColorStop(0.55, 'rgba(8,9,12,.76)'); g.addColorStop(1, 'rgba(8,9,12,.96)');
  x.fillStyle = g; x.fillRect(0, 300, W, W - 300);

  // Logo: a soft round shadow fading in from the corner keeps it clear on bright photos, with no box around it.
  const r = x.createRadialGradient(W, 0, 0, W, 0, 470);
  r.addColorStop(0, 'rgba(8,9,12,.88)'); r.addColorStop(0.45, 'rgba(8,9,12,.6)'); r.addColorStop(1, 'rgba(8,9,12,0)');
  x.fillStyle = r; x.fillRect(W - 520, 0, 520, 470);
  const mk = 56 / MARK_BOX[3], mw = MARK_BOX[2] * mk, lx = 1026 - widthOf('Zeed', B(58)) - 14 - mw;
  x.save(); x.translate(lx, 52); x.scale(mk, mk); x.translate(-MARK_BOX[0], -MARK_BOX[1]);
  x.fillStyle = '#fff'; x.fill(new Path2D(MARK_PATH));
  x.fillStyle = c.color; x.beginPath(); x.arc(MARK_DOT[0], MARK_DOT[1], MARK_DOT[2], 0, Math.PI * 2); x.fill(); x.restore();
  text('Zeed', lx + mw + 14, 106, B(58));

  if (style === 'record') {
    const l = p.record;
    text('NEW RECORD', 66, 568, B(58), '#b8e62e');
    text(fit(l.name, S(40), 940), 66, 628, S(40));
    const repsW = l.reps ? widthOf(l.reps, B(110)) + 40 : 0;
    hero(l.big, l.unit, 852, 250, 950 - repsW);
    if (l.reps) text(l.reps, 1016, 852, B(110), '#fff', 'right');
    text(l.note, 66, 910, S(34));
    line(940);
    const first = p.kg > 0 ? [bigKg(p.kg), 'moved'] : [`${p.mins} min`, 'session'];
    const mid = p.added > 0 ? [`+${fmt(p.added)} ${units()}`, 'added'] : [String(p.sets), 'sets'];
    const last = p.records > 1 || p.kg <= 0 ? [String(p.records), p.records > 1 ? 'records' : 'record'] : [`${p.mins} min`, 'session'];
    [[first, 66, 'left'], [mid, 540, 'center'], [last, 1016, 'right']].forEach(([[v, label], X, a]) => {
      text(v, X, 1006, B(sizeFor(v, 52, 30, 300)), '#fff', a); text(label, X, 1046, S(28), soft, a);
    });
  } else if (style === 'added') {
    const rows = p.lifts.slice(0, 3), top = 672 + (3 - rows.length) * 70;
    hero(`+${fmt(p.added)}`, units(), top, 210, 950);
    const head = `ADDED ON ${p.day.toUpperCase()}`;
    text(head, 66, top + 64, B(sizeFor(head, 46, 30, 950)), tint);
    rows.forEach((l, i) => {
      const Y = top + 156 + i * 70;
      line(Y - 50);
      const v = `${l.big} ${l.unit}${l.reps ? ` ${l.reps}` : ''}`, vw = widthOf(v, B(44));
      text(v, 1016, Y + 2, B(44), '#fff', 'right');
      const tw = l.pr ? tagWidth('PR') + 22 : 0;
      text(fit(l.name, S(34), 950 - vw - tw - 30), 66, Y, S(34));
      if (l.pr) tag('PR', 1016 - vw - tw, Y);
    });
    text(p.kg > 0 ? `${bigKg(p.kg)} moved in ${p.mins} minutes` : `${p.sets} sets in ${p.mins} minutes`, 66, 1046, S(28), soft);
  } else {
    // Total: also used for the month, where the three columns are your biggest gains.
    if (p.kg > 0) hero(fmt(Math.round(inUnits(p.kg))), units(), 712, 220, 950);
    else hero(String(p.sets), 'sets', 712, 220, 950);
    const head = `${p.kg > 0 ? 'MOVED' : 'DONE'} ${p.when || `ON ${p.day.toUpperCase()}`}`;
    text(head, 66, 778, B(sizeFor(head, 46, 30, 950)), tint);
    const heft = p.kg > 0 ? heftOf(p.kg) : '';
    if (heft) text(heft, 66, 824, S(32), soft);
    line(846);
    const places = [[66, 'left'], [540, 'center'], [1016, 'right']];
    p.lifts.slice(0, 3).forEach((l, i) => {
      const [X, a] = places[i];
      const px = sizeFor(l.big, 96, 50, 190), nw = widthOf(l.big, B(px)), all = nw + 8 + widthOf(l.unit, B(32));
      const L = a === 'left' ? X : a === 'center' ? X - all / 2 : X - all;
      text(l.big, L, 946, B(px)); text(l.unit, L + nw + 8, 946, B(32));
      text(fit(l.name.replace(/ \(.*\)/, ''), S(28), 300), X, 990, S(28), '#fff', a);
      const label = l.tag || (l.pr ? 'PR' : '');
      const rw = l.reps ? widthOf(l.reps, S(28)) : 0, tw = label ? tagWidth(label) : 0, gap = rw && tw ? 14 : 0;
      const R = a === 'left' ? X : a === 'center' ? X - (rw + gap + tw) / 2 : X - (rw + gap + tw);
      if (l.reps) text(l.reps, R, 1042, S(28), soft);
      if (label) tag(label, R + rw + gap, 1042);
    });
  }
}

// Picture sheet: a live preview with a colour background, or one of your own photos behind it, then save.
const share = { card: null, name: '', photo: null, style: null };
function openShare(card, name) {
  Object.assign(share, { card, name, photo: null, style: null });
  openSheet(`
  <h2>Summary picture</h2>
  <canvas id="shareCv" class="share-cv"></canvas>
  <div class="share-styles" id="shareStyles" hidden></div>
  <button class="btn primary block" data-action="shareSend">Save picture</button>
  <div class="btnrow" style="margin-top:8px">
    <label class="btn small ghost" style="text-align:center">Use my own photo<input type="file" accept="image/*" data-bind="sharePhoto" hidden></label>
    <button class="btn small ghost" data-action="sharePhotoClear" id="sharePhotoClear" hidden>Remove photo</button>
  </div>`);
  // Swipe across the picture to change style.
  const cv = $('#shareCv');
  let from = null;
  cv.addEventListener('pointerdown', e => { from = e.clientX; });
  cv.addEventListener('pointercancel', () => { from = null; });
  cv.addEventListener('pointerup', e => {
    const dx = from === null ? 0 : e.clientX - from;
    from = null;
    if (share.photo && Math.abs(dx) > 40) stepStyle(dx < 0 ? 1 : -1);
  });
  // Canvas text only uses a web font once it has loaded, so wait for Saira (it's cached, so this is quick).
  document.fonts.load('italic 800 40px Saira').catch(() => {}).then(drawShare);
}

function drawShare() {
  const { card, photo } = share, cv = $('#shareCv'), bar = $('#shareStyles');
  if (!cv) return;
  const list = photo ? photoStyles(card.photo) : [];
  if (photo && !list.includes(share.style)) share.style = list[0];
  if (photo) drawPhotoCard(cv, card, photo, share.style); else drawCard(cv, card);
  cv.classList.toggle('swipe', list.length > 1);
  bar.hidden = list.length < 2;
  bar.innerHTML = list.map(k => `<button data-action="shareStyle" data-k="${k}" class="${k === share.style ? 'on' : ''}" aria-pressed="${k === share.style}">${PHOTO_STYLES[k]}</button>`).join('');
  $('#sharePhotoClear').hidden = !photo;
}
function stepStyle(d) {
  const list = photoStyles(share.card.photo);
  share.style = list[(list.indexOf(share.style) + d + list.length) % list.length];
  drawShare();
}

function setSharePhoto(file) {
  if (!file) return;
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => {
    share.photo = img;
    drawShare();
    URL.revokeObjectURL(url);
  };
  img.onerror = () => toast('That photo could not be opened');
  img.src = url;
}

// Share images: the stripe and logo dot are the day's colour (brand grey in Mono).
const cardTint = c => (themeNow() === 'mono' ? '#6b7280' : getComputedStyle(document.documentElement).getPropertyValue(`--d${c}`).trim() || '#2f6bff');
const streakNote = () => { const s = weekStats().streak; return s > 1 ? ` · ${s}-week streak` : ''; };
// A total in your unit, from kilograms; big totals are shortened (tonnes, or thousands of pounds).
const bigKg = v => {
  const n = Math.round(inUnits(v));
  if (units() === 'lb') return n >= 100000 ? `${fmt(Math.round(n / 100) / 10)}k lb` : `${fmt(n)} lb`;
  return n >= 10000 ? `${fmt(Math.round(n / 100) / 10)} t` : `${fmt(n)} kg`;
};

// A workout's picture: lifted, sets and records, then each exercise's best set with PRs tagged.
function workoutCard(s) {
  const mins = Math.max(1, Math.round((new Date(s.date) - s.start) / 60000));
  const sets = s.entries.reduce((n, en) => n + en.sets.filter(st => st.done).length, 0);
  const prNames = new Set((s.prs || []).map(p => p.name));
  const rows = s.entries.map(en => {
    const X = unitSrc(en), done = en.sets.filter(st => st.done && st.reps > 0);
    if (!done.length) return null;
    const top = done.reduce((a, b) => (b.reps > a.reps ? b : a));
    const right = isBW(X) ? `${top.reps} ${repUnit(X)}` : `${wt(X, en.weight)} × ${top.reps}`;
    return [en.name, right, prNames.has(en.name)];
  }).filter(Boolean);
  return {
    title: slot(s.day).title, sub: `${dShort(s.date)} · ${mins} min${streakNote()}`, color: cardTint(slot(s.day).c),
    stats: [[bigKg(sessionVolume(s)), 'lifted'], [sets, 'sets'], [(s.prs || []).length, 'records']],
    listTitle: 'TOP SETS', rows, photo: workoutPhoto(s),
  };
}

function monthCard(off) {
  const now = new Date(), from = new Date(now.getFullYear(), now.getMonth() + off, 1), to = new Date(from.getFullYear(), from.getMonth() + 1, 1);
  const inM = d => { const t = new Date(d).getTime(); return t >= from.getTime() && t < to.getTime(); };
  const ss = state.sessions.filter(s => inM(s.date));
  const weeks = Math.max(1, ((Math.min(to, now) - from) / DAY_MS) / 7);
  const gains = state.exercises.map(e => {
    const l = e.log.filter(x => inM(x.d));
    if (!l.length) return null;
    const start = ([...e.log].reverse().find(x => new Date(x.d) < from) || e.log[0]).w, end = l[l.length - 1].w;
    return (isAssist(e) ? start - end : end - start) > 0 ? { e, start, end, pct: start ? Math.abs(end - start) / start : 0 } : null;
  }).filter(Boolean).sort((a, b) => b.pct - a.pct);
  const ups = state.exercises.reduce((n, e) => n + e.log.filter(l => l.why === 'up' && inM(l.d)).length, 0);
  const prs = ss.flatMap(s => s.prs || []);
  // The list: biggest gains first (tagged PR if that lift set a record this month), then any other records.
  const prNames = new Set(prs.map(p => p.name));
  const rows = gains.map(g => [g.e.name, `${fmt(g.start)} → ${wt(g.e, g.end)}`, prNames.has(g.e.name)]);
  [...prNames].filter(nm => !gains.some(g => g.e.name === nm)).forEach(nm => rows.push([nm, 'new record', true]));
  // With your own photo, the month shows the total you moved and your three biggest gains.
  const moved = ss.reduce((n, s) => n + sessionVolume(s), 0), month = from.toLocaleDateString(undefined, { month: 'long' });
  const photo = {
    kg: moved, sets: ss.reduce((n, s) => n + s.entries.reduce((m, en) => m + en.sets.filter(st => st.done).length, 0), 0),
    added: 0, record: null, when: `IN ${month.toUpperCase()}`,
    lifts: gains.slice(0, 3).map(g => {
      const [big, unit] = liftParts(g.e, g.end, g.end), d = fmt(r2(Math.abs(g.end - g.start)));
      return { name: g.e.name, big, unit, tag: isAssist(g.e) ? `−${d}` : `+${d}` };
    }),
  };
  return {
    photo, title: month,
    sub: `${from.getFullYear()} · ${fmt(Math.round(ss.length / weeks * 10) / 10)} a week · ${ups} increase${ups === 1 ? '' : 's'}${streakNote()}`, color: cardTint(1),
    stats: [[ss.length, 'workouts'], [bigKg(moved), 'lifted'], [prs.length, 'records']],
    listTitle: rows.length ? 'BIGGEST GAINS' : 'THIS MONTH', rows: rows.length ? rows : [['Keep training', 'gains show here', false]],
  };
}

// One row per set, for spreadsheets.
function exportCSV() {
  const q = v => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v);
  const rows = [['date', 'program', 'day', 'session', 'exercise', 'set', 'weight', 'unit', 'weight_logged_as', 'reps_or_seconds', 'amrap_set', 'done', 'energy', 'session_note']];
  for (const s of state.sessions) {
    for (const en of s.entries) {
      const X = unitSrc(en);
      en.sets.forEach((st, j) => rows.push([
        s.date.slice(0, 10), PROGRAMS[s.program]?.name || PROGRAMS.ppl.name, dayLabel(s.day), s.test ? 'AMRAP test' : 'Volume', en.name, j + 1,
        isBW(X) ? '' : en.weight, isBW(X) ? repUnit(X) : unitOf(X), isBW(X) ? 'bodyweight' : isAssist(X) ? 'assistance' : loadOf(X),
        st.reps, en.amrap && j === en.sets.length - 1 ? 'yes' : '', st.done ? 'yes' : 'no', s.energy ?? '', s.note ?? '',
      ]));
    }
  }
  shareFile(`zeed-workouts-${new Date().toISOString().slice(0, 10)}.csv`, rows.map(r => r.map(q).join(',')).join('\n'), 'text/csv', 'Zeed workouts');
}

function backedUp() {
  state.lastBackup = Date.now();
  save();
  if (ui.tab === 'today' && !state.active) render();
}

function importData(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const s = JSON.parse(reader.result);
      if (!Array.isArray(s.exercises) || !Array.isArray(s.sessions)) throw new Error('bad file');
      if (!confirm(`Replace everything on this phone with the backup (${s.sessions.length} workouts)?`)) return;
      ready(upgrade(s));
      save(); render(); toast('Backup restored');
    } catch (e) { toast('That file is not a Zeed backup'); }
  };
  reader.readAsText(file);
  $('#importFile').value = '';
}

/* ---------- events ---------- */

const actions = {
  tab: b => { ui.tab = b.dataset.tab; window.scrollTo(0, 0); render(); },
  setupProgram: b => {
    state.settings.program = b.dataset.p;
    state.settings.sessions = PROGRAMS[b.dataset.p].def;
    ensurePlans();
    save(); render();
  },
  setupSessions: b => { state.settings.sessions = +b.dataset.n; save(); render(); },
  sessions: b => { state.settings.sessions = +b.dataset.n; save(); render(); toast(`${b.dataset.n} days a week`); },
  finishSetup: () => {
    const now = new Date();
    if (!state.settings.sessions) state.settings.sessions = prog().def;
    programExercises().forEach(e => {
      if (!isBW(e)) e.weight = Number(e.weight) || 0;
      e.log = [{ d: now.toISOString(), w: levelOf(e), why: 'start' }];
    });
    state.setupDone = true;
    save();
    navigator.storage?.persist?.();
    render();
  },
  // Program tab: preview a program before switching to it.
  programSheet: b => openSheet(programSheetHtml(b.dataset.p)),
  switchProgram: b => {
    if (state.active) { toast('Finish or discard the current workout first'); return; }
    snapshot();
    const p = b.dataset.p;
    state.settings.program = p;
    state.settings.sessions = +b.dataset.n || PROGRAMS[p].def;
    ensurePlans(p);
    ui.day = null; ui.test = null; ui.progDay = null;
    save(); closeSheet(); render();
    toast(`Switched to ${PROGRAMS[p].name}. Weights and history kept.`, true);
  },
  resetPlan: b => {
    snapshot();
    delete state.plans[planKey(b.dataset.day)];
    ensurePlans();
    save(); render(); toast(`${dayLabel(b.dataset.day)} plan reset to the default`, true);
  },
  planMove: b => {
    const ids = [...planIds(b.dataset.day)], i = ids.indexOf(b.dataset.id), j = i + Number(b.dataset.dir);
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setPlan(b.dataset.day, ids); save(); render();
  },
  planRemove: b => {
    snapshot();
    setPlan(b.dataset.day, planIds(b.dataset.day).filter(id => id !== b.dataset.id));
    save(); render(); toast(`Removed from ${dayLabel(b.dataset.day)}`, true);
  },
  planAddSheet: b => {
    const day = b.dataset.day;
    openSheet(`<h2>Add to ${slot(day).title}</h2><p class="sub">Adds it to this day's plan. You can still untick it before any session.</p>
      ${librarySheet(day, new Set(planIds(day)), 'planAdd', `data-day="${day}"`)}`);
  },
  planAdd: b => {
    const e = byId(b.dataset.id), day = b.dataset.day;
    if (needsStart(e)) {
      toast(`Enter a starting weight for ${e.name}`);
      $(`[data-bind="pickW"][data-id="${e.id}"]`)?.focus();
      return;
    }
    if (!e.log.length) e.log.push({ d: new Date().toISOString(), w: levelOf(e), why: 'start' });
    setPlan(day, [...planIds(day), e.id]);
    save(); closeSheet(); render(); toast(`${e.name} added to ${dayLabel(day)}`);
  },
  pickDay: b => { ui.day = b.dataset.day; ui.test = null; render(); },
  toggleTest: () => { const day = ui.day || nextDay(); ui.test = !(ui.test ?? testDue(day)); render(); },
  pick: () => {
    const day = ui.day || nextDay();
    openSheet(pickerHtml(day, ui.test ?? testDue(day)));
    updatePicker();
  },
  startPicked: b => {
    const day = b.dataset.day, ids = pickedIds();
    const noWeight = ids.map(byId).find(needsStart);
    if (noWeight) {
      toast(`Enter a starting weight for ${noWeight.name}`);
      $(`[data-bind="pickW"][data-id="${noWeight.id}"]`).focus();
      return;
    }
    const now = new Date().toISOString();
    // Your ticks become this day's plan, in the order shown (plan first, then anything newly ticked).
    setPlan(day, ids);
    ids.map(byId).forEach(e => { if (!e.log.length) e.log.push({ d: now, w: levelOf(e), why: 'start' }); });
    closeSheet();
    startWorkout(day, ui.test ?? testDue(day), ids);
  },
  toggleSet: b => {
    const en = state.active.entries[b.dataset.e], j = +b.dataset.s, s = en.sets[j];
    const am = en.amrap && j === en.sets.length - 1;
    if (!s.done && (s.reps === '' || s.reps === null)) {
      if (am) { toast('Enter how many reps you got first'); $(`[data-bind="setR"][data-e="${b.dataset.e}"][data-s="${j}"]`).focus(); return; }
      s.reps = en.reps;
    }
    s.done = !s.done;
    if (s.done) ui.pop = `${b.dataset.e}-${j}`;
    save();
    primeAudio();
    // In a superset the rest comes after the second exercise, so go straight to it.
    const i = +b.dataset.e, partner = state.active.entries[i + 1];
    if (s.done && en.ss && partner) { stopRest(); toast(`Now ${partner.name}`); }
    else if (s.done) startRest(restFor(en));
    render();
  },
  finish: () => finishWorkout(),
  entryMenu: b => openSheet(entryMenuHtml(+b.dataset.e)),
  entrySwap: b => openSheet(swapHtml(+b.dataset.e)),
  swapEntry: b => {
    const a = state.active, i = +b.dataset.e, e = byId(b.dataset.id), old = a.entries[i];
    if (needsStart(e)) {
      toast(`Enter a starting weight for ${e.name}`);
      $(`[data-bind="pickW"][data-id="${e.id}"]`)?.focus();
      return;
    }
    snapshot();
    if (!e.log.length) e.log.push({ d: new Date().toISOString(), w: levelOf(e), why: 'start' });
    const ne = makeEntry(e, a.test);
    if (old.ss) ne.ss = true;
    a.entries[i] = ne;
    save(); closeSheet(); render();
    toast(`Swapped ${old.name} for ${e.name}`, true);
  },
  repeatLast: b => {
    const day = b.dataset.day;
    startWorkout(day, ui.test ?? testDue(day), repeatIds(day));
  },
  energy: b => {
    const v = +b.dataset.v;
    state.active.energy = state.active.energy === v ? undefined : v;
    save();
    document.querySelectorAll('.energy button').forEach(x => x.classList.toggle('on', +x.dataset.v === state.active.energy));
  },
  nudgeAdd: b => {
    const c = $(`[data-bind="pickToggle"][data-id="${b.dataset.id}"]`);
    if (c) { c.checked = true; updatePicker(); }
  },
  entryMove: b => {
    const es = state.active.entries, i = +b.dataset.e, j = i + Number(b.dataset.dir);
    if (!es[j]) return;
    [es[i], es[j]] = [es[j], es[i]];
    es.forEach(en => { delete en.ss; }); // reordering breaks superset pairs
    save(); closeSheet(); render();
  },
  entrySuperset: b => {
    const es = state.active.entries, i = +b.dataset.e;
    if (es[i].ss) delete es[i].ss;
    else {
      if (es[i - 1]) delete es[i - 1].ss; // an exercise is in one pair at most
      delete es[i + 1]?.ss;
      es[i].ss = true;
    }
    save(); closeSheet(); render();
  },
  entrySet: b => {
    const en = state.active.entries[b.dataset.e];
    if (Number(b.dataset.dir) > 0) {
      const set = { reps: en.reps, done: false };
      // keep the AMRAP set last
      if (en.amrap) en.sets.splice(en.sets.length - 1, 0, set); else en.sets.push(set);
    } else if (en.sets.length > 1) {
      en.sets.splice(en.amrap ? en.sets.length - 2 : en.sets.length - 1, 1);
    }
    save(); closeSheet(); render();
  },
  entryRemove: b => {
    const es = state.active.entries, i = +b.dataset.e, name = es[i].name;
    snapshot();
    if (es[i - 1]) delete es[i - 1].ss;
    es.splice(i, 1);
    save(); closeSheet(); render();
    toast(`Removed ${name}`, true);
  },
  undo: () => {
    if (!undoSnap) return;
    state = JSON.parse(undoSnap);
    undoSnap = null;
    if (hold.iv) { clearInterval(hold.iv); hold.iv = null; }
    save(); closeSheet(); closeFinish(); stopRest(); render();
    if (state.active?.restEnd && Date.now() - state.active.restEnd < 600e3) runRest(state.active.restEnd);
    toast('Undone');
  },
  holdTimer: b => {
    const i = +b.dataset.e, j = +b.dataset.s;
    if (hold.iv && hold.e === i && hold.s === j) return stopHold(true);
    if (hold.iv) stopHold(false);
    primeAudio();
    stopRest();
    Object.assign(hold, { e: i, s: j, start: Date.now(), beeped: false });
    hold.iv = setInterval(tickHold, 250);
    render();
  },
  saveNote: b => {
    byId(b.dataset.id).note = $('#fNote').value.trim();
    save(); closeSheet(); render();
  },
  addToWorkout: () => openSheet(addToWorkoutHtml()),
  addEntry: b => {
    const e = byId(b.dataset.id);
    if (needsStart(e)) {
      toast(`Enter a starting weight for ${e.name}`);
      $(`[data-bind="pickW"][data-id="${e.id}"]`)?.focus();
      return;
    }
    if (!e.log.length) e.log.push({ d: new Date().toISOString(), w: levelOf(e), why: 'start' });
    state.active.entries.push(makeEntry(e, state.active.test));
    save(); closeSheet(); render();
    $(`#en-${state.active.entries.length - 1}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  },
  editSession: b => openSheet(editSessionHtml(state.sessions.find(s => s.id === b.dataset.id))),
  saveSession: b => {
    const s = state.sessions.find(x => x.id === b.dataset.id);
    if (saveSession(s) === false) return;
    render();
    openSheet(sessionDetailHtml(s));
  },
  deloadStart: () => {
    state.deload = { start: Date.now(), end: Date.now() + 7 * DAY_MS };
    save(); render(); toast('Deload week started');
  },
  deloadEnd: () => {
    state.lastDeload = Date.now();
    state.deload = null;
    save(); render();
  },
  snooze: b => {
    state.snooze[b.dataset.k] = Date.now() + Number(b.dataset.days) * DAY_MS;
    save(); render();
  },
  mWeek: b => { ui.mWeek = +b.dataset.w; render(); },
  muscle: b => {
    const m = b.dataset.m, ws = weekStart(new Date());
    if (ui.mWeek) ws.setDate(ws.getDate() - 7);
    const d = muscleWeek(ws)[m];
    $('#mInfo').innerHTML = `<b>${MUSCLES[m]}</b>: ${d.sessions.size ? `trained in ${d.sessions.size} session${d.sessions.size > 1 ? 's' : ''}` : 'not trained'}, ${fmt(r2(d.sets))} sets ${ui.mWeek ? 'last week' : 'this week'}.`;
    document.querySelectorAll('.bodymap .bm').forEach(g => g.classList.toggle('sel', g.dataset.m === m));
  },
  setUnits: b => { applyUnits(b.dataset.v); render(); },
  logBW: () => {
    const w = Number($('#bwIn').value);
    if (!(w > 0)) { toast('Enter your bodyweight'); return; }
    const today = new Date().toISOString().slice(0, 10);
    state.body = state.body.filter(x => x.d.slice(0, 10) !== today);
    state.body.push({ d: new Date().toISOString(), w: units() === 'lb' ? Math.round(w * LB * 100) / 100 : w });
    save(); render(); toast('Bodyweight logged');
  },
  discard: () => { snapshot(); discardWorkout(); toast('Workout discarded', true); },
  restAdd: () => runRest(Math.max(rest.end, Date.now()) + 30000),
  restSkip: () => stopRest(),
  closeSheet: () => { closeSheet(); },
  openSession: b => openSheet(sessionDetailHtml(state.sessions.find(s => s.id === b.dataset.id))),
  deleteSession: b => {
    snapshot();
    state.sessions = state.sessions.filter(s => s.id !== b.dataset.id);
    save(); closeSheet(); render();
    toast('Workout deleted. Current weights unchanged.', true);
  },
  progDay: b => { ui.progDay = b.dataset.day; render(); },
  editEx: b => openSheet(editExHtml(byId(b.dataset.id))),
  addEx: () => {
    const e = newExercise({ region: 'Other', ...(units() === 'lb' ? { unit: 'lb', inc: 5 } : {}) });
    state.exercises.push(e);
    save(); render();
    openSheet(editExHtml(e));
    $('#fName').select();
  },
  saveEx: b => {
    const e = byId(b.dataset.id);
    // Ask about a big weight change before anything is changed, so saying no leaves the exercise as it was.
    const newW = $('#fWeight') && $('#fWeight').value !== '' ? nonNeg($('#fWeight').value) : null;
    const jump = newW !== null && newW !== e.weight && jumpWarning(e, e.weight || 0, newW);
    if (jump && !confirm(jump)) return;
    const num = (id, min) => { const v = Number($(id).value); return isNaN(v) ? min : Math.max(min, v); };
    const pg = $('#fProg').value, progChanged = pg !== progOf(e);
    const oldReps = e.reps;
    e.name = $('#fName').value.trim() || 'Exercise';
    e.sets = Math.round(num('#fSets', 1));
    e.reps = Math.round(num('#fReps', 1));
    e.target = Math.round(num('#fTarget', 1));
    e.gap = Math.max(1, e.target - e.reps);
    if ($('#fInc')) e.inc = num('#fInc', 0);
    e.amrap = $('#fAmrap').checked;
    e.rest = Number($('#fRest').value);
    // Which of the current program's days have it in their plan.
    document.querySelectorAll('[data-plan-day]').forEach(c => {
      const ids = planIds(c.dataset.planDay), has = ids.includes(e.id);
      if (c.checked && !has) setPlan(c.dataset.planDay, [...ids, e.id]);
      if (!c.checked && has) setPlan(c.dataset.planDay, ids.filter(id => id !== e.id));
    });
    if ($('#fRegion')) e.region = $('#fRegion').value;
    e.note = $('#fNote').value.trim();
    if ($('#fBar')) e.bar = $('#fBar').checked;
    if ($('#fMuscle')) e.muscles = $('#fMuscle').value ? P([$('#fMuscle').value]) : undefined;
    if (progChanged) {
      // A different kind of progression starts a fresh progress line from today's numbers.
      e.prog = pg === 'weight' ? undefined : pg;
      if (isBW(e)) e.weight = 0;
      e.log = [];
      setLevel(e, levelOf(e) ?? 0, 'start');
    } else if (isBW(e) && e.reps !== oldReps) {
      if (!e.log.length || (e.log.length === 1 && !state.sessions.some(s => s.entries.some(en => en.exId === e.id)))) e.log = [{ d: new Date().toISOString(), w: e.reps, why: 'start' }];
      else e.log.push({ d: new Date().toISOString(), w: e.reps, why: 'edit' });
    }
    const w = !$('#fWeight') || $('#fWeight').value === '' ? null : num('#fWeight', 0);
    if (w !== null && !e.log.length) {
      e.weight = w;
      e.log.push({ d: new Date().toISOString(), w, why: 'start' });
    } else if (w !== null && w !== e.weight) {
      // Editing the weight of a brand-new exercise sets its starting point rather than logging a change.
      if (e.log.length === 1 && e.log[0].why === 'start' && !state.sessions.some(s => s.entries.some(en => en.exId === e.id))) {
        e.weight = w; e.log[0].w = w;
      } else setWeight(e, w, 'edit');
    }
    const unit = $('#fUnit')?.value ?? unitOf(e), load = $('#fLoad')?.value ?? loadOf(e);
    const converted = !isBW(e) && (unit !== unitOf(e) || load !== loadOf(e));
    if (converted) convertExercise(e, { unit, load });
    save(); closeSheet(); render();
    toast(converted ? `Saved. Now ${wt(e, e.weight)}, history converted.` : progChanged ? `Saved. ${e.name} now progresses by ${pg === 'weight' ? 'weight' : pg === 'time' ? 'hold time' : pg === 'assist' ? 'less assistance' : 'reps'}.` : 'Saved');
  },
  // Barbell ↔ dumbbell (or bodyweight ↔ weighted) switch, from a workout card, the picker or the exercise editor.
  variant: b => {
    const ex = byId(b.dataset.id), ctx = b.dataset.ctx, a = state.active;
    const en = ctx === 'card' ? a.entries[b.dataset.e] : null;
    if (en?.sets.some(s => s.done) && !confirm(`Switch to ${variantOf(ex).name}? The sets you've ticked for ${en.name} today will be removed.`)) return;
    const from = en ? (isBW(en) ? en.reps : en.weight) : levelOf(ex);
    const { to, w, estimated } = switchVariant(ex, from);
    if (ctx === 'card') {
      const ne = makeEntry(to, a.test);
      if (en.ss) ne.ss = true;
      a.entries[+b.dataset.e] = ne;
      render();
    } else if (ctx === 'pick') {
      // Swap just this row so other ticks in the picker are kept.
      const row = b.closest('.pick-row'), ticked = $('input[type=checkbox]', row).checked;
      row.outerHTML = pickRow(to, $('#pickGo').dataset.day, ticked);
      $(`[data-bind="pickToggle"][data-id="${to.id}"]`).checked = ticked;
      updatePicker();
    } else {
      render();
      openSheet(editExHtml(to));
    }
    save();
    toast(estimated && !isBW(to) && !isBW(ex) && variantOf(to).ratio
      ? `${to.name}: ${wt(to, w)}, estimated from ${wt(ex, from)}. Your first AMRAP fine-tunes it.`
      : `${to.name}: ${wt(to, w)}${isBW(to) ? ' per set' : ''}`);
  },
  exUnit: b => {
    const e = byId(b.dataset.id);
    convertExercise(e, { unit: unitOf(e) === 'lb' ? 'kg' : 'lb' });
    save(); closeSheet(); render();
    toast(`${e.name} now in ${unitOf(e)}: ${wt(e, e.weight)}`);
  },
  exLoad: b => {
    const e = byId(b.dataset.id);
    convertExercise(e, { load: loadOf(e) === 'each' ? 'total' : 'each' });
    save(); closeSheet(); render();
    toast(`${e.name}: ${wt(e, e.weight)}`);
  },
  deleteEx: b => {
    const e = byId(b.dataset.id);
    snapshot();
    state.exercises = state.exercises.filter(x => x.id !== e.id);
    for (const k of Object.keys(state.plans)) state.plans[k] = state.plans[k].filter(id => id !== e.id);
    save(); closeSheet(); render();
    toast(`Deleted ${e.name}. Past workouts stay in History.`, true);
  },
  pickExRow: b => { ui.exId = b.dataset.id; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
  howProgress: (b, e) => { e.preventDefault(); openSheet(howHtml()); },
  export: () => exportData(),
  csv: () => exportCSV(),
  shareWorkout: b => {
    const s = state.sessions.find(x => x.id === b.dataset.id);
    openShare(workoutCard(s), `zeed-${s.day}-${s.date.slice(0, 10)}.png`);
  },
  shareMonth: () => openShare(monthCard(ui.calOffset || 0), 'zeed-month.png'),
  sharePhotoClear: () => { share.photo = null; drawShare(); },
  shareStyle: b => { share.style = b.dataset.k; drawShare(); },
  finStep: b => { fin.step = +b.dataset.v; drawFinish(); },
  finDone: () => { closeFinish(); render(); window.scrollTo(0, 0); },
  finEnergy: b => {
    const v = +b.dataset.v, on = !b.classList.contains('on');
    finSet('energy', on ? v : undefined);
    b.parentElement.querySelectorAll('button').forEach(x => { const is = on && x === b; x.classList.toggle('on', is); x.setAttribute('aria-pressed', is); });
  },
  finShare: async () => {
    const s = state.sessions.find(x => x.id === fin.id), cv = $('#finish canvas');
    const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
    shareFile(`zeed-${s.day}-${s.date.slice(0, 10)}.png`, blob, 'image/png', slot(s.day).title);
  },
  shareSend: async () => {
    const blob = await new Promise(res => $('#shareCv').toBlob(res, 'image/png'));
    shareFile(share.name, blob, 'image/png', share.card.title);
  },
  goalSheet: b => openSheet(goalSheetHtml(b.dataset.id)),
  badgeSheet: b => {
    state.badgesSeen = [...new Set([...(state.badgesSeen || []), b.dataset.id])]; save();
    openSheet(badgeSheetHtml(b.dataset.id));
    b.classList.remove('fresh');
  },
  goalPick: b => { $('#gTarget').value = b.dataset.t; },
  saveGoal: () => {
    const ex = byId($('#gEx').value), target = Number($('#gTarget').value), cur = levelOf(ex) || 0;
    if (!$('#gTarget').value || !(target >= 0)) { toast('Enter a target'); return; }
    if (reached(ex, cur, target)) { toast('You\'re already there. Pick a target beyond it.'); return; }
    keepReachedGoals();
    state.goals = state.goals.filter(g => g.exId !== ex.id);
    state.goals.push({ id: uid(), exId: ex.id, start: cur, target, created: new Date().toISOString() });
    save(); render(); openSheet(goalSheetHtml(ex.id));
  },
  removeGoal: b => {
    snapshot();
    keepReachedGoals();
    state.goals = state.goals.filter(g => g.id !== b.dataset.id);
    save(); closeSheet(); render(); toast('Goal removed', true);
  },
  goLift: b => { ui.exId = b.dataset.id; ui.tab = 'progress'; window.scrollTo(0, 0); render(); },
  cardioSheet: () => openSheet(cardioSheetHtml()),
  saveCardio: () => {
    const mins = Math.round(Number($('#cMins').value));
    if (!(mins > 0)) { toast('Enter how many minutes'); return; }
    state.extras.push({ id: uid(), d: new Date(`${$('#cDay').value}T12:00`).toISOString(), type: 'cardio', kind: $('#cKind').value, mins });
    state.extras.sort((a, b) => new Date(a.d) - new Date(b.d));
    save(); closeSheet(); render(); toast(`${$('#cKind').value} logged`);
  },
  logRest: () => {
    if (state.extras.some(x => x.type === 'rest' && sameDay(x.d, Date.now()))) { toast('Today is already a rest day'); return; }
    snapshot();
    state.extras.push({ id: uid(), d: new Date().toISOString(), type: 'rest' });
    save(); render(); toast('Rest day logged', true);
  },
  removeExtra: b => {
    snapshot();
    state.extras = state.extras.filter(x => x.id !== b.dataset.id);
    save(); closeSheet(); render(); toast('Removed', true);
  },
  openDay: b => {
    const t = Number(b.dataset.t);
    const ss = state.sessions.filter(s => sameDay(s.date, t)), xs = state.extras.filter(x => sameDay(x.d, t));
    openSheet(ss.length === 1 && !xs.length ? sessionDetailHtml(ss[0]) : daySheetHtml(t));
  },
  introNext: () => { ui.intro = (ui.intro || 0) + 1; render(); window.scrollTo(0, 0); },
  introStep: b => { ui.intro = +b.dataset.v; render(); },
  introDone: () => { state.seenIntro = true; ui.intro = 0; save(); render(); window.scrollTo(0, 0); },
  replayIntro: () => openSheet(`<h2>How it works</h2>${INTRO.map(s => `<div class="intro-mini"><span class="ic">${s[0]}</span><div><b>${s[1]}</b><small>${s[2]}</small></div></div>`).join('')}`),
  standards: b => { state.settings.standards = b.dataset.v; save(); render(); },
  calMonth: b => { ui.calOffset = (ui.calOffset || 0) + Number(b.dataset.dir); render(); },
  monthSummary: () => openSheet(monthSummaryHtml(ui.calOffset || 0)),
  import: () => $('#importFile').click(),
  reset: () => {
    if (!confirm('Erase all exercises, weights and workout history on this phone?')) return;
    if (!confirm('Really erase everything? This cannot be undone. Export a backup first if unsure.')) return;
    ready(fresh()); save(); ui.tab = 'today'; render();
  },
};

document.addEventListener('click', e => {
  const b = e.target.closest('[data-action]');
  if (b && !b.disabled && actions[b.dataset.action]) actions[b.dataset.action](b, e);
  // Tapping outside a chart hides its tooltip on touch screens.
  document.querySelectorAll('.chart').forEach(c => { if (c._off && !c.contains(e.target)) c._off(); });
});

document.addEventListener('input', e => {
  const t = e.target, bind = t.dataset.bind;
  if (bind === 'setupW' || bind === 'pickW') {
    if (Number(t.value) < 0) t.value = 0;
    byId(t.dataset.id).weight = t.value === '' ? null : nonNeg(t.value); save();
  }
  else if (bind === 'sessNote') { state.active.note = t.value.trim(); save(); }
  else if (bind === 'finNote') finSet('note', t.value.trim());
  else if (bind === 'profName') { state.profile.name = t.value.trim() || undefined; save(); const h = $('.profile-head h2'); if (h) h.textContent = state.profile.name || 'Your profile'; }
  else if (bind === 'pickReps' && Number(t.value) > 0) {
    const e = byId(t.dataset.id);
    e.reps = Math.round(Number(t.value));
    e.target = e.reps + gapOf(e);
    save();
  }
  else if (bind === 'enW') {
    const en = state.active.entries[t.dataset.e];
    if (Number(t.value) < 0) t.value = 0;
    en.weight = nonNeg(t.value);
    const g = $(`#goal-${t.dataset.e}`);
    if (g) g.innerHTML = goalHtml(en);
    const cv = $(`#conv-${t.dataset.e}`);
    if (cv) cv.innerHTML = convHtml(en);
    const pl = $(`#plates-${t.dataset.e}`);
    if (pl) pl.innerHTML = platesHtml(en, en.weight);
    save();
  } else if (bind === 'setR') {
    if (Number(t.value) < 0) t.value = 0;
    state.active.entries[t.dataset.e].sets[t.dataset.s].reps = t.value === '' ? '' : nonNeg(t.value);
    save();
  }
});

// Weight boxes remember their value when tapped, so a big jump can be checked (and undone) once you leave the box.
const WEIGHT_BINDS = ['enW', 'pickW', 'setupW'];
document.addEventListener('focusin', e => { if (WEIGHT_BINDS.includes(e.target.dataset?.bind)) e.target.dataset.before = e.target.value; });

document.addEventListener('change', e => {
  const t = e.target, bind = t.dataset.bind;
  if (WEIGHT_BINDS.includes(bind)) {
    const x = bind === 'enW' ? unitSrc(state.active.entries[t.dataset.e]) : byId(t.dataset.id);
    const msg = x && jumpWarning(x, Number(t.dataset.before) || 0, Number(t.value));
    if (msg && !confirm(msg)) { t.value = t.dataset.before ?? ''; t.dispatchEvent(new Event('input', { bubbles: true })); }
    t.dataset.before = t.value;
  } else if (bind === 'setR' && state.active.entries[t.dataset.e].sets[t.dataset.s].done) render();
  else if (bind === 'pickEx') { ui.exId = t.value; render(); }
  else if (bind === 'rest') { state.settings.rest = t.value === 'auto' ? 'auto' : Number(t.value); save(); }
  else if (bind === 'deloadAfter' || bind === 'deloadPct' || bind === 'deloadEvery' || bind === 'bar') { state.settings[bind] = Number(t.value); save(); }
  else if (bind === 'pickToggle') updatePicker();
  else if (bind === 'goalEx') openSheet(goalSheetHtml(t.value));
  else if (bind === 'profAge' || bind === 'profExp' || bind === 'profSex') {
    // Details about you, from the goal sheet, Profile or Settings: save them, then refresh what depends on them.
    if (bind === 'profAge') { const a = Math.round(Number(t.value)); state.profile.age = a >= 13 && a <= 99 ? a : undefined; }
    else if (bind === 'profExp') state.profile.exp = t.value === '' ? undefined : Number(t.value);
    else state.settings.standards = t.value || undefined;
    save();
    if ($('#gEst')) {
      // In the goal sheet, redraw with the estimate still open.
      openSheet(goalSheetHtml($('#gEx').value, true));
    } else if (ui.tab === 'profile') render();
  }
  else if (bind === 'units') {
    if (state.sessions.length && !confirm(`Switch to ${t.value === 'lb' ? 'pounds' : 'kilograms'}? Your weights and history are converted.`)) { render(); return; }
    applyUnits(t.value); render();
  }
  else if (bind === 'theme') { state.settings.theme = t.value; save(); applyTheme(); }
  else if (bind === 'awake') { state.settings.awake = t.value === 'on'; save(); keepAwake(); }
  else if (bind === 'progression') { state.settings.progression = t.value; save(); }
  else if (bind === 'importFile') importData(t.files[0]);
  else if (bind === 'sharePhoto') setSharePhoto(t.files[0]);
  else if (bind === 'finPhoto' && t.files[0]) {
    const file = t.files[0];
    t.value = '';
    actions.shareWorkout({ dataset: { id: fin.id } });
    setSharePhoto(file);
  }
});

let resizeT, lastW = window.innerWidth;
window.addEventListener('resize', () => {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => {
    if (ui.tab === 'progress' && window.innerWidth !== lastW) drawCharts();
    lastW = window.innerWidth;
  }, 150);
});

// Pick the rest timer back up if the app was closed mid-rest.
if (state.active?.restEnd && Date.now() - state.active.restEnd < 600e3) runRest(state.active.restEnd);

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  // When a new version takes over, reload once so you're not left on the old screen (never mid-workout).
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !state.active) location.reload();
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
    .then(reg => {
      reg.update();
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update(); });
    })
    .catch(() => {});
}

render();
