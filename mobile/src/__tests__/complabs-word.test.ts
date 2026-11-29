// Ported from web/src/complabs/word/word.test.ts (the same cases against the app's copy of the logic).
import { checkTask, type LabTask } from '@/features/labs/computer/task';
import {
  caret, chars, collapsed, docOf, format, formatAt, insertTable, para, print, reach, saveAs, setPage, setParas, splitPara, textOf, tidy, toggle, toggleList, wordAt, wordCount,
  type Doc, type Para, type Sel, type Table,
} from '@/features/labs/computer/word/doc';
import { formatsOf, fullText, guided, mastery, norm, practice } from '@/features/labs/computer/word/tasks';

// The selection of a phrase, wherever it first is.
function find(doc: Doc, phrase: string): Sel {
  for (let i = 0; i < doc.blocks.length; i++) {
    const b = doc.blocks[i]!;
    if (b.kind !== 'para') continue;
    const at = textOf(b).indexOf(phrase);
    if (at >= 0) return { from: { block: i, offset: at }, to: { block: i, offset: at + phrase.length } };
  }
  throw new Error(`"${phrase}" is not in the document`);
}
const from = (doc: Doc, a: string, b: string): Sel => ({ from: find(doc, a).from, to: find(doc, b).to });
// Replace a phrase by another, as typing would (the new text takes the format of what it replaces).
function retype(doc: Doc, old: string, text: string): Doc {
  const s = find(doc, old);
  const p = doc.blocks[s.from.block] as Para;
  const cs = chars(p);
  const f = cs[s.from.offset]?.f ?? cs[0]!.f;
  const runs = tidy([...cs.slice(0, s.from.offset), ...[...text].map((c) => ({ c, f })), ...cs.slice(s.to.offset)].map((x) => ({ ...x.f, text: x.c })));
  return { ...doc, dirty: true, blocks: doc.blocks.map((b, i) => (i === s.from.block ? { ...p, runs } : b)) };
}
// A new paragraph typed after the one that holds a phrase.
function addAfter(doc: Doc, phrase: string, text: string): Doc {
  const s = find(doc, phrase);
  const end = textOf(doc.blocks[s.from.block] as Para).length;
  const split = splitPara(doc, caret(s.from.block, end));
  return { ...split.doc, blocks: split.doc.blocks.map((b, i) => (i === split.sel.from.block ? { ...(b as Para), runs: para(text).runs } : b)) };
}
function fill(doc: Doc, rows: string[][]): Doc {
  return { ...doc, dirty: true, blocks: doc.blocks.map((b) => (b.kind === 'table' ? { ...b, cells: rows } : b)) };
}
const ok = (r: Doc | string): Doc => { if (typeof r === 'string') throw new Error(r); return r; };
const run = (doc: Doc, ...steps: ((d: Doc) => Doc)[]) => steps.reduce((d, f) => f(d), doc);

describe('the document', () => {
  const d = docOf('NOTICE', 'The sports day is on Saturday.');

  it('formats exactly the characters selected, and joins runs of one format', () => {
    const b = toggle(d, find(d, 'sports day'), 'bold');
    const p = b.blocks[1] as Para;
    expect(p.runs.map((r) => [r.text, r.bold])).toEqual([['The ', false], ['sports day', true], [' is on Saturday.', false]]);
    expect(b.dirty).toBe(true);
    // Off again: one run, as it began.
    expect((toggle(b, find(b, 'sports day'), 'bold').blocks[1] as Para).runs).toHaveLength(1);
    // Partly bold: the button makes all of it bold first.
    const all = toggle(b, find(b, 'The sports day is'), 'bold');
    expect(formatsOf(all, 'The sports day is')[0]!.every((f) => f.bold)).toBe(true);
  });

  it('formats across paragraphs', () => {
    const u = toggle(d, from(d, 'NOTICE', 'sports'), 'underline');
    expect(formatsOf(u, 'NOTICE')[0]!.every((f) => f.underline)).toBe(true);
    expect(formatsOf(u, 'The sports')[0]!.every((f) => f.underline)).toBe(true);
    expect(formatsOf(u, ' day')[0]!.some((f) => f.underline)).toBe(false);
  });

  it('takes the word under the cursor when nothing is selected', () => {
    expect(wordAt(d.blocks[1] as Para, 6)).toEqual([4, 10]);
    const at = caret(1, 6);
    expect(collapsed(at)).toBe(true);
    expect(reach(d, at)).toEqual({ from: { block: 1, offset: 4 }, to: { block: 1, offset: 10 } });
    expect(formatsOf(toggle(d, at, 'italic'), 'sports')[0]!.every((f) => f.italic)).toBe(true);
    // Between words there is nothing to format: the document is unchanged.
    const blank = docOf('a  b');
    expect(toggle(blank, caret(0, 2), 'bold')).toBe(blank);
  });

  it('sets size and font, and reports what a selection has in common', () => {
    const f = format(format(d, find(d, 'NOTICE'), { size: 18 }), find(d, 'NOTICE'), { font: 'times' });
    expect(formatAt(f, find(f, 'NOTICE'))).toEqual({ bold: false, italic: false, underline: false, size: 18, font: 'times' });
    expect(formatAt(f, from(f, 'NOTICE', 'The'))).toMatchObject({ size: null, font: null });
    expect(formatAt(f, caret(1, 0))).toMatchObject({ size: 12, font: 'arial' });
  });

  it('aligns, lists and spaces whole paragraphs', () => {
    const a = setParas(d, caret(0, 2), { align: 'centre' });
    expect((a.blocks[0] as Para).align).toBe('centre');
    expect((a.blocks[1] as Para).align).toBe('left');
    const l = toggleList(d, from(d, 'NOTICE', 'The'), 'bullet');
    expect(l.blocks.map((b) => (b as Para).list)).toEqual(['bullet', 'bullet']);
    expect(toggleList(l, from(l, 'NOTICE', 'The'), 'bullet').blocks.map((b) => (b as Para).list)).toEqual(['none', 'none']);
    expect(toggleList(l, caret(0, 0), 'number').blocks.map((b) => (b as Para).list)).toEqual(['number', 'bullet']);
    expect((setParas(d, caret(1, 0), { spacing: 1.5 }).blocks[1] as Para).spacing).toBe(1.5);
  });

  it('splits a paragraph at the cursor on Enter, keeping its layout', () => {
    const c = setParas(d, caret(1, 0), { align: 'justify' });
    const r = splitPara(c, caret(1, 4));
    expect(r.doc.blocks.map((b) => textOf(b as Para))).toEqual(['NOTICE', 'The ', 'sports day is on Saturday.']);
    expect((r.doc.blocks[2] as Para).align).toBe('justify');
    expect(r.sel).toEqual(caret(2, 0));
    const end = splitPara(d, caret(0, 6));
    expect(end.doc.blocks.map((b) => textOf(b as Para))).toEqual(['NOTICE', '', 'The sports day is on Saturday.']);
  });

  it('inserts a table after the cursor’s block, within limits, and never leaves it last', () => {
    const t = ok(insertTable(d, 0, 2, 3));
    expect(t.blocks.map((b) => b.kind)).toEqual(['para', 'table', 'para']);
    expect((t.blocks[1] as Table).cells).toEqual([['', '', ''], ['', '', '']]);
    expect(ok(insertTable(d, 1, 1, 1)).blocks.map((b) => b.kind)).toEqual(['para', 'para', 'table', 'para']);
    expect(insertTable(d, 0, 0, 3)).toMatch(/at least one row/);
    expect(insertTable(d, 0, 2, 7)).toMatch(/up to 6 columns/);
    expect(insertTable(d, 0, 2.5, 2)).toMatch(/at least/);
  });

  it('saves with a name, a folder and a type, by the rules of file names', () => {
    expect(saveAs(d, '', 'Documents', 'docx')).toMatch(/cannot be empty/);
    expect(saveAs(d, 'a/b', 'Documents', 'docx')).toMatch(/cannot contain/);
    const s = ok(saveAs(toggle(d, find(d, 'NOTICE'), 'bold'), ' Notice.docx ', 'Desktop', 'docx'));
    expect(s.saved).toEqual({ name: 'Notice', folder: 'Desktop', type: 'docx' });
    expect(s.dirty).toBe(false);
    expect(setPage(s, { orientation: 'landscape' }).dirty).toBe(true);
  });

  it('prints a whole number of copies', () => {
    expect(ok(print(d, 2)).printed).toEqual({ copies: 2 });
    expect(print(d, 0)).toMatch(/1 to 99/);
    expect(print(d, 1.5)).toMatch(/whole number/);
  });

  it('counts words, in tables too', () => {
    expect(wordCount(d)).toBe(7);
    expect(wordCount(fill(ok(insertTable(d, 0, 1, 2)), [['Day one', 'Time']]))).toBe(10);
  });
});

describe('the word-processing tasks', () => {
  const solutions: Record<string, (d: Doc) => Doc> = {
    type: (d) => addAfter(retype(d, 'scool', 'school'), 'Our school', 'Lessons resume on Monday.'),
    marks: (d) => run(d, (x) => toggle(x, find(x, 'NOTICE'), 'bold'), (x) => toggle(x, find(x, 'Saturday'), 'underline'), (x) => toggle(x, caret(1, find(x, 'must').from.offset + 1), 'italic')),
    font: (d) => run(d, (x) => format(x, find(x, 'NOTICE'), { font: 'times' }), (x) => format(x, find(x, 'NOTICE'), { size: 18 })),
    align: (d) => run(d, (x) => setParas(x, caret(0, 0), { align: 'centre' }), (x) => setParas(x, caret(1, 3), { align: 'justify' }), (x) => setParas(x, caret(2, 0), { align: 'right' })),
    lists: (d) => run(d, (x) => toggleList(x, from(x, 'A packed', 'a parent'), 'bullet'), (x) => toggleList(x, from(x, 'Collect', 'class teacher'), 'number'), (x) => setParas(x, caret(0, 0), { spacing: 1.5 })),
    table: (d) => fill(ok(insertTable(d, 0, 3, 3)), [['Day', 'Subject', 'Time'], ['', '', ''], ['', '', '']]),
    page: (d) => setPage(d, { orientation: 'landscape', margins: 'narrow', header: 'Unity College, Ibadan', numbers: 'bottom' }),
    save: (d) => ok(print(ok(saveAs(d, 'Sports notice', 'Documents', 'docx')), 2)),
    rules: (d) => run(d, (x) => toggle(x, find(x, 'LIBRARY RULES'), 'bold'), (x) => format(x, find(x, 'LIBRARY RULES'), { size: 16 }), (x) => setParas(x, caret(0, 0), { align: 'centre' }),
      (x) => setParas(x, caret(1, 0), { align: 'right' }), (x) => toggleList(x, from(x, 'Silence', 'two weeks.'), 'number'), (x) => toggle(x, find(x, 'The Librarian'), 'italic'),
      (x) => ok(saveAs(x, 'library rules', 'Desktop', 'pdf'))),
    timetable: (d) => run(d, (x) => fill(ok(insertTable(x, 0, 3, 3)), [['Day', 'Morning', 'Afternoon'], ['Monday', 'Physics', 'Chemistry'], ['Tuesday', 'Biology', ' mathematics ']]),
      (x) => toggle(x, find(x, 'Examination timetable'), 'underline'), (x) => setPage(x, { orientation: 'landscape', footer: 'SS2 Science' })),
    'check-notice': (d) => run(d, (x) => format(x, find(x, 'INTER-HOUSE SPORTS'), { font: 'times', size: 20, bold: true }), (x) => setParas(x, caret(0, 0), { align: 'centre' }),
      (x) => toggleList(x, from(x, 'Your house', 'of water'), 'bullet'), (x) => fill(ok(insertTable(x, 4, 3, 2)), [['Event', 'Time'], ['March past', '9.00 a.m.'], ['Relay races', '11.00 a.m.']]),
      (x) => setPage(x, { margins: 'wide', header: 'Unity College', numbers: 'bottom' }), (x) => ok(print(x, 1))),
    'check-letter': (d) => run(d, (x) => addAfter(x, 'Abia State.', '12th March, 2026'), (x) => setParas(x, from(x, '14 Aba', '2026'), { align: 'right' }),
      (x) => toggle(x, find(x, 'APPLICATION FOR THE POST OF LIBRARY PREFECT'), 'bold'), (x) => toggle(x, find(x, 'APPLICATION FOR THE POST OF LIBRARY PREFECT'), 'underline'),
      (x) => setParas(x, find(x, 'APPLICATION'), { align: 'centre' }), (x) => setParas(x, from(x, 'I wish', 'considered.'), { align: 'justify', spacing: 1.5 }),
      (x) => retype(x, 'recieve', 'receive'), (x) => ok(saveAs(x, 'Application letter', 'Documents', 'docx'))),
  };
  const all: LabTask<Doc>[] = [...guided, ...practice, ...mastery];
  const solve = (t: LabTask<Doc>) => (solutions[t.id] as (d: Doc) => Doc)(t.start());

  it.each(all.map((t) => [t.id, t] as const))('%s: not done at the start, done by its solution', (_, task) => {
    const start = checkTask(task, task.start());
    expect(start.done).toBe(false);
    expect(checkTask(task, solve(task)).conditions.filter((c) => !c.met)).toEqual([]);
    expect(new Set(task.conditions.map((c) => c.says)).size).toBe(task.conditions.length);
  });

  const task = (id: string) => all.find((t) => t.id === id)!;
  const unmet = (id: string, d: Doc) => checkTask(task(id), d).conditions.filter((c) => !c.met).map((c) => c.says);

  it('does not pass the whole document made bold for a bold heading', () => {
    const t = task('marks');
    const d = t.start();
    const everything = toggle(d, { from: { block: 0, offset: 0 }, to: { block: 2, offset: 13 } }, 'bold');
    expect(unmet('marks', everything)).toContain('Nothing else is bold');
  });

  it('does not pass a change made after saving', () => {
    const done = solve(task('check-letter'));
    expect(unmet('check-letter', setParas(done, caret(0, 0), { align: 'right' }))).toEqual([expect.stringContaining('with nothing changed since')]);
  });

  it('wants the date under the address, not anywhere', () => {
    const t = task('check-letter');
    const wrongPlace = addAfter(t.start(), 'Ada Obi', '12th March, 2026');
    expect(unmet('check-letter', wrongPlace)).toContain('The date, 12th March, 2026, is on its own line under the address');
  });

  it('wants the recipient’s Umuahia left where it is: only the writer’s address goes right', () => {
    // "Umuahia," (the writer's) and "Umuahia." (the school's) are different lines.
    const done = solve(task('check-letter'));
    const school = done.blocks.findIndex((b) => b.kind === 'para' && textOf(b) === 'Umuahia.');
    expect((done.blocks[school] as Para).align).toBe('left');
    expect(unmet('check-letter', setParas(done, caret(school - 1, 0), { align: 'right' }))).toContain('"Unity College," is aligned left');
  });

  it('does not pass a table of the wrong shape or with a row out of place', () => {
    const t = task('check-notice');
    const done = solve(t);
    expect(unmet('check-notice', fill(done, [['Event', 'Time'], ['Relay races', '11.00 a.m.'], ['March past', '9.00 a.m.']]))).toHaveLength(2);
    expect(unmet('check-notice', fill(done, [['Event', 'Time', ''], ['March past', '9.00 a.m.', ''], ['Relay races', '11.00 a.m.', '']]))).toContain('There is a table of 2 columns and 3 rows');
  });

  it('compares text with spaces run together and curly quotes straightened', () => {
    expect(norm('  Dear   Sir, ')).toBe('Dear Sir,');
    expect(norm('the school’s “rules”')).toBe('the school\'s "rules"');
    expect(fullText(docOf('a', '', ' b '))).toBe('a\nb');
  });
});
