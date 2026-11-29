// What the tutor is asked from "Ask about this" and a long-pressed
// paragraph: the website's wording and limits (web/src/tutor/ask.test.ts),
// and how a text is cut into the paragraphs a long press picks from.
import { aboutQuestion, bodyOf, maxQuote, paragraphs, prefill, tidyQuote } from "@/features/learn/ask";

test("fills the box with a question the learner can send or change", () => {
  expect(prefill({ questionId: 12 })).toMatch(/^Can you explain this question further\?/);
  expect(prefill({ questionId: 12, quote: "the gradient is the acceleration" }))
    .toBe("Can you explain this part of the explanation more simply: “the gradient is the acceleration”?");
  expect(prefill({ quote: "a part of a whole", where: "the lesson “Fractions”" }))
    .toBe("Can you explain this in the lesson “Fractions” more simply: “a part of a whole”?");
  expect(prefill({ questionId: 1, quote: "x".repeat(400) })).toContain("…”");
});

test("writes a quote's maths in Unicode in the box, but sends it as stored", () => {
  const a = { questionId: 3, quote: "so $x^2 = 4$ here" };
  expect(prefill(a)).not.toContain("$");
  expect(bodyOf(a)).toEqual({ question_id: 3, quote: "so $x^2 = 4$ here" });
});

test("sends the question and the passage, nothing empty", () => {
  expect(bodyOf({ questionId: 12, quote: "why" })).toEqual({ question_id: 12, quote: "why" });
  expect(bodyOf({ quote: "why" })).toEqual({ quote: "why" });
  expect(bodyOf({})).toEqual({});
});

test("keeps a passage to one line, cut on a word at the API's limit", () => {
  expect(tidyQuote("  a\n\n b\tc ")).toBe("a b c");
  const long = tidyQuote("word ".repeat(400));
  expect(long.length).toBeLessThanOrEqual(maxQuote);
  expect(long.endsWith("word…")).toBe(true);
});

test("cuts a text into paragraphs, keeping a display formula whole", () => {
  expect(paragraphs("One.\n\nTwo\nlines.\n\n\nThree.")).toEqual(["One.", "Two\nlines.", "Three."]);
  expect(paragraphs("Before.\n\n$$\na = b\n\nc = d\n$$\n\nAfter.")).toEqual(["Before.", "$$\na = b\n\nc = d\n$$", "After."]);
  expect(paragraphs("- a\n- b")).toEqual(["- a\n- b"]);
  expect(paragraphs("  \n\n")).toEqual([]);
});

test("describes a bank question for the API and the sheet", () => {
  expect(aboutQuestion(5, { stem: "What is 2 + 2?", subject_id: 7 }, "3", "4"))
    .toEqual({ questionId: 5, subjectId: 7, stem: "What is 2 + 2?", answer: "3", correctAnswer: "4" });
  expect(aboutQuestion(5, { stem: "s" }, undefined, null).subjectId).toBeUndefined();
});
