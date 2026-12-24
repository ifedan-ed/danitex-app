// The Prep app's faults from the cloud iPhone test of 2026-11-21
// (danitex-shots/cloud-qa/prep-ios): wide display maths cut off, inline
// fractions off the line's baseline, larger text jumping the reader back,
// Learn's search taking the keyboard back on return, the picture viewer
// that would not zoom and let the question show through, the mock's
// "saved on this phone" line over its buttons, the graph's window and
// point label, the bench's number pad, the files lab's rename box and
// sidebar, and the status bar in dark.
import { useState } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { DisplayFormula, displayFit, FIT_LEAST, Formula } from "@/components/Formula";
import { KeyboardDone, doneBar, KEYBOARD_DONE } from "@/components/KeyboardDone";
import { MathText } from "@/components/MathText";
import { labelPlace, needsFit, shownShare } from "@/features/calc/autoFit";
import { GraphView } from "@/features/calc/GraphView";
import { homeView, plotAll, view0, type GraphState } from "@/features/calc/logic";
import { placeAt, yOfPlace } from "@/features/learn/lessons";
import { ReadingView, tableColumns, tableFits } from "@/features/learn/ReadingView";
import { clampZoom, doubleTapZoom, MAX_ZOOM, pinchZoom, ZoomView } from "@/features/learn/ZoomView";
import { nameSelection } from "@/features/labs/computer/files/FileManager";
import { drawTex, EX_PER_EM } from "@/lib/math/tex";
import { SchemeProvider } from "@/lib/theme";
import { NavTheme } from "@/app/_layout";
import { Badge, Row } from "@/components/ui";
import { isLargeText } from "@/lib/largeText";
import { optionMaths } from "@/lib/math/option";

jest.mock("@/components/mathfield/MathField", () => ({ MathField: () => null }));
const mockSetStyle = jest.fn();
jest.mock("expo-status-bar", () => {
  const StatusBar = () => null;
  StatusBar.setStyle = (...a: unknown[]) => mockSetStyle(...a);
  return { StatusBar };
});
jest.mock("expo-router", () => {
  const Stack = () => null;
  Stack.Screen = function Screen() { return null; };
  return {
    DarkTheme: { colors: {} }, DefaultTheme: { colors: {} }, ThemeProvider: ({ children }: { children: unknown }) => children,
    router: { push: jest.fn() }, SplashScreen: { preventAutoHideAsync: () => Promise.resolve(), hide: () => {} }, Stack,
  };
});
jest.setTimeout(30_000);

const flat = (el: { props: { style?: unknown } }): ViewStyle => (StyleSheet.flatten(el.props.style as never) ?? {}) as ViewStyle;
// Every host element under `root` that `pick` accepts (testing-library 14's
// elements have no findAll of their own).
type El = { type: unknown; props: Record<string, unknown> & { style?: unknown }; children: (El | string)[]; parent: El | null };
function every(root: El, pick: (e: El) => boolean): El[] {
  const out: El[] = [];
  const walk = (e: El) => {
    if (pick(e)) out.push(e);
    for (const c of e.children ?? []) if (typeof c !== "string") walk(c);
  };
  walk(root);
  return out;
}

// The test renderer's window says a text size of 2; these are at the phone's ordinary 1.
function ordinaryText() {
  let dims: jest.SpyInstance;
  beforeEach(() => {
    dims = jest.spyOn(jest.requireActual("react-native/Libraries/Utilities/useWindowDimensions"), "default")
      .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
  });
  afterEach(() => dims.mockRestore());
}

describe("display maths a little too wide", () => {
  ordinaryText();
  // The logarithms lesson's bar-notation line: 380 points in a 370 row.
  const bar = "\\log 0.0362 = \\bar{2}.5587, \\qquad\\text{meaning}\\quad -2 + 0.5587";
  const natural = drawTex(bar, true).width * 17 * EX_PER_EM;

  it("is drawn smaller to fit; much wider still scrolls at full size", () => {
    expect(natural).toBeGreaterThan(370);
    expect(displayFit(natural, 370)).toBeCloseTo(370 / natural);
    expect(displayFit(300, 370)).toBe(1);
    expect(displayFit(1000, 370)).toBe(1);
    expect(displayFit(370 / FIT_LEAST, 370)).toBeCloseTo(FIT_LEAST);
    expect(displayFit(500, 0)).toBe(1);
  });

  it("fits its row once the row is measured", async () => {
    await render(<DisplayFormula tex={bar} size={17} colour="#111" />);
    const row = screen.getByTestId("display-maths");
    await fireEvent(row, "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 370, height: 40 } } });
    const box = every(screen.getByTestId("formula") as unknown as El, (n) => typeof flat(n).width === "number")[0]!;
    expect(flat(box).width).toBeLessThan(369.5);
    expect(flat(box).width).toBeGreaterThan(360);
  });
});

describe("inline maths on the words' baseline", () => {
  ordinaryText();
  it("a formula's box ends at its baseline, what hangs below as padding", async () => {
    await render(<Formula tex="\dfrac{\log M}{\log N}" size={17} colour="#111" />);
    const d = drawTex("\\dfrac{\\log M}{\\log N}", false);
    const ex = 17 * EX_PER_EM;
    const box = screen.getByTestId("formula");
    expect(flat(box).paddingBottom).toBeCloseTo(-d.valign * ex);
    // Its one in-flow child is the part above the baseline.
    const above = box.children[0] as unknown as { props: { style: unknown } };
    expect(flat(above).height).toBeCloseTo((d.height + d.valign) * ex);
  });

  it("a line of words and a fraction is aligned on the baseline, its full stop kept with it", async () => {
    await render(<MathText text={"And $\\dfrac{\\log M}{\\log N}$. is not"} />);
    const root = screen.root as unknown as El;
    const rows = every(root, (n) => flat(n).flexWrap === "wrap");
    expect(rows.length).toBeGreaterThan(0);
    expect(flat(rows[0]!).alignItems).toBe("baseline");
    // The formula and its full stop: one unit, also on the baseline.
    const units = (rows[0]!.children as El[]).filter((n) => typeof n !== "string" && flat(n).flexDirection === "row");
    expect(units.length).toBeGreaterThan(0);
    for (const u of units) expect(flat(u).alignItems).toBe("baseline");
  });
});

describe("the reader's place across a change of text size", () => {
  it("is kept as a section and a share of it", () => {
    // Headings at 0, 1000 and 2600 in a reading 4000 tall; the reader at 1400.
    const place = placeAt(1400, [0, 1000, 2600], 4000);
    expect(place).toEqual({ k: 1, share: 0.25 });
    // At a larger size everything is further down: the same place, not 1400.
    expect(yOfPlace(place, [0, 1300, 3400], 5200)).toBeCloseTo(1300 + 0.25 * 2100);
    // Before the first heading, and past the last.
    expect(placeAt(50, [100, 300], 600)).toEqual({ k: -1, share: 0.5 });
    expect(yOfPlace({ k: 1, share: 0.5 }, [100, 300], 700)).toBeCloseTo(500);
  });
});

describe("the picture viewer", () => {
  const room = { width: 400, height: 600 };
  it("pinches about the fingers, from its own size up to the most", () => {
    const z = pinchZoom({ scale: 1, x: 0, y: 0 }, 100, 200, { x: 50, y: 20 }, { x: 50, y: 20 }, room);
    expect(z.scale).toBe(2);
    // The point that was under the fingers is still under them.
    expect((50 - z.x) / z.scale).toBeCloseTo(50);
    expect((20 - z.y) / z.scale).toBeCloseTo(20);
    expect(pinchZoom({ scale: 1, x: 0, y: 0 }, 100, 50, { x: 0, y: 0 }, { x: 0, y: 0 }, room).scale).toBe(1);
    expect(pinchZoom({ scale: 4, x: 0, y: 0 }, 100, 900, { x: 0, y: 0 }, { x: 0, y: 0 }, room).scale).toBe(MAX_ZOOM);
  });

  it("keeps an enlarged picture over the room, and a double tap goes in and out", () => {
    expect(clampZoom({ scale: 2, x: 999, y: -999 }, room)).toEqual({ scale: 2, x: 200, y: -300 });
    expect(clampZoom({ scale: 1, x: 40, y: 0 }, room)).toEqual({ scale: 1, x: 0, y: 0 });
    const inn = doubleTapZoom({ scale: 1, x: 0, y: 0 }, { x: 40, y: -20 }, room);
    expect(inn.scale).toBe(2.5);
    expect(inn.x).toBeCloseTo(-60);
    expect(doubleTapZoom(inn, { x: 0, y: 0 }, room)).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it("is solid black behind the picture", async () => {
    const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
    await render(<SafeAreaProvider initialMetrics={metrics}><ZoomView zoom={{ uri: "https://example.test/a.png", alt: "A graph" }} onClose={() => {}} /></SafeAreaProvider>);
    const dark = every(screen.getByTestId("zoom-view") as unknown as El, (n) => flat(n).backgroundColor === "#000");
    expect(dark.length).toBeGreaterThan(0);
    // The picture is drawn through the zoom's transform.
    expect(flat(screen.getByTestId("zoom-picture")).transform).toBeDefined();
  });
});

describe("the graph's window and its point label", () => {
  const size = { w: 360, h: 186 };
  const home = homeView(size);
  const plots = (text: string) => plotAll([{ id: 1, text, colour: 0, hidden: false }], "rad");

  it("calls a line hardly in the window not shown, and sin x or 2x + 1 shown", () => {
    expect(needsFit(plots("y = x + 5^2 + 2x"), home, size)).toBe(true);
    expect(needsFit(plots("y = sin(x)"), home, size)).toBe(false);
    expect(needsFit(plots("y = 2x + 1"), home, size)).toBe(false);
    expect(shownShare({ kind: "value", value: 3 }, home, size)).toBeNull();
  });

  it("puts the label beside its point, and takes it away when the point leaves", () => {
    const at = labelPlace(home, size, 0, 0, 60)!;
    expect(at.left).toBeGreaterThan(180);
    expect(at.top).toBeLessThan(93);
    // Near the right edge, it goes to the left of the point.
    const right = labelPlace(home, size, 9, 0, 60)!;
    expect(right.left + 60).toBeLessThan(size.w * (19 / 20));
    expect(labelPlace(home, size, 0, 25, 60)).toBeNull();
  });

  const seen: { g: GraphState | null; set: ((g: GraphState) => void) | null } = { g: null, set: null };
  function Host({ start }: { start: GraphState }) {
    const [g, setG] = useState(start);
    seen.set = setG;
    return <View><GraphView state={g} onState={(next) => { seen.g = next; setG(next); }} /></View>;
  }
  const typed = (text: string, view = view0): GraphState => ({ lines: [{ id: 1, text, colour: 0, hidden: false }], view, nextId: 2, angle: "rad" });
  const layOut = async () => {
    await act(async () => { fireEvent(screen.getByTestId("graph"), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: size.w, height: size.h } } }); });
  };

  it("fits the window to a new line it hardly shows", async () => {
    jest.useFakeTimers();
    try {
      seen.g = null;
      await render(<Host start={typed("")} />);
      await layOut();
      await act(async () => { seen.set!(typed("y = x + 5^2 + 2x")); });
      await act(async () => { jest.advanceTimersByTime(700); });
      expect(seen.g).not.toBeNull();
      expect(seen.g!.view).not.toBe(view0);
      // The line's value at 0, 25, now in the window.
      expect(labelPlace(seen.g!.view, size, 0, 25, 60)).not.toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it("leaves a view the learner zoomed alone", async () => {
    jest.useFakeTimers();
    try {
      seen.g = null;
      await render(<Host start={typed("")} />);
      await layOut();
      await fireEvent.press(screen.getByLabelText("Zoom in"));
      const zoomed = seen.g!.view;
      await act(async () => { seen.set!({ ...typed("y = x + 5^2 + 2x"), view: zoomed }); });
      await act(async () => { jest.advanceTimersByTime(700); });
      expect(seen.g!.view).toBe(zoomed);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("number boxes on a bench", () => {
  it("have a Done bar over the iPhone's number pad", async () => {
    expect(doneBar).toBe(KEYBOARD_DONE);
    await render(<KeyboardDone />);
    expect(every(screen.root as unknown as El, (n) => n.props.nativeID === KEYBOARD_DONE).length).toBeGreaterThan(0);
    expect(screen.getByTestId("keyboard-done")).toBeTruthy();
  });
});

describe("the files lab", () => {
  it("selects a new folder's whole name, and a file's up to its extension", () => {
    expect(nameSelection("New folder", true)).toEqual({ start: 0, end: 10 });
    expect(nameSelection("Biology.docx", false)).toEqual({ start: 0, end: 7 });
    expect(nameSelection("v1.2 notes", true)).toEqual({ start: 0, end: 10 });
    expect(nameSelection(".profile", false)).toEqual({ start: 0, end: 8 });
  });
});

describe("the status bar", () => {
  it("is set outright each time the scheme changes", async () => {
    mockSetStyle.mockClear();
    const view = await render(<SchemeProvider scheme="light"><NavTheme><View /></NavTheme></SchemeProvider>);
    expect(mockSetStyle).toHaveBeenLastCalledWith("dark", true);
    await view.rerender(<SchemeProvider scheme="dark"><NavTheme><View /></NavTheme></SchemeProvider>);
    expect(mockSetStyle).toHaveBeenLastCalledWith("light", true);
  });
});

describe("a lesson's tables", () => {
  // The logarithms lesson's table: "Characteristic" was cut to
  // "Characteristi" at 390 points (web build, 2026-11-21).
  const head = ["Number", "Standard form", "Characteristic"];
  const rows = [["3620", "$3.62 \\times 10^3$", "3"], ["0.00362", "$3.62 \\times 10^{-3}$", "$\\bar{3}$"]];

  it("give each column the room its longest word needs", () => {
    const w = tableColumns(head, rows, 15);
    // 14 letters of "Characteristic" at 15 points, and the padding.
    expect(w[2]!.need).toBeGreaterThanOrEqual(Math.ceil(14 * 15 * 0.62) + 24);
    expect(w[0]!.need).toBeGreaterThanOrEqual(72);
    for (const c of w) expect(c.wide).toBeGreaterThanOrEqual(c.need);
    // Side by side on a 390-point phone (358 for the reading); not on a narrow one.
    expect(tableFits(w, 356)).toBe(true);
    expect(tableFits(w, 300)).toBe(false);
    // A word longer than the most a column takes still fits whole.
    const long = tableColumns(["Electronegativityelectronegativity"], [], 15);
    expect(long[0]!.wide).toBe(long[0]!.need);
    // A hyphenated word needs only its longer half.
    expect(tableColumns(["Chisel-shaped"], [], 15)[0]!.need).toBe(Math.max(72, Math.ceil(7 * 15 * 0.62) + 24));
  });

  it("sit side by side when they fit, words whole", async () => {
    await render(<ReadingView body={`| ${head.join(" | ")} |\n|---|---|---|\n| ${rows[0]!.join(" | ")} |`} />);
    const table = screen.getByTestId("lesson-table");
    expect(table.props.horizontal).toBeUndefined();
  });

  it("scroll sideways when wider than the phone, with the cue showing until the end", async () => {
    // Wider than the test's window (750 points) by its words alone.
    const many = ["Number", "Standard form", "Characteristic", "Mantissa", "Logarithm", "Antilogarithm", "Approximation", "Characteristic"];
    await render(<ReadingView body={`| ${many.join(" | ")} |\n|${many.map(() => "---").join("|")}|\n| ${many.map(() => "1").join(" | ")} |`} />);
    const table = screen.getByTestId("lesson-table");
    expect(table.props.horizontal).toBe(true);
    await fireEvent(table, "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 120 } } });
    await fireEvent(table, "contentSizeChange", 420, 120);
    const wide = screen.getByTestId("lesson-table-wide");
    expect(wide.props.showsHorizontalScrollIndicator).toBe(true);
    expect(screen.getByTestId("scrolls-more")).toBeTruthy();
    await fireEvent.scroll(wide, { nativeEvent: { contentOffset: { x: 120, y: 0 }, contentSize: { width: 420, height: 120 }, layoutMeasurement: { width: 300, height: 120 } } });
    expect(screen.queryByTestId("scrolls-more")).toBeNull();
  });
});

// From the Android cloud test of 2026-11-21 (cloud-qa/prep-android).
describe("Android: tables with fractions, fraction options, large text", () => {
  it("gives a column with a fraction the fraction's own width", () => {
    const frac = "$\\dfrac{\\text{number of individuals in all quadrats}}{\\text{area of all quadrats}}$";
    const [w] = tableColumns(["Measure"], [[frac]], 15);
    const drawn = drawTex("\\dfrac{\\text{number of individuals in all quadrats}}{\\text{area of all quadrats}}", false).width * 15 * EX_PER_EM;
    expect(w!.need).toBeGreaterThanOrEqual(Math.ceil(drawn) + 24);
    expect(tableFits(tableColumns(["Measure", "Meaning"], [[frac, "Number per square metre"]], 15), 343)).toBe(false);
  });

  it("sets an option that is only a fraction in display style", () => {
    expect(optionMaths("$\\frac{8}{17}$")).toBe("$\\displaystyle \\frac{8}{17}$");
    expect(optionMaths(" $\\frac{15}{17}$ ")).toBe("$\\displaystyle \\frac{15}{17}$");
    expect(optionMaths("$x^2$")).toBe("$x^2$");
    expect(optionMaths("about $\\frac{1}{2}$")).toBe("about $\\frac{1}{2}$");
    expect(optionMaths("$\\dfrac{1}{2}$")).toBe("$\\dfrac{1}{2}$");
  });

  it.each([[320, 4], [390, 2]])("gives a lesson with a video count room for its title at %i points", async (width, lines) => {
    const dims = jest.spyOn(jest.requireActual("react-native/Libraries/Utilities/useWindowDimensions"), "default")
      .mockReturnValue({ width, height: 844, scale: 2, fontScale: 1 });
    try {
      const title = "Rates of Reaction: collisions that count";
      await render(<Row icon="doc" title={title} sub="Chemistry" right={<Badge tone="info" label="2 videos" />} onPress={() => {}} />);
      expect(screen.getByText(title).props.numberOfLines).toBe(lines);
      expect(screen.getByText("2 videos")).toBeTruthy();
    } finally { dims.mockRestore(); }
  });

  describe("at the phone's largest text", () => {
    let dims: jest.SpyInstance;
    beforeEach(() => {
      dims = jest.spyOn(jest.requireActual("react-native/Libraries/Utilities/useWindowDimensions"), "default")
        .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 2 });
    });
    afterEach(() => dims.mockRestore());

    it("grows the maths with the words", async () => {
      expect(isLargeText(2)).toBe(true);
      expect(isLargeText(1.15)).toBe(false);
      await render(<Formula tex="\cos\theta" size={17} colour="#111" />);
      const d = drawTex("\\cos\\theta", false);
      const box = screen.getByTestId("formula").children[0] as unknown as { props: { style: unknown } };
      expect(flat(box).width).toBeCloseTo(d.width * 17 * 2 * EX_PER_EM);
    });

    it("puts a row's badge under its words, which keep the row's width", async () => {
      await render(<Row title="How scientists work" sub="How biologists ask and answer" right={<Badge tone="info" label="Video" />} onPress={() => {}} testID="row" />);
      const words = screen.getByText("How scientists work");
      expect(words.props.numberOfLines).toBe(4);
      // The badge is inside the words' column, not beside it.
      let e: El | null = screen.getByText("Video") as unknown as El;
      let inColumn = false;
      while (e) { if (every(e, (n) => (n as unknown as { props: { children?: unknown } }).props.children === "How scientists work").length && e !== (screen.getByTestId("row") as unknown as El)) { inColumn = true; break; } e = e.parent; }
      expect(inColumn).toBe(true);
    });
  });
});
