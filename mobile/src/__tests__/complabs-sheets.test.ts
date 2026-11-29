// Ported from web/src/complabs/sheets/sheets.test.ts (the same cases against the app's copy of the logic).
import { checkTask, type LabTask } from '@/features/labs/computer/task';
import { bookOf, cellsOf, fillDown, parseRange, rangeName, rangeOf, rawOf, seriesOf, setCell, setChart, setFormat, sheetOf, shown, sortRows, type Book, type Range } from '@/features/labs/computer/sheets/book';
import { scaleTo } from '@/features/labs/computer/sheets/ChartView';
import { guided, mastery, practice } from '@/features/labs/computer/sheets/tasks';

const ok = (r: Book | string): Book => { if (typeof r === 'string') throw new Error(r); return r; };
const R = (text: string) => parseRange(text) as Range;
const put = (b: Book, cells: Record<string, string | number>) => Object.entries(cells).reduce((x, [c, v]) => setCell(x, c, String(v)), b);
const down = (b: Book, range: string) => ok(fillDown(b, R(range)));
const val = (b: Book, cell: string) => shown(sheetOf(b).value(cell), b.formats[cell]);
const run = (b: Book, ...steps: ((x: Book) => Book)[]) => steps.reduce((x, f) => f(x), b);

describe('the worksheet', () => {
  const b = bookOf([['Name', 'Maths', 'English'], ['Ada', 72, 65], ['Bola', 58, 81], ['Chidi', 45, 39]]);

  it('names ranges as they are typed, either way round', () => {
    expect(R('a2:c4')).toEqual({ c1: 0, r1: 1, c2: 2, r2: 3 });
    expect(R('C4:A2')).toEqual(R('A2:C4'));
    expect(R('$B$2')).toEqual({ c1: 1, r1: 1, c2: 1, r2: 1 });
    expect(parseRange('A2:B3:C4')).toBeNull();
    expect(parseRange('hello')).toBeNull();
    expect(rangeName(R('B2:B2'))).toBe('B2');
    expect(rangeName(rangeOf('D5', 'A2') as Range)).toBe('A2:D5');
    expect(cellsOf(R('A1:B2'))).toEqual(['A1', 'B1', 'A2', 'B2']);
  });

  it('works a formula out, and again when a cell it uses changes', () => {
    const f = setCell(b, 'D2', '=B2+C2');
    expect(val(f, 'D2')).toBe('137');
    expect(val(setCell(f, 'B2', '80'), 'D2')).toBe('145');
    expect(val(setCell(b, 'D2', '=SUM(B2:C2)'), 'D2')).toBe('137');
    expect(val(setCell(b, 'B6', '=AVERAGE(B2:B4)'), 'B6')).toBe('58.33333333');
    expect(val(setCell(b, 'B6', '=MAX(B2:B4)'), 'B6')).toBe('72');
    expect(val(setCell(b, 'B6', '=MIN(B2:B4)'), 'B6')).toBe('45');
    expect(val(setCell(b, 'D2', '=IF(B2>=50,"Pass","Fail")'), 'D2')).toBe('Pass');
    expect(val(setCell(b, 'D4', '=IF(B4>=50,"Pass","Fail")'), 'D4')).toBe('Fail');
    expect(setCell(f, 'D2', '').cells.D2).toBeUndefined();
  });

  it('fills down with relative references moving and absolute ones staying', () => {
    const f = down(setCell(b, 'D2', '=SUM(B2:C2)'), 'D2:D4');
    expect([rawOf(f, 'D3'), rawOf(f, 'D4')]).toEqual(['=SUM(B3:C3)', '=SUM(B4:C4)']);
    const total = setCell(f, 'D5', '=SUM(D2:D4)');
    const relative = down(setCell(total, 'E2', '=D2/D5'), 'E2:E4');
    expect(rawOf(relative, 'E3')).toBe('=D3/D6');
    expect(val(relative, 'E3')).toBe('#DIV/0!');
    const fixed = down(setCell(total, 'E2', '=D2/$D$5'), 'E2:E4');
    expect(rawOf(fixed, 'E4')).toBe('=D4/$D$5');
    expect(Number(val(fixed, 'E4'))).toBeCloseTo(84 / 360);
    // A typed value is copied as it is; a single cell cannot be filled down.
    expect(rawOf(down(b, 'B2:B4'), 'B4')).toBe('72');
    expect(fillDown(b, R('B2'))).toMatch(/cells under it/);
  });

  it('formats how a number looks without changing it', () => {
    const f = setFormat(put(b, { D2: '=B2/3', D3: 0.256, D4: 1234567.891 }), R('D2:D4'), '0.00');
    expect([val(f, 'D2'), val(f, 'D3'), val(f, 'D4')]).toEqual(['24.00', '0.26', '1,234,567.89']);
    expect(sheetOf(f).value('D2')).toEqual({ kind: 'number', num: 24 });
    expect(val(setFormat(f, R('D3'), 'percent'), 'D3')).toBe('26%');
    expect(val(setFormat(f, R('D4'), 'naira'), 'D4')).toBe('₦1,234,567.89');
    expect(val(setFormat(f, R('D4'), '0'), 'D4')).toBe('1,234,568');
    expect(val(setFormat(put(b, { D2: 2.25 }), R('D2'), '0.0'), 'D2')).toBe('2.3');
    expect(setFormat(f, R('D2:D4'), 'general').formats).toEqual({});
    // Text is not touched by a number format.
    expect(val(setFormat(b, R('A2'), '0.00'), 'A2')).toBe('Ada');
  });

  it('sorts whole rows, formulas and formats going with them', () => {
    const f = setFormat(down(setCell(b, 'D2', '=SUM(B2:C2)'), 'D2:D4'), R('D2'), '0.0');
    const s = ok(sortRows(f, R('A2:D4'), 3, 'desc'));
    expect(['A2', 'A3', 'A4'].map((c) => val(s, c))).toEqual(['Bola', 'Ada', 'Chidi']);
    expect(rawOf(s, 'D2')).toBe('=SUM(B2:C2)');
    expect(['D2', 'D3', 'D4'].map((c) => val(s, c))).toEqual(['139', '137.0', '84']);
    expect(['A2', 'A3', 'A4'].map((c) => val(ok(sortRows(f, R('A2:D4'), 0, 'desc')), c))).toEqual(['Chidi', 'Bola', 'Ada']);
    expect(['B2', 'B3', 'B4'].map((c) => val(ok(sortRows(f, R('A2:D4'), 1, 'asc')), c))).toEqual(['45', '58', '72']);
    // Sorting one column alone parts the names from their marks: it is allowed, as on a real sheet, and it is wrong.
    const alone = ok(sortRows(f, R('B2:B4'), 1, 'asc'));
    expect(val(alone, 'A2')).toBe('Ada');
    expect(val(alone, 'B2')).toBe('45');
    expect(sortRows(f, R('A2:D4'), 5, 'asc')).toMatch(/Column F is not in the range/);
    expect(sortRows(f, R('A2:D2'), 0, 'asc')).toMatch(/at least two rows/);
    expect(sortRows(f, R('A2:Z99'), 0, 'asc')).toMatch(/not on the sheet/);
  });

  it('keeps rows that tie in the order they were in', () => {
    const t = bookOf([['a', 1], ['b', 2], ['c', 1], ['d', 2]]);
    expect(['A1', 'A2', 'A3', 'A4'].map((c) => val(ok(sortRows(t, R('A1:B4'), 1, 'desc')), c))).toEqual(['b', 'd', 'a', 'c']);
  });

  it('draws a chart from a range of labels and a range of numbers, or says why not', () => {
    expect(seriesOf(b, { labels: 'A2:A4', values: 'B2:B4' })).toEqual([{ label: 'Ada', value: 72 }, { label: 'Bola', value: 58 }, { label: 'Chidi', value: 45 }]);
    expect(seriesOf(b, { labels: 'A2:A4', values: 'B2:B3' })).toMatch(/same number of cells/);
    expect(seriesOf(b, { labels: 'A2:A4', values: 'A2:A4' })).toMatch(/A2 is not a number/);
    expect(seriesOf(b, { labels: '', values: 'B2:B4' })).toMatch(/range of labels/);
    expect(seriesOf(b, { labels: 'A2:A4', values: 'B2:C4' })).toMatch(/one column/);
    expect(seriesOf(b, { labels: 'A2', values: 'B2' })).toMatch(/at least two/);
    const c = ok(setChart(b, { kind: 'column', labels: 'a2:a4', values: ' b2:b4', title: '  Maths ' }));
    expect(c.chart).toEqual({ kind: 'column', labels: 'A2:A4', values: 'B2:B4', title: 'Maths' });
    expect(setChart(setCell(b, 'B3', '-4'), { kind: 'pie', labels: 'A2:A4', values: 'B2:B4', title: '' })).toMatch(/negative/);
  });

  it('gives a chart a round scale', () => {
    expect(scaleTo(256)).toEqual({ top: 300, ticks: [0, 100, 200, 300] });
    expect(scaleTo(90).ticks).toEqual([0, 25, 50, 75, 100]);
    expect(scaleTo(7).top).toBe(8);
    expect(scaleTo(0.9).top).toBe(1);
    expect(scaleTo(0)).toEqual({ top: 1, ticks: [0, 1] });
  });
});

describe('the spreadsheet tasks', () => {
  const solutions: Record<string, (b: Book) => Book> = {
    enter: (b) => put(b, { A6: 'Emeka', B6: 66, C6: 70 }),
    formula: (b) => put(b, { D2: '=B2+C2' }),
    sum: (b) => down(put(b, { D2: '=sum(B2:C2)' }), 'D2:D5'),
    stats: (b) => put(b, { B7: '=AVERAGE(B2:B5)', B8: '=MAX(B2:B5)', B9: '=MIN(B2:B5)' }),
    if: (b) => down(put(b, { E2: '=IF(D2>=100,"Pass","Fail")' }), 'E2:E5'),
    absolute: (b) => down(put(b, { E2: '=D2/$D$6' }), 'E2:E5'),
    format: (b) => setFormat(setFormat(b, R('E2:E5'), 'percent'), R('B7'), '0.00'),
    sort: (b) => ok(sortRows(b, R('A2:D5'), 3, 'desc')),
    chart: (b) => ok(setChart(b, { kind: 'column', labels: 'A2:A5', values: 'D2:D5', title: 'Totals' })),
    shop: (b) => run(b, (x) => down(put(x, { D2: '=B2*C2', E2: '=IF(B2<10,"Reorder","OK")' }), 'D2:E5'), (x) => put(x, { D6: '=SUM(D2:D5)' }), (x) => setFormat(x, R('D2:D6'), 'naira')),
    rain: (b) => run(b, (x) => put(x, { B8: '=AVERAGE(B2:B6)', B9: '=MAX(B2:B6)' }), (x) => setFormat(x, R('B8'), '0.0'), (x) => ok(setChart(x, { kind: 'line', labels: 'A2:A6', values: 'B2:B6', title: 'Rainfall' }))),
    'check-shop': (b) => run(b, (x) => down(put(x, { D2: '=B2*C2', E2: '=IF(D2>=20000,"Good","Low")' }), 'D2:E5'), (x) => put(x, { B7: '=SUM(B2:B5)', D7: '=SUM(D2:D5)' }),
      (x) => setFormat(setFormat(x, R('D2:D5'), 'naira'), R('D7'), 'naira'), (x) => ok(sortRows(x, R('A2:E5'), 3, 'asc'))),
    'check-results': (b) => run(b, (x) => down(put(x, { E2: '=SUM(B2:D2)', F2: '=AVERAGE(B2:D2)', G2: '=IF(F2>=50,"Pass","Fail")', H2: '=E2/$B$11' }), 'E2:H7'),
      (x) => put(x, { B9: '=MAX(E2:E7)', B10: '=MIN(E2:E7)', B11: '=SUM(E2:E7)' }), (x) => setFormat(setFormat(x, R('F2:F7'), '0.0'), R('H2:H7'), 'percent'),
      (x) => ok(sortRows(x, R('A2:H7'), 4, 'desc')), (x) => ok(setChart(x, { kind: 'column', labels: 'A2:A7', values: 'E2:E7', title: 'Totals by student' }))),
  };
  const all: LabTask<Book>[] = [...guided, ...practice, ...mastery];
  const solve = (t: LabTask<Book>) => (solutions[t.id] as (b: Book) => Book)(t.start());
  const task = (id: string) => all.find((t) => t.id === id)!;
  const unmet = (id: string, b: Book) => checkTask(task(id), b).conditions.filter((c) => !c.met).map((c) => c.says);

  it.each(all.map((t) => [t.id, t] as const))('%s: not done at the start, done by its solution', (_, t) => {
    expect(checkTask(t, t.start()).done).toBe(false);
    expect(checkTask(t, solve(t)).conditions.filter((c) => !c.met)).toEqual([]);
    expect(new Set(t.conditions.map((c) => c.says)).size).toBe(t.conditions.length);
  });

  it('does not pass a typed-in value for a formula, nor a number with an = in front', () => {
    expect(unmet('formula', put(task('formula').start(), { D2: 137 }))).toEqual(['D2 is a formula, not typed-in values']);
    expect(unmet('formula', put(task('formula').start(), { D2: '=137' }))).toEqual(['D2 is a formula, not typed-in values']);
    expect(unmet('sum', down(put(task('sum').start(), { D2: '=B2+C2' }), 'D2:D5'))).toEqual(['D2:D5 are formulas using SUM, not typed-in values']);
  });

  it('wants the absolute reference: the right numbers from four separate formulas do not pass', () => {
    const b = put(task('absolute').start(), { E2: '=D2/D6', E3: '=D3/D6', E4: '=D4/D6', E5: '=D5/D6' });
    expect(unmet('absolute', b)).toEqual([expect.stringContaining('absolute reference')]);
    expect(unmet('absolute', down(put(task('absolute').start(), { E2: '=D2/D6' }), 'E2:E5'))).toHaveLength(2);
  });

  it('does not pass a sort of one column, nor the wrong order', () => {
    const t = task('sort');
    // The totals are formulas along their own rows, so sorting their column alone moves nothing that shows.
    expect(unmet('sort', ok(sortRows(t.start(), R('D2:D5'), 3, 'desc')))).toHaveLength(2);
    expect(unmet('sort', ok(sortRows(t.start(), R('A2:A5'), 0, 'desc')))).toHaveLength(2);
    expect(unmet('sort', ok(sortRows(t.start(), R('A2:D5'), 3, 'asc')))).toHaveLength(2);
  });

  it('wants the format, not rounded numbers typed in', () => {
    const t = task('format');
    expect(unmet('format', put(t.start(), { B7: 66.25 }))).toHaveLength(2);
    expect(unmet('format', setFormat(setFormat(t.start(), R('E2:E5'), 'percent'), R('B7'), '0'))).toEqual(['B7 is formatted as Number: 0.00']);
  });

  it('wants the chart of the right ranges and kind, with a title', () => {
    const t = task('chart');
    expect(unmet('chart', ok(setChart(t.start(), { kind: 'pie', labels: 'A2:A5', values: 'D2:D5', title: 'T' })))).toHaveLength(1);
    expect(unmet('chart', ok(setChart(t.start(), { kind: 'column', labels: 'A2:A5', values: 'B2:B5', title: 'T' })))).toHaveLength(1);
    expect(unmet('chart', ok(setChart(t.start(), { kind: 'column', labels: 'A2:A5', values: 'D2:D5', title: ' ' })))).toEqual(['The chart has a title']);
  });

  it('the result sheet is right whichever of sorting and calculating is done first', () => {
    const t = task('check-results');
    const sortedFirst = run(t.start(), (x) => down(put(x, { E2: '=SUM(B2:D2)' }), 'E2:E7'), (x) => ok(sortRows(x, R('A2:E7'), 4, 'desc')),
      (x) => down(put(x, { F2: '=AVERAGE(B2:D2)', G2: '=IF(F2>=50,"Pass","Fail")', H2: '=E2/$B$11' }), 'F2:H7'), (x) => put(x, { B9: '=MAX(E2:E7)', B10: '=MIN(E2:E7)', B11: '=SUM(E2:E7)' }),
      (x) => setFormat(setFormat(x, R('F2:F7'), '0.0'), R('H2:H7'), 'percent'), (x) => ok(setChart(x, { kind: 'column', labels: 'A2:A7', values: 'E2:E7', title: 'Totals' })));
    expect(checkTask(t, sortedFirst).done).toBe(true);
  });
});
