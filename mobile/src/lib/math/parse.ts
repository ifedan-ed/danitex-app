// Question text, explanations and lessons as danitex stores them: Markdown
// with maths in dollars (docs/question-bank.md), read by the website's rules
// (web/src/math/render.ts) so the phone shows exactly what the site shows:
//
// - $$…$$ (or \[…\]) is display maths, and may span lines;
// - $…$ (or \(…\)) is inline maths only when the opening $ is followed by
//   something other than a space and the closing $ is preceded by something
//   other than a space and not followed by a digit (Pandoc's rule), so
//   "costs $5 and $10" stays prices;
// - \$ is a plain dollar; an unclosed $ is just a dollar;
// - `code` is never maths.
//
// The parser turns text into blocks (paragraphs, headings, list items,
// display maths) of inline pieces (words, bold, italic, code, maths), which
// components/MathText.tsx draws natively. Pure, so tests hold it.

export type Inline =
  | { t: "text"; s: string; bold?: boolean; italic?: boolean }
  | { t: "code"; s: string }
  // A Markdown link [words](address) or a bare https:// address: its words
  // drawn tappable (components/MathText, lib/links decides where it opens).
  | { t: "link"; s: string; href: string }
  | { t: "math"; tex: string };

export type Block =
  | { t: "para"; parts: Inline[] }
  | { t: "heading"; level: number; parts: Inline[] }
  | { t: "item"; marker: string; parts: Inline[] }
  | { t: "display"; tex: string };

/** The index of the closing delimiter from `from`, or -1. */
function findClose(src: string, from: number, delim: string): number {
  for (let j = from; j < src.length; j++) {
    if (src[j] === "\\") { j++; continue; }
    if (src.startsWith(delim, j)) {
      if (delim === "$" && src[j + 1] === "$") return -1;
      return j;
    }
  }
  return -1;
}

/** Inline pieces of one line or paragraph. */
export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let text = "";
  let bold = false;
  let italic = false;
  const flush = () => {
    if (text) out.push({ t: "text", s: text, ...(bold ? { bold } : {}), ...(italic ? { italic } : {}) });
    text = "";
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "\\" && src[i + 1] === "$") { text += "$"; i++; continue; }
    if (c === "\\" && src[i + 1] === "(") {
      const end = src.indexOf("\\)", i + 2);
      if (end > 0) { flush(); out.push({ t: "math", tex: src.slice(i + 2, end).trim() }); i = end + 1; continue; }
    }
    if (c === "`") {
      const end = src.indexOf("`", i + 1);
      if (end > 0) { flush(); out.push({ t: "code", s: src.slice(i + 1, end) }); i = end; continue; }
    }
    // [words](address), not a picture's ![alt](…), which lessons draw
    // as pictures (features/learn/reading.ts) before text gets here.
    if (c === "[" && src[i - 1] !== "!") {
      const m = /^\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/.exec(src.slice(i));
      if (m) { flush(); out.push({ t: "link", s: m[1], href: m[2] }); i += m[0].length - 1; continue; }
    }
    // A bare address, without the full stop or bracket that ends a sentence.
    if (c === "h" && (i === 0 || /[\s(]/.test(src[i - 1]))) {
      const m = /^https?:\/\/[^\s<>]*[^\s<>().,;:!?'"\]]/.exec(src.slice(i));
      if (m) { flush(); out.push({ t: "link", s: m[0], href: m[0] }); i += m[0].length - 1; continue; }
    }
    if (c === "*" && src[i + 1] === "*") { flush(); bold = !bold; i++; continue; }
    if ((c === "*" || c === "_") && src[i + 1] !== " " && (c === "*" || /\W|^$/.test(src[i - 1] ?? ""))) {
      const end = src.indexOf(c, i + 1);
      if (end > i + 1 && src[end - 1] !== " ") { flush(); italic = true; text = ""; out.push(...parseInline(src.slice(i + 1, end)).map((p) => (p.t === "text" ? { ...p, italic: true, ...(bold ? { bold } : {}) } : p))); italic = false; i = end; continue; }
    }
    if (c === "$" && src[i + 1] !== "$" && src[i + 1] !== undefined && !/\s/.test(src[i + 1])) {
      let end = findClose(src, i + 1, "$");
      while (end > 0 && (/\s/.test(src[end - 1] ?? "") || /[0-9]/.test(src[end + 1] ?? ""))) end = findClose(src, end + 1, "$");
      if (end > 0) { flush(); out.push({ t: "math", tex: src.slice(i + 1, end) }); i = end; continue; }
    }
    text += c;
  }
  flush();
  return out;
}

/**
 * Whether a line ends in a Markdown hard break: a backslash (one not itself
 * escaped by another), or two or more spaces. Books set a title page or a
 * question's parts line by line this way ("**The Mole Concept**\" then the
 * author); read as ordinary text the backslash was drawn, and the lines
 * ran together. Only the drawing changes: the chapter's stored text, and
 * so its highlights' anchors, which count words (features/learn/anchors.ts
 * and the server's internal/library/anchor), are the same.
 */
export function hardBreak(line: string): boolean {
  return /(^|[^\\])(\\\\)*\\$/.test(line) || / {2,}$/.test(line);
}

/** Blocks of a whole text. */
export function parseBlocks(src: string): Block[] {
  const blocks: Block[] = [];
  // Display maths first: $$…$$ and \[…\] may span lines and sit mid-paragraph.
  const pieces: { display?: string; text?: string }[] = [];
  let rest = String(src ?? "").replace(/\r\n/g, "\n");
  const re = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/;
  for (let m = re.exec(rest); m; m = re.exec(rest)) {
    if (m.index > 0) pieces.push({ text: rest.slice(0, m.index) });
    pieces.push({ display: (m[1] ?? m[2]).trim() });
    rest = rest.slice(m.index + m[0].length);
  }
  if (rest) pieces.push({ text: rest });
  for (const p of pieces) {
    if (p.display !== undefined) { blocks.push({ t: "display", tex: p.display }); continue; }
    // The paragraph or list item being read, its lines as written; `item`
    // is its marker when it is a list item, and `broke` says whether its
    // last line ended in a hard break.
    let para = "";
    let item: string | null = null;
    let broke = false;
    const endPara = () => {
      const s = para.trim();
      if (s) blocks.push(item === null ? { t: "para", parts: parseInline(s) } : { t: "item", marker: item, parts: parseInline(s) });
      para = "";
      item = null;
      broke = false;
    };
    for (const line of (p.text ?? "").split("\n")) {
      const h = /^(#{1,6})\s+(.*)$/.exec(line);
      const li = /^\s*([-*•]|\d+[.)])\s+(.*)$/.exec(line);
      if (!line.trim()) { endPara(); continue; }
      if (h) { endPara(); blocks.push({ t: "heading", level: h[1].length, parts: parseInline(h[2]) }); continue; }
      if (li) { endPara(); item = /\d/.test(li[1]) ? li[1] : "•"; para = li[2].trim(); broke = hardBreak(line); continue; }
      if (broke) {
        // The line before ended in a hard break: this line goes on the
        // same paragraph or list item, on a line of its own. The break's
        // backslash is markup, not a character to draw.
        para = para.replace(/\\$/, "") + "\n" + line.trim();
      } else {
        // Otherwise a line after a list item starts a paragraph, and a
        // paragraph's lines run on as one, as before.
        if (item !== null) endPara();
        para = para ? para + " " + line.trim() : line.trim();
      }
      broke = hardBreak(line);
    }
    endPara();
  }
  return blocks;
}

/**
 * The text MathText draws for these blocks, as one string: each block's
 * words as written, a line break between blocks. Maths, list markers and
 * display formulas are drawn but are not text and count as nothing.
 * starts[b][p] is where part p of block b begins in it (a formula's place
 * is where the words after it begin) and spans[b] is where block b begins
 * and ends. What a library chapter's highlights and read-along are placed
 * in on the phone (lib/math/marks.ts).
 */
export function drawnText(blocks: readonly Block[]): { text: string; starts: number[][]; spans: [number, number][] } {
  let text = "";
  const starts: number[][] = [];
  const spans: [number, number][] = [];
  blocks.forEach((b, i) => {
    if (i > 0) text += "\n";
    const from = text.length;
    const row: number[] = [];
    if (b.t !== "display") {
      for (const p of b.parts) {
        row.push(text.length);
        if (p.t !== "math") text += p.s;
      }
    }
    starts.push(row);
    spans.push([from, text.length]);
  });
  return { text, starts, spans };
}

/** Whether a text holds any maths or formatting, i.e. needs more than a
 * plain <Text>: most options ("12", "Lagos") do not, and are drawn cheaply. */
export function isPlain(src: string): boolean {
  // Anything Markdown could read differently from its letters: emphasis,
  // code, maths, headings, links and pictures, struck-through words, and a
  // line break followed by a list, a table row, a quote or a rule.
  return !/[$`*_#\\[~<&]|https?:\/\/|\n\s*([-+•|>=]|\d+[.)]\s)|^\s*[|>]|\n\n/.test(src);
}
