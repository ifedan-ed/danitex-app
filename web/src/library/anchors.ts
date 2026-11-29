// Where a highlight is, for any screen (docs/library.md, "Highlights").
//
// A highlight is a range of the chapter's own words: from a word of one
// block (a paragraph, a heading, a list item, a table row) to a word of the
// same or a later block. The API counts the blocks and the words in the
// chapter's text (internal/library/anchor) and sends the blocks with the
// chapter, so the website and the app, which draw the same Markdown with
// different code, mean the same words by the same four numbers.
//
// What a screen has is its own drawn text: the browser's text nodes, the
// app's runs of <Text>. This file finds each block's words in that text,
// in order (`lay`), and from then on goes both ways: an anchor to the
// stretch of drawn text to paint (`placeOf`), and a stretch the reader
// selected to an anchor (`anchorOf`).
//
// Looking, not assuming: a screen may draw what is not running text (code,
// a picture's caption, a list's numbers) and may leave something out. A
// word that is not found near where the one before it was is passed over,
// and a highlight is painted from the first of its words found to the
// last. Nothing here depends on how a screen splits lines, nests elements
// or spaces its words, so it does not move when the drawing changes.
//
// Pure: no DOM and no React Native, so one file serves both.
// mobile/src/features/learn/anchors.ts is a copy; keep the two in step.

/** A range of words: from start_word of block start_block up to, not
 *  including, end_word of block end_block. */
export interface Anchor {
  start_block: number;
  start_word: number;
  end_block: number;
  end_word: number;
}

/** A stretch of a screen's drawn text: [start, end) offsets. */
export interface Place {
  start: number;
  end: number;
}

export interface Word {
  w: string;
  start: number;
  end: number;
}

/**
 * The words of a text with their offsets: runs of letters, digits and the
 * marks written over them, in lower case. The API's rule
 * (internal/library/anchor, Words): tone marks typed as separate characters
 * stay in their word.
 */
export function wordsOf(text: string): Word[] {
  const out: Word[] = [];
  for (const m of text.matchAll(/[\p{L}\p{N}\p{M}]+/gu)) {
    out.push({ w: m[0].toLowerCase(), start: m.index, end: m.index + m[0].length });
  }
  return out;
}

/** A drawn word that is one of the chapter's. */
interface Found extends Place {
  block: number;
  word: number;
}

/** Where the chapter's words are in what a screen drew. */
export interface Layout {
  /** The chapter's blocks, as the API sent them. */
  blocks: readonly string[];
  /** words[b][w] is where word w of block b is drawn, or null. */
  words: (Place | null)[][];
  /** The drawn words that were matched, in the order they are drawn. */
  found: Found[];
}

// How far ahead a block's first words are looked for: past a code block or
// a caption the screen draws and the chapter's running text leaves out.
const BLOCK_REACH = 400;
// A block of one or two words ("Summary", "Yes") is taken only close by: a
// word that common, found far ahead, would carry every block between with it.
const SHORT_BLOCK_REACH = 40;
// How far ahead each later word of a block is looked for.
const NEXT_WORD_REACH = 6;

/**
 * Finds each block's words in a screen's drawn text. Blocks are placed in
 * order, each after the one before, so words that recur ("the") are told
 * apart by where they come.
 */
export function lay(drawn: string, blocks: readonly string[]): Layout {
  const page = wordsOf(drawn);
  const words: (Place | null)[][] = [];
  const found: Found[] = [];
  let cursor = 0;
  blocks.forEach((text, b) => {
    const said = wordsOf(text).map((x) => x.w);
    const row: (Place | null)[] = new Array(said.length).fill(null);
    words.push(row);
    if (said.length === 0) return;
    // A block starts where its first word is followed by its next ones.
    // If the screen did not draw its first word, the second or third may
    // start it, as long as three words still follow to tell the place by.
    const reach = said.length < 3 ? SHORT_BLOCK_REACH : BLOCK_REACH;
    const stop = Math.min(page.length, cursor + reach);
    for (let from = 0; from < Math.min(said.length, 3); from++) {
      const need = Math.min(said.length - from, 3);
      if (from > 0 && need < 3) break;
      let at = -1;
      for (let p = cursor; p < stop; p++) {
        if (page[p]!.w === said[from] && follow(page, p, said, from, need).length >= need) {
          at = p;
          break;
        }
      }
      if (at < 0) continue;
      const hits = follow(page, at, said, from, said.length - from);
      for (const [w, p] of hits) {
        row[w] = { start: page[p]!.start, end: page[p]!.end };
        found.push({ start: page[p]!.start, end: page[p]!.end, block: b, word: w });
      }
      cursor = hits[hits.length - 1]![1] + 1;
      return;
    }
  });
  return { blocks, words, found };
}

// Follows a block's words from page[at] (which is said[from]) until `upTo`
// of them are found or the block ends, passing over words of either side
// that are not matched nearby. Answers the pairs [word of the block, word
// of the page] found, the first pair included.
function follow(page: Word[], at: number, said: string[], from: number, upTo: number): [number, number][] {
  const hits: [number, number][] = [[from, at]];
  let p = at + 1;
  for (let i = from + 1; i < said.length && hits.length < upTo; i++) {
    for (let k = p; k < Math.min(page.length, p + NEXT_WORD_REACH); k++) {
      if (page[k]!.w === said[i]) {
        hits.push([i, k]);
        p = k + 1;
        break;
      }
    }
  }
  return hits;
}

/** Whether an anchor is a range of these blocks' words that ends after it begins. */
export function validAnchor(blocks: readonly (readonly unknown[])[], a: Anchor): boolean {
  if (a.start_block < 0 || a.end_block >= blocks.length || a.start_block > a.end_block) return false;
  if (a.start_word < 0 || a.start_word >= blocks[a.start_block]!.length) return false;
  if (a.end_word < 1 || a.end_word > blocks[a.end_block]!.length) return false;
  return a.end_block > a.start_block || a.end_word > a.start_word;
}

/**
 * The stretch of drawn text an anchor covers: from the first of its words
 * the screen drew to the last. Null when the anchor is not of this chapter
 * or none of its words were found, and then nothing is painted: a
 * highlight is never put on other words.
 */
export function placeOf(layout: Layout, a: Anchor): Place | null {
  if (!validAnchor(layout.words, a)) return null;
  let first: Place | null = null;
  let last: Place | null = null;
  for (let b = a.start_block; b <= a.end_block; b++) {
    const row = layout.words[b]!;
    const from = b === a.start_block ? a.start_word : 0;
    const to = b === a.end_block ? a.end_word : row.length;
    for (let w = from; w < to; w++) {
      const p = row[w];
      if (!p) continue;
      first ??= p;
      last = p;
    }
  }
  return first && last ? { start: first.start, end: last.end } : null;
}

/**
 * The anchor over a stretch of drawn text [start, end): from the first of
 * the chapter's words it touches to the last, with those words as the
 * chapter has them. Null when it touches none (a selection of spaces, of a
 * formula, of code).
 */
export function anchorOf(layout: Layout, start: number, end: number): { anchor: Anchor; quote: string } | null {
  if (end <= start) return null;
  const f = layout.found;
  // The first matched word that ends after the stretch begins.
  let lo = 0;
  let hi = f.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (f[mid]!.end > start) hi = mid;
    else lo = mid + 1;
  }
  let last = lo;
  while (last < f.length && f[last]!.start < end) last++;
  if (last === lo) return null;
  const a = f[lo]!;
  const z = f[last - 1]!;
  const anchor = { start_block: a.block, start_word: a.word, end_block: z.block, end_word: z.word + 1 };
  return { anchor, quote: quoteOf(layout.blocks, anchor) };
}

/**
 * The chapter's text under an anchor: from its first word to its last with
 * the punctuation between, each block's part on its own line (the API
 * keeps the same: anchor.Doc.Quote). '' for an anchor not of these blocks.
 */
export function quoteOf(blocks: readonly string[], a: Anchor): string {
  const words = blocks.map(wordsOf);
  if (!validAnchor(words, a)) return '';
  const parts: string[] = [];
  for (let b = a.start_block; b <= a.end_block; b++) {
    const ws = words[b]!;
    if (ws.length === 0) continue;
    const from = b === a.start_block ? ws[a.start_word]!.start : 0;
    const to = b === a.end_block ? ws[a.end_word - 1]!.end : blocks[b]!.length;
    if (to > from) parts.push(blocks[b]!.slice(from, to));
  }
  return parts.join('\n');
}

/** Two anchors in reading order: negative when a starts first. */
export function byPlace(a: Anchor, b: Anchor): number {
  return a.start_block - b.start_block || a.start_word - b.start_word || a.end_block - b.end_block || a.end_word - b.end_word;
}

// Words a full stop after which does not end a sentence (the narrator's
// list: internal/audiobook/script.go).
const ABBREVIATIONS = new Set(['e.g', 'i.e', 'etc', 'cf', 'vs', 'dr', 'mr', 'mrs', 'ms', 'prof', 'st', 'no', 'fig', 'eq', 'approx', 'ch']);

/**
 * The sentence around an offset of a drawn text: from after the last
 * sentence end before it to the next one, never past a line break (a
 * block ends there). What a long press on a word selects in the app.
 */
export function sentenceAround(drawn: string, offset: number): Place {
  const at = Math.min(Math.max(0, offset), drawn.length);
  const blockStart = drawn.lastIndexOf('\n', at - 1) + 1;
  let end = drawn.indexOf('\n', at);
  if (end < 0) end = drawn.length;
  let start = blockStart;
  // Each sentence end inside the block: . ! or ? with the quotes and
  // brackets that close it, then a space and something that can start a
  // sentence. "3.5", "e.g. this" and "Dr. Ade" are not ends.
  const ends = /[.!?]["')\]”’]*(?=\s+["'(“‘[]*[\p{Lu}\p{N}])/gu;
  for (const m of drawn.slice(blockStart, end).matchAll(ends)) {
    const stop = blockStart + m.index + m[0].length;
    if (m[0][0] === '.' && ABBREVIATIONS.has(/[\p{L}.]*$/u.exec(drawn.slice(blockStart, blockStart + m.index))![0].toLowerCase())) continue;
    if (stop > at) {
      end = stop;
      break;
    }
    start = stop;
  }
  while (start < end && /\s/.test(drawn[start]!)) start++;
  while (end > start && /\s/.test(drawn[end - 1]!)) end--;
  return { start, end };
}
