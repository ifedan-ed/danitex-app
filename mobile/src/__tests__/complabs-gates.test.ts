// Ported from web/src/complabs/gates/logic.test.ts (the same cases against the app's copy of the logic).
import { buildTasks, checkBuild, checkParts, solve, tableRound, combinations, difference, evaluate, expressionText, fill, gate, gateKinds, gateOut, inputsOf, markTable, slotsOf, tableCircuits, truthTable, type Bit, type Choice, type GateKind } from '@/features/labs/computer/gates/logic';

const outs = (kind: GateKind) => truthTable(kind === 'NOT' ? gate('NOT', 'A') : gate(kind, 'A', 'B')).map((r) => r.out).join('');

describe('logic gates', () => {
  it('has the truth table of each gate, rows in the order 00, 01, 10, 11', () => {
    expect(outs('AND')).toBe('0001');
    expect(outs('OR')).toBe('0111');
    expect(outs('NOT')).toBe('10');
    expect(outs('NAND')).toBe('1110');
    expect(outs('NOR')).toBe('1000');
    expect(outs('XOR')).toBe('0110');
    expect(outs('XNOR')).toBe('1001');
    expect(gateKinds).toHaveLength(7);
  });

  it('counts the inputs up in binary, the first input the most significant', () => {
    expect(combinations(['A', 'B', 'C']).map((r) => `${r.A}${r.B}${r.C}`)).toEqual(['000', '001', '010', '011', '100', '101', '110', '111']);
  });

  it('refuses a gate with the wrong number of inputs', () => {
    expect(() => gate('NOT', 'A', 'B')).toThrow('NOT takes 1 input(s), not 2');
    expect(() => gate('AND', 'A')).toThrow('AND takes 2 input(s), not 1');
  });

  it('works a circuit out from its inputs', () => {
    const c = gate('OR', gate('AND', 'A', 'B'), gate('NOT', 'C'));
    expect(inputsOf(c)).toEqual(['A', 'B', 'C']);
    expect(evaluate(c, { A: 1, B: 1, C: 1 })).toBe(1);
    expect(evaluate(c, { A: 0, B: 1, C: 1 })).toBe(0);
    expect(truthTable(c).map((r) => r.out).join('')).toBe('10101011');
    expect(() => evaluate(c, { A: 1, B: 1 })).toThrow('no value for input C');
  });

  it('says a circuit as a Boolean expression', () => {
    expect(expressionText(gate('OR', gate('AND', 'A', 'B'), gate('NOT', 'C')))).toBe('(A AND B) OR (NOT C)');
    expect(expressionText(gate('NAND', 'A', 'B'))).toBe('NOT (A AND B)');
    expect(expressionText(gate('NOT', 'A'))).toBe('NOT A');
    expect(expressionText(gate('XNOR', 'A', 'B'))).toBe('NOT (A XOR B)');
  });

  it('knows equivalent circuits: De Morgan, and NAND as AND then NOT', () => {
    expect(difference(gate('NOT', gate('AND', 'A', 'B')), gate('NAND', 'A', 'B'))).toBeNull();
    expect(difference(gate('NOR', 'A', 'B'), gate('AND', gate('NOT', 'A'), gate('NOT', 'B')))).toBeNull();
    expect(difference(gate('AND', 'A', 'B'), gate('OR', 'A', 'B'))).toEqual({ env: { A: 0, B: 1 }, mine: 0, target: 1 });
  });

  it('every gate agrees with its definition from AND, OR and NOT', () => {
    for (const a of [0, 1] as Bit[]) for (const b of [0, 1] as Bit[]) {
      expect(gateOut('NAND', a, b)).toBe(gateOut('NOT', gateOut('AND', a, b)));
      expect(gateOut('NOR', a, b)).toBe(gateOut('NOT', gateOut('OR', a, b)));
      expect(gateOut('XOR', a, b)).toBe(gateOut('OR', gateOut('AND', a, gateOut('NOT', b)), gateOut('AND', gateOut('NOT', a), b)));
      expect(gateOut('XNOR', a, b)).toBe(gateOut('NOT', gateOut('XOR', a, b)));
    }
  });
});

describe('building a circuit', () => {
  const task = (id: string) => buildTasks.find((t) => t.id === id) as (typeof buildTasks)[number];

  it('fills a template with the chosen gates, a wire passing its input through', () => {
    const t = task('nand');
    expect(slotsOf(t.template)).toEqual([{ slot: '1', inputs: 2 }, { slot: '2', inputs: 1 }]);
    expect(fill(t.template, { '1': 'AND' })).toBeNull();
    expect(fill(t.template, { '1': 'AND', '2': 'NOT' })).toEqual(gate('NOT', gate('AND', 'A', 'B')));
    expect(fill(t.template, { '1': 'AND', '2': 'WIRE' })).toEqual(gate('AND', 'A', 'B'));
    // A two-input gate cannot sit in a one-input slot, nor NOT in a two-input one.
    expect(fill(t.template, { '1': 'AND', '2': 'OR' })).toBeNull();
    expect(fill(t.template, { '1': 'NOT', '2': 'NOT' })).toBeNull();
  });

  it('checks a build by what it does, saying where it first goes wrong', () => {
    const t = task('nand');
    expect(checkBuild(t, { '1': 'AND' })).toEqual({ state: 'unfinished' });
    expect(checkBuild(t, { '1': 'AND', '2': 'NOT' })).toEqual({ state: 'right' });
    expect(checkBuild(t, { '1': 'OR', '2': 'NOT' })).toEqual({ state: 'wrong', says: 'With A = 0, B = 1 your circuit gives 0, but it should give 1.' });
  });

  it('every task can be built from its own template with the gates allowed, and only the right builds pass', () => {
    for (const t of buildTasks) {
      const slots = slotsOf(t.template);
      const options = slots.map((s): Choice[] => (s.inputs === 1 ? ['NOT', 'WIRE'] : [...t.allowed]));
      let right = 0;
      const walk = (i: number, chosen: Record<string, Choice>) => {
        if (i === slots.length) {
          const made = fill(t.template, chosen);
          expect(made).not.toBeNull();
          const passes = checkBuild(t, chosen).state === 'right';
          expect(passes).toBe(difference(made as never, t.target) === null);
          if (passes) right++;
          return;
        }
        for (const o of options[i] as Choice[]) walk(i + 1, { ...chosen, [(slots[i] as { slot: string }).slot]: o });
      };
      walk(0, {});
      expect(right).toBeGreaterThan(0);
      expect(t.hint).not.toBe('');
    }
  });

  it('the exclusive OR is built as (A OR B) AND NOT (A AND B)', () => {
    expect(checkBuild(task('xor'), { '1': 'OR', '2': 'AND', '3': 'NOT', '4': 'AND' })).toEqual({ state: 'right' });
    expect(checkBuild(task('xor'), { '1': 'OR', '2': 'AND', '3': 'WIRE', '4': 'AND' }).state).toBe('wrong');
  });
});

describe('marking a truth table', () => {
  it('names the wrong rows and waits for every row', () => {
    const c = gate('AND', 'A', 'B');
    expect(markTable(c, [0, 0, 0, 1])).toEqual({ complete: true, wrong: [], right: true });
    expect(markTable(c, [0, 1, 0, 1])).toEqual({ complete: true, wrong: [1], right: false });
    expect(markTable(c, [0, null, 0, 1])).toEqual({ complete: false, wrong: [1], right: false });
  });

  it('the circuits asked for all have three inputs and are not constant', () => {
    for (const c of tableCircuits) {
      expect(inputsOf(c)).toEqual(['A', 'B', 'C']);
      const outsOf = new Set(truthTable(c).map((r) => r.out));
      expect(outsOf.size).toBe(2);
    }
  });
});

describe('rounds and the mastery check', () => {
  it('a practice round is two different gates and a three-input circuit', () => {
    const r = tableRound(4);
    expect(r).toHaveLength(3);
    expect(r).toEqual(tableRound(4));
    expect(inputsOf(r[2] as never)).toEqual(['A', 'B', 'C']);
    expect(JSON.stringify(r[0])).not.toBe(JSON.stringify(r[1]));
  });

  it('a mastery check is an alternative gate, another gate, a circuit and a build', () => {
    for (let seed = 0; seed < 30; seed++) {
      const p = checkParts(seed);
      expect(p.map((x) => x.kind)).toEqual(['table', 'table', 'table', 'build']);
      const [a, b] = p as unknown as [{ title: string }, { title: string }];
      expect(a.title).toMatch(/the (NAND|NOR|XOR|XNOR) gate/);
      expect(a.title).not.toBe(b.title);
      expect(b.title).not.toContain('NOT gate');
    }
  });

  it('every build task has a solution that can be found', () => {
    for (const t of buildTasks) expect(checkBuild(t, solve(t) ?? {})).toEqual({ state: 'right' });
  });
});
