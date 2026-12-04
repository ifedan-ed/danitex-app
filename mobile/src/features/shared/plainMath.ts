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
// Commands written as a character (or a word, for the functions). A
// command not here and not handled in plainTeX is dropped and its argument
// kept: "\boxed{x=2}" reads "x=2", never "boxedx=2".
const SYMBOLS: Record<string, string> = {
  // Greek.
  alpha: 'α', beta: 'β', gamma: 'γ', Gamma: 'Γ', delta: 'δ', Delta: 'Δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η',
  theta: 'θ', vartheta: 'ϑ', Theta: 'Θ', iota: 'ι', kappa: 'κ', lambda: 'λ', Lambda: 'Λ', mu: 'μ', nu: 'ν', xi: 'ξ', Xi: 'Ξ',
  pi: 'π', Pi: 'Π', rho: 'ρ', sigma: 'σ', Sigma: 'Σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', Phi: 'Φ', chi: 'χ',
  psi: 'ψ', Psi: 'Ψ', omega: 'ω', Omega: 'Ω',
  // Operators and relations.
  times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓', ast: '∗', star: '⋆', approx: '≈', simeq: '≃', sim: '∼', cong: '≅',
  equiv: '≡', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', ll: '≪', gg: '≫', propto: '∝', parallel: '∥',
  perp: '⊥', angle: '∠', triangle: '△', degree: '°', circ: '°', infty: '∞', partial: '∂', nabla: '∇', sqrt: '√',
  sum: 'Σ', prod: '∏', int: '∫', iint: '∬', oint: '∮', prime: '′', hbar: 'ℏ', ell: 'ℓ',
  ldots: '…', dots: '…', cdots: '⋯', vdots: '⋮', ddots: '⋱', therefore: '∴', because: '∵',
  // Sets and logic.
  in: '∈', notin: '∉', ni: '∋', subset: '⊂', subseteq: '⊆', supset: '⊃', supseteq: '⊇', cup: '∪', cap: '∩',
  emptyset: '∅', varnothing: '∅', forall: '∀', exists: '∃', neg: '¬', lnot: '¬', land: '∧', wedge: '∧', lor: '∨', vee: '∨',
  setminus: '∖', mid: '|',
  // Arrows; ⇌ for a reversible reaction.
  to: '→', rightarrow: '→', longrightarrow: '→', leftarrow: '←', longleftarrow: '←', gets: '←',
  leftrightarrow: '↔', longleftrightarrow: '↔', Rightarrow: '⇒', Longrightarrow: '⇒', implies: '⇒',
  Leftarrow: '⇐', Longleftarrow: '⇐', impliedby: '⇐', Leftrightarrow: '⇔', Longleftrightarrow: '⇔', iff: '⇔',
  uparrow: '↑', downarrow: '↓', updownarrow: '↕', Uparrow: '⇑', Downarrow: '⇓', mapsto: '↦', nearrow: '↗', searrow: '↘',
  rightleftharpoons: '⇌', leftrightharpoons: '⇋', rightharpoonup: '⇀', leftharpoondown: '↽', rightleftarrows: '⇄',
  // Brackets.
  langle: '⟨', rangle: '⟩', lvert: '|', rvert: '|', lVert: '‖', rVert: '‖', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉',
  // Functions, written as words.
  ln: 'ln', log: 'log', lg: 'lg', exp: 'exp', sin: 'sin', cos: 'cos', tan: 'tan', sec: 'sec', csc: 'csc', cot: 'cot',
  arcsin: 'arcsin', arccos: 'arccos', arctan: 'arctan', sinh: 'sinh', cosh: 'cosh', tanh: 'tanh', lim: 'lim',
  max: 'max', min: 'min', det: 'det', gcd: 'gcd', deg: 'deg', arg: 'arg', dim: 'dim', inf: 'inf', sup: 'sup', Pr: 'Pr',
  bmod: ' mod ', mod: ' mod ',
  // Spaces and escaped characters.
  ',': ' ', ';': ' ', ':': ' ', '>': ' ', ' ': ' ', quad: ' ', qquad: ' ', '!': '', '%': '%', '$': '$', '&': '&',
  '#': '#', '_': '_', '{': '{', '}': '}', '|': '‖',
};

/** ℝ, ℕ, ℤ, ℚ, ℂ (\mathbb). */
const BLACKBOARD: Record<string, string> = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ', P: 'ℙ', H: 'ℍ' };

/** Accents written as a combining mark on one letter (x̂, x̄, ẋ). */
const ACCENTS: Record<string, string> = {
  hat: '\u0302', widehat: '\u0302', bar: '\u0304', overline: '\u0305', dot: '\u0307', ddot: '\u0308', tilde: '\u0303', widetilde: '\u0303',
};

/** Text-mode commands: their argument is words, kept as written. */
const TEXT = new Set(['text', 'textrm', 'textbf', 'textit', 'textsf', 'texttt', 'textnormal', 'textup', 'emph', 'mbox', 'hbox']);

/** Commands whose argument is never shown: spacing, colours, labels. */
const HIDDEN = new Set(['color', 'hspace', 'vspace', 'phantom', 'hphantom', 'vphantom', 'label', 'kern', 'mkern']);

/** Arrows with words over them (\xrightarrow{heat}): "→ (heat)". */
const OVER_ARROWS: Record<string, string> = {
  xrightarrow: '→', xleftarrow: '←', xRightarrow: '⇒', xLeftarrow: '⇐', xleftrightarrow: '↔', xrightleftharpoons: '⇌',
};

/** How plainTeX writes. Each place says what it needs; nothing is guessed. */
export type PlainOptions = {
  /** For Copy: a minus as ASCII "-" (it pastes into a calculator or a
   * search, where "−" does not) and the rows of an aligned working, a
   * cases or a matrix each on a line of their own. Otherwise (a label, a
   * title, a screen reader's words) a true minus sign and every row on the
   * one line, after "; ". */
  copy?: boolean;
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

// group reads one argument at i (after any spaces): {…}, a command such as
// \circ, or a single character.
function group(tex: string, i: number): [string, number] {
  while (tex[i] === ' ') i++;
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

// optional reads a [..] argument at i, if there is one (\sqrt[3]{x}).
function optional(tex: string, i: number): [string | null, number] {
  if (tex[i] !== '[') return [null, i];
  const close = tex.indexOf(']', i);
  return close < 0 ? [null, i] : [tex.slice(i + 1, close), close + 1];
}

// One side of a fraction written on a line: in brackets when it is more
// than one term, so (final mass − initial mass)/(initial mass) reads right.
function over(side: string): string {
  const t = side.trim();
  return /[\s+−\-=×]/.test(t) ? `(${t})` : t;
}

// splitTop cuts TeX at each separator ("\\" between rows, "&" between
// cells) that is not inside braces or a nested environment.
function splitTop(tex: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let envs = 0;
  let from = 0;
  for (let i = 0; i < tex.length; i++) {
    const c = tex[i];
    if (c === '\\') {
      if (tex.startsWith('\\begin{', i)) envs++;
      else if (tex.startsWith('\\end{', i)) envs--;
      else if (sep === '\\\\' && tex[i + 1] === '\\' && depth === 0 && envs === 0) {
        out.push(tex.slice(from, i));
        from = i + 2;
      }
      i++; // An escaped character (\& \\ \{) is never a separator itself.
    } else if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === sep && depth === 0 && envs === 0) {
      out.push(tex.slice(from, i));
      from = i + 1;
    }
  }
  out.push(tex.slice(from));
  return out;
}

// environment reads \begin{name}…\end{name} from i (just after "\begin"):
// its name, its body and where it ends.
function environment(tex: string, i: number): { name: string; body: string; next: number } {
  const [name, at] = group(tex, i);
  const open = `\\begin{${name}}`;
  const close = `\\end{${name}}`;
  let depth = 1;
  for (let j = at; j < tex.length; j++) {
    if (tex.startsWith(open, j)) depth++;
    else if (tex.startsWith(close, j) && --depth === 0) return { name, body: tex.slice(at, j), next: j + close.length };
  }
  return { name, body: tex.slice(at), next: tex.length };
}

/** Brackets round a matrix's rows, by its environment's name. */
const MATRIX_BRACKETS: Record<string, [string, string]> = {
  matrix: ['', ''], smallmatrix: ['', ''], array: ['', ''], pmatrix: ['(', ')'], bmatrix: ['[', ']'], Bmatrix: ['{', '}'],
  vmatrix: ['|', '|'], Vmatrix: ['‖', '‖'],
};

/** Maths in TeX written out in Unicode on plain lines: "\frac{2}{5}" reads
 * "2/5", "x^2" reads "x²", "\vec{v}" reads "v⃗". */
export function plainTeX(tex: string, opts: PlainOptions = {}): string {
  const copy = !!opts.copy;
  // Rows (of an aligned working, a cases, a matrix) on lines for Copy, on
  // the one line after "; " otherwise. For Copy a marker stands for each
  // row break until the end, where spaces are tidied without losing it.
  const ROW = '\u2028';
  const rowSep = copy ? ROW : '; ';
  const plain = (t: string) => plainTeX(t, opts);
  let out = '';
  let i = 0;
  while (i < tex.length) {
    const c = tex[i];
    if (c === '^' || c === '_') {
      const [g, next] = group(tex, i + 1);
      out += script(plain(g).replace(/\s+/g, ''), c === '^' ? SUP : SUB, c);
      i = next;
    } else if (c === '{' || c === '}' || c === '&') {
      // Braces only group; a stray "&" (an alignment outside its
      // environment) is a place, not a character.
      i++;
    } else if (c === '~') {
      out += ' ';
      i++;
    } else if (c === '\\') {
      const m = /^\\([A-Za-z]+\*?|.)/.exec(tex.slice(i));
      const name = (m?.[1] ?? '').replace(/\*$/, '');
      i += (m?.[0].length ?? 1);
      if (name === '\\') {
        out += rowSep;
      } else if (name === 'frac' || name === 'dfrac' || name === 'tfrac' || name === 'cfrac') {
        const [a, n1] = group(tex, i);
        const [b, n2] = group(tex, n1);
        out += `${over(plain(a))}/${over(plain(b))}`;
        i = n2;
      } else if (name === 'binom' || name === 'dbinom' || name === 'tbinom') {
        const [a, n1] = group(tex, i);
        const [b, n2] = group(tex, n1);
        out += `C(${plain(a).trim()}, ${plain(b).trim()})`;
        i = n2;
      } else if (name === 'sqrt') {
        // \sqrt[3]{8} reads ∛8; another root's index is raised before it.
        const [index, n0] = optional(tex, i);
        const [a, n1] = group(tex, n0);
        const root = index === null ? '√' : index.trim() === '3' ? '∛' : index.trim() === '4' ? '∜'
          : `${script(plain(index).replace(/\s+/g, ''), SUP, '^')}√`;
        const body = plain(a).trim();
        out += root + ([...body].length > 1 && /[\s+−\-]/.test(body) ? `(${body})` : body);
        i = n1;
      } else if (TEXT.has(name)) {
        // Words, kept as written; only their escaped characters undone.
        const [a, n1] = group(tex, i);
        out += a.replace(/\\([%$&#_{}])/g, '$1');
        i = n1;
      } else if (name === 'ce' || name === 'pu') {
        // A chemical equation's arrows (mhchem) as arrows, not "−>".
        const [a, n1] = group(tex, i);
        out += plain(a.replace(/<=>/g, '\\rightleftharpoons ').replace(/<->/g, '\\leftrightarrow ')
          .replace(/->/g, '\\rightarrow ').replace(/<-/g, '\\leftarrow '));
        i = n1;
      } else if (name === 'mathbb') {
        const [a, n1] = group(tex, i);
        out += [...a.trim()].map((ch) => BLACKBOARD[ch] ?? ch).join('');
        i = n1;
      } else if (name === 'vec' || name === 'overrightarrow') {
        // One letter takes the arrow over it (v⃗); a longer name such as AB
        // cannot, and reads "vector AB".
        const [a, n1] = group(tex, i);
        const body = plain(a).trim();
        out += [...body].length === 1 ? `${body}\u20D7` : `vector ${body}`;
        i = n1;
      } else if (ACCENTS[name]) {
        // A mark over one letter; a bar or an overline over each letter of
        // a longer group (A̅B̅); another accent over a group is left off.
        const [a, n1] = group(tex, i);
        const chars = [...plain(a).trim()];
        const mark = ACCENTS[name];
        out += chars.length === 1 ? chars[0] + mark
          : name === 'bar' || name === 'overline' ? chars.map((ch) => (ch === ' ' ? ch : ch + '\u0305')).join('') : chars.join('');
        i = n1;
      } else if (OVER_ARROWS[name]) {
        // An arrow with words over it: "→ (light, chlorophyll)".
        const [, n0] = optional(tex, i);
        const [a, n1] = group(tex, n0);
        const words = plain(a).trim();
        out += words ? `${OVER_ARROWS[name]} (${words})` : OVER_ARROWS[name];
        i = n1;
      } else if (name === 'overset' || name === 'underset' || name === 'stackrel') {
        // What is written over or under is left off; the symbol stays.
        const [, n1] = group(tex, i);
        const [b, n2] = group(tex, n1);
        out += plain(b);
        i = n2;
      } else if (name === 'not') {
        // \not= reads ≠; another symbol takes a stroke through it.
        const [a, n1] = group(tex, i);
        const sym = plain(a).trim();
        out += sym === '=' ? '≠' : sym === '∈' ? '∉' : `${sym}\u0338`;
        i = n1;
      } else if (name === 'pmod') {
        const [a, n1] = group(tex, i);
        out += ` (mod ${plain(a).trim()})`;
        i = n1;
      } else if (name === 'tag') {
        const [a, n1] = group(tex, i);
        out += ` (${plain(a).trim()})`;
        i = n1;
      } else if (name === 'textcolor' || name === 'colorbox') {
        // The colour is left off; the words stay.
        const [, n1] = group(tex, i);
        i = n1;
      } else if (HIDDEN.has(name)) {
        const [, n1] = group(tex, i);
        i = n1;
      } else if (name === 'left' || name === 'right' || /^[bB]igg?[lr]?$/.test(name)) {
        // \left( and \right) are just their brackets; \left. and \right.
        // are no bracket at all.
        if (tex[i] === '.') i++;
      } else if (name === 'begin') {
        const env = environment(tex, i);
        out += rows(env.name, env.body);
        i = env.next;
      } else if (name === 'end') {
        // An \end with no \begin: nothing to write.
        i = group(tex, i)[1];
      } else {
        // Known: its character. Unknown (\displaystyle, \boxed,
        // \operatorname): nothing, and its argument after it is read on.
        out += SYMBOLS[name] ?? '';
      }
    } else {
      out += c === '-' && !copy ? '−' : c;
      i++;
    }
  }

  // An environment's rows: each written as one line.
  function rows(name: string, body: string): string {
    let b = body;
    // An array's column layout ({cc}) and an alignat's count ({2}) are no words.
    if (name === 'array' || name === 'alignat') b = b.slice(group(b, 0)[1]);
    const lines = splitTop(b, '\\\\').map((r) => splitTop(r, '&').map((cell) => plain(cell).trim()))
      .filter((cells) => cells.some((x) => x !== ''));
    const brackets = MATRIX_BRACKETS[name];
    if (brackets) {
      const [l, r] = brackets;
      const each = lines.map((cells) => cells.join(' '));
      // For Copy each row on a line of its own in its brackets; on the
      // one line, the rows inside one pair: (1 2; 3 4).
      return copy ? `${ROW}${each.map((x) => `${l}${x}${r}`).join(ROW)}${ROW}` : `${l}${each.join('; ')}${r}`;
    }
    // A cases' value and its condition: "x, if x ≥ 0". An aligned working's
    // cells are halves of one line (x &= 2): joined with a space.
    const sep = name.endsWith('cases') ? ', ' : ' ';
    const each = lines.map((cells) => cells.filter((x) => x !== '').join(sep));
    return copy ? `${ROW}${each.join(ROW)}${ROW}` : ` ${each.join('; ')} `;
  }

  if (!copy) return out.replace(/\s+/g, ' ');
  // Copy: spaces tidied within each line, the row breaks made lines.
  const lines = out.split(ROW).map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => x !== '');
  return lines.length ? lines.join('\n') : out.replace(/\s+/g, ' ');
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

/** plainTeX's options for Copy, made once. */
const COPY: PlainOptions = { copy: true };

/** One formula (TeX, no dollars) as plain words for Copy: a tutor's worked
 * result or step. */
export function copyTeX(tex: string): string {
  return plainTeX(tex, COPY).trim();
}

/** A Markdown text as plain words for Copy (a tutor answer): its blocks
 * kept apart by a blank line, a list's items each on a line with "•" or
 * its number, a table's rows on lines with their cells joined by " · ",
 * code as written, maths in Unicode and every "#", "**" or "$" dropped, so
 * what is pasted into a note or a message reads as the answer did. Maths is
 * written for Copy (PlainOptions.copy): a minus is "-", which a calculator
 * takes, and an aligned working's rows are lines. */
export function plainText(src: string): string {
  const tex = (t: string, indent = "") => copyTeX(t).replace(/\n/g, `\n${indent}`);
  const runs = (parts: readonly MdInline[]) => parts.map((p) =>
    p.t === "text" || p.t === "code" ? p.s : p.t === "math" ? tex(p.tex)
      : p.t === "display" ? `\n${tex(p.tex)}\n` : p.t === "image" ? p.alt : "\n").join("");
  const block = (b: MdBlock, indent: string): string => {
    switch (b.t) {
      case "para": case "heading": return indent + runs(b.parts).trim().replace(/\n/g, `\n${indent}`);
      case "list": return b.items.map((item, k) => {
        const mark = b.ordered ? `${b.start + k}.` : "•";
        const [first, ...rest] = item.blocks.map((c) => block(c, `${indent}  `).trim());
        return [`${indent}${mark} ${first ?? ""}`, ...rest.map((r) => `${indent}  ${r}`)].join("\n");
      }).join("\n");
      case "quote": return b.blocks.map((c) => block(c, indent)).join("\n\n");
      case "code": return b.s.replace(/\n$/, "");
      case "math": return indent + tex(b.tex, indent);
      case "table": return [b.head, ...b.rows].map((r) => indent + r.map((c) => runs(c).trim()).join(" · ")).join("\n");
      case "rule": return "";
    }
  };
  return parseMarkdown(src).map((t) => block(t.block, "")).filter((x) => x.trim() !== "").join("\n\n").trim();
}
