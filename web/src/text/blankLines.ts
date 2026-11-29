// Blank lines in written text (a stem, a key point, a model answer, a
// lesson), tidied before it is read as Markdown, on the website
// (math/render.ts) and in the apps (mobile/src/lib/math/markdown.ts and
// components/MathText.tsx, which read this file across the repo).
//
// Imported and pasted questions carry Windows line ends and runs of empty
// lines, some holding only spaces, a no-break space or a zero-width
// character. Markdown counts only spaces and tabs as blank, so a line of
// no-break spaces is a line of the paragraph: shown, with the line breaks
// kept, as an empty line, and a run of them as a gap down the screen. The
// app also draws text with no Markdown in it as it is, newlines and all.
//
// So: every line end becomes "\n", every line that shows nothing becomes
// empty, and a run of them becomes one empty line, a paragraph break.
// (Two or more empty lines already read as one break in Markdown; the run
// is cut whatever its length, so the text that is not Markdown shows the
// same.) Lines with something on them are never changed, so a table's rows
// and a paragraph's own spacing stay as written; inside a fenced code block
// nothing is changed, and nor is a run between two indented lines, which
// may be an indented code block whose blank lines are part of the code.
//
// Pure and imports nothing, so Metro can read it from the app.

/** Shows nothing: whitespace (which in JavaScript includes the no-break
 * space and the byte-order mark) and the zero-width characters. */
const empty = /^[\s​‌‍⁠]*$/;
/** A fence opening or closing a code block: up to three spaces, then three
 * or more backticks or tildes. */
const fence = /^ {0,3}(`{3,}|~{3,})/;
/** Indented enough to be code (four spaces or a tab). */
const indented = /^( {4}|\t)/;

/** The text with its line ends made "\n" and each run of lines that show
 * nothing made one empty line, outside code. Text needing neither is
 * returned as it was, without being split. */
export function tidyBlankLines(src: string): string {
  const text = src.includes('\r') ? src.replace(/\r\n?/g, '\n') : src;
  // Fast path: nothing to collapse when no line could be blank-looking but
  // non-empty and no two line ends meet. Most text (an option, a short stem)
  // ends here.
  if (!/\n[^\S\n]*\n|\n[​‌‍⁠]/.test(text)) return text;
  const lines = text.split('\n');
  const out: string[] = [];
  let open: string | null = null; // the fence of the code block we are in
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    // The fence's run of backticks or tildes, when the line is one.
    const f = fence.exec(line)?.[1];
    if (open !== null) {
      out.push(line);
      // A fence closes on the same character, at least as long.
      if (f && f.charAt(0) === open.charAt(0) && f.length >= open.length && !line.slice(line.indexOf(f) + f.length).trim()) open = null;
      continue;
    }
    if (f) {
      open = f;
      out.push(line);
      continue;
    }
    if (!empty.test(line)) {
      out.push(line);
      continue;
    }
    // A run of lines that show nothing, from i to j - 1.
    let j = i;
    while (j < lines.length && empty.test(lines[j]!)) j++;
    const before = out[out.length - 1] ?? '';
    const after = lines[j] ?? '';
    if (indented.test(before) && indented.test(after)) {
      out.push(...lines.slice(i, j));
    } else {
      out.push('');
    }
    i = j - 1;
  }
  return out.join('\n');
}
