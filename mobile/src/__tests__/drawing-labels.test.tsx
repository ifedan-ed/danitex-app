// A drawing's labels on a phone (features/drawing/DrawingSvg.tsx): a long
// label by either edge of the page is drawn whole, placed exactly as the
// website places it (web/src/drawing/model.ts, labelLayout), and the
// picture sent is this same Svg, so the marker sees it whole too.
import { render, screen } from "@testing-library/react-native";

import { DrawingSvg } from "@/features/drawing/DrawingSvg";
import { emptyDrawing, labelLayout, type Drawing } from "@/features/drawing/model";
import { LABEL_MARGIN, PAGE_W, labelWidth } from "../../../web/src/drawing/model";

// The Svg's parts as plain elements that keep their props, to read where
// each line of words is put.
jest.mock("react-native-svg", () => {
  const React = require("react"); // eslint-disable-line @typescript-eslint/no-require-imports
  const mk = (name: string) => function Part(p: { children?: unknown }) { return React.createElement(name, p, p.children); };
  const Svg = React.forwardRef(function Svg(p: { children?: unknown }, ref: unknown) { return React.createElement("Svg", { ...p, ref }, p.children); });
  return { __esModule: true, default: Svg, G: mk("G"), Path: mk("Path"), Rect: mk("Rect"),
    // Words kept as a prop: the test renderer takes bare strings only in
    // React Native's own Text.
    Text: ({ children, ...p }: { children?: unknown }) => React.createElement("SvgText", { ...p, words: children }) };
});

type Node = { type: string; props: Record<string, unknown>; children: (Node | string)[] | null };
/** Every element of a kind drawn, in order. */
function drawn(type: string): Node[] {
  const out: Node[] = [];
  const walk = (x: unknown) => {
    if (!x || typeof x !== "object") return;
    if (Array.isArray(x)) { x.forEach(walk); return; }
    const node = x as Node;
    if (node.type === type) out.push(node);
    node.children?.forEach(walk);
  };
  walk(screen.toJSON());
  return out;
}
const words = (n: Node) => n.props.words as string;

const gradient = "gradient = (2 − (−7)) / (−0.5 − (−1.5)) = 9";

test("a saved long label by either edge is drawn whole, as the website draws it", async () => {
  const left = { k: "text" as const, s: 1.5, p: [60, 300], t: gradient, l: [400, 420] };
  const right = { k: "text" as const, s: 1.5, p: [980, 500], t: gradient, l: [700, 400] };
  const d: Drawing = { ...emptyDrawing("plain"), items: [left, right] };
  await render(<DrawingSvg drawing={d} width={390} />);
  const texts = drawn("SvgText");
  expect(texts.map(words)).toEqual([gradient, gradient]);
  for (const [i, it] of [left, right].entries()) {
    const lay = labelLayout(it, d.w, d.h);
    const t = texts[i]!.props;
    expect(t).toMatchObject({ x: lay.x, textAnchor: lay.a, fontSize: lay.z });
    expect(t.y as number).toBeCloseTo(lay.y[0]! + lay.z * 0.35);
    const w = labelWidth(gradient, lay.z);
    const [l, r] = lay.a === "start" ? [lay.x, lay.x + w] : [lay.x - w, lay.x];
    expect(l).toBeGreaterThanOrEqual(LABEL_MARGIN);
    expect(r).toBeLessThanOrEqual(PAGE_W - LABEL_MARGIN);
  }
  expect(texts.map((t) => t.props.textAnchor)).toEqual(["start", "end"]);
  // The leaders still run from each label's place to its point.
  expect(drawn("Path").map((p) => p.props.d)).toEqual(["M60 300L400 420", "M980 500L700 400"]);
});

test("a label too long for one line is wrapped, every word kept", async () => {
  const long = "the gradient of the line through both points is rise over run, nine over one";
  const d: Drawing = { ...emptyDrawing("plain"), items: [{ k: "text", s: 1.5, p: [512, 384], t: long, l: [420, 300] }] };
  await render(<DrawingSvg drawing={d} width={390} />);
  const lines = drawn("SvgText").map(words);
  expect(lines.length).toBeGreaterThan(1);
  expect(lines.join(" ")).toBe(long);
});
