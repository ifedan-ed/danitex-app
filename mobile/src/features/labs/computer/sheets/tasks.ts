// Copied from web/src/complabs/sheets/tasks.ts; keep the two in step.
// The spreadsheet tasks: an instruction, a worksheet to start from, and
// conditions on the worksheet when the work is done. A cell that asks for
// a formula is wrong when the value was typed in, even the right value.

import { formulaRefers, rightValue } from './formula';
import type { Cond, LabTask } from '../task';
import { bookOf, cellsOf, chartKinds, numFmts, parseRange, rangeName, rawOf, sheetOf, shown, type Book, type ChartKind, type NumFmt, type Range } from './book';

type C = Cond<Book>;
const cells = (range: string) => cellsOf(parseRange(range) as Range);
const sameRange = (a: string, b: string) => { const x = parseRange(a); const y = parseRange(b); return x !== null && y !== null && rangeName(x) === rangeName(y); };

// The cells of a range hold these values (numbers within a small tolerance, text whatever its capitals).
export const values = (range: string, want: readonly (string | number)[], says = `${range} ${want.length === 1 ? 'shows' : 'show'} ${want.join(', ')}`): C => ({
  says, met: (b) => { const s = sheetOf(b); return cells(range).every((c, i) => rightValue(s.value(c), want[i], 0.005)); },
});
// The cells hold formulas that work from other cells; with `uses`, by that function.
export const formulas = (range: string, uses?: string): C => ({
  says: `${range} ${cells(range).length === 1 ? 'is a formula' : 'are formulas'}${uses ? ` using ${uses}` : ''}, not typed-in values`,
  met: (b) => cells(range).every((c) => formulaRefers(rawOf(b, c)) && (!uses || new RegExp(`\\b${uses}\\s*\\(`, 'i').test(rawOf(b, c)))),
});
export const absolute = (range: string, ref: string): C => ({
  says: `The formulas in ${range} keep pointing at ${ref.replace(/\$/g, '')} with an absolute reference (${ref})`,
  met: (b) => cells(range).every((c) => rawOf(b, c).toUpperCase().replace(/\s/g, '').includes(ref)),
});
export const formatted = (range: string, fmt: NumFmt): C => ({ says: `${range} is formatted as ${numFmts[fmt]}`, met: (b) => cells(range).every((c) => (b.formats[c] ?? 'general') === fmt) });
export const column = (range: string, want: readonly string[], says: string): C => ({ says, met: (b) => { const s = sheetOf(b); return cells(range).every((c, i) => shown(s.value(c)).trim().toLowerCase() === (want[i] as string).toLowerCase()); } });
export const charted = (kind: ChartKind, labels: string, vals: string): C => ({
  says: `There is a ${chartKinds[kind].toLowerCase()} of ${labels} (labels) against ${vals} (values)`,
  met: (b) => b.chart !== null && b.chart.kind === kind && sameRange(b.chart.labels, labels) && sameRange(b.chart.values, vals),
});
export const titled: C = { says: 'The chart has a title', met: (b) => (b.chart?.title ?? '') !== '' };

const scores = () => bookOf([
  ['Name', 'Maths', 'English', 'Total'],
  ['Ada', 72, 65],
  ['Bola', 58, 81],
  ['Chidi', 45, 39],
  ['Dayo', 90, 77],
]);
const withTotals = () => { const b = scores(); return { ...b, cells: { ...b.cells, D2: '=SUM(B2:C2)', D3: '=SUM(B3:C3)', D4: '=SUM(B4:C4)', D5: '=SUM(B5:C5)' } }; };

export const guided: readonly LabTask<Book>[] = [
  {
    id: 'enter', title: 'Cells and data',
    ask: 'A new student has joined. In row 6, enter the name Emeka in column A, 66 in column B and 70 in column C.',
    start: scores,
    conditions: [values('A6', ['Emeka']), values('B6', [66]), values('C6', [70])],
    how: ['A worksheet is a grid. Columns have letters and rows have numbers; a cell is named by both: A6 is column A, row 6.', 'Click (or tap) a cell to select it. Type, then press Enter.', 'Text lines up on the left of its cell and numbers on the right. A number typed with a letter or a space in it becomes text and cannot be added.'],
  },
  {
    id: 'formula', title: 'A formula',
    ask: 'In D2, work out Ada\'s total with a formula that adds her two scores.',
    start: scores,
    conditions: [values('D2', [137]), formulas('D2')],
    how: ['A formula begins with an equals sign.', 'Select D2 and type =B2+C2 and press Enter. The cell shows the answer; the formula bar shows the formula.', 'Change B2 and the total changes with it. Typing 137 would not: that is why a formula is used.'],
  },
  {
    id: 'sum', title: 'SUM and fill down',
    ask: 'Put each student\'s total in column D with the SUM function: write it once in D2, then fill it down to D5.',
    start: scores,
    conditions: [values('D2:D5', [137, 139, 84, 167]), formulas('D2:D5', 'SUM')],
    how: ['In D2 type =SUM(B2:C2). B2:C2 is a range: every cell from B2 to C2.', 'Select D2 and drag down to D5 (or hold Shift and click D5; on a phone, turn on "Select a range" and tap D5).', 'Choose Fill down (Ctrl + D). The formula is copied, and its references move with it: D3 gets =SUM(B3:C3). These are relative references.', 'On a real spreadsheet, dragging the small square at the cell\'s corner (the fill handle) does the same.'],
  },
  {
    id: 'stats', title: 'AVERAGE, MAX, MIN',
    ask: 'For the Maths scores (B2 to B5) give the average in B7, the highest in B8 and the lowest in B9, each with its function.',
    start: () => { const b = scores(); return { ...b, cells: { ...b.cells, A7: 'Average', A8: 'Highest', A9: 'Lowest' } }; },
    conditions: [values('B7', [66.25]), formulas('B7', 'AVERAGE'), values('B8', [90]), formulas('B8', 'MAX'), values('B9', [45]), formulas('B9', 'MIN')],
    how: ['=AVERAGE(B2:B5) adds the cells and divides by how many there are.', '=MAX(B2:B5) gives the largest value in the range; =MIN(B2:B5) the smallest.', 'COUNT, used the same way, gives how many cells hold numbers.'],
  },
  {
    id: 'if', title: 'IF',
    ask: 'In column E show Pass for a total of 100 or more and Fail otherwise, with an IF formula in E2 filled down to E5.',
    start: () => { const b = withTotals(); return { ...b, cells: { ...b.cells, E1: 'Remark' } }; },
    conditions: [values('E2:E5', ['Pass', 'Pass', 'Fail', 'Pass']), formulas('E2:E5', 'IF')],
    how: ['IF has three parts: a test, what to show when the test is true, and what to show when it is false.', 'In E2 type =IF(D2>=100,"Pass","Fail"). Text inside a formula goes in double quotation marks.', '>= means "greater than or equal to". The other comparisons are >, <, <=, = and <> (not equal).', 'Select E2 to E5 and fill down.'],
  },
  {
    id: 'absolute', title: 'Absolute references',
    ask: 'D6 holds the total of all the marks. In column E show each student\'s total as a fraction of it: one formula in E2, filled down to E5.',
    start: () => { const b = withTotals(); return { ...b, cells: { ...b.cells, A6: 'All', D6: '=SUM(D2:D5)', E1: 'Share' } }; },
    conditions: [values('E2:E5', [137 / 527, 139 / 527, 84 / 527, 167 / 527], 'E2:E5 show each total divided by the 527 in D6'), formulas('E2:E5'), absolute('E2:E5', '$D$6')],
    how: ['Try =D2/D6 in E2 and fill it down: E3 becomes =D3/D7, and D7 is empty, so it shows #DIV/0!. Both references moved.', 'The total must stay put. A dollar sign fixes what follows it: $D$6 is column D and row 6, wherever the formula is copied. That is an absolute reference.', 'In E2 type =D2/$D$6, then select E2 to E5 and fill down.', 'D2 is still relative, so it becomes D3, D4, D5 as it should.'],
  },
  {
    id: 'format', title: 'Formatting numbers',
    ask: 'Show the shares in E2 to E5 as percentages, and the average in B7 with two decimal places.',
    start: () => {
      const b = withTotals();
      return { ...b, cells: { ...b.cells, A6: 'All', D6: '=SUM(D2:D5)', E1: 'Share', E2: '=D2/$D$6', E3: '=D3/$D$6', E4: '=D4/$D$6', E5: '=D5/$D$6', A7: 'Average', B7: '=AVERAGE(B2:B5)' } };
    },
    conditions: [formatted('E2:E5', 'percent'), formatted('B7', '0.00'), values('B7', [66.25], 'B7 still holds 66.25')],
    how: ['Select the cells, then choose from the number-format list.', 'A format changes how a number looks, not the number: 0.26 shown as 26% is still 0.26 in the cell.', 'Two decimal places shows 66.25; none would show 66, though the cell still holds 66.25.'],
  },
  {
    id: 'sort', title: 'Sorting',
    ask: 'Sort the students by total, the highest first. Each student\'s scores must stay with the name.',
    start: withTotals,
    conditions: [column('A2:A5', ['Dayo', 'Bola', 'Ada', 'Chidi'], 'The names in A2 to A5 are in the order Dayo, Bola, Ada, Chidi'), values('D2:D5', [167, 139, 137, 84], 'Each total is still beside its own name: 167, 139, 137, 84')],
    how: ['Select all of the data, A2 to D5, without the headings in row 1.', 'Choose Sort, then the column to sort by (D) and the order: largest to smallest is descending.', 'Selecting only column D would sort the totals and leave the names where they were: every total against the wrong name.'],
  },
  {
    id: 'chart', title: 'A chart',
    ask: 'Draw a column chart of the students\' totals, with the names as labels and a title.',
    start: withTotals,
    conditions: [charted('column', 'A2:A5', 'D2:D5'), titled],
    how: ['Choose Chart. Give the range of labels (the names, A2:A5) and the range of values (the totals, D2:D5).', 'A column chart compares amounts; a line chart shows change over time; a pie chart shows shares of a whole.', 'Give the chart a title that says what it shows.'],
  },
];

const shop = () => bookOf([
  ['Item', 'Quantity', 'Price (₦)', 'Amount (₦)', 'Stock'],
  ['Exercise book', 40, 250],
  ['Biro', 120, 100],
  ['Ruler', 8, 150],
  ['Mathematical set', 5, 1200],
  ['Total'],
]);

export const practice: readonly LabTask<Book>[] = [
  {
    id: 'shop', title: 'A tuck-shop sheet',
    ask: 'Complete the sheet. Amount is quantity times price, for each item. D6 is the total of the amounts. In column E show Reorder where the quantity is less than 10 and OK otherwise. Format the amounts and their total as currency.',
    start: shop,
    conditions: [values('D2:D5', [10000, 12000, 1200, 6000]), formulas('D2:D5'), values('D6', [29200]), formulas('D6', 'SUM'),
      values('E2:E5', ['OK', 'OK', 'Reorder', 'Reorder']), formulas('E2:E5', 'IF'), formatted('D2:D6', 'naira')],
    how: ['Multiply with an asterisk: =B2*C2. Fill it down.', '=SUM(D2:D5) for the total.', '=IF(B2<10,"Reorder","OK"), filled down.', 'Select D2 to D6 and choose the currency format.'],
  },
  {
    id: 'rain', title: 'Rainfall',
    ask: 'Give the average monthly rainfall in B8 to one decimal place, the wettest month\'s rainfall in B9, and draw a line chart of rainfall by month, with a title.',
    start: () => bookOf([['Month', 'Rainfall (mm)'], ['April', 120], ['May', 185], ['June', 260], ['July', 310], ['August', 198], [], ['Average'], ['Highest']]),
    conditions: [values('B8', [214.6]), formulas('B8', 'AVERAGE'), formatted('B8', '0.0'), values('B9', [310]), formulas('B9', 'MAX'), charted('line', 'A2:A6', 'B2:B6'), titled],
    how: ['=AVERAGE(B2:B6) and =MAX(B2:B6).', 'Format B8 as Number: 0.0.', 'Chart: line, labels A2:A6, values B2:B6.'],
  },
];

const results = () => bookOf([
  ['Name', 'Maths', 'English', 'Physics', 'Total', 'Average', 'Remark', 'Share'],
  ['Amina', 64, 58, 71],
  ['Bayo', 38, 45, 41],
  ['Chioma', 85, 79, 92],
  ['Danjuma', 52, 61, 49],
  ['Efe', 47, 40, 36],
  ['Funke', 73, 88, 67],
  [],
  ['Highest total'],
  ['Lowest total'],
  ['All totals'],
], { cols: 8, rows: 12 });

export const mastery: readonly LabTask<Book>[] = [
  {
    id: 'check-shop', title: 'A sales sheet',
    ask: 'Complete this sales sheet. Amount is units sold times unit price. B7 is the total of the units sold and D7 the total of the amounts. Column E is Good where the amount is 20000 or more and Low otherwise. Format the amounts and their total as currency. Then sort the four items by amount, the smallest first.',
    start: () => bookOf([['Item', 'Units sold', 'Unit price (₦)', 'Amount (₦)', 'Sales'], ['Rice (bag)', 3, 9500], ['Beans (paint)', 12, 1800], ['Garri (paint)', 20, 700], ['Palm oil (bottle)', 9, 2200], [], ['Total']]),
    conditions: [
      column('A2:A5', ['Garri (paint)', 'Palm oil (bottle)', 'Beans (paint)', 'Rice (bag)'], 'The items in A2 to A5 are in order of amount, smallest first: Garri, Palm oil, Beans, Rice'),
      values('D2:D5', [14000, 19800, 21600, 28500], 'Each amount is beside its own item: 14000, 19800, 21600, 28500'), formulas('D2:D5'),
      values('B7', [44]), formulas('B7', 'SUM'), values('D7', [83900]), formulas('D7', 'SUM'),
      values('E2:E5', ['Low', 'Low', 'Good', 'Good']), formulas('E2:E5', 'IF'), formatted('D2:D5', 'naira'), formatted('D7', 'naira'),
    ],
    how: [],
  },
  {
    id: 'check-results', title: 'A class result sheet',
    ask: 'Complete this class result sheet. Total (column E) and Average (column F) of the three subjects for each student, the averages shown to one decimal place. Remark (column G): Pass for an average of 50 or more, Fail otherwise. B9 and B10: the highest and the lowest total. B11: the sum of all the totals. Share (column H): each total as a fraction of B11, shown as a percentage. Sort the six students by total, highest first. Draw a column chart of the totals against the names, with a title.',
    start: results,
    conditions: [
      column('A2:A7', ['Chioma', 'Funke', 'Amina', 'Danjuma', 'Bayo', 'Efe'], 'The names in A2 to A7 are in order of total, highest first: Chioma, Funke, Amina, Danjuma, Bayo, Efe'),
      values('E2:E7', [256, 228, 193, 162, 124, 123], 'Each total is beside its own name: 256, 228, 193, 162, 124, 123'), formulas('E2:E7', 'SUM'),
      values('F2:F7', [256 / 3, 76, 193 / 3, 54, 124 / 3, 41], 'F2:F7 show each student\'s average'), formulas('F2:F7', 'AVERAGE'), formatted('F2:F7', '0.0'),
      values('G2:G7', ['Pass', 'Pass', 'Pass', 'Pass', 'Fail', 'Fail']), formulas('G2:G7', 'IF'),
      values('B9', [256]), formulas('B9', 'MAX'), values('B10', [123]), formulas('B10', 'MIN'), values('B11', [1086]), formulas('B11', 'SUM'),
      values('H2:H7', [256 / 1086, 228 / 1086, 193 / 1086, 162 / 1086, 124 / 1086, 123 / 1086], 'H2:H7 show each total divided by the 1086 in B11'), absolute('H2:H7', '$B$11'), formatted('H2:H7', 'percent'),
      charted('column', 'A2:A7', 'E2:E7'), titled,
    ],
    how: [],
  },
];
