// Ported from web/src/complabs/databases/tasks.test.ts (the same cases against the app's copy of the logic).
import { checkTask, missedOf } from '@/features/labs/computer/task';
import {
  addField, addRel, createQuery, createTable, failed, fieldIndex, insert, putQuery, setFilter, setKey, setNumSize, setSort, setTextSize, setType, setValue, tableOf,
  type DataType, type Db, type Done, type GridCol, type NumSize,
} from '@/features/labs/computer/databases/db';
import { emptyGrid } from '@/features/labs/computer/databases/qbe';
import { allTasks, guided, masteryFor, masterySlots, practice } from '@/features/labs/computer/databases/tasks';

// Every task is not done at its start and is done by a written solution,
// made with the program's own operations; the near misses a learner makes
// are not done.

const ok = (r: Done<Db>): Db => { if (failed(r)) throw new Error(r); return r; };
const task = (id: string) => allTasks.find((t) => t.id === id)!;

// A query written in SQL view, and one made in the grid.
const sql = (db: Db, name: string, text: string) => putQuery(ok(createQuery(db, name, emptyGrid())), { name, grid: null, sql: text });
const col = (field: string, more: Partial<GridCol> = {}): GridCol => ({ field, sort: '', show: true, criteria: ['', '', ''], ...more });
const qbe = (db: Db, name: string, tables: string[], cols: GridCol[]) => putQuery(ok(createQuery(db, name, emptyGrid())), { name, grid: { tables, cols }, sql: '' });

// A table designed field by field: [name, type, size?], then its key.
function design(db: Db, table: string, fields: [string, DataType, (number | NumSize)?][], key?: string): Db {
  let d = ok(createTable(db, table));
  fields.forEach(([name, type, size], i) => {
    d = ok(addField(d, table, name, type));
    if (typeof size === 'number') d = ok(setTextSize(d, table, i, size));
    else if (size) d = ok(setNumSize(d, table, i, size));
  });
  return key ? ok(setKey(d, table, fieldIndex(tableOf(d, table)!, key))) : d;
}
const records = (db: Db, table: string, rows: Record<string, string>[]) => rows.reduce((d, r) => ok(insert(d, table, r)), db);
const at = (db: Db, table: string, name: string) => fieldIndex(tableOf(db, table)!, name);
const rowOf = (db: Db, table: string, name: string, value: string | number) => tableOf(db, table)!.rows.findIndex((r) => r[at(db, table, name)] === value);
const relate = (db: Db, parent: string, child: string, fk: string) => ok(addRel(db, { parent, parentField: '', child, childField: fk, enforce: true }));

const solutions: Record<string, (db: Db) => Db> = {
  records: (db) => records(db, 'Students', [{ StudentID: 'S010', Surname: 'Yusuf', FirstName: 'Sani', Gender: 'M', Class: 'SS3', DateOfBirth: '03/04/2008', Score: '53', FeesPaid: 'No' }]),
  design: (db) => design(db, 'Teachers', [['TeacherID', 'autonumber'], ['Surname', 'text'], ['Phone', 'text'], ['Salary', 'currency'], ['DateEmployed', 'date'], ['FullTime', 'yesno']]),
  size: (db) => ok(setNumSize(ok(setTextSize(ok(setTextSize(db, 'Students', 3, 1)), 'Students', 4, 3)), 'Students', 6, 'byte')),
  key: (db) => {
    const d = ok(setValue(ok(setValue(db, 'Students', rowOf(db, 'Students', 'Surname', 'Musa'), 0, 'S005')), 'Students', rowOf(db, 'Students', 'Surname', 'Okon'), 0, 'S006'));
    return ok(setKey(d, 'Students', 0));
  },
  form: (db) => records(db, 'Students', [
    { StudentID: 'S011', Surname: 'Ogbu', FirstName: 'Chika', Gender: 'F', Class: 'SS1', DateOfBirth: '21/10/2010', Score: '62', FeesPaid: 'Yes' },
    { StudentID: 'S012', Surname: 'Lawal', FirstName: 'Bayo', Gender: 'M', Class: 'SS2', DateOfBirth: '08/08/2009', Score: '55', FeesPaid: 'No' },
  ]),
  sort: (db) => ok(setSort(ok(setFilter(db, 'Students', 'Class', 'eq', 'SS2')), 'Students', { field: 'Score', desc: true })),
  qbe: (db) => qbe(db, 'SS3 students', ['Students'], [col('Students.Surname', { sort: 'asc' }), col('Students.FirstName'), col('Students.Score'), col('Students.Class', { show: false, criteria: ['SS3', '', ''] })]),
  andor: (db) => qbe(qbe(db, 'Girls owing', ['Students'], [col('Students.Surname'), col('Students.Class'), col('Students.Gender', { show: false, criteria: ['F', '', ''] }), col('Students.FeesPaid', { show: false, criteria: ['No', '', ''] })]),
    'Needs help', ['Students'], [col('Students.Surname'), col('Students.Class', { criteria: ['', 'SS1', ''] }), col('Students.Score', { criteria: ['<50', '', ''] })]),
  sql: (db) => sql(db, 'Top scorers', 'SELECT StudentID, Surname, Score FROM Students WHERE Score >= 70 ORDER BY Score DESC;'),
  totals: (db) => sql(db, 'SS2 summary', "SELECT COUNT(*) AS Students, AVG(Score) AS Average FROM Students WHERE Class = 'SS2';"),
  relate: (db) => relate(ok(setValue(db, 'Students', rowOf(db, 'Students', 'StudentID', 'S007'), 4, 'SS2')), 'Classes', 'Students', 'Class'),
  join: (db) => qbe(db, 'Form teachers', ['Students', 'Classes'], [col('Students.Surname', { sort: 'asc' }), col('Classes.FormTeacher')]),
  clinic: (db) => records(design(db, 'Patients', [['PatientNo', 'autonumber'], ['Surname', 'text', 30], ['Sex', 'text', 1], ['DateOfBirth', 'date'], ['Phone', 'text', 11], ['Insured', 'yesno']], 'PatientNo'), 'Patients', [
    { Surname: 'Obi', Sex: 'F', DateOfBirth: '12/05/1990', Phone: '08031234567', Insured: 'Yes' },
    { Surname: 'Ahmed', Sex: 'M', DateOfBirth: '03/11/1985', Phone: '07065432109', Insured: 'No' },
    { Surname: 'Johnson', Sex: 'F', DateOfBirth: '28/02/2001', Phone: '09012345678', Insured: 'Yes' },
  ]),
  shop: (db) => {
    let d = qbe(db, 'Cheap drinks', ['Products'], [col('Products.Item'), col('Products.Price', { sort: 'asc', criteria: ['<500', '', ''] }), col('Products.Category', { show: false, criteria: ['Drinks', '', ''] })]);
    d = qbe(d, 'Reorder', ['Products'], [col('Products.Item'), col('Products.Quantity', { criteria: ['<10', '', ''] }), col('Products.Category', { show: false, criteria: ['', 'Food', ''] })]);
    return sql(d, 'By category', 'SELECT Category, COUNT(*) FROM Products GROUP BY Category ORDER BY Category');
  },
  library: (db) => {
    const d = relate(ok(setType(db, 'Loans', 1, 'number')), 'Members', 'Loans', 'MemberNo');
    return qbe(d, 'Loans due', ['Members', 'Loans'], [col('Members.Surname'), col('Loans.Title'), col('Loans.DueDate', { sort: 'asc' })]);
  },
  'm-hostel': (db) => records(design(db, 'Residents', [['ResidentNo', 'autonumber'], ['Surname', 'text', 30], ['Room', 'text', 4], ['DateArrived', 'date'], ['FeePaid', 'currency'], ['Prefect', 'yesno']], 'ResidentNo'), 'Residents', [
    { Surname: 'Adamu', Room: 'B12', DateArrived: '09/09/2026', FeePaid: '45,000', Prefect: 'Yes' },
    { Surname: 'Effiong', Room: 'A03', DateArrived: '11/09/2026', FeePaid: '30000', Prefect: 'No' },
    { Surname: 'Oladele', Room: 'B07', DateArrived: '14/09/2026', FeePaid: '₦45,000', Prefect: 'No' },
  ]),
  'm-club': (db) => records(design(db, 'Members', [['MemberID', 'text', 5], ['FullName', 'text', 40], ['Age', 'number', 'byte'], ['Joined', 'date'], ['Dues', 'currency'], ['Active', 'yesno']], 'MemberID'), 'Members', [
    { MemberID: 'D001', FullName: 'Chiamaka Obi', Age: '16', Joined: '15/01/2026', Dues: '2000', Active: 'Yes' },
    { MemberID: 'D002', FullName: 'Musa Danladi', Age: '15', Joined: '03/02/2026', Dues: '1500', Active: 'No' },
    { MemberID: 'D003', FullName: 'Tobi Akande', Age: '17', Joined: '20/02/2026', Dues: '2000', Active: 'Yes' },
  ]),
  'm-results': (db) => {
    let d = sql(db, 'Lagos credits', "SELECT Surname, Maths FROM Candidates WHERE State = 'Lagos' AND Maths >= 50 ORDER BY Maths DESC");
    d = qbe(d, 'North and east', ['Candidates'], [col('Candidates.ExamNo'), col('Candidates.Surname'), col('Candidates.State', { criteria: ['Kano', 'Enugu', ''] })]);
    return sql(d, 'English average', 'SELECT AVG(English) FROM Candidates');
  },
  'm-fuel': (db) => {
    let d = qbe(db, 'Big petrol sales', ['Sales'], [col('Sales.SaleNo'), col('Sales.Litres', { criteria: ['>30', '', ''] }), col('Sales.Amount', { sort: 'desc' }), col('Sales.Product', { show: false, criteria: ['PMS', '', ''] })]);
    d = sql(d, 'Pump 1 or diesel', "SELECT SaleNo, Pump, Product FROM Sales WHERE Pump = '1' OR Product = 'AGO'");
    return sql(d, 'Diesel takings', "SELECT SUM(Amount) FROM Sales WHERE Product = 'AGO'");
  },
  'm-orders': (db) => sql(relate(db, 'Customers', 'Orders', 'CustomerID'), 'Ikeja orders',
    "SELECT Name, OrderDate, Amount FROM Customers, Orders WHERE Customers.CustomerID = Orders.CustomerID AND Town = 'Ikeja' ORDER BY OrderDate DESC"),
  'm-farms': (db) => qbe(relate(db, 'Farmers', 'Harvests', 'FarmerID'), 'Maize harvests', ['Farmers', 'Harvests'],
    [col('Farmers.Name'), col('Farmers.Village'), col('Harvests.Bags', { sort: 'desc' }), col('Harvests.Crop', { show: false, criteria: ['Maize', '', ''] })]),
};

describe('every task', () => {
  for (const t of allTasks) {
    it(`${t.title}: not done at the start, done by its solution`, () => {
      expect(checkTask(t, t.start()).done).toBe(false);
      const solve = solutions[t.id];
      expect(solve).toBeDefined();
      const end = (solve as (db: Db) => Db)(t.start());
      expect(missedOf(t, end)).toEqual([]);
    });
  }
  it('has a solution for each task and no more', () => {
    expect(Object.keys(solutions).sort()).toEqual(allTasks.map((t) => t.id).sort());
  });
});

describe('near misses do not pass', () => {
  const missed = (id: string, db: Db) => missedOf(task(id), db);

  it('a phone number made a Number', () => {
    const db = design(task('design').start(), 'Teachers', [['TeacherID', 'autonumber'], ['Surname', 'text'], ['Phone', 'number'], ['Salary', 'currency'], ['DateEmployed', 'date'], ['FullTime', 'yesno']]);
    expect(missed('design', db)).toEqual(['Teachers has a field Phone of type Text']);
  });

  it('a size left at its default', () => {
    expect(missed('size', ok(setTextSize(task('size').start(), 'Students', 3, 1)))).toEqual(['Students has a field Class of type Text, field size 3', 'Students has a field Score of type Number, field size Byte']);
  });

  it('a sort without the filter, and a filter without the sort', () => {
    const start = task('sort').start();
    expect(missed('sort', ok(setSort(start, 'Students', { field: 'Score', desc: true })))).toHaveLength(1);
    expect(missed('sort', ok(setFilter(start, 'Students', 'Class', 'eq', 'SS2')))).toHaveLength(1);
    expect(missed('sort', ok(setSort(ok(setFilter(start, 'Students', 'Class', 'eq', 'SS2')), 'Students', { field: 'Score', desc: false })))).toHaveLength(1);
  });

  it('AND where OR was asked (both criteria on one row)', () => {
    const db = qbe(qbe(task('andor').start(), 'Girls owing', ['Students'], [col('Students.Surname'), col('Students.Class'), col('Students.Gender', { show: false, criteria: ['F', '', ''] }), col('Students.FeesPaid', { show: false, criteria: ['No', '', ''] })]),
      'Needs help', ['Students'], [col('Students.Surname'), col('Students.Class', { criteria: ['SS1', '', ''] }), col('Students.Score', { criteria: ['<50', '', ''] })]);
    expect(missed('andor', db)).toEqual(['A query named Needs help gives the surname, class and score of every student under 50 or in SS1']);
  });

  it('a query that names the records it should have found', () => {
    const db = sql(task('sql').start(), 'Top scorers', "SELECT StudentID, Surname, Score FROM Students WHERE StudentID IN ('S006', 'S003', 'S008', 'S001') ORDER BY Score DESC");
    expect(missed('sql', db)).toHaveLength(1);
  });

  it('the answers typed into a table and a query that reads them', () => {
    let db = design(task('sql').start(), 'Answer', [['StudentID', 'text', 5], ['Surname', 'text', 30], ['Score', 'number', 'byte']]);
    db = records(db, 'Answer', [['S006', 'Okon', '91'], ['S003', 'Adeyemi', '85'], ['S008', 'Nwosu', '77'], ['S001', 'Okafor', '72']].map(([a, b, c]) => ({ StudentID: a as string, Surname: b as string, Score: c as string })));
    db = sql(db, 'Top scorers', 'SELECT * FROM Answer ORDER BY Score DESC');
    expect(missed('sql', db)).toEqual(['A query named Top scorers gives the ID, surname and score of every student with 70 or more, highest score first']);
  });

  it('the records changed until a query gives the answer', () => {
    // Every student under 70 deleted: SELECT * now "gives" the top scorers.
    let db = task('sql').start();
    for (let i = tableOf(db, 'Students')!.rows.length - 1; i >= 0; i--) if ((tableOf(db, 'Students')!.rows[i]![6] as number) < 70) db = { ...db, tables: [{ ...tableOf(db, 'Students')!, rows: tableOf(db, 'Students')!.rows.filter((_, j) => j !== i) }] };
    db = sql(db, 'Top scorers', 'SELECT StudentID, Surname, Score FROM Students ORDER BY Score DESC');
    expect(missed('sql', db)).toContain('Students still holds its records as they were given');
  });

  it('the order wrong, a column missing, a query under another name', () => {
    const t = task('sql');
    expect(missed('sql', sql(t.start(), 'Top scorers', 'SELECT StudentID, Surname, Score FROM Students WHERE Score >= 70 ORDER BY Score'))).toHaveLength(1);
    expect(missed('sql', sql(t.start(), 'Top scorers', 'SELECT StudentID, Score FROM Students WHERE Score >= 70 ORDER BY Score DESC'))).toHaveLength(1);
    expect(missed('sql', sql(t.start(), 'Best', 'SELECT StudentID, Surname, Score FROM Students WHERE Score >= 70 ORDER BY Score DESC'))).toHaveLength(1);
    expect(missed('sql', sql(t.start(), 'Top scorers', 'SELECT StudentID, Surname, Score FROM Students WHERE Score > 70 ORDER BY Score DESC'))).toHaveLength(1);
    // The columns in another order are the same answer.
    expect(missed('sql', sql(t.start(), 'top scorers', 'SELECT Score, Surname, StudentID FROM Students WHERE Score >= 70 ORDER BY Score DESC'))).toEqual([]);
  });

  it('a count typed into the query', () => {
    expect(missed('totals', sql(task('totals').start(), 'SS2 summary', 'SELECT 4, 63'))).toHaveLength(1);
  });

  it('a join with no relationship to match the records', () => {
    const db = qbe({ ...task('join').start(), rels: [] }, 'Form teachers', ['Students', 'Classes'], [col('Students.Surname', { sort: 'asc' }), col('Classes.FormTeacher')]);
    expect(missed('join', db)).toHaveLength(1);
  });

  it('a relationship without referential integrity', () => {
    let db = task('relate').start();
    db = ok(setValue(db, 'Students', rowOf(db, 'Students', 'StudentID', 'S007'), 4, 'SS2'));
    db = ok(addRel(db, { parent: 'Classes', parentField: '', child: 'Students', childField: 'Class', enforce: false }));
    expect(missed('relate', db)).toEqual(['Classes is joined to Students by the foreign key Students.Class, with referential integrity enforced']);
  });

  it('a record typed with a slip', () => {
    const db = records(task('records').start(), 'Students', [{ StudentID: 'S010', Surname: 'Yusuf', FirstName: 'Sani', Gender: 'M', Class: 'SS3', DateOfBirth: '04/03/2008', Score: '53', FeesPaid: 'No' }]);
    expect(missed('records', db)).toHaveLength(1);
  });

  it('the key left off in a design that is otherwise right', () => {
    const t = masterySlots[0]![1]!;
    const db = records(design(t.start(), 'Members', [['MemberID', 'text', 5], ['FullName', 'text', 40], ['Age', 'number', 'byte'], ['Joined', 'date'], ['Dues', 'currency'], ['Active', 'yesno']]), 'Members', [
      { MemberID: 'D001', FullName: 'Chiamaka Obi', Age: '16', Joined: '15/01/2026', Dues: '2000', Active: 'Yes' },
      { MemberID: 'D002', FullName: 'Musa Danladi', Age: '15', Joined: '03/02/2026', Dues: '1500', Active: 'No' },
      { MemberID: 'D003', FullName: 'Tobi Akande', Age: '17', Joined: '20/02/2026', Dues: '2000', Active: 'Yes' },
    ]);
    expect(missed('m-club', db)).toEqual(['MemberID is the primary key of Members']);
  });
});

describe('the mastery check', () => {
  it('gives the other version of every task on a retake', () => {
    const a = masteryFor(0).map((t) => t.id);
    const b = masteryFor(1).map((t) => t.id);
    expect(a).toHaveLength(3);
    expect(a.every((id, i) => id !== b[i])).toBe(true);
    expect(masteryFor(2).map((t) => t.id)).toEqual(a);
  });
  it('asks nothing it has shown how to do, and has no how', () => {
    for (const t of masterySlots.flat()) expect(t.how).toEqual([]);
    const seen = new Set([...guided, ...practice].map((t) => t.id));
    for (const t of masterySlots.flat()) expect(seen.has(t.id)).toBe(false);
  });
});
