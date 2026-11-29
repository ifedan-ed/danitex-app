// A table column's name as it reads on the phone, from the text the graph
// keeps (graph.ts): x_1 as x₁, 5^2 as 5², * as ·, pi as π, sqrt( as √(, <= as ≤,
// a minus as −, and one space either side of + − = < > ~ between two
// terms ("x_1+5^2 +2x_1" reads "x₁ + 5² + 2x₁"). The website draws these
// heads with KaTeX (web/src/calc/Graph.tsx, HeadCell); a phone's Text has
// no maths, and Unicode's sub- and superscript digits cover what a table's
// head holds. While a head is being typed in, the plain text shows.

const sub: Record<string, string> = { 0: "₀", 1: "₁", 2: "₂", 3: "₃", 4: "₄", 5: "₅", 6: "₆", 7: "₇", 8: "₈", 9: "₉" };
const sup: Record<string, string> = { 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹", "-": "⁻" };
const each = (map: Record<string, string>) => (digits: string) => [...digits].map((c) => map[c] ?? c).join("");
const subs = each(sub);
const sups = each(sup);

// What ends a term, so that a + or − after it is between two terms (and
// spaced) rather than a sign (−x, 2^-1, (−3)).
const termEnd = /[\w)\]π²³⁰¹⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉!.]$/;

/** A column head as maths to read: x_1 → x₁, x_1^2 + 1 → x₁² + 1. */
export function headText(text: string): string {
  let t = text.replace(/\s+/g, "");
  // A subscript of digits, with or without braces: x_1, x_{12}.
  t = t.replace(/_\{?(\d+)\}?/g, (_m, d: string) => subs(d));
  // A power that is a whole number: 5^2, x^{-1}, 2^(3). Anything else (x^y,
  // 2^(x+1)) keeps its ^, which still reads plainly.
  t = t.replace(/\^\{(-?\d+)\}|\^\((-?\d+)\)|\^(-?\d+)/g, (_m, a?: string, b?: string, c?: string) => sups(a ?? b ?? c ?? ""));
  t = t.replace(/\bpi\b/g, "π").replace(/\bsqrt\(/g, "√(").replace(/\*/g, "·").replace(/<=/g, "≤").replace(/>=/g, "≥");
  // Spaces round a relation always, round + and − only between two terms.
  let out = "";
  for (const ch of t) {
    if ("=<>~≤≥".includes(ch)) out = `${out.trimEnd()} ${ch} `;
    else if ((ch === "+" || ch === "-") && termEnd.test(out.trimEnd()) && !out.endsWith("^")) out = `${out.trimEnd()} ${ch === "-" ? "−" : "+"} `;
    else out += ch === "-" ? "−" : ch;
  }
  return out.trim();
}
