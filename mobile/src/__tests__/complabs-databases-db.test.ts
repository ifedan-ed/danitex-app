// Ported from web/src/complabs/databases/db.test.ts (the same cases against the app's copy of the logic).
import {
  addField, addRel, clearKey, createQuery, createTable, deleteField, deleteRecord, deleteRel, deleteTable, failed, field, insert, newDb, parseCell, parseDate,
  renameField, setFilter, setKey, setNumSize, setSort, setTextSize, setType, setValue, show, shownRows, tableFrom, tableOf, type Db, type Done,
} from '@/features/labs/computer/databases/db';
import { emptyGrid } from '@/features/labs/computer/databases/qbe';

// Unwraps an operation that must succeed.
const ok = (r: Done<Db>): Db => { if (failed(r)) throw new Error(r); return r; };
const no = (r: Done<Db>): string => { if (!failed(r)) throw new Error('was allowed'); return r; };

const people = () => newDb('Test', [tableFrom('People', [field('ID', 'text', 4), field('Name', 'text', 10), field('Age', 'number', 'byte'), field('Phone', 'text', 11)], 'ID', [
  ['P1', 'Ada', 15, '08031234567'], ['P2', 'Bayo', 16, '07012345678'],
])]);

describe('values as each data type keeps them', () => {
  const f = (t: Parameters<typeof field>[1], s?: Parameters<typeof field>[2]) => field('X', t, s);
  it('reads dates day first and refuses dates that are not', () => {
    expect(parseDate('03/04/2008')).toBe('2008-04-03');
    expect(parseDate('3/4/2008')).toBe('2008-04-03');
    expect(parseDate('2008-04-03')).toBe('2008-04-03');
    expect(parseDate('31/02/2009')).toBeNull();
    expect(parseDate('29/02/2008')).toBe('2008-02-29');
    expect(parseDate('yesterday')).toBeNull();
  });
  it('keeps each type and says why a value does not fit', () => {
    expect(parseCell(f('text', 3), 'SS2')).toEqual({ ok: true, v: 'SS2' });
    expect(parseCell(f('text', 3), 'SS2A')).toMatchObject({ ok: false, why: expect.stringMatching(/at most 3 characters/) });
    expect(parseCell(f('number', 'byte'), '255')).toEqual({ ok: true, v: 255 });
    expect(parseCell(f('number', 'byte'), '256')).toMatchObject({ ok: false, why: expect.stringMatching(/0 to 255/) });
    expect(parseCell(f('number', 'long'), '12.5')).toMatchObject({ ok: false, why: expect.stringMatching(/whole numbers only.*Double/) });
    expect(parseCell(f('number', 'double'), '12.5')).toEqual({ ok: true, v: 12.5 });
    expect(parseCell(f('number'), 'twelve')).toMatchObject({ ok: false });
    expect(parseCell(f('currency'), '₦1,500.50')).toEqual({ ok: true, v: 1500.5 });
    expect(parseCell(f('yesno'), 'Yes')).toEqual({ ok: true, v: 1 });
    expect(parseCell(f('yesno'), '')).toEqual({ ok: true, v: 0 });
    expect(parseCell(f('autonumber'), '3')).toMatchObject({ ok: false, why: expect.stringMatching(/fills it in itself/) });
    expect(parseCell(f('date'), '14/13/2009')).toMatchObject({ ok: false });
  });
  it('shows money with the naira sign, dates day first, Yes and No', () => {
    expect(show(f('currency'), 1500.5)).toBe('₦1,500.50');
    expect(show(f('date'), '2009-03-14')).toBe('14/03/2009');
    expect(show(f('yesno'), 1)).toBe('Yes');
    expect(show(f('number'), 0.1 + 0.2)).toBe('0.3');
    expect(show(f('text'), null)).toBe('');
  });
});

describe('designing a table', () => {
  it('makes a table and its fields, refusing names Access refuses', () => {
    let db = ok(createTable(newDb('T'), 'Teachers'));
    expect(no(createTable(db, 'teachers'))).toMatch(/already a table called Teachers/);
    expect(no(createTable(db, 'A.B'))).toMatch(/cannot have \./);
    db = ok(addField(db, 'Teachers', 'TeacherID', 'autonumber'));
    db = ok(addField(db, 'Teachers', 'Surname', 'text'));
    expect(no(addField(db, 'Teachers', 'surname', 'text'))).toMatch(/already has a field called surname/);
    expect(no(addField(db, 'Teachers', 'Other', 'autonumber'))).toMatch(/only one/);
    expect(no(createQuery(db, 'Teachers', emptyGrid()))).toMatch(/already a table called Teachers/);
    expect(tableOf(db, 'teachers')?.fields.map((x) => [x.name, x.type, x.size])).toEqual([['TeacherID', 'autonumber', 255], ['Surname', 'text', 255]]);
  });

  it('numbers the records when an AutoNumber is added, and gives the next number to a new record', () => {
    let db = ok(addField(people(), 'People', 'No', 'autonumber'));
    expect(tableOf(db, 'People')?.rows.map((r) => r[4])).toEqual([1, 2]);
    db = ok(insert(db, 'People', { ID: 'P3', Name: 'Chi' }));
    expect(tableOf(db, 'People')?.rows[2]?.[4]).toBe(3);
    expect(no(setType(db, 'People', 2, 'autonumber'))).toMatch(/once the table has records/);
  });

  it('converts a field to another type only when nothing is lost or changed', () => {
    const db = people();
    expect(no(setType(db, 'People', 3, 'number'))).toMatch(/08031234567, would become the number 8031234567.*kept as Text/);
    expect(no(setType(db, 'People', 1, 'number'))).toMatch(/Ada” is not a number/);
    const asText = ok(setType(db, 'People', 2, 'text'));
    expect(tableOf(asText, 'People')?.rows[0]?.[2]).toBe('15');
    const back = ok(setType(asText, 'People', 2, 'number'));
    expect(tableOf(back, 'People')?.rows[0]?.[2]).toBe(15);
    expect(tableOf(ok(setType(db, 'People', 2, 'currency')), 'People')?.rows[1]?.[2]).toBe(16);
  });

  it('refuses a field size too small for what is there', () => {
    expect(no(setTextSize(people(), 'People', 0, 1))).toMatch(/at most 1 character.*“P1” has 2/);
    expect(no(setTextSize(people(), 'People', 0, 300))).toMatch(/1 to 255/);
    expect(tableOf(ok(setTextSize(people(), 'People', 1, 4)), 'People')?.fields[1]?.size).toBe(4);
    const big = ok(setValue(ok(setNumSize(people(), 'People', 2, 'integer')), 'People', 0, 2, '300'));
    expect(no(setNumSize(big, 'People', 2, 'byte'))).toMatch(/0 to 255: 300 does not fit/);
  });

  it('sets a primary key only on a field whose values are all there and all different', () => {
    const t = tableFrom('S', [field('ID', 'text', 4), field('Name', 'text', 10), field('Paid', 'yesno')], null, [['A1', 'Ada', true], ['A1', 'Bayo', false], ['', 'Chi', false]]);
    let db = newDb('T', [t]);
    expect(no(setKey(db, 'S', 0))).toMatch(/A1 is the ID of record 1 and of record 2/);
    db = ok(setValue(db, 'S', 1, 0, 'A2'));
    expect(no(setKey(db, 'S', 0))).toMatch(/record 3 has no ID/);
    db = ok(setValue(db, 'S', 2, 0, 'A3'));
    expect(no(setKey(db, 'S', 2))).toMatch(/Yes\/No field has only two values/);
    db = ok(setKey(db, 'S', 0));
    expect(tableOf(db, 'S')?.key).toBe('ID');
    expect(no(setValue(db, 'S', 1, 0, 'a1'))).toMatch(/already the ID of record 1/);
    expect(no(setValue(db, 'S', 1, 0, ''))).toMatch(/every record must have one/);
    expect(no(insert(db, 'S', { Name: 'Dayo' }))).toMatch(/every record must have one/);
    expect(tableOf(ok(clearKey(db, 'S')), 'S')?.key).toBeNull();
  });

  it('renames and deletes fields, taking the key and the datasheet\'s sort with them', () => {
    let db = ok(setSort(people(), 'People', { field: 'Age', desc: true }));
    db = ok(renameField(db, 'People', 0, 'PersonID'));
    expect(tableOf(db, 'People')?.key).toBe('PersonID');
    db = ok(renameField(db, 'People', 2, 'Years'));
    expect(tableOf(db, 'People')?.sort).toEqual({ field: 'Years', desc: true });
    db = ok(deleteField(db, 'People', 2));
    expect(tableOf(db, 'People')?.sort).toBeNull();
    expect(tableOf(db, 'People')?.rows[0]).toEqual(['P1', 'Ada', '08031234567']);
    expect(no(renameField(db, 'People', 1, 'personid'))).toMatch(/already has a field/);
  });
});

describe('records, the datasheet and relationships', () => {
  const school = () => newDb('S', [
    tableFrom('Classes', [field('Code', 'text', 3), field('Teacher', 'text', 20)], 'Code', [['SS1', 'Mrs A'], ['SS2', 'Mr B']]),
    tableFrom('Students', [field('ID', 'autonumber'), field('Name', 'text', 20), field('Class', 'text', 3), field('Score', 'number', 'byte')], 'ID', [
      [null, 'Ada', 'SS1', 70], [null, 'Bayo', 'SS2', 55], [null, 'Chi', 'SS1', 82], [null, 'dayo', 'SS2', 40], [null, 'Eze', null, 61],
    ]),
  ]);

  it('filters and sorts what the datasheet shows, never the records', () => {
    let db = ok(setFilter(school(), 'Students', 'Class', 'eq', 'SS1'));
    expect(shownRows(tableOf(db, 'Students')!)).toEqual([0, 2]);
    db = ok(setSort(db, 'Students', { field: 'Score', desc: true }));
    expect(shownRows(tableOf(db, 'Students')!)).toEqual([2, 0]);
    db = ok(setFilter(db, 'Students', 'Score', 'lt', '60'));
    expect(shownRows(tableOf(db, 'Students')!)).toEqual([1, 3]);
    expect(no(setFilter(db, 'Students', 'Score', 'gt', 'many'))).toMatch(/not a number/);
    db = ok(setFilter(ok(setSort(db, 'Students', { field: 'Name', desc: false })), 'Students', 'Name', 'begins', 'D'));
    expect(shownRows(tableOf(db, 'Students')!)).toEqual([3]);
    db = ok(setFilter(db, 'Students', 'Name', 'contains', 'a'));
    // Capitals do not matter in a datasheet's sort, as in Access: dayo comes after Bayo.
    expect(shownRows(tableOf(db, 'Students')!)).toEqual([0, 1, 3]);
    expect(tableOf(db, 'Students')?.rows).toHaveLength(5);
  });

  it('joins a table\'s key to a foreign key of the same type, and keeps them matching', () => {
    let db = school();
    expect(no(addRel(db, { parent: 'Students', parentField: '', child: 'Classes', childField: 'Teacher', enforce: true }))).toMatch(/AutoNumber.*Long Integer/);
    expect(no(addRel(db, { parent: 'Classes', parentField: '', child: 'Students', childField: 'Score', enforce: true }))).toMatch(/same type/);
    expect(no(addRel(db, { parent: 'Classes', parentField: '', child: 'Students', childField: 'ID', enforce: false }))).toMatch(/own primary key/);
    db = ok(setValue(db, 'Students', 3, 2, 'SS9'));
    expect(no(addRel(db, { parent: 'Classes', parentField: '', child: 'Students', childField: 'Class', enforce: true }))).toMatch(/record 4 \(4\) has Class SS9.*cannot be enforced/);
    db = ok(setValue(db, 'Students', 3, 2, 'SS2'));
    db = ok(addRel(db, { parent: 'Classes', parentField: '', child: 'Students', childField: 'Class', enforce: true }));
    expect(db.rels).toEqual([{ parent: 'Classes', parentField: 'Code', child: 'Students', childField: 'Class', enforce: true }]);
    expect(no(addRel(db, { parent: 'Classes', parentField: '', child: 'Students', childField: 'Class', enforce: true }))).toMatch(/already joined/);
    // Every foreign key must be a key of the other table, or empty.
    expect(no(setValue(db, 'Students', 0, 2, 'SS3'))).toMatch(/no Classes record with Code SS3/);
    expect(no(insert(db, 'Students', { Name: 'Femi', Class: 'SS4' }))).toMatch(/no Classes record/);
    db = ok(insert(db, 'Students', { Name: 'Femi', Class: '' }));
    // A key that records refer to can be neither changed nor deleted.
    expect(no(setValue(db, 'Classes', 0, 0, 'JS1'))).toMatch(/2 Students records refer to Code SS1/);
    expect(no(deleteRecord(db, 'Classes', 1))).toMatch(/cannot be deleted/);
    // Nor can the joined fields' design change while they are joined.
    expect(no(setType(db, 'Students', 2, 'number'))).toMatch(/delete the relationship first/);
    expect(no(deleteField(db, 'Classes', 0))).toMatch(/delete the relationship first/);
    expect(no(deleteTable(db, 'Classes'))).toMatch(/delete the relationship first/);
    expect(no(clearKey(db, 'Classes'))).toMatch(/delete the relationship first/);
    db = ok(deleteRel(db, 0));
    expect(tableOf(ok(deleteRecord(db, 'Classes', 1)), 'Classes')?.rows).toHaveLength(1);
  });

  it('allows anything when referential integrity is not enforced', () => {
    const db = ok(addRel(school(), { parent: 'Classes', parentField: '', child: 'Students', childField: 'Class', enforce: false }));
    expect(failed(setValue(db, 'Students', 0, 2, 'SS7'))).toBe(false);
  });
});
