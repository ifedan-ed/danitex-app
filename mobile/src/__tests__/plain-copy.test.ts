// Maths written out as plain words (features/shared/plainMath.ts), for
// Copy under a tutor answer and for the places a formula cannot be drawn.
// Review, 2026-12-04: Copy wrote unknown commands as bare words
// ("\boxed{x=2}" pasted as "boxedx=2", "\Rightarrow" as "Rightarrow").
// - every common command has its character, an unknown one is dropped with
//   its argument kept;
// - environments (aligned, cases, matrices) are rows: lines for Copy, one
//   line after "; " for a label;
// - Copy writes "-" (it pastes into a calculator), a label "−";
// - Copy under a tutor answer takes its worked maths and practice question
//   in the order they are drawn (answerText).
import type { TutorPart } from "@/api/learn";
import { answerText, hasCopyableParts } from "@/features/learn/CopyAnswer";
import { copyTeX, plainMath, plainTeX, plainText } from "@/features/shared/plainMath";

test("the review's commands: their characters, never their names", () => {
  expect(copyTeX("\\boxed{x=2}")).toBe("x=2");
  expect(copyTeX("\\vec{v}")).toBe("v\u20D7");
  expect(copyTeX("\\vec{AB}")).toBe("vector AB");
  expect(copyTeX("\\overrightarrow{F}")).toBe("F\u20D7");
  expect(copyTeX("x \\in \\mathbb{R}")).toBe("x ∈ ℝ");
  expect(copyTeX("\\mathbb{N} \\subset \\mathbb{Z} \\subset \\mathbb{Q}")).toBe("ℕ ⊂ ℤ ⊂ ℚ");
  expect(copyTeX("x > 2 \\Rightarrow y > 4")).toBe("x > 2 ⇒ y > 4");
  expect(copyTeX("\\mathrm{N_2 + 3H_2 \\rightleftharpoons 2NH_3}")).toBe("N₂ + 3H₂ ⇌ 2NH₃");
  expect(copyTeX("\\text{speed} = \\mathrm{m\\,s^{-1}}")).toBe("speed = m s⁻¹");
});

test("arrows", () => {
  expect(copyTeX("a \\to b \\leftarrow c \\leftrightarrow d")).toBe("a → b ← c ↔ d");
  expect(copyTeX("p \\implies q \\iff r \\Leftarrow s \\Leftrightarrow t")).toBe("p ⇒ q ⇔ r ⇐ s ⇔ t");
  expect(copyTeX("\\uparrow \\downarrow \\longrightarrow")).toBe("↑ ↓ →");
  expect(copyTeX("A \\xrightarrow{heat} B")).toBe("A → (heat) B");
  expect(copyTeX("\\ce{N2 + 3H2 <=> 2NH3}")).toBe("N2 + 3H2 ⇌ 2NH3");
  expect(copyTeX("\\ce{CaCO3 -> CaO + CO2}")).toBe("CaCO3 → CaO + CO2");
});

test("an unknown command is dropped and its argument kept", () => {
  expect(copyTeX("\\foo{x+1}")).toBe("x+1");
  expect(copyTeX("\\displaystyle \\frac{1}{2}")).toBe("1/2");
  expect(copyTeX("\\operatorname{sgn}(x)")).toBe("sgn(x)");
  expect(copyTeX("\\textcolor{red}{x}")).toBe("x");
  expect(copyTeX("\\left. \\frac{dy}{dx} \\right|_{x=0}")).toBe("dy/dx |_(x=0)");
});

test("text, mathrm and boxed keep only their content", () => {
  expect(copyTeX("\\text{if } x \\ge 0")).toBe("if x ≥ 0");
  expect(copyTeX("\\mathrm{kg}")).toBe("kg");
  expect(copyTeX("\\boxed{\\text{answer: } 5}")).toBe("answer: 5");
  expect(copyTeX("\\text{50\\% off}")).toBe("50% off");
});

test("aligned, cases and matrices are lines for Copy, one line for a label", () => {
  const aligned = "\\begin{aligned} 2x + 1 &= 5 \\\\ 2x &= 4 \\\\ x &= 2 \\end{aligned}";
  expect(copyTeX(aligned)).toBe("2x + 1 = 5\n2x = 4\nx = 2");
  expect(plainTeX(aligned).trim()).toBe("2x + 1 = 5; 2x = 4; x = 2");
  const cases = "|x| = \\begin{cases} x & \\text{if } x \\ge 0 \\\\ -x & \\text{if } x < 0 \\end{cases}";
  expect(copyTeX(cases)).toBe("|x| =\nx, if x ≥ 0\n-x, if x < 0");
  expect(plainTeX(cases).trim()).toBe("|x| = x, if x ≥ 0; −x, if x < 0");
  expect(copyTeX("A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}")).toBe("A =\n(1 2)\n(3 4)");
  expect(plainTeX("\\begin{bmatrix} 1 & 0 \\\\ 0 & 1 \\end{bmatrix}")).toBe("[1 0; 0 1]");
  expect(copyTeX("\\begin{array}{cc} a & b \\\\ c & d \\end{array}")).toBe("a b\nc d");
  // A trailing row break makes no empty line.
  expect(copyTeX("\\begin{aligned} a &= 1 \\\\ \\end{aligned}")).toBe("a = 1");
});

test("Copy writes an ASCII minus; a label keeps the true minus sign", () => {
  expect(copyTeX("x - 3 = -1")).toBe("x - 3 = -1");
  expect(plainTeX("x - 3 = -1")).toBe("x − 3 = −1");
  expect(copyTeX("\\frac{a - b}{2}")).toBe("(a - b)/2");
  // Raised and lowered signs stay raised.
  expect(copyTeX("10^{-3}")).toBe("10⁻³");
});

test("roots, accents, binomials and the rest", () => {
  expect(copyTeX("\\sqrt[3]{8} = 2")).toBe("∛8 = 2");
  expect(copyTeX("\\sqrt{x + 1}")).toBe("√(x + 1)");
  expect(copyTeX("\\hat{x} + \\bar{y} + \\overline{AB}")).toBe("x\u0302 + y\u0304 + A\u0305B\u0305");
  expect(copyTeX("\\binom{5}{2} = 10")).toBe("C(5, 2) = 10");
  expect(copyTeX("a \\not= b")).toBe("a ≠ b");
  expect(copyTeX("\\theta \\approx 30^\\circ")).toBe("θ ≈ 30°");
  expect(copyTeX("\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1")).toBe("lim_(x→0) (sin x)/x = 1");
  expect(copyTeX("1, 2, \\ldots, n")).toBe("1, 2, …, n");
  expect(copyTeX("\\{1, 2\\}")).toBe("{1, 2}");
});

test("the callers that draw one line are as before", () => {
  expect(plainMath("I keep getting $\\frac{2}{5}$ not $x^2$")).toBe("I keep getting 2/5 not x²");
  expect(plainMath("Find $g$ with $T = 2\\pi\\sqrt{l/g}$")).toBe("Find g with T = 2π√l/g");
  expect(plainTeX("\\dfrac{\\text{final mass} - \\text{initial mass}}{\\text{initial mass}} \\times 100"))
    .toBe("(final mass − initial mass)/(initial mass) × 100");
});

test("plainText: maths for Copy inside an answer, a working's rows as lines", () => {
  expect(plainText("Solve:\n\n$$\\begin{aligned} x - 1 &= 2 \\\\ x &= 3 \\end{aligned}$$\n\nSo $\\boxed{x = 3}$."))
    .toBe("Solve:\n\nx - 1 = 2\nx = 3\n\nSo x = 3.");
  expect(plainText("- $\\vec{v}$ is a velocity")).toBe("• v\u20D7 is a velocity");
});

const maths: TutorPart = {
  type: "maths", latex: "x = 3",
  steps: [{ text: "Take $1$ from both sides", latex: "2x = 6" }, { text: "Divide by **2**" }],
} as TutorPart;
const practice: TutorPart = {
  type: "practice_question",
  written: { stem: "What is $-2 + 5$?", options: ["$3$", "$-3$"], correct_answer: "A", explanation: "Count up from $-2$." },
} as TutorPart;

test("answerText: the answer's words, then its worked parts in the order drawn", () => {
  expect(answerText("The answer is **3**.", [maths, { type: "video", title: "Equations" } as TutorPart, practice])).toBe([
    "The answer is 3.",
    "x = 3\n1. Take 1 from both sides\n   2x = 6\n2. Divide by 2",
    "Practice question written by the tutor · not a past paper\nWhat is -2 + 5?\nA. 3\nB. -3\nAnswer: A\nCount up from -2.",
  ].join("\n\n"));
  // Parts with no words to copy add nothing; an answer of parts alone copies them.
  expect(answerText("Hello.", [{ type: "video", title: "x" } as TutorPart])).toBe("Hello.");
  expect(answerText("", [maths])).toBe("x = 3\n1. Take 1 from both sides\n   2x = 6\n2. Divide by 2");
  expect(hasCopyableParts([maths])).toBe(true);
  expect(hasCopyableParts([{ type: "video" } as TutorPart, { type: "practice_question" } as TutorPart])).toBe(false);
});
