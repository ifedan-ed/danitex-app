// The flowchart lab on the phone, worked as a learner would: symbols placed
// by a tap on the palette and a tap on the canvas, statements typed, lines
// drawn with Line from here and a tap on the next symbol (each symbol's tap
// reached through its accessibility action, as a screen reader would); a
// statement in the wrong symbol and a line out of Stop refused; the chart
// run with input; and the mastery check passed and failed through the screen.
import { fireEvent, render, screen } from "@testing-library/react-native";

import { labOf } from "@/features/labs/computer/catalogue";
import { canvasWidth, type Chart, type Kind } from "@/features/labs/computer/flowcharts/flow";
import { symbolLabel } from "@/features/labs/computer/flowcharts/FlowCanvas";
import { FlowchartsLab } from "@/features/labs/computer/flowcharts/FlowchartsLab";
import { checkParts, deciding, looping, type Work } from "@/features/labs/computer/flowcharts/tasks";

// Whole tasks and checks are worked through the screen here: seconds alone, more
// when the suites run on a busy machine, where jest's 5 s timed them out falsely.
jest.setTimeout(60_000);

const mockRecord = jest.fn();
jest.mock("@/features/labs/stores", () => ({ computerProgress: { use: () => ({ progress: {}, record: mockRecord }) } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
beforeEach(() => mockRecord.mockClear());

const SEED = 11;
// The canvas's width before it is laid out (FlowCanvas), so a point of the chart is a point on the screen.
const scale = 330 / canvasWidth;
const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const activate = (label: string) => fireEvent(screen.getByTestId(`sym-${label}`), "accessibilityAction", { nativeEvent: { actionName: "activate" } });

async function place(kind: Kind, x: number, y: number, text: string) {
  await press(`pal-${kind}`);
  await fireEvent.press(screen.getByTestId("flow-canvas"), { nativeEvent: { locationX: x * scale, locationY: y * scale } });
  await fireEvent.changeText(screen.getByTestId("flow-statement"), text);
}
async function line(from: string, to: string, branch?: "Yes" | "No") {
  await activate(from);
  await press(`flow-${branch ? branch.toLowerCase() : "line"}`);
  await activate(to);
}
// A whole chart drawn through the screen; Start and Stop are given.
async function draw(chart: Chart) {
  for (const s of chart.symbols) if (s.text !== "START" && s.text !== "STOP") await place(s.kind, s.x, s.y, s.text);
  const name = (id: string) => symbolLabel(chart.symbols.find((x) => x.id === id)!);
  for (const l of chart.lines) await line(name(l.from), name(l.to), l.branch);
}

it("places symbols by taps, refuses a statement in the wrong symbol and a line out of Stop, and the first move is done", async () => {
  await render(<FlowchartsLab lab={labOf("flowcharts")!} seed={SEED} />);
  await place("terminal", 130, 50, "START");
  await place("process", 130, 150, "STOP");
  expect(screen.getByTestId("flow-statement-error").props.children).toMatch(/^STOP is where a flowchart starts or stops, so it goes in a terminator/);
  await press("flow-delete");
  await place("terminal", 130, 160, "STOP");
  await line("Terminator: STOP", "Terminator: START");
  expect(screen.getByTestId("flow-said").props.children).toBe("Stop is the end of the flowchart: no line leaves it.");
  await line("Terminator: START", "Terminator: STOP");
  expect(screen.getByText("Done: everything is as it was asked for.")).toBeTruthy();
});

it("runs the larger of two with input, the output on the screen and the trace table filled", async () => {
  await render(<FlowchartsLab lab={labOf("flowcharts")!} seed={SEED} />);
  await press("step-5");
  await line("Decision: A > B?", "Input/output: PRINT A", "Yes");
  await line("Decision: A > B?", "Input/output: PRINT B", "No");
  await line("Input/output: PRINT A", "Terminator: STOP");
  await line("Input/output: PRINT B", "Terminator: STOP");
  expect(screen.getByText("Done: everything is as it was asked for.")).toBeTruthy();
  await press("run-step");
  expect(screen.getByTestId("sym-Input/output: INPUT A, B (now)")).toBeTruthy();
  await press("run-all");
  for (const v of ["3", "11"]) {
    await fireEvent.changeText(screen.getByTestId("run-value"), v);
    await press("run-enter");
  }
  // Started with Run, it goes on by itself once the input has its values.
  expect(screen.getByTestId("run-status").props.children).toBe("Reached Stop after 4 steps.");
  expect(screen.getAllByText("11").length).toBeGreaterThan(0);
  expect(screen.getByTestId("trace-row-2")).toBeTruthy();
});

it("the mastery check: two unseen problems drawn and an unseen trace filled, all right, is mastery", async () => {
  await render(<FlowchartsLab lab={labOf("flowcharts")!} seed={SEED} />);
  await press("tab-check");
  await press("check-start");
  for (const part of checkParts(SEED)) {
    expect(screen.queryByLabelText("What is checked")).toBeNull();
    const start = part.start();
    if (start.kind === "build") await draw([...deciding, ...looping].find((b) => b.id === part.id)!.solution);
    else {
      const w = start as Extract<Work, { kind: "trace" }>;
      for (const [r, row] of w.table.rows.entries()) for (const c of row.cells) await fireEvent.changeText(screen.getByTestId(`cell-${r + 1}-${c.col}`), String(c.want));
    }
    await press("task-finished");
    await press("check-next");
  }
  expect(mockRecord).toHaveBeenCalledWith("flowcharts", { kind: "check", passed: true });
  expect(screen.getByText("Mastered: Flowcharts and algorithms")).toBeTruthy();
});

it("the mastery check handed in with nothing done is Not yet, with what each part missed", async () => {
  await render(<FlowchartsLab lab={labOf("flowcharts")!} seed={SEED} />);
  await press("tab-check");
  await press("check-start");
  for (let i = 0; i < 3; i++) { await press("task-finished"); await press("check-next"); }
  expect(mockRecord).toHaveBeenCalledWith("flowcharts", { kind: "check", passed: false });
  expect(screen.getByText("Not yet")).toBeTruthy();
  expect(screen.getByText("0 of 3")).toBeTruthy();
  expect(screen.getAllByText(/The flowchart is complete: one Start, every path reaching Stop/)).toHaveLength(2);
});
