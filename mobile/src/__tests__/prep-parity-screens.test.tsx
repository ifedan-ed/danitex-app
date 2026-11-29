// Prep parity, the screens the website had and the app lacked: Browse (a
// subject's exams, years and topics, each into the builder filled in), a
// school asking to link the account (accepted on the phone), the forums'
// search, notifications and forum name, and videos by subject.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";
import BrowseSubject from "@/app/(app)/prep/browse/[subject]";
import Browse from "@/app/(app)/prep/browse";
import ForumSearch from "@/app/(app)/forums/search";
import { appRouteForLink } from "@/lib/links";
import Videos from "@/app/(app)/learn/videos";
import { MySchools, linkWords, staffWords } from "@/features/shared/MySchools";
import { questionCount, yearsOf } from "@/features/prep/browse";
import { choicesFromParams, startHref } from "@/features/prep/startForm";
import { nameProblems, notificationLine } from "@/features/learn/forum";
import { subjectsOf } from "@/features/learn/video";

let mockParams: Record<string, string> = {};
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), replace: jest.fn(), back: jest.fn(), canGoBack: () => true, setParams: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

type Sent = { url: string; method: string; body: Record<string, unknown> | undefined };
let sent: Sent[];
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;

let clients: QueryClient[] = [];
afterEach(() => { for (const c of clients) c.clear(); clients = []; });
const wrap = (node: React.ReactNode) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  clients.push(client);
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  return <SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}><ToastHost>{node}</ToastHost></QueryClientProvider></SafeAreaProvider>;
};

const schools = {
  account: { danitex_id: "DX1" }, children: [], records: [{ school_id: 4, school: "Green Hill", address: "greenhill.danitex.org", admission_no: "GH/1", status: "active", since: "2025-01-01" }],
  schools: [], staff_requests: [],
  requests: [{ id: 8, school: "Green Hill", student: "Ada Okafor", role: "student", requested_by: "Mrs Bello", requested_at: "2026-11-01T09:00:00Z" }],
};
const thread = { id: 70, title: "Moles and mass", excerpt: "How many moles", author: { name: "Pat P.", handle: "patp", team: false }, replies: 2, score: 3, last_post_at: "2026-11-01T09:00:00Z",
  is_question: true, answered: false, pinned: false, locked: false };

beforeEach(() => {
  sent = [];
  mockParams = {};
  mockPush.mockReset();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url), method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    sent.push({ url: u, method, body });
    const path = u.replace("https://app.danitex.org", "").split("?")[0];
    switch (path) {
      case "/api/v1/qbank/subjects": return reply([{ id: 1, name: "Chemistry" }, { id: 2, name: "Latin" }]);
      case "/api/v1/qbank/targets": return reply([{ id: 10, slug: "waec", name: "WAEC", kind: "exam" }, { id: 11, slug: "jamb", name: "JAMB", kind: "exam" }]);
      case "/api/v1/qbank/topics": return reply([{ id: 20, name: "Stoichiometry", parent_id: null, sort_order: 1 }, { id: 21, name: "Moles", parent_id: 20, sort_order: 1 }]);
      case "/api/v1/qbank/questions/facets":
        if (u.includes("target_id=10")) return reply({ year: [{ value: "2019", count: 30 }, { value: "2021", count: 25 }, { value: "0", count: 3 }] });
        if (u.includes("subject_id=1")) return reply({ target: [{ value: "10", count: 58 }], topic: [{ value: "21", count: 40 }] });
        return reply({ subject: [{ value: "1", count: 1240 }] });
      case "/api/v1/auth/me/schools": return reply(schools);
      case "/api/v1/auth/me/link-requests/8/accept": return reply({ ...schools, requests: [], schools: [{ school_id: 4, name: "Green Hill", address: "greenhill.danitex.org", roles: ["student"] }] });
      case "/api/v1/forums/search": return reply({ threads: [thread], total: 1, page: 1, page_size: 20, boards: {}, groups: {} });
      case "/api/v1/forums/notifications":
        return reply([{ id: 5, kind: "reply", actor: "Pat P.", actor_handle: "patp", thread_id: 70, thread_title: "Moles and mass", post_id: 9, group_id: null, group_name: "", read_at: null, created_at: "2026-11-01T09:00:00Z" }]);
      case "/api/v1/forums/notifications/read": return reply({ ok: true });
      case "/api/v1/forums/me":
        if (method === "PUT") return reply({ display_name: body?.display_name, handle: body?.handle });
        return reply({ display_name: "Ada O.", handle: "adao", unread: 1, limits: {} });
      case "/api/v1/forums/people/patp":
        return reply({ name: "Pat P.", handle: "patp", team: false, joined_at: "2025-03-01T00:00:00Z", me: false, my_block: "",
          reputation: { score: 31, upvotes: 21, accepted: 1, posts: 9 }, threads: [{ ...thread, created_at: thread.last_post_at, in_group: false }], replies: [], groups: [] });
      case "/api/v1/forums/people/patp/block": return reply({ ok: true });
      case "/api/v1/videos/search":
        if (u.includes("subject_id=1")) return reply([{ id: 2, title: "Moles", subject_id: 1, subject_name: "Chemistry", topic_name: "Moles" }]);
        return reply([{ id: 1, title: "Forces", subject_id: 3, subject_name: "Physics" }, { id: 2, title: "Moles", subject_id: 1, subject_name: "Chemistry", topic_name: "Moles" }]);
    }
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

const slow = { timeout: 8000 };

test("the pure pieces: counts, years, links into the builder, words", () => {
  expect(questionCount(1)).toBe("1 question");
  expect(questionCount(1240)).toBe("1,240 questions");
  expect(yearsOf([{ value: "2019", count: 3 }, { value: "0", count: 1 }, { value: "2021", count: 2 }])).toEqual([{ year: 2021, count: 2 }, { year: 2019, count: 3 }]);
  const href = startHref({ subjectId: 1, exam: "waec", years: [2019], topicIds: [20, 21] });
  expect(href).toEqual({ pathname: "/prep/start", params: { subject: "1", exam: "waec", year: "2019", topic: "20,21" } });
  // What the builder reads back from it.
  expect(choicesFromParams(href.params)).toMatchObject({ subjectId: 1, targets: ["waec"], years: [2019], topicIds: [20, 21] });
  expect(startHref({ subjectId: 1, mode: "mock" }).params).toEqual({ subject: "1", mode: "mock" });
  expect(linkWords({ role: "parent", student: "Ada" })).toBe("as a parent of Ada");
  expect(staffWords(["teacher", "house_master"])).toBe("as a teacher and house master");
  expect(staffWords(["admin"])).toBe("as an admin");
  expect(staffWords([])).toBe("as staff");
  expect(nameProblems("A", "x")).toHaveLength(2);
  expect(nameProblems("Ada O.", "ada_o")).toEqual([]);
  expect(notificationLine({ kind: "group_joined", group_id: 3, group_name: "Chem crew" } as never)).toEqual({ text: "You are in: Chem crew", route: "/forums/group/3" });
  expect(subjectsOf([{ subject_id: 3, subject_name: "Physics" }, { subject_id: 1, subject_name: "Chemistry" }, { subject_id: null, subject_name: null }]))
    .toEqual([[1, "Chemistry"], [3, "Physics"]]);
});

test("Browse lists only subjects with questions, and opens one", async () => {
  await render(wrap(<Browse />));
  expect(await screen.findByText("1,240 questions", {}, slow)).toBeTruthy();
  expect(screen.queryByText("Latin")).toBeNull();
  await fireEvent.press(screen.getByTestId("browse-1"));
  expect(mockPush).toHaveBeenCalledWith("/prep/browse/1");
});

test("a subject's exams, years and topics each open the builder filled in", async () => {
  mockParams = { subject: "1" };
  await render(wrap(<BrowseSubject />));
  await fireEvent.press(await screen.findByTestId("browse-year-waec-2019", {}, slow));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/prep/start", params: { subject: "1", exam: "waec", year: "2019" } });
  // A year with no number opens no paper; JAMB has no questions here.
  expect(screen.queryByTestId("browse-year-waec-0")).toBeNull();
  expect(screen.queryByTestId("browse-exam-jamb")).toBeNull();
  // A topic brings everything under it.
  await fireEvent.press(screen.getByTestId("browse-topic-20"));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/prep/start", params: { subject: "1", topic: "20,21" } });
  await fireEvent.press(screen.getByTestId("browse-mock"));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/prep/start", params: { subject: "1", mode: "mock" } });
});

test("a school asking to link the account is accepted on the phone", async () => {
  await render(wrap(<MySchools />));
  expect(await screen.findByText(/Asks to link you as the student Ada Okafor, asked by Mrs Bello/, {}, slow)).toBeTruthy();
  expect(screen.getByText("You are in no school on danitex.")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("accept-link-8"));
  await waitFor(() => expect(sent.some((s) => s.method === "POST" && s.url.endsWith("/auth/me/link-requests/8/accept"))).toBe(true), slow);
  // The answer is the account's schools afresh: the request gone, the school there.
  expect(await screen.findByTestId("my-school-4", {}, slow)).toBeTruthy();
  expect(screen.queryByTestId("school-requests")).toBeNull();
});

test("forum search asks once typing pauses, and lists the threads", async () => {
  await render(wrap(<ForumSearch />));
  await fireEvent.changeText(screen.getByTestId("forum-search-box"), "m");
  await fireEvent.changeText(screen.getByTestId("forum-search-box"), "moles");
  expect(await screen.findByTestId("thread-70", {}, slow)).toBeTruthy();
  const asked = sent.filter((s) => s.url.includes("/forums/search"));
  expect(asked).toHaveLength(1);
  expect(asked[0].url).toContain("q=moles");
});

test("videos are filtered by a subject that has one", async () => {
  await render(wrap(<Videos />));
  await fireEvent.press(await screen.findByTestId("videos-subject-1", {}, slow));
  expect(await screen.findByText("Chemistry videos", {}, slow)).toBeTruthy();
  await waitFor(() => expect(screen.queryByTestId("video-1")).toBeNull(), slow);
  expect(screen.getByTestId("video-2")).toBeTruthy();
});

test("the website's addresses for the new screens open them in the app", () => {
  const APP = "https://app.danitex.org";
  expect(appRouteForLink("/forums/people/patp", APP, "prep")).toEqual({ kind: "app", route: "/forums/person/patp" });
  expect(appRouteForLink("/forums/notifications", APP, "prep")).toEqual({ kind: "app", route: "/forums/notifications" });
  expect(appRouteForLink("/forums/settings", APP, "prep")).toEqual({ kind: "app", route: "/forums/settings" });
  expect(appRouteForLink("/prep/browse/3", APP, "prep")).toEqual({ kind: "app", route: "/prep/browse/3" });
});
