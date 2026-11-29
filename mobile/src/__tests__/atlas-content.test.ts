/* eslint-disable @typescript-eslint/no-require-imports -- a jest.mock factory runs before imports, so it must require */
// The Body atlas's content as the app reads it: every file under
// web/src/atlas/content (read from disk here, as Metro's require.context
// reads it in the app), held to the rules the website holds it to
// (web/src/atlas/content.test.ts, ported), so a new system that the phone
// could not draw fails here too. And the order the systems are offered in.
import { arrowAt, fillOf, fills, movingLayers, pathLength, standing } from "@/features/labs/atlas/draw";
import { orderSystems } from "@/features/labs/atlas/order";
import { systems } from "@/features/labs/atlas/systems";
import { atlasFills, type AtlasSystem } from "@/features/labs/atlas/types";

jest.mock("@/features/labs/atlas/systems", () => {
  const fs = require("fs");
  const path = require("path");
  const dir = path.resolve(process.cwd(), "../web/src/atlas/content");
  const { orderSystems: order } = require("@/features/labs/atlas/order");
  const list = order(fs.readdirSync(dir).filter((f: string) => f.endsWith(".json")).map((f: string) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))));
  return { systems: list, systemOf: (id: string) => list.find((s: { id: string }) => s.id === id) };
});

const id = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const names: readonly string[] = atlasFills;

it("reads every system the website has, in the website's order", () => {
  const fs = require("fs");
  const files = fs.readdirSync(require("path").resolve(process.cwd(), "../web/src/atlas/content")).filter((f: string) => f.endsWith(".json"));
  expect(systems.length).toBe(files.length);
  expect(systems.length).toBeGreaterThanOrEqual(4);
  // The app lists the systems as the website does (web/src/atlas/content.ts).
  expect(systems.map((s) => s.id)).toEqual(["circulatory", "excretory", "digestive", "respiratory", "nervous", "sense-organs", "skeletal",
    "reproductive", "endocrine", "teeth", "immune"]);
});

it("has a colour for every named fill, so nothing is drawn blank", () => {
  for (const n of names) expect(fills[n as keyof typeof fills]).toMatch(/^#[0-9a-f]{6}$/);
  expect(fillOf("not-a-colour")).toMatch(/^#/);
  expect(fillOf(undefined)).toMatch(/^#/);
});

describe.each(systems.map((s) => [s.id, s] as const))("atlas content: %s", (_, system) => {
  it("has ids the server will keep, a version, a guide and its credits", () => {
    expect(system.format).toBe(1);
    expect(system.id).toMatch(id);
    expect(system.version.length).toBeGreaterThan(0);
    expect(system.version.length).toBeLessThanOrEqual(32);
    // The guide is read by the phone as the website reads it (Guide.tsx):
    // sections of cards whose links name parts the phone can draw.
    expect(system.guide.sections.length).toBeGreaterThan(0);
    const parts = new Set(system.figures.flatMap((f) => f.parts.map((p) => p.id)));
    for (const sec of system.guide.sections) {
      expect(sec.cards.length).toBeGreaterThan(0);
      for (const c of sec.cards) for (const l of c.links ?? []) expect(parts.has(l.part)).toBe(true);
      for (const q of sec.check) expect(q.options[q.answer]).toBeDefined();
    }
    expect(system.figures.length).toBeGreaterThan(0);
    for (const c of system.credits) {
      expect(c.source_url).toMatch(/^https:\/\//);
      expect(c.licence).toMatch(/^(Public domain|CC0|CC BY(-SA)? \d\.\d)$/);
    }
  });

  it.each(system.figures.map((f) => [f.id, f] as const))("figure %s is whole and drawable", (_, f) => {
    expect(f.id).toMatch(id);
    const layers = new Set(f.layers.map((l) => l.id));
    expect(layers.size).toBe(f.layers.length);
    const [w, h] = f.size;
    for (const s of [...f.shapes, ...f.flows]) {
      expect(layers.has(s.layer)).toBe(true);
      expect(s.d).toMatch(/^M[\d\s.,MLCQAZ-]+$/i);
    }
    for (const s of f.shapes) if (!s.line || s.fill) expect(names).toContain(s.fill);
    for (const fl of f.flows) {
      if (fl.fill) expect(names).toContain(fl.fill);
      // Every flow gets its arrowhead on the phone.
      expect(arrowAt(fl.d)).not.toBeNull();
    }
    for (const t of f.words ?? []) for (const p of f.parts) expect(t.text.toLowerCase()).not.toContain(p.name.toLowerCase());
    const ids = f.parts.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of f.parts) {
      expect(p.id).toMatch(id);
      expect(f.shapes.some((s) => s.part === p.id && s.layer === p.layer)).toBe(true);
      expect(p.at[0]).toBeGreaterThanOrEqual(0); expect(p.at[0]).toBeLessThanOrEqual(w);
      expect(p.at[1]).toBeGreaterThanOrEqual(0); expect(p.at[1]).toBeLessThanOrEqual(h);
      expect(p.note.length).toBeGreaterThan(30);
      expect(p.ask.endsWith("?")).toBe(true);
      expect(p.ask.toLowerCase()).not.toContain(p.name.toLowerCase());
    }
    // The phone's pins and spots take a finger 17 units round: parts at
    // least 30 apart keep them apart enough to tell which was meant.
    f.parts.forEach((p, i) => f.parts.slice(i + 1).forEach((q) => {
      expect(Math.hypot(p.at[0] - q.at[0], p.at[1] - q.at[1])).toBeGreaterThanOrEqual(30);
    }));
  });
});

it("gives every part in the atlas an id of its own (a flashcard is kept by it)", () => {
  const seen = new Map<string, string>();
  for (const s of systems) for (const f of s.figures) for (const p of f.parts) {
    expect(seen.get(p.id)).toBeUndefined();
    seen.set(p.id, `${s.id}/${f.id}`);
  }
});

describe("the order systems are offered in", () => {
  const sys = (id: string, name: string): AtlasSystem => ({ format: 1, id, version: "1", name, summary: "", guide: { sections: [], terms: [] }, figures: [], credits: [] });
  it("keeps the syllabus order, and puts a system it does not know after, by name", () => {
    const got = orderSystems([sys("immune", "Lymphatic and immune system"), sys("zz-new", "A new system"), sys("skeletal", "Skeletal system"),
      sys("respiratory", "R"), sys("teeth", "Teeth and dentition"), sys("nervous", "Nervous system"), sys("circulatory", "C")]);
    expect(got.map((s) => s.id)).toEqual(["circulatory", "respiratory", "nervous", "skeletal", "teeth", "immune", "zz-new"]);
  });
  it("leaves out a file of another format, rather than drawing it wrongly", () => {
    expect(orderSystems([{ ...sys("x", "X"), format: 2 as 1 }])).toEqual([]);
  });
});

describe("drawing helpers", () => {
  it("measures a path as the website does", () => {
    expect(pathLength("M 0 0 L 3 4 L 3 10")).toBe(11);
  });
  it("points the arrowhead the way the path ends", () => {
    const a = arrowAt("M 0 0 L 100 0")!;
    const nums = a.match(/-?\d*\.?\d+/g)!.map(Number);
    expect(nums[0]).toBeGreaterThan(100); // the tip just past the end
    expect(arrowAt("M 5 5")).toBeNull();
  });
  it("finds the moving layers, and a learner's standing", () => {
    const f = systems[0]!.figures[0]!;
    expect([...movingLayers(f)]).toEqual(f.layers.filter((l) => l.moving).map((l) => l.id));
    expect(standing(undefined, "circulatory")).toEqual({ best: null, due: 0 });
    expect(standing({ quizzes: [{ system_id: "circulatory", best_percent: 60 }, { system_id: "circulatory", best_percent: 85 }], decks: [{ system_id: "circulatory", due: 3 }] }, "circulatory"))
      .toEqual({ best: 85, due: 3 });
  });
});
