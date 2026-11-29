// The live chat's bookkeeping: messages merged once and in order, the next
// poll after the newest, and polling slower behind other apps.
import { lastID, mergeMessages, pollEvery, type LiveMessage } from "@/features/shared/help";

const m = (id: number, body = `m${id}`): LiveMessage => ({ id, author: "support", name: "Ngozi", body, created_at: "2026-11-11T10:00:00Z" });

test("messages are merged once, in order, a later copy replacing the earlier", () => {
  const merged = mergeMessages([m(1), m(3)], [m(2), m(3, "edited")]);
  expect(merged.map((x) => x.id)).toEqual([1, 2, 3]);
  expect(merged[2].body).toBe("edited");
  expect(lastID(merged)).toBe(3);
  expect(lastID([])).toBe(0);
});

test("polls often in front, rarely behind", () => {
  expect(pollEvery(true)).toBeLessThan(pollEvery(false));
});
