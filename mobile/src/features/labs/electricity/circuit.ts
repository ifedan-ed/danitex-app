// Copied from web/src/electricity (same file name); keep the two in step.
// The circuit board's rules, apart from React (docs/electricity.md). A
// board is a grid of terminals; a part sits in the gap between two
// neighbouring terminals. What flows is found by solving the circuit as it
// was really built (Kirchhoff's current law at every terminal), so a
// circuit works only when it is truly complete, and a meter put in the
// wrong way does what a real one does. Nothing here is random.

export const ROWS = 3;
export const COLS = 4;

export type Kind = 'wire' | 'cell' | 'bulb' | 'switch' | 'resistor' | 'ammeter' | 'voltmeter' | 'fuse';

// The values every part on the board has. They are chosen so the sums a
// learner does by hand come out round: one cell on one bulb drives
// 1.5 / (0.5 + 7) = 0.20 A, with 1.40 V across the bulb.
export const EMF = 1.5; // volts, each cell
export const CELL_R = 0.5; // ohms, a cell's internal resistance: small but present
export const BULB_R = 7; // ohms, taken as fixed (a real filament's rises as it heats)
export const BULB_MAX = 0.45; // amperes: above this the filament burns out
export const RESISTOR_R = 10;
export const AMMETER_R = 0.05; // very low, so it hardly changes the current it measures
export const AMMETER_FUSE = 2; // amperes
export const VOLTMETER_R = 10_000; // very high, so it takes almost no current
export const FUSE_R = 0.05;
export const FUSE_RATING = 1; // amperes
// A connecting wire and a closed switch are taken to have no resistance at all.
const WIRE_R = 0;
export const MAX_CELLS = 3;
// A bulb is at its normal brightness on one cell.
const BULB_NORMAL_W = 0.2 * 0.2 * BULB_R;
// Less current than this is not shown as a flow.
export const FLOWS = 1e-3;

export interface Part {
  // "bulb1", "cell2": the kind and its number among parts of that kind.
  id: string;
  kind: Kind;
  // The gap it sits in: "h12" is in row 1 between columns 2 and 3; "v12"
  // is in column 2 between rows 1 and 2.
  edge: string;
  // A cell's + terminal is at the gap's first end (left, or top) unless it
  // has been turned round.
  reversed?: boolean;
  // A switch that is open.
  open?: boolean;
  // A bulb whose filament has gone, or a meter or fuse whose fuse has.
  blown?: boolean;
}

export type Board = readonly Part[];

export const kindName: Record<Kind, string> = {
  wire: 'Wire', cell: 'Cell', bulb: 'Bulb', switch: 'Switch', resistor: 'Resistor', ammeter: 'Ammeter', voltmeter: 'Voltmeter', fuse: 'Fuse',
};

// Every gap on the board, rows first.
export const edges: readonly string[] = [
  ...Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS - 1 }, (_, c) => `h${r + 1}${c + 1}`)).flat(),
  ...Array.from({ length: ROWS - 1 }, (_, r) => Array.from({ length: COLS }, (_, c) => `v${r + 1}${c + 1}`)).flat(),
];

// The two terminals a gap joins, numbered along the rows from 0.
export function ends(edge: string): [number, number] {
  const r = Number(edge[1]) - 1;
  const c = Number(edge[2]) - 1;
  const a = r * COLS + c;
  return [a, edge[0] === 'h' ? a + 1 : a + COLS];
}

// Where a gap is, said in words.
export function placeName(edge: string): string {
  const r = Number(edge[1]);
  const c = Number(edge[2]);
  return edge[0] === 'h' ? `row ${r}, between columns ${c} and ${c + 1}` : `column ${c}, between rows ${r} and ${r + 1}`;
}

export function partName(p: Part): string {
  const n = p.id.slice(p.kind.length);
  return p.kind === 'wire' ? 'Wire' : `${kindName[p.kind]} ${n}`;
}

export const partAt = (board: Board, edge: string) => board.find((p) => p.edge === edge);
export const partOf = (board: Board, id: string) => board.find((p) => p.id === id);
export const ofKind = (board: Board, kind: Kind) => board.filter((p) => p.kind === kind);

// A board written out: [kind, gap] with "open", "reversed" or "blown"
// after it where wanted.
export type Spec = readonly [Kind, string, ...('open' | 'reversed' | 'blown')[]];

export function make(specs: readonly Spec[]): Board {
  let board: Board = [];
  for (const [kind, edge, ...flags] of specs) {
    const placed = place(board, kind, edge);
    if ('refused' in placed) throw new Error(placed.refused);
    board = placed.board.map((p) => (p.id === placed.id ? { ...p, ...Object.fromEntries(flags.map((f) => [f, true])) } : p));
  }
  return board;
}

// Put a part in a gap. The gap must be empty, and the board has only so
// many cells.
export function place(board: Board, kind: Kind, edge: string): { board: Board; id: string } | { refused: string } {
  if (!edges.includes(edge)) return { refused: 'There is no such place on the board.' };
  if (partAt(board, edge)) return { refused: 'That place is taken. Take the part there off the board first.' };
  if (kind === 'cell' && ofKind(board, 'cell').length >= MAX_CELLS) return { refused: `There are only ${MAX_CELLS} cells in the tray.` };
  const used = new Set(ofKind(board, kind).map((p) => p.id));
  let n = 1;
  while (used.has(`${kind}${n}`)) n++;
  const id = `${kind}${n}`;
  return { board: [...board, { id, kind, edge }], id };
}

export const remove = (board: Board, id: string): Board => board.filter((p) => p.id !== id);
const change = (board: Board, id: string, to: (p: Part) => Part): Board => board.map((p) => (p.id === id ? to(p) : p));
// Open or close a switch.
export const toggle = (board: Board, id: string): Board => change(board, id, (p) => (p.kind === 'switch' ? { ...p, open: !p.open } : p));
// Turn a cell round.
export const turn = (board: Board, id: string): Board => change(board, id, (p) => (p.kind === 'cell' ? { ...p, reversed: !p.reversed } : p));
// Break a bulb's filament (what "the bulb blows" means).
export const breakBulb = (board: Board, id: string): Board => change(board, id, (p) => (p.kind === 'bulb' ? { ...p, blown: true } : p));
// A new bulb, or a new fuse in a meter or a fuse holder.
export const renew = (board: Board, id: string): Board => change(board, id, (p) => ({ ...p, blown: false }));

// The resistance a part offers, or null if it is a break in the circuit.
export function resistance(p: Part): number | null {
  if (p.blown) return null;
  switch (p.kind) {
    case 'wire': return WIRE_R;
    case 'switch': return p.open ? null : WIRE_R;
    case 'cell': return CELL_R;
    case 'bulb': return BULB_R;
    case 'resistor': return RESISTOR_R;
    case 'ammeter': return AMMETER_R;
    case 'voltmeter': return VOLTMETER_R;
    case 'fuse': return FUSE_R;
  }
}

export interface Solution {
  // The potential at each terminal, in volts, measured from one terminal
  // of each separate piece of circuit.
  volts: number[];
  // For each part: the conventional current through it from its gap's
  // first end to its second, in amperes (negative: the other way), and
  // the p.d. across it, first end minus second.
  amps: Record<string, number>;
  pd: Record<string, number>;
}

// Solve the circuit. Terminals joined by wire or a closed switch are one
// point electrically. Every other part is a conductance between two such
// points (a cell is its e.m.f. in series with its internal resistance),
// and the currents into every point sum to zero. The current in each wire
// then follows from what the parts at its ends deliver.
export function solve(board: Board): Solution {
  const n = ROWS * COLS;
  const union = () => {
    const group = Array.from({ length: n }, (_, i) => i);
    const find = (i: number): number => (group[i] === i ? i : (group[i] = find(group[i] as number)));
    return { find, join: (a: number, b: number) => { group[find(a)] = find(b); } };
  };
  const live = board.flatMap((p) => {
    const r = resistance(p);
    return r === null ? [] : [{ p, r }];
  });
  // point: which terminals are one point. piece: which points are in one separate piece of circuit.
  const point = union();
  const piece = union();
  for (const { p, r } of live) {
    const [a, b] = ends(p.edge);
    if (r === 0) point.join(a, b);
    piece.join(a, b);
  }
  const g = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const inject = new Array<number>(n).fill(0);
  for (const { p, r } of live) {
    if (r === 0) continue;
    const [a, b] = ends(p.edge).map(point.find) as [number, number];
    if (a === b) continue;
    const c = 1 / r;
    (g[a] as number[])[a]! += c;
    (g[b] as number[])[b]! += c;
    (g[a] as number[])[b]! -= c;
    (g[b] as number[])[a]! -= c;
    if (p.kind === 'cell') {
      const [plus, minus] = p.reversed ? [b, a] : [a, b];
      inject[plus]! += EMF / r;
      inject[minus]! -= EMF / r;
    }
  }
  // A terminal that is not its point's own stands for nothing; and one point of every separate piece is the
  // zero its potentials are measured from.
  for (let i = 0; i < n; i++) {
    if (point.find(i) === i && point.find(piece.find(i)) !== i) continue;
    (g[i] as number[]).fill(0);
    (g[i] as number[])[i] = 1;
    inject[i] = 0;
  }
  const solved = gauss(g, inject);
  const volts = solved.map((_, i) => solved[point.find(i)] as number);
  const amps: Record<string, number> = {};
  const pd: Record<string, number> = {};
  // What the parts with resistance deliver into each terminal.
  const into = new Array<number>(n).fill(0);
  for (const p of board) {
    const [a, b] = ends(p.edge);
    const across = (volts[a] as number) - (volts[b] as number);
    const r = resistance(p);
    pd[p.id] = across;
    if (r === 0) continue;
    if (r === null) amps[p.id] = 0;
    else if (p.kind === 'cell') amps[p.id] = (across + (p.reversed ? EMF : -EMF)) / r;
    else amps[p.id] = across / r;
    // Rounding in the arithmetic is not a current.
    if (Math.abs(amps[p.id] as number) < 1e-12) amps[p.id] = 0;
    into[a]! -= amps[p.id] as number;
    into[b]! += amps[p.id] as number;
  }
  // Wires: within each point, follow the wires out from one terminal; what a branch of wire is
  // delivered by the parts along it, it must carry back towards the start. (A wire that only closes a
  // loop of wires carries nothing that can be told, and is given none.)
  const wires = live.filter((x) => x.r === 0).map((x) => x.p);
  for (const w of wires) amps[w.id] = 0;
  const seen = new Set<number>();
  for (let root = 0; root < n; root++) {
    if (seen.has(root)) continue;
    seen.add(root);
    const order: { node: number; parent: number; by: Part }[] = [];
    const queue = [root];
    while (queue.length > 0) {
      const at = queue.shift() as number;
      for (const w of wires) {
        const [a, b] = ends(w.edge);
        const other = a === at ? b : b === at ? a : -1;
        if (other < 0 || seen.has(other)) continue;
        seen.add(other);
        order.push({ node: other, parent: at, by: w });
        queue.push(other);
      }
    }
    for (const { node, parent, by } of order.reverse()) {
      const flow = into[node] as number;
      into[parent]! += flow;
      amps[by.id] = ends(by.edge)[0] === node ? flow : -flow;
    }
  }
  return { volts, amps, pd };
}

// Gaussian elimination with partial pivoting.
function gauss(m: number[][], rhs: number[]): number[] {
  const n = rhs.length;
  const a = m.map((row, i) => [...row, rhs[i] as number]);
  for (let col = 0; col < n; col++) {
    let best = col;
    for (let r = col + 1; r < n; r++) if (Math.abs((a[r] as number[])[col] as number) > Math.abs((a[best] as number[])[col] as number)) best = r;
    [a[col], a[best]] = [a[best] as number[], a[col] as number[]];
    const pivot = (a[col] as number[])[col] as number;
    if (Math.abs(pivot) < 1e-12) continue;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = ((a[r] as number[])[col] as number) / pivot;
      if (f === 0) continue;
      for (let k = col; k <= n; k++) (a[r] as number[])[k]! -= f * ((a[col] as number[])[k] as number);
    }
  }
  return a.map((row, i) => (Math.abs(row[i] as number) < 1e-12 ? 0 : (row[n] as number) / (row[i] as number)));
}

// What gave way, and the current that did it.
export interface Blew { id: string; kind: Kind; amps: number }

// Let whatever must give way, give way: a fuse (in a meter or a holder)
// melts first, being the quickest; then a filament. Each is taken one at a
// time and the circuit solved again, since one break changes every
// current.
export function settle(board: Board): { board: Board; blew: Blew[] } {
  const blew: Blew[] = [];
  let now = board;
  for (let i = 0; i < board.length + 1; i++) {
    const s = solve(now);
    const over = (kinds: Kind[], limit: (k: Kind) => number) => now
      .filter((p) => kinds.includes(p.kind) && !p.blown && Math.abs(s.amps[p.id] as number) > limit(p.kind))
      .sort((x, y) => Math.abs(s.amps[y.id] as number) - Math.abs(s.amps[x.id] as number))[0];
    const goes = over(['ammeter', 'fuse'], (k) => (k === 'fuse' ? FUSE_RATING : AMMETER_FUSE)) ?? over(['bulb'], () => BULB_MAX);
    if (!goes) break;
    blew.push({ id: goes.id, kind: goes.kind, amps: Math.abs(s.amps[goes.id] as number) });
    now = change(now, goes.id, (p) => ({ ...p, blown: true }));
  }
  return { board: now, blew };
}

export type Brightness = 'out' | 'dim' | 'normal' | 'bright';

// How bright a bulb is at a current: its power beside its power on one
// cell. glow runs from 0 (out) to 1 (as bright as it is drawn).
export function brightness(amps: number): { level: Brightness; glow: number; watts: number } {
  const watts = amps * amps * BULB_R;
  const ratio = watts / BULB_NORMAL_W;
  const level: Brightness = ratio < 0.02 ? 'out' : ratio < 0.5 ? 'dim' : ratio <= 1.5 ? 'normal' : 'bright';
  return { level, glow: level === 'out' ? 0 : Math.min(1, 0.25 + 0.45 * Math.sqrt(ratio)), watts };
}

export const brightnessWords: Record<Brightness, string> = {
  out: 'not lit', dim: 'dim', normal: 'lit, normal brightness', bright: 'very bright',
};

// A meter's reading as it shows it: an ammeter to a thousandth of an
// ampere, a voltmeter to a hundredth of a volt.
export const showAmps = (a: number) => `${Math.abs(a).toFixed(3)} A`;
export const showVolts = (v: number) => `${Math.abs(v).toFixed(2)} V`;

const drives = (board: Board, s = solve(board)) => board.some((p) => p.kind === 'cell' && Math.abs(s.amps[p.id] as number) > FLOWS);

export type StateKind = 'empty' | 'no-cell' | 'on' | 'short' | 'trickle' | 'open' | 'blown' | 'opposed' | 'gap';
export interface State { kind: StateKind; says: string }

// What the circuit is doing, and if nothing, why not: said to the learner.
export function state(board: Board): State {
  if (board.length === 0) return { kind: 'empty', says: 'The board is empty. Choose a part, then tap a gap between two terminals to put it there.' };
  const cells = ofKind(board, 'cell');
  if (cells.length === 0) return { kind: 'no-cell', says: 'No current: there is no cell. A cell is what pushes the charge round.' };
  const s = solve(board);
  const most = Math.max(...cells.map((c) => Math.abs(s.amps[c.id] as number)));
  if (most > 0.8 * (EMF / CELL_R)) {
    return { kind: 'short', says: 'Short circuit. A path of almost no resistance joins one terminal of the cell straight to the other, so a very large current takes it and almost none goes anywhere else. A real cell and its wires would get hot. Take away the wire that makes the short path.' };
  }
  if (most > FLOWS) {
    return { kind: 'on', says: 'The circuit is complete. Conventional current flows from the + terminal of the cell, round the circuit, and back to the − terminal.' };
  }
  if (most > 1e-6) {
    return { kind: 'trickle', says: 'Almost no current: a voltmeter is in series, in the only path. Its resistance is so high that hardly any charge can pass, so it reads nearly the whole e.m.f. and nothing else works. A voltmeter goes across a part, not in line with it.' };
  }
  const closed = board.map((p) => (p.kind === 'switch' ? { ...p, open: false } : p));
  if (drives(closed)) return { kind: 'open', says: 'No current: a switch is open. The gap in it breaks the path, and charge stops moving everywhere in the circuit at once.' };
  const whole = closed.map((p) => ({ ...p, blown: false }));
  if (drives(whole)) {
    const gone = board.filter((p) => p.blown).map((p) => (p.kind === 'bulb' ? `${partName(p)}'s broken filament` : p.kind === 'fuse' ? `${partName(p)}'s melted wire` : `the blown fuse in ${partName(p)}`));
    return { kind: 'blown', says: `No current: ${gone.join(' and ')} is a gap in the path.` };
  }
  if (cells.some((c) => drives(turn(whole, c.id)))) {
    return { kind: 'opposed', says: 'No current: two cells face opposite ways, so one pushes against the other and they cancel. Turn one round so that the + of one meets the − of the next.' };
  }
  return { kind: 'gap', says: 'No current: the circuit is not complete. There must be an unbroken path of conductors from one terminal of the cell, through the parts, back to its other terminal.' };
}

// What the learner sees on the board without doing sums: each meter's
// reading and each bulb's brightness.
export interface Reading { id: string; name: string; shows: string }

export function readings(board: Board, s = solve(board)): Reading[] {
  return board.flatMap((p): Reading[] => {
    const name = partName(p);
    if (p.kind === 'ammeter') return [{ id: p.id, name, shows: p.blown ? 'fuse blown, reads nothing' : showAmps(s.amps[p.id] as number) }];
    if (p.kind === 'voltmeter') return [{ id: p.id, name, shows: showVolts(s.pd[p.id] as number) }];
    if (p.kind === 'bulb') return [{ id: p.id, name, shows: p.blown ? 'filament broken' : brightnessWords[brightness(s.amps[p.id] as number).level] }];
    if (p.kind === 'fuse') return [{ id: p.id, name, shows: p.blown ? 'melted' : 'whole' }];
    return [];
  });
}

// What to say when something has just given way.
export function blewSays(b: Blew, board: Board): string {
  const p = partOf(board, b.id);
  const name = p ? partName(p) : kindName[b.kind];
  const amps = `${b.amps.toFixed(1)} A`;
  if (b.kind === 'ammeter') return `${name}'s fuse has blown. ${amps} tried to pass through it. An ammeter has almost no resistance: joined across a part or across the cell it is a short circuit. It belongs in series.`;
  if (b.kind === 'fuse') return `${name} has melted: the current rose to ${amps}, above its ${FUSE_RATING} A rating. The circuit is now broken, which is the fuse's job.`;
  return `${name}'s filament has burnt out: ${b.amps.toFixed(2)} A is more than it is made for. This bulb is for one or two cells.`;
}
