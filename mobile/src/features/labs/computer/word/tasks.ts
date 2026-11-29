// Copied from web/src/complabs/word/tasks.ts; keep the two in step (its
// unused import of `para` is left out here).
// The word-processing tasks. Each is an instruction, a document to start
// from, and conditions on the document when the work is done.

import type { Cond, LabTask } from '../task';
import { chars, docOf, fileTypes, fonts, marginCm, textOf, type Align, type Doc, type FileType, type Fmt, type Folder, type FontId, type ListKind, type Margins, type Para, type Spacing, type Table } from './doc';

type C = Cond<Doc>;

// Text as it is compared: spaces run together, the ends trimmed, and the
// curly quotation marks a phone's keyboard types counted as straight ones.
export const norm = (s: string) => s.replace(/[‘’]/g, '\'').replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

const paras = (d: Doc) => d.blocks.filter((b): b is Para => b.kind === 'para');
const tables = (d: Doc) => d.blocks.filter((b): b is Table => b.kind === 'table');
// The paragraphs that read exactly this.
export const reading = (d: Doc, text: string) => paras(d).filter((p) => norm(textOf(p)) === norm(text));
// The paragraphs that begin with this.
const beginning = (d: Doc, text: string) => paras(d).filter((p) => norm(textOf(p)).startsWith(norm(text)));
export const fullText = (d: Doc) => paras(d).map((p) => norm(textOf(p))).filter(Boolean).join('\n');

// The format of every character of each place a phrase is found (none, if it is nowhere).
export function formatsOf(d: Doc, phrase: string): Fmt[][] {
  const out: Fmt[][] = [];
  for (const p of paras(d)) {
    const cs = chars(p);
    const text = cs.map((x) => x.c).join('');
    for (let at = text.indexOf(phrase); at >= 0; at = text.indexOf(phrase, at + phrase.length)) out.push(cs.slice(at, at + phrase.length).map((x) => x.f));
  }
  return out;
}
const everyChar = (d: Doc, phrase: string, test: (f: Fmt) => boolean) => {
  const found = formatsOf(d, phrase);
  return found.length > 0 && found.every((fs) => fs.every(test));
};
// The characters of the document outside every place the phrases are found.
function others(d: Doc, phrases: readonly string[]): Fmt[] {
  const out: Fmt[] = [];
  for (const p of paras(d)) {
    const cs = chars(p);
    const text = cs.map((x) => x.c).join('');
    const inside = new Set<number>();
    for (const ph of phrases) for (let at = text.indexOf(ph); at >= 0; at = text.indexOf(ph, at + ph.length)) for (let i = 0; i < ph.length; i++) inside.add(at + i);
    cs.forEach((x, i) => { if (!inside.has(i) && x.c.trim() !== '') out.push(x.f); });
  }
  return out;
}

const q = (s: string) => `"${s}"`;
export const reads = (text: string, says = `There is a paragraph that reads: ${text}`): C => ({ says, met: (d) => reading(d, text).length > 0 });
export const lacks = (word: string, says: string): C => ({ says, met: (d) => !fullText(d).includes(word) });
export const has = (word: string, says: string): C => ({ says, met: (d) => fullText(d).includes(word) });
const markName = { bold: 'bold', italic: 'italic', underline: 'underlined' } as const;
export const marked = (phrase: string, mark: 'bold' | 'italic' | 'underline'): C => ({ says: `${q(phrase)} is ${markName[mark]}`, met: (d) => everyChar(d, phrase, (f) => f[mark]) });
// Only the phrases named carry the mark: a whole document made bold does not pass.
export const onlyMarked = (mark: 'bold' | 'italic' | 'underline', phrases: readonly string[]): C => ({
  says: `Nothing else is ${markName[mark]}`, met: (d) => others(d, phrases).every((f) => !f[mark]),
});
export const sized = (phrase: string, size: number): C => ({ says: `${q(phrase)} is in size ${size}`, met: (d) => everyChar(d, phrase, (f) => f.size === size) });
export const inFont = (phrase: string, font: FontId): C => ({ says: `${q(phrase)} is in ${fonts[font].name}`, met: (d) => everyChar(d, phrase, (f) => f.font === font) });
const alignName: Record<Align, string> = { left: 'aligned left', centre: 'centred', right: 'aligned right', justify: 'justified' };
const short = (s: string) => (s.length > 34 ? `${s.slice(0, 30).trimEnd()}…` : s);
const each = (d: Doc, starts: string, test: (p: Para) => boolean) => { const ps = beginning(d, starts); return ps.length > 0 && ps.every(test); };
export const aligned = (starts: string, align: Align, name = q(short(starts))): C => ({ says: `${name} is ${alignName[align]}`, met: (d) => each(d, starts, (p) => p.align === align) });
const listName: Record<ListKind, string> = { none: 'not in a list', bullet: 'a bulleted item', number: 'a numbered item' };
export const listed = (starts: string, list: ListKind, name = q(short(starts))): C => ({ says: `${name} is ${listName[list]}`, met: (d) => each(d, starts, (p) => p.list === list) });
export const spaced = (starts: string, spacing: Spacing, name = q(short(starts))): C => ({
  says: `${name} has ${spacing === 1 ? 'single' : spacing === 2 ? 'double' : '1.5'} line spacing`, met: (d) => each(d, starts, (p) => p.spacing === spacing),
});
// A paragraph reading this comes straight after one beginning with that.
export const follows = (text: string, after: string, says: string): C => ({
  says, met: (d) => { const ps = paras(d).filter((p) => norm(textOf(p)) !== ''); return ps.some((p, i) => norm(textOf(p)) === norm(text) && i > 0 && norm(textOf(ps[i - 1] as Para)).startsWith(norm(after))); },
});
export const tableOf = (rows: number, cols: number): C => ({
  says: `There is a table of ${cols} columns and ${rows} rows`, met: (d) => tables(d).some((t) => t.cells.length === rows && t.cells.every((r) => r.length === cols)),
});
export const tableRow = (row: number, cells: readonly string[]): C => ({
  says: `Row ${row} of the table reads: ${cells.join(' | ')}`,
  met: (d) => tables(d).some((t) => { const r = t.cells[row - 1]; return r !== undefined && r.length === cells.length && r.every((c, i) => norm(c).toLowerCase() === norm(cells[i] as string).toLowerCase()); }),
});
export const oriented = (o: 'portrait' | 'landscape'): C => ({ says: `The page is ${o}`, met: (d) => d.page.orientation === o });
export const margins = (m: Margins): C => ({ says: `The margins are ${marginCm[m].says.split(':')[0]?.toLowerCase()} (${marginCm[m].says.split(': ')[1]})`, met: (d) => d.page.margins === m });
export const header = (text: string): C => ({ says: `The header reads: ${text}`, met: (d) => norm(d.page.header) === norm(text) });
export const footer = (text: string): C => ({ says: `The footer reads: ${text}`, met: (d) => norm(d.page.footer) === norm(text) });
export const numbered = (where: 'top' | 'bottom'): C => ({ says: `Page numbers are at the ${where} of the page`, met: (d) => d.page.numbers === where });
export const savedAs = (name: string, folder: Folder, type: FileType): C => ({
  says: `It is saved in ${folder} as ${q(name)}, a ${fileTypes[type].replace(/ \(.*/, '')}, with nothing changed since`,
  met: (d) => d.saved !== null && !d.dirty && norm(d.saved.name).toLowerCase() === norm(name).toLowerCase() && d.saved.folder === folder && d.saved.type === type,
});
export const printed = (copies: number): C => ({ says: `${copies === 1 ? 'One copy was' : `${copies} copies were`} sent to the printer`, met: (d) => d.printed?.copies === copies });

const notice = () => docOf('NOTICE', 'The inter-house sports competition holds on Saturday. All students must attend in their house colours.', 'The Principal');

export const guided: readonly LabTask<Doc>[] = [
  {
    id: 'type', title: 'Type and correct',
    ask: 'Correct the spelling of "scool". Then press Enter at the end of the line and type a second paragraph: Lessons resume on Monday.',
    start: () => docOf('Our scool will close on Friday.'),
    conditions: [reads('Our school will close on Friday.', 'The first paragraph reads: Our school will close on Friday.'), follows('Lessons resume on Monday.', 'Our school', 'A second paragraph reads: Lessons resume on Monday.')],
    how: ['Click (or tap) in the word, just after the "c" of scool. The cursor shows where typing goes.', 'Type the missing h. Backspace removes to the left of the cursor, Delete to the right.', 'Click at the end of the line and press Enter: that ends the paragraph and starts a new one.', 'Type the new sentence. Do not press Enter at the end of each line: the words wrap by themselves.'],
  },
  {
    id: 'marks', title: 'Bold, italic, underline',
    ask: 'Make the heading NOTICE bold. Underline the word Saturday. Put the word must in italics.',
    start: notice,
    conditions: [marked('NOTICE', 'bold'), marked('Saturday', 'underline'), marked('must', 'italic'), onlyMarked('bold', ['NOTICE']), onlyMarked('underline', ['Saturday'])],
    how: ['Select first, then format. Drag across the text, or double-click a word to select it; on a phone, press and hold the word.', 'With the cursor simply inside a word, a format applies to that word.', 'Then choose B (bold), I (italic) or U (underline), or press Ctrl + B, Ctrl + I, Ctrl + U.', 'Choosing the same button again takes the format off.'],
  },
  {
    id: 'font', title: 'Font and size',
    ask: 'Put the heading NOTICE in Times New Roman, size 18.',
    start: notice,
    conditions: [inFont('NOTICE', 'times'), sized('NOTICE', 18), { says: 'The rest is still Arial, size 12', met: (d) => others(d, ['NOTICE']).every((f) => f.font === 'arial' && f.size === 12) }],
    how: ['Select the heading.', 'Choose the font from the first list on the toolbar and the size from the list beside it.', 'Size is measured in points: 12 is ordinary reading size; headings are larger.'],
  },
  {
    id: 'align', title: 'Alignment',
    ask: 'Centre the heading. Justify the paragraph under it. Align "The Principal" to the right.',
    start: notice,
    conditions: [aligned('NOTICE', 'centre', 'The heading'), aligned('The inter-house', 'justify', 'The paragraph'), aligned('The Principal', 'right')],
    how: ['Alignment belongs to a whole paragraph: click anywhere in it, no need to select it all.', 'The four buttons are align left, centre, align right and justify.', 'Justify spreads each full line so both edges are straight, as in a newspaper column.'],
  },
  {
    id: 'lists', title: 'Bullets, numbering, spacing',
    ask: 'Make the three things to bring a bulleted list. Make the three steps a numbered list. Give the first paragraph 1.5 line spacing.',
    start: () => docOf('Each student going on the excursion to the museum must come with the items below and follow the steps for registration before Friday.',
      'A packed lunch', 'A notebook', 'A signed letter from a parent', 'Collect a form from the office', 'Fill it in', 'Return it to your class teacher'),
    conditions: [...['A packed lunch', 'A notebook', 'A signed letter from a parent'].map((t) => listed(t, 'bullet')), ...['Collect a form from the office', 'Fill it in', 'Return it to your class teacher'].map((t) => listed(t, 'number')),
      spaced('Each student', 1.5, 'The first paragraph'), listed('Each student', 'none', 'The first paragraph')],
    how: ['Select from the first item to the third (drag down across the three lines).', 'Choose the bullets button. Bullets are for items in no particular order.', 'Select the three steps and choose the numbering button. Numbers are for steps that follow one another.', 'Click in the first paragraph and choose 1.5 from the line-spacing list.'],
  },
  {
    id: 'table', title: 'A table',
    ask: 'Under the heading, insert a table of 3 columns and 3 rows. In its first row type the headings Day, Subject and Time.',
    start: () => docOf('Revision timetable', ''),
    conditions: [tableOf(3, 3), tableRow(1, ['Day', 'Subject', 'Time'])],
    how: ['Click in the empty line under the heading: the table goes in after the paragraph the cursor is in.', 'Choose Table, and give the number of columns and rows.', 'Click in a cell and type. Tab or a click moves to the next cell.', 'A row runs across; a column runs down.'],
  },
  {
    id: 'page', title: 'Page setup, header, footer',
    ask: 'Set the page to landscape with narrow margins. Put "Unity College, Ibadan" in the header and number the pages at the bottom.',
    start: notice,
    conditions: [oriented('landscape'), margins('narrow'), header('Unity College, Ibadan'), numbered('bottom')],
    how: ['Choose Page setup. Portrait is the tall way; landscape is the wide way.', 'Margins are the empty space between the text and the edge of the paper.', 'The header is printed at the top of every page and the footer at the bottom. Page numbers go in one of them.', 'Open Print preview to see the page as it will print.'],
  },
  {
    id: 'save', title: 'Save as, and print',
    ask: 'Save the document in Documents as a Word document named Sports notice. Then print 2 copies.',
    start: notice,
    conditions: [savedAs('Sports notice', 'Documents', 'docx'), printed(2)],
    how: ['Choose Save as. A file needs three things: a name, a folder to be kept in, and a type.', 'Choose Print preview to look at the page before it uses paper.', 'Set the number of copies and choose Print.', 'A change after saving is not in the saved file until it is saved again (Ctrl + S).'],
  },
];

const rules = () => docOf('LIBRARY RULES', '12th January, 2026', 'Silence must be kept at all times.', 'No food or drink is allowed.', 'Books must be returned within two weeks.', 'The Librarian');

export const practice: readonly LabTask<Doc>[] = [
  {
    id: 'rules', title: 'A notice',
    ask: 'Lay out this notice. Heading: bold, size 16, centred. Date: aligned right. The three rules: a numbered list. "The Librarian": in italics. Save it on the Desktop as a PDF named Library rules.',
    start: rules,
    conditions: [marked('LIBRARY RULES', 'bold'), sized('LIBRARY RULES', 16), aligned('LIBRARY RULES', 'centre', 'The heading'), aligned('12th January, 2026', 'right', 'The date'),
      ...['Silence must be kept', 'No food or drink', 'Books must be returned'].map((t) => listed(t, 'number')), marked('The Librarian', 'italic'), savedAs('Library rules', 'Desktop', 'pdf')],
    how: ['Work down the notice a part at a time: select, then format.', 'Save last, so that the saved file has every change.'],
  },
  {
    id: 'timetable', title: 'A timetable',
    ask: 'Under the heading, make a table of 3 columns and 3 rows with the contents given. Underline the heading. Set the page to landscape, with "SS2 Science" in the footer.',
    given: ['Row 1: Day | Morning | Afternoon', 'Row 2: Monday | Physics | Chemistry', 'Row 3: Tuesday | Biology | Mathematics'],
    start: () => docOf('Examination timetable', ''),
    conditions: [tableOf(3, 3), tableRow(1, ['Day', 'Morning', 'Afternoon']), tableRow(2, ['Monday', 'Physics', 'Chemistry']), tableRow(3, ['Tuesday', 'Biology', 'Mathematics']),
      marked('Examination timetable', 'underline'), oriented('landscape'), footer('SS2 Science')],
    how: ['Put the cursor in the empty line, then Table.', 'Page setup has the orientation; Header and footer has the footer.'],
  },
];

const letter = () => docOf('14 Aba Road,', 'Umuahia,', 'Abia State.', 'The Principal,', 'Unity College,', 'Umuahia.', 'Dear Sir,', 'APPLICATION FOR THE POST OF LIBRARY PREFECT',
  'I wish to apply for the post of library prefect for the coming session. I have served as class librarian for two years, and I am ready to recieve any training the school gives.',
  'I shall be grateful if my application is considered.', 'Yours faithfully,', 'Ada Obi');
const LETTER_HEAD = 'APPLICATION FOR THE POST OF LIBRARY PREFECT';

export const mastery: readonly LabTask<Doc>[] = [
  {
    id: 'check-notice', title: 'A notice',
    ask: 'Lay out this notice. Heading: Times New Roman, size 20, bold, centred. The three items: bulleted. Under the items, a table of 2 columns and 3 rows with the contents given. Page: portrait, wide margins, "Unity College" in the header, page numbers at the bottom. Print one copy.',
    given: ['Row 1: Event | Time', 'Row 2: March past | 9.00 a.m.', 'Row 3: Relay races | 11.00 a.m.'],
    start: () => docOf('INTER-HOUSE SPORTS', 'Come with:', 'Your house vest', 'Running shoes', 'A bottle of water', ''),
    conditions: [inFont('INTER-HOUSE SPORTS', 'times'), sized('INTER-HOUSE SPORTS', 20), marked('INTER-HOUSE SPORTS', 'bold'), aligned('INTER-HOUSE SPORTS', 'centre', 'The heading'),
      ...['Your house vest', 'Running shoes', 'A bottle of water'].map((t) => listed(t, 'bullet')), listed('Come with:', 'none'),
      tableOf(3, 2), tableRow(1, ['Event', 'Time']), tableRow(2, ['March past', '9.00 a.m.']), tableRow(3, ['Relay races', '11.00 a.m.']),
      oriented('portrait'), margins('wide'), header('Unity College'), numbered('bottom'), printed(1)],
    how: [],
  },
  {
    id: 'check-letter', title: 'A formal letter',
    ask: 'Lay this out as a formal letter. The writer\'s address goes at the top right; add the date, 12th March, 2026, on a line of its own under the address, also at the right. The heading: bold, underlined, centred. The two paragraphs of the body: justified, at 1.5 line spacing. One word is misspelt: correct it. Save the letter in Documents as a Word document named Application letter.',
    start: letter,
    conditions: [
      ...['14 Aba Road,', 'Umuahia,', 'Abia State.'].map((t) => ({ says: `${q(t)} (the writer's address) is aligned right`, met: (d: Doc) => { const ps = reading(d, t); return ps.length > 0 && ps[0]?.align === 'right'; } })),
      follows('12th March, 2026', 'Abia State.', 'The date, 12th March, 2026, is on its own line under the address'), aligned('12th March, 2026', 'right', 'The date'),
      ...['The Principal,', 'Unity College,', 'Dear Sir,', 'Yours faithfully,'].map((t) => aligned(t, 'left')),
      marked(LETTER_HEAD, 'bold'), marked(LETTER_HEAD, 'underline'), aligned(LETTER_HEAD, 'centre', 'The heading'),
      aligned('I wish to apply', 'justify', 'The first paragraph of the body'), spaced('I wish to apply', 1.5, 'The first paragraph of the body'),
      aligned('I shall be grateful', 'justify', 'The second paragraph of the body'), spaced('I shall be grateful', 1.5, 'The second paragraph of the body'),
      has('ready to receive any training', '"recieve" is corrected to "receive"'),
      savedAs('Application letter', 'Documents', 'docx'),
    ],
    how: [],
  },
];
