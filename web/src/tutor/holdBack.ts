// What of a tutor answer can be drawn while it is still being written.
//
// The answer streams in a few characters at a time (stream.ts), and each
// time the whole of it so far is drawn again. Half of a construct is not
// that construct: "**four types" is two stars and some words, "$x = -\frac"
// is TeX, "| Tooth | Shape |" is a row of pipes until the line of dashes
// under it arrives, "[practice](https://danitex.org/pr" is brackets and half
// an address. Drawn as they arrive they flash as raw syntax, then snap into
// shape when they close. So readyText gives the longest start of the text
// that draws as it will look when the answer is finished, and the rest
// waits, a few characters at most in almost every case, until it closes:
//
// - display maths ($$…$$, \[…\], a bare \begin{…} at the start of a line)
//   until it closes, wherever that is (it may span lines);
// - inline maths ($…$, \(…\)) until it closes. A $ that cannot open maths
//   is a dollar and is never held: one before a space, one whose paragraph
//   ended without a closing $, a price ("$5 and $10 each"), or one followed
//   by plain words rather than TeX;
// - bold, italic and struck words (** * _ ~~), a `code` span, and a link
//   or picture until its ")";
// - a code fence's first line until it ends, and a closing fence while it
//   is being typed; the code between is drawn as it comes (an unclosed
//   fence is already a code block, nothing in it is raw);
// - a table until the line of dashes under its header has arrived, then a
//   row at a time, each once its line has ended;
// - a line that is only a list marker, a heading's #s or a quote's > so far.
//
// It never holds for good: a $, star, bracket or backtick that stays open
// past its paragraph, or for longer than any real formula, link or bold
// phrase, is let go as the plain character it then is; and the caller
// draws the whole text once the answer is done.
//
// The rules are the renderers' own: maths as web/src/math/render.ts reads
// it (Pandoc's dollar rule, code never maths), the rest as markdown-it reads
// it on the website and in the app (mobile/src/lib/math/markdown.ts). The
// app imports this file, so both draw the same. Pure and imports nothing,
// so Metro can read it from the app; one pass over the text, a few
// microseconds per call (holdBack.test.ts times it).

/** The longest start of `text` that draws as it will when finished. Always a
 * prefix of `text` (never rewritten), so what shows only ever grows. */
export function readyText(text: string): string {
  if (!text) return '';
  const blocks = scanBlocks(text);
  let cut = blocks.cut;
  const maths = scanMaths(text, cut, blocks.code);
  cut = Math.min(cut, maths.cut);
  cut = Math.min(cut, scanInline(text, blocks.region, cut, maths.ranges, blocks.code));
  return trimBareLine(text.slice(0, cut));
}

// How long an unclosed construct is waited for before it is taken to be the
// plain characters it is: longer than any real formula, bold phrase or link
// text a tutor writes inline. Display maths and code have no limit: an
// unclosed $$ is never anything but the start of a formula.
const INLINE_MATHS_LIMIT = 300;
const EMPHASIS_LIMIT = 300;
const LINK_LIMIT = 300;

// A fence: up to three spaces, then three or more backticks or tildes.
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
// A line that starts a table row (models write tables with a leading pipe).
const PIPE_ROW = /^ {0,3}\|/;
// A table's delimiter row, complete: | --- | :---: | ---: |
const DELIMITER = /^ {0,3}\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
// What a delimiter row can be while it is still being typed.
const MAYBE_DELIMITER = /^ {0,3}\|?[\s:|-]*$/;
// A line that is only the start of a block so far: a list marker, a heading's
// #s, a quote's >, a number that may become "1.", or the start of a rule or
// setext underline ("-", "==").
const BARE = /^ {0,3}(?:[-*+]|\d{1,9}[.)]?|#{1,6}|>|-{2,}|={1,})[ \t]*$/;
// A line that starts a block of its own, so emphasis cannot run into it
// from the line before: a list item, a heading.
const BLOCK_START = /^ {0,3}(?:[-*+][ \t]|\d{1,9}[.)][ \t]|#{1,6}(?:[ \t]|$))/;

interface Blocks {
  /** Where the text must stop at the latest, for its block constructs. */
  cut: number;
  /** Where the paragraph being written begins: inline constructs (bold, a
   * link, a code span) cannot reach back past it. */
  region: number;
  /** Code fences, [start, end) each, end the text's length for an open one:
   * nothing in them is maths or Markdown. */
  code: [number, number][];
}

// The lines of the text, one pass: fences, tables, blank lines and the line
// being written. The text's last line is being written unless the text ends
// with a line break; every other line has ended, and an ended line of a table
// or a heading is drawn as it will stay.
function scanBlocks(text: string): Blocks {
  const code: [number, number][] = [];
  const lines = text.split('\n');
  const ended = text.endsWith('\n');
  let at = 0;
  let region = 0;
  let fence: { mark: string; from: number } | null = null;
  // Whether the lines are a table's rows (its delimiter row has come).
  let table = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.replace(/\r$/, '');
    const from = at;
    const next = at + lines[i]!.length + 1;
    at = next;
    const writing = i === lines.length - 1 && !ended;
    if (i === lines.length - 1 && ended) break; // the empty "line" after the last \n
    if (fence) {
      const m = FENCE.exec(line);
      const closes = m && m[1]![0] === fence.mark[0] && m[1]!.length >= fence.mark.length && !line.slice(m[0].length).trim();
      if (closes) {
        code.push([fence.from, Math.min(next, text.length)]);
        fence = null;
        region = next;
        continue;
      }
      // A closing fence being typed ("``" of "```") is held, or it would
      // show as a line of code for a moment.
      if (writing && new RegExp(`^ {0,3}\\${fence.mark[0]}+\\s*$`).test(line)) {
        code.push([fence.from, from]);
        return { cut: from, region: from, code };
      }
      continue;
    }
    const opens = FENCE.exec(line);
    // A backtick fence's first line cannot itself hold a backtick.
    if (opens && !(opens[1]![0] === '`' && line.slice(opens[0].length).includes('`'))) {
      // Its first line (the language) waits until it ends: "``" alone is
      // an unclosed code span, shown as two backticks.
      if (writing) return { cut: from, region: from, code };
      fence = { mark: opens[1]!, from };
      table = false;
      continue;
    }
    if (!line.trim()) {
      table = false;
      region = next;
      continue;
    }
    if (table) {
      // A table goes on until a blank line or a line without a pipe.
      if (line.includes('|')) {
        if (writing) return { cut: from, region: from, code };
        region = next;
        continue;
      }
      table = false;
    }
    if (PIPE_ROW.test(line)) {
      // A header row: a table only if the next line is its delimiter row.
      if (writing) return { cut: from, region: from, code };
      const below = lines[i + 1];
      const last = i + 1 === lines.length - 1;
      if (below === undefined || (last && ended)) return { cut: from, region: from, code }; // the delimiter row has not begun
      const under = below.replace(/\r$/, '');
      if (last && !ended) {
        // The delimiter row is being typed: hold the header with it.
        if (MAYBE_DELIMITER.test(under)) return { cut: from, region: from, code };
      } else if (DELIMITER.test(under) && cells(under) === cells(line)) {
        table = true;
        region = next + below.length + 1;
        at = region;
        i++;
        continue;
      }
      // Not a table: a paragraph line that starts with a pipe.
    }
    if (BLOCK_START.test(line)) region = from;
    // A heading is one line: once it has ended, nothing after joins it.
    if (/^ {0,3}#{1,6}(?:[ \t]|$)/.test(line) && !writing) region = next;
  }
  if (fence) code.push([fence.from, text.length]);
  return { cut: text.length, region: Math.min(region, text.length), code };
}

/** How many cells a table row has, as markdown-it counts them. */
function cells(row: string): number {
  // A pipe inside maths ($|x|$) does not divide cells: render.ts reads the
  // maths out before the table.
  let s = row.trim().replace(/\$[^$]*\$/g, 'M');
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  return s.replace(/\\\|/g, '').split('|').length;
}

/** Walks sorted, non-overlapping ranges alongside a position that only
 * grows: `at(i)` is the range holding i, or null. Each range is passed once,
 * so a scan stays one pass however many formulas the answer has. */
function cursor(ranges: readonly [number, number][]) {
  let k = 0;
  return (i: number): [number, number] | null => {
    while (k < ranges.length && ranges[k]![1] <= i) k++;
    const r = ranges[k];
    return r && r[0] <= i ? r : null;
  };
}

// The maths, read as web/src/math/render.ts's scanMath reads it, over the
// text up to `limit`: where the first maths still open begins (the text's
// length when none), and where each closed piece is, so the inline pass
// skips the stars and underscores inside formulas.
function scanMaths(text: string, limit: number, code: readonly [number, number][]): { cut: number; ranges: [number, number][] } {
  const ranges: [number, number][] = [];
  const inCode = cursor(code);
  let i = 0;
  while (i < limit) {
    const fenced = inCode(i);
    if (fenced) {
      i = fenced[1];
      continue;
    }
    const c = text[i];
    if (c === '`') {
      // Code is literal: a run of n backticks closes at the next run of
      // exactly n; none, and the run is just backticks.
      let n = 1;
      while (text[i + n] === '`') n++;
      const close = closingTicks(text, i + n, n, limit);
      i = close < 0 ? i + n : close + n;
      continue;
    }
    if (c === '\\') {
      const n = text[i + 1];
      if (i + 1 >= limit) return { cut: i, ranges }; // a backslash that may begin \( or \$
      if (n === '\\' || n === '`' || n === '$') {
        i += 2;
        continue;
      }
      if (text.startsWith('\\begin{', i) && /(^|\n)[ \t]*$/.test(text.slice(0, i))) {
        const end = environmentEnd(text, i, limit);
        if (end < 0) return { cut: i, ranges };
        ranges.push([i, end]);
        i = end;
        continue;
      }
      if ('\\begin{'.startsWith(text.slice(i, limit)) && /(^|\n)[ \t]*$/.test(text.slice(0, i))) return { cut: i, ranges };
      if (n === '(' || n === '[') {
        const end = text.indexOf(n === '(' ? '\\)' : '\\]', i + 2);
        if (end < 0 || end + 2 > limit) {
          // An inline \( left open past any real formula was a bracket.
          if (n === '(' && limit - i > INLINE_MATHS_LIMIT) {
            i += 2;
            continue;
          }
          return { cut: i, ranges };
        }
        ranges.push([i, end + 2]);
        i = end + 2;
        continue;
      }
      i += 2;
      continue;
    }
    if (c !== '$') {
      i++;
      continue;
    }
    if (text[i + 1] === '$') {
      const end = findClose(text, i + 2, '$$', limit);
      if (end > i + 2) {
        ranges.push([i, end + 2]);
        i = end + 2;
        continue;
      }
      // "$$$$" is two dollars pairs with nothing between: not maths.
      if (end === i + 2) {
        i += 4;
        continue;
      }
      return { cut: i, ranges };
    }
    // A $ that is the text's last character may yet open maths or "$$".
    if (i + 1 >= limit) return { cut: i, ranges };
    const next = text[i + 1]!;
    if (/\s/.test(next)) {
      i++;
      continue;
    }
    let end = findClose(text, i + 1, '$', limit);
    while (end > 0 && (/\s/.test(text[end - 1] ?? '') || /[0-9]/.test(text[end + 1] ?? ''))) end = findClose(text, end + 1, '$', limit);
    if (end > i + 1 && !/\n\s*\n/.test(text.slice(i + 1, end))) {
      // A closing $ that is the text's last character may yet become "$$"
      // or be followed by a digit, but it is drawn as maths meanwhile: the
      // formula is whole, and the rare "$x$5" only redraws.
      ranges.push([i, end + 1]);
      i = end + 1;
      continue;
    }
    if (isDollar(text, i, limit)) {
      i++;
      continue;
    }
    return { cut: i, ranges };
  }
  return { cut: limit, ranges };
}

// Whether an unclosed $ at i is a dollar sign rather than maths still being
// written: its paragraph has ended, it is a price, it is followed by plain
// words, or nothing closes it in longer than any inline formula.
function isDollar(text: string, i: number, limit: number): boolean {
  const after = text.slice(i + 1, limit);
  const blank = /\n[ \t\r]*\n/.exec(after);
  if (blank) return true;
  // "$5 and $10", "$2.50, then": a number, then words or punctuation.
  if (/^\d[\d,]*(?:\.\d+)?(?:[ \t]+[A-Za-z]{2}|[.,;:!?)][ \t\r\n]|[ \t]*\r?\n)/.test(after)) return true;
  if (after.length > INLINE_MATHS_LIMIT) return true;
  // Two plain words in a row, outside braces (\text{ and } is maths) and not
  // TeX commands (\sin \theta): a sentence, so the $ was a dollar.
  let bare = after;
  for (let before = ''; before !== bare; ) {
    before = bare;
    bare = bare.replace(/\{[^{}]*\}/g, ' ');
  }
  bare = bare.replace(/\\[A-Za-z]+/g, ' ');
  return /(?:^|[^A-Za-z])[A-Za-z]{3,}[ \t]+[A-Za-z]{3,}/.test(bare);
}

/** Where the next run of exactly n backticks starts, at or after from and
 * before limit; -1 for none. */
function closingTicks(text: string, from: number, n: number, limit: number): number {
  for (let j = from; j < limit; ) {
    if (text[j] !== '`') {
      j++;
      continue;
    }
    let m = 1;
    while (text[j + m] === '`') m++;
    if (m === n && j + m <= limit) return j;
    j += m;
  }
  return -1;
}

/** The next unescaped delimiter at or after from (wholly before limit); -1
 * for none. A single $ never closes on a "$$" (render.ts's rule). */
function findClose(text: string, from: number, delim: string, limit: number): number {
  for (let j = from; j <= limit - delim.length; j++) {
    if (text[j] === '\\') {
      j++;
      continue;
    }
    if (text.startsWith(delim, j)) {
      if (delim === '$' && text[j + 1] === '$') return -1;
      return j;
    }
  }
  return -1;
}

/** Where the environment opened at `at` ends, after its \end{name}; -1 when
 * it has not closed yet (or its name is still being typed). */
function environmentEnd(text: string, at: number, limit: number): number {
  const name = /^\\begin\{([A-Za-z]+\*?)\}/.exec(text.slice(at, limit))?.[1];
  if (!name) return -1;
  const open = `\\begin{${name}}`;
  const close = `\\end{${name}}`;
  let depth = 0;
  for (let j = at; j < limit; ) {
    if (text.startsWith(open, j)) {
      depth++;
      j += open.length;
    } else if (text.startsWith(close, j)) {
      depth--;
      j += close.length;
      if (depth === 0) return j <= limit ? j : -1;
    } else {
      j++;
    }
  }
  return -1;
}

// The inline constructs of the paragraph being written (from `from` to
// `limit`): a code span, bold, italic or struck words, a link, an <https://…>
// address. Where the first one still open begins; `limit` when none is.
function scanInline(text: string, from: number, limit: number, maths: readonly [number, number][], code: readonly [number, number][]): number {
  // Openers of emphasis not yet closed: the character, how many of the run
  // are still open, and where the run began.
  const open: { c: string; n: number; at: number }[] = [];
  const inMaths = cursor(maths);
  const inCode = cursor(code);
  let link = -1;
  let i = from;
  while (i < limit) {
    const skip = inMaths(i) ?? inCode(i);
    if (skip) {
      i = skip[1];
      continue;
    }
    const c = text[i]!;
    if (c === '\\') {
      i += 2;
      continue;
    }
    if (c === '`') {
      let n = 1;
      while (text[i + n] === '`') n++;
      const close = closingTicks(text, i + n, n, limit);
      if (close < 0) return held(i, open, link);
      i = close + n;
      continue;
    }
    if (c === '<' && limit - i < LINK_LIMIT) {
      // An <https://…> address without its ">" yet (or "<htt" on its way
      // to being one) is held; a less-than sign goes on as soon as what
      // follows it shows it is one.
      const rest = text.slice(i, limit);
      if ('<https://'.startsWith(rest) || '<http://'.startsWith(rest) || /^<https?:\/\/[^\s<>]*$/.test(rest)) return held(i, open, link);
    }
    if (c === '[' && link < 0) {
      const end = linkEnd(text, i, limit);
      if (end === -1) {
        link = i;
        i++;
        continue;
      }
      // A [bracket] that is not a link is just text; a whole link is
      // stepped over, its words read for emphasis like any others.
      i++;
      continue;
    }
    if (c === '*' || c === '_' || c === '~') {
      let n = 1;
      while (text[i + n] === c) n++;
      if (c === '~' && n !== 2) {
        i += n;
        continue;
      }
      const before = i === 0 ? '\n' : text[i - 1]!;
      const after = i + n >= limit ? '' : text[i + n]!;
      // A list marker ("* item") is not emphasis.
      const lineStart = /^[ \t]*$/.test(text.slice(text.lastIndexOf('\n', i - 1) + 1, i));
      if (c === '*' && n === 1 && lineStart && (after === ' ' || after === '\t')) {
        i += n;
        continue;
      }
      if (after === '') {
        // A run at the very end: it may close what is open, or open
        // something whose words have not come yet.
        const top = open[open.length - 1];
        if (top && top.c === c && !/\s/.test(before) && n >= top.n) {
          open.pop();
          i += n;
          continue;
        }
        return held(i, open, link);
      }
      const { canOpen, canClose } = flanking(c, before, after);
      let left = n;
      if (canClose) {
        // Close the nearest opener of the same character, and with it any
        // left open inside it (they stay the plain characters they are). A
        // shorter closer ("*" after "**") leaves the rest of the opener open.
        let k = open.length - 1;
        while (left > 0 && k >= 0) {
          const o = open[k]!;
          if (o.c !== c) {
            k--;
            continue;
          }
          const take = Math.min(left, o.n);
          o.n -= take;
          left -= take;
          open.length = o.n === 0 ? k : k + 1;
          k = open.length - 1;
        }
      }
      if (left > 0 && canOpen) open.push({ c, n: left, at: i + (n - left) });
      i += n;
      continue;
    }
    i++;
  }
  // Openers left open for longer than any real bold phrase are the plain
  // characters they will be drawn as; a bracket likewise.
  while (open.length && limit - open[0]!.at > EMPHASIS_LIMIT) open.shift();
  if (link >= 0 && limit - link > LINK_LIMIT) link = -1;
  return held(limit, open, link);
}

/** The earliest of `cut`, the first open emphasis and an unfinished link. */
function held(cut: number, open: readonly { at: number }[], link: number): number {
  let at = cut;
  for (const o of open) at = Math.min(at, o.at);
  if (link >= 0) at = Math.min(at, link);
  return at;
}

// Punctuation and symbols for the flanking rules: ASCII's, Latin-1's, and
// the general punctuation, arrows and maths blocks (dashes, quotes, →, ≤).
// Spelled out rather than \p{P}, which not every phone's JavaScript reads.
const PUNCTUATION = /[!-/:-@[-`{-~\u00A1-\u00BF\u00D7\u00F7\u2010-\u2027\u2030-\u205E\u2190-\u22FF\u2E00-\u2E7F\u3000-\u303F]/;

// CommonMark's flanking rules: whether a run of c between `before` and
// `after` may open or close emphasis. An underscore inside a word
// (snake_case) does neither; a star between spaces ("2 * 3") neither.
function flanking(c: string, before: string, after: string): { canOpen: boolean; canClose: boolean } {
  const space = (x: string) => x === '' || /\s/.test(x);
  const punct = (x: string) => PUNCTUATION.test(x);
  const leftFlank = !space(after) && (!punct(after) || space(before) || punct(before));
  const rightFlank = !space(before) && (!punct(before) || space(after) || punct(after));
  if (c === '_') return { canOpen: leftFlank && (!rightFlank || punct(before)), canClose: rightFlank && (!leftFlank || punct(after)) };
  return { canOpen: leftFlank, canClose: rightFlank };
}

// Where a [text](address) beginning at i ends, or -1 while it may still be
// a link: its ] or ( or ) has not come. A [bracket] followed by anything but
// "(" is not a link and ends at its ]; so does an address with a space in
// it (not a title) or a line break, which no link has.
function linkEnd(text: string, i: number, limit: number): number {
  let depth = 0;
  let j = i;
  for (; j < limit; j++) {
    if (text[j] === '\\') {
      j++;
      continue;
    }
    if (text[j] === '[') depth++;
    else if (text[j] === ']' && --depth === 0) break;
  }
  if (j >= limit) return -1;
  if (j + 1 >= limit) return -1; // the "(" may be next
  if (text[j + 1] !== '(') return j + 1;
  let parens = 0;
  for (let k = j + 2; k < limit; k++) {
    const ch = text[k]!;
    if (ch === '\\') {
      k++;
      continue;
    }
    if (ch === '\n') return k;
    if (ch === '(') parens++;
    else if (ch === ')' && parens-- === 0) return k + 1;
    else if (/\s/.test(ch) && !/^\s+["'(]/.test(text.slice(k, limit)) && /\S/.test(text.slice(k, limit))) return k;
  }
  return -1;
}

// A cut that leaves the last line as only a list marker or a heading's #s
// ("- ", "## ") goes back to the start of that line: a "- " under a
// paragraph is drawn as a dash, and an empty heading as a gap.
function trimBareLine(shown: string): string {
  const start = shown.lastIndexOf('\n') + 1;
  return BARE.test(shown.slice(start).replace(/\r$/, '')) ? shown.slice(0, start) : shown;
}
