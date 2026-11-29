// Copied from web/src/complabs/databases/db.ts; keep the two in step.
// The database of the databases lab, as a desktop DBMS (Microsoft Access,
// which school computer rooms and the WAEC and NECO papers use) keeps one:
// tables with a design (fields, data types, field sizes, a primary key)
// and records, relationships between tables, and saved queries. Every
// operation returns a new database or the reason it cannot be done, in the
// words shown to the learner, so a refusal teaches. No React here.
//
// Queries are run by sql.ts on this same structure; the query-by-example
// grid (qbe.ts) is compiled to SQL and run by the same engine.

export type DataType = 'text' | 'number' | 'date' | 'yesno' | 'currency' | 'autonumber';
// A Number field's size, as Access names them. Single and Decimal are left
// out: Byte, Integer, Long Integer and Double are the ones taught.
export type NumSize = 'byte' | 'integer' | 'long' | 'double';

export const typeNames: Record<DataType, string> = {
  text: 'Text', number: 'Number', date: 'Date/Time', yesno: 'Yes/No', currency: 'Currency', autonumber: 'AutoNumber',
};
export const dataTypes = Object.keys(typeNames) as DataType[];
export const sizeNames: Record<NumSize, string> = { byte: 'Byte', integer: 'Integer', long: 'Long Integer', double: 'Double' };
export const numSizes = Object.keys(sizeNames) as NumSize[];
// The whole numbers each size holds; Double holds any number.
const ranges: Record<Exclude<NumSize, 'double'>, [number, number]> = { byte: [0, 255], integer: [-32768, 32767], long: [-2147483648, 2147483647] };
// A Text field holds at most 255 characters (Access's Short Text).
export const MAX_TEXT = 255;

export interface Field {
  name: string;
  type: DataType;
  // A Text field's most characters; ignored for other types.
  size: number;
  // A Number field's size; ignored for other types.
  num: NumSize;
}

// What a record holds in a field. Text: the text; Number, Currency and
// AutoNumber: the number; Date/Time: the date as yyyy-mm-dd (so dates sort
// and compare as text, as SQLite keeps them); Yes/No: 1 or 0. Empty is null.
export type Cell = string | number | null;

export interface Sort { field: string; desc: boolean }
export type FilterOp = 'eq' | 'ne' | 'lt' | 'gt' | 'begins' | 'contains';
export const filterNames: Record<FilterOp, string> = {
  eq: 'Equals', ne: 'Does not equal', lt: 'Less than', gt: 'Greater than', begins: 'Begins with', contains: 'Contains',
};
export interface Filter { field: string; op: FilterOp; value: Cell }

export interface Table {
  name: string;
  fields: Field[];
  // The primary key's field name, or none.
  key: string | null;
  // Each record's values, in the fields' order.
  rows: Cell[][];
  // The next AutoNumber to give.
  nextId: number;
  // The datasheet's sort and filter: they change what is shown, never the records.
  sort: Sort | null;
  filter: Filter | null;
}

// A one-to-many relationship: the parent table's primary key joined to a
// foreign key in the child table.
export interface Rel { parent: string; parentField: string; child: string; childField: string; enforce: boolean }

// One column of the query-by-example grid: a field ("Table.Field"), its
// sort, whether it is shown, and its criteria on the Criteria row and the
// two "or" rows under it.
export interface GridCol { field: string; sort: '' | 'asc' | 'desc'; show: boolean; criteria: [string, string, string] }
export interface Grid { tables: string[]; cols: GridCol[] }
// A saved query. Made in Design view it has its grid, and its SQL is the
// grid's; written in SQL view it has only the SQL.
export interface Query { name: string; grid: Grid | null; sql: string }

// What the program opens on, for a task's start: not part of what is checked.
export type Open =
  | { kind: 'table'; name: string; view: 'design' | 'datasheet' | 'form' }
  | { kind: 'query'; name: string; view: 'design' | 'sql' | 'datasheet' }
  | { kind: 'rels' };

export interface Db { name: string; tables: Table[]; rels: Rel[]; queries: Query[]; open?: Open }

export type Done<T> = T | string;
export const failed = <T>(r: Done<T>): r is string => typeof r === 'string';

// --------------------------------------------------------------- names

// Names are not case sensitive, as in Access.
export const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const tableOf = (db: Db, name: string) => db.tables.find((t) => same(t.name, name));
export const queryOf = (db: Db, name: string) => db.queries.find((q) => same(q.name, name));
export const fieldIndex = (t: Table, name: string) => t.fields.findIndex((f) => same(f.name, name));
export const fieldOf = (t: Table, name: string): Field | undefined => t.fields[fieldIndex(t, name)];

// Why a name cannot be used for a table, a query or a field, or null.
// Access's rules: at most 64 characters, none of . ! ` [ ], not starting with a space.
export function nameFault(name: string, what: string): string | null {
  if (name.trim() === '') return `Give the ${what} a name.`;
  if (name.length > 64) return `A ${what} name has at most 64 characters.`;
  if (/^\s/.test(name)) return `A ${what} name cannot begin with a space.`;
  const bad = /[.!`[\]]/.exec(name);
  if (bad) return `A ${what} name cannot have ${bad[0]} in it: . ! \` [ and ] are kept for the database's own use.`;
  return null;
}

function objectNameFault(db: Db, name: string, what: 'table' | 'query', except?: string): string | null {
  const fault = nameFault(name, what);
  if (fault) return fault;
  const clash = db.tables.find((t) => same(t.name, name) && !(except && same(except, t.name))) ?? db.queries.find((q) => same(q.name, name) && !(except && same(except, q.name)));
  if (clash) return `There is already a ${db.tables.includes(clash as Table) ? 'table' : 'query'} called ${clash.name}: tables and queries need different names.`;
  return null;
}

// ---------------------------------------------------------------- values

const pad = (n: number) => String(n).padStart(2, '0');

// A date typed day first (14/03/2009, as dates are written in Nigeria) or
// year first (2009-03-14), as yyyy-mm-dd; or null when it is not a date.
export function parseDate(text: string): string | null {
  const s = text.trim();
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  let d: number, mo: number, y: number;
  if (m) { d = Number(m[1]); mo = Number(m[2]); y = Number(m[3]); }
  else if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) { y = Number(m[1]); mo = Number(m[2]); d = Number(m[3]); }
  else return null;
  const at = new Date(Date.UTC(y, mo - 1, d));
  if (at.getUTCFullYear() !== y || at.getUTCMonth() !== mo - 1 || at.getUTCDate() !== d || y < 100) return null;
  return `${y}-${pad(mo)}-${pad(d)}`;
}
export const showDate = (iso: string) => { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };

const withCommas = (s: string) => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export function naira(n: number): string {
  const [whole, frac] = Math.abs(n).toFixed(2).split('.');
  return `${n < 0 ? '-' : ''}₦${withCommas(whole as string)}.${frac}`;
}
// A number as a datasheet shows it: no thousands commas, at most 15 significant figures.
export const showNumber = (n: number) => String(Number(n.toPrecision(15)));

// What a field's value looks like in a datasheet.
export function show(f: Pick<Field, 'type'>, v: Cell): string {
  if (v === null) return '';
  switch (f.type) {
    case 'currency': return typeof v === 'number' ? naira(v) : String(v);
    case 'date': return typeof v === 'string' ? showDate(v) : String(v);
    case 'yesno': return v === 1 ? 'Yes' : 'No';
    case 'text': return String(v);
    default: return typeof v === 'number' ? showNumber(v) : String(v);
  }
}

// A number as typed, with thousands commas and a naira sign allowed, or null.
function parseNumber(text: string, money: boolean): number | null {
  let s = text.trim().replace(/,/g, '');
  if (money) s = s.replace(/^₦|^N(?=\d)/, '');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  return Number(s);
}

export type Parsed = { ok: true; v: Cell } | { ok: false; why: string };

// What the learner typed, as the value a field keeps, or why it does not fit.
export function parseCell(f: Field, text: string): Parsed {
  const s = text.trim();
  if (f.type === 'autonumber') return { ok: false, why: `${f.name} is an AutoNumber: the database fills it in itself, 1, 2, 3 and so on, and it cannot be typed.` };
  if (f.type === 'yesno') {
    const k = s.toLowerCase();
    if (['yes', 'true', '1', '-1', 'on'].includes(k)) return { ok: true, v: 1 };
    if (['no', 'false', '0', 'off', ''].includes(k)) return { ok: true, v: 0 };
    return { ok: false, why: `${f.name} is a Yes/No field: it holds only Yes or No (tick the box for Yes).` };
  }
  if (s === '') return { ok: true, v: null };
  switch (f.type) {
    case 'text':
      if (s.length > f.size) return { ok: false, why: `${f.name} holds at most ${f.size} character${f.size === 1 ? '' : 's'} (its field size); “${s}” has ${s.length}.` };
      return { ok: true, v: s };
    case 'date': {
      const d = parseDate(s);
      return d ? { ok: true, v: d } : { ok: false, why: `${f.name} is a Date/Time field: type a real date, day first, as 14/03/2009.` };
    }
    case 'currency': {
      const n = parseNumber(s, true);
      return n === null ? { ok: false, why: `${f.name} is a Currency field: type an amount of money, such as 1500 or 1,500.50.` } : { ok: true, v: Math.round(n * 10000) / 10000 };
    }
    case 'number': {
      const n = parseNumber(s, false);
      if (n === null) return { ok: false, why: `${f.name} is a Number field: “${s}” is not a number.` };
      return fits(f, n);
    }
  }
}

// Whether a number fits a Number field's size. Access would round 12.5 into
// a Long Integer without a word; here it is refused, so the size is learnt.
function fits(f: Field, n: number): Parsed {
  if (f.num === 'double') return { ok: true, v: n };
  const [lo, hi] = ranges[f.num];
  if (!Number.isInteger(n)) return { ok: false, why: `${f.name} is a ${sizeNames[f.num]}, which holds whole numbers only: ${showNumber(n)} would be rounded. A number with a fraction needs the size Double.` };
  if (n < lo || n > hi) return { ok: false, why: `${f.name} is a ${sizeNames[f.num]}, which holds ${lo} to ${hi}: ${n} does not fit.` };
  return { ok: true, v: n };
}

// -------------------------------------------------------------- the design

export const field = (name: string, type: DataType, size?: number | NumSize): Field => ({
  name, type, size: typeof size === 'number' ? size : MAX_TEXT, num: typeof size === 'string' ? size : 'long',
});

export function newDb(name: string, tables: Table[] = [], rels: Rel[] = [], queries: Query[] = []): Db {
  return { name, tables, rels, queries };
}

// A table made directly (for a task's start), with its records given as the
// learner would type them. A record that would be refused throws: a task's
// start must be a database the program itself could have made.
export function tableFrom(name: string, fields: Field[], key: string | null, records: readonly (readonly (string | number | boolean | null)[])[] = []): Table {
  let t: Table = { name, fields, key: null, rows: [], nextId: 1, sort: null, filter: null };
  for (const r of records) {
    const texts: Record<string, string> = {};
    fields.forEach((f, i) => { if (f.type !== 'autonumber') texts[f.name] = typed(r[i]); });
    const next = insert({ tables: [t], rels: [], queries: [], name: '' }, name, texts);
    if (failed(next)) throw new Error(`${name}: ${next}`);
    t = next.tables[0] as Table;
  }
  return { ...t, key };
}
// A start's records may have a key repeated on purpose (the primary key task), so the key is set after them.
const typed = (v: string | number | boolean | null | undefined) => v === null || v === undefined ? '' : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v);

const putTable = (db: Db, t: Table, at = db.tables.findIndex((x) => same(x.name, t.name))): Db =>
  ({ ...db, tables: at < 0 ? [...db.tables, t] : db.tables.map((x, i) => (i === at ? t : x)) });

export function createTable(db: Db, name: string): Done<Db> {
  const fault = objectNameFault(db, name, 'table');
  if (fault) return fault;
  return putTable(db, { name: name.trim(), fields: [], key: null, rows: [], nextId: 1, sort: null, filter: null });
}

export function deleteTable(db: Db, name: string): Done<Db> {
  const t = tableOf(db, name);
  if (!t) return `There is no table called ${name}.`;
  const rel = db.rels.find((r) => same(r.parent, t.name) || same(r.child, t.name));
  if (rel) return `${t.name} is in a relationship with ${same(rel.parent, t.name) ? rel.child : rel.parent}: delete the relationship first.`;
  return { ...db, tables: db.tables.filter((x) => x !== t) };
}

// The relationships a field of a table is part of.
const relsOn = (db: Db, table: string, fieldName: string) =>
  db.rels.filter((r) => (same(r.parent, table) && same(r.parentField, fieldName)) || (same(r.child, table) && same(r.childField, fieldName)));

export function addField(db: Db, table: string, name: string, type: DataType): Done<Db> {
  const t = tableOf(db, table);
  if (!t) return `There is no table called ${table}.`;
  const fault = nameFault(name, 'field');
  if (fault) return fault;
  if (fieldOf(t, name)) return `${t.name} already has a field called ${name.trim()}: every field in a table needs its own name.`;
  if (type === 'autonumber' && t.fields.some((f) => f.type === 'autonumber')) return `${t.name} already has an AutoNumber field: a table can have only one.`;
  const f = field(name.trim(), type);
  // A new field is empty in every record; a new AutoNumber numbers the records there are, as Access does.
  const rows = t.rows.map((r, i) => [...r, type === 'autonumber' ? i + 1 : type === 'yesno' ? 0 : null]);
  return putTable(db, { ...t, fields: [...t.fields, f], rows, nextId: type === 'autonumber' ? t.rows.length + 1 : t.nextId });
}

export function renameField(db: Db, table: string, at: number, name: string): Done<Db> {
  const t = tableOf(db, table);
  const f = t?.fields[at];
  if (!t || !f) return 'There is no such field.';
  const fault = nameFault(name, 'field');
  if (fault) return fault;
  if (t.fields.some((x, i) => i !== at && same(x.name, name))) return `${t.name} already has a field called ${name.trim()}: every field in a table needs its own name.`;
  const to = name.trim();
  const fields = t.fields.map((x, i) => (i === at ? { ...x, name: to } : x));
  // The key and the relationships follow the field to its new name.
  const rels = db.rels.map((r) => ({
    ...r,
    parentField: same(r.parent, t.name) && same(r.parentField, f.name) ? to : r.parentField,
    childField: same(r.child, t.name) && same(r.childField, f.name) ? to : r.childField,
  }));
  const fixSort = t.sort && same(t.sort.field, f.name) ? { ...t.sort, field: to } : t.sort;
  const fixFilter = t.filter && same(t.filter.field, f.name) ? { ...t.filter, field: to } : t.filter;
  return { ...putTable(db, { ...t, fields, key: t.key && same(t.key, f.name) ? to : t.key, sort: fixSort, filter: fixFilter }), rels };
}

export function deleteField(db: Db, table: string, at: number): Done<Db> {
  const t = tableOf(db, table);
  const f = t?.fields[at];
  if (!t || !f) return 'There is no such field.';
  if (relsOn(db, t.name, f.name).length > 0) return `${f.name} joins ${t.name} to another table: delete the relationship first.`;
  const off = <T extends { field: string }>(s: T | null): T | null => (s && same(s.field, f.name) ? null : s);
  return putTable(db, {
    ...t, fields: t.fields.filter((_, i) => i !== at), rows: t.rows.map((r) => r.filter((_, i) => i !== at)),
    key: t.key && same(t.key, f.name) ? null : t.key, sort: off(t.sort), filter: off(t.filter),
  });
}

// Which record, for a refusal: its number, and its key when it has one.
function recordName(t: Table, row: number): string {
  const k = t.key ? fieldIndex(t, t.key) : -1;
  const kv = k >= 0 ? t.rows[row]?.[k] : null;
  const kf = t.fields[k];
  return `record ${row + 1}${kv !== null && kv !== undefined && kf ? ` (${show(kf, kv)})` : ''}`;
}

// The field changed to a new type or size, every record's value converted;
// or why that cannot be done without losing or changing what is there.
function redesign(db: Db, table: string, at: number, next: Field): Done<Db> {
  const t = tableOf(db, table);
  const f = t?.fields[at];
  if (!t || !f) return 'There is no such field.';
  if (relsOn(db, t.name, f.name).length > 0) return `${f.name} joins ${t.name} to another table, so its data type and size cannot change: delete the relationship first.`;
  if (next.type === 'autonumber' && f.type !== 'autonumber') {
    if (t.rows.length > 0) return `A field cannot become an AutoNumber once the table has records: the database could not number them as it would have.`;
    if (t.fields.some((x, i) => i !== at && x.type === 'autonumber')) return `${t.name} already has an AutoNumber field: a table can have only one.`;
  }
  const rows: Cell[][] = [];
  for (let i = 0; i < t.rows.length; i++) {
    const r = t.rows[i] as Cell[];
    const was = r[at] ?? null;
    let v: Cell = was;
    if (next.type !== 'autonumber' && (was !== null || next.type === 'yesno')) {
      // The value is converted from what it shows, as when it is typed again.
      const text = f.type === 'currency' && typeof was === 'number' ? String(was) : show(f, was);
      // Digits with a leading 0, such as 08031234567, would lose it as a number: refused, so a phone number stays Text.
      if (f.type === 'text' && (next.type === 'number' || next.type === 'currency') && /^0\d+$/.test(text.trim())) {
        return `Not changed: ${recordName(t, i)}'s ${f.name}, ${text.trim()}, would become the number ${Number(text)}. A number that is not for calculating, such as a phone number, is kept as Text.`;
      }
      const got = parseCell({ ...next, name: f.name }, text);
      if (!got.ok) return `Not changed: in ${recordName(t, i)}, ${got.why}`;
      v = got.v;
    }
    rows.push(r.map((x, j) => (j === at ? v : x)));
  }
  const nt = { ...t, fields: t.fields.map((x, j) => (j === at ? { ...next, name: f.name } : x)), rows };
  if (t.key && same(t.key, f.name)) {
    const dup = keyFault(nt, at);
    if (dup) return `Not changed: ${dup}`;
  }
  return putTable(db, nt);
}

export function setType(db: Db, table: string, at: number, type: DataType): Done<Db> {
  const f = tableOf(db, table)?.fields[at];
  if (!f) return 'There is no such field.';
  if (f.type === type) return db;
  return redesign(db, table, at, { ...f, type, size: type === 'text' ? MAX_TEXT : f.size, num: type === 'number' ? 'long' : f.num });
}

export function setTextSize(db: Db, table: string, at: number, size: number): Done<Db> {
  const f = tableOf(db, table)?.fields[at];
  if (!f) return 'There is no such field.';
  if (!Number.isInteger(size) || size < 1 || size > MAX_TEXT) return `A Text field's size is a whole number of characters from 1 to ${MAX_TEXT}.`;
  return redesign(db, table, at, { ...f, size });
}

export function setNumSize(db: Db, table: string, at: number, num: NumSize): Done<Db> {
  const f = tableOf(db, table)?.fields[at];
  if (!f) return 'There is no such field.';
  return redesign(db, table, at, { ...f, num });
}

// Why a field's values cannot be a primary key, or null.
function keyFault(t: Table, at: number): string | null {
  const f = t.fields[at] as Field;
  const seen = new Map<string, number>();
  for (let i = 0; i < t.rows.length; i++) {
    const v = t.rows[i]?.[at] ?? null;
    if (v === null || v === '') return `record ${i + 1} has no ${f.name}. A primary key must have a value in every record.`;
    const k = typeof v === 'string' ? v.toLowerCase() : String(v);
    const before = seen.get(k);
    if (before !== undefined) return `${show(f, v)} is the ${f.name} of record ${before + 1} and of record ${i + 1}. A primary key's values must all be different, so that each one picks out one record.`;
    seen.set(k, i);
  }
  return null;
}

export function setKey(db: Db, table: string, at: number): Done<Db> {
  const t = tableOf(db, table);
  const f = t?.fields[at];
  if (!t || !f) return 'There is no such field.';
  if (t.key && same(t.key, f.name)) return db;
  if (t.key && db.rels.some((r) => same(r.parent, t.name))) return `${t.key} is the key other tables are joined to: delete the relationship first.`;
  if (f.type === 'yesno') return `A Yes/No field has only two values, so it cannot pick out one record: it cannot be a primary key.`;
  const fault = keyFault(t, at);
  if (fault) return `${f.name} cannot be the primary key yet: ${fault}`;
  return putTable(db, { ...t, key: f.name });
}

export function clearKey(db: Db, table: string): Done<Db> {
  const t = tableOf(db, table);
  if (!t) return `There is no table called ${table}.`;
  if (t.key && db.rels.some((r) => same(r.parent, t.name))) return `${t.key} is the key other tables are joined to: delete the relationship first.`;
  return putTable(db, { ...t, key: null });
}

// --------------------------------------------------------------- records

// Why this value in this field of this record breaks the key or a relationship, or null.
function ruleFault(db: Db, t: Table, row: number, at: number, v: Cell): string | null {
  const f = t.fields[at] as Field;
  if (t.key && same(t.key, f.name)) {
    if (v === null || v === '') return `${f.name} is the primary key: every record must have one.`;
    const k = typeof v === 'string' ? v.toLowerCase() : v;
    const other = t.rows.findIndex((r, i) => i !== row && (typeof r[at] === 'string' ? (r[at] as string).toLowerCase() : r[at]) === k);
    if (other >= 0) return `${show(f, v)} is already the ${f.name} of record ${other + 1}. ${f.name} is the primary key, so no two records may share it.`;
  }
  for (const r of db.rels) {
    if (!r.enforce) continue;
    // A foreign key must be the key of a record in the parent table (or empty).
    if (same(r.child, t.name) && same(r.childField, f.name) && v !== null) {
      const p = tableOf(db, r.parent) as Table;
      const pk = fieldIndex(p, r.parentField);
      if (!p.rows.some((pr) => pr[pk] === v)) return `There is no ${p.name} record with ${r.parentField} ${show(f, v)}. Referential integrity is enforced, so ${f.name} must be one of the ${p.name} table's ${r.parentField}s.`;
    }
    // A parent's key that records in the child table refer to cannot change.
    if (same(r.parent, t.name) && same(r.parentField, f.name) && row >= 0) {
      const was = t.rows[row]?.[at] ?? null;
      if (was !== v && countRefs(db, r, was) > 0) return refsFault(db, r, was, 'changed');
    }
  }
  return null;
}

function countRefs(db: Db, r: Rel, key: Cell): number {
  const c = tableOf(db, r.child) as Table;
  const at = fieldIndex(c, r.childField);
  return c.rows.filter((x) => x[at] === key).length;
}
function refsFault(db: Db, r: Rel, key: Cell, done: 'changed' | 'deleted'): string {
  const n = countRefs(db, r, key);
  return `${n} ${r.child} record${n === 1 ? '' : 's'} refer${n === 1 ? 's' : ''} to ${r.parentField} ${String(key)}. Referential integrity is enforced, so it cannot be ${done} while they do.`;
}

// One field of one record set to what was typed.
export function setValue(db: Db, table: string, row: number, at: number, text: string): Done<Db> {
  const t = tableOf(db, table);
  const f = t?.fields[at];
  if (!t || !f || !t.rows[row]) return 'There is no such record.';
  const got = parseCell(f, text);
  if (!got.ok) return got.why;
  const fault = ruleFault(db, t, row, at, got.v);
  if (fault) return fault;
  return putTable(db, { ...t, rows: t.rows.map((r, i) => (i === row ? r.map((x, j) => (j === at ? got.v : x)) : r)) });
}

// A new record from what was typed into each field (by name); the AutoNumber is given.
export function insert(db: Db, table: string, texts: Readonly<Record<string, string>>): Done<Db> {
  const t = tableOf(db, table);
  if (!t) return `There is no table called ${table}.`;
  if (t.fields.length === 0) return `${t.name} has no fields yet: design it first, in Design view.`;
  const row: Cell[] = [];
  for (const f of t.fields) {
    if (f.type === 'autonumber') { row.push(t.nextId); continue; }
    const text = Object.entries(texts).find(([k]) => same(k, f.name))?.[1] ?? '';
    const got = parseCell(f, text);
    if (!got.ok) return got.why;
    row.push(got.v);
  }
  if (row.every((v, i) => v === null || (t.fields[i]?.type === 'yesno' && v === 0) || t.fields[i]?.type === 'autonumber')) return 'The record is empty: type something into it first.';
  const withRow = { ...t, rows: [...t.rows, row] };
  for (let i = 0; i < t.fields.length; i++) {
    const fault = ruleFault(db, withRow, t.rows.length, i, row[i] ?? null);
    if (fault) return fault;
  }
  const auto = t.fields.some((f) => f.type === 'autonumber');
  return putTable(db, { ...withRow, nextId: auto ? t.nextId + 1 : t.nextId });
}

export function deleteRecord(db: Db, table: string, row: number): Done<Db> {
  const t = tableOf(db, table);
  if (!t || !t.rows[row]) return 'There is no such record.';
  for (const r of db.rels) {
    if (!r.enforce || !same(r.parent, t.name)) continue;
    const key = t.rows[row]?.[fieldIndex(t, r.parentField)] ?? null;
    if (countRefs(db, r, key) > 0) return refsFault(db, r, key, 'deleted');
  }
  return putTable(db, { ...t, rows: t.rows.filter((_, i) => i !== row) });
}

// A record's values by field name, for checking.
export function recordsOf(t: Table): Record<string, Cell>[] {
  return t.rows.map((r) => Object.fromEntries(t.fields.map((f, i) => [f.name.toLowerCase(), r[i] ?? null])));
}

// ------------------------------------------------- the datasheet's sort and filter

// Datasheets sort and filter as Access does: text without regard to capitals, empty first.
function order(a: Cell, b: Cell): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? -1 : 1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const x = String(a).toLowerCase(); const y = String(b).toLowerCase();
  return x < y ? -1 : x > y ? 1 : 0;
}

function passes(f: Field, v: Cell, flt: Filter): boolean {
  if (flt.op === 'begins' || flt.op === 'contains') {
    const s = show(f, v).toLowerCase(); const w = String(flt.value ?? '').toLowerCase();
    return flt.op === 'begins' ? s.startsWith(w) : s.includes(w);
  }
  if (v === null) return false;
  const c = order(v, flt.value);
  return flt.op === 'eq' ? c === 0 : flt.op === 'ne' ? c !== 0 : flt.op === 'lt' ? c < 0 : c > 0;
}

// The records the datasheet shows, by their place in the table, in the order shown.
export function shownRows(t: Table): number[] {
  let idx = t.rows.map((_, i) => i);
  const flt = t.filter;
  if (flt) {
    const at = fieldIndex(t, flt.field);
    const f = t.fields[at];
    if (f) idx = idx.filter((i) => passes(f, t.rows[i]?.[at] ?? null, flt));
  }
  const s = t.sort;
  if (s) {
    const at = fieldIndex(t, s.field);
    if (at >= 0) idx = [...idx].sort((a, b) => order(t.rows[a]?.[at] ?? null, t.rows[b]?.[at] ?? null) * (s.desc ? -1 : 1));
  }
  return idx;
}

export function setSort(db: Db, table: string, sort: Sort | null): Done<Db> {
  const t = tableOf(db, table);
  if (!t) return `There is no table called ${table}.`;
  if (sort && !fieldOf(t, sort.field)) return `${t.name} has no field called ${sort.field}.`;
  return putTable(db, { ...t, sort });
}

// A filter from what was typed: the value is read as the field's type, so 50 is a number for a Number field.
export function setFilter(db: Db, table: string, fieldName: string, op: FilterOp, text: string): Done<Db> {
  const t = tableOf(db, table);
  const f = t && fieldOf(t, fieldName);
  if (!t || !f) return `Choose the field to filter on.`;
  let value: Cell = text.trim();
  if (op !== 'begins' && op !== 'contains') {
    if (f.type === 'autonumber') {
      const n = parseNumber(text, false);
      if (n === null) return `${f.name} holds numbers: “${text.trim()}” is not one.`;
      value = n;
    } else {
      const got = parseCell(f, text);
      if (!got.ok) return got.why;
      if (got.v === null) return 'Type the value to compare with.';
      value = got.v;
    }
  } else if (value === '') return 'Type the text to look for.';
  return putTable(db, { ...t, filter: { field: f.name, op, value } });
}

export function clearFilter(db: Db, table: string): Done<Db> {
  const t = tableOf(db, table);
  if (!t) return `There is no table called ${table}.`;
  return putTable(db, { ...t, filter: null });
}

// ----------------------------------------------------------- relationships

// Whether two fields can be joined: the same type, an AutoNumber with a
// Long Integer Number (what Access asks), Numbers of the same size.
function joinable(p: Field, c: Field): boolean {
  if (p.type === 'autonumber') return c.type === 'number' && c.num === 'long';
  if (p.type !== c.type) return false;
  return p.type !== 'number' || p.num === c.num;
}
const describe = (f: Field) => f.type === 'number' ? `a Number (${sizeNames[f.num]})` : f.type === 'autonumber' ? 'an AutoNumber' : `a ${typeNames[f.type]} field`;

export function addRel(db: Db, rel: Rel): Done<Db> {
  const p = tableOf(db, rel.parent);
  const c = tableOf(db, rel.child);
  if (!p || !c) return 'Choose both tables.';
  if (p === c) return 'A relationship joins two different tables.';
  if (!p.key) return `${p.name} has no primary key. The table on the "one" side is joined by its primary key: set it in Design view first.`;
  const pf = fieldOf(p, p.key) as Field;
  const cf = fieldOf(c, rel.childField);
  if (!cf) return `Choose the field of ${c.name} that holds ${p.name}'s ${pf.name}.`;
  if (c.key && same(c.key, cf.name)) return `${cf.name} is ${c.name}'s own primary key. The foreign key is an ordinary field of ${c.name} that holds ${p.name}'s key, so that many ${c.name} records can share one.`;
  if (!joinable(pf, cf)) {
    return `${p.name}.${pf.name} is ${describe(pf)} and ${c.name}.${cf.name} is ${describe(cf)}. A foreign key must be of the same type as the key it holds${pf.type === 'autonumber' ? ': for an AutoNumber key, a Number of size Long Integer' : ''}.`;
  }
  if (db.rels.some((r) => same(r.parent, p.name) && same(r.child, c.name) && same(r.childField, cf.name))) return 'These two tables are already joined by these fields.';
  if (rel.enforce) {
    const at = fieldIndex(c, cf.name);
    const pk = fieldIndex(p, pf.name);
    const bad = c.rows.findIndex((r) => r[at] !== null && !p.rows.some((x) => x[pk] === r[at]));
    if (bad >= 0) {
      return `${c.name} ${recordName(c, bad)} has ${cf.name} ${show(cf, c.rows[bad]?.[at] ?? null)}, and no ${p.name} record has that ${pf.name}. Referential integrity cannot be enforced until it is put right.`;
    }
  }
  return { ...db, rels: [...db.rels, { parent: p.name, parentField: pf.name, child: c.name, childField: cf.name, enforce: rel.enforce }] };
}

export function deleteRel(db: Db, at: number): Done<Db> {
  if (!db.rels[at]) return 'There is no such relationship.';
  return { ...db, rels: db.rels.filter((_, i) => i !== at) };
}

// ------------------------------------------------------------------ queries

export function createQuery(db: Db, name: string, grid: Grid): Done<Db> {
  const fault = objectNameFault(db, name, 'query');
  if (fault) return fault;
  return { ...db, queries: [...db.queries, { name: name.trim(), grid, sql: '' }] };
}

// A saved query changed in place (its grid or its SQL).
export function putQuery(db: Db, q: Query): Db {
  return { ...db, queries: db.queries.map((x) => (same(x.name, q.name) ? q : x)) };
}

export function deleteQuery(db: Db, name: string): Done<Db> {
  if (!queryOf(db, name)) return `There is no query called ${name}.`;
  return { ...db, queries: db.queries.filter((q) => !same(q.name, name)) };
}
