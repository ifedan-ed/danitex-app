// The forum's writing box on the phone, its pure part (the website's
// web/src/forum/Composer.tsx, rules.ts and math/toolbar/insert.ts): where a
// block (a picture, a video, a GIF) goes at the cursor, what a maths key
// puts in and where the cursor then stands, the @mention being typed and
// the people it may be, and what the server would refuse in a post or a
// picture. Pure, so tests hold it; the screens only carry it out.
import { pictureType } from "./tutorAttach";

export type Sel = { start: number; end: number };
export type Edit = { text: string; caret: number };

/** A block on lines of its own at the cursor (the website's insertBlock):
 * a blank line before it unless one is there, a line end after it. */
export function insertBlock(text: string, at: number, block: string): Edit {
  const before = text.slice(0, at);
  const after = text.slice(at);
  const lead = before === "" || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const tail = after.startsWith("\n") ? "" : "\n";
  const inserted = `${lead}${block}${tail}`;
  return { text: before + inserted + after, caret: before.length + inserted.length };
}

/** A forum picture's Markdown: what it shows, then its key (the server
 * gives each picture a signed address in the thread it is read in). */
export function pictureMarkdown(key: string, description: string): string {
  const alt = description.replace(/[[\]]/g, "").trim() || "Picture";
  return `![${alt}](${key})`;
}

/** Why a picture cannot be added to a post, or null when it can, in the
 * server's words (POST forums/images takes PNG, JPEG or WebP up to its limit). */
export function pictureRefusal(file: { name: string; type?: string | null; size: number }, maxBytes: number): string | null {
  if (file.size === 0) return "That file is empty.";
  if (maxBytes > 0 && file.size > maxBytes) return `That picture is larger than the ${Math.round(maxBytes / (1 << 20))} MB the forums take.`;
  if (!pictureType(file)) return "Add a picture (PNG, JPEG or WebP).";
  return null;
}

/** What the server would refuse in a post, said before it is sent (the
 * website's problems()). Characters, not bytes: a ₦ or an emoji is one. */
export function postProblems(d: { title?: string; body: string }, maxChars: number, needTitle: boolean): string[] {
  const out: string[] = [];
  if (needTitle) {
    const t = (d.title ?? "").trim().replace(/\s+/g, " ");
    if ([...t].length < 3) out.push("Give the thread a title of at least 3 characters.");
    else if ([...t].length > 200) out.push("Keep the title to 200 characters.");
  }
  const n = [...d.body.trim()].length;
  if (n === 0) out.push("Write something first.");
  else if (maxChars > 0 && n > maxChars) out.push(`A post can be at most ${maxChars.toLocaleString("en-GB")} characters; this one is ${n.toLocaleString("en-GB")}.`);
  return out;
}

// ── Maths keys ───────────────────────────────────────────────────────────

/** A maths key: what it is called (read aloud), its face, and its TeX. In
 * the TeX, # is a slot (the cursor goes to the first one; selected text
 * fills it) and @ is the base a power or subscript is put on. */
export type MathKey = { id: string; name: string; face: string; tex: string; kind?: "inline" };

// The website's quick buttons (math/toolbar/symbols.ts), with the letters a
// school question needs most; faces are plain characters, so the row draws
// at once with no maths to lay out.
export const MATH_KEYS: MathKey[] = [
  { id: "inline", name: "Maths in the line", face: "$x$", tex: "$#$", kind: "inline" },
  { id: "frac", name: "Fraction", face: "a⁄b", tex: "\\frac{#}{#}" },
  { id: "power", name: "Power", face: "xⁿ", tex: "@^{#}" },
  { id: "sub", name: "Subscript", face: "xₙ", tex: "@_{#}" },
  { id: "sqrt", name: "Square root", face: "√", tex: "\\sqrt{#}" },
  { id: "pm", name: "Plus or minus", face: "±", tex: "\\pm" },
  { id: "times", name: "Multiply", face: "×", tex: "\\times" },
  { id: "div", name: "Divide", face: "÷", tex: "\\div" },
  { id: "le", name: "Less than or equal to", face: "≤", tex: "\\leq" },
  { id: "ge", name: "Greater than or equal to", face: "≥", tex: "\\geq" },
  { id: "ne", name: "Not equal to", face: "≠", tex: "\\neq" },
  { id: "pi", name: "Pi", face: "π", tex: "\\pi" },
  { id: "theta", name: "Theta", face: "θ", tex: "\\theta" },
  { id: "degree", name: "Degrees", face: "°", tex: "@^{\\circ}" },
  { id: "infty", name: "Infinity", face: "∞", tex: "\\infty" },
];

/** Whether pos is inside maths: between $…$ or $$…$$ (an escaped \$ is a
 * price, never maths). */
export function inMaths(text: string, pos: number): boolean {
  let open: "" | "$" | "$$" = "";
  for (let i = 0; i < pos; i++) {
    const c = text[i];
    if (c === "\\") { i++; continue; }
    if (c !== "$") continue;
    const two = text[i + 1] === "$" && i + 1 < pos;
    if (open === "") { open = two ? "$$" : "$"; if (two) i++; }
    else if (open === "$$" && two) { open = ""; i++; }
    else if (open === "$") open = "";
  }
  return open !== "";
}

const endsInWord = /\\[A-Za-z]+$/;

/** What a maths key does to the text: inside maths, its TeX goes in as it
 * is; in the words, it goes in between dollars, so nobody has to know about
 * them. Selected text fills the first slot (or is the base of a power), and
 * the cursor lands in the first slot still empty, else after the key's TeX. */
export function insertMath(text: string, sel: Sel, key: MathKey): Edit {
  const from = Math.min(sel.start, sel.end);
  const to = Math.max(sel.start, sel.end);
  const picked = text.slice(from, to);
  const inside = inMaths(text, from);
  if (key.kind === "inline") {
    if (inside) return { text, caret: to };
    const inner = picked.replace(/^\$+|\$+$/g, "");
    const put = `$${inner}$`;
    return { text: text.slice(0, from) + put + text.slice(to), caret: from + (inner ? put.length : 1) };
  }
  let used = picked === "";
  let out = "";
  let caret: number | undefined;
  const hasBase = key.tex.includes("@");
  for (const c of key.tex) {
    if (c === "@") { out += picked; used = true; }
    else if (c === "#") {
      if (!used && !hasBase) { out += picked; used = true; }
      else caret ??= out.length;
    } else out += c;
  }
  if (inside) {
    // \pi then x must read "\pi x", never "\pix".
    if (endsInWord.test(text.slice(0, from)) && /^[A-Za-z]/.test(out)) { out = ` ${out}`; if (caret !== undefined) caret++; }
    if (endsInWord.test(out) && /^[A-Za-z]/.test(text.slice(to))) out += " ";
    return { text: text.slice(0, from) + out + text.slice(to), caret: from + (caret ?? out.length) };
  }
  const put = `$${out}$`;
  return { text: text.slice(0, from) + put + text.slice(to), caret: from + (caret === undefined ? put.length : caret + 1) };
}

// ── @mentions ────────────────────────────────────────────────────────────

/** The @handle being typed just before the cursor, or null: an @ at the
 * start or after a space, then the letters of a handle so far. */
export function mentionAt(text: string, caret: number): { start: number; query: string } | null {
  const m = /(^|[\s(])@([a-z0-9_]{0,30})$/i.exec(text.slice(0, caret));
  if (!m) return null;
  return { start: caret - m[2].length - 1, query: m[2].toLowerCase() };
}

export type Person = { handle: string; name: string };

/** The people an @ may mean, from those the screen knows (the thread's
 * writers, a group's members): handle or name starting with what is typed,
 * each once, yourself left out, at most five. */
export function mentionChoices(people: Person[], query: string, me = ""): Person[] {
  const seen = new Set<string>();
  const q = query.toLowerCase();
  const out: Person[] = [];
  for (const p of people) {
    if (!p.handle || p.handle === me || seen.has(p.handle)) continue;
    const words = p.name.toLowerCase().split(/\s+/);
    if (q && !p.handle.startsWith(q) && !words.some((w) => w.startsWith(q))) continue;
    seen.add(p.handle);
    out.push(p);
    if (out.length === 5) break;
  }
  return out;
}

/** The text with the @ being typed finished as @handle and a space. */
export function applyMention(text: string, at: { start: number; query: string }, handle: string): Edit {
  const end = at.start + 1 + at.query.length;
  const put = `@${handle} `;
  const rest = text.slice(end).replace(/^ /, "");
  return { text: text.slice(0, at.start) + put + rest, caret: at.start + put.length };
}

/** A quoted post as the reply box shows it: one line, its cards, pictures
 * and Markdown marks left out, at most `max` characters. */
export function quoteLine(md: string, max = 90): string {
  const t = md
    .replace(/```[\s\S]*?(```|$)/g, " ")
    .replace(/^[ \t]*\{\{[^}]*\}\}[ \t]*$/gm, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/\s+/g, " ")
    .trim();
  const chars = [...t];
  return chars.length <= max ? t : `${chars.slice(0, max).join("").trimEnd()}…`;
}
