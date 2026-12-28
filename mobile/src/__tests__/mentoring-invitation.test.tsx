// A new mentoring is an invitation the scholar answers in the app
// (security review 2026-11-16, item 5; docs/mentoring.md, "The scholar
// accepts"): until they accept there is no conversation, meeting or
// pathway; declining asks once more; the mentor sees that it waits.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import MentorshipScreen from "@/app/(app)/mentoring/[id]/index";
import { configure } from "@/api/client";
import { answerBadge } from "@/features/mentoring/rules";

const slow = { timeout: 8000 };
// The first render loads the screen and its parts: slow on a shared machine.
jest.setTimeout(30_000);

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: "3" }),
  useNavigation: () => ({ setOptions: jest.fn() }),
}));

type Sent = { url: string; method: string };
let sent: Sent[];
let ended: unknown = null;
let side: "scholar" | "mentor" | "manager";
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

const mentorship = (over: object = {}) => ({
  id: 3, side, active: true, organisation: { slug: "delta", name: "Delta Foundation" }, programme: "Delta Scholars 2027", candidate_id: 11,
  scholar: "Chidi Okafor", mentor: { id: 5, name: "Ada Nwosu" }, assigned_at: "2026-11-11T09:00:00Z", end_reason: "", scholar_answer: "invited",
  can: { answer: side === "scholar", message: false, book: false, edit_pathway: false, tick_steps: false },
  meetings: [], pathway: { interests: [], courses: [], careers: [], summary: "", updated_by: "", steps: [] }, managers: [], ...over,
});

beforeEach(() => {
  sent = [];
  ended = null;
  side = "scholar";
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    sent.push({ url: u, method });
    if (u.endsWith("/mentoring/3") && method === "GET") return reply(mentorship());
    if (u.endsWith("/mentoring/3/accept") && method === "POST") return reply(mentorship({ scholar_answer: "accepted",
      can: { answer: false, message: true, book: false, edit_pathway: false, tick_steps: true } }));
    if (u.endsWith("/mentoring/3/decline") && method === "POST") return reply(mentorship({ scholar_answer: "declined", active: false,
      end_reason: "The scholar declined mentoring", can: { answer: false, message: false, book: false, edit_pathway: false, tick_steps: false } }));
    if (u.endsWith("/mentoring/3/leave") && method === "POST") return reply(mentorship({ scholar_answer: "accepted", active: false,
      end_reason: "The scholar ended the mentoring", can: { answer: false, message: false, book: false, edit_pathway: false, tick_steps: false, end: false, leave: false } }));
    if (u.endsWith("/mentoring/3/messages")) return reply({ read_only: false, messages: [] });
    if (u.endsWith("/orgs/delta/mentoring/assignments/3/end") && method === "POST") { ended = JSON.parse(String(init?.body)); return reply(null, 204); }
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

async function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  const view = await render((
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <QueryClientProvider client={client}><MentorshipScreen /></QueryClientProvider>
    </SafeAreaProvider>
  ));
  return async () => { await view.unmount(); client.clear(); };
}

test("the badge says Invitation to the scholar, Invited to the others, Declined, and nothing once accepted", () => {
  expect(answerBadge("invited", "scholar")).toEqual({ label: "Invitation", tone: "brand" });
  expect(answerBadge("invited", "mentor")).toEqual({ label: "Invited", tone: "warn" });
  expect(answerBadge("declined", "scholar")).toEqual({ label: "Declined", tone: "danger" });
  expect(answerBadge("accepted", "scholar")).toBeNull();
});

test("the scholar sees the invitation, not the conversation, and accepts", async () => {
  const done = await show();
  expect(await screen.findByText("Delta Foundation invites you to mentoring", {}, slow)).toBeTruthy();
  expect(screen.getByText("Invitation")).toBeTruthy();
  expect(screen.queryByText("Conversation")).toBeNull();
  expect(screen.queryByLabelText("Write to Ada Nwosu")).toBeNull();
  await fireEvent.press(screen.getByTestId("mentoring-accept"));
  await waitFor(() => expect(sent.some((s) => s.method === "POST" && s.url.endsWith("/mentoring/3/accept"))).toBe(true), slow);
  // Accepted: the conversation is open to write in.
  expect(await screen.findByLabelText("Write to Ada Nwosu", {}, slow)).toBeTruthy();
  expect(screen.getByText("Conversation")).toBeTruthy();
  await done();
});

test("declining asks once more before it tells the API", async () => {
  const done = await show();
  await fireEvent.press(await screen.findByTestId("mentoring-decline", {}, slow));
  expect(sent.some((s) => s.method === "POST")).toBe(false);
  expect(screen.getByText("Decline this mentoring? Delta Foundation is told.")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("mentoring-decline-sure"));
  await waitFor(() => expect(sent.some((s) => s.method === "POST" && s.url.endsWith("/mentoring/3/decline"))).toBe(true), slow);
  expect(await screen.findByText("Ended: The scholar declined mentoring", {}, slow)).toBeTruthy();
  await done();
});

test("the mentor sees that it waits for the scholar, and nothing to do", async () => {
  side = "mentor";
  const done = await show();
  expect(await screen.findByText("Waiting for Chidi Okafor to accept.", {}, slow)).toBeTruthy();
  expect(screen.getByText("Invited")).toBeTruthy();
  expect(screen.queryByTestId("mentoring-leave")).toBeNull();
  expect(screen.queryByTestId("mentoring-accept")).toBeNull();
  expect(screen.queryByText("Conversation")).toBeNull();
  await done();
});

// A manager ends a mentoring (docs/mentoring.md, "Ending a mentoring"): the
// one sheet with its reason, the API told once.
test("a manager ends the mentoring with a reason, in one step", async () => {
  side = "manager";
  const can = { answer: false, message: false, book: true, edit_pathway: true, tick_steps: true, end: true };
  const base = globalThis.fetch;
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    if (String(url).endsWith("/mentoring/3") && (init?.method ?? "GET") === "GET") return reply(mentorship({ scholar_answer: "accepted", can, ...(ended ? { active: false, end_reason: "Finished", can: { ...can, end: false } } : {}) }));
    return base(url, init);
  }) as typeof fetch;
  const done = await show();
  await fireEvent.press(await screen.findByTestId("mentoring-end", {}, slow));
  const sure = screen.getByTestId("mentoring-end-sure");
  // No reason, no ending.
  expect(sure.props.accessibilityState.disabled).toBe(true);
  await fireEvent.changeText(screen.getByTestId("mentoring-end-reason"), " Finished ");
  await fireEvent.press(screen.getByTestId("mentoring-end-sure"));
  await waitFor(() => expect(ended).toEqual({ reason: "Finished" }), slow);
  expect(await screen.findByText("Ended: Finished", {}, slow)).toBeTruthy();
  expect(screen.queryByTestId("mentoring-end")).toBeNull();
  await done();
});

test("the scholar ends their own mentoring, after one more tap", async () => {
  const base = globalThis.fetch;
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    if (String(url).endsWith("/mentoring/3") && (init?.method ?? "GET") === "GET") return reply(mentorship({ scholar_answer: "accepted",
      can: { answer: false, message: true, book: false, edit_pathway: false, tick_steps: true, end: false, leave: true } }));
    return base(url, init);
  }) as typeof fetch;
  const done = await show();
  await fireEvent.press(await screen.findByTestId("mentoring-leave", {}, slow));
  expect(sent.some((s) => s.method === "POST")).toBe(false);
  expect(screen.queryByTestId("mentoring-end-reason")).toBeNull();
  await fireEvent.press(screen.getByTestId("mentoring-leave-sure"));
  await waitFor(() => expect(sent.filter((s) => s.method === "POST").map((s) => s.url)).toEqual([expect.stringMatching(/\/mentoring\/3\/leave$/)]), slow);
  expect(await screen.findByText("Ended: The scholar ended the mentoring", {}, slow)).toBeTruthy();
  expect(screen.queryByTestId("mentoring-leave")).toBeNull();
  await done();
});

test("the mentor has no End mentoring", async () => {
  side = "mentor";
  const done = await show();
  expect(await screen.findByText("Waiting for Chidi Okafor to accept.", {}, slow)).toBeTruthy();
  expect(screen.queryByTestId("mentoring-end")).toBeNull();
  await done();
});
