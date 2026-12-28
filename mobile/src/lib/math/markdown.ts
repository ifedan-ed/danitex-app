// Markdown as danitex writes it, read into a tree the phone draws natively
// (components/Markdown.tsx): GitHub-flavoured Markdown (headings, bold,
// italic, strikethrough, code, lists nested and ticked, tables, quotes,
// rules, links, pictures, line breaks) with maths in dollars.
//
// The parser is markdown-it, the website's own (web/src/math/render.ts), so a
// text reads the same on the site and the phone. The maths rules are the
// website's too, added here as markdown-it rules rather than the site's
// placeholder pass, so maths works inside every element (a table cell, a list
// item, a quote):
//
// - $$…$$ and \[…\] are display maths, on lines of their own or mid-paragraph;
// - $…$ and \(…\) are inline maths; a $ opens only before something other
//   than a space and closes only after something other than a space and not
//   before a digit (Pandoc's rule), so "costs $5 and $10" stays prices;
// - \$ is a plain dollar, and code is never maths.
//
// Raw HTML is never drawn (markdown-it's html is off: a "<b>" is shown as
// written). Pictures are kept with their address; the component decides
// which addresses it fetches. Pure, so the tests hold it.
import MarkdownIt, { type StateBlock, type StateInline, type Token } from "markdown-it";

// The website's own tidying of blank lines, read across the repo by Metro.
import { tidyBlankLines } from "../../../../web/src/text/blankLines";

/** A run of a paragraph: words in their style, code, maths, a picture, a
 * line break. `href` is set on the words and code of a link. */
export type MdInline =
  | { t: "text"; s: string; bold?: boolean; italic?: boolean; strike?: boolean; underline?: boolean; href?: string }
  | { t: "code"; s: string; href?: string }
  | { t: "math"; tex: string }
  // Display maths written mid-paragraph ("so $$x = 2$$ and…"): drawn on a
  // line of its own, as the website does.
  | { t: "display"; tex: string }
  | { t: "image"; src: string; alt: string }
  | { t: "break" };

export type Align = "left" | "center" | "right" | null;

export type MdBlock =
  | { t: "para"; parts: MdInline[] }
  | { t: "heading"; level: number; parts: MdInline[] }
  | { t: "list"; ordered: boolean; start: number; tight: boolean; items: MdItem[] }
  | { t: "quote"; blocks: MdBlock[] }
  | { t: "code"; s: string; lang: string }
  | { t: "rule" }
  | { t: "math"; tex: string }
  | { t: "table"; align: Align[]; head: MdInline[][]; rows: MdInline[][][] };

/** A list item: its blocks, and for a task list whether it is ticked. */
export type MdItem = { blocks: MdBlock[]; checked?: boolean };

/** A top-level block with the source it came from: what a component
 * compares to skip drawing a block again (a streamed answer grows only at
 * its end, so only its last block changes). */
export type MdTop = { block: MdBlock; src: string };

// ── Maths, as markdown-it rules ─────────────────────────────────────────

/** Where the closing delimiter is from `from`, skipping escapes; -1 when
 * none. A single $ never closes on a $$. */
function findClose(src: string, from: number, end: number, delim: string): number {
  for (let j = from; j < end; j++) {
    if (src[j] === "\\") { j++; continue; }
    if (src.startsWith(delim, j)) {
      if (delim === "$" && src[j + 1] === "$") return -1;
      return j;
    }
  }
  return -1;
}

/** $…$, $$…$$, \(…\) and \[…\] within a paragraph. */
function mathInline(state: StateInline, silent: boolean): boolean {
  const { src, pos, posMax } = state;
  const c = src[pos];
  let open = 0;
  let close = -1;
  let display = false;
  if (c === "\\" && (src[pos + 1] === "(" || src[pos + 1] === "[")) {
    display = src[pos + 1] === "[";
    open = 2;
    close = src.indexOf(display ? "\\]" : "\\)", pos + 2);
    if (close < 0 || close >= posMax) return false;
  } else if (c === "$" && src[pos + 1] === "$") {
    display = true;
    open = 2;
    close = src.indexOf("$$", pos + 2);
    if (close < 0 || close >= posMax || close === pos + 2) return false;
  } else if (c === "$") {
    const next = src[pos + 1];
    if (next === undefined || /\s/.test(next)) return false;
    open = 1;
    close = findClose(src, pos + 1, posMax, "$");
    // Pandoc's rule: not after a space, not before a digit; look further.
    while (close > 0 && (/\s/.test(src[close - 1] ?? "") || /[0-9]/.test(src[close + 1] ?? ""))) {
      close = findClose(src, close + 1, posMax, "$");
    }
    if (close < 0) return false;
  } else {
    return false;
  }
  if (!silent) {
    const token = state.push(display ? "math_display" : "math_inline", "", 0);
    token.content = src.slice(pos + open, close).trim();
  }
  state.pos = close + open;
  return true;
}

/** A $$ or \[ that starts a line: display maths over one or more lines.
 * Words after the closing delimiter on its line make it a paragraph's
 * maths instead (the inline rule). */
function mathBlock(state: StateBlock, startLine: number, endLine: number, silent: boolean): boolean {
  const start = state.bMarks[startLine] + state.tShift[startLine];
  const max = state.eMarks[startLine];
  // Indented four or more is a paragraph's continuation, not a new block.
  if (state.sCount[startLine] - state.blkIndent >= 4) return false;
  const first = state.src.slice(start, max);
  const opener = first.startsWith("$$") ? "$$" : first.startsWith("\\[") ? "\\[" : null;
  if (!opener) return false;
  const closer = opener === "$$" ? "$$" : "\\]";
  let line = startLine;
  let body: string;
  const rest = first.slice(2);
  const same = rest.indexOf(closer);
  if (same >= 0) {
    if (rest.slice(same + 2).trim()) return false;
    body = rest.slice(0, same);
  } else {
    const lines = [rest];
    let found = false;
    for (line = startLine + 1; line < endLine; line++) {
      const s = state.src.slice(state.bMarks[line] + state.tShift[line], state.eMarks[line]);
      const at = s.indexOf(closer);
      if (at >= 0) {
        if (s.slice(at + 2).trim()) return false;
        lines.push(s.slice(0, at));
        found = true;
        break;
      }
      lines.push(s);
    }
    if (!found) return false;
    body = lines.join("\n");
  }
  if (!body.trim()) return false;
  if (silent) return true;
  state.line = line + 1;
  const token = state.push("math_block", "math", 0);
  token.content = body.trim();
  token.map = [startLine, state.line];
  return true;
}

// JAMB and SAT mark the words the question asks about with <u>…</u>.
// Recognise only the two literal markers outside code, escapes and maths.
// The pair is checked after tokenisation so a closing marker in code cannot
// end the underline. HTML stays off.
function questionUnderline(state: StateInline, silent: boolean): boolean {
  const { src, pos } = state;
  const marker = src.startsWith("<u>", pos) ? "<u>" : src.startsWith("</u>", pos) ? "</u>" : "";
  if (!marker || pos + marker.length > state.posMax) return false;
  if (!silent) state.push("question_underline", "", 0).content = marker;
  state.pos += marker.length;
  return true;
}

/** The parser, configured once: GFM's tables and strikethrough are
 * markdown-it's own; bare https:// addresses become links (GFM's
 * autolinks), "www." and e-mail shapes do not. Indented code is off: a
 * learner's or a model's indented line is words, and fenced code is how
 * code is written. */
function makeParser(): MarkdownIt {
  const md = new MarkdownIt({ html: false, linkify: true, typographer: false });
  md.linkify.set({ fuzzyLink: false, fuzzyEmail: false, fuzzyIP: false });
  md.disable("code");
  md.inline.ruler.before("escape", "math_inline", mathInline);
  md.inline.ruler.before("escape", "question_underline", questionUnderline);
  md.block.ruler.before("fence", "math_block", mathBlock, { alt: ["paragraph", "reference", "blockquote", "list"] });
  return md;
}

const md = makeParser();

// ── Tokens to the tree ──────────────────────────────────────────────────

type Style = { bold: boolean; italic: boolean; strike: boolean; href?: string };

/** A paragraph's inline tokens as runs, neighbouring words of one style
 * joined. With `breaks`, a single line break in the source is kept (a
 * chat message); without, it is a space (a lesson). */
export function inlineRuns(children: readonly Token[] | null, breaks = true): MdInline[] {
  const out: MdInline[] = [];
  const pending: Token[] = [];
  const paired = new Set<Token>();
  for (const tk of children ?? []) {
    if (tk.type !== "question_underline") continue;
    if (tk.content === "<u>") pending.push(tk);
    else {
      const start = pending.pop();
      if (start) paired.add(start).add(tk);
    }
  }
  let underline = 0;
  const stack: Style[] = [{ bold: false, italic: false, strike: false }];
  const top = () => stack[stack.length - 1];
  const words = (s: string) => {
    if (!s) return;
    const st = top();
    const last = out[out.length - 1];
    if (last?.t === "text" && !!last.bold === st.bold && !!last.italic === st.italic && !!last.strike === st.strike && !!last.underline === (underline > 0) && last.href === st.href) {
      last.s += s;
      return;
    }
    out.push({ t: "text", s, ...(st.bold ? { bold: true } : {}), ...(st.italic ? { italic: true } : {}),
      ...(st.strike ? { strike: true } : {}), ...(underline ? { underline: true } : {}), ...(st.href ? { href: st.href } : {}) });
  };
  for (const tk of children ?? []) {
    switch (tk.type) {
      case "text": words(tk.content); break;
      case "question_underline":
        if (paired.has(tk)) underline += tk.content === "<u>" ? 1 : -1;
        else words(tk.content);
        break;
      case "softbreak": if (breaks) out.push({ t: "break" }); else words(" "); break;
      case "hardbreak": out.push({ t: "break" }); break;
      case "code_inline": out.push({ t: "code", s: tk.content, ...(top().href ? { href: top().href } : {}) }); break;
      case "math_inline": out.push({ t: "math", tex: tk.content }); break;
      case "math_display": out.push({ t: "display", tex: tk.content }); break;
      case "image": out.push({ t: "image", src: tk.attrGet("src") ?? "", alt: tk.content }); break;
      case "strong_open": stack.push({ ...top(), bold: true }); break;
      case "em_open": stack.push({ ...top(), italic: true }); break;
      case "s_open": stack.push({ ...top(), strike: true }); break;
      case "link_open": stack.push({ ...top(), href: tk.attrGet("href") ?? "" }); break;
      case "strong_close": case "em_close": case "s_close": case "link_close":
        if (stack.length > 1) stack.pop();
        break;
      // html_inline cannot occur (html is off); anything else unknown is
      // shown as its text rather than lost.
      default: words(tk.content);
    }
  }
  return out;
}

/** A task list item starts "[ ] " or "[x] ": the box is taken off the
 * words and said in `checked`. */
function taskOf(item: MdItem): MdItem {
  const first = item.blocks[0];
  if (first?.t !== "para") return item;
  const run = first.parts[0];
  if (run?.t !== "text") return item;
  const m = /^\[( |x|X)\]\s+/.exec(run.s);
  if (!m) return item;
  const parts = [{ ...run, s: run.s.slice(m[0].length) }, ...first.parts.slice(1)].filter((p) => p.t !== "text" || p.s !== "");
  return { checked: m[1] !== " ", blocks: [{ t: "para", parts }, ...item.blocks.slice(1)] };
}

function alignOf(tk: Token): Align {
  const s = tk.attrGet("style") ?? "";
  const m = /text-align:\s*(left|center|right)/.exec(s);
  return (m?.[1] as Align) ?? null;
}

/** Blocks from tokens[i] up to the closing token `until` (or the end);
 * returns the blocks and where it stopped. */
function blocksFrom(tokens: readonly Token[], i: number, until: string | null, breaks: boolean): { blocks: MdBlock[]; next: number; srcs: [number, number][] } {
  const blocks: MdBlock[] = [];
  const srcs: [number, number][] = [];
  while (i < tokens.length) {
    const tk = tokens[i];
    if (until && tk.type === until) return { blocks, next: i + 1, srcs };
    const map = (tk.map ?? [0, 0]) as [number, number];
    switch (tk.type) {
      case "paragraph_open":
        blocks.push({ t: "para", parts: inlineRuns(tokens[i + 1]?.children ?? null, breaks) });
        i += 3; // open, inline, close
        break;
      case "heading_open":
        blocks.push({ t: "heading", level: Number(tk.tag.slice(1)) || 1, parts: inlineRuns(tokens[i + 1]?.children ?? null, breaks) });
        i += 3;
        break;
      case "bullet_list_open":
      case "ordered_list_open": {
        const ordered = tk.type === "ordered_list_open";
        const close = ordered ? "ordered_list_close" : "bullet_list_close";
        const items: MdItem[] = [];
        let tight = true;
        i++;
        while (i < tokens.length && tokens[i].type !== close) {
          if (tokens[i].type === "list_item_open") {
            // A loose list's paragraphs are shown; a tight list's hidden.
            if (tokens[i + 1]?.type === "paragraph_open" && !tokens[i + 1].hidden) tight = false;
            const inner = blocksFrom(tokens, i + 1, "list_item_close", breaks);
            items.push(taskOf({ blocks: inner.blocks }));
            i = inner.next;
          } else i++;
        }
        i++;
        blocks.push({ t: "list", ordered, start: ordered ? Number(tk.attrGet("start") ?? 1) || 1 : 1, tight, items });
        break;
      }
      case "blockquote_open": {
        const inner = blocksFrom(tokens, i + 1, "blockquote_close", breaks);
        blocks.push({ t: "quote", blocks: inner.blocks });
        i = inner.next;
        break;
      }
      case "fence":
      case "code_block":
        blocks.push({ t: "code", s: tk.content.replace(/\n$/, ""), lang: tk.info.trim() });
        i++;
        break;
      case "hr":
        blocks.push({ t: "rule" });
        i++;
        break;
      case "math_block":
        blocks.push({ t: "math", tex: tk.content });
        i++;
        break;
      case "table_open": {
        const head: MdInline[][] = [];
        const rows: MdInline[][][] = [];
        const align: Align[] = [];
        let row: MdInline[][] | null = null;
        let inHead = false;
        i++;
        for (; i < tokens.length && tokens[i].type !== "table_close"; i++) {
          const t = tokens[i];
          if (t.type === "thead_open") inHead = true;
          else if (t.type === "thead_close") inHead = false;
          else if (t.type === "tr_open") row = [];
          else if (t.type === "tr_close" && row) { if (inHead) head.push(...row); else rows.push(row); row = null; }
          else if (t.type === "th_open" || t.type === "td_open") {
            if (inHead) align.push(alignOf(t));
            row?.push(inlineRuns(tokens[i + 1]?.type === "inline" ? tokens[i + 1].children : null, breaks));
          }
        }
        i++;
        blocks.push({ t: "table", align, head, rows });
        break;
      }
      default:
        // An html_block cannot occur (html is off); a stray close is skipped.
        i++;
    }
    if (!until && blocks.length > srcs.length) srcs.push(map);
  }
  return { blocks, next: i, srcs };
}

/** The tree of a whole text, each top-level block with its source lines.
 * `breaks` (the default) keeps a single line break, as the website's short
 * text does (a chat message, a question); false makes it a space, as its
 * documents do (a lesson), so a line wrapped in the source reads on. */
export function parseMarkdown(src: string, opts: { breaks?: boolean } = {}): MdTop[] {
  // Line ends made "\n" and runs of empty lines one paragraph break, as on
  // the website (web/src/text/blankLines.ts); code is left as written.
  const text = tidyBlankLines(String(src ?? ""));
  const breaks = opts.breaks !== false;
  const tokens = md.parse(text, {});
  const { blocks, srcs } = blocksFrom(tokens, 0, null, breaks);
  const lines = text.split("\n");
  return blocks.map((block, k) => ({ block, src: lines.slice(srcs[k]?.[0] ?? 0, srcs[k]?.[1] ?? 0).join("\n") }));
}

/** The words of runs, for a table's column widths and accessibility. */
export function runsText(parts: readonly MdInline[]): string {
  return parts.map((p) => (p.t === "text" || p.t === "code" ? p.s : p.t === "math" || p.t === "display" ? p.tex : p.t === "image" ? p.alt : " ")).join("");
}
