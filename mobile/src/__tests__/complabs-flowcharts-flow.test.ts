// Ported from web/src/complabs/flowcharts/flow.test.ts (the same cases against the app's copy).
import {
  addSymbol, answersOf, begin, cellRight, clampTo, compile, feed, hasLoop, join, markTrace, readSymbol, removeSymbol, runTest, runWith, show, step, stepLimit, traceTable,
  type Chart, type Machine, type Program,
} from '@/features/labs/computer/flowcharts/flow';
import { route, symbolAt } from '@/features/labs/computer/flowcharts/route';
import { chartOf } from '@/features/labs/computer/flowcharts/tasks';

const read = (kind: Parameters<typeof readSymbol>[0]['kind'], text: string) => readSymbol({ kind, text });
const says = (kind: Parameters<typeof readSymbol>[0]['kind'], text: string) => {
  const r = read(kind, text);
  return r.ok ? 'read' : r.says;
};
const program = (c: Chart): Program => {
  const r = compile(c);
  if (!r.ok) throw new Error(r.problems.map((p) => p.says).join('\n'));
  return r.program;
};

// Start → INPUT A, B → SUM = A + B → PRINT SUM → Stop.
const sum = chartOf([
  ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 110, 'INPUT A, B'], ['p', 'process', 130, 180, 'SUM = A + B'], ['o', 'io', 130, 250, 'PRINT "Sum is", SUM'], ['e', 'terminal', 130, 320, 'STOP'],
], [['s', 'i'], ['i', 'p'], ['p', 'o'], ['o', 'e']]);

describe('the statements', () => {
  it('reads the textbooks’ statements in their own symbols', () => {
    expect(read('terminal', 'Start')).toEqual({ ok: true, stmt: { k: 'start' } });
    expect(read('terminal', 'END')).toEqual({ ok: true, stmt: { k: 'stop' } });
    expect(read('io', 'INPUT A, B')).toEqual({ ok: true, stmt: { k: 'input', names: ['A', 'B'] } });
    expect(read('io', 'read score')).toEqual({ ok: true, stmt: { k: 'input', names: ['SCORE'] } });
    expect(read('io', 'PRINT "Total", SUM')).toMatchObject({ ok: true, stmt: { k: 'output' } });
    expect(read('process', 'SUM = 0, COUNT = 0')).toMatchObject({ ok: true, stmt: { k: 'assign', pairs: [{ name: 'SUM' }, { name: 'COUNT' }] } });
    expect(read('process', 'LET T = A\nA ← B\nB = T')).toMatchObject({ ok: true, stmt: { k: 'assign', pairs: [{ name: 'T' }, { name: 'A' }, { name: 'B' }] } });
    expect(read('decision', 'A > B?')).toMatchObject({ ok: true, stmt: { k: 'cond' } });
    expect(read('decision', 'Is SCORE ≥ 70')).toMatchObject({ ok: true, stmt: { k: 'cond' } });
    expect(read('decision', 'A = B')).toMatchObject({ ok: true, stmt: { k: 'cond' } });
    expect(read('decision', 'N MOD 2 = 0 AND N > 0?')).toMatchObject({ ok: true, stmt: { k: 'cond' } });
    expect(read('connector', 'a')).toEqual({ ok: true, stmt: { k: 'label', name: 'A' } });
  });

  it('refuses a statement in the wrong symbol, saying which symbol it belongs in', () => {
    expect(says('process', 'INPUT A, B')).toBe('INPUT A, B is input: it takes data in, so it goes in an input/output symbol (the parallelogram), not in a process symbol (the rectangle).');
    expect(says('io', 'SUM = A + B')).toBe('SUM = A + B is a calculation or an assignment, so it goes in a process symbol (the rectangle), not in an input/output symbol (the parallelogram).');
    expect(says('process', 'A > B?')).toMatch(/^A > B\? is a question with a Yes or No answer, so it goes in a decision symbol \(the diamond\)/);
    expect(says('decision', 'PRINT A')).toMatch(/is output: it gives a result out, so it goes in an input\/output symbol/);
    expect(says('process', 'STOP')).toMatch(/goes in a terminator \(the rounded box\)/);
  });

  it('refuses what it cannot read, with the reason', () => {
    expect(says('process', '')).toBe('Nothing is written in it. A process symbol holds, for example, SUM = A + B (several, one to a line).');
    expect(says('process', 'calculate the sum')).toBe('The lab cannot read "calculate the sum". A process symbol holds, for example, SUM = A + B (several, one to a line).');
    expect(says('process', 'SUM = A +')).toBe('Something is missing at the end: a number or a variable is wanted.');
    expect(says('process', 'SUM = (A + B')).toBe('A bracket is opened and not closed.');
    expect(says('io', 'PRINT')).toBe('Say what is printed, as in PRINT SUM or PRINT "Pass".');
    expect(says('io', 'PRINT "Hello')).toBe('A piece of text in quotes has no closing quote.');
    expect(says('io', 'INPUT A, A')).toBe('The same variable is read twice in one input.');
    expect(says('io', 'PRINT A > B')).toBe('A comparison gives Yes or No, not a value: it belongs in a decision.');
    expect(says('decision', 'A + B?')).toBe('A decision asks a question with a Yes or No answer, such as A > B? or COUNT <= 10?');
    expect(says('process', 'PRINT = 3')).toMatch(/PRINT = 3 is output/);
    expect(says('process', 'X = 5 $')).toBe('The sign "$" is not used in a flowchart statement here.');
    expect(says('terminal', 'Begin program')).toMatch(/^The lab cannot read "Begin program"/);
  });
});

describe('drawing the chart', () => {
  it('refuses a line the rules do not allow, with the reason', () => {
    expect(join(sum, 'e', 'i')).toBe('Stop is the end of the flowchart: no line leaves it.');
    expect(join(sum, 'i', 's')).toBe('Start is where the flowchart begins: no line goes into it.');
    expect(join(sum, 'p', 'p')).toBe('A line cannot leave a symbol and come straight back into it.');
    expect(join(sum, 'i', 'o')).toBe('Only one line leaves an input/output symbol: the flow goes on to one next step. Only a decision has two ways out. Remove its line first to send it somewhere else.');
    const d = chartOf([['d', 'decision', 130, 200, 'A > B?'], ['x', 'io', 130, 300, 'PRINT A'], ['y', 'io', 300, 300, 'PRINT B']], [['d', 'x', 'Yes']]);
    expect(join(d, 'd', 'y')).toBe('A line out of a decision is either its Yes or its No.');
    expect(join(d, 'd', 'y', 'Yes')).toBe('This decision already has its Yes line. Remove it first to send Yes somewhere else.');
    expect(typeof join(d, 'd', 'y', 'No')).toBe('object');
  });

  it('keeps a symbol on the canvas, and removing one removes its lines', () => {
    expect(clampTo({ kind: 'process', text: '' }, -50, -50)).toEqual({ x: 68, y: 24 });
    const { chart, id } = addSymbol(sum, 'process', 1000, 300);
    expect(chart.symbols.find((s) => s.id === id)!.x).toBe(312);
    expect(removeSymbol(sum, 'p').lines.map((l) => [l.from, l.to])).toEqual([['s', 'i'], ['o', 'e']]);
  });

  it('routes lines down into the top of the next symbol, and a loop back up the margin into its side', () => {
    const loop = chartOf([['p', 'io', 130, 180, 'PRINT N'], ['d', 'decision', 130, 300, 'N > 0?'], ['e', 'terminal', 300, 300, 'STOP']], [['p', 'd'], ['d', 'p', 'Yes'], ['d', 'e', 'No']]);
    expect(route(loop, loop.lines[0]!)!.points).toEqual([{ x: 130, y: 200 }, { x: 130, y: 263 }]);
    const back = route(loop, loop.lines[1]!)!;
    expect(back.points[0]).toEqual({ x: 60, y: 300 });
    expect(back.points[back.points.length - 1]).toEqual({ x: 60, y: 180 });
    expect(Math.min(...back.points.map((p) => p.x))).toBeLessThan(60);
    const no = route(loop, loop.lines[2]!)!;
    expect(no.points).toEqual([{ x: 200, y: 300 }, { x: 244, y: 300 }]);
    expect(no.label).toMatchObject({ text: 'No' });
    expect(symbolAt(loop, { x: 130, y: 300 })!.id).toBe('d');
    expect(symbolAt(loop, { x: 10, y: 10 })).toBeUndefined();
  });
});

describe('checking the whole chart', () => {
  it('passes a complete chart', () => {
    expect(compile(sum).ok).toBe(true);
  });

  it('names every problem: no Start, no Stop, a missing line, a decision without both branches, a symbol never reached, a loop with no way out', () => {
    const problems = (c: Chart) => { const r = compile(c); return r.ok ? [] : r.problems.map((p) => p.says); };
    expect(problems({ symbols: [], lines: [], seq: 1 })).toEqual(['The flowchart is empty: begin with a Start.']);
    expect(problems(chartOf([['p', 'process', 130, 100, 'A = 1']]))).toEqual([
      'There is no Start: a flowchart begins at a terminator with START in it.',
      'There is no Stop: a flowchart ends at a terminator with STOP in it.',
      'Nothing follows "A = 1": draw a line from it to the next step.',
    ]);
    expect(problems(chartOf([['s', 'terminal', 130, 40, 'START'], ['t', 'terminal', 130, 100, 'START'], ['e', 'terminal', 130, 200, 'STOP']], [['s', 'e'], ['t', 'e']])))
      .toContain('There is more than one Start: a flowchart begins in one place only.');
    const half = chartOf([['s', 'terminal', 130, 40, 'START'], ['d', 'decision', 130, 140, 'X > 1?'], ['e', 'terminal', 130, 240, 'STOP']], [['s', 'd'], ['d', 'e', 'Yes']]);
    expect(problems(half)).toEqual(['The decision "X > 1?" has no No line: a decision has exactly two ways out, Yes and No.']);
    const orphan = chartOf([['s', 'terminal', 130, 40, 'START'], ['p', 'io', 300, 100, 'PRINT 1'], ['e', 'terminal', 130, 240, 'STOP']], [['s', 'e'], ['p', 'e']]);
    expect(problems(orphan)).toEqual(['"PRINT 1" can never be reached from Start: no line leads to it.']);
    const trap = chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['a', 'process', 130, 110, 'N = 1'], ['b', 'process', 130, 180, 'N = N + 1'], ['e', 'terminal', 300, 180, 'STOP'],
      ['d', 'decision', 130, 280, 'N > 0?'],
    ], [['s', 'a'], ['a', 'b'], ['b', 'd'], ['d', 'b', 'Yes'], ['d', 'b', 'No']]);
    expect(problems(trap)).toContain('From "N = N + 1" the flowchart can never reach Stop: it goes round a loop with no way out.');
    const wrong = chartOf([['s', 'terminal', 130, 40, 'START'], ['i', 'process', 130, 110, 'INPUT A'], ['e', 'terminal', 130, 200, 'STOP']], [['s', 'i'], ['i', 'e']]);
    expect(problems(wrong)[0]).toMatch(/^"INPUT A": INPUT A is input/);
  });

  it('carries the flow from one connector to its partner, and refuses a connector left without one', () => {
    const c = chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['c1', 'connector', 130, 110, 'A'], ['c2', 'connector', 300, 40, 'A'], ['o', 'io', 300, 110, 'PRINT 7'], ['e', 'terminal', 300, 180, 'STOP'],
    ], [['s', 'c1'], ['c2', 'o'], ['o', 'e']]);
    expect(runWith(program(c), []).lines).toEqual(['7']);
    const lonely = chartOf([['s', 'terminal', 130, 40, 'START'], ['c1', 'connector', 130, 110, 'A'], ['e', 'terminal', 130, 200, 'STOP']], [['s', 'c1']]);
    const r = compile(lonely);
    expect(r.ok ? [] : r.problems.map((p) => p.says)).toContain('Connector A is never carried on: put a second connector A where the flow continues, with a line out of it.');
  });
});

describe('running', () => {
  it('runs a step at a time: the symbol lit, input asked for, each variable traced, the output shown', () => {
    const p = program(sum);
    let m: Machine = begin(p);
    expect(m.at).toBe('s');
    m = step(p, m);
    expect(m.at).toBe('i');
    m = step(p, m);
    expect(m.state).toBe('input');
    expect(m.waiting).toEqual(['A', 'B']);
    m = feed(p, m, 3);
    expect(m.waiting).toEqual(['B']);
    m = feed(p, m, 4.5);
    expect(m).toMatchObject({ at: 'p', state: 'running', vars: { A: 3, B: 4.5 } });
    m = step(p, m);
    m = step(p, m);
    expect(m.state).toBe('done');
    expect(m.at).toBeNull();
    expect(m.lines).toEqual(['Sum is 7.5']);
    expect(m.trace.map((r) => [r.kind, r.changed])).toEqual([['input', ['A', 'B']], ['assign', ['SUM']], ['output', []]]);
    expect(m.trace[1]!.vars).toEqual({ A: 3, B: 4.5, SUM: 7.5 });
    expect(m.order).toEqual(['A', 'B', 'SUM']);
  });

  it('works arithmetic as the papers do: precedence, MOD, powers, division', () => {
    const calc = (e: string) => {
      const c = chartOf([['s', 'terminal', 130, 40, 'START'], ['o', 'io', 130, 110, `PRINT ${e}`], ['e', 'terminal', 130, 180, 'STOP']], [['s', 'o'], ['o', 'e']]);
      return runWith(program(c), []).lines[0];
    };
    expect(calc('2 + 3 * 4')).toBe('14');
    expect(calc('(2 + 3) * 4')).toBe('20');
    expect(calc('2 ^ 3 ^ 2')).toBe('512');
    expect(calc('-2 ^ 2')).toBe('4');
    expect(calc('17 MOD 5')).toBe('2');
    expect(calc('17 DIV 5')).toBe('3');
    expect(calc('10 / 3')).toBe('3.3333');
    expect(calc('7 × 3 ÷ 2')).toBe('10.5');
    expect(show(0.1 + 0.2)).toBe('0.3');
  });

  it('stops with the reason: a variable with no value, division by zero, words in a sum', () => {
    const one = (text: string, input: (string | number)[] = []) => {
      const c = chartOf([['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 100, 'INPUT X'], ['p', 'process', 130, 170, text], ['e', 'terminal', 130, 240, 'STOP']], [['s', 'i'], ['i', 'p'], ['p', 'e']]);
      return runWith(program(c), input.length ? input : [0]);
    };
    expect(one('Y = Z + 1').says).toBe('At "Y = Z + 1": Z is used before it has a value. Give it one first: read it with INPUT, or set it, as in Z = 0.');
    expect(one('Y = 5 / X').says).toBe('At "Y = 5 / X": Division by zero: a number cannot be divided by 0.');
    expect(one('Y = X + 1', ['Ada']).says).toBe('At "Y = X + 1": A number and words cannot be added: Ada + 1.');
    expect(one('Y = X + 1', ['Ada']).state).toBe('error');
  });

  it('stops a loop that never ends after the step limit, and says why', () => {
    const forever = chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['a', 'process', 130, 110, 'N = 1'], ['p', 'io', 130, 180, 'PRINT N'], ['d', 'decision', 130, 270, 'N > 0?'], ['e', 'terminal', 300, 270, 'STOP'],
    ], [['s', 'a'], ['a', 'p'], ['p', 'd'], ['d', 'p', 'Yes'], ['d', 'e', 'No']]);
    const m = runWith(program(forever), []);
    expect(m.state).toBe('limit');
    expect(m.steps).toBe(stepLimit);
    expect(m.says).toMatch(/^Stopped after 2,000 steps: the loop never ends/);
    expect(hasLoop(program(forever))).toBe(true);
    expect(hasLoop(program(sum))).toBe(false);
  });

  it('marks a run by what it printed: labels in quotes do not count, unless the answer is a word', () => {
    const p = program(sum);
    expect(answersOf(runWith(p, [2, 3]))).toEqual([5]);
    expect(runTest(p, { input: [2, 3], prints: [5] })).toEqual({ pass: true });
    expect(runTest(p, { input: [2, 3], prints: [6] })).toEqual({ pass: false, says: 'it printed 5' });
    expect(runTest(p, { input: [2], prints: [2] })).toEqual({ pass: false, says: 'it asked for more input than the problem gives' });
    const graded = chartOf([['s', 'terminal', 130, 40, 'START'], ['o', 'io', 130, 110, 'PRINT "Grade:", "B", "A"'], ['e', 'terminal', 130, 180, 'STOP']], [['s', 'o'], ['o', 'e']]);
    expect(runTest(program(graded), { input: [], prints: ['A'] }, ['A', 'B'])).toEqual({ pass: false, says: 'it printed B, A' });
  });
});

describe('tracing', () => {
  const loop = chartOf([
    ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 105, 'INPUT N'], ['c', 'process', 130, 175, 'SUM = 0\nK = 1'], ['a', 'process', 130, 250, 'SUM = SUM + K\nK = K + 1'],
    ['d', 'decision', 130, 340, 'K <= N?'], ['o', 'io', 130, 430, 'PRINT SUM'], ['e', 'terminal', 130, 500, 'STOP'],
  ], [['s', 'i'], ['i', 'c'], ['c', 'a'], ['a', 'd'], ['d', 'a', 'Yes'], ['d', 'o', 'No'], ['o', 'e']]);

  it('makes the table a learner fills: a row for each change and each output, a cell for each value changed', () => {
    const t = traceTable(program(loop), [3]);
    expect(t.columns).toEqual(['N', 'SUM', 'K', 'Output']);
    expect(t.rows.map((r) => [r.text, r.cells.map((c) => `${c.col}=${c.want}`).join(' ')])).toEqual([
      ['INPUT N', 'N=3'],
      ['SUM = 0; K = 1', 'SUM=0 K=1'],
      ['SUM = SUM + K; K = K + 1', 'SUM=1 K=2'],
      ['SUM = SUM + K; K = K + 1', 'SUM=3 K=3'],
      ['SUM = SUM + K; K = K + 1', 'SUM=6 K=4'],
      ['PRINT SUM', 'Output=6'],
    ]);
  });

  it('marks it row by row; a single wrong cell makes its row wrong', () => {
    const t = traceTable(program(loop), [3]);
    const right = [['3'], ['0', '1'], ['1', '2'], ['3', '3'], ['6', '4'], ['6']];
    expect(markTrace(t, right).right).toBe(true);
    const slip = right.map((r) => [...r]);
    slip[3]![1] = '4';
    const m = markTrace(t, slip);
    expect(m.right).toBe(false);
    expect(m.rows.map((r) => r.right)).toEqual([true, true, true, false, true, true]);
    expect(m.rows[3]!.cells).toEqual([true, false]);
    expect(markTrace(t, []).right).toBe(false);
  });

  it('reads a written value fairly: 3.50 is 3.5, words without capitals or quotes, but never a blank', () => {
    expect(cellRight('3.50', 3.5)).toBe(true);
    expect(cellRight(' 6 ', 6)).toBe(true);
    expect(cellRight('', 0)).toBe(false);
    expect(cellRight('six', 6)).toBe(false);
    expect(cellRight('"pass"', 'PASS')).toBe(true);
    expect(cellRight('Sum is  7.50', 'Sum is 7.5')).toBe(true);
    expect(cellRight('Sum is 8', 'Sum is 7.5')).toBe(false);
  });
});
