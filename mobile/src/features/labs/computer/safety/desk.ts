// Copied from web/src/complabs/safety/desk.ts; keep the two in step.
// The workstation: a person at a desk, the settings a learner changes (the
// chair, the screen, the keyboard, the light, the breaks) and the rules
// they are checked against. Each rule is worked out from the body's own
// measurements, not from fixed "right" numbers, so the same rule gives a
// different chair height for a tall student and a short teacher, as in a
// real room. No React here: the screens and the tests share these rules.

import type { Cond, LabTask } from '../task';

// A person's sitting measurements, in centimetres (rounded adult and
// older-teenager values; a teacher can change them without touching a rule).
export interface Person {
  id: string;
  name: string;
  // Floor to the underside of the thigh behind the knee: the seat height at
  // which the feet are flat with the thighs level.
  popliteal: number;
  // Seat to the underside of the elbow, with the upper arm hanging.
  elbow: number;
  // Seat to the eyes, sitting up.
  eye: number;
}

export const people: readonly Person[] = [
  { id: 'ada', name: 'Ada (SS2)', popliteal: 42, elbow: 24, eye: 72 },
  { id: 'tunde', name: 'Tunde (SS3, tall)', popliteal: 47, elbow: 26, eye: 79 },
  { id: 'okafor', name: 'Mrs Okafor (a teacher)', popliteal: 40, elbow: 22, eye: 70 },
  { id: 'musa', name: 'Musa (SS1)', popliteal: 41, elbow: 23, eye: 70 },
];

export type WindowSide = 'behind-screen' | 'behind-you' | 'side';
export type Light = 'dim' | 'even' | 'bright';

export interface Desk {
  seat: number; // seat height above the floor, cm
  back: number; // back rest's angle to the seat, degrees (90 is bolt upright)
  lumbar: boolean; // the back rest's curve set in the small of the back
  footrest: 0 | 5 | 10 | 15; // its height, cm; 0 is none
  screenTop: number; // top of the screen above the desk, cm
  distance: number; // eyes to the screen, cm
  tilt: number; // screen tilted back from upright, degrees
  window: WindowSide; // where the room's window is, from the person at the desk
  blinds: boolean;
  keyboard: 'front' | 'side' | 'far';
  mouse: 'beside' | 'far';
  wristRest: boolean;
  light: Light;
  breaks: 0 | 30 | 60 | 120; // minutes between short breaks; 0 is never
}

// What a task works on: who sits there, the desk's height, and the settings.
export interface Station { person: Person; deskHeight: number; desk: Desk }

// A keyboard's keys stand about 3 cm above the desk; a forearm is about 26
// cm from elbow to the middle of the hand.
export const KEYS_ABOVE_DESK = 3;
export const FOREARM = 26;

export const ranges = {
  seat: [36, 62], back: [85, 135], screenTop: [30, 62], distance: [30, 110], tilt: [0, 35],
} as const;

// The elbow's angle, with the upper arm hanging straight down and the hand
// on the keys: 90° when the keys are level with the elbow, less (closed)
// when they are higher, more (open) when lower.
export function elbowAngle(s: Station): number {
  const rise = s.deskHeight + KEYS_ABOVE_DESK - (s.desk.seat + s.person.elbow);
  const r = Math.max(-0.97, Math.min(0.97, rise / FOREARM));
  return Math.round(90 - (Math.asin(r) * 180) / Math.PI);
}

// The seat's height over what the feet stand on, against the knee's: above
// it the feet hang; well below it the knees rise above the hips.
export function thighGap(s: Station): number {
  return s.desk.seat - (s.person.popliteal + s.desk.footrest);
}

export const eyeHeight = (s: Station) => s.desk.seat + s.person.eye;
export const screenTopHeight = (s: Station) => s.deskHeight + s.desk.screenTop;
// The top of the screen against the eyes: + above them, − below.
export const screenToEye = (s: Station) => screenTopHeight(s) - eyeHeight(s);

export type RuleId = 'feet' | 'elbows' | 'height' | 'distance' | 'tilt' | 'glare' | 'back' | 'reach' | 'wrists' | 'light' | 'breaks';

export interface Rule {
  id: RuleId;
  // The rule as the checklist and the result say it.
  says: string;
  met: (s: Station) => boolean;
  // What is wrong, and the harm it does, when the rule is not met (null when it is).
  fault: (s: Station) => { says: string; injury: string } | null;
}

export const rules: readonly Rule[] = [
  {
    id: 'feet', says: 'Feet flat, on the floor or on a footrest, with the thighs about level',
    met: (s) => thighGap(s) >= -5 && thighGap(s) <= 1,
    fault: (s) => {
      const g = thighGap(s);
      if (g > 1) return { says: s.desk.footrest ? 'The feet do not reach the footrest: the seat edge presses under the thighs.' : 'The feet hang: the seat edge presses under the thighs.', injury: 'Poor blood flow in the legs, and back pain from sitting without the feet to steady you.' };
      if (g < -5) return { says: 'The knees are higher than the hips: the seat is too low for the feet, or the footrest too high.', injury: 'Back pain: the lower back is rounded.' };
      return null;
    },
  },
  {
    id: 'elbows', says: 'Elbows at about 90°, the forearms level with the keyboard',
    met: (s) => elbowAngle(s) >= 85 && elbowAngle(s) <= 110,
    fault: (s) => {
      const a = elbowAngle(s);
      if (a < 85) return { says: `The keyboard is higher than the elbows (${a}°): the wrists bend up and the shoulders lift.`, injury: 'RSI in the wrists and forearms; neck and shoulder pain.' };
      if (a > 110) return { says: `The keyboard is well below the elbows (${a}°): the arms reach down and the wrists bend.`, injury: 'RSI in the wrists and forearms.' };
      return null;
    },
  },
  {
    id: 'height', says: 'The top of the screen level with the eyes, or a little below',
    met: (s) => screenToEye(s) >= -5 && screenToEye(s) <= 1,
    fault: (s) => {
      const d = screenToEye(s);
      if (d > 1) return { says: 'The screen is too high: the head tips back to read it.', injury: 'Neck pain and eye strain.' };
      if (d < -5) return { says: 'The screen is too low: the head bends forward over it.', injury: 'Neck and back pain.' };
      return null;
    },
  },
  {
    id: 'distance', says: 'The screen about an arm\'s length away (50 to 75 cm)',
    met: (s) => s.desk.distance >= 50 && s.desk.distance <= 75,
    fault: (s) => {
      if (s.desk.distance < 50) return { says: 'The screen is too close.', injury: 'Eye strain: the eyes work hard to focus so near.' };
      if (s.desk.distance > 75) return { says: 'The screen is too far: you lean forward to read it.', injury: 'Eye strain, and back pain from leaning.' };
      return null;
    },
  },
  {
    id: 'tilt', says: 'The screen tilted back a little (10° to 20°)',
    met: (s) => s.desk.tilt >= 10 && s.desk.tilt <= 20,
    fault: (s) => (s.desk.tilt >= 10 && s.desk.tilt <= 20 ? null
      : { says: s.desk.tilt < 10 ? 'The screen stands upright: it does not face the eyes, which look slightly down at it.' : 'The screen is tilted far back: the ceiling lights reflect in it.', injury: 'Eye strain and neck pain.' }),
  },
  {
    id: 'glare', says: 'No glare: the window to the side of the screen, or the blinds drawn',
    met: (s) => s.desk.window === 'side' || s.desk.blinds,
    fault: (s) => {
      if (s.desk.window === 'side' || s.desk.blinds) return null;
      return s.desk.window === 'behind-you'
        ? { says: 'The window behind you shines on the screen: glare.', injury: 'Eye strain and headaches.' }
        : { says: 'You face a bright window behind the screen: the eyes keep adjusting between the two.', injury: 'Eye strain and headaches.' };
    },
  },
  {
    id: 'back', says: 'The lower back supported: back rest at 95° to 110°, lumbar support set',
    met: (s) => s.desk.back >= 95 && s.desk.back <= 110 && s.desk.lumbar,
    fault: (s) => {
      if (s.desk.back < 95) return { says: 'The back rest is bolt upright or tipped forward: you sit stiffly or hunch.', injury: 'Back pain.' };
      if (s.desk.back > 110) return { says: 'The back rest is reclined far: you slump and reach forward for the keys.', injury: 'Back, neck and shoulder pain.' };
      if (!s.desk.lumbar) return { says: 'Nothing supports the small of the back.', injury: 'Back pain: the lower back rounds as you tire.' };
      return null;
    },
  },
  {
    id: 'reach', says: 'The keyboard straight in front, the mouse beside it',
    met: (s) => s.desk.keyboard === 'front' && s.desk.mouse === 'beside',
    fault: (s) => {
      if (s.desk.keyboard === 'side') return { says: 'The keyboard is off to one side: you twist to type.', injury: 'Back and neck pain.' };
      if (s.desk.keyboard === 'far') return { says: 'The keyboard is pushed far back: you reach for it.', injury: 'RSI, and shoulder pain.' };
      if (s.desk.mouse === 'far') return { says: 'The mouse is far from the keyboard: you stretch for it.', injury: 'RSI in the mouse hand, and shoulder pain.' };
      return null;
    },
  },
  {
    id: 'wrists', says: 'Wrists straight, resting on a wrist rest between bursts of typing',
    met: (s) => s.desk.wristRest,
    fault: (s) => (s.desk.wristRest ? null : { says: 'The wrists bend and rest on the hard edge of the desk.', injury: 'RSI; carpal tunnel syndrome.' }),
  },
  {
    id: 'light', says: 'Even light: the room neither dim nor a lamp shining on the screen',
    met: (s) => s.desk.light === 'even',
    fault: (s) => (s.desk.light === 'dim' ? { says: 'The room is dim: the eyes strain to read the keys and papers.', injury: 'Eye strain and headaches.' }
      : s.desk.light === 'bright' ? { says: 'A lamp shines on the screen: glare.', injury: 'Eye strain and headaches.' } : null),
  },
  {
    id: 'breaks', says: 'A short break at least once an hour',
    met: (s) => s.desk.breaks === 30 || s.desk.breaks === 60,
    fault: (s) => (s.desk.breaks === 30 || s.desk.breaks === 60 ? null
      : { says: s.desk.breaks === 0 ? 'No breaks: hours in one position, the eyes on one distance.' : 'A break only every two hours.', injury: 'Eye strain, RSI and back pain from sitting still.' }),
  },
];

export const ruleOf = (id: RuleId) => rules.find((r) => r.id === id) as Rule;

// Everything wrong with the workstation now, each with the injury it causes.
export function faults(s: Station): { id: RuleId; says: string; injury: string }[] {
  return rules.flatMap((r) => {
    const f = r.fault(s);
    return f ? [{ id: r.id, ...f }] : [];
  });
}

export const condOf = (id: RuleId): Cond<Station> => {
  const r = ruleOf(id);
  return { says: r.says, met: r.met };
};
const allConds = rules.map((r) => condOf(r.id));

// A change to one setting, kept within what the chair, the stand and the
// desk can do.
export function set<K extends keyof Desk>(s: Station, key: K, value: Desk[K]): Station {
  const range = (ranges as Record<string, readonly [number, number]>)[key];
  const v = range && typeof value === 'number' ? (Math.max(range[0], Math.min(range[1], value)) as Desk[K]) : value;
  return { ...s, desk: { ...s.desk, [key]: v } };
}

const person = (id: string) => people.find((p) => p.id === id) as Person;

// A workstation set right for Ada at a 72 cm desk: where the guided moves
// start, each with one thing put wrong.
export const goodForAda: Desk = {
  seat: 50, back: 100, lumbar: true, footrest: 10, screenTop: 47, distance: 60, tilt: 15,
  window: 'side', blinds: false, keyboard: 'front', mouse: 'beside', wristRest: true, light: 'even', breaks: 60,
};
const ada = (change: Partial<Desk>): Station => ({ person: person('ada'), deskHeight: 72, desk: { ...goodForAda, ...change } });

// Everything wrong at once, as a workstation is often found.
const messy: Desk = {
  seat: 38, back: 125, lumbar: false, footrest: 0, screenTop: 34, distance: 95, tilt: 0,
  window: 'behind-you', blinds: false, keyboard: 'side', mouse: 'far', wristRest: false, light: 'dim', breaks: 0,
};

export const guided: readonly LabTask<Station>[] = [
  {
    id: 'w-elbows', title: 'Elbows at 90°',
    ask: 'Ada\'s chair is too low for the desk: raise the seat until her elbows are at about 90°.',
    start: () => ada({ seat: 42, footrest: 0 }), conditions: [condOf('elbows')],
    how: ['Raise Seat height a centimetre at a time and watch the elbow\'s angle.', 'Stop when the forearms are level with the keys: 85° to 110°.'],
  },
  {
    id: 'w-feet', title: 'Feet flat',
    ask: 'Now Ada\'s feet hang above the floor. Keep the seat where her elbows are right and give her feet something to rest on.',
    start: () => ada({ footrest: 0 }), conditions: [condOf('feet'), condOf('elbows')],
    how: ['Lowering the seat would spoil the elbows, so leave it.', 'Choose a footrest high enough that the feet sit flat on it with the thighs about level.'],
  },
  {
    id: 'w-screen', title: 'The screen',
    ask: 'Bring the screen to an arm\'s length, with its top level with Ada\'s eyes, tilted back a little.',
    start: () => ada({ screenTop: 36, distance: 40, tilt: 0 }), conditions: [condOf('height'), condOf('distance'), condOf('tilt')],
    how: ['Distance: 50 to 75 cm, about the length of an arm.', 'Screen height: raise it until the dashed line from the eyes meets the top of the screen.', 'Tilt: 10° to 20°, so the screen faces eyes that look slightly down.'],
  },
  {
    id: 'w-glare', title: 'Glare',
    ask: 'The window behind Ada makes glare on her screen. Stop it.',
    start: () => ada({ window: 'behind-you' }), conditions: [condOf('glare')],
    how: ['Turn the desk so the window is to the side of the screen, or draw the blinds.'],
  },
  {
    id: 'w-back', title: 'Back support',
    ask: 'Ada slumps in a reclined chair with nothing at her lower back. Support her back.',
    start: () => ada({ back: 125, lumbar: false }), conditions: [condOf('back')],
    how: ['Bring the back rest up to between 95° and 110°: upright or slightly reclined.', 'Set the lumbar support in the small of the back.'],
  },
  {
    id: 'w-hands', title: 'Keyboard, mouse, wrists',
    ask: 'Put the keyboard in front of Ada, the mouse beside it, and give her wrists a rest.',
    start: () => ada({ keyboard: 'side', mouse: 'far', wristRest: false }), conditions: [condOf('reach'), condOf('wrists')],
    how: ['Keyboard: straight in front, so she does not twist.', 'Mouse: beside the keyboard, so she does not stretch.', 'Wrist rest: on, so the wrists stay straight when she pauses.'],
  },
  {
    id: 'w-light', title: 'Light and breaks',
    ask: 'Light the room evenly and set a break at least once an hour.',
    start: () => ada({ light: 'bright', breaks: 0 }), conditions: [condOf('light'), condOf('breaks')],
    how: ['Lighting: even, not dim, with no lamp shining on the screen.', 'Break timer: every 30 or 60 minutes. In each break stand, stretch and look into the distance.'],
  },
];

export const practice: readonly LabTask<Station>[] = [
  {
    id: 'w-tunde', title: 'Tunde',
    ask: 'Set up this workstation for Tunde. Everything about it is wrong.',
    start: () => ({ person: person('tunde'), deskHeight: 72, desk: { ...messy } }), conditions: allConds,
    how: ['Seat first: elbows at about 90°. Then the feet: a footrest if they hang.', 'Screen: an arm\'s length, top at eye level, tilted back a little.', 'Then glare, the back, the hands, the light and the breaks.'],
  },
  {
    id: 'w-okafor', title: 'Mrs Okafor',
    ask: 'Mrs Okafor works at a staff desk 76 cm high. Set it up for her.',
    start: () => ({ person: person('okafor'), deskHeight: 76, desk: { ...messy, seat: 46, window: 'behind-screen', light: 'bright', keyboard: 'far', breaks: 120 } }), conditions: allConds,
    how: ['A higher desk needs a higher seat for the elbows, and so a higher footrest.', 'The window is behind the screen: turn the desk or draw the blinds.'],
  },
];

// Each mastery check deals one of these: a person not met in practice, or a
// different desk, with a different mix of things wrong.
export const mastery: readonly LabTask<Station>[] = [
  {
    id: 'w-musa', title: 'Musa', ask: 'Set up this workstation for Musa, so that he can work at it all day without harm.',
    start: () => ({ person: person('musa'), deskHeight: 72, desk: { ...messy, seat: 56, footrest: 15, window: 'behind-screen', mouse: 'beside', tilt: 30 } }), conditions: allConds, how: [],
  },
  {
    id: 'w-ada-76', title: 'Ada at a high desk', ask: 'Ada has been given a desk 76 cm high. Set up the workstation for her, so that she can work at it all day without harm.',
    start: () => ({ person: person('ada'), deskHeight: 76, desk: { ...messy, seat: 50, footrest: 5, keyboard: 'far', light: 'bright', breaks: 120, back: 90 } }), conditions: allConds, how: [],
  },
  {
    id: 'w-tunde-low', title: 'Tunde', ask: 'Set up this workstation for Tunde, so that he can work at it all day without harm.',
    start: () => ({ person: person('tunde'), deskHeight: 72, desk: { ...messy, seat: 38, screenTop: 58, distance: 45, lumbar: true, window: 'behind-you', blinds: false, breaks: 0 } }), conditions: allConds, how: [],
  },
];

// The words used for each choice on the screen and in the tests.
export const windowLabel: Record<WindowSide, string> = { 'behind-screen': 'Behind the screen', 'behind-you': 'Behind you', side: 'To the side' };
export const lightLabel: Record<Light, string> = { dim: 'Dim', even: 'Even', bright: 'Lamp on the screen' };
export const keyboardLabel: Record<Desk['keyboard'], string> = { front: 'In front', side: 'To one side', far: 'Far back' };
export const mouseLabel: Record<Desk['mouse'], string> = { beside: 'Beside the keyboard', far: 'Far away' };
export const breaksLabel: Record<Desk['breaks'], string> = { 0: 'Never', 30: 'Every 30 min', 60: 'Every 60 min', 120: 'Every 2 hours' };
export const footrestLabel: Record<Desk['footrest'], string> = { 0: 'None', 5: '5 cm', 10: '10 cm', 15: '15 cm' };

// What each harm is, for the learn stage.
export const injuries: readonly { name: string; is: string }[] = [
  { name: 'RSI (repetitive strain injury)', is: 'Pain, aching or numbness in the hands, wrists, arms or shoulders from the same small movements repeated for hours, made worse by bent wrists and stretching. Carpal tunnel syndrome, numbness in the thumb and fingers from a squeezed nerve in the wrist, is one kind.' },
  { name: 'Eye strain', is: 'Tired, sore or dry eyes, blurred sight and headaches, from glare, a screen too near or far, poor light, and staring at one distance without blinking enough. The 20-20-20 rule: every 20 minutes, look at something 20 feet (6 m) away for 20 seconds.' },
  { name: 'Back and neck pain', is: 'From slumping, an unsupported lower back, a screen too high or low, twisting to reach, and sitting still too long.' },
];
