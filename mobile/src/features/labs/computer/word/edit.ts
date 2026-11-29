// Typing into the document, for the phone. On the website the browser
// does the typing in the page itself and the page is read back
// (web/src/complabs/word/dom.ts); React Native has no such page, so what
// was typed arrives as a paragraph's new text and is put into the
// document here, keeping each character's format. Every operation
// returns a new document, as doc.ts's do. No React here.

import { caret, chars, plain, splitPara, textOf, tidy, type Block, type Doc, type Fmt, type Para, type Sel, type Table } from './doc';

const changed = (doc: Doc, blocks: readonly Block[]): Doc => ({ ...doc, blocks, dirty: true });
const put = (doc: Doc, at: number, block: Block): Doc => changed(doc, doc.blocks.map((b, i) => (i === at ? block : b)));

/** A paragraph's text is now `text`. The characters the old and the new
 * text share at each end keep their formats; what was typed between takes
 * the format of the character before it (as a word processor carries a
 * format on), or of the one after when it is typed at the very start. */
export function retype(doc: Doc, block: number, text: string): Doc {
  const p = doc.blocks[block];
  if (p?.kind !== 'para' || textOf(p) === text) return doc;
  const cs = chars(p);
  const next = [...text];
  let a = 0;
  while (a < cs.length && a < next.length && cs[a]?.c === next[a]) a++;
  let z = 0;
  while (z < cs.length - a && z < next.length - a && cs[cs.length - 1 - z]?.c === next[next.length - 1 - z]) z++;
  const f: Fmt = cs[a - 1]?.f ?? cs[a]?.f ?? plain;
  const made = [...cs.slice(0, a), ...next.slice(a, next.length - z).map((c) => ({ c, f })), ...cs.slice(cs.length - z)];
  return put(doc, block, { ...p, runs: tidy(made.map(({ c, f: fmt }) => ({ ...fmt, text: c }))) });
}

/** What the keyboard made of a paragraph: its new text, in which a line
 * break is Enter. The paragraph is split there (doc.ts's splitPara) and
 * the cursor goes to the start of the new one; without a line break the
 * text is simply taken. More line breaks than one (a paste) are spaces,
 * as on the website. */
export function typedInPara(doc: Doc, block: number, text: string): { doc: Doc; sel: Sel | null } {
  const at = text.indexOf('\n');
  if (at < 0) return { doc: retype(doc, block, text), sel: null };
  const line = text.slice(0, at) + text.slice(at + 1).replace(/\n+/g, ' ');
  const split = splitPara(retype(doc, block, line), caret(block, at));
  return { doc: split.doc, sel: split.sel };
}

/** Backspace at the very start of a paragraph: it joins the paragraph
 * before it, which keeps its own layout, and the cursor stays between
 * the two texts. Nothing happens after a table or at the top. */
export function joinBack(doc: Doc, block: number): { doc: Doc; sel: Sel } | null {
  const p = doc.blocks[block];
  const before = doc.blocks[block - 1];
  if (p?.kind !== 'para' || before?.kind !== 'para') return null;
  const joined: Para = { ...before, runs: tidy([...before.runs, ...p.runs]) };
  const blocks = [...doc.blocks.slice(0, block - 1), joined, ...doc.blocks.slice(block + 1)];
  return { doc: changed(doc, blocks), sel: caret(block - 1, textOf(before).length) };
}

/** What is typed in one cell of a table. */
export function setTableCell(doc: Doc, block: number, row: number, col: number, text: string): Doc {
  const t = doc.blocks[block];
  if (t?.kind !== 'table' || t.cells[row]?.[col] === undefined) return doc;
  const table: Table = { ...t, cells: t.cells.map((r, i) => (i === row ? r.map((c, j) => (j === col ? text : c)) : r)) };
  return put(doc, block, table);
}

/** The selection a command works on: the characters selected in the
 * paragraph being typed in, or, when more paragraphs were chosen, all of
 * every paragraph from the first to the last. */
export function selectionOf(doc: Doc, at: number, chosen: { start: number; end: number }, upTo: number | null): Sel {
  if (upTo === null || upTo === at) return { from: { block: at, offset: chosen.start }, to: { block: at, offset: chosen.end } };
  const [a, z] = at < upTo ? [at, upTo] : [upTo, at];
  const last = doc.blocks[z];
  return { from: { block: a, offset: 0 }, to: { block: z, offset: last?.kind === 'para' ? textOf(last).length : 0 } };
}
