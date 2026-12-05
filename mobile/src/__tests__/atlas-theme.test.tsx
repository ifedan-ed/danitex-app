/* eslint-disable @typescript-eslint/no-require-imports -- a jest.mock factory runs before imports, so it must require */
// The Body atlas's three themes on the phone (features/labs/atlas/draw.ts
// looks, look.ts, ThemePicker.tsx; web/src/atlas/theme.ts and atlas.css):
// the same three as the website, the Lab bench in the website's own dark
// colours, the choice redrawing the figure at once and kept on the phone.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { AtlasFigure } from "@/features/labs/atlas/AtlasFigure";
import { atlasThemes, fillOf, lookOf, looks } from "@/features/labs/atlas/draw";
import { forgetAtlasLook, THEME_KEY } from "@/features/labs/atlas/look";
import { systems } from "@/features/labs/atlas/systems";
import { ThemePicker } from "@/features/labs/atlas/ThemePicker";

jest.mock("@/features/labs/atlas/systems", () => {
  const fs = require("fs");
  const path = require("path");
  const dir = path.resolve(process.cwd(), "../web/src/atlas/content");
  const { orderSystems: order } = require("@/features/labs/atlas/order");
  const list = order(fs.readdirSync(dir).filter((f: string) => f.endsWith(".json")).map((f: string) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))));
  return { systems: list, systemOf: (id: string) => list.find((s: { id: string }) => s.id === id) };
});

// The drawing's marks as plain elements, so the colours each was given can
// be read back (the real library turns them into native colour numbers).
jest.mock("react-native-svg", () => {
  const React = require("react");
  // Each stand-in carries the name of the mark it stands for, so a failing
  // render names it (React's display name) rather than "Anonymous".
  const mk = (name: string) => {
    const Mark = (p: { children?: unknown }) => React.createElement(name, p, p.children);
    Mark.displayName = name;
    return Mark;
  };
  return { __esModule: true, default: mk("Svg"), Svg: mk("Svg"), G: mk("G"), Path: mk("Path"), Circle: mk("Circle"), Text: (p: { children?: unknown }) => React.createElement(require("react-native").Text, p, p.children), SvgXml: mk("SvgXml") };
});

type Node = { props: Record<string, unknown>; children: (Node | string)[] | null };
// Every mark drawn with this prop set to this value.
function marked(prop: string, value: unknown): number {
  let n = 0;
  const walk = (x: unknown) => {
    if (!x || typeof x !== "object") return;
    if (Array.isArray(x)) { x.forEach(walk); return; }
    const node = x as Node;
    if (node.props?.[prop] === value) n++;
    node.children?.forEach(walk);
  };
  walk(screen.toJSON());
  return n;
}

const web = resolve(process.cwd(), "../web/src/atlas");
const heart = systems.find((s) => s.id === "circulatory")!.figures[0]!;

beforeEach(async () => { await AsyncStorage.clear(); forgetAtlasLook(); });

test("the website's three themes, in its order, Textbook first", () => {
  const src = readFileSync(resolve(web, "theme.ts"), "utf8");
  const ids = [...src.slice(src.indexOf("atlasThemes"), src.indexOf("flowSpeeds")).matchAll(/\{ id: '([a-z]+)', name: '([A-Za-z]+)'/g)].map((m) => [m[1], m[2]]);
  expect(atlasThemes.map((t) => [t.id, t.name])).toEqual(ids);
  expect(lookOf(null).theme).toBe("textbook");
  expect(lookOf("neon").theme).toBe("textbook");
  expect(lookOf("lab").theme).toBe("lab");
});

test("the Lab bench takes the website's dark colours, every one of them", () => {
  const css = readFileSync(resolve(web, "atlas.css"), "utf8");
  const block = css.slice(css.indexOf(".atlas-root[data-atlas-theme='lab'] {"), css.indexOf("/* Exam:"));
  const named = Object.fromEntries([...block.matchAll(/--atlas-([a-z-]+): (#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
  for (const [name, colour] of Object.entries(looks.lab.fills)) expect([name, colour]).toEqual([name, named[name]]);
  expect(looks.lab.stage.bg).toBe(block.match(/--stage-bg: (#[0-9a-f]{6})/)![1]);
  expect(looks.lab.stage.line).toBe(named.line);
  // Textbook and Exam share the light anatomy; Exam's outlines are black and bolder.
  expect(Object.keys(looks.lab.fills).sort()).toEqual(Object.keys(looks.textbook.fills).sort());
  expect(looks.exam.fills).toBe(looks.textbook.fills);
  expect(looks.exam.stage.line).toBe("#000000");
  expect(looks.exam.edge).toBeGreaterThan(looks.textbook.edge);
  // A colour this build does not know is drawn in the theme's line colour.
  expect(fillOf("not-a-colour", looks.exam)).toBe("#000000");
  expect(fillOf("muscle", looks.lab)).toBe(named.muscle);
});

const filled = (colour: string) => marked("fill", colour);

test("choosing a theme redraws the figure at once and keeps it on the phone", async () => {
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  await render(<SafeAreaProvider initialMetrics={metrics}><ThemePicker /><AtlasFigure figure={heart} marks="pins" still /></SafeAreaProvider>);
  expect(filled(looks.textbook.fills.muscle)).toBeGreaterThan(0);
  expect(screen.getByLabelText("Theme: Textbook")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("atlas-theme"));
  await fireEvent.press(screen.getByTestId("atlas-theme-lab"));
  expect(filled(looks.lab.fills.muscle)).toBeGreaterThan(0);
  expect(filled(looks.textbook.fills.muscle)).toBe(0);
  expect(screen.getByLabelText("Theme: Lab")).toBeTruthy();
  await waitFor(async () => expect(await AsyncStorage.getItem(THEME_KEY)).toBe("lab"));
});

test("the kept theme is the one drawn when the atlas opens again", async () => {
  await AsyncStorage.setItem(THEME_KEY, "exam");
  await render(<AtlasFigure figure={heart} marks="pins" still />);
  // Exam's outlines are black (Textbook's are brown), and bolder.
  await waitFor(() => expect(marked("stroke", "#000000")).toBeGreaterThan(0));
  expect(marked("strokeWidth", looks.exam.edge)).toBeGreaterThan(0);
});
