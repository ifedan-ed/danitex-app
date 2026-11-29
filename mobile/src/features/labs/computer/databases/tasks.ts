// Copied from web/src/complabs/databases/tasks.ts; keep the two in step.
// The databases lab's tasks: an instruction, a database to start from, and
// conditions on the database when the work is done. A design is checked
// from the table's fields, types, sizes and key; records from what the
// table holds; a sort or filter from what the datasheet shows; a query
// from what it gives. A query is run twice: on the database as it is, and
// on a copy with records added that the learner has not seen. Its result
// must match the right query's both times, so a query that names the
// records it should have found (WHERE StudentID IN ('S003', 'S006')), or
// one that reads a table of typed-in answers, does not pass.

import type { Cond, LabTask } from '../task';
import {
  failed, field, fieldOf, insert, newDb, queryOf, same, shownRows, sizeNames, tableFrom, tableOf, typeNames,
  type Cell, type DataType, type Db, type NumSize, type Open,
} from './db';
import { sqlOf } from './qbe';
import { compare, runSafe, sorts, type Ran } from './sql';

type C = Cond<Db>;
// Records to add for the second run of a query, by table, as the learner would type them.
export type Extra = Readonly<Record<string, readonly Readonly<Record<string, string>>[]>>;

// ------------------------------------------------------------------ conditions

export const hasTable = (name: string): C => ({ says: `There is a table named ${name}`, met: (db) => Boolean(tableOf(db, name)) });

export const fieldIs = (table: string, name: string, type: DataType, size?: number | NumSize): C => ({
  says: `${table} has a field ${name} of type ${typeNames[type]}${typeof size === 'number' ? `, field size ${size}` : size ? `, field size ${sizeNames[size]}` : ''}`,
  met: (db) => {
    const t = tableOf(db, table);
    const f = t && fieldOf(t, name);
    if (!f || f.type !== type) return false;
    if (typeof size === 'number') return f.size === size;
    return size === undefined || f.num === size;
  },
});

export const keyIs = (table: string, name: string): C => ({
  says: `${name} is the primary key of ${table}`,
  met: (db) => { const t = tableOf(db, table); return Boolean(t?.key && same(t.key, name)); },
});

// A record with these values in these fields (others may be anything).
export const hasRecord = (table: string, want: Readonly<Record<string, Cell>>, says: string): C => ({
  says,
  met: (db) => {
    const t = tableOf(db, table);
    if (!t) return false;
    const at = Object.keys(want).map((k) => t.fields.findIndex((f) => same(f.name, k)));
    if (at.some((i) => i < 0)) return false;
    return t.rows.some((r) => Object.values(want).every((v, j) => r[at[j] as number] === v));
  },
});

export const count = (table: string, n: number): C => ({
  says: `${table} holds ${n} record${n === 1 ? '' : 's'}`,
  met: (db) => tableOf(db, table)?.rows.length === n,
});

// The table's design and records are as they were at the start: a query
// task is not done by changing the data until the query gives the answer.
export const intact = (table: string, start: () => Db): C => ({
  says: `${table} still holds its records as they were given`,
  met: (db) => {
    const was = tableOf(start(), table);
    const t = tableOf(db, table);
    return Boolean(was && t && t.fields.length === was.fields.length && JSON.stringify(t.rows) === JSON.stringify(was.rows));
  },
});

// The datasheet shows exactly these records (by one field's values), in this order.
export const datasheetShows = (table: string, by: string, want: readonly Cell[], says: string): C => ({
  says,
  met: (db) => {
    const t = tableOf(db, table);
    const at = t ? t.fields.findIndex((f) => same(f.name, by)) : -1;
    if (!t || at < 0) return false;
    const got = shownRows(t).map((i) => t.rows[i]?.[at] ?? null);
    return got.length === want.length && got.every((v, i) => v === want[i]);
  },
});

export const relates = (parent: string, child: string, childField: string): C => ({
  says: `${parent} is joined to ${child} by the foreign key ${child}.${childField}, with referential integrity enforced`,
  met: (db) => db.rels.some((r) => same(r.parent, parent) && same(r.child, child) && same(r.childField, childField) && r.enforce),
});

// The database with records added, or null when they cannot be (the learner changed the design).
export function withExtra(db: Db, extra: Extra): Db | null {
  let d = db;
  for (const [table, recs] of Object.entries(extra)) {
    for (const r of recs) {
      const next = insert(d, table, r);
      if (failed(next)) return null;
      d = next;
    }
  }
  return d;
}

const sameCell = (a: Cell, b: Cell) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a)) : compare(a, b) === 0 && typeof a === typeof b);

// Two results the same: the same rows, in the same order when it matters,
// with the columns in any order (a column's place is not what is asked).
export function sameResult(want: Ran, got: Ran, ordered: boolean): boolean {
  if (!want.ok || !got.ok) return false;
  const w = want.result.rows; const g = got.result.rows;
  const n = want.result.columns.length;
  if (got.result.columns.length !== n || w.length !== g.length) return false;
  const rowsMatch = (perm: number[]) => {
    const sameRow = (a: Cell[], b: Cell[]) => perm.every((k, j) => sameCell(a[j] ?? null, b[k] ?? null));
    if (ordered) return w.every((r, i) => sameRow(r, g[i] as Cell[]));
    const used = g.map(() => false);
    return w.every((r) => { const k = g.findIndex((x, i) => !used[i] && sameRow(r, x)); if (k < 0) return false; used[k] = true; return true; });
  };
  // Which of the learner's columns could be each wanted column, then every way of pairing them.
  const bag = (rows: Cell[][], j: number) => rows.map((r) => r[j] ?? null).sort(compare);
  const fit = Array.from({ length: n }, (_, j) => Array.from({ length: n }, (_, k) => k).filter((k) => {
    const a = bag(w, j); const b = bag(g, k);
    return a.every((v, i) => sameCell(v, b[i] ?? null));
  }));
  const perm: number[] = [];
  const used = new Set<number>();
  const search = (j: number): boolean => {
    if (j === n) return rowsMatch(perm);
    for (const k of fit[j] ?? []) {
      if (used.has(k)) continue;
      used.add(k); perm[j] = k;
      if (search(j + 1)) return true;
      used.delete(k);
    }
    return false;
  };
  return search(0);
}

// A saved query of this name gives what the right query gives, on the
// database as it is and with the extra records added. The right query and
// the records travel with the condition, so the tests can run them in SQLite.
export interface QueryCond extends C { model: string; extra: Extra }
export const isQueryCond = (c: C): c is QueryCond => 'model' in c;
export const answers = (name: string, model: string, extra: Extra, says: string): QueryCond => ({
  says, model, extra,
  met: (db) => {
    const q = queryOf(db, name);
    if (!q) return false;
    const c = sqlOf(db, q);
    if (!c.ok) return false;
    const more = withExtra(db, extra);
    if (!more) return false;
    const ordered = sorts(model);
    return [db, more].every((d) => sameResult(runSafe(d, model), runSafe(d, c.sql), ordered));
  },
});

const opened = (db: Db, open: Open): Db => ({ ...db, open });

// ------------------------------------------------------------------ the school

const Y = 1; const N = 0;
const studentRows: (string | number)[][] = [
  ['S001', 'Okafor', 'Chinedu', 'M', 'SS2', '14/03/2009', 72, 'Yes'],
  ['S002', 'Bello', 'Aisha', 'F', 'SS1', '02/07/2010', 58, 'Yes'],
  ['S003', 'Adeyemi', 'Tunde', 'M', 'SS3', '20/11/2008', 85, 'No'],
  ['S004', 'Eze', 'Ngozi', 'F', 'SS2', '05/01/2009', 64, 'No'],
  ['S005', 'Musa', 'Ibrahim', 'M', 'SS1', '18/05/2010', 47, 'No'],
  ['S006', 'Okon', 'Grace', 'F', 'SS3', '30/09/2008', 91, 'Yes'],
  ['S007', 'Danjuma', 'Halima', 'F', 'SS2', '11/12/2009', 39, 'No'],
  ['S008', 'Nwosu', 'Emeka', 'M', 'SS2', '25/06/2009', 77, 'Yes'],
  ['S009', 'Alabi', 'Funmi', 'F', 'SS1', '14/02/2010', 66, 'Yes'],
  ['S010', 'Yusuf', 'Sani', 'M', 'SS3', '03/04/2008', 53, 'No'],
];
const studentFields = (sized = true) => [
  field('StudentID', 'text', 5), field('Surname', 'text', 30), field('FirstName', 'text', 30), field('Gender', 'text', sized ? 1 : 255),
  field('Class', 'text', sized ? 3 : 255), field('DateOfBirth', 'date'), field('Score', 'number', sized ? 'byte' : 'long'), field('FeesPaid', 'yesno'),
];
const students = (rows = studentRows, key: string | null = 'StudentID', sized = true) => tableFrom('Students', studentFields(sized), key, rows);
const classes = () => tableFrom('Classes', [field('ClassCode', 'text', 3), field('FormTeacher', 'text', 40), field('Room', 'text', 10)], 'ClassCode', [
  ['SS1', 'Mrs Adebayo', 'Room 4'], ['SS2', 'Mr Okeke', 'Room 7'], ['SS3', 'Mrs Ibrahim', 'Lab 2'],
]);
const school = (open: Open = { kind: 'table', name: 'Students', view: 'datasheet' }) => opened(newDb('School', [students()]), open);
const schoolRelated = () => {
  const db = newDb('School', [classes(), students()], [{ parent: 'Classes', parentField: 'ClassCode', child: 'Students', childField: 'Class', enforce: true }]);
  return opened(db, { kind: 'query', name: '', view: 'design' });
};

// Students the learner has not seen, for the second run of a query.
const moreStudents: Extra = {
  Students: [
    { StudentID: 'S020', Surname: 'Ojo', FirstName: 'Kemi', Gender: 'F', Class: 'SS3', DateOfBirth: '01/01/2009', Score: '88', FeesPaid: 'No' },
    { StudentID: 'S021', Surname: 'Garba', FirstName: 'Usman', Gender: 'M', Class: 'SS1', DateOfBirth: '15/08/2010', Score: '44', FeesPaid: 'Yes' },
    { StudentID: 'S022', Surname: 'Uche', FirstName: 'Ada', Gender: 'F', Class: 'SS2', DateOfBirth: '09/09/2009', Score: '70', FeesPaid: 'No' },
  ],
};

const student = (id: string, surname: string, first: string, g: string, cls: string, dob: string, score: number, paid: number): Record<string, Cell> =>
  ({ StudentID: id, Surname: surname, FirstName: first, Gender: g, Class: cls, DateOfBirth: dob, Score: score, FeesPaid: paid });

const firstNine = () => opened(newDb('School', [students(studentRows.slice(0, 9))]), { kind: 'table', name: 'Students', view: 'datasheet' });
const withDuplicate = () => {
  const rows = studentRows.map((r) => [...r]);
  (rows[4] as (string | number)[])[0] = 'S004';
  (rows[5] as (string | number)[])[0] = '';
  return opened(newDb('School', [students(rows, null)]), { kind: 'table', name: 'Students', view: 'design' });
};
const withTypo = () => {
  const rows = studentRows.map((r) => [...r]);
  (rows[6] as (string | number)[])[4] = 'S2';
  return opened(newDb('School', [classes(), students(rows)]), { kind: 'rels' });
};

export const guided: readonly LabTask<Db>[] = [
  {
    id: 'records', title: 'Tables, fields and records',
    ask: 'Add Sani Yusuf to the Students table in Datasheet view.',
    given: ['StudentID S010, Surname Yusuf, FirstName Sani, Gender M, Class SS3', 'Date of birth 03/04/2008, Score 53, fees not paid'],
    start: firstNine,
    conditions: [hasRecord('Students', student('S010', 'Yusuf', 'Sani', 'M', 'SS3', '2008-04-03', 53, N), 'There is a record S010: Yusuf, Sani, M, SS3, 03/04/2008, 53, fees not paid'), count('Students', 10)],
    how: [
      'A database is an organised store of related data, and a DBMS (database management system) such as Microsoft Access is the program that keeps it. The data is in tables.',
      'A table holds the data about one kind of thing: here, students. Each column is a field (one fact: Surname, Class, Score). Each row is a record: all the facts about one student.',
      'Datasheet view shows the records as rows. The empty row at the bottom, marked *, is for a new record: type a value into each field there, then Add record (or press Enter).',
      'Fees paid is a tick box: leave it clear for No. A date is typed day first, 03/04/2008.',
    ],
  },
  {
    id: 'design', title: 'Designing a table',
    ask: 'Create a table named Teachers, with these six fields and these data types.',
    given: ['TeacherID: AutoNumber', 'Surname: Text', 'Phone: Text', 'Salary: Currency', 'DateEmployed: Date/Time', 'FullTime: Yes/No'],
    start: () => opened(newDb('School', [students()]), { kind: 'table', name: 'Students', view: 'design' }),
    conditions: [hasTable('Teachers'), fieldIs('Teachers', 'TeacherID', 'autonumber'), fieldIs('Teachers', 'Surname', 'text'), fieldIs('Teachers', 'Phone', 'text'),
      fieldIs('Teachers', 'Salary', 'currency'), fieldIs('Teachers', 'DateEmployed', 'date'), fieldIs('Teachers', 'FullTime', 'yesno')],
    how: [
      'Choose New table, give its name, and it opens in Design view. Design view is where a table\'s structure is made: each field\'s name and data type. The records are typed later, in Datasheet view.',
      'The data type says what a field may hold. Text: letters, or digits that are not for calculating. Number: amounts to calculate with. Currency: money. Date/Time: dates. Yes/No: one of two values. AutoNumber: 1, 2, 3 … given by the database to each new record.',
      'A phone number is Text, not Number: it is never added up, and a Number would drop its leading 0 (08031234567 would become 8031234567).',
      'Type each field\'s name in the empty row, choose its type, then Add field.',
    ],
  },
  {
    id: 'size', title: 'Field size',
    ask: 'In the Students table, make Gender hold one character, Class three characters, and Score a Byte.',
    start: () => opened(newDb('School', [students(studentRows, 'StudentID', false)]), { kind: 'table', name: 'Students', view: 'design' }),
    conditions: [fieldIs('Students', 'Gender', 'text', 1), fieldIs('Students', 'Class', 'text', 3), fieldIs('Students', 'Score', 'number', 'byte'), count('Students', 10)],
    how: [
      'A Text field\'s size is the most characters it holds, up to 255. A small size stops mistakes: a Gender of size 1 takes M or F, never "Male" in one record and "M" in the next.',
      'A Number field\'s size is the kind of number: Byte holds whole numbers from 0 to 255, Integer -32,768 to 32,767, Long Integer about ±2 billion, Double any number with a fraction.',
      'A score out of 100 fits in a Byte, the smallest. Set each size in Design view, in the field\'s row.',
      'A size too small for what is already there is refused: try size 2 for StudentID and read why.',
    ],
  },
  {
    id: 'key', title: 'The primary key',
    ask: 'Make StudentID the primary key of Students. Two records stand in the way: give Ibrahim Musa the StudentID S005 and Grace Okon S006.',
    start: withDuplicate,
    conditions: [hasRecord('Students', { Surname: 'Musa', StudentID: 'S005' }, 'Ibrahim Musa\'s StudentID is S005'), hasRecord('Students', { Surname: 'Okon', StudentID: 'S006' }, 'Grace Okon\'s StudentID is S006'), keyIs('Students', 'StudentID')],
    how: [
      'A primary key is the field whose value picks out exactly one record. No two records may share it, and none may be without it. Two students can share a surname or a birthday, never a StudentID.',
      'Try it first: in Design view, choose Primary key on StudentID. It is refused, and the reason names the record in the way.',
      'Put the two records right in Datasheet view, then set the key again in Design view.',
      'The key field is marked with a key. A field that is the primary key of another table, held in this one, is a foreign key: that comes later.',
    ],
  },
  {
    id: 'form', title: 'A form',
    ask: 'Enter these two students one at a time, in Form view.',
    given: ['S011, Ogbu, Chika, F, SS1, born 21/10/2010, Score 62, fees paid', 'S012, Lawal, Bayo, M, SS2, born 08/08/2009, Score 55, fees not paid'],
    start: () => school({ kind: 'table', name: 'Students', view: 'form' }),
    conditions: [hasRecord('Students', student('S011', 'Ogbu', 'Chika', 'F', 'SS1', '2010-10-21', 62, Y), 'There is a record S011: Ogbu, Chika, F, SS1, 21/10/2010, 62, fees paid'),
      hasRecord('Students', student('S012', 'Lawal', 'Bayo', 'M', 'SS2', '2009-08-08', 55, N), 'There is a record S012: Lawal, Bayo, M, SS2, 08/08/2009, 55, fees not paid'), count('Students', 12)],
    how: [
      'A form shows one record at a time, each field with its label and a box. It is easier to read and harder to slip into the wrong row than a datasheet, which is why data is usually entered through forms.',
      'The arrows go to the first, previous, next and last record. New record gives an empty form: fill it, then Save record.',
      'A form changes the same table: switch to Datasheet view to see the two new rows.',
    ],
  },
  {
    id: 'sort', title: 'Sort and filter',
    ask: 'In the Students datasheet, show only the SS2 students, with the highest score first.',
    start: school,
    conditions: [datasheetShows('Students', 'StudentID', ['S008', 'S001', 'S004', 'S007'], 'The datasheet shows the four SS2 students only, by score, highest first: Nwosu, Okafor, Eze, Danjuma'), count('Students', 10)],
    how: [
      'A filter shows only the records that meet a condition; the others are hidden, not deleted. Choose Filter, the field Class, Equals, and SS2.',
      'A sort puts the records in order of one field. Click Score\'s heading to choose it, then Sort Z to A (descending: largest first). A to Z is ascending.',
      'Remove sort and Remove filter bring the datasheet back as it was. The table still holds all 10 records throughout.',
    ],
  },
  {
    id: 'qbe', title: 'A query by example',
    ask: 'Make a query named SS3 students that shows the Surname, FirstName and Score of the SS3 students, in alphabetical order of surname.',
    start: () => school({ kind: 'query', name: '', view: 'design' }),
    conditions: [answers('SS3 students', 'SELECT Surname, FirstName, Score FROM Students WHERE Class = \'SS3\' ORDER BY Surname', moreStudents,
      'A query named SS3 students gives the surname, first name and score of every SS3 student, A to Z by surname'), intact('Students', school)],
    how: [
      'A query asks the database a question and shows the records that answer it. Its answer is worked out from the table each time it is run, so a new SS3 student would be in it at once.',
      'New query, name it, and add the Students table. The grid below it is the query by example (QBE): each column is a field.',
      'In the Field row choose Students.Surname, Students.FirstName, Students.Score and Students.Class. Untick Show under Class: it is used to choose, not shown.',
      'Under Class, on the Criteria row, type SS3. Under Surname, Sort: Ascending. Run shows the answer: Adeyemi, Okon, Yusuf.',
    ],
  },
  {
    id: 'andor', title: 'AND and OR',
    ask: 'Make two queries. Girls owing: the Surname and Class of girls who have not paid their fees. Needs help: the Surname, Class and Score of students who scored under 50 or are in SS1.',
    start: () => school({ kind: 'query', name: '', view: 'design' }),
    conditions: [
      answers('Girls owing', 'SELECT Surname, Class FROM Students WHERE Gender = \'F\' AND FeesPaid = 0', moreStudents, 'A query named Girls owing gives the surname and class of every girl whose fees are not paid'),
      answers('Needs help', 'SELECT Surname, Class, Score FROM Students WHERE Score < 50 OR Class = \'SS1\'', moreStudents, 'A query named Needs help gives the surname, class and score of every student under 50 or in SS1'),
      intact('Students', school),
    ],
    how: [
      'Criteria on the same row must all be met: that is AND. For Girls owing, put F under Gender and No under FeesPaid, both on the Criteria row.',
      'Criteria on different rows are alternatives: a record that meets either row is shown. That is OR. For Needs help, put <50 under Score on the Criteria row, and SS1 under Class on the "or" row below it.',
      'Put both on one row and you get students under 50 who are also in SS1: only Musa. The grid\'s rows are the whole difference between AND and OR.',
      'The comparisons are = < > <= >= and <> (not equal). Between 50 And 70, Like "A*" (begins with A) and Is Null also work.',
    ],
  },
  {
    id: 'sql', title: 'SQL',
    ask: 'In SQL view, make a query named Top scorers: the StudentID, Surname and Score of every student who scored 70 or more, the highest first.',
    start: () => school({ kind: 'query', name: '', view: 'sql' }),
    conditions: [answers('Top scorers', 'SELECT StudentID, Surname, Score FROM Students WHERE Score >= 70 ORDER BY Score DESC', moreStudents,
      'A query named Top scorers gives the ID, surname and score of every student with 70 or more, highest score first'), intact('Students', school)],
    how: [
      'SQL (Structured Query Language) is the language queries are written in. A query by example is turned into SQL; open SQL view on one you made to see it.',
      'SELECT the fields to show, separated by commas; FROM the table; WHERE the condition; ORDER BY the field to sort on, with DESC for highest first (ASC, the default, is lowest first).',
      'Write: SELECT StudentID, Surname, Score FROM Students WHERE Score >= 70 ORDER BY Score DESC;',
      'Text values go in single quotes and must match exactly, capitals too: WHERE Class = \'SS2\'. Dates are written year first: WHERE DateOfBirth < \'2009-01-01\'. Yes is 1 and No is 0.',
    ],
  },
  {
    id: 'totals', title: 'Counting and averages',
    ask: 'Make a query named SS2 summary that gives the number of SS2 students and their average score.',
    start: () => school({ kind: 'query', name: '', view: 'sql' }),
    conditions: [answers('SS2 summary', 'SELECT COUNT(*), AVG(Score) FROM Students WHERE Class = \'SS2\'', moreStudents, 'A query named SS2 summary gives how many SS2 students there are and their average score'), intact('Students', school)],
    how: [
      'COUNT, SUM, AVG, MIN and MAX work on all the records a query chooses and give one answer: COUNT(*) how many, SUM(Score) the total, AVG(Score) the average, MIN and MAX the lowest and highest.',
      'SELECT COUNT(*), AVG(Score) FROM Students WHERE Class = \'SS2\'; gives 4 and 63.',
      'For one answer for each class, group them: SELECT Class, COUNT(*) FROM Students GROUP BY Class; Every field shown beside a COUNT must be in GROUP BY.',
    ],
  },
  {
    id: 'relate', title: 'Related tables',
    ask: 'Join Classes to Students: ClassCode is the primary key of Classes, and Class in Students is the foreign key. Enforce referential integrity. One student\'s class was typed wrongly: Halima Danjuma is in SS2.',
    start: withTypo,
    conditions: [hasRecord('Students', { StudentID: 'S007', Class: 'SS2' }, 'Halima Danjuma\'s Class is SS2'), relates('Classes', 'Students', 'Class')],
    how: [
      'A relational database keeps each kind of thing in its own table and joins them by keys. The form teacher of SS2 is written once, in Classes, not in every SS2 student\'s record: that avoids repeating data and the mistakes repetition brings.',
      'A foreign key is a field holding another table\'s primary key: Students.Class holds a Classes.ClassCode. One class has many students: a one-to-many relationship.',
      'In Relationships, choose Classes as the primary table and Students with its field Class as the related table, tick Enforce referential integrity, and Create.',
      'Referential integrity means every foreign key must match a record in the other table. It is refused while Danjuma\'s class is S2: put her record right, then create the relationship again.',
    ],
  },
  {
    id: 'join', title: 'A query across two tables',
    ask: 'Make a query named Form teachers that lists each student\'s Surname with the FormTeacher of their class, in alphabetical order of surname.',
    start: schoolRelated,
    conditions: [answers('Form teachers', 'SELECT Students.Surname, Classes.FormTeacher FROM Students INNER JOIN Classes ON Students.Class = Classes.ClassCode ORDER BY Students.Surname', moreStudents,
      'A query named Form teachers gives every student\'s surname with their form teacher, A to Z by surname'), intact('Students', schoolRelated)],
    how: [
      'Add both tables to the query. The relationship joins them: each student is matched with the record of their own class.',
      'Fields: Students.Surname (Sort: Ascending) and Classes.FormTeacher.',
      'In SQL the join is written out: SELECT Students.Surname, Classes.FormTeacher FROM Students INNER JOIN Classes ON Students.Class = Classes.ClassCode ORDER BY Students.Surname;',
      'Without the join, every student would be paired with every class: 30 rows for 10 students and 3 classes, most of them false.',
    ],
  },
];

// ------------------------------------------------------------------ practice

const products = () => tableFrom('Products', [field('Code', 'text', 4), field('Item', 'text', 40), field('Category', 'text', 20), field('Price', 'currency'), field('Quantity', 'number', 'integer')], 'Code', [
  ['P001', 'Exercise book', 'Stationery', 250, 120], ['P002', 'Biro', 'Stationery', 100, 300], ['P003', 'Malt drink', 'Drinks', 450, 36],
  ['P004', 'Bottled water', 'Drinks', 200, 8], ['P005', 'Bread', 'Food', 1200, 15], ['P006', 'Groundnut', 'Food', 300, 6],
  ['P007', 'Orange juice', 'Drinks', 900, 12], ['P008', 'Ruler', 'Stationery', 150, 40],
]);
const shop = () => opened(newDb('Shop', [products()]), { kind: 'table', name: 'Products', view: 'datasheet' });
const moreProducts: Extra = {
  Products: [
    { Code: 'P009', Item: 'Zobo drink', Category: 'Drinks', Price: '350', Quantity: '50' },
    { Code: 'P010', Item: 'Sugar', Category: 'Food', Price: '800', Quantity: '4' },
    { Code: 'P011', Item: 'Pencil', Category: 'Stationery', Price: '50', Quantity: '9' },
  ],
};

const library = () => {
  const members = tableFrom('Members', [field('MemberNo', 'autonumber'), field('Surname', 'text', 30), field('Class', 'text', 3)], 'MemberNo', [
    [null, 'Okoro', 'SS2'], [null, 'Bassey', 'SS1'], [null, 'Lawal', 'SS3'], [null, 'Idris', 'SS2'],
  ]);
  // The foreign key was made Text by mistake: the join is refused until it is a Long Integer, as the key it holds.
  const loans = tableFrom('Loans', [field('LoanNo', 'autonumber'), field('MemberNo', 'text', 10), field('Title', 'text', 60), field('DueDate', 'date')], 'LoanNo', [
    [null, '2', 'Things Fall Apart', '18/11/2026'], [null, '1', 'Arrow of God', '12/11/2026'], [null, '3', 'The Lion and the Jewel', '25/11/2026'],
    [null, '2', 'Purple Hibiscus', '20/11/2026'], [null, '4', 'Half of a Yellow Sun', '15/11/2026'],
  ]);
  return opened(newDb('Library', [members, loans]), { kind: 'rels' });
};

export const practice: readonly LabTask<Db>[] = [
  {
    id: 'clinic', title: 'A clinic\'s patients',
    ask: 'Create a table named Patients, set its primary key, and enter the three patients.',
    given: ['PatientNo: AutoNumber, the primary key', 'Surname: Text, size 30', 'Sex: Text, size 1', 'DateOfBirth: Date/Time', 'Phone: Text, size 11', 'Insured: Yes/No',
      'Obi, F, 12/05/1990, 08031234567, insured', 'Ahmed, M, 03/11/1985, 07065432109, not insured', 'Johnson, F, 28/02/2001, 09012345678, insured'],
    start: () => newDb('Clinic'),
    conditions: [
      fieldIs('Patients', 'PatientNo', 'autonumber'), keyIs('Patients', 'PatientNo'), fieldIs('Patients', 'Surname', 'text', 30), fieldIs('Patients', 'Sex', 'text', 1),
      fieldIs('Patients', 'DateOfBirth', 'date'), fieldIs('Patients', 'Phone', 'text', 11), fieldIs('Patients', 'Insured', 'yesno'),
      hasRecord('Patients', { Surname: 'Obi', Sex: 'F', DateOfBirth: '1990-05-12', Phone: '08031234567', Insured: Y }, 'Obi\'s record is there, as given'),
      hasRecord('Patients', { Surname: 'Ahmed', Sex: 'M', DateOfBirth: '1985-11-03', Phone: '07065432109', Insured: N }, 'Ahmed\'s record is there, as given'),
      hasRecord('Patients', { Surname: 'Johnson', Sex: 'F', DateOfBirth: '2001-02-28', Phone: '09012345678', Insured: Y }, 'Johnson\'s record is there, as given'),
      count('Patients', 3),
    ],
    how: ['New table: Patients. In Design view add the six fields with their types and sizes; Primary key on PatientNo.', 'Datasheet view or Form view: type the three records. PatientNo fills itself in.'],
  },
  {
    id: 'shop', title: 'A shop\'s stock',
    ask: 'Make three queries on Products. Cheap drinks: the Item and Price of drinks under ₦500, the cheapest first. Reorder: the Item and Quantity of everything with fewer than 10 left, and of all Food. By category: each Category with how many items it has, in alphabetical order of category.',
    start: shop,
    conditions: [
      answers('Cheap drinks', 'SELECT Item, Price FROM Products WHERE Category = \'Drinks\' AND Price < 500 ORDER BY Price', moreProducts, 'A query named Cheap drinks gives the item and price of each drink under ₦500, cheapest first'),
      answers('Reorder', 'SELECT Item, Quantity FROM Products WHERE Quantity < 10 OR Category = \'Food\'', moreProducts, 'A query named Reorder gives the item and quantity of everything under 10, and of all Food'),
      answers('By category', 'SELECT Category, COUNT(*) FROM Products GROUP BY Category ORDER BY Category', moreProducts, 'A query named By category gives each category and how many items it has, A to Z'),
      intact('Products', shop),
    ],
    how: ['Cheap drinks: AND, both criteria on one row (Drinks and <500).', 'Reorder: OR, the two criteria on different rows.', 'By category, in SQL: SELECT Category, COUNT(*) FROM Products GROUP BY Category ORDER BY Category;'],
  },
  {
    id: 'library', title: 'A school library',
    ask: 'Join Members to Loans by MemberNo, with referential integrity enforced. Then make a query named Loans due: each loan\'s member Surname, Title and DueDate, the soonest due first.',
    start: library,
    conditions: [
      relates('Members', 'Loans', 'MemberNo'),
      answers('Loans due', 'SELECT Members.Surname, Loans.Title, Loans.DueDate FROM Members INNER JOIN Loans ON Members.MemberNo = Loans.MemberNo ORDER BY Loans.DueDate',
        { Loans: [{ MemberNo: '1', Title: 'Weep Not, Child', DueDate: '22/11/2026' }] }, 'A query named Loans due gives each loan\'s member, title and due date, soonest first'),
    ],
    how: ['The relationship is refused at first: read why. A foreign key must have the same type as the key it holds; for an AutoNumber key, Number with the size Long Integer.', 'Change Loans.MemberNo to Number (Long Integer) in Design view, then create the relationship.', 'The query uses both tables, sorted by DueDate ascending.'],
  },
];

// ------------------------------------------------------------------ the mastery check

// Each slot of the check has two versions; a retake gives the other.
const hostel: LabTask<Db> = {
  id: 'm-hostel', title: 'Hostel residents',
  ask: 'Create a table named Residents, with its primary key, and enter the three residents.',
  given: ['ResidentNo: AutoNumber, the primary key', 'Surname: Text, size 30', 'Room: Text, size 4', 'DateArrived: Date/Time', 'FeePaid: Currency', 'Prefect: Yes/No',
    'Adamu, room B12, arrived 09/09/2026, paid ₦45,000, a prefect', 'Effiong, room A03, arrived 11/09/2026, paid ₦30,000, not a prefect', 'Oladele, room B07, arrived 14/09/2026, paid ₦45,000, not a prefect'],
  start: () => newDb('Hostel'),
  conditions: [
    fieldIs('Residents', 'ResidentNo', 'autonumber'), keyIs('Residents', 'ResidentNo'), fieldIs('Residents', 'Surname', 'text', 30), fieldIs('Residents', 'Room', 'text', 4),
    fieldIs('Residents', 'DateArrived', 'date'), fieldIs('Residents', 'FeePaid', 'currency'), fieldIs('Residents', 'Prefect', 'yesno'),
    hasRecord('Residents', { Surname: 'Adamu', Room: 'B12', DateArrived: '2026-09-09', FeePaid: 45000, Prefect: Y }, 'Adamu\'s record is there, as given'),
    hasRecord('Residents', { Surname: 'Effiong', Room: 'A03', DateArrived: '2026-09-11', FeePaid: 30000, Prefect: N }, 'Effiong\'s record is there, as given'),
    hasRecord('Residents', { Surname: 'Oladele', Room: 'B07', DateArrived: '2026-09-14', FeePaid: 45000, Prefect: N }, 'Oladele\'s record is there, as given'),
    count('Residents', 3),
  ],
  how: [],
};
const club: LabTask<Db> = {
  id: 'm-club', title: 'A debating club',
  ask: 'Create a table named Members, with its primary key, and enter the three members.',
  given: ['MemberID: Text, size 5, the primary key', 'FullName: Text, size 40', 'Age: Number, size Byte', 'Joined: Date/Time', 'Dues: Currency', 'Active: Yes/No',
    'D001, Chiamaka Obi, 16, joined 15/01/2026, dues ₦2,000, active', 'D002, Musa Danladi, 15, joined 03/02/2026, dues ₦1,500, not active', 'D003, Tobi Akande, 17, joined 20/02/2026, dues ₦2,000, active'],
  start: () => newDb('Club'),
  conditions: [
    fieldIs('Members', 'MemberID', 'text', 5), keyIs('Members', 'MemberID'), fieldIs('Members', 'FullName', 'text', 40), fieldIs('Members', 'Age', 'number', 'byte'),
    fieldIs('Members', 'Joined', 'date'), fieldIs('Members', 'Dues', 'currency'), fieldIs('Members', 'Active', 'yesno'),
    hasRecord('Members', { MemberID: 'D001', FullName: 'Chiamaka Obi', Age: 16, Joined: '2026-01-15', Dues: 2000, Active: Y }, 'D001\'s record is there, as given'),
    hasRecord('Members', { MemberID: 'D002', FullName: 'Musa Danladi', Age: 15, Joined: '2026-02-03', Dues: 1500, Active: N }, 'D002\'s record is there, as given'),
    hasRecord('Members', { MemberID: 'D003', FullName: 'Tobi Akande', Age: 17, Joined: '2026-02-20', Dues: 2000, Active: Y }, 'D003\'s record is there, as given'),
    count('Members', 3),
  ],
  how: [],
};

const candidates = () => opened(newDb('Results', [tableFrom('Candidates', [field('ExamNo', 'text', 6), field('Surname', 'text', 30), field('State', 'text', 20), field('Maths', 'number', 'byte'), field('English', 'number', 'byte')], 'ExamNo', [
  ['E10001', 'Akpan', 'Lagos', 68, 55], ['E10002', 'Bature', 'Kano', 74, 49], ['E10003', 'Chukwu', 'Enugu', 45, 62], ['E10004', 'Dauda', 'Lagos', 52, 71],
  ['E10005', 'Etim', 'Lagos', 39, 58], ['E10006', 'Fashola', 'Oyo', 81, 66], ['E10007', 'Gambo', 'Kano', 57, 40], ['E10008', 'Hassan', 'Lagos', 90, 77],
])]), { kind: 'table', name: 'Candidates', view: 'datasheet' });
const results: LabTask<Db> = {
  id: 'm-results', title: 'Examination results',
  ask: 'Make three queries on Candidates. Lagos credits: the Surname and Maths of Lagos candidates with 50 or more in Maths, the highest Maths first. North and east: the ExamNo, Surname and State of candidates from Kano or Enugu. English average: the average English score of all the candidates.',
  start: candidates,
  conditions: [
    answers('Lagos credits', 'SELECT Surname, Maths FROM Candidates WHERE State = \'Lagos\' AND Maths >= 50 ORDER BY Maths DESC',
      { Candidates: [{ ExamNo: 'E10020', Surname: 'Ibe', State: 'Lagos', Maths: '61', English: '50' }, { ExamNo: 'E10021', Surname: 'Jaja', State: 'Rivers', Maths: '88', English: '45' }] },
      'A query named Lagos credits gives the surname and Maths score of each Lagos candidate with 50 or more, highest first'),
    answers('North and east', 'SELECT ExamNo, Surname, State FROM Candidates WHERE State = \'Kano\' OR State = \'Enugu\'',
      { Candidates: [{ ExamNo: 'E10022', Surname: 'Kalu', State: 'Enugu', Maths: '47', English: '53' }, { ExamNo: 'E10023', Surname: 'Lawan', State: 'Borno', Maths: '59', English: '61' }] },
      'A query named North and east gives the exam number, surname and state of every candidate from Kano or Enugu'),
    answers('English average', 'SELECT AVG(English) FROM Candidates', { Candidates: [{ ExamNo: 'E10024', Surname: 'Mbah', State: 'Imo', Maths: '70', English: '90' }] },
      'A query named English average gives the average English score of all the candidates'),
    intact('Candidates', candidates),
  ],
  how: [],
};

const fuel = () => opened(newDb('Fuel', [tableFrom('Sales', [field('SaleNo', 'autonumber'), field('Pump', 'text', 2), field('Product', 'text', 3), field('Litres', 'number', 'double'), field('Amount', 'currency'), field('SaleDate', 'date')], 'SaleNo', [
  [null, '1', 'PMS', 25, 23750, '10/11/2026'], [null, '2', 'AGO', 40, 48000, '10/11/2026'], [null, '1', 'PMS', 42.5, 40375, '11/11/2026'], [null, '3', 'DPK', 10, 13000, '11/11/2026'],
  [null, '2', 'PMS', 35, 33250, '12/11/2026'], [null, '1', 'AGO', 18, 21600, '12/11/2026'], [null, '3', 'PMS', 12, 11400, '13/11/2026'],
])]), { kind: 'table', name: 'Sales', view: 'datasheet' });
const sales: LabTask<Db> = {
  id: 'm-fuel', title: 'A filling station',
  ask: 'Make three queries on Sales. Big petrol sales: the SaleNo, Litres and Amount of PMS sales of more than 30 litres, the largest amount first. Pump 1 or diesel: the SaleNo, Pump and Product of every sale at pump 1 or of AGO. Diesel takings: the total Amount of all AGO sales.',
  start: fuel,
  conditions: [
    answers('Big petrol sales', 'SELECT SaleNo, Litres, Amount FROM Sales WHERE Product = \'PMS\' AND Litres > 30 ORDER BY Amount DESC',
      { Sales: [{ Pump: '3', Product: 'PMS', Litres: '50', Amount: '47500', SaleDate: '13/11/2026' }, { Pump: '2', Product: 'AGO', Litres: '60', Amount: '72000', SaleDate: '13/11/2026' }] },
      'A query named Big petrol sales gives the number, litres and amount of each PMS sale over 30 litres, largest amount first'),
    answers('Pump 1 or diesel', 'SELECT SaleNo, Pump, Product FROM Sales WHERE Pump = \'1\' OR Product = \'AGO\'',
      { Sales: [{ Pump: '1', Product: 'DPK', Litres: '5', Amount: '6500', SaleDate: '13/11/2026' }, { Pump: '3', Product: 'AGO', Litres: '20', Amount: '24000', SaleDate: '13/11/2026' }] },
      'A query named Pump 1 or diesel gives the number, pump and product of every sale at pump 1 or of AGO'),
    answers('Diesel takings', 'SELECT SUM(Amount) FROM Sales WHERE Product = \'AGO\'', { Sales: [{ Pump: '2', Product: 'AGO', Litres: '10', Amount: '12000', SaleDate: '13/11/2026' }] },
      'A query named Diesel takings gives the total amount of all AGO sales'),
    intact('Sales', fuel),
  ],
  how: [],
};

const orders = () => {
  const customers = tableFrom('Customers', [field('CustomerID', 'text', 4), field('Name', 'text', 40), field('Town', 'text', 20)], 'CustomerID', [
    ['C01', 'Bisi Stores', 'Ikeja'], ['C02', 'Chuks and Sons', 'Onitsha'], ['C03', 'Mama Nkechi', 'Ikeja'], ['C04', 'Alhaji Sule', 'Kano'],
  ]);
  const ords = tableFrom('Orders', [field('OrderNo', 'autonumber'), field('CustomerID', 'text', 4), field('OrderDate', 'date'), field('Amount', 'currency')], 'OrderNo', [
    [null, 'C01', '02/11/2026', 15000], [null, 'C02', '03/11/2026', 42000], [null, 'C03', '05/11/2026', 8500], [null, 'C01', '07/11/2026', 23000], [null, 'C04', '08/11/2026', 31000], [null, 'C03', '10/11/2026', 12500],
  ]);
  return opened(newDb('Orders', [customers, ords]), { kind: 'rels' });
};
const shopOrders: LabTask<Db> = {
  id: 'm-orders', title: 'A wholesaler\'s orders',
  ask: 'Join Customers to Orders by CustomerID, with referential integrity enforced. Then make a query named Ikeja orders: the Name, OrderDate and Amount of every order from a customer in Ikeja, the latest order first.',
  start: orders,
  conditions: [
    relates('Customers', 'Orders', 'CustomerID'),
    answers('Ikeja orders', 'SELECT Customers.Name, Orders.OrderDate, Orders.Amount FROM Customers INNER JOIN Orders ON Customers.CustomerID = Orders.CustomerID WHERE Customers.Town = \'Ikeja\' ORDER BY Orders.OrderDate DESC',
      { Orders: [{ CustomerID: 'C03', OrderDate: '12/11/2026', Amount: '9000' }, { CustomerID: 'C02', OrderDate: '13/11/2026', Amount: '5000' }] },
      'A query named Ikeja orders gives the name, date and amount of every order from an Ikeja customer, latest first'),
    intact('Orders', orders),
  ],
  how: [],
};

const farms = () => {
  const farmers = tableFrom('Farmers', [field('FarmerID', 'autonumber'), field('Name', 'text', 40), field('Village', 'text', 30)], 'FarmerID', [
    [null, 'Audu Bello', 'Gwagwalada'], [null, 'Ngozi Ani', 'Nsukka'], [null, 'Yakubu Tanko', 'Gwagwalada'], [null, 'Funke Ajayi', 'Ogbomoso'],
  ]);
  const harvests = tableFrom('Harvests', [field('HarvestNo', 'autonumber'), field('FarmerID', 'number', 'long'), field('Crop', 'text', 20), field('Bags', 'number', 'integer')], 'HarvestNo', [
    [null, 1, 'Maize', 40], [null, 2, 'Yam', 25], [null, 3, 'Maize', 55], [null, 4, 'Maize', 30], [null, 1, 'Sorghum', 18], [null, 2, 'Maize', 12],
  ]);
  return opened(newDb('Farms', [farmers, harvests]), { kind: 'rels' });
};
const farmTask: LabTask<Db> = {
  id: 'm-farms', title: 'A farmers\' cooperative',
  ask: 'Join Farmers to Harvests by FarmerID, with referential integrity enforced. Then make a query named Maize harvests: the Name, Village and Bags of every maize harvest, the most bags first.',
  start: farms,
  conditions: [
    relates('Farmers', 'Harvests', 'FarmerID'),
    answers('Maize harvests', 'SELECT Farmers.Name, Farmers.Village, Harvests.Bags FROM Farmers INNER JOIN Harvests ON Farmers.FarmerID = Harvests.FarmerID WHERE Harvests.Crop = \'Maize\' ORDER BY Harvests.Bags DESC',
      { Harvests: [{ FarmerID: '4', Crop: 'Maize', Bags: '48' }, { FarmerID: '3', Crop: 'Yam', Bags: '60' }] },
      'A query named Maize harvests gives the name, village and bags of every maize harvest, most bags first'),
    intact('Harvests', farms),
  ],
  how: [],
};

export const masterySlots: readonly (readonly LabTask<Db>[])[] = [[hostel, club], [results, sales], [shopOrders, farmTask]];

// The check's tasks for a sitting: each retake gives the other version of every task.
export function masteryFor(sitting: number): LabTask<Db>[] {
  return masterySlots.map((slot) => slot[sitting % slot.length] as LabTask<Db>);
}

export const allTasks: readonly LabTask<Db>[] = [...guided, ...practice, ...masterySlots.flat()];
