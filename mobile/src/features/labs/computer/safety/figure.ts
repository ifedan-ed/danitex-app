// Copied from web/src/complabs/safety/figure.ts; keep the two in step.
// Where everything is on the workstation drawing: a side view, the person
// facing right, worked out from the same measurements the rules use, so
// what is seen is what is marked. Points are in the drawing's own units
// (a 640 × 420 view box). No React: the website and the app draw from it.

import { elbowAngle, faults, FOREARM, KEYS_ABOVE_DESK, type RuleId, type Station } from './desk';

export const VIEW = { w: 640, h: 420 } as const;
const K = 2.6; // drawing units to a centimetre
const FLOOR = 400;
const FRONT = 330; // the desk's front edge
export const X = (cm: number) => FRONT + cm * K;
export const Y = (cm: number) => FLOOR - cm * K;
export const FLOOR_Y = FLOOR;

export interface P { x: number; y: number }
const p = (xcm: number, ycm: number): P => ({ x: X(xcm), y: Y(ycm) });
const rad = (deg: number) => (deg * Math.PI) / 180;

export interface Figure {
  seat: { x1: number; x2: number; y: number };
  backrest: { from: P; to: P };
  lumbar: P;
  footrest: { x1: number; x2: number; top: number } | null;
  hip: P; knee: P; ankle: P; toe: P;
  shoulder: P; elbow: P; hand: P; eye: P; head: P; headR: number;
  desk: { x1: number; x2: number; top: number };
  keyboard: { x1: number; x2: number; y: number };
  wristRest: { x1: number; x2: number; y: number } | null;
  screen: { top: P; bottom: P };
  stand: { x: number; top: number; bottom: number };
  angle: number;
  // Where each fault is marked.
  marks: Record<RuleId, P>;
}

export function figureOf(s: Station): Figure {
  const { desk, person } = s;
  const seatTop = desk.seat;
  const hip = p(-31, seatTop + 8);
  const lean = Math.max(-5, Math.min(40, desk.back - 90));
  const torso = person.elbow + 22;
  const shoulderCm = { x: -31 - Math.sin(rad(lean)) * torso, y: seatTop + 8 + Math.cos(rad(lean)) * torso };
  const shoulder = p(shoulderCm.x, shoulderCm.y);
  const eyeCm = { x: shoulderCm.x + 9, y: seatTop + person.eye };
  const eye = p(eyeCm.x, eyeCm.y);
  const head = p(eyeCm.x - 4, eyeCm.y + 2);
  const elbowCm = { x: shoulderCm.x + 3, y: seatTop + person.elbow };
  const rise = s.deskHeight + KEYS_ABOVE_DESK - elbowCm.y;
  const a = Math.asin(Math.max(-0.97, Math.min(0.97, rise / FOREARM)));
  const hand = p(elbowCm.x + Math.cos(a) * FOREARM, elbowCm.y + Math.sin(a) * FOREARM);
  // Legs: the thigh along the seat; the shin down to whatever the feet stand
  // on, or hanging short of it.
  const kneeCm = { x: -31 + 46, y: seatTop + 6 };
  const shin = person.popliteal + 2;
  const support = desk.footrest;
  const hang = kneeCm.y - shin;
  const ankleY = Math.max(hang, support) + 4;
  const drop = kneeCm.y - ankleY;
  const forward = Math.min(18, Math.sqrt(Math.max(0, shin * shin - drop * drop)));
  const ankleCm = { x: kneeCm.x + (hang >= support ? 0 : forward * 0.6), y: ankleY };
  const knee = p(kneeCm.x, kneeCm.y);
  const ankle = p(ankleCm.x, ankleCm.y);
  const toe = p(ankleCm.x + 20, ankleCm.y - 3);
  // The screen: its top where the rules put it, tilted back about the top.
  const screenX = eyeCm.x + desk.distance;
  const top = p(screenX, s.deskHeight + desk.screenTop);
  const bottomCm = { x: screenX - 32 * Math.sin(rad(desk.tilt)), y: s.deskHeight + desk.screenTop - 32 * Math.cos(rad(desk.tilt)) };
  const bottom = p(bottomCm.x, bottomCm.y);
  const standX = X(bottomCm.x + 5);
  const kb = desk.keyboard === 'far' ? 34 : 3;
  const keyboard = { x1: X(kb), x2: X(kb + 16), y: Y(s.deskHeight + KEYS_ABOVE_DESK) };
  const backFrom = p(-38, seatTop);
  const backTo = p(-38 - Math.sin(rad(desk.back - 90)) * 52, seatTop + Math.cos(rad(desk.back - 90)) * 52);
  const lumbar = p(-38 - Math.sin(rad(desk.back - 90)) * 16 + 1, seatTop + Math.cos(rad(desk.back - 90)) * 16);
  const mid = (a1: P, b1: P): P => ({ x: (a1.x + b1.x) / 2, y: (a1.y + b1.y) / 2 });
  return {
    seat: { x1: X(-40), x2: X(-4), y: Y(seatTop) },
    backrest: { from: backFrom, to: backTo },
    lumbar,
    footrest: support ? { x1: X(kneeCm.x - 12), x2: X(kneeCm.x + 30), top: Y(support) } : null,
    hip, knee, ankle, toe, shoulder, elbow: p(elbowCm.x, elbowCm.y), hand, eye, head, headR: 10 * K,
    desk: { x1: X(0), x2: X(95), top: Y(s.deskHeight) },
    keyboard,
    wristRest: desk.wristRest ? { x1: X(-3), x2: X(3), y: Y(s.deskHeight + 1.5) } : null,
    screen: { top, bottom },
    stand: { x: standX, top: Math.min(bottom.y, Y(s.deskHeight)), bottom: Y(s.deskHeight) },
    angle: elbowAngle(s),
    marks: {
      feet: ankle, elbows: p(elbowCm.x, elbowCm.y), height: top, distance: mid(eye, top), tilt: mid(top, bottom), glare: { x: bottom.x - 10, y: (top.y + bottom.y) / 2 + 20 },
      back: lumbar, reach: { x: keyboard.x2 + 8, y: keyboard.y - 6 }, wrists: hand, light: { x: 300, y: 22 }, breaks: { x: 590, y: 40 },
    },
  };
}

// The faults, in the order the list numbers them, with where each is drawn.
export function marked(s: Station) {
  const f = figureOf(s);
  return faults(s).map((x, i) => ({ ...x, n: i + 1, at: f.marks[x.id] }));
}
