// The maths field (components/mathfield) and the calculator's use of it:
// the messages between the app and the MathLive page, the page the app
// carries, the maths keys, and a graph line typed through them. The web
// view is the plain stand-in of jest.setup.js: what the app injects is
// read back from it, and what the page would say is handed to its
// onMessage, as the phone's web view would.
import { useState } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { FieldBridge, readFromPage, scriptFor, type FieldCommand, type ToPage } from "@/components/mathfield/bridge";
import { MATHLIVE_VERSION } from "@/components/mathfield/bundle";
import type { MathFieldHandle } from "@/components/mathfield/MathField";
import { mathPage } from "@/components/mathfield/page";
import { CalcSheet } from "@/features/calc/CalcSheet";
import { palettes } from "@/lib/theme";
import { calcState0, fieldShortcuts, fromLatex, parsePlot, type CalcState } from "@/features/calc/logic";
import { mathPages, press } from "@/features/calc/mathKeys";

const { injected } = jest.requireMock("react-native-webview") as { injected: jest.Mock };
const said = (m: object) => JSON.stringify(m);
// What the app sent the page, as messages, from the scripts it injected.
const sent = (): ToPage[] => injected.mock.calls.map(([s]: [string]) =>
  JSON.parse(/^window\.danitexMath\((.*)\);true;$/.exec(s)![1]!.replace(/\\u003c/g, "<")) as ToPage);

describe("the messages", () => {
  it("reads only what has the page's shape", () => {
    expect(readFromPage('{"t":"input","latex":"x^2"}')).toEqual({ t: "input", latex: "x^2" });
    expect(readFromPage('{"t":"height","h":41.2}')).toEqual({ t: "height", h: 42 });
    expect(readFromPage('{"t":"shown"}')).toEqual({ t: "shown" });
    for (const bad of ["not json", "null", '{"t":"input"}', '{"t":"height","h":-3}', '{"t":"height","h":"9"}', '{"t":"run","code":"x"}']) {
      expect(readFromPage(bad)).toBeNull();
    }
  });

  it("writes a script no LaTeX can break out of, and only the field's commands", () => {
    const s = scriptFor({ t: "set", latex: "x</script><b>" });
    expect(s).not.toContain("<");
    expect(s.endsWith(";true;")).toBe(true);
    expect(sentOf(s)).toEqual({ t: "set", latex: "x</script><b>" });
    expect(() => scriptFor({ t: "command", name: "selectAll" as FieldCommand })).toThrow();
  });
});

const sentOf = (s: string) => JSON.parse(/^window\.danitexMath\((.*)\);true;$/.exec(s)![1]!.replace(/\\u003c/g, "<"));

describe("the bridge", () => {
  const make = () => {
    const out: ToPage[] = [];
    const on = { shown: jest.fn(), input: jest.fn(), focus: jest.fn(), blur: jest.fn(), enter: jest.fn(), height: jest.fn() };
    return { out, on, b: new FieldBridge((m) => out.push(m), on) };
  };

  it("holds messages until the page is ready, then asks it to show", () => {
    const { out, on, b } = make();
    b.show("y=x");
    b.label("Line 1", "y=x^2", false);
    expect(out).toEqual([]);
    b.heard(said({ t: "ready" }));
    expect(out).toEqual([{ t: "set", latex: "y=x" }, { t: "attrs", label: "Line 1", placeholder: "y=x^2", dim: false }, { t: "show" }]);
    expect(on.shown).not.toHaveBeenCalled();
    b.heard(said({ t: "shown" }));
    expect(on.shown).toHaveBeenCalledTimes(1);
  });

  it("never sends back what was typed, only a change from outside", () => {
    const { out, on, b } = make();
    b.heard(said({ t: "ready" }));
    out.length = 0;
    b.heard(said({ t: "input", latex: "y=x^2" }));
    expect(on.input).toHaveBeenCalledWith("y=x^2");
    b.show("y=x^2");
    expect(out).toEqual([]);
    b.show("y=x^2+1");
    expect(out).toEqual([{ t: "set", latex: "y=x^2+1" }]);
    b.label("Line 1", "", false);
    b.label("Line 1", "", false);
    expect(out).toHaveLength(2);
  });

  it("passes on focus, blur, a new line and the height", () => {
    const { on, b } = make();
    for (const t of ["focus", "blur", "enter"]) b.heard(said({ t }));
    b.heard(said({ t: "height", h: 45 }));
    expect([on.focus, on.blur, on.enter].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
    expect(on.height).toHaveBeenCalledWith(45);
  });

  it("sends everything again to a page made again", () => {
    const { out, b } = make();
    b.heard(said({ t: "ready" }));
    b.show("x");
    b.label("Line 1", "", false);
    b.reset();
    out.length = 0;
    b.show("x");
    b.label("Line 1", "", false);
    expect(out).toEqual([]);
    b.heard(said({ t: "ready" }));
    expect(out.map((m) => m.t)).toEqual(["set", "attrs", "show"]);
  });
});

describe("the page the app carries", () => {
  const theme = { text: "#16201b", muted: "#4f5c55", placeholder: "#626e67", primary: "#1f6b4f", selection: "#e9f2ee", fontSize: 16, scheme: "light" as const };
  const html = mathPage(theme, { shortcuts: fieldShortcuts });

  it("is the website's MathLive", () => {
    const web = JSON.parse(readFileSync(resolve(__dirname, "../../../web/package.json"), "utf8")) as { dependencies: Record<string, string> };
    expect(MATHLIVE_VERSION).toBe(web.dependencies.mathlive);
  });

  it("fetches nothing: no outside script, style or font", () => {
    expect(html).not.toMatch(/<script[^>]+src=/i);
    expect(html).not.toMatch(/<link/i);
    // In the style (MathLive's own code names font files, but is told to
    // load none: fontsDirectory is null in page.ts).
    const style = /<style>([\s\S]*?)<\/style>/.exec(html)![1]!;
    expect(style).not.toMatch(/url\((?!data:)/);
    expect(html).toContain("fontsDirectory = null");
    expect(html.match(/@font-face/g)).toHaveLength(9);
  });

  it("is transparent, in the app's colours and size, and lets no bad value into its style", () => {
    expect(html).toContain("background:transparent");
    expect(html).toContain("color:#16201b");
    expect(html).toContain("--caret-color:#1f6b4f");
    // The empty field's example in the placeholder colour, a hint and not a line.
    expect(html).toContain("--placeholder-color:#626e67");
    expect(html).toContain("--placeholder-opacity:0.55");
    expect(html).toContain("font-size:16px");
    expect(html).toContain("color-scheme:light");
    const odd = mathPage({ ...theme, text: "red;}body{display:none" }, { shortcuts: {} });
    expect(odd).not.toContain("body{display:none");
  });

  it("is the same text for the same look, so fields share it", () => {
    expect(mathPage(theme, { shortcuts: fieldShortcuts })).toBe(html);
  });
});

describe("the maths keys", () => {
  it("name a letter as a letter, apart from any maths on screen", () => {
    const named = (k: string) => mathPages.flatMap((p) => p.keys).find((m) => m.key === k)!.name;
    expect([named("x"), named("y"), named("m"), named("7")]).toEqual(["Letter x", "Letter y", "Letter m", "7"]);
  });

  it("fill every row of every page, each key once", () => {
    for (const p of mathPages) {
      expect(p.keys.length % p.columns).toBe(0);
      expect(new Set(p.keys.map((k) => k.key)).size).toBe(p.keys.length);
    }
  });

  it("type, insert, move and delete in the field, and leave a new line to the graph", () => {
    const field: MathFieldHandle = { type: jest.fn(), insert: jest.fn(), command: jest.fn(), focus: jest.fn(), blur: jest.fn() };
    const enter = jest.fn();
    const key = (k: string) => mathPages[0]!.keys.find((m) => m.key === k)!;
    for (const k of ["x", "frac", "back", "left", "enter"]) press(field, key(k), enter);
    expect(field.type).toHaveBeenCalledWith("x");
    expect(field.insert).toHaveBeenCalledWith("\\frac{#@}{#?}");
    expect(field.command).toHaveBeenNthCalledWith(1, "deleteBackward");
    expect(field.command).toHaveBeenNthCalledWith(2, "moveToPreviousChar");
    expect(enter).toHaveBeenCalledTimes(1);
  });

  it("write only what the graph can read", () => {
    // Each template filled as MathLive fills it (#@ what is before the
    // caret, #? and #0 what is typed into its box), in a line of x; the
    // relations between two sides, and a subscript as a name of its own.
    const between = new Set(["<", ">", "\\le", "\\ge", "\\sim", ",", ":", "#@_{#?}"]);
    for (const p of mathPages) {
      for (const k of p.keys) {
        if (!("insert" in k.act) || between.has(k.act.insert)) continue;
        const t = k.act.insert;
        // A template stands alone; anything else (×, π, sin, n!) between a
        // 2 and an x. (θ, on the website's keys too, is a name the graph
        // keeps for itself and refuses in a line, as the website does.)
        if (t === "\\theta") continue;
        const line = t.includes("#") ? `y=${t.replace(/#@/g, "x").replace(/#[?0]/g, "2")}` : `y=2${t} x`;
        expect([k.key, parsePlot(fromLatex(line)).kind]).not.toEqual([k.key, "error"]);
      }
    }
    for (const rel of ["y<x", "y>x", "y\\le x^2", "y\\ge x"]) expect(parsePlot(fromLatex(rel)).kind).not.toBe("error");
    const sub = parsePlot(fromLatex("y=m_{1}x"));
    expect(sub.kind === "error" ? sub.missing : []).toEqual(["m_1"]);
  });
});

// The calculator, as a player holds it: its state outside the sheet.
function Calc({ start }: { start: CalcState }) {
  const [state, setState] = useState(start);
  return <CalcSheet open onClose={() => {}} modes={["graphing", "scientific"]} state={state} onState={setState} />;
}

describe("a graph line typed as maths", () => {
  beforeEach(() => injected.mockClear());
  const lineView = (i: number) => within(screen.getByTestId(`graph-line-${i}`)).getByTestId("web-view");
  const page = async (i: number, m: object) => { await fireEvent(lineView(i), "message", { nativeEvent: { data: JSON.stringify(m) } }); };

  it("shows natively until the page has drawn, then the page; reads what is typed into the graph", async () => {
    await render(<Calc start={calcState0(["graphing", "scientific"])} />);
    // Before the page is ready, nothing is sent and the web view is not seen.
    expect(injected).not.toHaveBeenCalled();
    expect(StyleSheet.flatten(lineView(0).props.style)).toEqual(expect.objectContaining({ opacity: 0 }));
    await page(0, { t: "ready" });
    expect(sent().map((m) => m.t)).toEqual(["set", "attrs", "show"]);
    expect(sent()[1]).toEqual({ t: "attrs", label: "Line 1", placeholder: "\\text{e.g. }y=x^2", dim: false });
    await page(0, { t: "shown" });
    expect(StyleSheet.flatten(lineView(0).props.style)).toEqual(expect.objectContaining({ opacity: 1 }));
    // A parabola, typed: the graph reads it (no error under the line), and
    // what was typed is not sent back to the field.
    injected.mockClear();
    await page(0, { t: "input", latex: "y=x^2-4" });
    expect(StyleSheet.flatten(screen.getByTestId("graph-line-0").props.style).borderColor).not.toBe(palettes.light.danger);
    expect(injected).not.toHaveBeenCalled();
    // Something the graph cannot read marks the box.
    await page(0, { t: "input", latex: "y=\\alpha" });
    expect(StyleSheet.flatten(screen.getByTestId("graph-line-0").props.style).borderColor).toBe(palettes.light.danger);
    // The field grows for a fraction, and the box with it.
    await page(0, { t: "height", h: 44 });
    expect(StyleSheet.flatten(lineView(0).props.style)).toEqual(expect.objectContaining({ height: 44 }));
  }, 20000);

  it("brings up the maths keys while a line has the focus, types with them, adds a line, and puts them away", async () => {
    jest.useFakeTimers();
    try {
      await render(<Calc start={calcState0(["graphing", "scientific"])} />);
      await page(0, { t: "ready" });
      expect(screen.queryByTestId("math-keys")).toBeNull();
      await page(0, { t: "focus" });
      expect(screen.getByTestId("math-keys")).toBeTruthy();
      injected.mockClear();
      await fireEvent.press(screen.getByTestId("mathkey-x"));
      await fireEvent.press(screen.getByTestId("mathkey-sq"));
      await fireEvent.press(screen.getByTestId("mathkey-back"));
      expect(sent()).toEqual([{ t: "type", text: "x" }, { t: "insert", latex: "#@^{2}" }, { t: "command", name: "deleteBackward" }]);
      // The letters page, then back.
      await fireEvent.press(screen.getByText("abc"));
      expect(screen.getByTestId("mathkey-m")).toBeTruthy();
      // A blur for an instant (between a key's touch and its press) keeps them.
      await page(0, { t: "blur" });
      await page(0, { t: "focus" });
      await act(async () => { jest.advanceTimersByTime(500); });
      expect(screen.getByTestId("math-keys")).toBeTruthy();
      // The new-line key adds a line under this one, which takes the focus.
      await page(0, { t: "input", latex: "y=x" });
      await fireEvent.press(screen.getByTestId("mathkey-enter"));
      expect(screen.getByTestId("graph-line-1")).toBeTruthy();
      await page(1, { t: "ready" });
      expect(sent().filter((m) => m.t === "focus")).toHaveLength(1);
      // The first line kept what was typed.
      expect(screen.queryByText("add slider:")).toBeNull();
      // Hidden: the field is told to let go, and the keys go.
      injected.mockClear();
      await fireEvent.press(screen.getByTestId("math-keys-hide"));
      expect(sent()).toContainEqual({ t: "blur" });
      expect(screen.queryByTestId("math-keys")).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  }, 20000);

  it("puts the keys away with the graph, and leaves the scientific keys and Deg/Rad as they were", async () => {
    jest.useFakeTimers();
    try {
      await render(<Calc start={calcState0(["graphing", "scientific"])} />);
      await page(0, { t: "ready" });
      await page(0, { t: "focus" });
      expect(screen.getByTestId("math-keys")).toBeTruthy();
      await fireEvent.press(screen.getByText("Scientific"));
      await act(async () => { jest.advanceTimersByTime(500); });
      expect(screen.queryByTestId("math-keys")).toBeNull();
      await fireEvent.press(screen.getByText("Rad"));
      for (const k of ["sin", "pi", "/", "2", ")", "="]) await fireEvent.press(screen.getByTestId(`calc-${k}`));
      expect(screen.getByTestId("calc-display").props.children).toBe("1");
    } finally {
      jest.useRealTimers();
    }
  }, 20000);

  it("has the graph's own Deg/Rad, radians to start, which a line's value follows", async () => {
    const start = calcState0(["graphing", "scientific"]);
    const g = start.graph;
    await render(<Calc start={{ ...start, graph: { ...g, lines: [{ ...g.lines[0]!, text: "sin(30)" }] } }} />);
    expect(g.angle).toBe("rad");
    expect(screen.getByTestId("graph-value-0")).toHaveTextContent("= −0.9880316241");
    await fireEvent.press(screen.getByText("Deg"));
    expect(screen.getByTestId("graph-value-0")).toHaveTextContent("= 0.5");
  }, 20000);

  it("takes the point tapped away with its line, and moves it when the line changes", async () => {
    const start = calcState0(["graphing", "scientific"]);
    const g = start.graph;
    await render(<Calc start={{ ...start, graph: { ...g, lines: [{ ...g.lines[0]!, text: "y = 2x" }] } }} />);
    const graph = screen.getByTestId("graph");
    await fireEvent(graph, "layout", { nativeEvent: { layout: { width: 300, height: 180 } } });
    // A tap on the line at x = 1: the phone's home view, −10 to 10 across
    // (15 points to a unit at 300 wide), the origin in the middle.
    const at = { locationX: 150 + 15, locationY: 90 - 30, touches: [] };
    await fireEvent(graph, "responderGrant", { nativeEvent: { ...at, timestamp: 0 } });
    await fireEvent(graph, "responderRelease", { nativeEvent: { ...at, timestamp: 50 } });
    expect(screen.getByTestId("graph-point")).toHaveTextContent("(1, 2)");
    // The line edited: the point stays at x = 1, on the new line.
    await page(0, { t: "ready" });
    await page(0, { t: "input", latex: "y=3x" });
    expect(screen.getByTestId("graph-point")).toHaveTextContent("(1, 3)");
    // The line removed: the point goes with it.
    await fireEvent.press(screen.getByLabelText("Remove line 1"));
    expect(screen.queryByTestId("graph-point")).toBeNull();
  }, 20000);

  it("takes a zero tapped at once (before the marks are found) as the zero, and follows it when the line changes", async () => {
    const start = calcState0(["graphing", "scientific"]);
    const g = start.graph;
    await render(<Calc start={{ ...start, graph: { ...g, lines: [{ ...g.lines[0]!, text: "y = x^2 - 4" }] } }} />);
    const graph = screen.getByTestId("graph");
    await fireEvent(graph, "layout", { nativeEvent: { layout: { width: 300, height: 180 } } });
    // The zero at 2, tapped before the marks' moment has passed.
    const at = { locationX: 150 + 30, locationY: 90, touches: [] };
    await fireEvent(graph, "responderGrant", { nativeEvent: { ...at, timestamp: 0 } });
    await fireEvent(graph, "responderRelease", { nativeEvent: { ...at, timestamp: 50 } });
    expect(screen.getByTestId("graph-point")).toHaveTextContent("(2, 0)");
    await page(0, { t: "ready" });
    await page(0, { t: "input", latex: "y=x^2-9" });
    expect(screen.getByTestId("graph-point")).toHaveTextContent("(3, 0)");
  }, 20000);

  it("shows a line changed from outside (a slider moved) afresh", async () => {
    const start = calcState0(["graphing", "scientific"]);
    const g = start.graph;
    const first = g.lines[0]!;
    await render(<Calc start={{ ...start, graph: { ...g, lines: [{ ...first, text: "y = 2x", latex: undefined }] } }} />);
    await page(0, { t: "ready" });
    expect(sent()[0]).toEqual({ t: "set", latex: expect.stringContaining("2x") });
  }, 20000);
});
