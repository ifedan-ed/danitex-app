// Three things found while photographing the apps for the App Store:
// every key point is a bullet (one without maths showed a literal "- "),
// a title with maths reads as words in a header (a lab's "$g$" showed its
// dollars), and a person can block another from a post and undo it in
// their account (Apple's guideline 1.2).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import Blocked from "@/app/(app)/account/blocked";
import { configure } from "@/api/client";
import type { ForumPost } from "@/api/learn";
import type { Session } from "@/api/prep";
import { ScreenHead } from "@/components/Screen";
import { Row, ToastHost } from "@/components/ui";
import { PostActions } from "@/features/learn/ForumParts";
import { Player } from "@/features/prep/Player";
import { keyPoint, RevealPanel } from "@/features/prep/QuestionView";

const slow = { timeout: 8000 };

jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));

type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

beforeEach(() => {
  sent = [];
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    sent.push({ url: u, method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : null });
    if (u.endsWith("/forums/me/blocks")) return reply([{ name: "Pat P.", handle: "patp", team: false, kind: "block", at: new Date().toISOString() }]);
    if (u.endsWith("/forums/people/patp/block")) return reply({ ok: true });
    if (u.endsWith("/clock")) return reply({ ends_at: null, heartbeat_seconds: 30, left_seconds: null, pausable: true, pauses_left: 3, running: true, server_now: new Date().toISOString(), used_seconds: 4 });
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

function wrap(ui: React.ReactElement) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ToastHost>{ui}</ToastHost></QueryClientProvider>;
}

test("every key point is a bullet, with maths or without", async () => {
  const reveal = { correct_answer: "B", explanation: "", key_points: ["Weight acts downwards.", "Use $g = 10$ here.", "- Typed with its own dash."],
    option_explanations: {}, explanation_image_key: null, explanation_image_size: null, practical: null };
  await render(<RevealPanel reveal={reveal as never} correct given="B" />);
  expect(screen.getAllByTestId("key-point")).toHaveLength(3);
  expect(screen.getAllByText("•")).toHaveLength(3);
  // The words alone, never "- Weight acts downwards."
  expect(screen.getByText("Weight acts downwards.")).toBeTruthy();
  expect(screen.getByText("Typed with its own dash.")).toBeTruthy();
  expect(screen.queryByText(/^- /)).toBeNull();
  expect(keyPoint("• - Twice marked")).toBe("Twice marked");
  expect(keyPoint("-5 is negative")).toBe("-5 is negative");
});

test("a title with maths reads as words in a header and in a list", async () => {
  await render(<><ScreenHead title="Measuring $g$ with a pendulum" /><Row title="Practicals: $v^2 = u^2 + 2as$" sub="costs $5 and $10" /></>);
  expect(screen.getByText("Measuring g with a pendulum")).toBeTruthy();
  expect(screen.getByText("Practicals: v² = u² + 2as")).toBeTruthy();
  // Prices are not maths.
  expect(screen.getByText("costs $5 and $10")).toBeTruthy();
});

test("the lab player's header shows a lab's title without its dollars", async () => {
  const session = {
    id: 7, kind: "standard", mode: "practice", title: "Determination of $g$ using a simple pendulum",
    questions: [{ id: 1, answer: null, correct: null, flagged: false, bookmarked: false, group: null, reveal: null,
      question: { type: "mcq", stem: "What is 7 + 5?", options: ["10", "12"], subject_id: 1, difficulty: null, stem_image_key: null, stem_image_size: null, targets: [], topic_ids: [], practical: null } }],
    groups: [], sections: [], position: null, finished_at: null, created_at: "", ends_at: null, server_now: new Date().toISOString(),
    time_limit_seconds: null, filters: null, blueprint_id: null, pack_id: null, pack_version: null, sat: null,
    clock: { ends_at: null, heartbeat_seconds: 30, left_seconds: null, pausable: true, pauses_left: 3, running: true, server_now: new Date().toISOString(), used_seconds: 0 },
  } as unknown as Session;
  await render(wrap(<Player session={session} />));
  expect(screen.getByText("Determination of g using a simple pendulum")).toBeTruthy();
  expect(screen.queryByText(/\$g\$/)).toBeNull();
});

const post = (extra: Partial<ForumPost>): ForumPost => ({ id: 5, author: { name: "Pat P.", handle: "patp", team: false }, opening: false, body: "Rude words", state: "visible",
  score: 0, voted: false, muted: "", mine: false, accepted: false, created_at: new Date().toISOString(), can_edit: false, can_delete: false, ...extra }) as ForumPost;

test("someone else's post offers Block, which asks first and then tells the server", async () => {
  await render(wrap(<PostActions p={post({})} threadId={3} title="A thread" />));
  await fireEvent.press(screen.getByTestId("post-more-5"));
  expect(screen.getByText("Report this post")).toBeTruthy();
  await fireEvent.press(screen.getByText("Block Pat P."));
  expect(screen.getByText("Block Pat P.?")).toBeTruthy();
  // Nothing asked of the forum yet (the player's clock, from the test before, may still come in).
  expect(sent.filter((s) => s.url.includes("/forums/"))).toHaveLength(0);
  await fireEvent.press(screen.getByTestId("block-confirm"));
  await waitFor(() => expect(sent.find((s) => s.method === "PUT")).toMatchObject({ url: "https://app.danitex.org/api/v1/forums/people/patp/block", body: { kind: "block" } }), slow);
});

test("one's own post offers no Block", async () => {
  await render(wrap(<PostActions p={post({ mine: true, can_edit: true, can_delete: true })} threadId={3} title="A thread" />));
  await fireEvent.press(screen.getByTestId("post-more-5"));
  expect(screen.getByText("Edit your post")).toBeTruthy();
  expect(screen.queryByText(/^Block/)).toBeNull();
});

test("Blocked people lists them and undoes a block", async () => {
  await render(wrap(<Blocked />));
  expect(await screen.findByText("Pat P.", {}, slow)).toBeTruthy();
  expect(screen.getByText("@patp · blocked just now")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("unblock-patp"));
  await waitFor(() => expect(sent.some((s) => s.method === "DELETE" && s.url.endsWith("/forums/people/patp/block"))).toBe(true), slow);
});
