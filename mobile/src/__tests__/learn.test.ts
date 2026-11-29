// The learning side's pure parts: a lesson split for the reader, videos'
// sizes on mobile data, the tutor's stream, the inbox's pages and times.
import { groupByTopic, headings, readingKey, readingMinutes, segments } from "@/features/learn/reading";
import { applyEvent, parseEvents, startDraft, turnLabel } from "@/features/learn/tutorStream";
import { duration, qualities, renditionUrl, sourceFor, startQuality } from "@/features/learn/video";
import { joinPages, nextBefore } from "@/features/shared/inbox";
import { when } from "@/features/shared/when";
import type { InboxPage, ReadingSummary, Topic, Video } from "@/api/learn";
import { sentenceAt } from "@/features/learn/listen";
import { plainMath, plainTeX, plainTitle } from "@/features/shared/plainMath";

const lesson = `> **Sample.** Made up.

## Same denominators

Add the tops: $\\frac{1}{5}$.

| Fraction | Decimal |
| --- | --- |
| $\\frac{1}{2}$ | 0.5 |
| a \\| b | 0.25 |

![A pie cut in four](readings/${"a".repeat(64)}.png)

\`\`\`
## not a heading
\`\`\`

### Check`;

test("a lesson splits into text, quote, table, picture and code", () => {
  const s = segments(lesson);
  expect(s.map((x) => x.t)).toEqual(["quote", "text", "table", "picture", "code", "text"]);
  const table = s[2] as { head: string[]; rows: string[][] };
  expect(table.head).toEqual(["Fraction", "Decimal"]);
  expect(table.rows[1]).toEqual(["a | b", "0.25"]);
  expect(s[3]).toMatchObject({ t: "picture", alt: "A pie cut in four" });
});

test("contents list ## and ### outside code", () => {
  expect(headings(lesson)).toEqual([{ level: 2, text: "Same denominators" }, { level: 3, text: "Check" }]);
});

test("only a reading's own pictures are shown", () => {
  expect(readingKey(`readings/${"b".repeat(64)}.webp`)).toBe(true);
  expect(readingKey("https://evil.example/x.png")).toBe(false);
});

test("lessons group under their topics in tree order, none lost", () => {
  const topics = [
    { id: 2, name: "Fractions", parent_id: 1 }, { id: 1, name: "Number", parent_id: null }, { id: 3, name: "Empty", parent_id: null },
  ] as Topic[];
  const r = (id: number, topic_id: number) => ({ id, topic_id, title: `L${id}` }) as ReadingSummary;
  const g = groupByTopic(topics, [r(1, 2), r(2, 1), r(3, 99)]);
  expect(g.map((x) => x.path)).toEqual(["Number", "Number › Fractions", "Other lessons"]);
  expect(readingMinutes("word ".repeat(450))).toBe(2);
});

const hls = { playback: "hls", hls_url: "https://v.danitex.org/v/9.sig/uid/abcd/master.m3u8", hls_levels: [360, 1080, 720, 480], player_url: "" } as unknown as Video;

test("mobile data starts at 360p; Wi-Fi lets the phone choose", () => {
  expect(qualities(hls)).toEqual(["auto", 1080, 720, 480, 360]);
  expect(startQuality(hls, true)).toBe(360);
  expect(startQuality(hls, false)).toBe("auto");
  expect(startQuality(hls, true, 720)).toBe(720);
  expect(sourceFor(hls, true)).toEqual({ kind: "hls", url: "https://v.danitex.org/v/9.sig/uid/abcd/master_360p.m3u8", quality: 360 });
  expect(sourceFor(hls, false)).toMatchObject({ url: hls.hls_url, quality: "auto" });
  expect(renditionUrl("https://x/a.mp4", 360)).toBeNull();
});

test("an original plays as is; a Stream video opens its own player; nothing plays yet", () => {
  expect(sourceFor({ playback: "original", original_url: "https://x/video.mp4" } as Video, true)).toMatchObject({ kind: "original" });
  expect(sourceFor({ playback: "stream", player_url: "https://iframe" } as Video, true)).toEqual({ kind: "stream", url: "https://iframe" });
  expect(sourceFor({ player_url: "" } as Video, true)).toEqual({ kind: "none" });
  expect(duration(125)).toBe("2:05");
  expect(duration(3723)).toBe("1:02:03");
});

test("the tutor's events, across chunks", () => {
  const first = parseEvents('event: text\ndata: {"text":"Hel"}\n\nevent: te');
  expect(first.events).toEqual([{ event: "text", data: { text: "Hel" } }]);
  const second = parseEvents(`${first.rest}xt\ndata: {"text":"lo"}\n\nevent: tool\ndata: {"name":"plot","label":"Drawing the graph…"}\n\n`);
  let d = startDraft("hi");
  for (const e of [...first.events, ...second.events]) d = applyEvent(d, e);
  expect(d.text).toBe("Hello");
  expect(d.working).toBe("Drawing the graph…");
  expect(parseEvents("event: text\ndata: {bad\n\n").events).toEqual([]);
  expect(turnLabel("a ".repeat(60))).toMatch(/…$/);
});

test("inbox pages join without repeats, and say what comes next", () => {
  const n = (id: number) => ({ id, title: `n${id}`, body: "", kind: "notice", link: "/", created_at: "" });
  const p1 = { notices: [n(9), n(8)], more: true, unread: 1 } as InboxPage;
  const p2 = { notices: [n(8), n(7)], more: false, unread: 1 } as InboxPage;
  expect(joinPages([p1, p2]).map((x) => x.id)).toEqual([9, 8, 7]);
  expect(nextBefore(p1)).toBe(8);
  expect(nextBefore(p2)).toBeUndefined();
});

test("times as people say them", () => {
  const now = Date.parse("2026-11-11T12:00:00Z");
  expect(when("2026-11-11T11:59:30Z", now)).toBe("just now");
  expect(when("2026-11-11T11:30:00Z", now)).toBe("30 min ago");
  expect(when("2026-11-10T09:00:00Z", now)).toBe("yesterday");
  expect(when("2025-03-02T09:00:00Z", now)).toBe("2 Mar 2025");
});


test("the sentence being read aloud", () => {
  const s = [{ start_ms: 0, end_ms: 900, plain: "One." }, { start_ms: 1000, end_ms: 1800, plain: "Two." }, { start_ms: 2000, end_ms: 2600, plain: "Three." }];
  expect(sentenceAt(s, 500)?.plain).toBe("One.");
  expect(sentenceAt(s, 950)?.plain).toBe("One.");
  expect(sentenceAt(s, 2100)?.plain).toBe("Three.");
  expect(sentenceAt([], 10)).toBeNull();
});


test("maths in a one-line excerpt reads in Unicode", () => {
  expect(plainMath("I keep getting $\\frac{2}{5}$ not $x^2$")).toBe("I keep getting 2/5 not x²");
  expect(plainMath("costs $5 and $10")).toBe("costs $5 and $10");
  // \dfrac as \frac, a side of more than one term in brackets, an arrow's words kept.
  expect(plainTeX("\\dfrac{1}{t}")).toBe("1/t");
  expect(plainTeX("\\dfrac{\\text{final mass} - \\text{initial mass}}{\\text{initial mass}} \\times 100"))
    .toBe("(final mass − initial mass)/(initial mass) × 100");
  expect(plainTeX("A \\xrightarrow{\\text{light}} B")).toBe("A → (light) B");
  // A title for a header: maths as words, and a title without any untouched
  // (its asterisks and underscores are not markup to drop).
  expect(plainTitle("Determination of $g$ using a simple pendulum")).toBe("Determination of g using a simple pendulum");
  expect(plainTitle("Finding \\(\\pi\\) by measuring")).toBe("Finding π by measuring");
  expect(plainTitle("JSS 1 *revised* fees_2026")).toBe("JSS 1 *revised* fees_2026");
});

