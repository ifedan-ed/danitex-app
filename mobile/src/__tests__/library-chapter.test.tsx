// A library chapter on the phone against a stand-in API: the reader's
// highlights painted in the text, one made by a long press on a sentence
// and a tap on a word (and from the pen), one opened by a tap, and the
// sentence being read aloud marked as the recording plays.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import ChapterPage from "@/app/(app)/learn/book/[slug]/[chapter]";
import { configure } from "@/api/client";

const slow = { timeout: 8000 };

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ slug: "the-mole", chapter: "one" }),
}));
// The recording: where it has got to is whatever the test says.
const mockAudio = { playing: false, currentTime: 0 };
// One player for the screen's life, as expo-audio gives.
const mockPlayer = { play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(), setPlaybackRate: jest.fn() };
jest.mock("expo-audio", () => ({
  useAudioPlayer: () => mockPlayer,
  useAudioPlayerStatus: () => mockAudio,
}));

const body = "# Where it came from\n\nNobody **invented** the mole. It was built, piece by piece.\n\nThe second paragraph has $n = m/M$ in it. And a last sentence.";
const blocks = ["Where it came from", "Nobody invented the mole. It was built, piece by piece.", "The second paragraph has in it. And a last sentence."];
const anchor = (start_block: number, start_word: number, end_block: number, end_word: number) => ({ start_block, start_word, end_block, end_word });
const mark = { id: 5, chapter_index: 0, anchor: anchor(1, 0, 1, 2), quote: "Nobody invented", colour: "yellow", note: "who, then?", created_at: "2026-11-12T10:00:00Z" };

type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
let listening: boolean;
const reply = (data: unknown, status = 200) => ({ status, ok: status < 300, json: async () => data, text: async () => JSON.stringify(data) }) as Response;

beforeEach(() => {
  sent = [];
  listening = false;
  mockAudio.playing = false;
  mockAudio.currentTime = 0;
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    sent.push({ url: u, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (u.endsWith("/library/the-mole")) return reply({ slug: "the-mole", title: "The mole", may_read: true });
    if (u.endsWith("/library/the-mole/contents")) return reply([{ slug: "one", index: 0, heading: "Where it came from", words: 30 }]);
    if (u.endsWith("/library/the-mole/read/one")) return reply({ index: 0, slug: "one", heading: "Where it came from", words: 30, body, blocks, next_slug: "two", ...(listening ? { audio_ms: 14000 } : {}) });
    if (u.endsWith("/library/the-mole/listen/one")) {
      return reply({ duration_ms: 14000, voice: "nova", src: "/api/v1/library-audio/t0k3n", sentences: [
        { plain: "Where it came from", start_ms: 0, end_ms: 1500 },
        { plain: "Nobody invented the mole.", start_ms: 2000, end_ms: 4000 },
        { plain: "It was built, piece by piece.", start_ms: 4500, end_ms: 7000 },
        { plain: "The second paragraph has in it.", start_ms: 7500, end_ms: 11000 },
      ] });
    }
    if (u.endsWith("/library/the-mole/highlights") && method === "POST") return reply({ ...mark, id: 9 }, 201);
    if (u.endsWith("/library/the-mole/highlights")) return reply([mark]);
    if (u.endsWith("/library/highlights/5")) return reply(method === "DELETE" ? { ok: true } : mark);
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

async function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  const view = await render(
    <SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}><ChapterPage /></QueryClientProvider></SafeAreaProvider>,
  );
  await screen.findByText(/It was built/, {}, slow);
  await screen.findAllByTestId("mark-5", {}, slow);
  return async () => { await view.unmount(); client.clear(); };
}

/** The words drawn under a test id, joined: a stretch may be several pieces. */
const wordsAt = (id: string) => screen.queryAllByTestId(id).map((el) => String(el.props.children)).join("");
/** The innermost piece of text that is exactly these characters. */
const piece = (s: string) => screen.getAllByText(s, { exact: true }).at(-1)!;

test("paints the reader's highlights in the text and lists them", async () => {
  const close = await open();
  // Across the bold word: two pieces, one highlight.
  expect(wordsAt("mark-5")).toBe("Nobody invented");
  expect(within(screen.getByTestId("chapter-highlights")).getByText("who, then?")).toBeTruthy();
  await close();
});

test("a long press selects the sentence, a tap moves an end, a colour makes the highlight", async () => {
  const close = await open();
  await fireEvent(piece(" It was built, piece by piece."), "longPress");
  expect(screen.getByTestId("mark-bar-quote").props.children).toBe("It was built, piece by piece");
  expect(wordsAt("pick")).toBe("It was built, piece by piece");
  // Now every word answers a tap: "built" is nearer the start, so the selection starts there.
  await fireEvent.press(piece("built, "));
  expect(screen.getByTestId("mark-bar-quote").props.children).toBe("built, piece by piece");
  // A word in the next paragraph: the selection ends there, across the paragraphs.
  await fireEvent.press(piece("second "));
  expect(screen.getByTestId("mark-bar-quote").props.children).toBe("built, piece by piece. The second");
  await fireEvent.press(screen.getByLabelText("Highlight green"));
  await waitFor(() => expect(sent.find((s) => s.method === "POST")?.body).toEqual({
    chapter_index: 0, anchor: anchor(1, 6, 2, 2), quote: "built, piece by piece.\nThe second", colour: "green",
  }), slow);
  // Made: the bar goes and the list is asked for again.
  await waitFor(() => expect(screen.queryByTestId("mark-bar")).toBeNull(), slow);
  await waitFor(() => expect(sent.filter((s) => s.method === "GET" && s.url.endsWith("/highlights")).length).toBe(2), slow);
  await close();
});

test("the pen makes a tap select, and puts the selection away", async () => {
  const close = await open();
  await fireEvent.press(screen.getByLabelText("Highlight"));
  expect(screen.getByText("Tap a sentence to highlight it.")).toBeTruthy();
  await fireEvent.press(piece("last "));
  expect(screen.getByTestId("mark-bar-quote").props.children).toBe("And a last sentence");
  await fireEvent.press(screen.getAllByLabelText("Stop highlighting")[0]);
  expect(screen.queryByTestId("mark-bar")).toBeNull();
  expect(wordsAt("pick")).toBe("");
  await close();
});

test("a tap on a highlight opens it, to recolour, note or take off", async () => {
  const close = await open();
  await fireEvent.press(screen.getAllByTestId("mark-5")[0]);
  const sheet = within(await screen.findByTestId("highlight-sheet", {}, slow));
  await fireEvent.press(sheet.getByLabelText("Blue highlight"));
  // Only the colour: the note is the reader's and stays.
  await waitFor(() => expect(sent.find((s) => s.method === "PUT")?.body).toEqual({ colour: "blue" }), slow);
  await fireEvent.press(sheet.getByLabelText("Remove the highlight on Nobody invented"));
  await waitFor(() => expect(sent.some((s) => s.method === "DELETE" && s.url.endsWith("/library/highlights/5"))).toBe(true), slow);
  await close();
});

test("marks the sentence being read aloud, and nothing before the recording is started", async () => {
  listening = true;
  const close = await open();
  await screen.findByLabelText("Listen", {}, slow);
  expect(wordsAt("said")).toBe("");
  // 5.2 seconds in: the third sentence, over the highlight's paragraph.
  mockAudio.playing = true;
  mockAudio.currentTime = 5.2;
  await act(async () => { await fireEvent.press(screen.getByLabelText("Highlight")); });
  await waitFor(() => expect(wordsAt("said")).toBe("It was built, piece by piece"), slow);
  // And on, into the paragraph with the formula: the words either side of
  // it (a space each side of where it stands).
  mockAudio.currentTime = 8;
  await act(async () => { await fireEvent.press(screen.getAllByLabelText("Stop highlighting")[0]); });
  await waitFor(() => expect(wordsAt("said")).toBe("The second paragraph has  in it"), slow);
  await close();
}, 30000);
