/* eslint-disable @typescript-eslint/no-require-imports -- a jest.mock factory runs before imports, so it must require */
// The atlas's quiz and flashcard rules (web/src/atlas/study.test.ts,
// ported), then the phone's drawing and quiz as a learner meets them: a
// pin tapped, a spot tapped right and wrong, and the result kept.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { api } from "@/api/client";
import { AtlasFigure } from "@/features/labs/atlas/AtlasFigure";
import { Guide } from "@/features/labs/atlas/Guide";
import { Quiz } from "@/features/labs/atlas/Quiz";
import { comesBack, dealt, nextDue, percent, quizOrder, shuffled, type AtlasCard } from "@/features/labs/atlas/study";
import { systems } from "@/features/labs/atlas/systems";

jest.mock("@/features/labs/atlas/systems", () => {
  const fs = require("fs");
  const path = require("path");
  const dir = path.resolve(process.cwd(), "../web/src/atlas/content");
  const { orderSystems: order } = require("@/features/labs/atlas/order");
  const list = order(fs.readdirSync(dir).filter((f: string) => f.endsWith(".json")).map((f: string) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))));
  return { systems: list, systemOf: (id: string) => list.find((s: { id: string }) => s.id === id) };
});

const heart = systems.find((s) => s.id === "circulatory")!;
const parts = heart.figures[0]!.parts;
const card = (part_id: string, due_at: string, over: Partial<AtlasCard> = {}): AtlasCard => ({
  part_id, system_id: "circulatory", ease: 2.5, interval_days: 3, reps: 2, lapses: 0, reviews: 2, last_grade: "good", due_at, reviewed_at: "2026-11-01T08:00:00Z", ...over,
});

describe("the atlas quiz", () => {
  it("asks every part once, in an order the seed fixes", () => {
    const a = quizOrder(parts, 7);
    expect(a).toHaveLength(parts.length);
    expect(new Set(a.map((p) => p.id)).size).toBe(parts.length);
    expect(quizOrder(parts, 7).map((p) => p.id)).toEqual(a.map((p) => p.id));
    expect(quizOrder(parts, 8).map((p) => p.id)).not.toEqual(a.map((p) => p.id));
  });
  it("goes over only the missed parts when asked", () => {
    expect(quizOrder(parts, 1, ["aorta", "septum"]).map((p) => p.id).sort()).toEqual(["aorta", "septum"]);
    expect(shuffled([1, 2, 3, 4, 5], 3).sort()).toEqual([1, 2, 3, 4, 5]);
  });
  it("rounds a percent down, as the server does", () => {
    expect(percent(13, 16)).toBe(81);
    expect(percent(0, 0)).toBe(0);
  });
});

describe("the atlas flashcards", () => {
  const now = new Date("2026-11-11T09:00:00Z");
  it("deals the cards due now, soonest first, then the parts never reviewed; one not yet due waits", () => {
    const cards = [card("aorta", "2026-11-10T09:00:00Z"), card("septum", "2026-11-09T09:00:00Z"), card("left-atrium", "2026-11-20T09:00:00Z")];
    const ids = dealt(parts, cards, now).map((p) => p.id);
    expect(ids.slice(0, 2)).toEqual(["septum", "aorta"]);
    expect(ids).not.toContain("left-atrium");
    expect(ids).toHaveLength(parts.length - 1);
    expect(nextDue(parts, cards)?.toISOString()).toBe("2026-11-09T09:00:00.000Z");
    expect(nextDue(parts, [])).toBeNull();
  });
  it("says when a card comes back", () => {
    expect(comesBack(card("aorta", "", { last_grade: "again", interval_days: 0 }))).toBe("in 10 minutes");
    expect(comesBack(card("aorta", "", { interval_days: 1 }))).toBe("tomorrow");
    expect(comesBack(card("aorta", "", { interval_days: 4 }))).toBe("in 4 days");
  });
});

describe("the drawing on the phone", () => {
  const figure = heart.figures[0]!;
  it("numbers a pin for every part shown, and a tap chooses it", async () => {
    const chose = jest.fn();
    await render(<AtlasFigure figure={figure} marks="pins" onSelect={chose} still />);
    for (const p of figure.parts) expect(screen.getByLabelText(p.name)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(figure.parts[2]!.name));
    expect(chose).toHaveBeenCalledWith(figure.parts[2]!.id);
  });
  it("leaves out a hidden layer's parts", async () => {
    const layer = figure.parts[0]!.layer;
    await render(<AtlasFigure figure={figure} marks="pins" hidden={new Set([layer])} still />);
    for (const p of figure.parts) expect(screen.queryByLabelText(p.name) === null).toBe(p.layer === layer);
  });
  it("names no part in the quiz: its spots are only numbered", async () => {
    await render(<AtlasFigure figure={figure} marks="spots" onSelect={() => {}} still />);
    expect(screen.queryByLabelText(figure.parts[0]!.name)).toBeNull();
    expect(screen.getByLabelText("Spot 1")).toBeTruthy();
  });
});

describe("the quiz on the phone", () => {
  const wrap = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>{children}</QueryClientProvider>
  );
  afterEach(() => jest.restoreAllMocks());

  it("marks a tap right or wrong, and keeps the result at the end", async () => {
    const figure = heart.figures.find((f) => f.parts.length <= 11) ?? heart.figures[0]!;
    const post = jest.spyOn(api, "post").mockResolvedValue({ id: 1, created_at: "", new_best: true, percent: 0, previous_best: null } as never);
    await render(<Quiz system={heart} figure={figure} width={390} seed={5} />, { wrapper: wrap });
    const order = quizOrder(figure.parts, 5);
    // The first answered right, the second wrong (the first part's spot), the rest right.
    for (const [i, p] of order.entries()) {
      expect(screen.getByTestId("atlas-ask")).toHaveTextContent(new RegExp(p.name, "i"));
      const tapped = i === 1 ? order[0]! : p;
      await fireEvent.press(screen.getByTestId(`spot-${tapped.id}`));
      expect(screen.getByText(i === 1 ? /^Not quite/ : /^Right\.$/)).toBeTruthy();
      await fireEvent.press(screen.getByTestId("atlas-next"));
    }
    await waitFor(() => expect(post).toHaveBeenCalledWith("/api/v1/atlas/quiz-attempts", expect.objectContaining({
      system_id: "circulatory", figure_id: figure.id, mode: "tap", score: order.length - 1, total: order.length, missed: [order[1]!.id],
    })));
    expect(screen.getByTestId("atlas-result")).toBeTruthy();
    expect(screen.getByText(`${order.length - 1} of ${order.length}`)).toBeTruthy();
    // Going over the one missed asks only that one.
    await fireEvent.press(screen.getByText("Try the ones I missed"));
    expect(screen.getByText(/Question 1 of 1/)).toBeTruthy();
  });
});

// The guide under the drawing (Guide.tsx): a section of cards at a time, a
// part's chip that shows it on the drawing, the check, and Read it all.
describe("the atlas guide", () => {
  it("shows one section, a part from a card, a checked answer, the next section and the whole write-up", async () => {
    const shown: string[] = [];
    await render(<Guide system={heart} onShowPart={(p) => shown.push(p)} focus={null} />);
    const first = heart.guide.sections[0]!;
    expect(screen.getByText(first.title)).toBeTruthy();
    const link = first.cards.flatMap((c) => c.links ?? [])[0]!;
    const name = heart.figures.flatMap((f) => f.parts).find((p) => p.id === link.part)!.name;
    await fireEvent.press(screen.getAllByLabelText(`${name}: show it on the drawing`)[0]!);
    expect(shown).toEqual([link.part]);
    const q = first.check[0]!;
    await fireEvent.press(screen.getByText(q.options[q.answer]!));
    expect(screen.getByText(q.why, { exact: false })).toBeTruthy();
    await fireEvent.press(screen.getByTestId("guide-next"));
    expect(screen.getByText(heart.guide.sections[1]!.title)).toBeTruthy();
    await fireEvent.press(screen.getByText("Read it all"));
    for (const s of heart.guide.sections) expect(screen.getByText(s.title)).toBeTruthy();
  });
});
