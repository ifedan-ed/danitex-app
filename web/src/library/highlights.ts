// Painting a reader's highlights on the chapter the browser has drawn.
//
// A highlight is a range of the chapter's own words, the same on the
// website and in the app (anchors.ts; docs/library.md, "Highlights"). This
// file is the browser's half: the chapter's drawn text, read from the DOM,
// for anchors.ts to find the chapter's words in; a selection as a stretch
// of that text; and the <mark> elements wrapped round a stretch.
//
// Offsets here are into the chapter's **rendered text**: what a reader
// would get by selecting the whole chapter and copying it. They are worked
// out afresh from the page each time and never stored, so nothing kept
// depends on how the page happened to be drawn.
//
// Maths is skipped. KaTeX renders one formula as dozens of nested
// elements, and it also prints the formula a second time into a hidden
// MathML copy for screen readers. Counting either would tie the text to
// KaTeX's internals, and splitting a text node inside a formula would
// break the typesetting outright. So a formula counts as nothing at all,
// and a highlight that runs across one paints the words either side.

import type { Place } from './anchors';

export const COLOURS = ['yellow', 'green', 'blue', 'pink'] as const;
export type Colour = (typeof COLOURS)[number];

/** A highlight as it is painted: a stretch of the rendered text. */
export interface Span extends Place {
  id: number;
  colour: Colour;
  note?: string;
}

/** An element whose text is not part of the chapter's running text. */
function skipped(el: Element): boolean {
  return el.classList.contains('katex') || el.tagName === 'SCRIPT' || el.tagName === 'STYLE';
}

/**
 * Every text node of a container with the offset at which it begins,
 * in document order, skipping maths.
 */
export function textRuns(root: Node): { node: Text; start: number; end: number }[] {
  const out: { node: Text; start: number; end: number }[] = [];
  let at = 0;
  const walk = (n: Node) => {
    if (n.nodeType === 3) {
      const text = n as Text;
      const len = text.data.length;
      if (len > 0) out.push({ node: text, start: at, end: at + len });
      at += len;
      return;
    }
    if (n.nodeType !== 1) return;
    if (skipped(n as Element)) return;
    for (const child of Array.from(n.childNodes)) walk(child);
  };
  walk(root);
  return out;
}

/** The whole chapter as a reader would copy it. */
export function plainText(root: Node): string {
  return textRuns(root).map((r) => r.node.data).join('');
}

/**
 * The stretch of the chapter's rendered text a selection covers, or null
 * when it is empty, outside the chapter, or inside a formula.
 */
export function offsetsOf(root: Node, range: Range): Place | null {
  if (range.collapsed) return null;
  const runs = textRuns(root);
  const find = (node: Node, offset: number): number | null => {
    for (const r of runs) {
      if (r.node === node) return r.start + offset;
    }
    return null;
  };
  const start = find(range.startContainer, range.startOffset);
  const end = find(range.endContainer, range.endOffset);
  if (start === null || end === null || end <= start) return null;
  return { start, end };
}

/**
 * Paint the highlights onto the rendered chapter, in reading order so an
 * overlap shows the later one's colour.
 *
 * Each run of text covered by a highlight is wrapped in its own <mark>, so
 * one that crosses a bold word or a link still paints every part of it
 * without moving anything in the document.
 */
export function paint(root: Element, spans: readonly Span[]) {
  unpaint(root);
  for (const m of [...spans].sort((a, b) => a.start - b.start)) {
    // Recomputed each time: wrapping splits text nodes, so the runs from
    // before the previous highlight was painted are already stale.
    for (const run of textRuns(root)) {
      const from = Math.max(run.start, m.start);
      const to = Math.min(run.end, m.end);
      if (to <= from) continue;
      // The line breaks Markdown leaves between two paragraphs or two list
      // items are not words: wrapping one would put a <mark> where only a
      // block may stand (straight inside a <ul>).
      if (/^\s*\n\s*$/.test(run.node.data)) continue;
      wrap(run.node, from - run.start, to - run.start, m);
    }
  }
}

function wrap(node: Text, from: number, to: number, m: Span) {
  const middle = from === 0 ? node : node.splitText(from);
  if (to - from < middle.data.length) middle.splitText(to - from);
  const el = node.ownerDocument.createElement('mark');
  el.className = `lb-mark is-${m.colour}`;
  el.dataset.highlight = String(m.id);
  if (m.note) el.title = m.note;
  middle.replaceWith(el);
  el.appendChild(middle);
}

/** Take every painted mark off again, joining the text back together. */
export function unpaint(root: Element) {
  for (const el of Array.from(root.querySelectorAll('mark[data-highlight]'))) {
    const parent = el.parentNode;
    if (!parent) continue;
    while (el.firstChild) parent.insertBefore(el.firstChild, el);
    parent.removeChild(el);
    parent.normalize();
  }
}

/** "about 7 minutes", from a word count. Adults read ~230 words a minute;
 *  a textbook with maths in it is slower, so this uses 180. */
export function readingTime(words: number): string {
  const mins = Math.max(1, Math.round(words / 180));
  return `about ${mins} minute${mins === 1 ? '' : 's'}`;
}

// How long the whole book takes, for the shelf and the title page. A
// chapter is given in minutes (readingTime); a book of several hours is
// unreadable that way, so this one carries hours. 180 words a minute is
// the usual figure for study reading, slower than a novel.
export function bookTime(words: number): string {
  const mins = Math.max(1, Math.round(words / 180));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

// A cover drawn from the title itself. danitex holds no cover art and
// serves no image for one, so a book either shows something honest or
// shows a grey box. The initials are taken from the title's own words,
// and the hue from the slug, so a book looks the same on every screen
// and two books rarely look alike.
export function coverFace(title: string, slug: string): { initials: string; hue: number } {
  const words = title.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean);
  const skip = new Set(['the', 'a', 'an', 'of', 'and', 'to', 'in', 'for', 'on']);
  const kept = words.filter((w) => !skip.has(w.toLowerCase()));
  const from = (kept.length > 0 ? kept : words).slice(0, 2);
  const initials = from.map((w) => w[0]!.toUpperCase()).join('') || '?';
  let n = 0;
  for (const ch of slug) n = (n * 31 + ch.charCodeAt(0)) % 360;
  return { initials, hue: n };
}
