// The calculator's arithmetic, through the phone's own import of the
// website's files (features/calc/logic.ts, from web/src/calc). The full
// rules are tested beside them (web/src/calc/*.test.ts); these check that
// the phone runs the same code, all three modes, the keys it lays out, and what
// each place offers.
import {
  addFit, addSliders, addTable, allMarks, basicPad, calc0, coarse, graph0, moveSlider, parsePlot, plotAll, sample, setCell, shapeOf, view0, calcState0,
  expression, modesFor, pending, press, pressSci, sci0, sciFunctions, sciNumbers, type CalcKey, type Sci, type SciKey,
} from "@/features/calc/logic";

const basic = (keys: CalcKey[]) => keys.reduce(press, calc0);
const sci = (keys: SciKey[], from: Sci = sci0) => keys.reduce(pressSci, from);

describe("the basic calculator, as JAMB's", () => {
  it("works left to right, as a pocket calculator does", () => {
    expect(basic(["2", "+", "3", "*", "4", "="]).display).toBe("20");
    expect(pending(basic(["2", "+", "3", "*"]))).toBe("5 ×");
    expect(basic(["0", ".", "1", "+", "0", ".", "2", "="]).display).toBe("0.3");
    expect(basic(["5", "/", "0", "="]).display).toBe("Error");
  });
});

describe("the scientific calculator, as a Casio's", () => {
  it("follows the order of operations and shows the sum as typed", () => {
    const s = sci(["2", "+", "3", "*", "4", "="]);
    expect(expression(s)).toBe("2+3×4");
    expect(s.result).toBe("14");
  });

  it("works in degrees by default, and in radians when switched", () => {
    expect(sci(["sin", "3", "0", "="]).result).toBe("0.5");
    expect(sci(["tan", "9", "0", "="]).result).toBe("Math error");
    expect(sci(["angle", "cos", "pi", "="]).result).toBe("-1");
  });

  it("has logs, powers, roots, factorials, standard form and Ans", () => {
    expect(sci(["log", "1", "0", "0", "="]).result).toBe("2");
    expect(sci(["ln", "e", "="]).result).toBe("1");
    expect(sci(["sqrt", "1", "6", "="]).result).toBe("4");
    expect(sci(["5", "fact", "="]).result).toBe("120");
    expect(sci(["6", ".", "0", "2", "exp", "2", "3", "="]).result).toBe("6.02e+23");
    const third = sci(["1", "/", "3", "="]);
    expect(sci(["*", "3", "="], third).result).toBe("1");
    expect(sci(["2", "+", "="]).result).toBe("Syntax error");
  });
});

describe("the keys and the places", () => {
  it("lays the keys out as the website does", () => {
    expect(basicPad).toHaveLength(20);
    expect(sciFunctions.map((k) => k.label).slice(0, 6)).toEqual(["sin", "cos", "tan", "log", "ln", "π"]);
    expect(sciNumbers.find((k) => k.key === "=")?.wide).toBe(true);
  });

  it("offers what an exam allows, and starts on the first", () => {
    expect(modesFor("graphing")).toEqual(["graphing", "scientific", "basic"]);
    expect(modesFor("scientific")).toEqual(["scientific", "basic"]);
    expect(modesFor("basic")).toEqual(["basic"]);
    expect(modesFor("none")).toEqual([]);
    expect(calcState0(["basic"]).mode).toBe("basic");
    expect(calcState0(modesFor("scientific")).mode).toBe("scientific");
  });
});

describe("the graphing calculator", () => {
  const size = { w: 360, h: 260 };
  it("reads lines as the website does", () => {
    expect(parsePlot("x = 2")).toMatchObject({ kind: "xcurve" });
    expect(parsePlot("x^2 + y^2 = 25")).toMatchObject({ kind: "implicit", rel: "=" });
    expect(parsePlot("f(3)")).toMatchObject({ kind: "error", missing: ["f"] });
    expect(parsePlot("2 + 3")).toEqual({ kind: "value", value: 5 });
    expect(parsePlot("(1, 2)")).toEqual({ kind: "point", x: 1, y: 2 });
    expect(parsePlot("y > x")).toMatchObject({ kind: "curve", rel: ">" });
  });

  it("samples, breaks at asymptotes and marks zeros, turning points and crossings", () => {
    const recip = parsePlot("y = 1/x");
    if (recip.kind !== "curve") throw new Error(recip.kind);
    expect(sample(recip.f, view0, size)).toHaveLength(2);
    const marks = allMarks([parsePlot("y = x^2 - 4"), parsePlot("y = 0.5x")], view0, size);
    expect(marks.filter((m) => m.kind === "zero").map((m) => Math.round(m.x * 1e6) / 1e6).sort((a, b) => a - b)).toEqual([-2, 0, 2]);
    expect(marks.some((m) => m.kind === "min" && Math.abs(m.y + 4) < 1e-6)).toBe(true);
    expect(marks.filter((m) => m.kind === "cross")).toHaveLength(2);
  });
});

describe("the graph's sliders, tables and fits, as on the website", () => {
  const size = { w: 360, h: 260 };
  it("offers sliders, draws a circle as one closed line, and fits a table", () => {
    let g = { ...graph0, lines: [{ id: 1, text: "y = mx + b", colour: 0, hidden: false }], nextId: 2 };
    expect(plotAll(g.lines, "rad")[0]).toMatchObject({ kind: "error", missing: ["m", "b"] });
    g = addSliders(g, 1, ["m", "b"]);
    g = moveSlider(g, 2, 2);
    const line = plotAll(g.lines, "rad")[0];
    if (line.kind !== "curve") throw new Error(line.kind);
    expect(line.f(3)).toBe(7);
    const circle = shapeOf(parsePlot("x^2 + y^2 = 4"), view0, size, coarse);
    expect(circle?.lines).toHaveLength(1);
    let t = addTable(graph0);
    const id = t.lines[1]!.id;
    [[1, 3], [2, 5], [3, 7]].forEach(([x, y], k) => { t = setCell(setCell(t, id, k, 0, String(x)), id, k, 1, String(y)); });
    t = addFit(t, id, "linear");
    const fit = plotAll(t.lines, "rad")[2];
    if (fit.kind !== "fit") throw new Error(fit.kind);
    expect(fit.params.map((p) => Math.round(p.value * 1e9) / 1e9)).toEqual([2, 1]);
    expect(fit.r2).toBeCloseTo(1, 12);
  });
});

