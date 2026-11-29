// Ported from web/src/complabs/databases/qbe.test.ts (the same cases against the app's copy of the logic).
import { field, type GridCol } from '@/features/labs/computer/databases/db';
import { compile, criterionSql, emptyGrid } from '@/features/labs/computer/databases/qbe';
import { run } from '@/features/labs/computer/databases/sql';
import { guided } from '@/features/labs/computer/databases/tasks';

const school = () => guided.find((t) => t.id === 'sort')!.start();
const related = () => guided.find((t) => t.id === 'join')!.start();
const col = (f: string, more: Partial<GridCol> = {}): GridCol => ({ field: f, sort: '', show: true, criteria: ['', '', ''], ...more });
const crit = (c: string, a = '', b = ''): [string, string, string] => [c, a, b];

describe('a criterion as Access writes it, as SQL', () => {
  const score = field('Score', 'number', 'byte');
  const cls = field('Class', 'text', 3);
  const dob = field('DateOfBirth', 'date');
  const paid = field('FeesPaid', 'yesno');
  it('reads comparisons, ranges, patterns and lists', () => {
    expect(criterionSql('>50', 'S', score)).toBe('S > 50');
    expect(criterionSql('Between 50 And 70', 'S', score)).toBe('S BETWEEN 50 AND 70');
    expect(criterionSql('>=50 And <70', 'S', score)).toBe('S >= 50 AND S < 70');
    expect(criterionSql('SS2', 'C', cls)).toBe("C = 'SS2'");
    expect(criterionSql('"SS2" Or "SS3"', 'C', cls)).toBe("(C = 'SS2' OR C = 'SS3')");
    expect(criterionSql('Not SS3', 'C', cls)).toBe("C <> 'SS3'");
    expect(criterionSql('<>"SS3"', 'C', cls)).toBe("C <> 'SS3'");
    expect(criterionSql('Like "S*"', 'C', cls)).toBe("C LIKE 'S%'");
    expect(criterionSql('Not Like "?S*"', 'C', cls)).toBe("C NOT LIKE '_S%'");
    expect(criterionSql('In ("SS1","SS2")', 'C', cls)).toBe("C IN ('SS1', 'SS2')");
    expect(criterionSql('Is Null', 'C', cls)).toBe('C IS NULL');
    expect(criterionSql('Is Not Null', 'C', cls)).toBe('C IS NOT NULL');
    expect(criterionSql('<#01/01/2009#', 'D', dob)).toBe("D < '2009-01-01'");
    expect(criterionSql('>=14/03/2009', 'D', dob)).toBe("D >= '2009-03-14'");
    expect(criterionSql('Yes', 'P', paid)).toBe('P = 1');
    expect(criterionSql('No', 'P', paid)).toBe('P = 0');
    expect(criterionSql('Port Harcourt', 'C', field('Town', 'text'))).toBe("C = 'Port Harcourt'");
    expect(criterionSql("O'Neil", 'C', field('Name', 'text'))).toBe("C = 'O''Neil'");
  });
  it('says what is wrong with one that cannot be read', () => {
    expect(() => criterionSql('>fifty', 'S', score)).toThrow(/Score is a Number field: “fifty” is not a number/);
    expect(() => criterionSql('"50"', 'S', score)).toThrow(/no quotation marks/);
    expect(() => criterionSql('Between 50', 'S', score)).toThrow(/Between takes two values/);
    expect(() => criterionSql('Like "5*"', 'S', score)).toThrow(/Like matches text/);
    expect(() => criterionSql('31/02/2009', 'D', dob)).toThrow(/is not a date/);
    expect(() => criterionSql('Maybe', 'P', paid)).toThrow(/Yes or No/);
    expect(() => criterionSql('"SS2', 'C', cls)).toThrow(/not closed/);
  });
});

describe('the grid as SQL', () => {
  it('puts a row\'s criteria together with AND and the rows together with OR', () => {
    const grid = { tables: ['Students'], cols: [col('Students.Surname', { sort: 'asc' }), col('Students.Gender', { show: false, criteria: crit('F') }), col('Students.Score', { criteria: crit('', '<50') }), col('Students.Class', { show: false, criteria: crit('SS2', 'SS1') })] };
    const c = compile(school(), grid);
    expect(c).toEqual({ ok: true, sql: "SELECT Students.Surname, Students.Score\nFROM Students\nWHERE (Students.Gender = 'F' AND Students.Class = 'SS2')\n   OR (Students.Score < 50 AND Students.Class = 'SS1')\nORDER BY Students.Surname;" });
    if (!c.ok) return;
    expect(run(school(), c.sql).rows).toEqual([['Danjuma', 39], ['Eze', 64], ['Musa', 47]]);
  });

  it('joins two tables by their relationship, as Access draws the line', () => {
    const grid = { tables: ['Students', 'Classes'], cols: [col('Students.Surname', { sort: 'asc', criteria: crit('Like "O*"') }), col('Classes.FormTeacher')] };
    const c = compile(related(), grid);
    expect(c.ok && c.sql).toBe("SELECT Students.Surname, Classes.FormTeacher\nFROM Students INNER JOIN Classes ON Classes.ClassCode = Students.Class\nWHERE Students.Surname LIKE 'O%'\nORDER BY Students.Surname;");
    if (c.ok) expect(run(related(), c.sql).rows).toEqual([['Okafor', 'Mr Okeke'], ['Okon', 'Mrs Ibrahim']]);
    // With no relationship, every student is paired with every class: Access's own cross product.
    const loose = compile({ ...related(), rels: [] }, grid);
    if (loose.ok) expect(run(related(), loose.sql).rows).toHaveLength(6);
  });

  it('brackets names with spaces, and says what is missing', () => {
    expect(compile(school(), emptyGrid())).toEqual({ ok: false, error: 'Add a table to the query first.' });
    expect(compile(school(), emptyGrid(['Students']))).toEqual({ ok: false, error: 'Choose the fields in the Field row of the grid.' });
    expect(compile(school(), { tables: ['Students'], cols: [col('Students.Surname', { show: false })] })).toEqual({ ok: false, error: 'Nothing is shown: tick Show under at least one field.' });
    const bad = compile(school(), { tables: ['Students'], cols: [col('Students.Score', { criteria: crit('', '>lots') })] });
    expect(bad).toEqual({ ok: false, error: 'Score, or row: Score is a Number field: “lots” is not a number.' });
  });
});
