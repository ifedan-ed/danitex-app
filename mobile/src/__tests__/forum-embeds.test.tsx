// A forum post's {{question N}}, {{reading N}} and {{video N}} lines: split
// from the text as the website splits them, and drawn as cards in the
// thread (a question as asked, a lesson and a video that open in the app).
import { fireEvent, render, screen } from "@testing-library/react-native";

import { durationText, splitEmbeds } from "@/features/learn/embeds";
import { PostBody } from "@/features/learn/PostBody";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (to: string) => mockPush(to) } }));

test("a post splits around the cards it shows, outside code", () => {
  expect(splitEmbeds("See this:\n\n{{question 12}}\n\nand read\n  {{ reading #3 }}  \n{{video 7}}\nthanks")).toEqual([
    { kind: "text", text: "See this:\n" },
    { kind: "question", id: 12 },
    { kind: "text", text: "\nand read" },
    { kind: "reading", id: 3 },
    { kind: "video", id: 7 },
    { kind: "text", text: "thanks" },
  ]);
  // Inside a code block, or inside a sentence, it is only text.
  expect(splitEmbeds("```\n{{question 12}}\n```")).toEqual([{ kind: "text", text: "```\n{{question 12}}\n```" }]);
  expect(splitEmbeds("try {{question 12}} now")).toEqual([{ kind: "text", text: "try {{question 12}} now" }]);
  expect(durationText(245)).toBe("4:05");
  expect(durationText(3727)).toBe("1:02:07");
});

const cards = {
  questions: { 12: { id: 12, stem: "What is the value of $x$ in $2x = 10$?", options: ["2", "5", "10"], type: "mcq", stem_image_key: null, stem_image_size: null,
    difficulty: null, practical: null, subject_id: 1, targets: null, topic_ids: null } },
  readings: { 3: { id: 3, subject_id: 1, title: "Simple equations", summary: "Solving for one unknown, step by step." } },
  videos: {},
} as unknown as Parameters<typeof PostBody>[0]["cards"];

test("the thread draws a question as asked, a lesson to open, and says when one is gone", async () => {
  await render(<PostBody body={"Stuck on this one:\n\n{{question 12}}\n\nThe lesson helped:\n{{reading 3}}\n{{question 99}}\n{{video 4}}"} cards={cards} />);
  expect(screen.getByText("Stuck on this one:")).toBeTruthy();
  // The question, with its options and never its answer.
  expect(screen.getByTestId("embed-question-12")).toBeTruthy();
  expect(screen.getByText("From the question bank")).toBeTruthy();
  expect(screen.getByText("5")).toBeTruthy();
  expect(screen.getByText("Try it yourself first: the answer is not shown here.")).toBeTruthy();
  // The lesson opens the app's lesson screen.
  expect(screen.getByText("Simple equations")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("embed-reading-3"));
  expect(mockPush).toHaveBeenCalledWith("/learn/lesson/3");
  // Cards the thread no longer carries.
  expect(screen.getByText("This question is not available any more.")).toBeTruthy();
  expect(screen.getByText("This video is not available any more.")).toBeTruthy();
  // The braces themselves are never shown.
  expect(screen.queryByText(/\{\{/)).toBeNull();
});
