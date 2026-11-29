// Copied from web/src/complabs/safety/solutions.ts; keep the two in step.
// Worked answers, for the tests and the browser spec: what a learner who
// knows the lab would do to each task's start. Not used by the lab itself.

import { rules, set, type Desk, type Station } from './desk';
import { act, fileOf, plug, restore, scan, update, type Pc } from './malware';

// A workstation put right for whoever sits at it: the lowest seat that
// gives the elbows 90°, then the footrest and the screen from it.
export function solveStation(s: Station): Station {
  let x = s;
  for (const footrest of [0, 5, 10, 15] as const) {
    for (let seat = 36; seat <= 62; seat++) {
      const y = set(set(s, 'seat', seat), 'footrest', footrest);
      if (rules.find((r) => r.id === 'elbows')!.met(y) && rules.find((r) => r.id === 'feet')!.met(y)) { x = y; break; }
    }
    if (x !== s) break;
  }
  const eye = x.desk.seat + x.person.eye;
  const fix: Partial<Desk> = {
    screenTop: eye - 2 - x.deskHeight, distance: 60, tilt: 15, window: 'side', back: 100, lumbar: true, keyboard: 'front', mouse: 'beside', wristRest: true, light: 'even', breaks: 60,
  };
  for (const [k, v] of Object.entries(fix)) x = set(x, k as keyof Desk, v as never);
  return x;
}

// Clean a computer as a learner who knows the lab would: never pay, update,
// scan, deal with each threat (clean a file of yours, remove the rest),
// then plug in the flash drive and the backup only once nothing is running.
export function solvePc(start: Pc): Pc {
  let pc = update(start);
  const deal = () => {
    for (const f of pc.scans[pc.scans.length - 1]!.found) {
      const file = fileOf(pc, f.file)!;
      pc = act(pc, f.file, file.own ? 'clean' : 'delete');
    }
  };
  pc = scan(pc, 'computer'); deal();
  if (pc.files.some((f) => f.place === 'flash')) { pc = plug(pc, 'flash', true); pc = scan(pc, 'flash'); deal(); }
  if (pc.files.some((f) => f.place === 'docs' && f.encrypted)) { pc = plug(pc, 'backup', true); pc = restore(pc); pc = plug(pc, 'backup', false); }
  return pc;
}

