// What a page keeps for its calculator, and nothing that works a sum out:
// the modes a place offers and each mode's state before anything is
// typed. The players import this file alone; the panel and all of its
// mathematics (Calculator.tsx and what it imports) load the first time
// the Calculator button is pressed (lazy.tsx), so a page whose
// calculator is never opened pays nothing for it.
//
// Type imports only, which leave nothing behind in the build.

import type { Calc } from './basic';
import type { GraphState } from './graph';
import type { Sci } from './scientific';

export type CalcMode = 'basic' | 'scientific' | 'graphing';

export const calc0: Calc = { display: '0', acc: null, op: null, fresh: true, error: false };
export const sci0: Sci = { tokens: [], result: null, error: false, ans: 0, angle: 'deg', done: false };
// The graph starts in radians, as Desmos (and the SAT's Desmos) does; the
// scientific keys above start in degrees, as a Casio does. Each keeps its own.
export const graph0: GraphState = { lines: [{ id: 1, text: '', colour: 0, hidden: false }], view: { cx: 0, cy: 0, scale: 40 }, nextId: 2, angle: 'rad' };

// Which modes a place offers: an exam's setting (none, basic, scientific
// or graphing). Each includes the ones below it, since a candidate allowed
// a graphing calculator may as well use the simpler ones.
export function modesFor(setting: string | null | undefined): CalcMode[] {
  if (setting === 'graphing') return ['graphing', 'scientific', 'basic'];
  if (setting === 'scientific') return ['scientific', 'basic'];
  if (setting === 'basic') return ['basic'];
  return [];
}

// Everything a calculator holds, kept by the page rather than the panel, so
// a sum survives the panel being closed and opened again, and moving
// between questions. Each mode keeps its own sum.
export interface CalcState {
  mode: CalcMode;
  basic: Calc;
  sci: Sci;
  graph: GraphState;
}

export function calcState0(modes: readonly CalcMode[]): CalcState {
  return { mode: modes[0] ?? 'basic', basic: calc0, sci: sci0, graph: graph0 };
}
