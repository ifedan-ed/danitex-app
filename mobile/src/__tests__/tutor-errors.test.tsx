// What a chat shows when something fails, and one question sent once: the
// four faults in the owner's tutor chat of 2026-11-14. A deploy cut the answer
// while the quiz was being built ("cannot parse response", the phone's own
// words), Cloudflare's text reached the screen, and "Yes do" showed twice.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { fetch as streamingFetch } from "expo/fetch";

import { api, ApiError, configure, PLAIN, plainMessage, refusal } from "@/api/client";
import { TutorChat } from "@/features/learn/TutorChat";
import { askTutor, Cut, cutMessage } from "@/features/learn/tutorStream";

jest.setTimeout(40000);
// A loaded test server draws slowly; each wait allows for it.
const slow = { timeout: 8000 };
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("expo/fetch", () => ({ fetch: jest.fn() }));
jest.mock("expo-audio", () => ({
  RecordingPresets: { HIGH_QUALITY: {} }, useAudioRecorder: () => ({}),
  requestRecordingPermissionsAsync: jest.fn(), setAudioModeAsync: jest.fn(),
}));
jest.mock("expo-image-picker", () => ({}));

// Cloudflare's own answer when the origin dropped the request, as JSON.
const CLOUDFLARE = { type: "https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-502/",
  title: "Bad gateway", status: 502, detail: "The origin web server returned an invalid or incomplete response to Cloudflare." };
const CLOUDFLARE_PAGE = "<!DOCTYPE html><html><title>502 Bad gateway</title><body>The origin web server returned an invalid or incomplete response to Cloudflare.</body></html>";
const OURS = (detail: string, status: number) => ({ $schema: "https://app.danitex.org/api/v1/schemas/ErrorModel.json", title: "x", status, detail });

const reply = (body: unknown, status = 200, type = "application/json") => ({
  status, ok: status < 300, headers: new Headers({ "content-type": type }),
  json: async () => (typeof body === "string" ? JSON.parse(body) : body), text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
}) as unknown as Response;
const sse = (...events: [string, unknown][]) => events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join("");

/** A streamed body: the chunks, then (when `cut`) the error iOS gives when
 * the connection is dropped half way. */
function stream(chunks: string[], cut = false) {
  const enc = new TextEncoder();
  let i = 0;
  return {
    status: 200, ok: true, headers: new Headers({ "content-type": "text/event-stream" }),
    body: { getReader: () => ({ read: async () => {
      if (i < chunks.length) return { done: false, value: enc.encode(chunks[i++]) };
      if (cut) throw new Error("cannot parse response");
      return { done: true, value: undefined };
    } }) },
  };
}

beforeEach(() => {
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  (streamingFetch as jest.Mock).mockReset();
});

describe("refusals in plain words", () => {
  test("danitex's own words, for a refusal and for its own 503", () => {
    expect(refusal(OURS("Not signed in on this device.", 401), 401).message).toBe("Not signed in on this device.");
    expect(refusal(OURS("Printing is not set up on this server", 503), 503).message).toBe("Printing is not set up on this server");
  });

  test("never Cloudflare's, as JSON or as a page", () => {
    expect(refusal(CLOUDFLARE, 502).message).toBe(PLAIN.server);
    expect(refusal(CLOUDFLARE_PAGE, 502).message).toBe(PLAIN.server);
    expect(refusal(null, 524).message).toBe(PLAIN.server);
    expect(refusal(null, 429).message).toBe(PLAIN.busy);
  });

  test("never a native error's", () => {
    expect(plainMessage(new Error("cannot parse response"))).toBe(PLAIN.server);
    expect(plainMessage(new TypeError("Network request failed"), "Try again.")).toBe("Try again.");
    expect(plainMessage(new ApiError(422, "Write a question for the tutor"))).toBe("Write a question for the tutor");
  });

  test("a web page where the API's answer should be is not handed to a screen", async () => {
    globalThis.fetch = jest.fn(async () => reply(CLOUDFLARE_PAGE, 200, "text/html")) as typeof fetch;
    await expect(api.get("/api/v1/tutor")).rejects.toMatchObject({ status: 0, message: "Couldn't reach danitex. Try again shortly." });
    globalThis.fetch = jest.fn(async () => reply(CLOUDFLARE_PAGE, 502, "text/html")) as typeof fetch;
    await expect(api.get("/api/v1/tutor")).rejects.toMatchObject({ status: 502, message: PLAIN.server });
    globalThis.fetch = jest.fn(async () => reply(CLOUDFLARE, 502)) as typeof fetch;
    await expect(api.get("/api/v1/tutor")).rejects.toMatchObject({ message: PLAIN.server });
  });
});

describe("a streamed answer that stops", () => {
  test("a 502 page before the stream is a plain sentence", async () => {
    (streamingFetch as jest.Mock).mockResolvedValue({ ...reply(CLOUDFLARE_PAGE, 502, "text/html"), json: async () => { throw new SyntaxError("JSON Parse error"); } });
    await expect(askTutor(9, { content: "Yes do" }, () => {})).rejects.toMatchObject({ status: 502, message: PLAIN.server });
  });

  test("a connection cut half way is Cut, never 'cannot parse response'", async () => {
    (streamingFetch as jest.Mock).mockResolvedValue(stream([sse(["asked", { id: 47 }], ["tool", { name: "build_quiz", label: "Building your quiz…" }])], true));
    await expect(askTutor(9, { content: "Yes do" }, () => {})).rejects.toBeInstanceOf(Cut);
  });

  test("a stream that ends without done or error is Cut too, and keep-alives are skipped", async () => {
    const events: string[] = [];
    (streamingFetch as jest.Mock).mockResolvedValue(stream([": keep-alive\n\n", sse(["text", { text: "Half" }])]));
    await expect(askTutor(9, { content: "Hi" }, (e) => events.push(e.event))).rejects.toBeInstanceOf(Cut);
    expect(events).toEqual(["text"]);
  });

  test("says what did not happen", () => {
    expect(cutMessage({ tool: "build_quiz" })).toBe("Couldn't build the quiz. Try again.");
    expect(cutMessage({ tool: null })).toBe("The answer was cut off. Try again.");
  });
});

describe("the chat", () => {
  const conversation = { id: 9, title: "Words", subject_id: 3, targets: [], messages: 2, created_at: "", updated_at: "" };
  const first = { id: 45, role: "user", content: "Explain this", parts: [], created_at: "" };
  const firstAnswer = { id: 46, role: "assistant", content: "I can set a short quiz on **Words and expressions**.", parts: [], created_at: "" };
  const yes = { id: 47, role: "user", content: "Yes do", parts: [], created_at: "" };
  const quizAnswer = { id: 48, role: "assistant", content: "Here is your quiz.", parts: [], created_at: "" };
  let thread: unknown[];

  beforeEach(() => {
    thread = [first, firstAnswer];
    globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
      const u = String(url);
      if (u.endsWith("/api/v1/tutor")) return reply({ enabled: true, sitting_exam: false, max_message_chars: 4000 });
      if (u.endsWith("/api/v1/tutor/conversations/9")) return reply({ conversation, messages: thread });
      if (u.endsWith("/api/v1/site")) return reply({ limits: { tutor_max_upload_bytes: 0 } });
      throw new Error(`unexpected ${u}`);
    }) as typeof fetch;
  });

  function wrap() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return <QueryClientProvider client={client}><TutorChat id={9} bottom={0} inline /></QueryClientProvider>;
  }

  test("two quick taps on Send send one question", async () => {
    let finish: (v: unknown) => void = () => {};
    (streamingFetch as jest.Mock).mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    await render(wrap());
    await screen.findByText("Explain this", {}, slow);
    await fireEvent.changeText(screen.getByTestId("tutor-box"), "Yes do");
    // Both taps land before React draws again, as two quick fingers do: the
    // second still sees an enabled Send.
    const send = screen.getByTestId("tutor-send");
    await act(async () => {
      await fireEvent.press(send);
      expect(send).toBeEnabled();
      await fireEvent.press(send);
    });
    await waitFor(() => expect(streamingFetch).toHaveBeenCalled(), slow);
    expect(streamingFetch).toHaveBeenCalledTimes(1);
    thread = [first, firstAnswer, yes, quizAnswer];
    await act(async () => finish(stream([sse(["asked", yes], ["text", { text: "Here is your quiz." }], ["done", { message: quizAnswer, used_today: 1 }])])));
    await waitFor(() => expect(screen.getAllByText("Yes do")).toHaveLength(1), slow);
    expect(streamingFetch).toHaveBeenCalledTimes(1);
    // Settled: the chat takes questions again.
    await waitFor(() => expect(screen.getByTestId("tutor-attach")).not.toBeDisabled(), slow);
  });

  test("a quiz cut off by a deploy: a plain sentence, one bubble, and Try again sends the same question", async () => {
    (streamingFetch as jest.Mock).mockImplementationOnce(async () => {
      // The question was stored before the answer was cut.
      thread = [first, firstAnswer, yes];
      return stream([sse(["asked", yes], ["tool", { name: "build_quiz", label: "Building your quiz…" }])], true);
    });
    await render(wrap());
    await screen.findByText("Explain this", {}, slow);
    await fireEvent.changeText(screen.getByTestId("tutor-box"), "Yes do");
    await fireEvent.press(screen.getByTestId("tutor-send"));
    expect(await screen.findByText("Couldn't build the quiz. Try again.", {}, slow)).toBeTruthy();
    expect(screen.queryByText(/cannot parse|Cloudflare/i)).toBeNull();
    // Nothing still says it is working.
    expect(screen.queryByText("Building your quiz…")).toBeNull();
    // The thread read again holds "Yes do"; the draft does not add another.
    await waitFor(() => expect(screen.getAllByText("Yes do")).toHaveLength(1), slow);

    (streamingFetch as jest.Mock).mockImplementationOnce(async () => {
      thread = [first, firstAnswer, yes, quizAnswer];
      return stream([sse(["asked", yes], ["text", { text: "Here is your quiz." }], ["done", { message: quizAnswer, used_today: 1 }])]);
    });
    await fireEvent.press(screen.getByTestId("tutor-again"));
    expect(await screen.findByText("Here is your quiz.", {}, slow)).toBeTruthy();
    const bodies = (streamingFetch as jest.Mock).mock.calls.map((c) => JSON.parse(String(c[1].body)));
    expect(bodies).toEqual([{ content: "Yes do" }, { content: "Yes do" }]);
    await waitFor(() => expect(screen.queryByTestId("tutor-error")).toBeNull(), slow);
    expect(screen.getAllByText("Yes do")).toHaveLength(1);
  });
});
