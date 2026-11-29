// Copied from web/src/complabs/word/doc.ts; keep the two in step.
// The word processor's document, apart from the screen: paragraphs of
// formatted runs, tables, the page's setup, where it was saved and what
// was printed. Every operation returns a new document. Tasks are checked
// from this state (tasks.ts), so any correct way of working passes.

import { nameFault, places } from '../files/fs';

export type FontId = 'arial' | 'times' | 'courier';
export const fonts: Record<FontId, { name: string; css: string }> = {
  arial: { name: 'Arial', css: 'Arial, Helvetica, sans-serif' },
  times: { name: 'Times New Roman', css: '"Times New Roman", Times, serif' },
  courier: { name: 'Courier New', css: '"Courier New", Courier, monospace' },
};
export const sizes = [8, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36] as const;

export interface Fmt { bold: boolean; italic: boolean; underline: boolean; size: number; font: FontId }
export const plain: Fmt = { bold: false, italic: false, underline: false, size: 12, font: 'arial' };
export interface Run extends Fmt { text: string }

export type Align = 'left' | 'centre' | 'right' | 'justify';
export type ListKind = 'none' | 'bullet' | 'number';
export type Spacing = 1 | 1.5 | 2;
export interface Para { kind: 'para'; runs: readonly Run[]; align: Align; list: ListKind; spacing: Spacing }
export interface Table { kind: 'table'; cells: readonly (readonly string[])[] }
export type Block = Para | Table;

export type Margins = 'normal' | 'narrow' | 'wide';
// Margins in centimetres: top and bottom, then left and right (as Word's presets).
export const marginCm: Record<Margins, { tb: number; lr: number; says: string }> = {
  normal: { tb: 2.54, lr: 2.54, says: 'Normal: 2.54 cm all round' },
  narrow: { tb: 1.27, lr: 1.27, says: 'Narrow: 1.27 cm all round' },
  wide: { tb: 2.54, lr: 5.08, says: 'Wide: 5.08 cm left and right' },
};
export interface PageSetup { orientation: 'portrait' | 'landscape'; margins: Margins; header: string; footer: string; numbers: 'none' | 'top' | 'bottom' }

export type FileType = 'docx' | 'pdf' | 'txt';
export const fileTypes: Record<FileType, string> = { docx: 'Word document (.docx)', pdf: 'PDF (.pdf)', txt: 'Plain text (.txt)' };
export const folders = [...places, 'USB drive (E:)'] as const;
export type Folder = (typeof folders)[number];
export interface Saved { name: string; folder: Folder; type: FileType }

export interface Doc {
  blocks: readonly Block[];
  page: PageSetup;
  saved: Saved | null;
  // Changed since it was last saved.
  dirty: boolean;
  // The last print job sent, if any.
  printed: { copies: number } | null;
}

export const para = (text = '', more: Partial<Omit<Para, 'kind' | 'runs'>> & Partial<Fmt> = {}): Para => {
  const { align = 'left', list = 'none', spacing = 1, ...fmt } = more;
  return { kind: 'para', runs: text === '' ? [] : [{ ...plain, ...fmt, text }], align, list, spacing };
};
export const docOf = (...blocks: (Block | string)[]): Doc => ({
  blocks: blocks.length === 0 ? [para()] : blocks.map((b) => (typeof b === 'string' ? para(b) : b)),
  page: { orientation: 'portrait', margins: 'normal', header: '', footer: '', numbers: 'none' },
  saved: null, dirty: false, printed: null,
});

export const textOf = (p: Para) => p.runs.map((r) => r.text).join('');
const sameFmt = (a: Fmt, b: Fmt) => a.bold === b.bold && a.italic === b.italic && a.underline === b.underline && a.size === b.size && a.font === b.font;
const fmtOf = ({ bold, italic, underline, size, font }: Fmt): Fmt => ({ bold, italic, underline, size, font });

// Runs with the empty ones dropped and neighbours of one format joined.
export function tidy(runs: readonly Run[]): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    if (r.text === '') continue;
    const last = out[out.length - 1];
    if (last && sameFmt(last, r)) out[out.length - 1] = { ...last, text: last.text + r.text };
    else out.push(r);
  }
  return out;
}

// The format of each character of a paragraph, in order.
export function chars(p: Para): { c: string; f: Fmt }[] {
  return p.runs.flatMap((r) => [...r.text].map((c) => ({ c, f: fmtOf(r) })));
}
const fromChars = (cs: readonly { c: string; f: Fmt }[]): Run[] => tidy(cs.map(({ c, f }) => ({ ...f, text: c })));

// A place in the document: a block, and how many characters into it.
export interface Pos { block: number; offset: number }
// A selection, the earlier place first. Collapsed when both are the same.
export interface Sel { from: Pos; to: Pos }
export const collapsed = (s: Sel) => s.from.block === s.to.block && s.from.offset === s.to.offset;
export const caret = (block: number, offset: number): Sel => ({ from: { block, offset }, to: { block, offset } });

// The word the cursor is in, as Word takes it when a format is chosen with nothing selected.
export function wordAt(p: Para, offset: number): [number, number] {
  const t = textOf(p);
  const isWord = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}'’-]/u.test(c);
  let a = offset;
  let b = offset;
  while (isWord(t[a - 1])) a--;
  while (isWord(t[b])) b++;
  return [a, b];
}

// The selection a character format applies to: what is selected, or the word under the cursor.
export function reach(doc: Doc, sel: Sel): Sel {
  if (!collapsed(sel)) return sel;
  const b = doc.blocks[sel.from.block];
  if (b?.kind !== 'para') return sel;
  const [a, z] = wordAt(b, sel.from.offset);
  return { from: { block: sel.from.block, offset: a }, to: { block: sel.from.block, offset: z } };
}

const changed = (doc: Doc, blocks: readonly Block[]): Doc => ({ ...doc, blocks, dirty: true });

// The part of each paragraph that a selection covers.
function spans(doc: Doc, sel: Sel): { block: number; a: number; z: number }[] {
  const out: { block: number; a: number; z: number }[] = [];
  for (let i = sel.from.block; i <= sel.to.block; i++) {
    const b = doc.blocks[i];
    if (b?.kind !== 'para') continue;
    const len = textOf(b).length;
    out.push({ block: i, a: i === sel.from.block ? Math.min(sel.from.offset, len) : 0, z: i === sel.to.block ? Math.min(sel.to.offset, len) : len });
  }
  return out;
}

// Give the selected characters this format.
export function format(doc: Doc, sel0: Sel, patch: Partial<Fmt>): Doc {
  const sel = reach(doc, sel0);
  const parts = spans(doc, sel).filter((s) => s.z > s.a);
  if (parts.length === 0) return doc;
  const blocks = [...doc.blocks];
  for (const s of parts) {
    const p = blocks[s.block] as Para;
    blocks[s.block] = { ...p, runs: fromChars(chars(p).map((x, i) => (i >= s.a && i < s.z ? { c: x.c, f: { ...x.f, ...patch } } : x))) };
  }
  return changed(doc, blocks);
}

export type Mark = 'bold' | 'italic' | 'underline';

// What the selected characters have in common, for the toolbar.
export function formatAt(doc: Doc, sel0: Sel): { bold: boolean; italic: boolean; underline: boolean; size: number | null; font: FontId | null } {
  const sel = reach(doc, sel0);
  let fs = spans(doc, sel).flatMap((s) => chars(doc.blocks[s.block] as Para).slice(s.a, s.z).map((x) => x.f));
  if (fs.length === 0) {
    // Nothing selected and no word: the character before the cursor, or the paragraph's first.
    const b = doc.blocks[sel.from.block];
    const cs = b?.kind === 'para' ? chars(b) : [];
    const f = cs[sel.from.offset - 1]?.f ?? cs[0]?.f ?? plain;
    fs = [f];
  }
  const all = (k: Mark) => fs.every((f) => f[k]);
  const one = <K extends 'size' | 'font'>(k: K) => (fs.every((f) => f[k] === (fs[0] as Fmt)[k]) ? (fs[0] as Fmt)[k] : null);
  return { bold: all('bold'), italic: all('italic'), underline: all('underline'), size: one('size'), font: one('font') };
}

// Bold, italic or underline: put on, unless all of the selection has it already, when it is taken off.
export function toggle(doc: Doc, sel: Sel, mark: Mark): Doc {
  const r = reach(doc, sel);
  if (spans(doc, r).every((s) => s.z === s.a)) return doc;
  return format(doc, r, { [mark]: !formatAt(doc, r)[mark] });
}

// Alignment, list and line spacing belong to whole paragraphs: every one the selection touches.
export function setParas(doc: Doc, sel: Sel, patch: Partial<Pick<Para, 'align' | 'list' | 'spacing'>>): Doc {
  const blocks = doc.blocks.map((b, i) => (b.kind === 'para' && i >= sel.from.block && i <= sel.to.block ? { ...b, ...patch } : b));
  return changed(doc, blocks);
}

export function paraAt(doc: Doc, sel: Sel): Para | undefined {
  const b = doc.blocks[sel.from.block];
  return b?.kind === 'para' ? b : undefined;
}

// Bullets or numbering: put on, or taken off when every paragraph selected has it.
export function toggleList(doc: Doc, sel: Sel, list: 'bullet' | 'number'): Doc {
  const ps = doc.blocks.slice(sel.from.block, sel.to.block + 1).filter((b): b is Para => b.kind === 'para');
  return setParas(doc, sel, { list: ps.length > 0 && ps.every((p) => p.list === list) ? 'none' : list });
}

// Enter: the paragraph is split at the cursor (what was selected is replaced). The new paragraph keeps the old one's layout.
export function splitPara(doc: Doc, sel: Sel): { doc: Doc; sel: Sel } {
  const b = doc.blocks[sel.from.block];
  if (b?.kind !== 'para' || sel.to.block !== sel.from.block) return { doc, sel };
  const cs = chars(b);
  const first: Para = { ...b, runs: fromChars(cs.slice(0, sel.from.offset)) };
  const second: Para = { ...b, runs: fromChars(cs.slice(sel.to.offset)) };
  const blocks = [...doc.blocks.slice(0, sel.from.block), first, second, ...doc.blocks.slice(sel.from.block + 1)];
  return { doc: changed(doc, blocks), sel: caret(sel.from.block + 1, 0) };
}

export const MAX_ROWS = 8;
export const MAX_COLS = 6;

// A table of empty cells, put in after the block the cursor is in.
export function insertTable(doc: Doc, after: number, rows: number, cols: number): Doc | string {
  if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 1 || cols < 1) return 'A table needs at least one row and one column.';
  if (rows > MAX_ROWS || cols > MAX_COLS) return `This page takes a table of up to ${MAX_COLS} columns and ${MAX_ROWS} rows.`;
  const table: Table = { kind: 'table', cells: Array.from({ length: rows }, () => Array.from({ length: cols }, () => '')) };
  const at = Math.min(Math.max(after, -1), doc.blocks.length - 1) + 1;
  const blocks = [...doc.blocks.slice(0, at), table, ...doc.blocks.slice(at)];
  // A document does not end with a table: there is always a paragraph to type in after it.
  if (blocks[blocks.length - 1]?.kind === 'table') blocks.push(para());
  return changed(doc, blocks);
}

export function setPage(doc: Doc, patch: Partial<PageSetup>): Doc {
  return { ...doc, page: { ...doc.page, ...patch }, dirty: true };
}

// Save As: a name, a folder and a type. The name follows the rules of file names.
export function saveAs(doc: Doc, name: string, folder: Folder, type: FileType): Doc | string {
  const clean = name.trim().replace(new RegExp(`\\.${type}$`, 'i'), '');
  const fault = nameFault(clean);
  if (fault) return fault;
  return { ...doc, saved: { name: clean, folder, type }, dirty: false };
}

export function print(doc: Doc, copies: number): Doc | string {
  if (!Number.isInteger(copies) || copies < 1 || copies > 99) return 'The number of copies is a whole number from 1 to 99.';
  return { ...doc, printed: { copies } };
}

export const fileName = (s: Saved) => `${s.name}.${s.type}`;
export function wordCount(doc: Doc): number {
  return doc.blocks.flatMap((b) => (b.kind === 'para' ? [textOf(b)] : b.cells.flat())).join(' ').split(/\s+/).filter(Boolean).length;
}
