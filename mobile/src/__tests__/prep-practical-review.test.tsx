// A practical marked in the review, part by part as the website's
// PracticalReview shows it: the table with each reading right or not and
// what was expected, the graph with the learner's points and the expected
// ones, a bar or pie chart with hers and the right one, every step with
// what she wrote and the answer, the precautions a good answer names, and
// the self-checks, open where marks were lost. And the self-checks in the
// practical card, folded until wanted.
import { fireEvent, render, screen } from "@testing-library/react-native";

import type { Practical, PracticalReveal } from "@/api/prep";
import { PracticalCard } from "@/features/prep/PracticalCard";
import { PracticalMarks } from "@/features/prep/PracticalMarks";

jest.setTimeout(60_000);

const axes = { x: { label: "$l$", unit: "cm", min: 0, max: 100 }, y: { label: "$T^2$", unit: "s²", min: 0, max: 4 } };

// What the learner was set: a table, a graph, a number and a text step.
const task = (): Practical => ({
  aim: "To find g.", apparatus: [], procedure: [], asks_precautions: true, auto_marks: 6, hand_marks: 2,
  table: { columns: [{ heading: "$l$", unit: "cm" }, { heading: "$t$", unit: "s" }], rows: [["20", ""], ["40", ""]], marks: 2 },
  graph: { ...axes, choose_axes: true, marks: 2, points_expected: 2, prompt: "Plot $T^2$ against $l$.", quantities: ["$l$", "$T^2$"] },
  steps: [
    { prompt: "Work out the slope.", kind: "number", unit: "s² cm⁻¹", marks: 2, checks: ["Is the slope about 0.04?"] },
    { prompt: "Why time 20 swings?", kind: "text", marks: 0 },
  ],
  checks: ["Does the time grow with the length?"],
});

// What the marker says.
const reveal = (allRight = false) => ({
  practical: {
    aim: "To find g.", model_answer: "g is about 9.8.", rubric: [{ criterion: "Why 20 swings", marks: 2 }],
    precautions: ["Small swings", "Count from the middle"], checks: ["Does the time grow with the length?"],
    table: { columns: [{ heading: "$l$", unit: "cm" }, { heading: "$t$", unit: "s" }], rows: [["20", ""], ["40", ""]], expected: [[null, 18], [null, 25.4]] },
    graph: { ...axes, choose_axes: true, marks: 2, prompt: "", tolerance_x: 1, tolerance_y: 0.1, points: [{ x: 20, y: 0.8 }, { x: 40, y: 1.6 }] },
    steps: [
      { prompt: "Work out the slope.", kind: "number", unit: "s² cm⁻¹", answer: 0.04, tolerance: 0.005, marks: 2, checks: ["Is the slope about 0.04?"] },
      { prompt: "Why time 20 swings?", kind: "text", marks: 0 },
    ],
  },
  score: allRight ? 6 : 3, max: 8, self_marks: null,
  check: {
    score: allRight ? 6 : 3, marks: 6,
    table: { cells: [[null, true], [null, false]], checked: 2, right: 1, score: 1, marks: 2 },
    graph: { axes_right: false, expected: 2, matched: 1, plotted: 3, score: 1, marks: 2 },
    steps: [{ checked: true, correct: allRight, score: allRight ? 2 : 0, marks: 2 }, { checked: false, correct: false, score: 0, marks: 0 }],
  },
}) as unknown as PracticalReveal;

const answer = JSON.stringify({
  table: [["", "18"], ["", "30"]], graph: { x_axis: "$T^2$", y_axis: "$l$", points: [{ x: 20, y: 0.8 }, { x: 40, y: 2 }, { x: 60, y: 3 }] },
  steps: ["0.05", "To time one swing more exactly."], precautions: "Kept the swings small.",
});

describe("a practical marked in the review", () => {
  test("shows the table, the graph, each step and the precautions marked", async () => {
    await render(<PracticalMarks task={task()} reveal={reveal()} answer={answer} />);
    expect(screen.getByText("Your table: 1 of 2 readings right, 1 of 2 marks")).toBeTruthy();
    expect(screen.getByLabelText("18, right")).toBeTruthy();
    expect(screen.getByLabelText("30, not right, expected 25.4")).toBeTruthy();
    expect(screen.getByText("Graph: 1 of 2")).toBeTruthy();
    expect(screen.getByLabelText(/^Graph of T.* against l: 3 points plotted, 2 expected$/)).toBeTruthy();
    // A number step danitex checked, wrong: the answer, and its self-checks open.
    expect(screen.getByTestId("step-review-0")).toBeTruthy();
    expect(screen.getByText("Is the slope about 0.04?")).toBeTruthy();
    // A step the learner marks herself.
    expect(screen.getByText("You mark this one yourself, with the marking guide below.")).toBeTruthy();
    expect(screen.getByText("Precautions a good answer names")).toBeTruthy();
    expect(screen.getByText("You wrote: Kept the swings small.")).toBeTruthy();
    // Marks were lost, so the practical's own self-checks are open.
    expect(screen.getByText("Check your working")).toBeTruthy();
    expect(screen.getByText("Does the time grow with the length?")).toBeTruthy();
  });

  test("a step right says so, and nothing is opened where nothing was lost", async () => {
    const r = reveal(true);
    await render(<PracticalMarks task={task()} reveal={r} answer={answer} />);
    expect(screen.getByText("Right (2 of 2)")).toBeTruthy();
    expect(screen.queryByText("Is the slope about 0.04?")).toBeNull();
    expect(screen.queryByText("Check your working")).toBeNull();
  });

  test("a bar chart is drawn with the right heights dashed over it, each value beside the right one", async () => {
    const t: Practical = { ...task(), table: null as never, steps: [], asks_precautions: false,
      graph: { kind: "bar", categories: ["Red", "Blue"], choose_axes: false, marks: 2, points_expected: 0, prompt: "", quantities: null, x: { label: "Colour", min: 0, max: 1 }, y: { label: "Votes", unit: "votes", min: 0, max: 20 } } };
    const r = { ...reveal(), practical: { graph: { ...t.graph, tolerance_x: 0, tolerance_y: 0, points: null, values: [12, 8] } },
      check: { score: 1, marks: 2, table: null, steps: [], graph: { axes_right: true, expected: 0, matched: 0, plotted: 0, score: 1, marks: 2, values: [true, false] } } } as unknown as PracticalReveal;
    await render(<PracticalMarks task={t} reveal={r} answer={JSON.stringify({ graph: { values: ["12", "10"] } })} />);
    expect(screen.getByText("Bar chart: 1 of 2")).toBeTruthy();
    expect(screen.getByText("1 of 2 values within the tolerance.")).toBeTruthy();
    expect(screen.getByLabelText("Your bar chart of Votes by Colour: 2 of 2 bars drawn; dashed outlines are the right heights")).toBeTruthy();
    expect(screen.getByLabelText("10, not right")).toBeTruthy();
    expect(screen.getByText("8 votes")).toBeTruthy();
  });

  test("a pie chart is drawn twice, hers and the right one", async () => {
    const t: Practical = { ...task(), table: null as never, steps: [], asks_precautions: false,
      graph: { kind: "pie", measure: "degrees", categories: ["Rice", "Beans"], choose_axes: false, marks: 2, points_expected: 0, prompt: "", quantities: null, x: { label: "Food", min: 0, max: 1 }, y: { label: "", min: 0, max: 1 } } };
    const r = { ...reveal(), practical: { graph: { ...t.graph, tolerance_x: 0, tolerance_y: 0, points: null, values: [240, 120] } },
      check: { score: 2, marks: 2, table: null, steps: [], graph: { axes_right: true, expected: 0, matched: 0, plotted: 0, score: 2, marks: 2, values: [true, true] } } } as unknown as PracticalReveal;
    await render(<PracticalMarks task={t} reveal={r} answer={JSON.stringify({ graph: { values: ["240", "120"] } })} />);
    expect(screen.getByLabelText("Your pie chart of Food: slices add up to 360° of 360°")).toBeTruthy();
    expect(screen.getByLabelText("The right pie chart of Food: slices add up to 360° of 360°")).toBeTruthy();
    expect(screen.getAllByText("240°").length).toBeGreaterThan(0);
  });
});

describe("self-checks in the practical card", () => {
  test("each step's and the whole practical's are folded until opened", async () => {
    await render(<PracticalCard practical={task()} stem="Find g." label="" locked={false} submitLabel="Check" onAnswer={jest.fn()} />);
    expect(screen.queryByText("Is the slope about 0.04?")).toBeNull();
    await fireEvent.press(screen.getByText("Check yourself"));
    expect(screen.getByText("Is the slope about 0.04?")).toBeTruthy();
    await fireEvent.press(screen.getByText("Check your whole practical"));
    expect(screen.getByText("Does the time grow with the length?")).toBeTruthy();
  });
});

describe("a chart in the practical card", () => {
  const chart = (kind: "bar" | "pie"): Practical => ({ ...task(), table: null as never, steps: [], checks: [], asks_precautions: false,
    graph: { kind, measure: "degrees", categories: ["Red", "Blue"], choose_axes: false, marks: 2, points_expected: 0, prompt: "", quantities: null,
      x: { label: "Colour", min: 0, max: 1 }, y: { label: "Votes", unit: "votes", min: 0, max: 20 } } });

  test("is drawn from the values as they are typed", async () => {
    await render(<PracticalCard practical={chart("bar")} stem="Votes." label="" locked={false} submitLabel="Check" onAnswer={jest.fn()} />);
    expect(screen.getByLabelText("Your bar chart of Votes by Colour: 0 of 2 bars drawn")).toBeTruthy();
    // Each box says what it holds, as the website's: the category and the measure.
    await fireEvent.changeText(screen.getByLabelText("Red: Votes"), "12 votes");
    expect(screen.getByLabelText("Your bar chart of Votes by Colour: 1 of 2 bars drawn")).toBeTruthy();
  });

  test("a pie adds up its slices as they are given", async () => {
    await render(<PracticalCard practical={chart("pie")} stem="Votes." label="" locked={false} submitLabel="Check" onAnswer={jest.fn()} />);
    await fireEvent.changeText(screen.getByLabelText("Red: angle"), "240");
    await fireEvent.changeText(screen.getByLabelText("Blue: angle"), "90°");
    expect(screen.getByLabelText("Your pie chart of Colour: slices add up to 330° of 360°")).toBeTruthy();
  });
});
