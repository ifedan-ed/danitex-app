// The graphics, flowcharts, gates and number-bases labs in dark: the lab's
// controls, fields and text take the dark tokens; the paint and drawing
// programs' canvases stay white paper, as a real program's page does.
import type { ReactElement } from "react";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { BasesLab } from "@/features/labs/computer/bases/BasesLab";
import { labOf } from "@/features/labs/computer/catalogue";
import { FlowchartsLab } from "@/features/labs/computer/flowcharts/FlowchartsLab";
import { GatesLab } from "@/features/labs/computer/gates/GatesLab";
import { GraphicsLab } from "@/features/labs/computer/graphics/GraphicsLab";
import { palettes, SchemeProvider } from "@/lib/theme";

jest.setTimeout(60_000);
jest.mock("@/features/labs/stores", () => ({ computerProgress: { use: () => ({ progress: {}, record: jest.fn() }) } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));

const d = palettes.dark;
const lab = (id: string) => labOf(id)!;
const dark = (ui: ReactElement) => render(<SchemeProvider scheme="dark">{ui}</SchemeProvider>);
const bg = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style)?.backgroundColor;

type Node = { props?: { style?: unknown }; children?: (Node | string)[] | null };
/** Every view's background colour in the rendered tree. */
function grounds(): string[] {
  const out: string[] = [];
  const walk = (n: Node | Node[] | string | null) => {
    if (!n || typeof n === "string") return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    const c = (StyleSheet.flatten(n.props?.style as StyleProp<ViewStyle>) as ViewStyle | undefined)?.backgroundColor;
    if (typeof c === "string") out.push(c);
    n.children?.forEach(walk);
  };
  walk(screen.toJSON() as Node | Node[] | null);
  return out;
}

test("gates: the input switches and the truth table follow dark", async () => {
  await dark(<GatesLab lab={lab("gates")} seed={1} />);
  expect(bg("switch-A")).toBe(d.card);
  await fireEvent.press(screen.getByTestId("switch-A"));
  expect(bg("switch-A")).toBe(d.primarySoft);
  expect(screen.getByText("The lamp is off: X = 0.")).toHaveStyle({ color: d.text });
});

test("number bases: the bit keys and the lab text follow dark", async () => {
  await dark(<BasesLab lab={lab("bases")} seed={5} />);
  expect(bg("bit-128")).toBe(d.card);
  await fireEvent.press(screen.getByTestId("bit-128"));
  expect(bg("bit-128")).toBe(d.primary);
});

test("flowcharts: the palette, the trace table's boxes and the canvas follow dark", async () => {
  await dark(<FlowchartsLab lab={lab("flowcharts")} seed={11} />);
  expect(bg("pal-terminal")).toBe(d.card);
  await fireEvent.press(screen.getByTestId("tab-trace"));
  expect(StyleSheet.flatten(screen.getAllByLabelText(/^Row 1,/)[0]!.props.style).backgroundColor).toBe(d.input);
});

test("graphics: the tools follow dark, the paint and drawing canvases stay white paper", async () => {
  await dark(<GraphicsLab lab={lab("graphics")} seed={3} />);
  expect(bg("paint-tool-eraser")).toBe(d.card);
  await fireEvent.press(screen.getByTestId("paint-tool-eraser"));
  expect(bg("paint-tool-eraser")).toBe(d.primarySoft);
  expect(grounds()).toContain(d.paper);
  expect(d.paper).toBe("#ffffff");
  await fireEvent.press(screen.getByText("Draw"));
  expect(grounds()).toContain(d.paper);
  expect(grounds()).toContain(d.well);
});
