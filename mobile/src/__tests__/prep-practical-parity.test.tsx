// The practical card on the phone, against the website's (web/src/prep/
// PracticalCard.tsx), from the parity check of 2026-11-15: the walk-through
// is a toggle with "Why this works"; every step can be checked while being
// walked through, with the value looked for; the apparatus has its labelled
// pictures; a 0/1 cell is a tap; each part shows its marks; a point is
// tapped on the graph or typed, and checked as the website checks it; a
// chart's values have their unit; a short text step is typed as written.
// And the practicals page opens the builder filled in, not a session.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { Practical } from "@/api/prep";
import { configure } from "@/api/client";
import Page from "@/app/(app)/prep/practicals/[subject]";
import { PracticalCard, toldText } from "@/features/prep/PracticalCard";
import { lookingFor } from "@/features/prep/PracticalParts";
import { marksTag, readTappedPoint, readTypedPoint } from "@/features/prep/practical";
import { startHref, choicesFromParams } from "@/features/prep/startForm";

jest.setTimeout(60_000);

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn() }, useLocalSearchParams: () => ({ subject: "7", name: "Physics", count: "5" }) }));

beforeAll(() => { configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} }); });
beforeEach(() => { mockPush.mockReset(); });

const graph = { x: { label: "$l$", unit: "cm", min: 0, max: 100 }, y: { label: "$T$", unit: "s", min: 0, max: 4 }, choose_axes: false, marks: 3, points_expected: 4, prompt: "Plot $T$ against $l$.", quantities: null };

const task = (): Practical => ({
  aim: "To find g.", asks_precautions: false, auto_marks: 6, hand_marks: 0, theory: "The period grows as the square root of the length.",
  apparatus: [
    { name: "Retort stand" },
    { name: "Pendulum bob", image_key: "practicals/bob.png", image_alt: "A bob on a thread", labels: [{ text: "thread", x: 40, y: 10 }, { text: "bob", x: 50, y: 80 }] },
  ],
  procedure: ["Set it swinging."],
  table: { columns: [{ heading: "$l$", unit: "cm" }, { heading: "Lit", kind: "bit" }], rows: [["20", ""], ["40", ""]], marks: 2 },
  graph,
  steps: [
    { prompt: "Work out the slope.", kind: "number", unit: "s cm⁻¹", marks: 2 },
    { prompt: "Name the gas.", kind: "text", marks: 1 },
    { prompt: "Why time 20 swings?", kind: "text", marks: 0 },
  ],
} as unknown as Practical);

const card = (p: Practical, extra: Partial<Parameters<typeof PracticalCard>[0]> = {}) => (
  <PracticalCard practical={p} stem="A pendulum." label="Practical" locked={false} submitLabel="Check my answer" onAnswer={jest.fn()} {...extra} />
);

describe("the walk-through", () => {
  test("opens on Walk me through it, with Why this works and a check on every step", async () => {
    const onWalk = jest.fn(async () => ({ right: false, checked: true, hint: "Rise over run.", expected: 0.04, unit: "s cm⁻¹" }) as never);
    await render(card(task(), { onWalk }));
    expect(screen.queryByText("Why this works")).toBeNull();
    expect(screen.queryByText("Check this step")).toBeNull();
    await fireEvent.press(screen.getByText("Walk me through it"));
    expect(screen.getByText("Why this works")).toBeTruthy();
    expect(screen.getByText("The period grows as the square root of the length.")).toBeTruthy();
    // The number step and both text steps can be checked, as on the website.
    expect(screen.getAllByText("Check this step")).toHaveLength(3);
    await fireEvent.changeText(screen.getByTestId("practical-step-0"), "0.05");
    await act(async () => { fireEvent.press(screen.getByTestId("practical-check-0")); });
    expect(onWalk).toHaveBeenCalledWith({ part: "step", index: 0, column: 0, value: "0.05" });
    expect(await screen.findByText("Not yet")).toBeTruthy();
    expect(screen.getByText("Rise over run.")).toBeTruthy();
    expect(screen.getByText("Looking for 0.04 s cm⁻¹.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Hide the walk-through"));
    expect(screen.queryByText("Not yet")).toBeNull();
  });

  test("a text step's check says to compare it where danitex has no one answer", async () => {
    const onWalk = jest.fn(async () => ({ right: false, checked: false, teach: "Timing many swings shares out the reaction time." }) as never);
    await render(card(task(), { onWalk }));
    await fireEvent.press(screen.getByText("Walk me through it"));
    await fireEvent.changeText(screen.getByTestId("practical-step-2"), "It is more exact.");
    await act(async () => { fireEvent.press(screen.getByTestId("practical-check-2")); });
    expect(await screen.findByText("Compare it yourself")).toBeTruthy();
    expect(screen.getByText("Timing many swings shares out the reaction time.")).toBeTruthy();
  });

  test("is not offered in a mock", async () => {
    await render(card(task()));
    expect(screen.queryByText("Walk me through it")).toBeNull();
  });

  test("the value looked for, in words", () => {
    expect(lookingFor({ right: false, checked: true, expected_text: "PASS" })).toBe("Looking for PASS.");
    expect(lookingFor({ right: false, checked: true, expected: 9.8, unit: "m s⁻²" })).toBe("Looking for 9.8 m s⁻².");
    expect(lookingFor({ right: false, checked: false, expected: 9.8 })).toBe("");
    expect(toldText({ right: false, checked: true, hint: "Again.", expected: 2 })).toBe("Again. Looking for 2.");
  });
});

describe("the parts as on paper", () => {
  test("each part shows its marks", async () => {
    await render(card(task()));
    expect(screen.getAllByText("[2 marks]")).toHaveLength(2); // the table and the slope
    expect(screen.getByText("[3 marks]")).toBeTruthy(); // the graph
    expect(screen.getByText("[1 mark]")).toBeTruthy(); // the short text step
    expect(marksTag(0)).toBe("");
    expect(marksTag(1.5)).toBe("[1.5 marks]");
  });

  test("the apparatus has its labelled picture, which opens larger", async () => {
    await render(card(task()));
    expect(screen.getByText("Apparatus")).toBeTruthy();
    expect(screen.getByText("Retort stand")).toBeTruthy();
    expect(screen.getAllByTestId("apparatus-picture")).toHaveLength(1);
    expect(screen.getAllByText("Pendulum bob · labelled: thread, bob").length).toBeGreaterThan(0);
    // The tags on the picture are hidden from a screen reader, which reads
    // them in the caption instead.
    expect(screen.getAllByText("thread", { includeHiddenElements: true }).length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByLabelText("A bob on a thread. Open larger"));
    expect(screen.getByLabelText("Close")).toBeTruthy();
  });

  test("a bit cell is chosen with a tap, and goes into the answer", async () => {
    const onAnswer = jest.fn();
    await render(card(task(), { onAnswer }));
    await fireEvent.press(screen.getByTestId("bit-Lit, row 1-1"));
    expect(screen.getByLabelText("Lit, row 1: 1").props.accessibilityState.selected).toBe(true);
    expect(screen.getByLabelText("Lit, row 1: 0").props.accessibilityState.selected).toBe(false);
    await fireEvent.press(screen.getByTestId("practical-submit"));
    await fireEvent.press(screen.getByTestId("practical-submit"));
    expect(JSON.parse(onAnswer.mock.calls[0][0]).table).toEqual([["", "1"], ["", ""]]);
  });

  test("a short text step is one line typed as written; a written one is a box", async () => {
    await render(card(task()));
    const short = screen.getByTestId("practical-step-1");
    expect(short.props.multiline).toBe(false);
    expect(short.props.autoCorrect).toBe(false);
    expect(short.props.autoCapitalize).toBe("none");
    const long = screen.getByTestId("practical-step-2");
    expect(long.props.multiline).toBe(true);
    // The unit is drawn as maths: a power rises.
    expect(screen.getByText("s cm⁻¹", { exact: false })).toBeTruthy();
  });

  test("a bar chart's values have their unit beside them", async () => {
    const bar = { ...task(), table: null, steps: [], graph: { ...graph, kind: "bar", categories: ["Maize", "Rice"], y: { label: "Mass", unit: "kg", min: 0, max: 10 } } } as unknown as Practical;
    await render(card(bar));
    expect(screen.getByText("Bar chart")).toBeTruthy();
    expect(screen.getAllByText("kg")).toHaveLength(2);
    expect(screen.getByLabelText("Maize: Mass")).toBeTruthy();
  });
});

describe("the graph", () => {
  test("a typed point is checked as on the website, and the count follows", async () => {
    await render(card(task()));
    expect(screen.getByText("0 of 4 points plotted")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("practical-point"), "120, 2");
    await fireEvent.press(screen.getByTestId("practical-plot"));
    expect(screen.getByTestId("practical-point-problem").props.children).toBe("That point is off the graph: x runs 0 to 100, y 0 to 4.");
    await fireEvent.changeText(screen.getByTestId("practical-point"), "20, 1.8");
    expect(screen.queryByTestId("practical-point-problem")).toBeNull();
    await fireEvent.press(screen.getByTestId("practical-plot"));
    expect(screen.getByText("1 of 4 points plotted")).toBeTruthy();
    expect(screen.getByTestId("practical-point").props.value).toBe("");
    await fireEvent.changeText(screen.getByTestId("practical-point"), "20 1.8");
    await fireEvent.press(screen.getByTestId("practical-plot"));
    expect(screen.getByTestId("practical-point-problem").props.children).toBe("That point is plotted already.");
  });

  test("a tap on the graph paper plots the point there", async () => {
    await render(card(task()));
    const paper = screen.getByTestId("graph-plot-paper");
    // As laid out: exactly the drawing's own size (320 by 240), so a tap's
    // place is the drawing's own units. The grid starts 48 in and 12 down
    // and is 260 by 188: the middle of it is x 50, y 2.
    await fireEvent(paper, "layout", { nativeEvent: { layout: { width: 320, height: 240, x: 0, y: 0 } } });
    await fireEvent.press(paper, { nativeEvent: { locationX: 48 + 130, locationY: 12 + 94 } });
    expect(screen.getByText("1 of 4 points plotted")).toBeTruthy();
    expect(screen.getByLabelText("Point 50, 2. Remove")).toBeTruthy();
    // Outside the grid (on the axis labels) nothing is plotted.
    await fireEvent.press(paper, { nativeEvent: { locationX: 10, locationY: 230 } });
    expect(screen.getByText("1 of 4 points plotted")).toBeTruthy();
  });

  test("no tap and no box once locked", async () => {
    await render(card(task(), { locked: true }));
    expect(screen.queryByTestId("graph-plot-paper")).toBeNull();
    expect(screen.queryByTestId("practical-point")).toBeNull();
  });

  test("the readings, as the website reads them", () => {
    expect(readTypedPoint("−1, 2", { ...graph, x: { ...graph.x, min: -5 } } as never, [])).toEqual({ ok: true, point: { x: -1, y: 2 } });
    expect(readTypedPoint("1;2", graph as never, [])).toEqual({ ok: true, point: { x: 1, y: 2 } });
    expect(readTypedPoint("1", graph as never, [])).toEqual({ ok: false, message: "Type a number for each of x and y." });
    expect(readTypedPoint("1,5, 2", graph as never, [])).toEqual({ ok: false, message: "Type a number for each of x and y." });
    expect(readTappedPoint({ x: 1, y: 2 }, graph as never, [{ x: 1, y: 2 }])).toEqual({ ok: false, message: "That point is plotted already." });
  });
});

describe("a subject's practicals", () => {
  const topics = [{ topic_id: 11, name: "Pendulums", practicals: 3, names: ["Simple pendulum", "$T^2$ against $l$"] }];
  beforeEach(() => {
    globalThis.fetch = jest.fn(async () => ({ status: 200, ok: true, json: async () => topics, text: async () => JSON.stringify(topics) }) as Response) as typeof fetch;
  });
  const open = async () => {
    const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
    await render(<SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider></SafeAreaProvider>);
    await screen.findByTestId("practicals-all", {}, { timeout: 8000 });
  };

  test("Start a practical opens the builder on practicals alone, as many as the subject has", async () => {
    await open();
    await fireEvent.press(screen.getByTestId("practicals-all"));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/prep/start", params: { subject: "7", kinds: "practical", count: "5" } });
  });

  test("a topic opens the builder with that topic, and its practicals are named as maths", async () => {
    await open();
    expect(screen.getByText("Simple pendulum · T² against l")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("practicals-topic-11"));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/prep/start", params: { subject: "7", topic: "11", kinds: "practical", count: "3" } });
    // Two of the five are under no topic: said, so the counts add up.
    expect(screen.getByTestId("practicals-loose").props.children).toBe("2 not under a topic yet");
  });

  test("the builder reads what the link fills in", () => {
    const href = startHref({ subjectId: 7, topicIds: [11], kinds: "practical", count: 3 });
    const c = choicesFromParams(href.params);
    expect(c).toMatchObject({ subjectId: 7, topicIds: [11], kinds: "practical", count: 3, mode: "practice" });
    expect(startHref({ subjectId: 7, kinds: "practical", count: 500 }).params.count).toBe("200");
  });
});
