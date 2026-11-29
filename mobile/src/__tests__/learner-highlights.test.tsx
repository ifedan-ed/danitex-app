// A book's highlights on the phone against a stand-in API: listed by
// chapter under each heading, recoloured and taken off with the API's own
// calls, and one the book no longer has the words of still listed.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import BookHighlights from "@/app/(app)/learn/book/[slug]/highlights";
import { configure } from "@/api/client";

const slow = { timeout: 8000 };

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ slug: "things-fall-apart" }),
}));

type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;
const mark = (id: number, chapter: number, word: number | null, quote: string, note = "") =>
  ({ id, chapter_index: chapter, ...(word === null ? {} : { anchor: { start_block: 0, start_word: word, end_block: 0, end_word: word + 4 } }),
    quote, colour: "yellow", note, created_at: "2026-11-01T10:00:00Z" });

beforeEach(() => {
  sent = [];
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    sent.push({ url: u, method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (u.endsWith("/library/things-fall-apart/highlights")) return reply([mark(2, 1, 5, "Okonkwo was well known"), mark(1, 2, 40, "the yams were his pride", "Why yams?"), mark(3, 2, null, "words a new edition took out")]);
    if (u.endsWith("/library/things-fall-apart/contents")) return reply([{ index: 1, heading: "Chapter one", slug: "one", words: 900 }, { index: 2, heading: "Chapter two", slug: "two", words: 800 }]);
    if (u.endsWith("/library/highlights/1")) return reply(init?.method === "DELETE" ? { ok: true } : mark(1, 2, 40, "the yams were his pride"));
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

test("lists a book's highlights by chapter, and recolours and takes one off", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  const view = await render(<QueryClientProvider client={client}><BookHighlights /></QueryClientProvider>);
  expect(await screen.findByText("Chapter one", {}, slow)).toBeTruthy();
  expect(screen.getByText("Chapter two")).toBeTruthy();
  expect(screen.getByText("Why yams?")).toBeTruthy();
  // The one with no place is listed like the others, and says why it is not in the text.
  expect(screen.getByText("words a new edition took out")).toBeTruthy();
  expect(screen.getAllByText(/Could not be placed/)).toHaveLength(1);
  const blues = screen.getAllByLabelText("Blue highlight");
  await fireEvent.press(blues[1]!);
  await waitFor(() => expect(sent.find((s) => s.method === "PUT")?.body).toEqual({ colour: "blue" }), slow);
  await fireEvent.press(screen.getByLabelText("Remove the highlight on the yams were his pride"));
  await waitFor(() => expect(sent.some((s) => s.method === "DELETE" && s.url.endsWith("/library/highlights/1"))).toBe(true), slow);
  await view.unmount();
  client.clear();
});
