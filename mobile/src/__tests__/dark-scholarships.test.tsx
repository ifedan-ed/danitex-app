// The scholarship screens and a tutor conversation in dark mode: each is
// drawn under a fixed scheme and its main surfaces and text take the dark
// palette's colours, while the same screen in light keeps the light ones.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import Scholarships from "@/app/(app)/scholarships";
import OrganisationPage from "@/app/(app)/scholarships/[org]";
import Winners from "@/app/(app)/scholarships/[org]/[programme]/winners";
import Sit from "@/app/(app)/scholarships/sit";
import TutorThread from "@/app/(app)/tutor/[id]";
import { palettes, SchemeProvider, type Scheme } from "@/lib/theme";

const slow = { timeout: 8000 };
jest.setTimeout(30_000);

// Each screen reads the params it needs from this one object.
const mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
}));
// The conversation itself is TutorChat's (tested on its own); the thread
// screen's head and its contents sheet are what is drawn here.
jest.mock("@/features/learn/TutorChat", () => ({
  threadKey: (id: number) => ["tutor", "conversation", id],
  TutorChat: () => null,
}));

const reply = (body: unknown, status = 200) => ({
  status, ok: status < 300, headers: new Headers({ "content-type": "application/json" }),
  json: async () => body, text: async () => JSON.stringify(body),
}) as unknown as Response;

const msg = (id: number, role: string, content: string) => ({ id, role, content, parts: [], created_at: "" });

beforeEach(() => {
  for (const k of Object.keys(mockParams)) delete mockParams[k];
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = new URL(String(url)).pathname;
    if (u === "/api/v1/me/scholarships") return reply({ registrations: [], announcements: [] });
    if (u === "/api/v1/scholarships/announcements") return reply([]);
    if (u === "/api/v1/scholarships") {
      return reply([{
        id: 1, slug: "stem-2027", name: "STEM 2027", organisation_slug: "acme", organisation_name: "Acme", logo_url: "",
        status: "closed", registration_closes_at: null, states: null, levels: ["primary"], mode: "online", selection: false, sits_from: null, sits_until: null,
      }]);
    }
    if (u === "/api/v1/s/acme") {
      return reply({ organisation: { name: "Acme", slug: "acme", logo_url: "", tagline: "Bright futures", website: "" }, programmes: [] });
    }
    if (u === "/api/v1/s/acme/stem-2027/winners") {
      return reply({ name: "STEM 2027", organisation: { name: "Acme" }, winners: [
        { name: "Ada O.", school: "Kings College", state: "Lagos", award: "Full award" },
        { name: "Bola A.", school: "", state: "Oyo", award: "Full award" },
      ] });
    }
    if (u === "/api/v1/scholarships/sit/start") {
      return reply({ name: "STEM 2027", minutes: 30, deadline: new Date(Date.now() + 30 * 60_000).toISOString(), now: new Date().toISOString(),
        sitting_key: "key-1", answers: {}, questions: [{ id: 12, stem: "Name the capital of Nigeria.", options: null, type: "fill_blank" }] }, 201);
    }
    if (u === "/api/v1/scholarships/sit/answers") return reply({ saved: true });
    if (u === "/api/v1/tutor/conversations/9") {
      return reply({ conversation: { id: 9, title: "Waves" }, messages: [msg(1, "user", "What is a wave?"), msg(2, "assistant", "A disturbance."), msg(3, "user", "And its speed?")] });
    }
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

async function show(ui: ReactElement, scheme: Scheme) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  const view = await render(
    <SafeAreaProvider initialMetrics={metrics}><SchemeProvider scheme={scheme}><QueryClientProvider client={client}>{ui}</QueryClientProvider></SchemeProvider></SafeAreaProvider>,
  );
  return async () => { await view.unmount(); client.clear(); };
}

for (const scheme of ["light", "dark"] as const) {
  const c = palettes[scheme];

  test(`${scheme}: an open programme's name and fact chips, and a closed one in the danger ink`, async () => {
    const close = await show(<Scholarships />, scheme);
    const card = await screen.findByTestId("programme-stem-2027", {}, slow);
    expect(within(card).getByText("STEM 2027")).toHaveStyle({ color: c.text });
    expect(within(card).getByText("Registration closed")).toHaveStyle({ color: c.dangerFg, backgroundColor: c.well });
    await close();
  });

  test(`${scheme}: the organisation's page`, async () => {
    mockParams.org = "acme";
    const close = await show(<OrganisationPage />, scheme);
    expect(await screen.findByText("Nothing is open just now.", {}, slow)).toHaveStyle({ color: c.muted });
    await close();
  });

  test(`${scheme}: the winners, each named in the text colour under a hairline`, async () => {
    Object.assign(mockParams, { org: "acme", programme: "stem-2027" });
    const close = await show(<Winners />, scheme);
    expect(await screen.findByText("Ada O.", {}, slow)).toHaveStyle({ color: c.text });
    expect(screen.getByText("Bola A.").parent).toHaveStyle({ borderTopColor: c.border });
    await close();
  });

  test(`${scheme}: a typed answer on the paper sits on the text field's ground`, async () => {
    mockParams.reference = "SCH-ABCD2345";
    const close = await show(<Sit />, scheme);
    await act(async () => { fireEvent.changeText(screen.getByTestId("sit-pin"), "123456"); });
    await act(async () => { fireEvent.press(screen.getByTestId("sit-start")); });
    const box = await screen.findByTestId("sit-typed", {}, slow);
    expect(box).toHaveStyle({ backgroundColor: c.input, color: c.text, borderColor: c.borderStrong });
    expect(box.props.placeholderTextColor).toBe(c.subtle);
    await close();
  });

  test(`${scheme}: a tutor conversation's contents list the questions in the text colour`, async () => {
    mockParams.id = "9";
    const close = await show(<TutorThread />, scheme);
    await act(async () => { fireEvent.press(await screen.findByTestId("tutor-contents", {}, slow)); });
    const sheet = await screen.findByTestId("tutor-contents-sheet", {}, slow);
    expect(within(sheet).getByText("And its speed?")).toHaveStyle({ color: c.text });
    expect(within(sheet).getByTestId("tutor-turn-3")).toHaveStyle({ borderBottomColor: c.border });
    await close();
  });
}
