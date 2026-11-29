// An answer option that is nothing but one formula with a fraction
// ("$\frac{8}{17}$") is drawn as a display fraction, the size of the words
// around it: as inline maths TeX shrinks a fraction's figures to fit the
// line, and on its own in an option box that read as tiny digits (Android
// cloud test, 2026-11-21). An option with words, or maths without a
// fraction, is left as it is.
const ONLY_FORMULA = /^\s*\$([^$]+)\$\s*$/;

/** The option's text, its lone fraction set in display style. Pure. */
export function optionMaths(text: string): string {
  const m = ONLY_FORMULA.exec(text);
  if (!m || !/\\frac\b/.test(m[1]!) || /\\displaystyle/.test(m[1]!)) return text;
  return `$\\displaystyle ${m[1]!.trim()}$`;
}
