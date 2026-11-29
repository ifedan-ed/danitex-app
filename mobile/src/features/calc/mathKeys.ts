// The maths keys a graph line is typed with on the phone, in place of the
// phone's keyboard: the website's graph keys (web/src/calc/MathField.tsx,
// graphKeys) laid out for a phone's width. The website puts all of them in
// one 12-across board; a phone has room for seven across at a finger's
// width, so they are three pages, as a phone's own keyboard has:
//   123   what most lines are made of: x, y, the digits, + − × ÷ (a
//         fraction), a power, a root, π, brackets and =;
//   f(x)  functions, inequalities and the rarer marks (|a|, aₙ, { }, ~);
//   abc   letters, for a slider's name (m, b) or a function typed out.
// The right-hand column (delete, ←, →, new line) is on every page, where
// the thumb finds it. What a key does is MathLive's (bridge.ts): typed as
// from a keyboard, or a template where #@ is what is before the caret and
// #? a box still to fill. Pure, so the tests hold it.

import type { FieldCommand } from "@/components/mathfield/bridge";
import type { MathFieldHandle } from "@/components/mathfield/MathField";
import type { PadKey } from "./logic";

export type KeyAct = { type: string } | { insert: string } | { command: FieldCommand } | { enter: true };
export type MathKey = PadKey<string> & { act: KeyAct };
export type MathPage = "123" | "fx" | "abc";

// A letter's name says it is one ("Letter y"): a bare "y" was also the
// text of a line's example (y=x^2), so a screen reader, or a test tapping
// by label, could not tell the key from it.
const t = (key: string, label = key, name = /^[a-z]$/.test(key) ? `Letter ${key}` : key): MathKey =>
  ({ key, label, name, kind: "num", act: { type: key } });
const op = (key: string, label: string, name: string, act: KeyAct): MathKey => ({ key, label, name, kind: "op", act });
const fn = (key: string, label: string, name: string, latex: string): MathKey => ({ key, label, name, kind: "fn", act: { insert: latex } });

const edge: MathKey[] = [
  { key: "back", label: "⌫", name: "Delete", kind: "edit", act: { command: "deleteBackward" } },
  { key: "left", label: "←", name: "Left", kind: "edit", act: { command: "moveToPreviousChar" } },
  { key: "right", label: "→", name: "Right", kind: "edit", act: { command: "moveToNextChar" } },
  { key: "enter", label: "⏎", name: "New line", kind: "eq", act: { enter: true } },
];

// Rows of six, each ended with that row's edge key.
const withEdge = (rows: MathKey[][]): MathKey[] => rows.flatMap((r, i) => [...r, edge[i]!]);

const page123 = withEdge([
  [t("x"), t("y"), t("7"), t("8"), t("9"), op("frac", "÷", "Fraction", { insert: "\\frac{#@}{#?}" })],
  [fn("sq", "a²", "Squared", "#@^{2}"), fn("pow", "aᵇ", "Power", "#@^{#?}"), t("4"), t("5"), t("6"), op("times", "×", "Times", { insert: "\\times" })],
  [fn("sqrt", "√", "Square root", "\\sqrt{#0}"), fn("pi", "π", "Pi", "\\pi"), t("1"), t("2"), t("3"), op("minus", "−", "Minus", { type: "-" })],
  [t("(", "(", "Open bracket"), t(")", ")", "Close bracket"), t("0"), t(".", ".", "Point"), op("eq", "=", "Equals", { type: "=" }), op("plus", "+", "Plus", { type: "+" })],
]);

const pageFx = withEdge([
  [fn("sin", "sin", "Sine", "\\sin"), fn("cos", "cos", "Cosine", "\\cos"), fn("tan", "tan", "Tangent", "\\tan"),
    fn("lt", "<", "Less than", "<"), fn("gt", ">", "Greater than", ">"), fn("le", "≤", "Less than or equal", "\\le")],
  [fn("asin", "sin⁻¹", "Inverse sine", "\\sin^{-1}"), fn("acos", "cos⁻¹", "Inverse cosine", "\\cos^{-1}"), fn("atan", "tan⁻¹", "Inverse tangent", "\\tan^{-1}"),
    fn("ln", "ln", "Natural log", "\\ln"), fn("log", "log", "Log", "\\log"), fn("ge", "≥", "Greater than or equal", "\\ge")],
  [fn("e", "e", "e", "e"), fn("exp", "eˣ", "e to the power", "e^{#?}"), fn("cbrt", "∛", "Cube root", "\\sqrt[3]{#0}"),
    fn("fact", "n!", "Factorial", "!"), fn("abs", "|a|", "Absolute value", "\\left|#0\\right|"), fn("theta", "θ", "Theta", "\\theta")],
  [fn("sub", "aₙ", "Subscript", "#@_{#?}"), fn("set", "{ }", "Braces", "\\left\\lbrace #0\\right\\rbrace"), fn("sim", "~", "Fit", "\\sim"),
    fn("comma", ",", "Comma", ","), fn("colon", ":", "Colon", ":"), t("x")],
]);

// Seven letters to a row; the last row ends with a subscript and a comma
// (m₁, a point's x, y), then each row its edge key.
const letters = "abcdefghijklmnopqrstuvwxyz".split("");
const pageAbc: MathKey[] = [0, 1, 2, 3].flatMap((i) => {
  const row = letters.slice(i * 7, i * 7 + 7).map((c) => t(c));
  if (i === 3) row.push(fn("sub", "aₙ", "Subscript", "#@_{#?}"), fn("comma", ",", "Comma", ","));
  return [...row, edge[i]!];
});

export const mathPages: { id: MathPage; label: string; keys: MathKey[]; columns: number }[] = [
  { id: "123", label: "123", keys: page123, columns: 7 },
  { id: "fx", label: "f(x)", keys: pageFx, columns: 7 },
  { id: "abc", label: "abc", keys: pageAbc, columns: 8 },
];

/** Does what `key` says to the field it types into; a new line is the
 * caller's (the graph adds a line under this one). */
export function press(field: MathFieldHandle, key: MathKey, onEnter: () => void): void {
  const a = key.act;
  if ("type" in a) field.type(a.type);
  else if ("insert" in a) field.insert(a.insert);
  else if ("command" in a) field.command(a.command);
  else onEnter();
}
