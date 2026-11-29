// Maths written out in Unicode for the places a formula cannot be drawn: a
// one- or two-line excerpt in a list (a forum thread's opening lines), which
// is cut by numberOfLines, so it must stay a single <Text>. "$\frac{2}{5}$"
// reads "2/5", "$x^2$" reads "x²". The website's own rules
// (web/src/math/plain.ts), reading text and maths apart with the app's
// parser (lib/math/parse.ts), so prices stay prices. Pure.
import { parseMarkdown, type MdBlock, type MdInline } from "@/lib/math/markdown";
import { parseInline } from "@/lib/math/parse";
const SUP: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', n: 'ⁿ', i: 'ⁱ',
};
const SUB: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '−': '₋', '=': '₌', '(': '₍', ')': '₎',
};
const SYMBOLS: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', epsilon: 'ε', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π',
  rho: 'ρ', sigma: 'σ', Sigma: 'Σ', tau: 'τ', phi: 'φ', omega: 'ω', Omega: 'Ω',
  times: '×', cdot: '·', div: '÷', pm: '±', approx: '≈', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠',
  to: '→', rightarrow: '→', infty: '∞', circ: '°', degree: '°', propto: '∝', sqrt: '√', ln: 'ln', log: 'log',
  sin: 'sin', cos: 'cos', tan: 'tan', ',': ' ', ';': ' ', ':': ' ', ' ': ' ', quad: ' ', '%': '%',
};

// script writes a group as superscript or subscript where every character
// has one, and as ^(…) or _(…) where one does not.
function script(group: string, table: Record<string, string>, mark: string): string {
  // A degree sign is already raised.
  if (group === '°') return group;
  const chars = [...group];
  if (chars.every((c) => table[c])) return chars.map((c) => table[c]).join('');
  return chars.length === 1 ? `${mark}${group}` : `${mark}(${group})`;
}

// group reads one argument at i: {…}, a command such as \circ, or a
// single character.
function group(tex: string, i: number): [string, number] {
  if (tex[i] === '\\') {
    const m = /^\\([A-Za-z]+|.)/.exec(tex.slice(i));
    const cmd = m ? m[0] : '\\';
    return [cmd, i + cmd.length];
  }
  if (tex[i] !== '{') return [tex[i] ?? '', i + 1];
  let depth = 0;
  for (let j = i; j < tex.length; j++) {
    if (tex[j] === '{') depth++;
    else if (tex[j] === '}' && --depth === 0) return [tex.slice(i + 1, j), j + 1];
  }
  return [tex.slice(i + 1), tex.length];
}

// One side of a fraction written on a line: in brackets when it is more
// than one term, so (final mass − initial mass)/(initial mass) reads right.
function over(side: string): string {
  const t = side.trim();
  return /[\s+−=×]/.test(t) ? `(${t})` : t;
}

export function plainTeX(tex: string): string {
  let out = '';
  let i = 0;
  while (i < tex.length) {
    const c = tex[i];
    if (c === '^' || c === '_') {
      const [g, next] = group(tex, i + 1);
      out += script(plainTeX(g).replace(/\s+/g, ''), c === '^' ? SUP : SUB, c);
      i = next;
    } else if (c === '{' || c === '}') {
      i++;
    } else if (c === '\\') {
      const m = /^\\([A-Za-z]+|.)/.exec(tex.slice(i));
      const name = m?.[1] ?? '';
      i += name.length + 1;
      if (name === 'frac' || name === 'dfrac' || name === 'tfrac') {
        const [a, n1] = group(tex, i);
        const [b, n2] = group(tex, n1);
        out += `${over(plainTeX(a))}/${over(plainTeX(b))}`;
        i = n2;
      } else if (name === 'sqrt') {
        const [a, n1] = group(tex, i);
        out += `√${plainTeX(a)}`;
        i = n1;
      } else if (['text', 'mathrm', 'mathit', 'mathbf', 'operatorname', 'ce', 'pu'].includes(name)) {
        const [a, n1] = group(tex, i);
        out += name === 'text' ? a : plainTeX(a);
        i = n1;
      } else if (name === 'xrightarrow') {
        // An arrow with words over it: "→ (light, chlorophyll)".
        const [a, n1] = group(tex, i);
        out += a ? `→ (${plainTeX(a).trim()})` : '→';
        i = n1;
      } else if (name === 'left' || name === 'right') {
        // \left( and \right) are just their brackets.
      } else {
        out += SYMBOLS[name] ?? name;
      }
    } else {
      out += c === '-' ? '−' : c;
      i++;
    }
  }
  return out.replace(/\s+/g, ' ');
}

/** A title for a place that holds plain text on one or two lines and cannot
 * draw a formula: a screen's header, a row in a list. "Finding $g$ with a
 * simple pendulum" reads "Finding g with a simple pendulum", never the
 * dollars. A title with no maths in it (nearly all of them) is given back
 * exactly as it is, unread. */
export function plainTitle(title: string): string {
  return /[$\\]/.test(title) ? plainMath(title) : title;
}

/** A whole text, its maths in Unicode and markup dropped. */
export function plainMath(src: string): string {
  return parseInline(String(src ?? "").replace(/\s*\n\s*/g, " "))
    .map((p) => (p.t === "math" ? plainTeX(p.tex).trim() : p.s))
    .join("");
}

/** A Markdown text as one line of words for a preview (a notice on Home, a
 * notification): read by the same parser that draws it in full
 * (lib/math/markdown.ts), so no "#", "**", "|" or "- " is left, a table's
 * cells are joined with " · ", and maths is written in Unicode. */
export function plainExcerpt(src: string): string {
  const runs = (parts: readonly MdInline[]) => parts.map((p) =>
    p.t === "text" || p.t === "code" ? p.s : p.t === "math" || p.t === "display" ? plainTeX(p.tex).trim() : p.t === "image" ? p.alt : " ").join("");
  const block = (b: MdBlock): string => {
    switch (b.t) {
      case "para": case "heading": return runs(b.parts);
      case "list": return b.items.map((i) => i.blocks.map(block).join(" ")).join("; ");
      case "quote": return b.blocks.map(block).join(" ");
      case "code": return b.s;
      case "math": return plainTeX(b.tex).trim();
      case "table": return [b.head, ...b.rows].map((r) => r.map(runs).join(" · ")).join("; ");
      case "rule": return "";
    }
  };
  // Blocks read as sentences: one that does not end in its own stop (a
  // heading, a list, a table) is given a full stop before the next.
  const parts = parseMarkdown(src).map((t) => block(t.block).replace(/\s+/g, " ").trim()).filter(Boolean);
  return parts.map((p, i) => (i < parts.length - 1 && !/[.!?:;]$/.test(p) ? `${p}.` : p)).join(" ");
}
