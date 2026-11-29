// Copied from web/src/complabs/flowcharts/tasks.ts; keep the two in step.
// The flowchart lab's work: the moves taught one at a time, the problems
// to build a flowchart for, the flowcharts to trace, and the mastery
// check drawn from pools of unseen ones. No React.
//
// A built flowchart is marked by what it does: it is run on each test's
// input and what it prints is compared (flow.ts `runTest`), so any correct
// chart passes, whatever its layout or variable names. Its shape is
// checked where the problem asks for one (a loop, a decision), so the sum
// of 1 to N worked out by the formula N(N + 1)/2 does not pass for a loop.
// Every task's own solution is proved against its tests in tasks.test.ts.

import { shuffled } from '../random';
import type { Cond, LabTask } from '../task';
import { compile, countOf, hasLoop, runTest, show, traceTable, blankAnswers, markTrace, type Branch, type Chart, type FlowTest, type Kind, type Sym, type TraceTable, type Value } from './flow';

// ------------------------------------------------------------ chart helper

type Place = [id: string, kind: Kind, x: number, y: number, text: string];
type Join = [from: string, to: string, branch?: Branch];

// A chart from a list of symbols and lines, for the charts the lab gives.
// Given ids start with a letter other than n and l, so a symbol the
// learner adds (n1, n2 …) never takes one.
export function chartOf(places: readonly Place[], joins: readonly Join[] = []): Chart {
  const symbols: Sym[] = places.map(([id, kind, x, y, text]) => ({ id, kind, x, y, text }));
  const lines = joins.map(([from, to, branch], i) => (branch ? { id: `g${i}`, from, to, branch } : { id: `g${i}`, from, to }));
  return { symbols, lines, seq: 1 };
}

// Start at the top and Stop at the foot of the canvas, not joined: where
// a whole problem begins.
const ends = (stopY = 420): Chart => chartOf([['s', 'terminal', 130, 40, 'START'], ['e', 'terminal', 130, stopY, 'STOP']]);

// ------------------------------------------------------------ build tasks

export type Shape = 'loop' | 'decision' | 'connector';

export interface BuildTask {
  id: string;
  title: string;
  ask: string;
  start: () => Chart;
  tests: readonly FlowTest[];
  // Words that are answers when printed (a grade), not labels.
  words?: readonly string[];
  shape?: readonly Shape[];
  // Extra conditions on the chart, for the moves (a terminator says START).
  extra?: readonly Cond<Chart>[];
  how: readonly string[];
  // A chart that passes, proved in the tests.
  solution: Chart;
}

const list = (vs: readonly Value[]) => {
  const all = vs.map(show);
  if (all.length <= 4) return all.length === 1 ? all[0]! : `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]!}`;
  return `${all.slice(0, 3).join(', ')} … ${all[all.length - 1]!}`;
};
export const testSays = (t: FlowTest) => `${t.input.length > 0 ? `Given ${list(t.input)}, it` : 'It'} prints ${list(t.prints)}`;

const shapeSays: Record<Shape, string> = {
  loop: 'It repeats with a loop: a line goes back to an earlier step',
  decision: 'It decides with a decision symbol',
  connector: 'Its flow is carried on by a pair of connectors with the same label',
};

export const completeSays = 'The flowchart is complete: one Start, every path reaching Stop, each statement in the right symbol';

// A build task as a task at the canvas: the chart must compile, pass every
// test and have the shape asked for.
export function asTask(b: BuildTask): LabTask<Chart> {
  const run = (c: Chart) => compile(c);
  const conditions: Cond<Chart>[] = [
    ...(b.extra ?? []),
    { says: completeSays, met: (c) => run(c).ok },
    ...b.tests.map((t) => ({ says: testSays(t), met: (c: Chart) => { const r = run(c); return r.ok && runTest(r.program, t, b.words).pass; } })),
    ...(b.shape ?? []).map((s) => ({
      says: shapeSays[s],
      met: (c: Chart) => {
        const r = run(c);
        if (!r.ok) return false;
        return s === 'loop' ? hasLoop(r.program) : s === 'decision' ? countOf(r.program, 'cond') > 0 : countOf(r.program, 'label') >= 2;
      },
    })),
  ];
  return { id: b.id, title: b.title, ask: b.ask, start: b.start, conditions, how: b.how };
}

const terminalSays = (word: string): Cond<Chart> => ({ says: `A terminator says ${word}`, met: (c) => c.symbols.some((s) => s.kind === 'terminal' && s.text.trim().toUpperCase() === word) });

// ---------------------------------------------------------------- the moves

export const moves: readonly BuildTask[] = [
  {
    id: 'ends', title: 'Start and Stop',
    ask: 'Every flowchart begins at Start and ends at Stop. Put a terminator with START in it at the top, one with STOP under it, and join Start to Stop with a flow line.',
    start: () => ({ symbols: [], lines: [], seq: 1 }),
    tests: [],
    extra: [terminalSays('START'), terminalSays('STOP')],
    how: [
      'Drag the Terminator from the palette onto the canvas, or tap it and then tap the canvas.',
      'With it chosen, type START in Statement.',
      'Place a second terminator lower down and type STOP in it.',
      'Choose Start, press Line from here, then choose Stop.',
    ],
    solution: chartOf([['s', 'terminal', 130, 40, 'START'], ['e', 'terminal', 130, 140, 'STOP']], [['s', 'e']]),
  },
  {
    id: 'io', title: 'Input and output',
    ask: 'Input takes data in; output gives a result out. Both go in the parallelogram. Read two numbers A and B, then print them.',
    start: () => ends(330),
    tests: [{ input: [3, 8], prints: [3, 8] }, { input: [10, 2], prints: [10, 2] }],
    how: [
      'Place an Input/output symbol under Start and type INPUT A, B.',
      'Place another under it and type PRINT A, B.',
      'Join Start to the input, the input to the output, and the output to Stop.',
    ],
    solution: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 120, 'INPUT A, B'], ['o', 'io', 130, 200, 'PRINT A, B'], ['e', 'terminal', 130, 330, 'STOP'],
    ], [['s', 'i'], ['i', 'o'], ['o', 'e']]),
  },
  {
    id: 'process', title: 'A process',
    ask: 'A process works something out and keeps it in a variable. Between the input and the output, add a process that works out SUM = A + B, and join it in.',
    start: () => chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 110, 'INPUT A, B'], ['o', 'io', 130, 280, 'PRINT SUM'], ['e', 'terminal', 130, 360, 'STOP'],
    ], [['s', 'i'], ['o', 'e']]),
    tests: [{ input: [3, 4], prints: [7] }, { input: [10, 25], prints: [35] }],
    how: [
      'Place a Process symbol (the rectangle) between INPUT A, B and PRINT SUM.',
      'Type SUM = A + B in it: the variable on the left takes the value worked out on the right.',
      'Join INPUT A, B to it, and it to PRINT SUM.',
    ],
    solution: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 110, 'INPUT A, B'], ['p', 'process', 130, 195, 'SUM = A + B'], ['o', 'io', 130, 280, 'PRINT SUM'], ['e', 'terminal', 130, 360, 'STOP'],
    ], [['s', 'i'], ['i', 'p'], ['p', 'o'], ['o', 'e']]),
  },
  {
    id: 'symbol', title: 'The right symbol',
    ask: 'An examiner marks a symbol used for the wrong job as wrong. This flowchart reads L and B in a rectangle. Put the input in the right symbol instead.',
    start: () => chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['w', 'process', 130, 115, 'INPUT L, B'], ['p', 'process', 130, 195, 'AREA = L * B'], ['o', 'io', 130, 275, 'PRINT AREA'], ['e', 'terminal', 130, 355, 'STOP'],
    ], [['s', 'w'], ['w', 'p'], ['p', 'o'], ['o', 'e']]),
    tests: [{ input: [4, 5], prints: [20] }, { input: [7, 3], prints: [21] }],
    how: [
      'Choose the rectangle with INPUT L, B in it and read why it is refused.',
      'Delete it, place an Input/output symbol where it was and type INPUT L, B.',
      'Join Start to it and it to AREA = L * B.',
    ],
    solution: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['w', 'io', 130, 115, 'INPUT L, B'], ['p', 'process', 130, 195, 'AREA = L * B'], ['o', 'io', 130, 275, 'PRINT AREA'], ['e', 'terminal', 130, 355, 'STOP'],
    ], [['s', 'w'], ['w', 'p'], ['p', 'o'], ['o', 'e']]),
  },
  {
    id: 'decision', title: 'A decision',
    ask: 'A decision asks a question with a Yes or No answer and has two lines out. Print the larger of A and B: join the decision’s Yes line to PRINT A and its No line to PRINT B, and both outputs to Stop.',
    start: () => chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 110, 'INPUT A, B'], ['d', 'decision', 130, 200, 'A > B?'],
      ['y', 'io', 130, 300, 'PRINT A'], ['n', 'io', 300, 300, 'PRINT B'], ['e', 'terminal', 130, 390, 'STOP'],
    ], [['s', 'i'], ['i', 'd']]),
    tests: [{ input: [9, 4], prints: [9] }, { input: [2, 7], prints: [7] }],
    shape: ['decision'],
    how: [
      'Choose the decision A > B? and press Yes line, then choose PRINT A: when A is bigger, A is printed.',
      'Choose the decision again, press No line, then choose PRINT B.',
      'Join PRINT A to Stop and PRINT B to Stop.',
    ],
    solution: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 110, 'INPUT A, B'], ['d', 'decision', 130, 200, 'A > B?'],
      ['y', 'io', 130, 300, 'PRINT A'], ['n', 'io', 300, 300, 'PRINT B'], ['e', 'terminal', 130, 390, 'STOP'],
    ], [['s', 'i'], ['i', 'd'], ['d', 'y', 'Yes'], ['d', 'n', 'No'], ['y', 'e'], ['n', 'e']]),
  },
  {
    id: 'loop', title: 'A loop',
    ask: 'A loop does steps again by a line back up to an earlier step, until a decision lets the flow out. Draw the decision’s Yes line back to PRINT COUNT, so the flowchart prints 1 to 5.',
    start: () => chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['c', 'process', 130, 110, 'COUNT = 1'], ['p', 'io', 130, 180, 'PRINT COUNT'], ['a', 'process', 130, 250, 'COUNT = COUNT + 1'],
      ['d', 'decision', 130, 340, 'COUNT <= 5?'], ['e', 'terminal', 130, 440, 'STOP'],
    ], [['s', 'c'], ['c', 'p'], ['p', 'a'], ['a', 'd'], ['d', 'e', 'No']]),
    tests: [{ input: [], prints: [1, 2, 3, 4, 5] }],
    shape: ['loop'],
    how: [
      'Choose the decision COUNT <= 5? and press Yes line.',
      'Choose PRINT COUNT: while COUNT is 5 or less the flow goes back up and prints again.',
      'Run it a step at a time and watch COUNT change in the trace table.',
    ],
    solution: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['c', 'process', 130, 110, 'COUNT = 1'], ['p', 'io', 130, 180, 'PRINT COUNT'], ['a', 'process', 130, 250, 'COUNT = COUNT + 1'],
      ['d', 'decision', 130, 340, 'COUNT <= 5?'], ['e', 'terminal', 130, 440, 'STOP'],
    ], [['s', 'c'], ['c', 'p'], ['p', 'a'], ['a', 'd'], ['d', 'e', 'No'], ['d', 'p', 'Yes']]),
  },
  {
    id: 'connector', title: 'Connectors',
    ask: 'When a flowchart runs out of room, a connector (a small circle with a label) carries the flow to another place. Join DOUBLE = N * 2 to PRINT DOUBLE through two connectors labelled 1.',
    start: () => chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 110, 'INPUT N'], ['p', 'process', 130, 180, 'DOUBLE = N * 2'],
      ['o', 'io', 300, 180, 'PRINT DOUBLE'], ['e', 'terminal', 300, 260, 'STOP'],
    ], [['s', 'i'], ['i', 'p'], ['o', 'e']]),
    tests: [{ input: [6], prints: [12] }, { input: [15], prints: [30] }],
    shape: ['connector'],
    how: [
      'Place a Connector under DOUBLE = N * 2, type 1 in it, and join the process to it.',
      'Place a second Connector above PRINT DOUBLE, type 1 in it, and join it to PRINT DOUBLE.',
      'The flow reaching the first connector 1 carries on from the second.',
    ],
    solution: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 110, 'INPUT N'], ['p', 'process', 130, 180, 'DOUBLE = N * 2'], ['c1', 'connector', 130, 250, '1'],
      ['c2', 'connector', 300, 110, '1'], ['o', 'io', 300, 180, 'PRINT DOUBLE'], ['e', 'terminal', 300, 260, 'STOP'],
    ], [['s', 'i'], ['i', 'p'], ['p', 'c1'], ['c2', 'o'], ['o', 'e']]),
  },
];

// ------------------------------------------------------------- the problems

const gradeWords = ['A', 'B', 'C', 'D', 'F'];
const bands = 'A for 70 and above, B for 60 to 69, C for 50 to 59, D for 40 to 49, F below 40';
const table = (n: number) => Array.from({ length: 12 }, (_, i) => [n, i + 1, n * (i + 1)]).flat();

export const practice: readonly BuildTask[] = [
  {
    id: 'average', title: 'Sum and average',
    ask: 'Read three numbers. Print their sum and their average.',
    start: () => ends(),
    tests: [{ input: [4, 6, 8], prints: [18, 6] }, { input: [1, 2, 2], prints: [5, 5 / 3] }],
    how: ['INPUT A, B, C', 'SUM = A + B + C, then AVERAGE = SUM / 3 (a process each, or both in one, one to a line)', 'PRINT SUM, AVERAGE', 'Join them in order from Start to Stop.'],
    solution: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 110, 'INPUT A, B, C'], ['p', 'process', 130, 190, 'SUM = A + B + C\nAVERAGE = SUM / 3'],
      ['o', 'io', 130, 270, 'PRINT SUM, AVERAGE'], ['e', 'terminal', 130, 420, 'STOP'],
    ], [['s', 'i'], ['i', 'p'], ['p', 'o'], ['o', 'e']]),
  },
  {
    id: 'larger', title: 'The larger of two',
    ask: 'Read two numbers and print the larger of them (either, when they are equal).',
    start: () => ends(),
    tests: [{ input: [12, 7], prints: [12] }, { input: [3, 15], prints: [15] }, { input: [5, 5], prints: [5] }],
    shape: ['decision'],
    how: ['INPUT A, B', 'A decision: A > B?', 'Yes: PRINT A. No: PRINT B.', 'Both outputs join Stop.'],
    solution: moves[4]!.solution,
  },
  {
    id: 'grade', title: 'Grading a score',
    ask: `Read a score and print its grade: ${bands}.`,
    start: () => ends(560),
    tests: [70, 69, 60, 55, 40, 39, 100].map((s) => ({ input: [s], prints: [s >= 70 ? 'A' : s >= 60 ? 'B' : s >= 50 ? 'C' : s >= 40 ? 'D' : 'F'] })),
    words: gradeWords,
    shape: ['decision'],
    how: [
      'INPUT SCORE',
      'A chain of decisions, highest band first: SCORE >= 70? Yes prints "A"; No goes on to SCORE >= 60?, and so on.',
      'The last No (below 40) prints "F".',
      'Every output joins Stop: a grade is printed once only.',
    ],
    solution: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 105, 'INPUT SCORE'],
      ['d1', 'decision', 130, 190, 'SCORE >= 70?'], ['d2', 'decision', 130, 290, 'SCORE >= 60?'], ['d3', 'decision', 130, 390, 'SCORE >= 50?'], ['d4', 'decision', 130, 490, 'SCORE >= 40?'],
      ['a', 'io', 300, 190, 'PRINT "A"'], ['b', 'io', 300, 290, 'PRINT "B"'], ['c', 'io', 300, 390, 'PRINT "C"'], ['dd', 'io', 300, 490, 'PRINT "D"'], ['f', 'io', 130, 580, 'PRINT "F"'],
      ['e', 'terminal', 300, 580, 'STOP'],
    ], [
      ['s', 'i'], ['i', 'd1'], ['d1', 'a', 'Yes'], ['d1', 'd2', 'No'], ['d2', 'b', 'Yes'], ['d2', 'd3', 'No'], ['d3', 'c', 'Yes'], ['d3', 'd4', 'No'], ['d4', 'dd', 'Yes'], ['d4', 'f', 'No'],
      ['a', 'e'], ['b', 'e'], ['c', 'e'], ['dd', 'e'], ['f', 'e'],
    ]),
  },
  {
    id: 'count', title: 'A counting loop',
    ask: 'Read a number N. Print the numbers from 1 to N, one at a time, using a loop.',
    start: () => ends(),
    tests: [{ input: [5], prints: [1, 2, 3, 4, 5] }, { input: [1], prints: [1] }, { input: [8], prints: [1, 2, 3, 4, 5, 6, 7, 8] }],
    shape: ['loop'],
    how: ['INPUT N, then COUNT = 1', 'PRINT COUNT, then COUNT = COUNT + 1', 'A decision COUNT <= N?: Yes goes back up to PRINT COUNT, No goes to Stop.'],
    solution: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 105, 'INPUT N'], ['c', 'process', 130, 170, 'COUNT = 1'], ['p', 'io', 130, 235, 'PRINT COUNT'],
      ['a', 'process', 130, 300, 'COUNT = COUNT + 1'], ['d', 'decision', 130, 385, 'COUNT <= N?'], ['e', 'terminal', 130, 470, 'STOP'],
    ], [['s', 'i'], ['i', 'c'], ['c', 'p'], ['p', 'a'], ['a', 'd'], ['d', 'p', 'Yes'], ['d', 'e', 'No']]),
  },
  {
    id: 'sum-n', title: 'Sum of 1 to N',
    ask: 'Read a number N. Add the whole numbers from 1 to N with a loop, and print the total.',
    start: () => ends(),
    tests: [{ input: [4], prints: [10] }, { input: [10], prints: [55] }, { input: [1], prints: [1] }],
    shape: ['loop'],
    how: ['INPUT N, then SUM = 0 and K = 1 (one process, one to a line)', 'SUM = SUM + K, then K = K + 1', 'K <= N?: Yes back to SUM = SUM + K; No on to PRINT SUM, then Stop.'],
    solution: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 105, 'INPUT N'], ['c', 'process', 130, 175, 'SUM = 0\nK = 1'], ['a', 'process', 130, 250, 'SUM = SUM + K\nK = K + 1'],
      ['d', 'decision', 130, 340, 'K <= N?'], ['o', 'io', 130, 430, 'PRINT SUM'], ['e', 'terminal', 130, 500, 'STOP'],
    ], [['s', 'i'], ['i', 'c'], ['c', 'a'], ['a', 'd'], ['d', 'a', 'Yes'], ['d', 'o', 'No'], ['o', 'e']]),
  },
  {
    id: 'table', title: 'A times table',
    ask: 'Read a number N and print its times table from N × 1 to N × 12, each line as N, the number it is multiplied by, and the answer (7 x 3 = 21).',
    start: () => ends(),
    tests: [{ input: [7], prints: table(7) }, { input: [3], prints: table(3) }],
    shape: ['loop'],
    how: ['INPUT N, then I = 1', 'PRINT N, "x", I, "=", N * I (the words in quotes are printed as they are)', 'I = I + 1, then I <= 12?: Yes back to the PRINT, No to Stop.'],
    solution: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 105, 'INPUT N'], ['c', 'process', 130, 170, 'I = 1'], ['p', 'io', 130, 235, 'PRINT N, "x", I, "=", N * I'],
      ['a', 'process', 130, 300, 'I = I + 1'], ['d', 'decision', 130, 385, 'I <= 12?'], ['e', 'terminal', 130, 470, 'STOP'],
    ], [['s', 'i'], ['i', 'c'], ['c', 'p'], ['p', 'a'], ['a', 'd'], ['d', 'p', 'Yes'], ['d', 'e', 'No']]),
  },
];

// Unseen problems for the mastery check: one that decides, one that loops.
export const deciding: readonly BuildTask[] = [
  {
    id: 'm-even', title: 'Even or odd',
    ask: 'Read a whole number. Print EVEN if it is even and ODD if it is odd.',
    start: () => ends(), words: ['EVEN', 'ODD'], shape: ['decision'],
    tests: [{ input: [4], prints: ['EVEN'] }, { input: [7], prints: ['ODD'] }, { input: [0], prints: ['EVEN'] }, { input: [13], prints: ['ODD'] }],
    how: [],
    solution: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 105, 'INPUT N'], ['d', 'decision', 130, 195, 'N MOD 2 = 0?'],
      ['y', 'io', 130, 290, 'PRINT "EVEN"'], ['n', 'io', 300, 290, 'PRINT "ODD"'], ['e', 'terminal', 130, 380, 'STOP'],
    ], [['s', 'i'], ['i', 'd'], ['d', 'y', 'Yes'], ['d', 'n', 'No'], ['y', 'e'], ['n', 'e']]),
  },
  {
    id: 'm-largest', title: 'The largest of three',
    ask: 'Read three numbers and print the largest of them.',
    start: () => ends(), shape: ['decision'],
    tests: [{ input: [3, 9, 5], prints: [9] }, { input: [8, 2, 6], prints: [8] }, { input: [1, 4, 7], prints: [7] }, { input: [5, 5, 2], prints: [5] }],
    how: [],
    solution: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 105, 'INPUT A, B, C'], ['m', 'process', 130, 170, 'BIG = A'],
      ['d1', 'decision', 130, 250, 'B > BIG?'], ['p1', 'process', 300, 250, 'BIG = B'], ['d2', 'decision', 130, 350, 'C > BIG?'], ['p2', 'process', 300, 350, 'BIG = C'],
      ['o', 'io', 130, 440, 'PRINT BIG'], ['e', 'terminal', 130, 510, 'STOP'],
    ], [['s', 'i'], ['i', 'm'], ['m', 'd1'], ['d1', 'p1', 'Yes'], ['d1', 'd2', 'No'], ['p1', 'd2'], ['d2', 'p2', 'Yes'], ['d2', 'o', 'No'], ['p2', 'o'], ['o', 'e']]),
  },
  {
    id: 'm-pass', title: 'Pass or fail',
    ask: 'Read a mark. Print PASS if it is 50 or more, and FAIL if it is less.',
    start: () => ends(), words: ['PASS', 'FAIL'], shape: ['decision'],
    tests: [{ input: [50], prints: ['PASS'] }, { input: [49], prints: ['FAIL'] }, { input: [86], prints: ['PASS'] }, { input: [0], prints: ['FAIL'] }],
    how: [],
    solution: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 105, 'INPUT MARK'], ['d', 'decision', 130, 195, 'MARK >= 50?'],
      ['y', 'io', 130, 290, 'PRINT "PASS"'], ['n', 'io', 300, 290, 'PRINT "FAIL"'], ['e', 'terminal', 130, 380, 'STOP'],
    ], [['s', 'i'], ['i', 'd'], ['d', 'y', 'Yes'], ['d', 'n', 'No'], ['y', 'e'], ['n', 'e']]),
  },
];

export const looping: readonly BuildTask[] = [
  {
    id: 'm-factorial', title: 'A factorial',
    ask: 'Read a whole number N (1 or more) and print N! = 1 × 2 × … × N, worked out with a loop.',
    start: () => ends(), shape: ['loop'],
    tests: [{ input: [5], prints: [120] }, { input: [1], prints: [1] }, { input: [6], prints: [720] }],
    how: [],
    solution: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 105, 'INPUT N'], ['c', 'process', 130, 175, 'F = 1\nK = 1'], ['a', 'process', 130, 250, 'F = F * K\nK = K + 1'],
      ['d', 'decision', 130, 340, 'K <= N?'], ['o', 'io', 130, 430, 'PRINT F'], ['e', 'terminal', 130, 500, 'STOP'],
    ], [['s', 'i'], ['i', 'c'], ['c', 'a'], ['a', 'd'], ['d', 'a', 'Yes'], ['d', 'o', 'No'], ['o', 'e']]),
  },
  {
    id: 'm-squares', title: 'A sum of squares',
    ask: 'Read a whole number N and print 1² + 2² + … + N², worked out with a loop.',
    start: () => ends(), shape: ['loop'],
    tests: [{ input: [3], prints: [14] }, { input: [4], prints: [30] }, { input: [1], prints: [1] }],
    how: [],
    solution: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 105, 'INPUT N'], ['c', 'process', 130, 175, 'S = 0\nK = 1'], ['a', 'process', 130, 250, 'S = S + K * K\nK = K + 1'],
      ['d', 'decision', 130, 340, 'K <= N?'], ['o', 'io', 130, 430, 'PRINT S'], ['e', 'terminal', 130, 500, 'STOP'],
    ], [['s', 'i'], ['i', 'c'], ['c', 'a'], ['a', 'd'], ['d', 'a', 'Yes'], ['d', 'o', 'No'], ['o', 'e']]),
  },
  {
    id: 'm-mean', title: 'The average of N numbers',
    ask: 'Read how many numbers there are, N. Then read the N numbers one at a time, in a loop, and print their average.',
    start: () => ends(), shape: ['loop'],
    tests: [{ input: [4, 2, 4, 6, 8], prints: [5] }, { input: [3, 10, 20, 60], prints: [30] }, { input: [1, 7], prints: [7] }],
    how: [],
    solution: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 105, 'INPUT N'], ['c', 'process', 130, 175, 'SUM = 0\nK = 1'], ['x', 'io', 130, 245, 'INPUT X'],
      ['a', 'process', 130, 315, 'SUM = SUM + X\nK = K + 1'], ['d', 'decision', 130, 405, 'K <= N?'], ['o', 'io', 130, 490, 'PRINT SUM / N'], ['e', 'terminal', 130, 560, 'STOP'],
    ], [['s', 'i'], ['i', 'c'], ['c', 'x'], ['x', 'a'], ['a', 'd'], ['d', 'x', 'Yes'], ['d', 'o', 'No'], ['o', 'e']]),
  },
  {
    id: 'm-evens', title: 'The even numbers',
    ask: 'Read a whole number N (2 or more) and print the even numbers from 2 up to N, using a loop.',
    start: () => ends(), shape: ['loop'],
    tests: [{ input: [8], prints: [2, 4, 6, 8] }, { input: [7], prints: [2, 4, 6] }, { input: [2], prints: [2] }],
    how: [],
    solution: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 105, 'INPUT N'], ['c', 'process', 130, 170, 'E = 2'], ['p', 'io', 130, 235, 'PRINT E'],
      ['a', 'process', 130, 300, 'E = E + 2'], ['d', 'decision', 130, 385, 'E <= N?'], ['e', 'terminal', 130, 470, 'STOP'],
    ], [['s', 'i'], ['i', 'c'], ['c', 'p'], ['p', 'a'], ['a', 'd'], ['d', 'p', 'Yes'], ['d', 'e', 'No']]),
  },
];

// -------------------------------------------------------------- tracing

export interface TraceTask {
  id: string;
  title: string;
  chart: Chart;
  input: readonly Value[];
}

export function tableOf(t: TraceTask): TraceTable {
  const c = compile(t.chart);
  if (!c.ok) throw new Error(`trace ${t.id} does not compile: ${c.problems.map((p) => p.says).join('; ')}`);
  return traceTable(c.program, t.input);
}

export const traceAsk = (t: TraceTask) =>
  t.input.length > 0 ? `Trace this flowchart with input ${list(t.input)}. Write each value as it changes, and what is printed.` : 'Trace this flowchart. Write each value as it changes, and what is printed.';

export const tracePractice: readonly TraceTask[] = [
  {
    id: 't-sum', title: 'A running total', input: [4],
    chart: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 105, 'INPUT N'], ['c', 'process', 130, 175, 'SUM = 0\nK = 1'], ['a', 'process', 130, 250, 'SUM = SUM + K'],
      ['b', 'process', 130, 315, 'K = K + 1'], ['d', 'decision', 130, 400, 'K <= N?'], ['o', 'io', 130, 490, 'PRINT SUM'], ['e', 'terminal', 130, 560, 'STOP'],
    ], [['s', 'i'], ['i', 'c'], ['c', 'a'], ['a', 'b'], ['b', 'd'], ['d', 'a', 'Yes'], ['d', 'o', 'No'], ['o', 'e']]),
  },
  {
    id: 't-swap', title: 'A swap', input: [3, 8],
    chart: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 105, 'INPUT A, B'], ['d', 'decision', 130, 195, 'A < B?'],
      ['w', 'process', 300, 195, 'T = A\nA = B\nB = T'], ['o', 'io', 130, 300, 'PRINT A, B'], ['e', 'terminal', 130, 370, 'STOP'],
    ], [['s', 'i'], ['i', 'd'], ['d', 'w', 'Yes'], ['d', 'o', 'No'], ['w', 'o'], ['o', 'e']]),
  },
  {
    id: 't-down', title: 'Counting down', input: [7],
    chart: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 105, 'INPUT N'], ['d', 'decision', 130, 195, 'N > 0?'],
      ['p', 'io', 130, 290, 'PRINT N'], ['a', 'process', 130, 360, 'N = N - 2'], ['e', 'terminal', 300, 290, 'STOP'],
    ], [['s', 'i'], ['i', 'd'], ['d', 'p', 'Yes'], ['d', 'e', 'No'], ['p', 'a'], ['a', 'd']]),
  },
  {
    id: 't-product', title: 'A product', input: [],
    chart: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['c', 'process', 130, 110, 'P = 1\nI = 1'], ['a', 'process', 130, 190, 'P = P * I\nI = I + 1'],
      ['d', 'decision', 130, 280, 'I > 4?'], ['o', 'io', 130, 370, 'PRINT P'], ['e', 'terminal', 130, 440, 'STOP'],
    ], [['s', 'c'], ['c', 'a'], ['a', 'd'], ['d', 'o', 'Yes'], ['d', 'a', 'No'], ['o', 'e']]),
  },
];

export const traceUnseen: readonly TraceTask[] = [
  {
    id: 'u-digits', title: 'Digits', input: [4072],
    chart: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 105, 'INPUT N'], ['c', 'process', 130, 170, 'S = 0'], ['a', 'process', 130, 250, 'D = N MOD 10\nS = S + D\nN = (N - D) / 10'],
      ['d', 'decision', 130, 350, 'N > 0?'], ['o', 'io', 130, 440, 'PRINT S'], ['e', 'terminal', 130, 510, 'STOP'],
    ], [['s', 'i'], ['i', 'c'], ['c', 'a'], ['a', 'd'], ['d', 'a', 'Yes'], ['d', 'o', 'No'], ['o', 'e']]),
  },
  {
    id: 'u-fib', title: 'A sequence', input: [],
    chart: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['c', 'process', 130, 115, 'A = 0\nB = 1\nCOUNT = 1'], ['p', 'io', 130, 195, 'PRINT A'],
      ['a', 'process', 130, 280, 'C = A + B\nA = B\nB = C\nCOUNT = COUNT + 1'], ['d', 'decision', 130, 385, 'COUNT <= 5?'], ['e', 'terminal', 130, 470, 'STOP'],
    ], [['s', 'c'], ['c', 'p'], ['p', 'a'], ['a', 'd'], ['d', 'p', 'Yes'], ['d', 'e', 'No']]),
  },
  {
    id: 'u-max', title: 'The highest mark', input: [4, 56, 81, 47, 73],
    chart: chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 105, 'INPUT N'], ['c', 'process', 130, 170, 'HIGH = 0\nK = 0'], ['x', 'io', 130, 245, 'INPUT M'],
      ['k', 'process', 130, 310, 'K = K + 1'], ['d1', 'decision', 130, 395, 'M > HIGH?'], ['h', 'process', 300, 395, 'HIGH = M'],
      ['d2', 'decision', 130, 495, 'K < N?'], ['o', 'io', 130, 580, 'PRINT HIGH'], ['e', 'terminal', 130, 650, 'STOP'],
    ], [['s', 'i'], ['i', 'c'], ['c', 'x'], ['x', 'k'], ['k', 'd1'], ['d1', 'h', 'Yes'], ['d1', 'd2', 'No'], ['h', 'd2'], ['d2', 'x', 'Yes'], ['d2', 'o', 'No'], ['o', 'e']]),
  },
];

// ------------------------------------------------------------ the check

// What the learner is working on in a part of the check: a chart being
// built, or a trace table being filled.
export type Work = { kind: 'build'; chart: Chart } | { kind: 'trace'; trace: TraceTask; table: TraceTable; answers: readonly (readonly string[])[] };

export function buildPart(b: BuildTask): LabTask<Work> {
  const t = asTask(b);
  return {
    ...t,
    start: () => ({ kind: 'build', chart: b.start() }),
    conditions: t.conditions.map((c) => ({ says: c.says, met: (w: Work) => w.kind === 'build' && c.met(w.chart) })),
  };
}

// A trace as a part of the check: each row is a condition, so "Not yet"
// names the rows that were wrong and what they should have held.
export function tracePart(tr: TraceTask): LabTask<Work> {
  const table = tableOf(tr);
  return {
    id: tr.id, title: tr.title, ask: traceAsk(tr), how: [],
    start: () => ({ kind: 'trace', trace: tr, table, answers: blankAnswers(table) }),
    conditions: table.rows.map((row, r) => ({
      says: `Row ${r + 1}, ${row.text}: ${row.cells.map((c) => `${c.col === 'Output' ? 'the output is' : `${c.col} is`} ${typeof c.want === 'number' ? show(c.want) : c.want}`).join(', ')}`,
      met: (w: Work) => w.kind === 'trace' && markTrace(table, w.answers).rows[r]!.right,
    })),
  };
}

// The mastery check: an unseen problem that decides, one that loops, and
// an unseen trace, drawn afresh each time it is taken.
export function checkParts(seed: number): LabTask<Work>[] {
  return [
    buildPart(shuffled(deciding, seed)[0]!),
    buildPart(shuffled(looping, seed + 1)[0]!),
    tracePart(shuffled(traceUnseen, seed + 2)[0]!),
  ];
}
