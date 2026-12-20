// Built-in exercise library. Every entry with img: true has a cutout at img/<id>.jpg,
// pre-cut from your charts.
const W = 'weighted';
const B = 'bodyweight';
const T = 'timed'; // logged as rounds of a set length
const H = 'hold'; // logged as seconds held per set, weight optional
const make = (group, type, list) =>
  list.map(([id, name, t]) => ({ id, name, group, type: t || type, img: true }));

export const DEFAULT_EXERCISES = [
  // Free Weight Chest chart
  ...make('Chest', W, [
    ['ch-flat-bb', 'Flat Barbell Bench Press'],
    ['ch-incline-bb', 'Incline Barbell Bench Press'],
    ['ch-decline-bb', 'Decline Barbell Bench Press'],
    ['ch-flat-db', 'Flat Dumbbell Bench Press'],
    ['ch-incline-db', 'Incline Dumbbell Bench Press'],
    ['ch-close-db', 'Close-Grip Dumbbell Press'],
    ['ch-flat-fly', 'Flat Dumbbell Flys'],
    ['ch-incline-fly', 'Incline Dumbbell Flys'],
    ['ch-decline-fly', 'Decline Dumbbell Flys'],
    ['ch-pullover', 'Dumbbell Pullover'],
    ['ch-single-db', 'Single-Arm Dumbbell Press'],
    ['ch-floor-press', 'Floor Press'],
  ]),
  // 3-Way Shoulder Shrug + Main 18 chart
  ...make('Shoulders', W, [
    ['shrugs-front', 'Shoulder Shrugs (Hands in Front)'],
    ['shrugs-side', 'Shoulder Shrugs (Hands by Side)'],
    ['shrugs-lean', 'Forward Lean Shrugs (Half Step)'],
    ['lat-raises', 'Lateral Raises (Side)'],
    ['front-raises', 'Front Raises'],
    ['upright-rows', 'Upright Rows'],
    ['shoulder-press', 'Shoulder Press'],
  ]),
  ...make('Arms', W, [
    ['tricep-ext', 'Tricep Extensions'],
    ['tricep-kick', 'Tricep Kickbacks'],
    ['skull-crushers', 'Skull Crushers'],
    ['in-out-curls', 'In & Out Curls'],
    ['zottman-curls', 'Zottman Curls'],
    ['hammer-curls', 'Hammer Curls'],
    ['concentration-curls', 'Concentration Curls'],
  ]),
  ...make('Pull-Ups', B, [
    ['pullups-normal', 'Pull-Ups (Normal Grip)'],
    ['pullups-wide', 'Pull-Ups (Wide Grip)'],
    ['pullups-side', 'Pull-Ups (Side Grip)'],
    ['pullups-single', 'Pull-Ups (Single Arm)'],
    ['lsit-wide', 'L-Sit Pull-Ups (Wide)'],
    ['lsit-normal', 'L-Sit Pull-Ups (Normal)'],
    ['lsit-side', 'L-Sit Pull-Ups (Side Grip)'],
  ]),
  // Push-Up Variations chart
  ...make('Push-Ups', B, [
    ['pu-standard', 'Standard Push-Ups'],
    ['pu-wide', 'Wide Grip Push-Ups'],
    ['pu-diamond', 'Diamond Push-Ups'],
    ['pu-military', 'Military Push-Ups'],
    ['pu-incline', 'Incline Push-Ups'],
    ['pu-decline', 'Decline Push-Ups'],
    ['pu-pike', 'Pike Push-Ups'],
    ['pu-archer', 'Archer Push-Ups'],
    ['pu-spiderman', 'Spiderman Push-Ups'],
    ['pu-staggered', 'Staggered Push-Ups'],
    ['pu-one-arm', 'One-Arm Push-Ups'],
    ['pu-clapping', 'Clapping Push-Ups'],
    ['dive-bomber', 'Dive Bomber Push-Ups'],
  ]),
  // Legs & Curls chart + lunges
  ...make('Legs', W, [
    ['bulgarian-split', 'Bulgarian Split Squats'],
    ['side-lunges', 'Side-to-Side Lunges'],
    ['wall-squats', 'Wall Squats', H],
    ['calf-raises', 'Calf Raises'],
    ['jump-squats', 'Jump Squats', B],
    ['step-ups', 'Step-Ups'],
    ['lg-forward-lunge', 'Forward Lunges'],
    ['lg-reverse-lunge', 'Reverse Lunges'],
    ['lg-walking-lunge', 'Walking Lunges'],
    ['lg-lateral-lunge', 'Lateral Lunges'],
    ['lg-curtsy-lunge', 'Curtsy Lunges'],
    ['lg-jumping-lunge', 'Jumping Lunges', B],
  ]),
  // Back Exercises chart + the two P90X back moves
  ...make('Back', W, [
    ['lawnmowers', 'Lawnmowers'],
    ['heavy-pants', 'Heavy Pants'],
    ['bk-barbell-row', 'Bent-Over Barbell Rows'],
    ['bk-single-db-row', 'Single-Arm Dumbbell Rows'],
    ['bk-tbar-row', 'T-Bar Rows'],
    ['bk-reverse-fly', 'Reverse Dumbbell Flys'],
    ['bk-renegade-row', 'Renegade Rows'],
    ['bk-incline-row', 'Incline Chest-Supported Rows'],
    ['bk-superman', 'Superman Holds', H],
    ['bk-back-ext', 'Back Extensions', B],
    ['bk-straight-arm', 'Straight-Arm Pulldowns'],
    ['bk-deadlift', 'Barbell Deadlifts'],
    ['bk-chinups', 'Chin-Ups', B],
    ['bk-face-pulls', 'Face Pulls (Cable)'],
  ]),
  // Trapezius Exercises chart (Upright Barbell Rows = Upright Rows above; Face Pulls live in Back)
  ...make('Traps', W, [
    ['tr-barbell-shrug', 'Barbell Shrugs'],
    ['tr-btb-shrug', 'Behind-the-Back Barbell Shrugs'],
    ['tr-incline-db-shrug', 'Incline Bench Dumbbell Shrugs'],
    ['tr-prone-y', 'Prone Dumbbell Y-Raises'],
    ['tr-prone-t', 'Prone Dumbbell T-Raises'],
    ['tr-farmers', "Farmer's Carries"],
    ['tr-overhead-shrug', 'Overhead Barbell Shrugs'],
  ]),
  // Lunges, Tire Flip & Battle Ropes chart
  ...make('Conditioning', B, [
    ['cd-tire-flip', 'Tire Flip'],
    ['cd-tire-box-jump', 'Tire Box Jumps'],
    ['cd-rope-waves', 'Battle Rope Alternating Waves'],
    ['cd-rope-slams', 'Battle Rope Double-Arm Slams'],
    ['cd-rope-side', 'Battle Rope Side-to-Side Waves'],
  ]),
  // Boxing & Heavy Bag chart: timed rounds
  ...make('Conditioning', T, [
    ['cd-jump-rope', 'Jump Rope'],
    ['bx-jab-cross', 'Heavy Bag Jab-Cross'],
    ['bx-hooks', 'Heavy Bag Hooks'],
    ['bx-uppercuts', 'Heavy Bag Uppercuts'],
    ['bx-speed', 'Heavy Bag Speed Flurry'],
    ['bx-power', 'Heavy Bag Power Combos'],
    ['bx-body', 'Heavy Bag Body Shots'],
    ['bx-burnout', 'Heavy Bag Burnout'],
    ['bx-pivot', 'Heavy Bag Pivot & Angles'],
    ['bx-shadow', 'Shadow Boxing'],
    ['bx-shadow-db', 'Shadow Boxing (Light Dumbbells)'],
    ['bx-shadow-slips', 'Shadow Boxing (Slips & Rolls)'],
  ]),
  // Ab Ripper & Core chart + the 3-move core strip
  ...make('Abs', B, [
    ['ab-in-outs', 'In & Outs'],
    ['ab-bicycle', 'Bicycle Curls'],
    ['ab-crunchy-frog', 'Crunchy Frog'],
    ['ab-fifer', 'Fifer Scissors'],
    ['ab-hip-rock', "Hip Rock 'N' Raise"],
    ['ab-pulse-ups', 'Pulse Ups'],
    ['ab-vup-rollup', 'V-Up Roll-Ups'],
    ['ab-oblique-vup', 'Oblique V-Ups'],
    ['ab-leg-climbs', 'Leg Climbs'],
    ['ab-mason', 'Mason Twists'],
    ['ab-plank-knee', 'X2 Plank Knee Drives', H],
    ['ab-banana-boat', 'Banana Boat Hold', H],
    ['ab-clock', 'The Clock (Around the World)'],
    ['ab-golden-gate', 'Golden Gate Bridge Lift'],
    ['ab-side-plank-hip', 'Side Plank Hip Lifts', H],
    ['ab-leg-raises', 'Leg Raises'],
    ['ab-leg-raise-hip', 'Leg Raise with Hip Lift'],
    ['ab-vhold-bicycle', 'V-Hold Bicycle'],
    ['ab-vhold-reverse-bike', 'V-Hold Reverse Bicycle'],
    ['ab-knee-high-crunch', 'Knee-High Crunch'],
  ]),
  // Gym Machines chart
  ...make('Machines', W, [
    ['m-chest-press', 'Chest Press Machine'],
    ['m-lat-pull', 'Lat Pulldown Machine'],
    ['m-cable-row', 'Seated Cable Row Machine'],
    ['m-abduction', 'Hip Abduction Machine'],
    ['m-adduction', 'Hip Adduction Machine'],
    ['m-hack-squat', 'Hack Squat Machine'],
    ['m-leg-ext', 'Leg Extension Machine'],
    ['m-leg-curl', 'Seated Leg Curl Machine'],
    ['m-leg-press', 'Leg Press Machine'],
    ['m-pec-deck', 'Pec Deck Fly Machine'],
    ['m-shoulder-press', 'Shoulder Press Machine'],
    ['m-tricep-push', 'Tricep Pushdown Machine'],
  ]),
];

export const DEFAULT_ROUTINES = [
  {
    id: 'shoulders-arms',
    name: 'Shoulders & Arms',
    exerciseIds: ['shoulder-press', 'lat-raises', 'front-raises', 'in-out-curls', 'skull-crushers', 'shrugs-front'],
  },
  {
    id: 'pullup-bar',
    name: 'Pull-Up & L-Sit Day',
    exerciseIds: ['pullups-normal', 'pullups-wide', 'pullups-side', 'lsit-wide', 'lsit-normal', 'lsit-side'],
  },
  {
    id: '3-way-shrug',
    name: '3-Way Shoulder Shrug',
    exerciseIds: ['shrugs-front', 'shrugs-side', 'shrugs-lean'],
  },
  {
    id: 'push-up-variations',
    name: 'Push-Up Variations',
    exerciseIds: ['pu-standard', 'pu-wide', 'pu-diamond', 'pu-incline', 'pu-decline', 'pu-pike', 'pu-archer', 'pu-spiderman', 'pu-staggered', 'pu-one-arm', 'pu-clapping', 'dive-bomber'],
  },
  {
    id: 'boxing',
    name: 'Boxing',
    exerciseIds: ['cd-jump-rope', 'bx-shadow', 'bx-jab-cross', 'bx-hooks', 'bx-uppercuts', 'bx-power', 'bx-body', 'bx-burnout'],
  },
  {
    id: 'ab-ripper',
    name: 'Ab Ripper',
    exerciseIds: ['ab-in-outs', 'ab-bicycle', 'ab-crunchy-frog', 'ab-fifer', 'ab-hip-rock', 'ab-pulse-ups', 'ab-vup-rollup', 'ab-oblique-vup', 'ab-leg-climbs', 'ab-mason', 'ab-plank-knee', 'ab-banana-boat'],
  },
];

export const GROUPS = ['All', 'Chest', 'Shoulders', 'Traps', 'Back', 'Arms', 'Pull-Ups', 'Push-Ups', 'Legs', 'Abs', 'Conditioning', 'Machines'];
