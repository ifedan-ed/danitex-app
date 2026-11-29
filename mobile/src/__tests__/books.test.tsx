// The book picker (features/prep/BookPicker.tsx, books.ts), as the
// website's (web/src/prep/books.test.ts, books.dom.test.tsx): the rules
// (names, groups, order, folding, search), the picker itself (search,
// ticking several, taking one off, the groups), and the builder sending the
// books chosen for practice as set_ids.
import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import StartScreen from "@/app/(app)/prep/start";
import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";
import { BookPicker } from "@/features/prep/BookPicker";
import { bookTitle, findBooks, groupTitle, shelve, smallBook, type Book } from "@/features/prep/books";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
}));
jest.setTimeout(30_000);

// Literature's shape: 183 books in WAEC's six halves and Shakespeare, some
// with many questions, many with a few.
const groups: [string, number][] = [
  ["Shakespearean texts", 70], ["Drama: African set texts", 80], ["Drama: non-African set texts", 90],
  ["Prose: African set texts", 100], ["Prose: non-African set texts", 110], ["Poetry: African set poems", 120], ["Poetry: non-African set poems", 130],
];
const named = ["The Lion and the Jewel", "Othello", "Things Fall Apart", "The Call of the River Nun"];
const book = (id: number, name: string, questions: number, group = "", group_sort = 0, description = ""): Book =>
  ({ id, subject_id: 27, name: `Literature: ${name}`, description, general_practice: false, questions, group, group_sort });
const literature: Book[] = Array.from({ length: 183 }, (_, i) => {
  const [group, sort] = groups[i % groups.length]!;
  const name = named[i] ?? `Book ${i + 1}`;
  const description = name === "The Call of the River Nun" ? "Questions on The Call of the River Nun by Gabriel Okara, a set poem." : "";
  return book(100 + i, name, i < 4 ? 60 - i : (i * 7) % 30, group, sort, description);
});
const names = new Map([[27, "Literature in English"]]);

describe("the rules", () => {
  test("names, groups and the search, as the website's", () => {
    expect(bookTitle("Literature: Things Fall Apart", "Literature in English")).toBe("Things Fall Apart");
    expect(bookTitle("SAT Math: Algebra", "Mathematics")).toBe("SAT Math: Algebra");
    expect(groupTitle("Poetry: non-African set poems")).toEqual({ head: "Poetry", sub: "Non-African" });
    const { shown, folded, foldedCount } = shelve(literature, names);
    expect([...new Set(shown.map((s) => s.head))]).toEqual(["Shakespearean texts", "Drama", "Prose", "Poetry"]);
    expect(shown.filter((s) => s.head === "Prose").map((s) => s.sub)).toEqual(["African", "Non-African"]);
    expect(shown.every((s) => s.books.every((b) => b.questions >= smallBook))).toBe(true);
    expect(foldedCount).toBe(literature.filter((b) => b.questions < smallBook).length);
    expect([...shown, ...folded].flatMap((s) => s.books).length).toBe(183);
    expect(findBooks(literature, "okara").map((b) => b.id)).toEqual([103]);
    expect(findBooks(literature, "lion jewel").map((b) => b.id)).toEqual([100]);
  });
});

function Harness({ general }: { general?: boolean }) {
  const [chosen, setChosen] = useState<number[]>([]);
  return <BookPicker books={literature} chosen={chosen} onChange={setChosen} subjects={names} general={general} />;
}
const wrap = (node: React.ReactNode, client?: QueryClient) => {
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  const inner = client ? <QueryClientProvider client={client}><ToastHost>{node}</ToastHost></QueryClientProvider> : node;
  return <SafeAreaProvider initialMetrics={metrics}>{inner}</SafeAreaProvider>;
};

describe("the picker", () => {
  test("groups the books under the syllabus's headings, without the prefix, the small ones folded", async () => {
    await render(wrap(<Harness />));
    expect(screen.getByText("Drama")).toBeTruthy();
    expect(screen.getAllByText("African").length).toBeGreaterThanOrEqual(3);
    expect(screen.getAllByText("Non-African").length).toBeGreaterThanOrEqual(3);
    expect(screen.getByLabelText("The Lion and the Jewel")).toBeTruthy();
    expect(screen.queryByLabelText("Literature: Othello")).toBeNull();
    const small = literature.find((b) => b.questions < smallBook)!;
    expect(screen.queryByTestId(`book-${small.id}`)).toBeNull();
    await fireEvent.press(screen.getByTestId("books-fold"));
    expect(screen.getByTestId(`book-${small.id}`)).toBeTruthy();
    expect(screen.queryByTestId("book-general")).toBeNull();
  });

  test("ticks several, shows them as chips, and one comes off with a tap", async () => {
    await render(wrap(<Harness />));
    await fireEvent.press(screen.getByTestId("book-100"));
    await fireEvent.press(screen.getByTestId("book-101"));
    await fireEvent.press(screen.getByTestId("book-102"));
    expect(screen.getByTestId("chosen-book-101")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("chosen-book-101"));
    expect(screen.queryByTestId("chosen-book-101")).toBeNull();
    expect(screen.getByTestId("book-101").props.accessibilityState).toMatchObject({ checked: false });
    expect(screen.getByTestId("book-100").props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByTestId("chosen-book-102")).toBeTruthy();
  });

  test("finds a poem by its poet, and says so when nothing matches", async () => {
    await render(wrap(<Harness />));
    await fireEvent.changeText(screen.getByTestId("books-search"), "okara");
    expect(screen.getByText("Prose · African")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("book-103"));
    expect(screen.getByTestId("chosen-book-103")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("books-search"), "qqqq");
    expect(screen.getByTestId("books-none")).toBeTruthy();
  });

  test("in practice General practice heads the list, ticked while no book is", async () => {
    await render(wrap(<Harness general />));
    expect(screen.getByTestId("book-general").props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByTestId("book-101"));
    expect(screen.getByTestId("book-general").props.accessibilityState).toMatchObject({ checked: false });
    await fireEvent.press(screen.getByTestId("book-general"));
    expect(screen.getByTestId("book-101").props.accessibilityState).toMatchObject({ checked: false });
  });
});

describe("the builder", () => {
  const reply = (body: unknown) => ({ status: 200, ok: true, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;
  let sent: { url: string; method: string; body: Record<string, unknown> | undefined }[];
  let client: QueryClient;
  beforeEach(() => {
    sent = [];
    client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
    configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
    globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      const u = String(url), method = init?.method ?? "GET";
      const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      sent.push({ url: u, method, body });
      switch (u.replace("https://app.danitex.org", "").split("?")[0]) {
        case "/api/v1/qbank/subjects": return reply([{ id: 27, name: "Literature in English" }]);
        case "/api/v1/qbank/targets": return reply([]);
        case "/api/v1/site": return reply({ limits: { prep_default_questions: 20, prep_default_mock_minutes: 45 } });
        case "/api/v1/prep/schools": return reply([]);
        case "/api/v1/prep/sessions/facets": return reply({ subject: [{ value: "27", count: 900 }], topic: [], target: [], year: [], difficulty: [] });
        case "/api/v1/qbank/topics": return reply([]);
        case "/api/v1/prep/set-texts": return reply(literature);
        case "/api/v1/prep/sessions/available": return reply({ available: body?.set_ids ? 40 : 900 });
        case "/api/v1/prep/sessions": return reply({ id: 99, questions: [] });
      }
      throw new Error(`unexpected ${method} ${u}`);
    }) as typeof fetch;
  });
  afterEach(() => client.clear());

  test("practises the books chosen, several at once, as set_ids", async () => {
    await render(wrap(<StartScreen />, client));
    await fireEvent.press(await screen.findByTestId("pick-subject", {}, { timeout: 8000 }));
    await fireEvent.press(await screen.findByTestId("subject-27"));
    const row = await screen.findByLabelText("Books and sets: General practice", {}, { timeout: 8000 });
    expect(sent.some((s) => s.url.includes("/api/v1/prep/set-texts") && s.url.includes("all=true"))).toBe(true);
    await fireEvent.press(row);
    await fireEvent.press(await screen.findByTestId("book-101"));
    await fireEvent.press(screen.getByTestId("book-100"));
    await fireEvent.press(screen.getByTestId("books-done"));
    expect(await screen.findByLabelText("Books and sets: Othello, The Lion and the Jewel")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("start").props.accessibilityState?.disabled).toBe(false), { timeout: 8000 });
    await fireEvent.press(screen.getByTestId("start"));
    await waitFor(() => expect(sent.some((s) => s.method === "POST" && s.url.endsWith("/api/v1/prep/sessions"))).toBe(true), { timeout: 8000 });
    const body = sent.find((s) => s.method === "POST" && s.url.endsWith("/api/v1/prep/sessions"))!.body!;
    expect(body).toMatchObject({ mode: "practice", subject_id: 27, set_ids: [101, 100] });
    expect(body.set_id).toBeUndefined();
  });
});
