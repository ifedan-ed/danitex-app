// Ported from web/src/complabs/databases/sql.test.ts. The website's test runs
// every query in both this engine and the real SQLite (sql.js) and compares;
// the app has no SQLite, so here the same engine is held to the rows SQLite
// gave there, and to the same refusals.
import { run, runSafe } from '@/features/labs/computer/databases/sql';
import { guided, practice } from '@/features/labs/computer/databases/tasks';

const school = () => guided.find((t) => t.id === 'sort')!.start();
const related = () => guided.find((t) => t.id === 'join')!.start();
const shop = () => practice.find((t) => t.id === 'shop')!.start();
const rows = (db: ReturnType<typeof school>, sql: string) => run(db, sql).rows;
const err = (sql: string) => { const r = runSafe(school(), sql); if (r.ok) throw new Error(`ran: ${sql}`); return r.error; };

describe('the lab\'s SQL', () => {
  it('chooses, sorts and totals as SQLite does', () => {
    expect(rows(school(), 'SELECT StudentID, Surname, Score FROM Students WHERE Score >= 70 ORDER BY Score DESC')).toEqual([['S006', 'Okon', 91], ['S003', 'Adeyemi', 85], ['S008', 'Nwosu', 77], ['S001', 'Okafor', 72]]);
    expect(rows(school(), "SELECT Surname FROM Students WHERE Class = 'ss2'")).toEqual([]);
    expect(rows(school(), "SELECT Surname FROM Students WHERE Surname LIKE 'o%' ORDER BY Surname")).toEqual([['Okafor'], ['Okon']]);
    expect(rows(school(), "SELECT Surname FROM Students WHERE Score = '72'")).toEqual([['Okafor']]);
    expect(rows(school(), 'SELECT Surname FROM Students WHERE Class = "SS3" ORDER BY Surname')).toEqual([['Adeyemi'], ['Okon'], ['Yusuf']]);
    expect(rows(school(), "SELECT COUNT(*), AVG(Score) FROM Students WHERE Class = 'SS2'")).toEqual([[4, 63]]);
    expect(rows(school(), 'SELECT Class, COUNT(*) FROM Students GROUP BY Class ORDER BY Class')).toEqual([['SS1', 3], ['SS2', 4], ['SS3', 3]]);
    expect(rows(school(), "SELECT COUNT(*), SUM(Score) FROM Students WHERE Class = 'SS9'")).toEqual([[0, null]]);
    expect(rows(school(), "SELECT Score / 2, Score / 2.0 FROM Students WHERE StudentID = 'S004'")).toEqual([[32, 32]]);
    expect(rows(school(), "SELECT Score / 2, Score / 2.0 FROM Students WHERE StudentID = 'S005'")).toEqual([[23, 23.5]]);
    expect(rows(school(), "SELECT Score / 2 FROM Students WHERE StudentID = 'S001'")).toEqual([[36]]);
    expect(rows(school(), "SELECT Score / 2 FROM Students WHERE StudentID = 'S005'")).toEqual([[23]]);
    expect(rows(shop(), "SELECT Item FROM Products WHERE Price > '300' ORDER BY Price")).toEqual([['Malt drink'], ['Orange juice'], ['Bread']]);
    expect(rows(related(), "SELECT Surname, FormTeacher FROM Students, Classes WHERE Students.Class = Classes.ClassCode AND Room = 'Lab 2' ORDER BY Surname")).toEqual([['Adeyemi', 'Mrs Ibrahim'], ['Okon', 'Mrs Ibrahim'], ['Yusuf', 'Mrs Ibrahim']]);
  });

  it('refuses mistakes, and what is not in the lab, in plain words', () => {
    expect(err('SELECT Surnme FROM Students')).toMatch(/There is no field called Surnme/);
    expect(err('SELECT Surname FROM Students WHERE Class = SS2')).toMatch(/put it in single quotes: 'SS2'/);
    expect(err('SELECT Surname, FROM Students')).toMatch(/comma after the last column/);
    expect(err('SELECT Surname FROM Students WHERE COUNT(*) > 2')).toMatch(/COUNT cannot go in WHERE/);
    expect(err("INSERT INTO Students (StudentID) VALUES ('S099')")).toMatch(/INSERT adds records/);
    expect(err('SELECT Class, COUNT(*) FROM Students GROUP BY Class HAVING COUNT(*) > 3')).toMatch(/HAVING is not in this lab/);
    expect(err('SELECT Surname, MAX(Score) FROM Students')).toMatch(/add GROUP BY Surname/);
  });
});
