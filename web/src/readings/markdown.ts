// What a reading's Markdown is made of, for the page around it: the headings
// its table of contents lists, each with the id its heading gets on the page.
// Pure, so the contents and the anchors are tested without a browser, and
// the reader and the editor's preview number them the same way.

export interface Heading {
  level: 2 | 3;
  // The heading as written, maths included: the contents renders it as the
  // page does, so a "$x^2$" in a heading never shows as a caret.
  text: string;
  id: string;
  // 1-based, as the Markdown parser counts: how a heading on the page finds its id.
  line: number;
}

const fence = /^\s{0,3}(```|~~~)/;
const atx = /^\s{0,3}(#{2,3})\s+(.*?)\s*#*\s*$/;

// slug turns a heading into an anchor: maths and markup dropped, words
// joined by hyphens. "The $x^2$ rule" becomes "the-rule".
export function slug(text: string): string {
  return text
    .replace(/\$[^$]*\$/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// headings lists the ## and ### headings outside code, in order. Ids are
// unique on the page: a second "Examples" is "examples-2".
export function headings(body: string): Heading[] {
  const out: Heading[] = [];
  const used = new Map<string, number>();
  let inFence: string | null = null;
  body.split('\n').forEach((raw, i) => {
    const f = fence.exec(raw);
    if (f) {
      if (inFence === null) inFence = f[1] ?? null;
      else if (f[1] === inFence) inFence = null;
      return;
    }
    if (inFence !== null) return;
    const m = atx.exec(raw);
    if (!m || !m[2]) return;
    const base = slug(m[2]) || 'section';
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    out.push({ level: m[1] === '##' ? 2 : 3, text: m[2], id: n === 1 ? base : `${base}-${n}`, line: i + 1 });
  });
  return out;
}

// readingKey: src is a reading picture's key, the only pictures a reading
// shows. Anything else (an outside address) is never fetched.
export function readingKey(src: string | undefined): src is string {
  return !!src && /^(schools\/[0-9]+\/)?readings\/[0-9a-f]{64}\.(png|jpg|webp)$/.test(src);
}

// Markdown for a picture just uploaded, to put in the text where the cursor is.
export function pictureMarkdown(key: string, description: string): string {
  const alt = description.replace(/[[\]]/g, '').trim() || 'Describe the picture';
  return `![${alt}](${key})`;
}
