// Finding a student by name in the School app (GET /school/students/find)
// and reporting a problem (mentoring and a parent's thread): the rules,
// and the sheets as the person uses them.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { configure } from "@/api/client";
import { ReportProblem } from "@/components/ReportProblem";
import { ToastHost } from "@/components/ui";
import { StudentSearch } from "@/features/school/StudentSearch";
import { matchesStudent, searchTerm } from "@/features/school/studentSearch";
import { reportReady } from "@/features/shared/report";

const slow = { timeout: 8000 };

type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

beforeEach(() => {
  sent = [];
  configure({ origin: "https://kings.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    sent.push({ url: u, method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : null });
    if (u.includes("/school/students/find")) {
      return reply([{ id: 7, admission_no: "KC/001", name: "Okafor Ada", class: "JSS1 A", in_house: true },
        { id: 9, admission_no: "KC/777", name: "Nwosu Ada", class: "JSS2 B", in_house: false, out_until: "2026-11-20" }]);
    }
    if (u.endsWith("/reports")) return reply({ id: 1, message: "Thank you. The people who look after this have been told." }, 201);
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

function wrap(ui: React.ReactElement) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ToastHost>{ui}</ToastHost></QueryClientProvider>;
}

test("what a search sends, and a list on the phone filtered the same way", () => {
  expect(searchTerm("  okafor   ada ")).toBe("okafor ada");
  expect(searchTerm("   ")).toBe("");
  const ada = { name: "Okafor Ada", admission_no: "KC/001" };
  expect(matchesStudent(ada, "ada okafor")).toBe(true);
  expect(matchesStudent(ada, "kc/0")).toBe(true);
  expect(matchesStudent(ada, "bayo")).toBe(false);
  expect(matchesStudent(ada, "")).toBe(true);
});

test("staff find a student by typing, and pick them", async () => {
  const picked: number[] = [];
  await render(wrap(<StudentSearch onPick={(s) => picked.push(s.id)} />));
  // Nothing is asked until something is typed.
  expect(sent).toHaveLength(0);
  await fireEvent.changeText(screen.getByTestId("student-search"), "ada");
  await waitFor(() => expect(screen.getByText("Okafor Ada")).toBeTruthy(), slow);
  expect(sent[0].url).toContain("/api/v1/school/students/find?q=ada&limit=20");
  // Two Adas told apart by class; one out on leave says so.
  expect(screen.getByText("KC/777 · JSS2 B")).toBeTruthy();
  expect(screen.getByText(/On leave to/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId("student-search-7"));
  expect(picked).toEqual([7]);
});

test("a report needs a reason, and words for something else", () => {
  expect(reportReady(null, "")).toBe(false);
  expect(reportReady("unsafe", "")).toBe(true);
  expect(reportReady("other", "  ")).toBe(false);
  expect(reportReady("other", "He asked for my address")).toBe(true);
  expect(reportReady("unkind", "x".repeat(2001))).toBe(false);
});

test("reporting a problem sends the reason and the words, and says who sees it", async () => {
  const bodies: unknown[] = [];
  const onClose = jest.fn();
  await render(wrap(<ReportProblem open title="Report a problem" about="Your conversation with Ada Nwosu."
    who="The programme’s managers will see this, with the conversation. Your mentor is not told."
    send={async (b) => { bodies.push(b); return { message: "Thank you." }; }} onClose={onClose} />));
  expect(screen.getByText(/Your mentor is not told/)).toBeTruthy();
  const send = screen.getByTestId("report-send");
  expect(send.props.accessibilityState?.disabled).toBe(true);
  await fireEvent.press(screen.getByTestId("report-other"));
  expect(screen.getByTestId("report-send").props.accessibilityState?.disabled).toBe(true);
  await fireEvent.changeText(screen.getByTestId("report-note"), "  He asked where I live.  ");
  await waitFor(() => expect(screen.getByTestId("report-send").props.accessibilityState?.disabled).toBe(false), slow);
  await fireEvent.press(screen.getByTestId("report-send"));
  await waitFor(() => expect(onClose).toHaveBeenCalled(), slow);
  expect(bodies).toEqual([{ reason: "other", note: "He asked where I live." }]);
}, 20000);
