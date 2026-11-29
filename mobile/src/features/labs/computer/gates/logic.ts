// Copied from web/src/complabs/gates/logic.ts; keep the two in step.
// Logic gates and circuits, apart from React: what each gate does, a
// circuit as a tree of gates, its truth table and its Boolean expression,
// and whether two circuits do the same thing.

import { shuffled } from '../random';

export type GateKind = 'AND' | 'OR' | 'NOT' | 'NAND' | 'NOR' | 'XOR' | 'XNOR';
export type Bit = 0 | 1;

export const gateKinds: readonly GateKind[] = ['AND', 'OR', 'NOT', 'NAND', 'NOR', 'XOR', 'XNOR'];

export const gateInputs = (kind: GateKind): 1 | 2 => (kind === 'NOT' ? 1 : 2);

// Each gate in a sentence, as it is defined in the syllabus.
export const gateRule: Record<GateKind, string> = {
  AND: 'The output is 1 only when both inputs are 1.',
  OR: 'The output is 1 when at least one input is 1.',
  NOT: 'The output is the opposite of the input. It is also called an inverter.',
  NAND: 'AND followed by NOT: the output is 0 only when both inputs are 1.',
  NOR: 'OR followed by NOT: the output is 1 only when both inputs are 0.',
  XOR: 'Exclusive OR: the output is 1 when the two inputs are different.',
  XNOR: 'Exclusive NOR: the output is 1 when the two inputs are the same.',
};

export function gateOut(kind: GateKind, a: Bit, b: Bit = 0): Bit {
  switch (kind) {
    case 'AND': return (a & b) as Bit;
    case 'OR': return (a | b) as Bit;
    case 'NOT': return (a ? 0 : 1);
    case 'NAND': return (a & b ? 0 : 1);
    case 'NOR': return (a | b ? 0 : 1);
    case 'XOR': return (a ^ b) as Bit;
    case 'XNOR': return (a ^ b ? 0 : 1);
  }
}

// A circuit: an input (a letter) or a gate fed by circuits.
export type Circuit = string | { gate: GateKind; in: readonly Circuit[] };

export const gate = (kind: GateKind, ...inputs: Circuit[]): Circuit => {
  if (inputs.length !== gateInputs(kind)) throw new Error(`${kind} takes ${gateInputs(kind)} input(s), not ${inputs.length}`);
  return { gate: kind, in: inputs };
};

export function inputsOf(c: Circuit): string[] {
  const seen = new Set<string>();
  const walk = (n: Circuit) => {
    if (typeof n === 'string') seen.add(n);
    else n.in.forEach(walk);
  };
  walk(c);
  return [...seen].sort();
}

export function evaluate(c: Circuit, env: Readonly<Record<string, Bit>>): Bit {
  if (typeof c === 'string') {
    const v = env[c];
    if (v === undefined) throw new Error(`no value for input ${c}`);
    return v;
  }
  return gateOut(c.gate, evaluate(c.in[0] as Circuit, env), c.in[1] === undefined ? 0 : evaluate(c.in[1], env));
}

// Every combination of the inputs, counted up in binary as a truth table
// is written (00, 01, 10, 11), the first input the most significant.
export function combinations(names: readonly string[]): Record<string, Bit>[] {
  const rows: Record<string, Bit>[] = [];
  for (let i = 0; i < 2 ** names.length; i++) {
    const row: Record<string, Bit> = {};
    names.forEach((n, k) => { row[n] = ((i >> (names.length - 1 - k)) & 1) as Bit; });
    rows.push(row);
  }
  return rows;
}

export interface TruthRow { in: Bit[]; out: Bit }

export function truthTable(c: Circuit, names: readonly string[] = inputsOf(c)): TruthRow[] {
  return combinations(names).map((env) => ({ in: names.map((n) => env[n] as Bit), out: evaluate(c, env) }));
}

// The Boolean expression in words a screen reader and a test can use:
// "NOT (A AND B)". The page draws the same thing with dots, plus signs and bars.
export function expressionText(c: Circuit, top = true): string {
  if (typeof c === 'string') return c;
  const [a, b] = c.in as [Circuit, Circuit | undefined];
  const wrap = (s: string) => (top ? s : `(${s})`);
  switch (c.gate) {
    case 'NOT': return wrap(`NOT ${expressionText(a, false)}`);
    case 'AND': return wrap(`${expressionText(a, false)} AND ${expressionText(b as Circuit, false)}`);
    case 'OR': return wrap(`${expressionText(a, false)} OR ${expressionText(b as Circuit, false)}`);
    case 'XOR': return wrap(`${expressionText(a, false)} XOR ${expressionText(b as Circuit, false)}`);
    case 'NAND': return wrap(`NOT (${expressionText(a, false)} AND ${expressionText(b as Circuit, false)})`);
    case 'NOR': return wrap(`NOT (${expressionText(a, false)} OR ${expressionText(b as Circuit, false)})`);
    case 'XNOR': return wrap(`NOT (${expressionText(a, false)} XOR ${expressionText(b as Circuit, false)})`);
  }
}

// The first row of inputs on which two circuits differ, or null when they
// always agree (they are equivalent).
export function difference(mine: Circuit, target: Circuit): { env: Record<string, Bit>; mine: Bit; target: Bit } | null {
  const names = [...new Set([...inputsOf(mine), ...inputsOf(target)])].sort();
  for (const env of combinations(names)) {
    const m = evaluate(mine, env);
    const t = evaluate(target, env);
    if (m !== t) return { env, mine: m, target: t };
  }
  return null;
}

// A circuit to be built: its shape is fixed, and each slot is to be given
// a gate. A one-input slot takes NOT or a plain wire (no gate).
export type Template = string | { slot: string; in: readonly Template[] };
export type Choice = GateKind | 'WIRE';
export type Choices = Readonly<Record<string, Choice | undefined>>;

export function slotsOf(t: Template): { slot: string; inputs: number }[] {
  if (typeof t === 'string') return [];
  return [...t.in.flatMap(slotsOf), { slot: t.slot, inputs: t.in.length }];
}

// The circuit a set of choices makes of a template, or null while a slot
// is empty or holds a gate with the wrong number of inputs.
export function fill(t: Template, choices: Choices): Circuit | null {
  if (typeof t === 'string') return t;
  const kind = choices[t.slot];
  if (!kind) return null;
  const inputs: Circuit[] = [];
  for (const i of t.in) {
    const made = fill(i, choices);
    if (made === null) return null;
    inputs.push(made);
  }
  if (kind === 'WIRE') return inputs.length === 1 ? (inputs[0] as Circuit) : null;
  return inputs.length === gateInputs(kind) ? { gate: kind, in: inputs } : null;
}

export interface BuildTask {
  id: string;
  ask: string;
  target: Circuit;
  template: Template;
  // The gates the learner may use in the two-input slots.
  allowed: readonly GateKind[];
  hint: string;
}

export type BuildResult =
  | { state: 'unfinished' }
  | { state: 'right' }
  | { state: 'wrong'; says: string };

export function checkBuild(task: BuildTask, choices: Choices): BuildResult {
  const made = fill(task.template, choices);
  if (made === null) return { state: 'unfinished' };
  const d = difference(made, task.target);
  if (!d) return { state: 'right' };
  const at = Object.entries(d.env).map(([k, v]) => `${k} = ${v}`).join(', ');
  return { state: 'wrong', says: `With ${at} your circuit gives ${d.mine}, but it should give ${d.target}.` };
}

const two = (slot: string, a: Template, b: Template): Template => ({ slot, in: [a, b] });
const one = (slot: string, a: Template): Template => ({ slot, in: [a] });
const basic: readonly GateKind[] = ['AND', 'OR'];

export const buildTasks: readonly BuildTask[] = [
  {
    id: 'nand', ask: 'Build a NAND gate from the basic gates: X is 0 only when A and B are both 1.',
    target: gate('NAND', 'A', 'B'), template: one('2', two('1', 'A', 'B')), allowed: basic,
    hint: 'NAND means NOT AND: do the AND first, then invert its output.',
  },
  {
    id: 'and-or', ask: 'Build X = (A AND B) OR C.',
    target: gate('OR', gate('AND', 'A', 'B'), 'C'), template: two('2', two('1', 'A', 'B'), 'C'), allowed: basic,
    hint: 'The bracket is done first, so the gate nearest the inputs A and B is the AND.',
  },
  {
    id: 'not-or', ask: 'Build X = (NOT A) OR B.',
    target: gate('OR', gate('NOT', 'A'), 'B'), template: two('2', one('1', 'A'), 'B'), allowed: basic,
    hint: 'Only A is inverted, before it reaches the OR gate.',
  },
  {
    id: 'or-and-not', ask: 'Build X = (A OR B) AND (NOT C).',
    target: gate('AND', gate('OR', 'A', 'B'), gate('NOT', 'C')), template: two('3', two('1', 'A', 'B'), one('2', 'C')), allowed: basic,
    hint: 'Two things feed the last gate: A OR B, and C inverted. The last gate needs both to be 1.',
  },
  {
    id: 'nor', ask: 'Build a NOR gate from the basic gates: X is 1 only when A and B are both 0.',
    target: gate('NOR', 'A', 'B'), template: one('2', two('1', 'A', 'B')), allowed: basic,
    hint: 'NOR means NOT OR.',
  },
  {
    id: 'xor', ask: 'Build an exclusive OR from AND, OR and NOT only: X is 1 when exactly one of A and B is 1.',
    target: gate('XOR', 'A', 'B'), template: two('4', two('1', 'A', 'B'), one('3', two('2', 'A', 'B'))), allowed: basic,
    hint: 'X is 1 when A OR B is 1, AND it is NOT the case that A AND B are both 1.',
  },
];

// The circuits whose truth tables are asked for, simplest first.
export const tableCircuits: readonly Circuit[] = [
  gate('OR', gate('AND', 'A', 'B'), 'C'),
  gate('AND', gate('OR', 'A', 'B'), gate('NOT', 'C')),
  gate('NOR', gate('AND', 'A', 'B'), 'C'),
  gate('OR', gate('NOT', 'A'), gate('AND', 'B', 'C')),
  gate('AND', gate('NAND', 'A', 'B'), gate('OR', 'B', 'C')),
  gate('XOR', gate('AND', 'A', 'B'), 'C'),
];

// A truth table as the learner filled it against the real one: which rows
// are wrong, and whether every row has been answered.
export function markTable(c: Circuit, answers: readonly (Bit | null)[]): { complete: boolean; wrong: number[]; right: boolean } {
  const rows = truthTable(c);
  const complete = rows.every((_, i) => answers[i] === 0 || answers[i] === 1);
  const wrong = rows.flatMap((r, i) => (answers[i] === r.out ? [] : [i]));
  return { complete, wrong, right: complete && wrong.length === 0 };
}

export const single = (kind: GateKind): Circuit => (kind === 'NOT' ? gate('NOT', 'A') : gate(kind, 'A', 'B'));

// The parts of a mastery check: the table of one of the alternative
// gates, the table of another two-input gate, the table of a three-input
// circuit, and one of the harder circuits to build.
export type CheckPart = { kind: 'table'; circuit: Circuit; title: string } | { kind: 'build'; task: BuildTask };

export function checkParts(seed: number): CheckPart[] {
  const alt = shuffled(['NAND', 'NOR', 'XOR', 'XNOR'] as GateKind[], seed)[0] as GateKind;
  const other = shuffled(gateKinds.filter((k) => k !== alt && k !== 'NOT'), seed + 1)[0] as GateKind;
  return [
    { kind: 'table', circuit: single(alt), title: `Complete the truth table of the ${alt} gate.` },
    { kind: 'table', circuit: single(other), title: `Complete the truth table of the ${other} gate.` },
    { kind: 'table', circuit: shuffled(tableCircuits, seed + 2)[0] as Circuit, title: 'Complete the truth table of this circuit.' },
    { kind: 'build', task: shuffled(buildTasks.slice(2), seed + 3)[0] as BuildTask },
  ];
}

// A practice round of tables: two gates, then a circuit.
export function tableRound(seed: number): Circuit[] {
  return [...shuffled(gateKinds, seed).slice(0, 2).map(single), shuffled(tableCircuits, seed + 13)[0] as Circuit];
}

// One way of building each task, for showing after a failed check and for the tests.
export function solve(task: BuildTask): Record<string, Choice> | null {
  const slots = slotsOf(task.template);
  const walk = (i: number, chosen: Record<string, Choice>): Record<string, Choice> | null => {
    if (i === slots.length) return checkBuild(task, chosen).state === 'right' ? chosen : null;
    const s = slots[i] as { slot: string; inputs: number };
    for (const o of (s.inputs === 1 ? ['NOT', 'WIRE'] : task.allowed) as Choice[]) {
      const found = walk(i + 1, { ...chosen, [s.slot]: o });
      if (found) return found;
    }
    return null;
  };
  return walk(0, {});
}
