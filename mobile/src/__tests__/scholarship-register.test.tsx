// Registering for a scholarship in the app. Turnstile is for people who
// are not signed in (the owner, 2026-11-12) and the app is always signed in:
// even where the deployment has a Turnstile site key the form shows no
// widget, asks the API for no site key, and sends no token.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { configure } from "@/api/client";
import ProgrammePage from "@/app/(app)/scholarships/[org]/[programme]/index";

const slow = { timeout: 8000 };

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ org: "danitex", programme: "lagos-science-award" }),
}));
// A web view would be the Turnstile widget: any drawn is found by its testID.
jest.mock("react-native-webview", () => {
  const { View } = jest.requireActual("react-native");
  return { WebView: (props: Record<string, unknown>) => <View testID="webview" {...props} /> };
});
// The day and the state are chosen from sheets; here they are typed, since
// this test is about what is sent, not the pickers.
jest.mock("@/components/DatePicker", () => {
  const { TextInput } = jest.requireActual("react-native");
  return { DatePicker: ({ label, onChange }: { label: string; onChange: (v: string) => void }) => <TextInput accessibilityLabel={label} onChangeText={onChange} /> };
});
jest.mock("@/features/scholarships/parts", () => {
  const { TextInput } = jest.requireActual("react-native");
  return {
    ...jest.requireActual("@/features/scholarships/parts"),
    ChoiceField: ({ label, onChange }: { label: string; onChange: (v: string) => void }) => <TextInput accessibilityLabel={label} onChangeText={onChange} />,
  };
});

const programme = {
  name: "Lagos Science Award", slug: "lagos-science-award", intro: "For science students.", mode: "online", status: "open", selection: false, winners_published: false,
  organisation: { name: "danitex", slug: "danitex", logo_url: "", tagline: "" }, rules: { min_age: 0, max_age: 0 }, levels: [], states: [], announcements: [], awards: [],
  centres: [], documents: [], form: [], minutes: 20, questions: 6, sits_from: null, sits_until: null,
  sections: [
    { key: "eligibility", heading: "Who can apply", body: "Any SS3 pupil." },
    { key: "award", heading: "Award value", body: "" },
    { key: "selection", heading: "Selection criteria", body: "" },
    { key: "how_to_apply", heading: "How to apply", body: "1. Fill the form below." },
    { key: "documents", heading: "Documents you’ll need", body: "" },
  ],
};

// What GET .../applications answers: none, or the account's own.
let applications: unknown[] = [];
const ownApplication = {
  reference: "SCH-ABCD2345", name: "Tolu Adeyemi", programme: "Lagos Science Award", organisation: programme.organisation, selection: false, mode: "online",
  stage: "applied", standing: "Registered", may_sit: true, paper_open: true, centre: "", sits_from: null, sits_until: null, submitted: false, winner: "",
  wanted: [{ name: "Result slip", required: true, status: "not_sent", note: "" }], documents: [], renewals: [],
};

type Sent = { url: string; method: string; body: Record<string, unknown> | undefined };
let sent: Sent[];
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

beforeEach(() => {
  sent = [];
  applications = [];
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url).replace("https://app.danitex.org/api/v1", "");
    const method = init?.method ?? "GET";
    sent.push({ url: u, method, body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
    if (u === "/s/danitex/lagos-science-award") return reply(programme);
    if (u === "/s/danitex/lagos-science-award/applications") return reply(applications);
    if (u === "/s/danitex/lagos-science-award/register") return reply({ reference: "SCH-ABCD2345", emailed_to: "ada.account@example.com" }, 201);
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

test("the form has no robot check and registers without a token", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  const view = await render(<QueryClientProvider client={client}><ProgrammePage /></QueryClientProvider>);
  expect(await screen.findByTestId("programme-form", {}, slow)).toBeTruthy();
  // No widget, and no way out to the website for one.
  expect(screen.queryByTestId("webview")).toBeNull();
  expect(screen.queryByTestId("register-turnstile")).toBeNull();
  expect(screen.queryByText(/on the website/i)).toBeNull();

  for (const [label, value] of [["First name", "Tolu"], ["Surname", "Adeyemi"], ["Date of birth", "2000-04-12"], ["Email", "tolu@example.com"], ["School", "Kings College"], ["State", "Lagos"]]) {
    await fireEvent.changeText(screen.getByLabelText(label!), value!);
  }
  await fireEvent.press(screen.getByTestId("register-send"));
  await waitFor(() => expect(sent.filter((s) => s.url.endsWith("/register"))).toHaveLength(1), slow);
  const body = sent.find((s) => s.url.endsWith("/register"))?.body;
  expect(body).toMatchObject({ first_name: "Tolu", email: "tolu@example.com" });
  expect(body).not.toHaveProperty("turnstile");
  // The deployment's site key is never asked for: the stand-in API above
  // throws on GET /site.
  expect(sent.some((s) => s.url === "/site")).toBe(false);
  await view.unmount();
  client.clear();
});

const renderPage = async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  const view = await render(<QueryClientProvider client={client}><ProgrammePage /></QueryClientProvider>);
  return { done: async () => { await view.unmount(); client.clear(); } };
};

// the owner, 2026-11-14: "it should automatically know if an account is
// registered for that scholarship or not, right?".
test("a registered account sees its application, not the form nor a reference and PIN box", async () => {
  applications = [ownApplication];
  const page = await renderPage();
  expect(await screen.findByTestId("programme-registered", {}, slow)).toBeTruthy();
  expect(screen.getByText(/Reference SCH-ABCD2345/)).toBeTruthy();
  expect(screen.getByText("Result slip")).toBeTruthy();
  expect(screen.getByText("Sit the exam")).toBeTruthy();
  expect(screen.queryByTestId("programme-form")).toBeNull();
  expect(screen.queryByText("Already applied?")).toBeNull();
  await page.done();
});

test("an account that has not registered sees the form only, with no reference and PIN box", async () => {
  const page = await renderPage();
  expect(await screen.findByTestId("programme-form", {}, slow)).toBeTruthy();
  expect(screen.queryByText("Already applied?")).toBeNull();
  expect(screen.queryByText(/parent or guardian/i)).toBeNull();
  await page.done();
});

test("the page's sections show under their own headings, empty ones left off, and an essay's instructions above its box", async () => {
  programme.form = [{ key: "why", label: "Why science?", kind: "essay", max_words: 300, required: true, instructions: "Tell us about one experiment." }] as never;
  const page = await renderPage();
  expect(await screen.findByText("Who can apply", {}, slow)).toBeTruthy();
  expect(screen.getByTestId("section-eligibility")).toBeTruthy();
  expect(screen.getByTestId("section-how_to_apply")).toBeTruthy();
  expect(screen.queryByTestId("section-selection")).toBeNull();
  expect(screen.queryByTestId("section-documents")).toBeNull();
  expect(screen.getByText(/Tell us about one experiment/)).toBeTruthy();
  programme.form = [];
  await page.done();
});
