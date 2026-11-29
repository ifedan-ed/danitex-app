// Copied from web/src/complabs/databases/qbe.ts; keep the two in step.
// The query-by-example grid, as Access's query Design view has it: the
// tables in the query; then for each column a field, its sort, whether it
// is shown, and criteria on the Criteria row and the "or" rows under it.
// Criteria on one row must all be met (AND); a record that meets any one
// row is in the result (OR). The grid is compiled to SQL and run by the
// lab's one engine (sql.ts), and the learner can read that SQL in SQL view,
// as in Access. No React here.
//
// A criterion is written as in Access: >50, <>"Lagos", Between 50 And 70,
// Like "A*", In ("SS1","SS2"), Is Null, Not "SS3", or a bare value, which
// means "equals". Text may be typed without quotation marks; a date is
// typed day first, 14/03/2009, or between # marks as Access shows it.

import { fieldOf, parseDate, same, tableOf, type Db, type DataType, type Field, type Grid, type GridCol, type Query, type Rel } from './db';

export const CRITERIA_ROWS = 3;
export const emptyCol = (): GridCol => ({ field: '', sort: '', show: true, criteria: ['', '', ''] });
export const emptyGrid = (tables: string[] = []): Grid => ({ tables, cols: [emptyCol(), emptyCol(), emptyCol(), emptyCol()] });

// A name as SQL needs it: in square brackets when it has a space or is one of SQL's words.
const WORDS = /^(select|from|where|and|or|not|order|by|group|having|asc|desc|as|distinct|like|between|in|is|null|join|inner|on|limit|true|false|date|time|table|key|values)$/i;
export const sqlName = (n: string) => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(n) && !WORDS.test(n) ? n : `[${n}]`);
const quote = (s: string) => `'${s.replace(/'/g, "''")}'`;

// The grid's field "Table.Field", split.
export function splitField(s: string): { table: string; field: string } | null {
  const at = s.indexOf('.');
  return at < 0 ? null : { table: s.slice(0, at), field: s.slice(at + 1) };
}

// ------------------------------------------------------------------ criteria

type CTok = { k: 'str' | 'date' | 'num' | 'word' | 'op'; v: string };

function ctokens(text: string): CTok[] {
  const out: CTok[] = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i] as string;
    if (/\s/.test(c)) { i++; continue; }
    if (c === '"' || c === "'") {
      const e = text.indexOf(c, i + 1);
      if (e < 0) throw new Error(`A ${c} is not closed: text in quotation marks needs one at each end.`);
      out.push({ k: 'str', v: text.slice(i + 1, e) });
      i = e + 1;
      continue;
    }
    if (c === '#') {
      const e = text.indexOf('#', i + 1);
      if (e < 0) throw new Error('A date between # marks needs a # at each end: #14/03/2009#.');
      out.push({ k: 'date', v: text.slice(i + 1, e) });
      i = e + 1;
      continue;
    }
    const op = ['<=', '>=', '<>', '=', '<', '>', '(', ')', ','].find((o) => text.startsWith(o, i));
    if (op) { out.push({ k: 'op', v: op }); i += op.length; continue; }
    // An apostrophe inside a word is part of it (O'Neil); one that begins a value opens a quotation.
    const m = /^[^\s"'#<>=(),][^\s"#<>=(),]*/.exec(text.slice(i)) as RegExpExecArray;
    const w = m[0];
    out.push({ k: /^[-+]?(\d[\d,]*\.?\d*|\.\d+)$/.test(w) || parseDate(w) ? 'num' : 'word', v: w });
    i += w.length;
  }
  return out;
}

const KEY = new Set(['and', 'or', 'not', 'between', 'like', 'in', 'is', 'null']);

// One criterion, for one field, as SQL: "Between 50 And 70" in Score's
// column is "Students.Score BETWEEN 50 AND 70".
export function criterionSql(text: string, col: string, f: Field): string {
  const toks = ctokens(text);
  let i = 0;
  const peekWord = (w: string) => toks[i]?.k === 'word' && (toks[i] as CTok).v.toLowerCase() === w;
  const takeWord = (w: string) => { if (peekWord(w)) { i++; return true; } return false; };
  // A value: quoted text, a #date#, a number, or bare words up to the next key word.
  const value = (): string => {
    const t = toks[i];
    if (!t) throw new Error('A value is missing at the end of the criterion.');
    if (t.k === 'op') throw new Error(`A value was expected where “${t.v}” is.`);
    i++;
    if (t.k === 'str') return literal(t.v, f, true);
    if (t.k === 'date') {
      const d = parseDate(t.v);
      if (!d) throw new Error(`#${t.v}# is not a date: write it day first, #14/03/2009#.`);
      if (f.type !== 'date') throw new Error(`${f.name} is not a Date/Time field, so it cannot be compared with a date.`);
      return quote(d);
    }
    // Bare words run together, as Access reads Port Harcourt as one text.
    let w = t.v;
    if (t.k === 'word') {
      if (KEY.has(w.toLowerCase())) throw new Error(`A value was expected where “${w}” is.`);
      while (toks[i]?.k === 'word' && !KEY.has((toks[i] as CTok).v.toLowerCase())) w += ` ${(toks[i++] as CTok).v}`;
    }
    return literal(w, f, false);
  };
  const unit = (): string => {
    if (takeWord('is')) {
      const not = takeWord('not');
      if (!takeWord('null')) throw new Error('Is is followed by Null or Not Null.');
      return `${col} IS ${not ? 'NOT ' : ''}NULL`;
    }
    if (takeWord('between')) {
      const lo = value();
      if (!takeWord('and')) throw new Error('Between takes two values joined by And: Between 50 And 70.');
      return `${col} BETWEEN ${lo} AND ${value()}`;
    }
    let not = false;
    if (peekWord('not')) {
      i++;
      not = true;
      if (!peekWord('like') && !peekWord('in')) return `${col} <> ${value()}`;
    }
    if (takeWord('like')) {
      const t = toks[i];
      if (!t || t.k === 'op') throw new Error('Like is followed by a pattern: Like "A*".');
      i++;
      if (f.type !== 'text' && f.type !== 'date') throw new Error(`Like matches text; ${f.name} is a ${f.type === 'yesno' ? 'Yes/No' : 'number'} field. Compare it with = < or >.`);
      return `${col} ${not ? 'NOT ' : ''}LIKE ${quote(t.v.replace(/\*/g, '%').replace(/\?/g, '_'))}`;
    }
    if (takeWord('in')) {
      if (toks[i]?.v !== '(') throw new Error('In is followed by a list in brackets: In ("SS1","SS2").');
      i++;
      const list: string[] = [];
      do list.push(value()); while (toks[i]?.v === ',' && ++i);
      if (toks[i]?.v !== ')') throw new Error('The list after In is not closed with ).');
      i++;
      return `${col} ${not ? 'NOT ' : ''}IN (${list.join(', ')})`;
    }
    const t = toks[i];
    if (t?.k === 'op' && ['=', '<>', '<', '>', '<=', '>='].includes(t.v)) { i++; return `${col} ${t.v} ${value()}`; }
    return `${col} = ${value()}`;
  };
  const and = (): string => {
    const parts = [unit()];
    while (takeWord('and')) parts.push(unit());
    return parts.length > 1 ? parts.join(' AND ') : parts[0] as string;
  };
  const parts = [and()];
  while (takeWord('or')) parts.push(and());
  if (i < toks.length) throw new Error(`“${toks[i]?.v}” is out of place. Join two conditions in one cell with And or Or, or put them on two rows.`);
  return parts.length > 1 ? `(${parts.join(' OR ')})` : parts[0] as string;
}

// A value as SQL, read as the field's type: 50 for a Number, '50' for a
// Text, 1 for Yes, a date as '2009-03-14'.
function literal(raw: string, f: Field, quoted: boolean): string {
  const type: DataType = f.type;
  if (type === 'text') return quote(raw);
  if (type === 'date') {
    const d = parseDate(raw);
    if (!d) throw new Error(`${f.name} is a Date/Time field: “${raw}” is not a date. Write it day first, 14/03/2009.`);
    return quote(d);
  }
  if (type === 'yesno') {
    const k = raw.toLowerCase();
    if (['yes', 'true', '-1', '1'].includes(k)) return '1';
    if (['no', 'false', '0'].includes(k)) return '0';
    throw new Error(`${f.name} is a Yes/No field: its criterion is Yes or No.`);
  }
  const s = raw.replace(/,/g, '').replace(/^₦/, '');
  if (quoted || !/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s)) throw new Error(`${f.name} is a ${type === 'currency' ? 'Currency' : 'Number'} field: “${raw}” is not a number${quoted ? ' (a number has no quotation marks)' : ''}.`);
  return String(Number(s));
}

// ------------------------------------------------------------------ the grid as SQL

export type Compiled = { ok: true; sql: string } | { ok: false; error: string };

// How the grid's tables are joined: by the relationships between them, as
// Access draws its join lines. Two tables with no relationship are not
// joined at all, and every record of one is paired with every record of
// the other, as in Access.
function fromClause(db: Db, tables: string[]): string {
  const [first, ...rest] = tables;
  let sql = sqlName(first as string);
  const placed = [first as string];
  const loose: string[] = [];
  for (const t of rest) {
    const r = db.rels.find((x: Rel) => (same(x.parent, t) && placed.some((p) => same(p, x.child))) || (same(x.child, t) && placed.some((p) => same(p, x.parent))));
    if (r) sql += ` INNER JOIN ${sqlName(t)} ON ${sqlName(r.parent)}.${sqlName(r.parentField)} = ${sqlName(r.child)}.${sqlName(r.childField)}`;
    else loose.push(t);
    placed.push(t);
  }
  return [sql, ...loose.map(sqlName)].join(', ');
}

export function compile(db: Db, grid: Grid): Compiled {
  if (grid.tables.length === 0) return { ok: false, error: 'Add a table to the query first.' };
  for (const t of grid.tables) if (!tableOf(db, t)) return { ok: false, error: `There is no table called ${t}.` };
  const used = grid.cols.filter((c) => c.field !== '');
  if (used.length === 0) return { ok: false, error: 'Choose the fields in the Field row of the grid.' };
  const select: string[] = [];
  const order: string[] = [];
  const rows: string[][] = Array.from({ length: CRITERIA_ROWS }, () => []);
  for (const c of used) {
    const p = splitField(c.field);
    const t = p && tableOf(db, p.table);
    const f = t && fieldOf(t, p.field);
    if (!p || !t || !f || !grid.tables.some((x) => same(x, t.name))) return { ok: false, error: `${c.field} is not a field of a table in this query.` };
    const col = `${sqlName(t.name)}.${sqlName(f.name)}`;
    if (c.show) select.push(col);
    if (c.sort) order.push(`${col}${c.sort === 'desc' ? ' DESC' : ''}`);
    for (let r = 0; r < CRITERIA_ROWS; r++) {
      const text = (c.criteria[r] ?? '').trim();
      if (!text) continue;
      try {
        (rows[r] as string[]).push(criterionSql(text, col, f));
      } catch (e) {
        return { ok: false, error: `${f.name}, ${r === 0 ? 'Criteria' : 'or'} row: ${(e as Error).message}` };
      }
    }
  }
  if (select.length === 0) return { ok: false, error: 'Nothing is shown: tick Show under at least one field.' };
  const ors = rows.filter((r) => r.length > 0).map((r) => r.join(' AND '));
  let sql = `SELECT ${select.join(', ')}\nFROM ${fromClause(db, grid.tables)}`;
  if (ors.length === 1) sql += `\nWHERE ${ors[0]}`;
  else if (ors.length > 1) sql += `\nWHERE ${ors.map((o) => (o.includes(' AND ') ? `(${o})` : o)).join('\n   OR ')}`;
  if (order.length > 0) sql += `\nORDER BY ${order.join(', ')}`;
  return { ok: true, sql: `${sql};` };
}

// The SQL a saved query runs: its grid's, or what was written in SQL view.
export function sqlOf(db: Db, q: Query): Compiled {
  if (!q.grid) return q.sql.trim() ? { ok: true, sql: q.sql } : { ok: false, error: 'There is no SQL yet: write the query in SQL view.' };
  return compile(db, q.grid);
}
