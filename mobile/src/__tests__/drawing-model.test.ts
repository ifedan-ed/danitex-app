// The drawing pad's rules as the apps read them (features/drawing/model.ts,
// the website's web/src/drawing/model.ts), the picture's size limit, and
// how an answer's drawings are put together from the paper and the outbox.
import { answeredWith, drawingsFrom, withWaiting } from "@/features/exams/sitting";
import { applyChange, fromRows } from "@/features/drawing/local";
import {
  change, drawingKey, emptyDrawing, erase, finish, hasInk, readDrawing, withPaper, redo, startHistory, undo, worthKeeping, LIMITS, type Drawing,
} from "@/features/drawing/model";
import { base64Bytes, fitPicture } from "@/features/drawing/picture";

const line = (x1: number, y1: number, x2: number, y2: number) => ({ k: "line" as const, s: 4, p: [x1, y1, x2, y2] });
const withItems = (...items: Drawing["items"]): Drawing => ({ ...emptyDrawing(), items });

test("a pen stroke is thinned to its corners, every number to a tenth", () => {
  const p: number[] = [];
  for (let x = 0; x <= 100; x += 1) p.push(x + 0.04321, 50);
  p.push(100, 150);
  const done = finish({ k: "pen", s: 4, p });
  expect(done.p).toEqual([0, 50, 100, 50, 100, 150]);
});

test("the eraser takes whole strokes it touches and leaves the rest", () => {
  const d = withItems(line(0, 0, 100, 0), line(0, 200, 100, 200));
  const after = erase(d, 50, 3, 10);
  expect(after.items).toEqual([line(0, 200, 100, 200)]);
  // Nothing touched: the same drawing, so no undo step is made of it.
  expect(erase(after, 500, 500, 10)).toBe(after);
});

test("undo and redo walk the drawing's history", () => {
  let h = startHistory(emptyDrawing());
  h = change(h, withItems(line(0, 0, 10, 10)));
  h = change(h, withItems(line(0, 0, 10, 10), line(5, 5, 50, 50)));
  h = undo(h);
  expect(h.now.items).toHaveLength(1);
  h = redo(h);
  expect(h.now.items).toHaveLength(2);
  expect(undo(undo(undo(h))).now.items).toHaveLength(0);
});

test("a tap with a shape tool and an empty label are not kept", () => {
  expect(worthKeeping(line(10, 10, 11, 11))).toBe(false);
  expect(worthKeeping(line(10, 10, 60, 10))).toBe(true);
  expect(worthKeeping({ k: "text", s: 1.5, p: [1, 1], t: "  " })).toBe(false);
});

test("a drawing from the server is read, and one that is not the pad's is not", () => {
  const d = withItems(line(0, 0, 10, 10));
  expect(readDrawing(JSON.parse(JSON.stringify(d)))).toEqual(d);
  expect(readDrawing({ v: 2, items: [] })).toBeNull();
  expect(readDrawing("nonsense")).toBeNull();
});

test("graph paper: version 2 with its graph, back to version 1 without it, and a drawing from before graph paper still opens", () => {
  const graph = withPaper(emptyDrawing(), "graph");
  expect(graph).toMatchObject({ v: 2, bg: "graph", g: { o: [512, 384], x: 1, y: 1, s: [{ p: [] }] } });
  const kept = { ...graph, g: { ...graph.g!, x: 0.5, y: 2.5, s: [{ p: [-2, -15.5, 0, 2.5], j: "curve" as const }] } };
  expect(readDrawing(JSON.parse(JSON.stringify(kept)))).toEqual(kept);
  expect(hasInk(kept)).toBe(true);
  expect(withPaper(kept, "grid")).toEqual({ v: 1, w: 1024, h: 768, bg: "grid", items: [] });
  const old = { v: 1, w: 1024, h: 768, bg: "plain", items: [{ k: "pen", s: 4, p: [0, 0, 5, 5] }] };
  expect(readDrawing(old)).toEqual(old);
});

test("tangents: version 3 with them, back to version 2 without, and an older graph still opens", () => {
  const graph = withPaper(emptyDrawing(), "graph");
  const tangent = { ...graph, v: 3 as const, g: { ...graph.g!, t: [{ p: [0, 0], m: 2 }] } };
  expect(readDrawing(JSON.parse(JSON.stringify(tangent)))).toEqual(tangent);
  expect(readDrawing({ ...tangent, v: 2 })).toBeNull();
  // The eraser across the line takes it, and the version follows.
  const rubbed = erase(tangent, 512 + 40, 384 - 80, 6);
  expect(rubbed.v).toBe(2);
  expect(rubbed.g!.t).toBeUndefined();
  expect(readDrawing(JSON.parse(JSON.stringify(graph)))).toEqual(graph);
});

test("a drawing's key is the server's shape", () => {
  const k = drawingKey();
  expect(k).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
  expect(drawingKey()).not.toBe(k);
});

test("a picture over the limit is drawn again smaller", async () => {
  const sizes: number[] = [];
  const big = "A".repeat(Math.ceil((LIMITS.imageBytes + 10) * 4 / 3));
  const b64 = await fitPicture(async (w) => { sizes.push(w); return w === 1024 ? big : "iVBORw0KGgo="; }, 1024, 768);
  expect(sizes).toEqual([1024, 768]);
  expect(b64).toBe("iVBORw0KGgo=");
  expect(base64Bytes("iVBORw0KGgo=")).toBe(8);
  expect(await fitPicture(async () => big, 1024, 768)).toBeNull();
});

test("a grown sheet's picture is the whole sheet, fitted to the longest side the server takes", async () => {
  const sizes: [number, number][] = [];
  await fitPicture(async (w, h) => { sizes.push([w, h]); return "iVBORw0KGgo="; }, 1664, 3072);
  expect(sizes).toEqual([[1109, 2048]]);
});

test("an answer's drawings: the paper's, with the outbox's changes over them", () => {
  const d = withItems(line(0, 0, 10, 10));
  const paper = drawingsFrom([
    { question_id: 5, drawings: [{ key: "dAAAAAAAA1", url: "https://m/i/1", strokes: d, width: 1024, height: 768, bytes: 900, saved_at: "x" }] },
    { question_id: 6, drawings: [] },
  ] as never);
  expect(paper.get(5)?.[0]).toEqual({ key: "dAAAAAAAA1", drawing: d, url: "https://m/i/1" });
  expect(paper.has(6)).toBe(false);
  const redrawn = withItems(line(0, 0, 90, 90));
  const now = withWaiting(paper, [
    { attemptId: 1, question_id: 5, key: "dAAAAAAAA1", op: "put", strokes: redrawn, image: "x", saved_at: "t" },
    { attemptId: 1, question_id: 6, key: "dBBBBBBBB2", op: "put", strokes: d, image: "x", saved_at: "t" },
  ]);
  expect(now.get(5)?.[0].drawing).toEqual(redrawn);
  expect(now.get(6)?.map((x) => x.key)).toEqual(["dBBBBBBBB2"]);
  expect(withWaiting(now, [{ attemptId: 1, question_id: 6, key: "dBBBBBBBB2", op: "delete", saved_at: "u" }]).get(6)).toEqual([]);
  expect(applyChange(fromRows(null), "k1234567", d).length).toBe(1);
});

test("a written answer with only a drawing is answered", () => {
  expect(answeredWith("", [{}])).toBe(true);
  expect(answeredWith("  ", [])).toBe(false);
  expect(answeredWith("Words", undefined)).toBe(true);
});
