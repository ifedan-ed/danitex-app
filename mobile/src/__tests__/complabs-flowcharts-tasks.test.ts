// Ported from web/src/complabs/flowcharts/tasks.test.ts (the same cases against the app's copy).
import { checkTask, missedOf } from '@/features/labs/computer/task';
import { join, removeLine, setText, type Chart } from '@/features/labs/computer/flowcharts/flow';
import { asTask, chartOf, checkParts, deciding, looping, moves, practice, tableOf, traceUnseen, tracePractice, tracePart, buildPart, type BuildTask, type Work } from '@/features/labs/computer/flowcharts/tasks';

const all: readonly BuildTask[] = [...moves, ...practice, ...deciding, ...looping];
const textOf = (c: Chart, id: string, text: string) => setText(c, id, text);
const task = (id: string) => asTask(all.find((b) => b.id === id)!);
const solution = (id: string) => all.find((b) => b.id === id)!.solution;

describe('every build task', () => {
  it.each(all.map((b) => [b.id, b] as const))('%s is not done at its start and is done by its solution', (_, b) => {
    const t = asTask(b);
    expect(checkTask(t, t.start()).done).toBe(false);
    expect(missedOf(t, b.solution)).toEqual([]);
  });

  it('has ids that are all different', () => {
    expect(new Set(all.map((b) => b.id)).size).toBe(all.length);
  });
});

describe('near misses do not pass', () => {
  it('an average divided by the wrong count', () => {
    const c = textOf(solution('average'), 'p', 'SUM = A + B + C\nAVERAGE = SUM / 2');
    expect(missedOf(task('average'), c)).toEqual(['Given 4, 6 and 8, it prints 18 and 6', 'Given 1, 2 and 2, it prints 5 and 1.6667']);
  });

  it('the larger of two with the branches the wrong way round', () => {
    let c = removeLine(removeLine(solution('larger'), 'g2'), 'g3');
    c = join(join(c, 'd', 'n', 'Yes') as Chart, 'd', 'y', 'No') as Chart;
    expect(missedOf(task('larger'), c)).toEqual(['Given 12 and 7, it prints 12', 'Given 3 and 15, it prints 15']);
  });

  it('grading with > where ≥ is wanted fails at the boundaries', () => {
    const c = textOf(textOf(solution('grade'), 'd1', 'SCORE > 70?'), 'd4', 'SCORE > 40?');
    expect(missedOf(task('grade'), c)).toEqual(['Given 70, it prints A', 'Given 40, it prints D']);
  });

  it('grading that falls through and prints two grades fails', () => {
    // "A" joined on to the next decision instead of Stop: 70 prints A and then B.
    let c = removeLine(solution('grade'), 'g10');
    c = join(c, 'a', 'd2') as Chart;
    expect(missedOf(task('grade'), c)).toContain('Given 70, it prints A');
  });

  it('a counting loop that starts at 0', () => {
    const c = textOf(solution('count'), 'c', 'COUNT = 0');
    expect(missedOf(task('count'), c)).toEqual(['Given 5, it prints 1, 2, 3 … 5', 'Given 1, it prints 1', 'Given 8, it prints 1, 2, 3 … 8']);
  });

  it('the sum of 1 to N by the formula, with no loop', () => {
    const c = chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['i', 'io', 130, 105, 'INPUT N'], ['p', 'process', 130, 175, 'SUM = N * (N + 1) / 2'], ['o', 'io', 130, 245, 'PRINT SUM'], ['e', 'terminal', 130, 315, 'STOP'],
    ], [['s', 'i'], ['i', 'p'], ['p', 'o'], ['o', 'e']]);
    expect(missedOf(task('sum-n'), c)).toEqual(['It repeats with a loop: a line goes back to an earlier step']);
  });

  it('a times table that prints only the answers', () => {
    const c = textOf(solution('table'), 'p', 'PRINT N * I');
    expect(missedOf(task('table'), c)).toHaveLength(2);
  });

  it('an input in a rectangle, however right its result', () => {
    const c = chartOf([
      ['s', 'terminal', 130, 40, 'START'], ['w', 'process', 130, 115, 'INPUT L, B'], ['p', 'process', 130, 195, 'AREA = L * B'], ['o', 'io', 130, 275, 'PRINT AREA'], ['e', 'terminal', 130, 355, 'STOP'],
    ], [['s', 'w'], ['w', 'p'], ['p', 'o'], ['o', 'e']]);
    expect(checkTask(task('symbol'), c).done).toBe(false);
  });

  it('a chart that sets the numbers instead of reading them', () => {
    const c = textOf(textOf(solution('io'), 'i', 'INPUT A'), 'o', 'PRINT 3, 8');
    expect(missedOf(task('io'), c)).toEqual(['Given 10 and 2, it prints 10 and 2']);
  });

  it('a factorial loop that stops one short', () => {
    const c = textOf(solution('m-factorial'), 'd', 'K < N?');
    expect(missedOf(task('m-factorial'), c)).toEqual(['Given 5, it prints 120', 'Given 6, it prints 720']);
  });
});

describe('the traces', () => {
  it('each has a table of a sensible size with every value worked out', () => {
    for (const t of [...tracePractice, ...traceUnseen]) {
      const table = tableOf(t);
      expect(table.rows.length).toBeGreaterThan(2);
      expect(table.rows.length).toBeLessThanOrEqual(16);
      expect(table.rows.some((r) => r.cells[0]!.col === 'Output')).toBe(true);
    }
    expect(tableOf(traceUnseen[0]!).rows.at(-1)!.cells[0]!.want).toBe('13');
    expect(tableOf(tracePractice[1]!).rows.map((r) => r.text)).toEqual(['INPUT A, B', 'T = A; A = B; B = T', 'PRINT A, B']);
  });

  it('as a part of the check: marked by rows, each wrong row named with what it should hold', () => {
    const part = tracePart(traceUnseen[0]!);
    const start = part.start() as Extract<Work, { kind: 'trace' }>;
    const right = start.table.rows.map((r) => r.cells.map((c) => String(c.want)));
    expect(missedOf(part, { ...start, answers: right })).toEqual([]);
    const slip = right.map((r) => [...r]);
    slip[2]![1] = '9';
    expect(missedOf(part, { ...start, answers: slip })).toEqual(['Row 3, D = N MOD 10; S = S + D; N = (N - D) / 10: D is 2, S is 2, N is 407']);
  });
});

describe('the mastery check', () => {
  it('is an unseen deciding problem, an unseen loop and an unseen trace, different on a retake', () => {
    const a = checkParts(1);
    expect(a.map((p) => p.id.slice(0, 2))).toEqual(['m-', 'm-', 'u-']);
    expect(deciding.map((b) => b.id)).toContain(a[0]!.id);
    expect(looping.map((b) => b.id)).toContain(a[1]!.id);
    const seen = new Set<string>();
    for (let s = 0; s < 30; s++) checkParts(s).forEach((p) => seen.add(p.id));
    expect(seen.size).toBe(deciding.length + looping.length + traceUnseen.length);
    // None of them is a practice task or a practice trace.
    for (const id of seen) expect([...moves, ...practice, ...tracePractice].map((x) => x.id)).not.toContain(id);
  });

  it('a build part is marked on the chart and is never met by a trace', () => {
    const part = buildPart(deciding[0]!);
    expect(missedOf(part, { kind: 'build', chart: deciding[0]!.solution })).toEqual([]);
    expect(checkTask(part, part.start()).done).toBe(false);
  });
});
