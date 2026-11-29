// Watching a real run of a practical on the phone (features/prep/
// RunPlayer.tsx), as the website's PracticalRun: offered only where the
// practical has one; a frame at a time with its picture's readings, its
// caption and every reading listed; Previous and Next; Play moves on by
// each frame's own time and stops at the end; the results last, with the
// learner's own value under each cell she filled in, a different one marked
// but never called wrong; a program's text screen drawn as written.
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { Practical } from "@/api/prep";
import { configure } from "@/api/client";
import { PracticalCard } from "@/features/prep/PracticalCard";
import { RunPlayer, WatchRunButton } from "@/features/prep/RunPlayer";
import { frameMillis } from "../../../web/src/prep/practicalRun";

jest.setTimeout(60_000);
beforeAll(() => { configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} }); });
afterEach(() => { jest.useRealTimers(); });

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = (el: React.ReactElement) => <SafeAreaProvider initialMetrics={metrics}>{el}</SafeAreaProvider>;

const columns = [{ heading: "$l$", unit: "cm" }, { heading: "$t$", unit: "s" }];
const run = (): NonNullable<Practical["run"]> => ({
  intro: "One student's run.",
  frames: [
    { caption: "The bob is pulled aside.", image_key: "runs/one.png", image_alt: "A pendulum", readings: [{ label: "Length", value: "20", unit: "cm", x: 30, y: 40 }] },
    { caption: "Twenty swings are timed.", readings: [{ label: "Time", value: "18.0", unit: "s" }] },
    { caption: "The program prints the total.", screen: { title: "QBASIC", text: "TOTAL         $45" } },
  ],
  table: [["20", "18.0"], ["40", "25.4"]],
} as never);

const player = (mine: string[][] | null = null, onClose = jest.fn()) =>
  wrap(<RunPlayer run={run()} columns={columns} given={[["20", ""], ["40", ""]]} mine={mine} onClose={onClose} />);

test("is offered only for a practical that has a run", async () => {
  await render(wrap(<WatchRunButton run={undefined} columns={columns} given={null} mine={null} />));
  expect(screen.queryByText("Watch a real run")).toBeNull();
  await render(wrap(<WatchRunButton run={{ frames: [] } as never} columns={columns} given={null} mine={null} />));
  expect(screen.queryByText("Watch a real run")).toBeNull();
  await render(wrap(<WatchRunButton run={run()} columns={columns} given={null} mine={null} />));
  await fireEvent.press(screen.getByText("Watch a real run"));
  expect(screen.getByText("A real run")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Close the run"));
  expect(screen.queryByText("A real run")).toBeNull();
});

test("steps through the frames, then the results", async () => {
  const onClose = jest.fn();
  await render(player(null, onClose));
  expect(screen.getByText("One student's run.")).toBeTruthy();
  expect(screen.getByTestId("run-count").props.children).toBe("1 of 3");
  expect(screen.getByText("The bob is pulled aside.")).toBeTruthy();
  // The reading placed on the picture is listed too, for a screen reader
  // and for when the picture cannot be had.
  expect(within(screen.getByLabelText("Readings")).getByText("20 cm")).toBeTruthy();
  expect(screen.getAllByText("20 cm", { includeHiddenElements: true })).toHaveLength(2);
  expect(screen.getByTestId("run-previous").props.accessibilityState.disabled).toBe(true);
  await fireEvent.press(screen.getByTestId("run-next"));
  expect(screen.getByText("Twenty swings are timed.")).toBeTruthy();
  expect(screen.queryByText("One student's run.")).toBeNull();
  await fireEvent.press(screen.getByTestId("run-next"));
  // A program's screen as written, its $ a string's, not maths.
  expect(screen.getByText("TOTAL         $45")).toBeTruthy();
  expect(screen.getByText("See the results")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("run-next"));
  expect(screen.getByTestId("run-count").props.children).toBe("The results");
  expect(screen.getByTestId("run-results")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("run-done"));
  expect(onClose).toHaveBeenCalled();
});

test("Play moves on by each frame's own time and stops at the end", async () => {
  jest.useFakeTimers();
  await render(player());
  await fireEvent.press(screen.getByTestId("run-play"));
  expect(screen.getByText("Pause")).toBeTruthy();
  await act(async () => { jest.advanceTimersByTime(frameMillis(run(), 0) - 10); });
  expect(screen.getByTestId("run-count").props.children).toBe("1 of 3");
  await act(async () => { jest.advanceTimersByTime(20); });
  expect(screen.getByTestId("run-count").props.children).toBe("2 of 3");
  await act(async () => { jest.advanceTimersByTime(30_000); });
  await act(async () => { jest.advanceTimersByTime(30_000); });
  expect(screen.getByTestId("run-count").props.children).toBe("The results");
  // At the end playing stops, and Play cannot start it again there.
  expect(screen.getByText("Play")).toBeTruthy();
  expect(screen.getByTestId("run-play").props.accessibilityState.disabled).toBe(true);
});

test("a tap on Next takes over from playing", async () => {
  jest.useFakeTimers();
  await render(player());
  await fireEvent.press(screen.getByTestId("run-play"));
  await fireEvent.press(screen.getByTestId("run-next"));
  expect(screen.getByText("Play")).toBeTruthy();
  await act(async () => { jest.advanceTimersByTime(60_000); });
  expect(screen.getByTestId("run-count").props.children).toBe("2 of 3");
});

test("the results show the learner's own values, a different one marked", async () => {
  await render(player([["", "18"], ["", "30.0"]]));
  for (let i = 0; i < 3; i++) await fireEvent.press(screen.getByTestId("run-next"));
  expect(screen.getByText("Yours under each cell you filled in.")).toBeTruthy();
  expect(screen.getByLabelText("yours: 18")).toBeTruthy(); // 18 and 18.0 are the same reading
  expect(screen.getByLabelText("yours: 30.0, different")).toBeTruthy();
  expect(screen.getByText("25.4")).toBeTruthy();
});

test("the practical card offers it, with the table so far", async () => {
  const p = {
    aim: "To find g.", asks_precautions: false, auto_marks: 2, hand_marks: 0, apparatus: [], procedure: [], steps: [], graph: null,
    table: { columns, rows: [["20", ""], ["40", ""]], marks: 2 }, run: run(),
  } as unknown as Practical;
  await render(wrap(<PracticalCard practical={p} stem="A pendulum." label="Practical" locked={false} submitLabel="Check" onAnswer={jest.fn()} />));
  await fireEvent.changeText(screen.getByLabelText("t, row 1"), "19");
  await fireEvent.press(screen.getByTestId("practical-run"));
  for (let i = 0; i < 3; i++) await fireEvent.press(screen.getByTestId("run-next"));
  expect(screen.getByLabelText("yours: 19, different")).toBeTruthy();
});
