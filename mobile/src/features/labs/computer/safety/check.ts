// Copied from web/src/complabs/safety/check.ts; keep the two in step.
// The mastery check: one workstation, one room, one infected computer, one
// password to a policy it does not show, and six situations, dealt from the
// seed so that each new try is different work. No React here.

import type { LabTask } from '../task';
import { mastery as stationMastery, type Station } from './desk';
import { round, type Situation } from './ethics';
import { pcMastery, type Pc } from './malware';
import { pwMastery, type PwState } from './password';
import { roomMastery, type Room } from './room';

export const SITUATIONS = 6;

export interface CheckSet {
  station: LabTask<Station>;
  room: LabTask<Room>;
  pc: LabTask<Pc>;
  pw: LabTask<PwState>;
  situations: Situation[];
}

const pick = <T>(list: readonly T[], n: number): T => list[((n % list.length) + list.length) % list.length] as T;

// Each part steps through its own variants on each try, at a different
// pace, so two tries in a row never deal the same set.
export function checkSet(seed: number, turn: number): CheckSet {
  const base = Math.floor(seed) % 997;
  return {
    station: pick(stationMastery, base + turn),
    room: pick(roomMastery, base + 2 * turn + 1),
    pc: pick(pcMastery, base + turn + 2),
    pw: pick(pwMastery, base + 2 * turn),
    situations: round(base + turn * 31, SITUATIONS),
  };
}
