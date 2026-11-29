// Copied from web/src/electricity (same file name); keep the two in step.
// Jobs to do on the circuit board. A job is an instruction, a board to
// start from, the parts on offer, and conditions on the circuit as built.
// The conditions ask what the circuit does (is this bulb lit, does that
// switch control it, is the ammeter carrying the bulb's current), never
// which gaps the parts are in, so any correct circuit passes.

import {
  ends, FLOWS, brightness, make, ofKind, remove, solve, toggle,
  type Board, type Kind, type Part, type Solution, type Spec,
} from './circuit';

const amps = (s: Solution, id: string) => Math.abs(s.amps[id] ?? 0);
const same = (a: number, b: number) => Math.abs(a - b) <= 2e-3 * Math.max(a, b);

export const carries = (board: Board, id: string, s = solve(board)) => amps(s, id) > FLOWS;
export const isLit = (board: Board, id: string, s = solve(board)) => brightness(amps(s, id)).level !== 'out';
export const litBulbs = (board: Board, s = solve(board)) => ofKind(board, 'bulb').filter((b) => isLit(board, b.id, s));
// The cells that are pushing current round.
export const drivingCells = (board: Board, s = solve(board)) => ofKind(board, 'cell').filter((c) => carries(board, c.id, s));

// a and b are in series: the same current passes through both, and a break at either stops the other.
export function inSeries(board: Board, a: string, b: string): boolean {
  const s = solve(board);
  return carries(board, a, s) && carries(board, b, s) && same(amps(s, a), amps(s, b))
    && !carries(remove(board, b), a) && !carries(remove(board, a), b);
}

// a and b are on branches of their own: each carries current, and each still would with the other taken away.
export function onOwnBranches(board: Board, a: string, b: string): boolean {
  return carries(board, a) && carries(board, b) && carries(remove(board, b), a) && carries(remove(board, a), b);
}

// The ammeter reads the current through the part: it is whole, in series with it, and carries the same current.
export function measuresCurrent(board: Board, ammeter: string, part: string): boolean {
  const m = board.find((p) => p.id === ammeter);
  return m?.kind === 'ammeter' && !m.blown && inSeries(board, ammeter, part);
}

// Which terminals are joined by nothing but wire and closed switches.
function joined(board: Board): (n: number) => number {
  const group = new Map<number, number>();
  const find = (n: number): number => {
    const g = group.get(n);
    if (g === undefined || g === n) return n;
    const root = find(g);
    group.set(n, root);
    return root;
  };
  for (const p of board) {
    if (p.kind !== 'wire' && !(p.kind === 'switch' && !p.open)) continue;
    const [a, b] = ends(p.edge);
    group.set(find(a), find(b));
  }
  return find;
}

// The voltmeter reads the p.d. across the part: its two terminals are
// joined, by wire alone, to the part's two ends, and current is flowing
// in the part (so the voltmeter is not in series with it).
export function measuresPd(board: Board, voltmeter: string, part: string): boolean {
  const v = board.find((p) => p.id === voltmeter);
  const x = board.find((p) => p.id === part);
  if (v?.kind !== 'voltmeter' || !x || !carries(board, part)) return false;
  const find = joined(board);
  const [va, vb] = ends(v.edge).map(find) as [number, number];
  const [xa, xb] = ends(x.edge).map(find) as [number, number];
  return va !== vb && ((va === xa && vb === xb) || (va === xb && vb === xa));
}

// A closed switch that, opened, puts out exactly these bulbs and no other lit one.
export function switchFor(board: Board, bulbs: readonly string[]): Part | undefined {
  const lit = litBulbs(board).map((b) => b.id);
  if (!bulbs.every((b) => lit.includes(b))) return undefined;
  return ofKind(board, 'switch').find((sw) => {
    if (sw.open) return false;
    const after = litBulbs(toggle(board, sw.id)).map((b) => b.id);
    return lit.every((b) => bulbs.includes(b) !== after.includes(b));
  });
}

const noFuseBlown = (board: Board) => !board.some((p) => (p.kind === 'ammeter' || p.kind === 'fuse') && p.blown);

export interface Condition { says: string; met: (board: Board) => boolean }

export interface Task {
  id: string;
  ask: string;
  start: Board;
  // The parts on offer.
  tray: readonly Kind[];
  conditions: readonly Condition[];
  hint: string;
  // One board that does the job (there are others): the tests build it.
  solution: readonly Spec[];
}

export interface TaskResult { conditions: { says: string; met: boolean }[]; done: boolean }

export function check(task: Task, board: Board): TaskResult {
  const conditions = task.conditions.map((c) => ({ says: c.says, met: c.met(board) }));
  return { conditions, done: conditions.every((c) => c.met) };
}

// Boards to start from.
const loop: readonly Spec[] = [['cell', 'v11'], ['switch', 'h11'], ['wire', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21']];
const openLoop: readonly Spec[] = [['cell', 'v11'], ['switch', 'h11', 'open'], ['wire', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21']];
// The loop with two leads out to the gap on the right, across the bulb.
const loopWithLeads: readonly Spec[] = [...loop, ['wire', 'h13'], ['wire', 'h23']];
const twoInSeries: readonly Spec[] = [['cell', 'v11'], ['cell', 'v21'], ['switch', 'h11'], ['wire', 'h12'], ['bulb', 'v13'], ['bulb', 'v23'], ['wire', 'h32'], ['wire', 'h31']];
const resistorLoop: readonly Spec[] = [['cell', 'v11'], ['wire', 'v21'], ['switch', 'h11'], ['wire', 'h12'], ['resistor', 'v13'], ['wire', 'v23'], ['wire', 'h32'], ['wire', 'h31']];
const meteredResistor: readonly Spec[] = [['cell', 'v11'], ['wire', 'v21'], ['switch', 'h11'], ['ammeter', 'h12'], ['resistor', 'v13'], ['wire', 'v23'], ['wire', 'h32'], ['wire', 'h31'], ['wire', 'h13'], ['voltmeter', 'v14'], ['wire', 'h23']];
const twoBranches: readonly Spec[] = [['cell', 'v11'], ['wire', 'h11'], ['bulb', 'v12'], ['wire', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21']];
const house: readonly Spec[] = [['cell', 'v11'], ['wire', 'v21'], ['wire', 'h11'], ['wire', 'h12'], ['wire', 'h31'], ['wire', 'h32'], ['bulb', 'v12'], ['wire', 'v22'], ['bulb', 'v13'], ['wire', 'v23']];

// The boards the lessons show (LearnSteps.tsx), by name.
export const boards = {
  empty: make([]),
  openLoop: make(openLoop),
  loop: make(loop),
  loopWithLeads: make(loopWithLeads),
  series: make([['cell', 'v11'], ['ammeter', 'h11'], ['bulb', 'h12'], ['ammeter', 'v13'], ['bulb', 'h22'], ['switch', 'h21']]),
  parallel: make([['cell', 'v11'], ['ammeter', 'h11'], ['bulb', 'v12'], ['ammeter', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['switch', 'h21']]),
  house: make([['cell', 'v11'], ['wire', 'v21'], ['wire', 'h11'], ['wire', 'h12'], ['wire', 'h31'], ['wire', 'h32'], ['bulb', 'v12'], ['switch', 'v22'], ['bulb', 'v13'], ['switch', 'v23']]),
  ammeterLoop: make([['cell', 'v11'], ['switch', 'h11'], ['ammeter', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21']]),
  cellAndVoltmeter: make([['cell', 'v11'], ['wire', 'h11'], ['voltmeter', 'v12'], ['wire', 'h21'], ['switch', 'h12', 'open'], ['bulb', 'v13'], ['wire', 'h22']]),
  meteredResistor: make(meteredResistor),
  meteredBulb: make([['cell', 'v11'], ['wire', 'v21'], ['switch', 'h11'], ['ammeter', 'h12'], ['bulb', 'v13'], ['wire', 'v23'], ['wire', 'h32'], ['wire', 'h31'], ['wire', 'h13'], ['voltmeter', 'v14'], ['wire', 'h23']]),
  fused: make([['cell', 'v11'], ['fuse', 'h11'], ['wire', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21'], ['wire', 'h13'], ['wire', 'h23']]),
} as const;

const twoLit: Condition = { says: 'Two bulbs are lit', met: (b) => litBulbs(b).length === 2 };
const bulbLit: Condition = { says: 'The bulb is lit', met: (b) => litBulbs(b).length === 1 };
const twoBulbs = (b: Board): [string, string] | null => {
  const lit = litBulbs(b);
  return lit.length === 2 ? [(lit[0] as Part).id, (lit[1] as Part).id] : null;
};
const fusesWhole: Condition = { says: 'No meter’s fuse has blown', met: noFuseBlown };
const reads = (kind: 'ammeter' | 'voltmeter', part: string, says: string): Condition => ({
  says,
  met: (b) => ofKind(b, kind).some((m) => (kind === 'ammeter' ? measuresCurrent(b, m.id, part) : measuresPd(b, m.id, part))),
});

export type TaskSet = { practice: readonly Task[]; check: readonly Task[] };

export const tasks: Record<'basics' | 'series' | 'meters' | 'ohm' | 'safety', TaskSet> = {
  basics: {
    practice: [
      {
        id: 'light', ask: 'Build a circuit that lights the bulb, with a switch in it. Leave the bulb lit.',
        start: boards.empty, tray: ['wire', 'cell', 'bulb', 'switch'],
        conditions: [bulbLit, { says: 'A switch is in the path: opening it would put the bulb out', met: (b) => litBulbs(b).length === 1 && !!switchFor(b, litBulbs(b).map((x) => x.id)) }],
        hint: 'Make one closed loop: cell, switch, bulb, and wires back to the cell’s other terminal. A loop of four gaps is enough: cell on one side, bulb opposite, switch and one wire joining them. Tap the switch to close it.',
        solution: loop,
      },
      {
        id: 'two-cells', ask: 'Make the bulb brighter: put a second cell in the circuit so that the two cells push the same way.',
        start: make(loop), tray: ['wire', 'cell'],
        conditions: [
          { says: 'Two cells are driving the current', met: (b) => drivingCells(b).length === 2 },
          { says: 'The bulb is brighter than on one cell', met: (b) => litBulbs(b).length === 1 && brightness(Math.abs(solve(b).amps[(litBulbs(b)[0] as Part).id] as number)).level === 'bright' },
        ],
        hint: 'Tap a wire and take it off the board, then put a cell in the gap. If the bulb goes out, the new cell is pushing against the first: tap it and turn it round, so that the + of one cell leads to the − of the other.',
        solution: [['cell', 'v11'], ['switch', 'h11'], ['wire', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['cell', 'h21']],
      },
      {
        id: 'resistor', ask: 'Make the bulb dimmer without touching the cell: put the resistor in the path of the current.',
        start: make(loop), tray: ['wire', 'resistor'],
        conditions: [
          { says: 'The resistor carries the same current as the bulb', met: (b) => ofKind(b, 'resistor').some((r) => ofKind(b, 'bulb').some((x) => inSeries(b, r.id, x.id))) },
          { says: 'The bulb is lit, but dim', met: (b) => litBulbs(b).length === 1 && brightness(Math.abs(solve(b).amps[(litBulbs(b)[0] as Part).id] as number)).level === 'dim' },
        ],
        hint: 'The resistor must be in the loop, one after another with the bulb, so take a wire out and put the resistor in its place. A resistor joined beside the loop, or across the bulb, does not do it.',
        solution: [['cell', 'v11'], ['switch', 'h11'], ['resistor', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21']],
      },
    ],
    check: [{
      id: 'check-basics', ask: 'Build a circuit in which two cells light one bulb, with a switch that turns the bulb off and on. Leave the bulb lit.',
      start: boards.empty, tray: ['wire', 'cell', 'bulb', 'switch', 'resistor'],
      conditions: [
        bulbLit,
        { says: 'Two cells are driving the current', met: (b) => drivingCells(b).length === 2 },
        { says: 'A switch controls the bulb', met: (b) => litBulbs(b).length === 1 && !!switchFor(b, litBulbs(b).map((x) => x.id)) },
      ],
      hint: 'One loop: two cells facing the same way, a closed switch, the bulb, and wire to complete the path.',
      solution: [['cell', 'v11'], ['cell', 'v21'], ['switch', 'h11'], ['bulb', 'v12'], ['wire', 'v22'], ['wire', 'h31']],
    }],
  },
  series: {
    practice: [
      {
        id: 'series', ask: 'Connect two bulbs in series with one cell, so that both light.',
        start: boards.empty, tray: ['wire', 'cell', 'bulb', 'switch'],
        conditions: [twoLit, { says: 'They are in series: the same current passes through one, then the other', met: (b) => { const t = twoBulbs(b); return !!t && inSeries(b, t[0], t[1]); } }],
        hint: 'Series means one after the other in a single loop with no branches: cell, bulb, bulb, and back to the cell. Both will be dim; that is right.',
        solution: [['cell', 'v11'], ['bulb', 'h11'], ['bulb', 'v12'], ['wire', 'h21']],
      },
      {
        id: 'parallel', ask: 'Connect two bulbs in parallel across one cell, so that both light.',
        start: boards.empty, tray: ['wire', 'cell', 'bulb', 'switch'],
        conditions: [twoLit, { says: 'Each bulb is on a branch of its own: if either filament broke, the other would stay lit', met: (b) => { const t = twoBulbs(b); return !!t && onOwnBranches(b, t[0], t[1]); } }],
        hint: 'Make two rails, one from each terminal of the cell, and put each bulb between the two rails like a rung of a ladder. Each bulb then has both its ends joined to the cell by wire alone.',
        solution: twoBranches,
      },
      {
        id: 'own-switches', ask: 'These two lamps are wired as in a house. Give each one a switch of its own, and leave both lit.',
        start: make(house), tray: ['wire', 'switch'],
        conditions: [twoLit, {
          says: 'Each bulb has a switch that turns it off and leaves the other on',
          met: (b) => { const t = twoBulbs(b); return !!t && !!switchFor(b, [t[0]]) && !!switchFor(b, [t[1]]); },
        }],
        hint: 'A switch controls one bulb only if it is in that bulb’s own branch, in series with it. Take out the wire below each bulb and put a switch there. A switch in one of the rails would turn off both.',
        solution: [['cell', 'v11'], ['wire', 'v21'], ['wire', 'h11'], ['wire', 'h12'], ['wire', 'h31'], ['wire', 'h32'], ['bulb', 'v12'], ['switch', 'v22'], ['bulb', 'v13'], ['switch', 'v23']],
      },
    ],
    check: [{
      id: 'check-series', ask: 'Wire two bulbs to one cell so that if either bulb’s filament broke the other would stay lit, with one switch that turns both bulbs off. Leave both lit.',
      start: boards.empty, tray: ['wire', 'cell', 'bulb', 'switch'],
      conditions: [
        twoLit,
        { says: 'Each bulb is on a branch of its own', met: (b) => { const t = twoBulbs(b); return !!t && onOwnBranches(b, t[0], t[1]); } },
        { says: 'One switch turns both off', met: (b) => { const t = twoBulbs(b); return !!t && !!switchFor(b, t); } },
      ],
      hint: 'The bulbs go in parallel; the switch goes in the part of the circuit that carries the current for both, next to the cell.',
      solution: [['cell', 'v11'], ['switch', 'h11'], ['bulb', 'v12'], ['wire', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21']],
    }],
  },
  meters: {
    practice: [
      {
        id: 'current', ask: 'Measure the current through the bulb.',
        start: make(loopWithLeads), tray: ['wire', 'ammeter', 'voltmeter'],
        conditions: [reads('ammeter', 'bulb1', 'An ammeter is in series with the bulb'), bulbLit, fusesWhole],
        hint: 'All the charge that passes through the bulb must pass through the ammeter too. Take a wire out of the loop and put the ammeter in the gap. If a fuse has blown, tap the ammeter, take it off, and use a fresh one.',
        solution: [['cell', 'v11'], ['switch', 'h11'], ['ammeter', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21']],
      },
      {
        id: 'pd', ask: 'Measure the p.d. across the bulb.',
        start: make(loopWithLeads), tray: ['wire', 'ammeter', 'voltmeter'],
        conditions: [reads('voltmeter', 'bulb1', 'A voltmeter is connected across the bulb'), bulbLit, fusesWhole],
        hint: 'Leave the loop as it is. Two wires already lead from the two ends of the bulb to the gap on the right: put the voltmeter in that gap.',
        solution: [...loopWithLeads, ['voltmeter', 'v14']],
      },
      {
        id: 'both', ask: 'Two bulbs are in series. Measure the current through bulb 1 and the p.d. across bulb 1 alone.',
        start: make([...twoInSeries, ['wire', 'h13'], ['wire', 'h23'], ['wire', 'h33']]), tray: ['wire', 'ammeter', 'voltmeter'],
        conditions: [
          reads('ammeter', 'bulb1', 'An ammeter is in series with bulb 1'),
          reads('voltmeter', 'bulb1', 'A voltmeter is across bulb 1, and bulb 1 only'),
          twoLit, fusesWhole,
        ],
        hint: 'The ammeter replaces a wire anywhere in the loop: in a series circuit the current is the same everywhere. The voltmeter goes in the upper gap on the right, whose leads go to the two ends of bulb 1.',
        solution: [['cell', 'v11'], ['cell', 'v21'], ['switch', 'h11'], ['ammeter', 'h12'], ['bulb', 'v13'], ['bulb', 'v23'], ['wire', 'h32'], ['wire', 'h31'], ['wire', 'h13'], ['wire', 'h23'], ['wire', 'h33'], ['voltmeter', 'v14']],
      },
    ],
    check: [{
      id: 'check-meters', ask: 'Two bulbs are in series. Measure the current through bulb 2 and the p.d. across bulb 2 alone. Leave both bulbs lit.',
      start: make(twoInSeries), tray: ['wire', 'ammeter', 'voltmeter'],
      conditions: [
        reads('ammeter', 'bulb2', 'An ammeter is in series with bulb 2'),
        reads('voltmeter', 'bulb2', 'A voltmeter is across bulb 2, and bulb 2 only'),
        twoLit, fusesWhole,
      ],
      hint: 'Ammeter in the loop in place of a wire; voltmeter joined by two wires to the two ends of bulb 2.',
      solution: [['cell', 'v11'], ['cell', 'v21'], ['switch', 'h11'], ['ammeter', 'h12'], ['bulb', 'v13'], ['bulb', 'v23'], ['wire', 'h32'], ['wire', 'h31'], ['wire', 'h23'], ['wire', 'h33'], ['voltmeter', 'v24']],
    }],
  },
  ohm: {
    practice: [
      {
        id: 'find-r', ask: 'Set the circuit up to find the resistor’s resistance: measure the current through the resistor and the p.d. across it.',
        start: make(resistorLoop), tray: ['wire', 'ammeter', 'voltmeter'],
        conditions: [
          reads('ammeter', 'resistor1', 'An ammeter is in series with the resistor'),
          reads('voltmeter', 'resistor1', 'A voltmeter is across the resistor'),
          fusesWhole,
        ],
        hint: 'Ammeter: in the loop, in place of a wire. Voltmeter: beside the resistor, joined by two wires to its two ends (a wire in each gap to the right of the resistor’s ends, and the voltmeter between them).',
        solution: meteredResistor,
      },
      {
        id: 'three-cells', ask: 'Raise the p.d. across the resistor: drive the circuit with three cells, all pushing the same way.',
        start: make(meteredResistor), tray: ['wire', 'cell'],
        conditions: [
          { says: 'Three cells are driving the current', met: (b) => drivingCells(b).length === 3 },
          reads('ammeter', 'resistor1', 'The ammeter is still in series with the resistor'),
          reads('voltmeter', 'resistor1', 'The voltmeter is still across the resistor'),
        ],
        hint: 'Cells go in the loop in place of wires: one below the first cell, one along the bottom. If the current falls instead of rising, the cell you added is the wrong way round: tap it and turn it.',
        solution: [['cell', 'v11'], ['cell', 'v21'], ['switch', 'h11'], ['ammeter', 'h12'], ['resistor', 'v13'], ['wire', 'v23'], ['wire', 'h32'], ['cell', 'h31'], ['wire', 'h13'], ['voltmeter', 'v14'], ['wire', 'h23']],
      },
    ],
    check: [{
      id: 'check-ohm', ask: 'Set this circuit up to find the resistance of the resistor: one meter for the current through it, one for the p.d. across it.',
      start: make([['cell', 'v11'], ['cell', 'v21'], ['wire', 'h11'], ['wire', 'h12'], ['wire', 'h13'], ['switch', 'v14'], ['resistor', 'v24'], ['wire', 'h33'], ['wire', 'h32'], ['wire', 'h31']]),
      tray: ['wire', 'ammeter', 'voltmeter'],
      conditions: [
        reads('ammeter', 'resistor1', 'An ammeter is in series with the resistor'),
        reads('voltmeter', 'resistor1', 'A voltmeter is across the resistor'),
        fusesWhole,
      ],
      hint: 'Ammeter in place of a wire in the loop; voltmeter joined to the two ends of the resistor.',
      solution: [['cell', 'v11'], ['cell', 'v21'], ['ammeter', 'h11'], ['wire', 'h12'], ['wire', 'h13'], ['switch', 'v14'], ['resistor', 'v24'], ['wire', 'h33'], ['wire', 'h32'], ['wire', 'h31'], ['wire', 'h23'], ['voltmeter', 'v23']],
    }],
  },
  safety: {
    practice: [{
      id: 'fuse', ask: 'Two lamps are in parallel. Protect the whole circuit: put the fuse where all the current from the cell passes through it. Leave both lamps lit.',
      start: make(twoBranches), tray: ['wire', 'fuse'],
      conditions: [
        { says: 'All the current from the cell passes through the fuse', met: (b) => ofKind(b, 'fuse').some((f) => !f.blown && ofKind(b, 'cell').some((c) => inSeries(b, f.id, c.id))) },
        twoLit,
      ],
      hint: 'A fuse in one lamp’s branch protects that branch only. Put it in place of the wire next to the cell, before the current divides.',
      solution: [['cell', 'v11'], ['fuse', 'h11'], ['bulb', 'v12'], ['wire', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21']],
    }],
    check: [],
  },
};
