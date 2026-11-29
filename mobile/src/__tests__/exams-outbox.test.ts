// What waits on the phone during an exam: answers (the latest stands, kept
// per attempt, dropped only once the server has that very answer).
import { ApiError } from "@/api/client";
import { flushAnswers, storedAnswers, type KeyValue } from "@/features/exams/outbox";

function memory(): KeyValue & { rows: Map<string, string> } {
  const rows = new Map<string, string>();
  return {
    rows,
    getItem: async (k) => rows.get(k) ?? null,
    setItem: async (k, v) => { rows.set(k, v); },
    removeItem: async (k) => { rows.delete(k); },
  };
}
const at = (s: number) => new Date(Date.UTC(2026, 10, 12, 10, 0, s)).toISOString();

test("the latest answer to a question stands, per attempt", async () => {
  const store = storedAnswers(memory());
  await store.put({ attemptId: 1, question_id: 5, answer: "A", saved_at: at(1) });
  await store.put({ attemptId: 1, question_id: 5, answer: "B", saved_at: at(2) });
  await store.put({ attemptId: 1, question_id: 6, answer: "C", saved_at: at(3) });
  await store.put({ attemptId: 2, question_id: 5, answer: "Z", saved_at: at(4) });
  expect((await store.list(1)).map((w) => [w.question_id, w.answer])).toEqual([[5, "B"], [6, "C"]]);
  // A re-take never finds the first attempt's answers.
  expect((await store.list(2)).map((w) => w.answer)).toEqual(["Z"]);
});

test("answers tapped close together are all kept", async () => {
  const store = storedAnswers(memory());
  await Promise.all([1, 2, 3, 4, 5, 6].map((q) => store.put({ attemptId: 1, question_id: q, answer: `a${q}`, saved_at: at(q) })));
  expect(await store.list(1)).toHaveLength(6);
});

test("an answer changed while its batch was being sent stays waiting", async () => {
  const store = storedAnswers(memory());
  await store.put({ attemptId: 1, question_id: 5, answer: "A", saved_at: at(1) });
  const r = await flushAnswers(store, 1, async (batch) => {
    // The student changes their mind while the request is in flight.
    await store.put({ attemptId: 1, question_id: 5, answer: "B", saved_at: at(2) });
    return { saved: batch.length };
  });
  expect(r).toMatchObject({ sent: 1, error: null, reply: { saved: 1 } });
  expect((await store.list(1)).map((w) => w.answer)).toEqual(["B"]);
});

test("a dropped connection keeps the answers; a closed attempt drops them", async () => {
  const kv = memory();
  const store = storedAnswers(kv);
  await store.put({ attemptId: 1, question_id: 5, answer: "A", saved_at: at(1) });
  const offline = await flushAnswers(store, 1, async () => { throw new ApiError(0, "No connection."); });
  expect(offline.error).toBeInstanceOf(ApiError);
  expect(await store.list(1)).toHaveLength(1);
  const over = await flushAnswers(store, 1, async () => { throw new ApiError(409, "This attempt has been submitted."); });
  expect(over.sent).toBe(0);
  expect(await store.list(1)).toHaveLength(0);
  // Nothing of the attempt is left on the phone.
  expect(kv.rows.size).toBe(0);
});
