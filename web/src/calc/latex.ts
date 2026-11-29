// A graph line typed as maths (the LaTeX a MathLive field holds) read back
// into the line language of expr.ts, which is what the graph keeps, reads
// and rewrites (a slider moved, a fit written). One way only: expr.ts's
// toLatex goes the other way, for a line the field did not type itself.
//
// Why our own reader rather than MathLive's MathJSON: MathJSON needs the
// Compute Engine (a second, larger library) and reads "y = mx + b" as
// algebra to tidy, where the graph wants what was typed; and this file,
// pure and importing only expr.ts, runs anywhere the graph's mathematics
// does (the phone apps share web/src/calc).
//
// The text it writes is chosen to read back with the meaning the maths
// was set with, under expr.ts's own rules:
//   - a fraction is bracketed whole, (1/2)x, because implied
//     multiplication binds tighter than ÷ there (1/2x is 1/(2x));
//   - a power keeps a lone number or name bare (x^2, sin^-1 x, so the
//     inverse is still recognised) and brackets anything else, x^(2x);
//   - a subscript is followed by a space, so x_1 2 is not read as x₁₂;
//   - a function's or constant's name has spaces either side, so a·sin x
//     is not read as asin x, and π·r not as a word "pir".
// What it cannot read (\alpha, \infty) it leaves as the command, which
// expr.ts refuses, so the line shows as one that cannot be read.

import { toLatex } from './expr';

// The shortcuts typed letters become in a maths field, and nothing else:
// MathLive's own list has hundreds (in becomes ∈, so "min" would not
// survive), where the graph reads only these. Each is a name expr.ts knows,
// read back by fromLatex. Here rather than in MathField.tsx so the phone
// apps' field (mobile/src/components/mathfield) uses the same list.
export const fieldShortcuts: Record<string, string> = {
  pi: '\\pi', theta: '\\theta', sqrt: '\\sqrt{#?}', cbrt: '\\sqrt[3]{#?}',
  sin: '\\sin', cos: '\\cos', tan: '\\tan', sec: '\\sec', csc: '\\csc', cot: '\\cot',
  arcsin: '\\arcsin', arccos: '\\arccos', arctan: '\\arctan', sinh: '\\sinh', cosh: '\\cosh', tanh: '\\tanh',
  ln: '\\ln', log: '\\log', exp: '\\exp', min: '\\min', max: '\\max',
  abs: '\\operatorname{abs}', mod: '\\operatorname{mod}', floor: '\\operatorname{floor}', ceil: '\\operatorname{ceil}',
  round: '\\operatorname{round}', sign: '\\operatorname{sign}',
  '<=': '\\le', '>=': '\\ge',
};

// The example an empty first line shows, written as a hint ("e.g.") and
// drawn faint (calc.css, mobile's mathfield page), so it is not taken for
// a line the graph failed to draw. One string for the website and the apps.
export const lineHint = '\\text{e.g. }y=x^2';

// Commands that are a function or constant of expr.ts by the same name.
const named = new Set([
  'sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh',
  'ln', 'log', 'exp', 'min', 'max', 'pi', 'theta',
]);
// Names \operatorname{…} may carry, for functions LaTeX has no command for.
const operators = new Set([...named, 'abs', 'floor', 'ceil', 'round', 'sign', 'mod', 'sqrt', 'cbrt', 'asin', 'acos', 'atan']);

const symbols: Record<string, string> = {
  '\\cdot': '*', '\\times': '*', '\\ast': '*', '\\div': '/',
  '\\lt': '<', '\\gt': '>', '\\le': '<=', '\\leq': '<=', '\\leqslant': '<=', '\\ge': '>=', '\\geq': '>=', '\\geqslant': '>=',
  // MathLive writes a typed ~ as \~.
  '\\sim': '~', '\\thicksim': '~', '\\~': '~', '\\colon': ':',
  '\\lbrace': '{', '\\rbrace': '}', '\\{': '{', '\\}': '}',
  '\\vert': '|', '\\lvert': '|', '\\rvert': '|', '\\mid': '|', '\\|': '|',
  '\\vartheta': ' theta ', '\\exponentialE': ' e ',
};
// Spacing and style, which mean nothing to a sum.
const ignored = new Set([
  '\\,', '\\;', '\\:', '\\!', '\\ ', '\\>', '\\quad', '\\qquad', '\\displaystyle', '\\textstyle', '\\left.', '\\right.',
]);
const singleChars: Record<string, string> = {
  '+': '+', '-': '-', '*': '*', '/': '/', '=': '=', '<': '<', '>': '>', '~': '~', '!': '!', ',': ',', ':': ':',
  '(': '(', ')': ')', '[': '(', ']': ')', '|': '|', '.': '.', '−': '-', '×': '*', '÷': '/', '≤': '<=', '≥': '>=',
  'π': ' pi ', 'θ': ' theta ',
};

// LaTeX into tokens: a command (\frac, or \ and one non-letter, \{ \,),
// a brace, or one character. Spaces mean nothing in maths mode.
function lex(src: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < src.length;) {
    const c = src[i]!;
    if (/\s/.test(c)) { i++; continue; }
    if (c === '\\') {
      let j = i + 1;
      while (j < src.length && /[a-zA-Z]/.test(src[j]!)) j++;
      if (j === i + 1) j = Math.min(src.length, j + 1);
      out.push(src.slice(i, j));
      i = j;
      continue;
    }
    out.push(c);
    i++;
  }
  return out;
}

// A bare power or subscript: a number (signed) or one name.
const bare = (s: string) => /^-?(\d+\.?\d*|\.\d+)$/.test(s) || /^-?[a-z](_[a-z0-9]+)?$/i.test(s);
// A fraction's top or bottom that needs no bracket inside "(a/b)": a
// number, a name, implied products of them and their powers (2x, x^2),
// or nothing yet (an empty box, which leaves the line unreadable).
const plain = (s: string) => /^[a-z0-9_.^]*$/i.test(s);

export function fromLatex(latex: string): string {
  const toks = lex(latex);
  let i = 0;

  // One argument: a {group}, or the single token after a command (\frac12).
  const arg = (): string => {
    const t = toks[i];
    if (t === undefined) return '';
    if (t === '{') { i++; return seq('}'); }
    i++;
    return item(t);
  };
  // \sqrt[3]{x}'s [3], when there is one.
  const optional = (): string | null => {
    if (toks[i] !== '[') return null;
    i++;
    return seq(']');
  };
  // Items up to the closing token (consumed), or to the end.
  const seq = (close: string | null): string => {
    let s = '';
    while (i < toks.length) {
      const t = toks[i]!;
      if (close !== null && t === close) { i++; return s; }
      i++;
      s += item(t);
    }
    return s;
  };
  // A \left or \right's delimiter.
  const fence = (side: 'left' | 'right'): string => {
    const d = toks[i++] ?? '.';
    if (d === '.' || d === '?') return '';
    if (d === '(' || d === '[' || d === '\\lbrack') return '(';
    if (d === ')' || d === ']' || d === '\\rbrack') return ')';
    if (d === '\\{' || d === '\\lbrace') return '{';
    if (d === '\\}' || d === '\\rbrace') return '}';
    // |…| as abs(…): no bar for expr.ts to guess the opening or closing of.
    if (d === '|' || d === '\\vert' || d === '\\lvert' || d === '\\rvert') return side === 'left' ? ' abs(' : ')';
    return ` ${d} `;
  };

  const item = (t: string): string => {
    if (t === '{') return group(seq('}'));
    if (t === '^') {
      const s = arg().trim();
      return bare(s) ? `^${s} ` : `^(${s})`;
    }
    if (t === '_') {
      const s = arg().trim();
      return bare(s) ? `_${s} ` : `_(${s}) `;
    }
    if (!t.startsWith('\\')) return singleChars[t] ?? (/[a-zA-Z0-9]/.test(t) ? t : ` ${t} `);
    if (ignored.has(t)) return '';
    const sym = symbols[t];
    if (sym !== undefined) return sym;
    const name = t.slice(1);
    if (named.has(name)) {
      // log with a base: log_2 x, the base a lone number or name (expr.ts).
      if (name === 'log' && toks[i] === '_') {
        i++;
        const b = arg().trim();
        return ` log_${bare(b) ? b : `(${b})`} `;
      }
      return ` ${name} `;
    }
    switch (t) {
      case '\\frac': case '\\dfrac': case '\\tfrac': case '\\cfrac': {
        const a = arg().trim();
        const b = arg().trim();
        return `(${plain(a) ? a : `(${a})`}/${plain(b) ? b : `(${b})`})`;
      }
      case '\\sqrt': {
        const n = optional()?.trim();
        const a = arg().trim();
        if (!n) return ` sqrt(${a})`;
        if (n === '3') return ` cbrt(${a})`;
        return `((${a})^(1/(${n})))`;
      }
      case '\\left': case '\\mleft': return fence('left');
      case '\\right': case '\\mright': return fence('right');
      case '\\operatorname': case '\\operatorname*': case '\\mathrm': case '\\text': case '\\textrm': case '\\mathit': {
        const s = arg().trim();
        const word = s.replace(/\s+/g, '').toLowerCase();
        return operators.has(word) || word === 'e' ? ` ${word} ` : s;
      }
      // An empty box MathLive shows for what is still to be typed.
      case '\\placeholder': optional(); arg(); return '';
    }
    // Not a command the graph knows: kept, for expr.ts to refuse.
    return ` ${t} `;
  };
  // A {group} only groups; bracketed when it holds more than one thing.
  const group = (s: string) => (plain(s.trim()) ? s.trim() : `(${s.trim()})`);

  return seq(null).replace(/\s+/g, ' ').trim();
}

// What a line's maths field shows: the LaTeX it was typed as, while that
// still reads as the line's text; otherwise (a line written by the graph,
// a slider's a = 2.3, a fit's y_1 ~ mx_1 + b) the text set as maths, or,
// when the text cannot be read, as it stands.
export function latexFor(line: { text: string; latex?: string }): string {
  if (line.latex !== undefined && fromLatex(line.latex) === line.text) return line.latex;
  return toLatex(line.text) ?? line.text;
}
