// A tutor answer streaming into the app never shows raw Markdown or TeX
// (web/src/tutor/holdBack.ts, which the app shares with the website): three
// real answers, as the model sent them (web/src/tutor/fixtures), are fed
// into the real TutorChat one token per `text` event, and after every token
// the drawn words (each formula counted as one mark) may hold no more $, \,
// ^ _ { }, *, |, [ or ]( , # or --- than the finished answer does. Once
// `done` arrives the whole answer is drawn.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { fetch as streamingFetch } from "expo/fetch";

import { configure } from "@/api/client";
import { TutorChat } from "@/features/learn/TutorChat";
import { streamedAnswers } from "../../../web/src/tutor/fixtures/streamedAnswers";

jest.setTimeout(120_000);
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("expo/fetch", () => ({ fetch: jest.fn() }));
jest.mock("expo-audio", () => ({
  RecordingPresets: { HIGH_QUALITY: {} }, useAudioRecorder: () => ({}),
  requestRecordingPermissionsAsync: jest.fn(), setAudioModeAsync: jest.fn(),
}));
jest.mock("expo-image-picker", () => ({}));

const reply = (body: unknown) => ({ status: 200, ok: true, headers: new Headers({ "content-type": "application/json" }),
  json: async () => body, text: async () => JSON.stringify(body) }) as unknown as Response;
const sse = (e: string, d: unknown) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`;
const QUESTION = "Qzx explain please";

type Node = { type: string; props: Record<string, unknown>; children: (Node | string)[] | null };
/** The drawn words in order, a formula as ⟨M⟩, a line break after each view. */
function drawn(n: Node | string | null, out: string[]) {
  if (n === null) return;
  if (typeof n === "string") { out.push(n); return; }
  if (n.props?.testID === "formula") { out.push("⟨M⟩"); return; }
  (n.children ?? []).forEach((c) => drawn(c, out));
  if (n.type === "View" || n.type === "RCTScrollView") out.push("\n");
}
/** What the answer's bubble shows: everything drawn after the question. */
function answer(): string {
  const tree = screen.toJSON() as unknown as Node | Node[];
  const all: string[] = [];
  (Array.isArray(tree) ? tree : [tree]).forEach((n) => drawn(n, all));
  const text = all.join("");
  return text.slice(text.lastIndexOf(QUESTION) + QUESTION.length);
}

const markers: Record<string, RegExp> = {
  dollar: /\$/g, backslash: /\\/g, texbits: /[\^_{}]/g, stars: /\*/g, pipe: /\|/g, link: /\[|\]\(/g, hash: /(^|\n)\s*#/g, dashrow: /---|:-/g,
};
const count = (t: string) => Object.fromEntries(Object.entries(markers).map(([k, re]) => [k, (t.match(re) ?? []).length]));

beforeEach(() => {
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = String(url);
    if (u.endsWith("/api/v1/tutor")) return reply({ enabled: true, sitting_exam: false, max_message_chars: 4000 });
    if (u.endsWith("/api/v1/tutor/conversations/9")) return reply({ conversation: { id: 9, title: "Maths", subject_id: 3, targets: [], messages: 0, created_at: "", updated_at: "" }, messages: [] });
    if (u.endsWith("/api/v1/site")) return reply({ limits: { tutor_max_upload_bytes: 0 } });
    return reply({});
  }) as typeof fetch;
});

describe("a streamed tutor answer", () => {
  it.each(Object.keys(streamedAnswers))("%s shows no raw syntax at any token, and all of it once done", async (name) => {
    // The answer's stream, fed one event at a time.
    const enc = new TextEncoder();
    const queue: string[] = [];
    let waiting: ((v: { done: boolean; value?: Uint8Array }) => void) | null = null;
    const push = (s: string) => {
      if (waiting) { const w = waiting; waiting = null; w({ done: false, value: enc.encode(s) }); } else queue.push(s);
    };
    (streamingFetch as jest.Mock).mockResolvedValue({
      status: 200, ok: true, headers: new Headers({ "content-type": "text/event-stream" }),
      body: { getReader: () => ({ read: () => new Promise((res) => {
        if (queue.length) res({ done: false, value: enc.encode(queue.shift()!) }); else waiting = res;
      }) }) },
    });
    const feed = (e: string, d: unknown) => act(async () => { push(sse(e, d)); await new Promise((r) => setTimeout(r, 0)); });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await render(<QueryClientProvider client={client}><TutorChat id={9} bottom={0} inline /></QueryClientProvider>);
    await screen.findByTestId("tutor-box", {}, { timeout: 8000 });
    await fireEvent.changeText(screen.getByTestId("tutor-box"), QUESTION);
    await fireEvent.press(screen.getByTestId("tutor-send"));
    await feed("asked", { id: 100, role: "user", content: QUESTION, parts: [], created_at: "" });
    const toks = streamedAnswers[name]!;
    const seen: string[] = [];
    for (const t of toks) {
      await feed("text", { text: t });
      seen.push(answer());
    }
    await feed("done", { message: { id: 101, role: "assistant", content: toks.join(""), parts: [], created_at: "" }, used_today: 1 });
    const final = count(answer());
    const raw = seen.map((s, i) => ({ i, tok: toks[i], over: Object.keys(markers).filter((k) => count(s)[k]! > final[k]!) })).filter((s) => s.over.length);
    expect(raw).toEqual([]);
    // Done, all of the answer is drawn, to its last word.
    expect(answer().length).toBeGreaterThanOrEqual(seen[seen.length - 1]!.length);
    expect(answer()).toContain(toks.join("").trim().split(/\s+/).pop()!.replace(/\W+$/, ""));
  });
});
