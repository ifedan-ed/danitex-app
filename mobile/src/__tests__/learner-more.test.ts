// The rules behind mentoring, library highlights and what follows an
// explanation (features/mentoring, features/learn/highlights,
// features/prep/explaining).
import { byChapter } from "@/features/learn/highlights";
import { byDay, initials, lagosShort, splitMeetings, type Meeting } from "@/features/mentoring/rules";
import { discussionsLabel, videoLines } from "@/features/prep/explaining";

test("times in Nigeria, initials and a step's day", () => {
  // 14:00 UTC is 3 pm in Lagos.
  expect(lagosShort("2026-11-20T14:00:00Z")).toBe("Fri 20 Nov, 3:00 pm");
  expect(lagosShort(null)).toBe("—");
  expect(initials("Chiamaka Okafor Eze")).toBe("CO");
  expect(byDay("2026-11-20")).toBe("By 20 November 2026");
  expect(byDay(undefined)).toBeUndefined();
});

test("meetings to come are split from the rest, soonest first", () => {
  const m = (id: number, ends: string, status: Meeting["status"] = "scheduled") => ({ id, ends_at: ends, status }) as Meeting;
  // The API lists the newest first.
  const list = [m(3, "2026-12-01T10:00:00Z"), m(2, "2026-11-25T10:00:00Z"), m(4, "2026-11-30T10:00:00Z", "cancelled"), m(1, "2026-11-01T10:00:00Z")];
  const { upcoming, past } = splitMeetings(list, Date.parse("2026-11-20T00:00:00Z"));
  expect(upcoming.map((x) => x.id)).toEqual([2, 3]);
  expect(past.map((x) => x.id)).toEqual([4, 1]);
});

test("a book's highlights by chapter, in reading order", () => {
  // As the API lists them: by chapter, then where they are in the text, one that could not be placed last.
  const h = (id: number, chapter: number, word?: number) => ({ id, chapter_index: chapter, quote: "q", colour: "yellow" as const, created_at: "",
    ...(word === undefined ? {} : { anchor: { start_block: 0, start_word: word, end_block: 0, end_word: word + 2 } }) });
  const contents = [{ index: 1, heading: "Okonkwo", slug: "okonkwo" }, { index: 2, heading: "Umuofia", slug: "umuofia" }];
  const groups = byChapter([h(2, 1, 90), h(3, 2, 10), h(1, 2, 50), h(5, 2), h(4, 7, 0)], contents);
  expect(groups.map((g) => [g.heading, g.slug, g.marks.map((x) => x.id)])).toEqual([
    ["Okonkwo", "okonkwo", [2]], ["Umuofia", "umuofia", [3, 1, 5]], ["Chapter 7", null, [4]],
  ]);
});

test("after an explanation: the question's own videos, then at most two topics that have one", () => {
  const v = (id: number) => ({ id }) as never;
  const lines = videoLines({ question: [v(1)], topics: [
    { topic_id: 1, topic_name: "Waves", videos: [] }, { topic_id: 2, topic_name: "Sound", videos: [v(2)] },
    { topic_id: 3, topic_name: "Light", videos: [v(3)] }, { topic_id: 4, topic_name: "Optics", videos: [v(4)] }] });
  expect(lines.own).toHaveLength(1);
  expect(lines.topics.map((t) => t.topic_name)).toEqual(["Sound", "Light"]);
  expect(videoLines(undefined)).toEqual({ own: [], topics: [] });
  expect(discussionsLabel(1)).toBe("Discussions about this question (1 thread)");
  expect(discussionsLabel(3)).toBe("Discussions about this question (3 threads)");
});
