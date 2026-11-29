// The WAEC example (docs/theory.md, "Graph and table questions") as the
// API serves it, for the Theory page's tests and its mocked Playwright
// spec: y = 5/2 + x − 4x² for −2 ≤ x ≤ 2, 2 cm to 1 unit on x and 2 cm to
// 5 units on y (0.5 and 2.5 a big square), the maximum and the roots. The
// marking is the server's (internal/qbank/worked.go); this is what it
// answers, worked out the same way so the drawn curve is the true one.

const xs = [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2];
export const waecY = (x: number) => 2.5 + x - 4 * x * x;

export const waecQuestion = {
  // Marked on its worked parts alone: no guide's points (theory.go).
  id: 65588, subject_id: 33, subject: 'Mathematics', stem_image_key: null, points: 0, drawing_marked: false,
  stem: '(a) Copy and complete the following table for the relation $y = \\frac{5}{2} + x - 4x^{2}$.\n\n'
    + '(b) Using a scale of 2 cm to 1 unit on the $x$-axis and 2 cm to 5 units on the $y$-axis, draw the graph of the relation for $-2.0 \\leq x \\leq 2.0$.\n\n'
    + '(c) What is the maximum value of $y$?\n\n(d) From your graph, obtain the roots of the equation $8x^{2} - 2x - 5 = 0$.',
  worked: {
    marks: 10,
    table: {
      columns: [{ heading: 'x' }, { heading: 'y' }],
      rows: xs.map((x) => [String(x), x === -2 ? '-15.5' : x === -0.5 ? '1' : x === 0 ? '2.5' : '']),
      marks: 2,
    },
    graph: { prompt: 'Draw the graph', x: { label: 'x', min: -2, max: 2 }, y: { label: 'y', min: -20, max: 5 }, scale: { x: 0.5, y: 2.5 }, sets: 1, marks: 3, scale_marks: 1, join_marks: 1 },
    steps: [
      { prompt: '(c) Maximum value of $y$', kind: 'number', marks: 1 },
      { prompt: '(d) Roots of $8x^{2} - 2x - 5 = 0$: the smaller', kind: 'number', marks: 1 },
      { prompt: '(d) Roots of $8x^{2} - 2x - 5 = 0$: the larger', kind: 'number', marks: 1 },
    ],
  },
};

/** The true graph, sampled across the x axis as the server samples it. */
export function waecTrueGraph() {
  const seg = Array.from({ length: 241 }, (_, i) => {
    const x = -2 + (4 * i) / 240;
    return { x: Number(x.toPrecision(12)), y: Number(waecY(x).toFixed(6)) };
  });
  return { points: xs.map((x) => ({ x, y: waecY(x) })), curves: [{ expr: '5/2 + x - 4x^2', join: 'curve' as const, segments: [seg] }] };
}

/** What marking answers for a learner with one table cell wrong, the
 * points plotted and joined, the scale right, the maximum right and the
 * smaller root a little out. */
export function waecMarked() {
  const cells = xs.map((x) => [null, x === -2 || x === -0.5 || x === 0 ? null : x !== 1.5]);
  return {
    points: [], made: 0, total: 0, says_wrong: false, wrong_p: 0,
    drawing: { status: 'not_marked', reason: 'no_drawing', asked: 0, says_wrong: false, doubtful: 0 },
    model_answer: 'The maximum is 2.56, at x = 0.125. The roots are −0.68 and 0.93.',
    worked: {
      score: 8.5, marks: 10,
      table: { cells, right: 5, checked: 6, score: 1.5, marks: 2 },
      graph: { drawn: true, matched: 9, expected: 9, stray: 0, score: 3, marks: 3, scale_right: true, scale_score: 1, scale_marks: 1, join_right: true, join_score: 1, join_marks: 1 },
      steps: [
        { correct: true, score: 1, marks: 1, answer: 2.5625, tolerance: 0.5, by_tangent: false },
        { correct: false, score: 0, marks: 1, answer: -0.6754, tolerance: 0.1, by_tangent: false },
        { correct: true, score: 1, marks: 1, answer: 0.9254, tolerance: 0.1, by_tangent: false },
      ],
      true_table: xs.map((x) => [String(x), String(waecY(x))]),
      true_graph: waecTrueGraph(),
    },
  };
}

/** The learner's table: every empty cell, with x = 1.5 wrong. */
export const waecTyped: Record<number, string> = { [-1.5]: '-8', [-1]: '-2.5', [0.5]: '2', [1]: '-0.5', [1.5]: '-4', [2]: '-11.5' };
