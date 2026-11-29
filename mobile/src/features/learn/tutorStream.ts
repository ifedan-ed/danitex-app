// The tutor's answer as it is written (docs/tutor.md): the API answers a
// question with server-sent events, asked, text, tool, part, then done or
// error, exactly as the website reads them (web/src/tutor/stream.ts). The
// parser and the draft are pure, so they are tested without a server.
//
// React Native's own fetch hands over a body only once it has all arrived,
// which would show the answer in one lump at the end; expo/fetch reads the
// body as a stream, so the words appear as the tutor writes them, as on the
// website. The token goes in the header like every other request; a 401 is
// answered by asking the client (api/client.ts) for anything, which renews
// the sign-in, then sending once more.
import { fetch as streamingFetch } from "expo/fetch";

import type { TutorMessage, TutorPart } from "@/api/learn";
import { api, ApiError, headersFor, refusal, sendFailure, urlOf } from "@/api/client";

export type TutorEvent =
  | { event: "asked"; data: TutorMessage }
  | { event: "text"; data: { text: string } }
  | { event: "tool"; data: { name: string; label: string } }
  | { event: "part"; data: TutorPart }
  | { event: "done"; data: { message: TutorMessage; used_today: number } }
  | { event: "error"; data: { message: string } };

const known = new Set(["asked", "text", "tool", "part", "done", "error"]);

/** The complete events in what has arrived, and the unfinished tail. */
export function parseEvents(buffer: string): { events: TutorEvent[]; rest: string } {
  const events: TutorEvent[] = [];
  const blocks = buffer.replace(/\r\n/g, "\n").split("\n\n");
  const rest = blocks.pop() ?? "";
  for (const block of blocks) {
    let name = "message";
    const data: string[] = [];
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) name = line.slice(6).trim();
      else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
    }
    if (!known.has(name) || data.length === 0) continue;
    try {
      events.push({ event: name, data: JSON.parse(data.join("\n")) } as TutorEvent);
    } catch {
      // A garbled event is skipped; the done event still saves the answer.
    }
  }
  return { events, rest };
}

/** The answer being written, shown below the saved messages. */
export type Draft = {
  question: string;
  text: string;
  parts: TutorPart[];
  working: string | null;
  /** The last tool the tutor started (build_quiz…), so a failure can say
   * what did not happen ("Couldn't build the quiz"). */
  tool: string | null;
  error: string | null;
  finished: TutorMessage | null;
  asked: TutorMessage | null;
};

export function startDraft(question: string): Draft {
  return { asked: null, question, text: "", parts: [], working: null, tool: null, error: null, finished: null };
}

export function applyEvent(d: Draft, e: TutorEvent): Draft {
  switch (e.event) {
    case "asked": return { ...d, asked: e.data };
    case "text": return { ...d, text: d.text + e.data.text, working: null };
    case "tool": return { ...d, working: e.data.label, tool: e.data.name };
    case "part": return { ...d, parts: [...d.parts, e.data], working: null };
    case "done": return { ...d, finished: e.data.message, working: null };
    case "error": return { ...d, error: e.data.message, working: null };
  }
}

export type Ask = { content: string; question_id?: number; quote?: string; attachment_id?: number };

/** The sentence for an answer that stopped before it was finished (the
 * connection dropped, the server restarted): what the tutor was doing, in
 * plain words, never the phone's own ("cannot parse response"). */
export function cutMessage(d: Pick<Draft, "tool">): string {
  if (d.tool === "build_quiz") return "Couldn't build the quiz. Try again.";
  return "The answer was cut off. Try again.";
}

/** Thrown when the stream stopped before its done or error event: the
 * caller says it in words of its own (cutMessage). */
export class Cut extends ApiError {
  constructor() {
    super(0, "The answer was cut off. Try again.", "cut");
  }
}

/** Sends a question and hands each event over as it arrives. Ends with a
 * done or an error event, or throws: ApiError for a refusal (its sentence
 * plain, lib api/client refusal), Cut when the answer stopped half way or
 * something that is not the tutor's stream came back (Cloudflare's page). */
export async function askTutor(conversationId: number, body: Ask, onEvent: (e: TutorEvent) => void, retried = false): Promise<void> {
  const url = urlOf(`/api/v1/tutor/conversations/${conversationId}/messages`);
  let res: Awaited<ReturnType<typeof streamingFetch>>;
  try {
    res = await streamingFetch(url, {
      method: "POST",
      headers: { ...headersFor(url), Accept: "text/event-stream", "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (e) {
    throw sendFailure(e, { method: "POST", path: `/api/v1/tutor/conversations/${conversationId}/messages` });
  }
  if (res.status === 401 && !retried) {
    // Any request through the client renews a lapsed sign-in (or ends it).
    await api.get("/api/v1/tutor");
    return askTutor(conversationId, body, onEvent, true);
  }
  if (!res.ok) {
    // A refusal is danitex's problem JSON; a proxy's page is not JSON and
    // reads as a plain "danitex had a problem" (refusal).
    const r = refusal(await res.json().catch(() => null), res.status);
    throw new ApiError(res.status, r.message, r.reason);
  }
  const type = res.headers?.get?.("content-type") ?? "";
  if (type && !type.includes("text/event-stream")) throw new Cut();
  let ended = false;
  const hand = (e: TutorEvent) => {
    if (e.event === "done" || e.event === "error") ended = true;
    onEvent(e);
  };
  try {
    const reader = res.body?.getReader();
    const decoder = new TextDecoder();
    if (!reader) {
      // No stream to read (an old runtime): the whole answer at once.
      parseEvents((await res.text()) + "\n\n").events.forEach(hand);
    } else {
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
        const { events, rest } = parseEvents(done ? `${buffer}\n\n` : buffer);
        buffer = rest;
        events.forEach(hand);
        if (done) break;
      }
    }
  } catch {
    // iOS says "cannot parse response" when the connection is cut mid-way.
    throw new Cut();
  }
  if (!ended) throw new Cut();
}

/** One line for a question, cut at a word (the conversation's contents). */
export function turnLabel(content: string, max = 72): string {
  const line = content.replace(/\s+/g, " ").trim();
  if (line.length <= max) return line;
  const cut = line.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[,;:.]+$/, "")}…`;
}
