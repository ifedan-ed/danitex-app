// What the program editor does with what the phone's keyboard typed. A
// browser hands the website each key before it acts (CodeLab.tsx there);
// React Native hands over only the text afterwards, so the same rules are
// worked out here from the text before, the text after and where the
// cursor was. No React here.

export interface Indenting {
  // One step of indentation, and whether a line opens a block.
  indent: string;
  opens: (line: string) => boolean;
  // A character that, typed at the start of a line, closes a block.
  closes?: string;
}

export interface Selection { start: number; end: number }
export interface Edit { code: string; caret: number }

// A phone's keyboard may turn a typed quote into a curly one and two
// hyphens into a long dash, even with corrections switched off. No
// language takes those, and a beginner cannot see the difference, so they
// are put back as typed.
const straight: Record<string, string> = { '‘': "'", '’': "'", '“': '"', '”': '"', '—': '--', '–': '-' };
export const straightened = (text: string) => text.replace(/[‘’“”—–]/g, (c) => straight[c] as string);

/** The text and the cursor after the keyboard changed `before` into
 * `after` with the cursor at `sel`. Enter keeps the line's indentation and
 * adds a step after a line that opens a block; the closing character typed
 * at the start of a line takes a step back; one Backspace in a line's
 * indentation takes a whole step of spaces. Anything else is kept as typed
 * (caret undefined: the keyboard has already put the cursor right). */
export function typedInto(before: string, after: string, sel: Selection, rules: Indenting): { code: string; caret?: number } {
  const { start: a, end: z } = sel;
  const unit = rules.indent;
  // The start of the line the cursor was on, up to the cursor.
  const lineBefore = before.slice(before.lastIndexOf('\n', a - 1) + 1, a);
  const tail = before.slice(z);
  // What was typed over the selection, if this change was that (and not, say, a paste elsewhere).
  const typed = after.startsWith(before.slice(0, a)) && after.endsWith(tail) && after.length >= a + tail.length
    ? after.slice(a, after.length - tail.length) : null;
  if (typed === '\n') {
    const indent = /^[ \t]*/.exec(lineBefore)?.[0] ?? '';
    const put = `\n${indent}${rules.opens(lineBefore.trimEnd()) ? unit : ''}`;
    return { code: before.slice(0, a) + put + tail, caret: a + put.length };
  }
  const inIndent = a === z && /^[ \t]+$/.test(lineBefore) && lineBefore.endsWith(unit);
  if (typed !== null && typed === rules.closes && inIndent) {
    return { code: before.slice(0, a - unit.length) + typed + tail, caret: a - unit.length + typed.length };
  }
  // One character rubbed out just before the cursor, inside indentation made of spaces.
  if (inIndent && unit.length > 1 && /^ +$/.test(lineBefore) && after === before.slice(0, a - 1) + tail) {
    return { code: before.slice(0, a - unit.length) + tail, caret: a - unit.length };
  }
  const code = straightened(after);
  // A curly quote made straight is the same length, so the cursor stays; a long dash becomes two characters.
  return code.length === after.length ? { code } : { code, caret: typed === null ? undefined : a + straightened(typed).length };
}

/** `text` put where the selection is (a key of the symbol row). */
export function inserted(code: string, sel: Selection, text: string): Edit {
  return { code: code.slice(0, sel.start) + text + code.slice(sel.end), caret: sel.start + text.length };
}

// How wide the longest line is, in characters, with a tab counted as the
// eight columns a phone's text box gives it: the editor is made that wide
// so that a long line scrolls sideways instead of wrapping, which would
// put the line numbers out of step.
export function widestLine(code: string): number {
  let most = 0;
  for (const line of code.split('\n')) {
    let n = 0;
    for (const c of line) n += c === '\t' ? 8 - (n % 8) : 1;
    if (n > most) most = n;
  }
  return most;
}
