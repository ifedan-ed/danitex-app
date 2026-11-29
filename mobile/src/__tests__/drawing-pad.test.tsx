// The drawing pad on a phone (features/drawing/DrawPad.tsx): tools switch,
// a finger draws a stroke and a shape, the eraser takes a stroke off, undo
// and redo, a label with its leader line, graph or plain paper, and Done
// hands back the drawing (with its picture when one is wanted).
import { SafeAreaProvider } from "react-native-safe-area-context";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import { DrawPad } from "@/features/drawing/DrawPad";
import { Drawings } from "@/features/drawing/Drawings";
import type { Drawing } from "@/features/drawing/model";

jest.mock("@/features/drawing/picture", () => ({ pictureOf: jest.fn(async () => "iVBORw0KGgo=") }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
// The page's area is laid out 512 wide: a page unit is half a point.
async function laidOut() {
  await act(async () => {
    fireEvent(screen.getByTestId("draw-area"), "layout", { nativeEvent: { layout: { width: 512, height: 800 } } });
  });
}

async function stroke(points: [number, number][]) {
  const surface = screen.getByTestId("draw-surface");
  const ev = ([x, y]: [number, number]) => ({ nativeEvent: { locationX: x, locationY: y, touches: [{}] } });
  await act(async () => {
    fireEvent(surface, "responderGrant", ev(points[0]));
    for (const p of points.slice(1)) fireEvent(surface, "responderMove", ev(p));
    fireEvent(surface, "responderRelease", ev(points[points.length - 1]));
  });
}

test("draws, erases, undoes and redoes, and hands back the drawing", async () => {
  const done = jest.fn();
  await render(<SafeAreaProvider initialMetrics={metrics}><DrawPad open initial={null} picture={false} onDone={done} onCancel={() => {}} /></SafeAreaProvider>);
  await laidOut();
  expect(screen.getByTestId("draw-tool-pen").props.accessibilityState.selected).toBe(true);
  await stroke([[10, 10], [60, 10], [110, 10]]);
  await act(async () => { fireEvent.press(screen.getByTestId("draw-tool-rect")); });
  expect(screen.getByTestId("draw-tool-rect").props.accessibilityState.selected).toBe(true);
  await stroke([[100, 100], [200, 180]]);
  // The eraser over the pen stroke takes it, and leaves the rectangle.
  await act(async () => { fireEvent.press(screen.getByTestId("draw-tool-eraser")); });
  await stroke([[50, 12], [52, 12]]);
  await act(async () => { fireEvent.press(screen.getByTestId("draw-undo")); });
  await act(async () => { fireEvent.press(screen.getByTestId("draw-redo")); });
  await act(async () => { fireEvent.press(screen.getByTestId("draw-paper-plain")); });
  await act(async () => { fireEvent.press(screen.getByTestId("draw-done")); });
  const d: Drawing = done.mock.calls[0][0];
  expect(d.bg).toBe("plain");
  expect(d.items).toEqual([{ k: "rect", s: 4, p: [200, 200, 400, 360] }]);
  expect(done.mock.calls[0][1]).toBeNull();
});

test("graph paper: set the scales, plot points with a magnifier and their values, join them, and the graph's data come back", async () => {
  const done = jest.fn();
  await render(<SafeAreaProvider initialMetrics={metrics}><DrawPad open initial={null} picture={false} onDone={done} onCancel={() => {}} /></SafeAreaProvider>);
  await laidOut();
  await act(async () => { fireEvent.press(screen.getByTestId("draw-paper-graph")); });
  // The axes come first, with their scales.
  expect(screen.getByTestId("draw-tool-axes").props.accessibilityState.selected).toBe(true);
  await act(async () => { fireEvent.changeText(screen.getByTestId("draw-x-scale"), "0.5"); });
  await act(async () => { fireEvent(screen.getByTestId("draw-x-scale"), "endEditing"); });
  await act(async () => { fireEvent.changeText(screen.getByTestId("draw-y-scale"), "2.5"); });
  await act(async () => { fireEvent(screen.getByTestId("draw-y-scale"), "endEditing"); });
  // The origin up two big squares: page (512, 256) is (256, 128) here.
  await stroke([[256, 128]]);
  await act(async () => { fireEvent.press(screen.getByTestId("draw-tool-point")); });
  // (x, y) on the page, in this test's points: half a page unit each.
  const at = (x: number, y: number): [number, number] => [(512 + (x / 0.5) * 64) / 2, (256 - (y / 2.5) * 64) / 2];
  const surface = screen.getByTestId("draw-surface");
  const [px, py] = at(-2, -15.5);
  await act(async () => { fireEvent(surface, "responderGrant", { nativeEvent: { locationX: px + 1, locationY: py - 1, touches: [{}] } }); });
  expect(screen.getByTestId("draw-loupe")).toBeTruthy();
  expect(screen.getByTestId("draw-readout").props.children).toBe("(\u22122, \u221215.5)");
  await act(async () => { fireEvent(surface, "responderRelease", { nativeEvent: { locationX: px + 1, locationY: py - 1, touches: [] } }); });
  expect(screen.queryByTestId("draw-loupe")).toBeNull();
  for (const [x, y] of [[-1, -2.5], [0, 2.5], [1, -0.5], [2, -11.5]] as const) await stroke([at(x, y)]);
  await act(async () => { fireEvent.press(screen.getByTestId("draw-join-curve")); });
  await act(async () => { fireEvent.press(screen.getByTestId("draw-done")); });
  const d: Drawing = done.mock.calls[0][0];
  expect(d).toMatchObject({ v: 2, bg: "graph", g: { o: [512, 256], x: 0.5, y: 2.5, s: [{ j: "curve", p: [-2, -15.5, -1, -2.5, 0, 2.5, 1, -0.5, 2, -11.5] }] } });
});

test("graph paper: a tangent on the curve, turned with a magnifier and its gradient, chosen to remove, saved at version 3", async () => {
  const done = jest.fn();
  const f = (x: number) => 2.5 + x - 4 * x * x;
  const initial: Drawing = {
    v: 2, w: 1024, h: 768, bg: "graph", items: [],
    g: { o: [512, 256], x: 0.5, y: 2.5, lx: "x", ly: "y", s: [{ p: [-2, -1, 0, 1, 2].flatMap((x) => [x, f(x)]), j: "curve" }] },
  };
  await render(<SafeAreaProvider initialMetrics={metrics}><DrawPad open initial={initial} picture={false} onDone={done} onCancel={() => {}} /></SafeAreaProvider>);
  await laidOut();
  await act(async () => { fireEvent.press(screen.getByTestId("draw-tool-tangent")); });
  // (x, y) on the page, in this test's points: half a page unit each.
  const at = (x: number, y: number): [number, number] => [(512 + (x / 0.5) * 64) / 2, (256 - (y / 2.5) * 64) / 2];
  const surface = screen.getByTestId("draw-surface");
  const ev = ([x, y]: [number, number]) => ({ nativeEvent: { locationX: x, locationY: y, touches: [{}] } });
  const [px, py] = at(-1, -2.5);
  await act(async () => { fireEvent(surface, "responderGrant", ev([px + 1.5, py + 1.5])); });
  // Onto the curve at x = −1, with the magnifier.
  expect(screen.getByTestId("draw-loupe")).toBeTruthy();
  expect(screen.getByTestId("draw-readout").props.children).toBe("(\u22121, \u22122.5)");
  await act(async () => { fireEvent(surface, "responderMove", ev(at(-0.5, 2))); });
  expect(screen.getByTestId("draw-readout").props.children).toBe("gradient 9.0");
  expect(screen.getByTestId("draw-tangent-marks")).toBeTruthy();
  await act(async () => { fireEvent(surface, "responderRelease", ev(at(-0.5, 2))); });
  expect(screen.queryByTestId("draw-loupe")).toBeNull();
  // Chosen once let go: it may be removed, and Undo brings it back.
  await act(async () => { fireEvent.press(screen.getByTestId("draw-tangent-remove")); });
  expect(screen.queryByTestId("draw-tangent-remove")).toBeNull();
  await act(async () => { fireEvent.press(screen.getByTestId("draw-undo")); });
  await act(async () => { fireEvent.press(screen.getByTestId("draw-done")); });
  const d: Drawing = done.mock.calls[0][0];
  expect(d).toMatchObject({ v: 3, g: { t: [{ p: [-1, -2.5], m: 9 }] } });
});

test("a label is placed where it goes, with a line to the part it names", async () => {
  const done = jest.fn();
  await render(<SafeAreaProvider initialMetrics={metrics}><DrawPad open initial={null} picture onDone={done} onCancel={() => {}} /></SafeAreaProvider>);
  await laidOut();
  await act(async () => { fireEvent.press(screen.getByTestId("draw-tool-text")); });
  await stroke([[300, 50], [200, 100]]);
  await act(async () => { fireEvent.changeText(screen.getByTestId("draw-label"), "Nucleus"); });
  await act(async () => { fireEvent.press(screen.getByTestId("draw-label-add")); });
  await act(async () => { fireEvent.press(screen.getByTestId("draw-done")); });
  expect(done.mock.calls[0][0].items).toEqual([{ k: "text", s: 1.5, p: [600, 100], t: "Nucleus", l: [400, 200] }]);
  // With a picture wanted, the PNG comes too.
  expect(done.mock.calls[0][1]).toBe("iVBORw0KGgo=");
});

test("an answer's drawings: add one, see it, remove it; none added past the cap", async () => {
  const saved = jest.fn();
  const removed = jest.fn();
  const one: Drawing = { v: 1, w: 1024, h: 768, bg: "grid", items: [{ k: "line", s: 4, p: [0, 0, 100, 100] }] };
  const view = await render(<SafeAreaProvider initialMetrics={metrics}><Drawings items={[]} max={1} picture onSave={saved} onRemove={removed} /></SafeAreaProvider>);
  await act(async () => { fireEvent.press(screen.getByTestId("drawing-add")); });
  await laidOut();
  await stroke([[10, 10], [100, 100]]);
  await act(async () => { fireEvent.press(screen.getByTestId("draw-done")); });
  expect(saved).toHaveBeenCalledWith(expect.stringMatching(/^d/), expect.objectContaining({ items: [expect.objectContaining({ k: "pen" })] }), "iVBORw0KGgo=");
  await view.rerender(<SafeAreaProvider initialMetrics={metrics}><Drawings items={[{ key: "dKEY00001", drawing: one }]} max={1} picture onSave={saved} onRemove={removed} /></SafeAreaProvider>);
  expect(screen.queryByTestId("drawing-add")).toBeNull();
  await act(async () => { fireEvent.press(screen.getByTestId("drawing-remove-0")); });
  expect(removed).toHaveBeenCalledWith("dKEY00001");
  // Read only: no add, no remove.
  await view.rerender(<SafeAreaProvider initialMetrics={metrics}><Drawings items={[{ key: "dKEY00001", drawing: one }]} max={4} picture disabled /></SafeAreaProvider>);
  expect(screen.queryByTestId("drawing-add")).toBeNull();
  expect(screen.queryByTestId("drawing-remove-0")).toBeNull();
  expect(screen.getByTestId("drawing-0")).toBeTruthy();
});

// As the website's pad (web/src/drawing/DrawPad.tsx): Done is off on an
// empty page, and Cancel asks before throwing a drawing away.
describe("Done and Cancel", () => {
  const { Alert } = jest.requireActual<typeof import("react-native")>("react-native");

  test("Done is off until there is ink", async () => {
    const done = jest.fn();
    await render(<SafeAreaProvider initialMetrics={metrics}><DrawPad open initial={null} picture={false} onDone={done} onCancel={() => {}} /></SafeAreaProvider>);
    await laidOut();
    expect(screen.getByTestId("draw-done").props.accessibilityState.disabled).toBe(true);
    await stroke([[10, 10], [60, 10], [110, 10]]);
    expect(screen.getByTestId("draw-done").props.accessibilityState.disabled).toBe(false);
  });

  test("an untouched pad closes at once; a drawn one asks, and Discard closes", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const cancel = jest.fn();
    await render(<SafeAreaProvider initialMetrics={metrics}><DrawPad open initial={null} picture={false} onDone={() => {}} onCancel={cancel} /></SafeAreaProvider>);
    await laidOut();
    await act(async () => { fireEvent.press(screen.getByTestId("draw-cancel")); });
    expect(alert).not.toHaveBeenCalled();
    expect(cancel).toHaveBeenCalledTimes(1);
    await stroke([[10, 10], [60, 10], [110, 10]]);
    await act(async () => { fireEvent.press(screen.getByTestId("draw-cancel")); });
    expect(cancel).toHaveBeenCalledTimes(1);
    const [title, , buttons] = alert.mock.calls[0] as [string, unknown, { text: string; onPress?: () => void }[]];
    expect(title).toBe("Discard this drawing?");
    expect(buttons.map((x) => x.text)).toEqual(["Keep drawing", "Discard"]);
    buttons[1].onPress!();
    expect(cancel).toHaveBeenCalledTimes(2);
    alert.mockRestore();
  });
});

test("a sheet grown to a stem's scale scrolls with Pan, keeps the size per square, and plots in its own units", async () => {
  // y = 1 − 4cos x at 2 cm to 30° and 2 cm to 1 unit: 26 by 18 big squares.
  const sheet: Drawing = { v: 2, w: 1664, h: 1152, bg: "graph", items: [],
    g: { o: [64, 704], x: 15, y: 0.5, lx: "x", ly: "y", s: [{ p: [] }] } };
  const done = jest.fn();
  await render(<SafeAreaProvider initialMetrics={metrics}><DrawPad open initial={sheet} picture={false} onDone={done} onCancel={() => {}} /></SafeAreaProvider>);
  await laidOut();
  // The scroll views move only with Pan on: a finger otherwise plots.
  const h = screen.getByTestId("draw-sheet-h");
  expect(h.props.scrollEnabled).toBe(false);
  await act(async () => { fireEvent.press(screen.getByTestId("draw-pan")); });
  expect(screen.getByTestId("draw-sheet-h").props.scrollEnabled).toBe(true);
  expect(screen.getByTestId("draw-surface").props.pointerEvents).toBe("none");
  // Any tool ends Pan.
  await act(async () => { fireEvent.press(screen.getByTestId("draw-tool-point")); });
  expect(screen.getByTestId("draw-sheet-h").props.scrollEnabled).toBe(false);
  // A page unit is half a point here, as on the ordinary page: (0°, −3) is
  // at page (64, 1088), touched at (32, 544).
  await stroke([[32, 544]]);
  await act(async () => { fireEvent.press(screen.getByTestId("draw-done")); });
  const d: Drawing = done.mock.calls[0][0];
  expect([d.w, d.h]).toEqual([1664, 1152]);
  expect(d.g!.s[0]!.p).toEqual([0, -3]);
});

test("an ordinary page has no Pan and does not scroll", async () => {
  await render(<SafeAreaProvider initialMetrics={metrics}><DrawPad open initial={null} picture={false} onDone={() => {}} onCancel={() => {}} /></SafeAreaProvider>);
  await laidOut();
  await act(async () => { fireEvent.press(screen.getByTestId("draw-paper-graph")); });
  expect(screen.queryByTestId("draw-pan")).toBeNull();
  expect(screen.queryByTestId("draw-sheet-h")).toBeNull();
});
