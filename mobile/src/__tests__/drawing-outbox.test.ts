// An exam's drawings waiting on the phone (features/exams/drawingOutbox.ts):
// the latest change of each stands, one row a picture, sent in order; a
// refusal for good drops the drawing and the rest still go; no connection
// or a pause keeps everything.
import { ApiError } from "@/api/client";
import { flushDrawings, storedDrawings, type WaitingDrawing } from "@/features/exams/drawingOutbox";

function memory() {
  const m = new Map<string, string>();
  return {
    m,
    getItem: async (k: string) => m.get(k) ?? null,
    setItem: async (k: string, v: string) => { m.set(k, v); },
    removeItem: async (k: string) => { m.delete(k); },
  };
}

const put = (question_id: number, key: string, saved_at: string, attemptId = 31): WaitingDrawing =>
  ({ attemptId, question_id, key, op: "put", image: "iVBORw0KGgo=", strokes: { v: 1 }, saved_at });

test("the latest change of a drawing stands, a removal included, per attempt", async () => {
  const kv = memory();
  const s = storedDrawings(kv);
  await s.put(put(5, "dA0000001", "t1"));
  await s.put(put(5, "dB0000002", "t2"));
  await s.put(put(5, "dA0000001", "t3"));
  await s.put({ attemptId: 31, question_id: 5, key: "dB0000002", op: "delete", saved_at: "t4" });
  await s.put(put(7, "dC0000003", "t5", 32));
  const waiting = await s.list(31);
  expect(waiting.map((w) => [w.key, w.op, w.saved_at])).toEqual([["dA0000001", "put", "t3"], ["dB0000002", "delete", "t4"]]);
  expect((await s.list(32)).map((w) => w.key)).toEqual(["dC0000003"]);
  // One row a picture, beside the list.
  expect([...kv.m.keys()].filter((k) => k.startsWith("dx:exam:drawing:31:"))).toHaveLength(2);
});

test("what was sent goes; one changed while it was on its way stays", async () => {
  const s = storedDrawings(memory());
  const first = put(5, "dA0000001", "t1");
  await s.put(first);
  await s.put(put(5, "dA0000001", "t2"));
  await s.remove(31, first);
  expect((await s.list(31)).map((w) => w.saved_at)).toEqual(["t2"]);
});

test("sent in order; a refusal for good is dropped and the rest still go", async () => {
  const s = storedDrawings(memory());
  await s.put(put(5, "dA0000001", "t1"));
  await s.put(put(5, "dB0000002", "t2"));
  const sent: string[] = [];
  const r = await flushDrawings(s, 31, async (w) => {
    sent.push(w.key);
    if (w.key === "dA0000001") throw new ApiError(422, "An answer may have 4 drawings at most");
  });
  expect(sent).toEqual(["dA0000001", "dB0000002"]);
  expect(r).toMatchObject({ sent: 1, dropped: 1 });
  expect(await s.list(31)).toEqual([]);
});

test("offline or paused, everything waits for the next time", async () => {
  const s = storedDrawings(memory());
  await s.put(put(5, "dA0000001", "t1"));
  await s.put(put(5, "dB0000002", "t2"));
  for (const err of [new ApiError(0, "offline"), new ApiError(423, "paused")]) {
    const r = await flushDrawings(s, 31, async () => { throw err; });
    expect(r.error).toBe(err);
    expect((await s.list(31)).length).toBe(2);
  }
  const done = await flushDrawings(s, 31, async () => undefined);
  expect(done.sent).toBe(2);
  expect(await s.list(31)).toEqual([]);
});
