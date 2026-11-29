// The school's mailbox in danitex School (docs/webmail.md): the rules
// (replies, forwards, addresses, limits, the page a message is shown in,
// what a link does) and the screens as a school admin uses them.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";

import { configure } from "@/api/client";
import type { MailMessage } from "@/api/webmail";
import { ToastHost } from "@/components/ui";
import { MailBox, MailCompose, MailRead, MailRow } from "@/features/school/Mail";
import {
  addressOf, bytes, draftProblem, forwardDraft, forwardSubject, looksLikeAddress, mailDecision, mailPage, movesFor, quotaLine,
  replyDraft, replySubject, splitAddresses, MAX_FILE_BYTES,
} from "@/features/school/mail";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock("@/lib/roles", () => ({
  useSchoolRoles: () => ({ ready: true, office: true, bursar: false, teaches: false, gate: false, houseMaster: false, parent: false, student: false }),
}));
jest.mock("@/features/school/mailFiles", () => ({
  pickMailFiles: jest.fn(async () => [{ uri: "file:///note.pdf", name: "note.pdf", type: "application/pdf", size: 1200 }]),
  readBase64: jest.fn(async () => "JVBERg=="),
}));

const slow = { timeout: 8000 };
// Rendering a screen the first time compiles it, which is slow on a busy machine.
jest.setTimeout(30_000);
const origin = "https://kings.danitex.org";

const message: MailMessage = {
  id: 42, folder: "inbox", from: { name: "Ada Obi", address: "ada@example.com" }, to: [{ name: "Kings College", address: "kings@danitex.org" }, { name: "", address: "bursar@example.com" }],
  cc: [{ name: "Head", address: "head@example.com" }], reply_to: [], subject: "Fees receipt", at: "2026-11-14T09:30:00Z",
  seen: true, size: 4000, html: "<p>Paid <a href=\"https://bank.example/r\">receipt</a></p>", text: "Paid in full.\nThanks",
  remote_images: 1, broken: false, deliveries: [],
  files: [{ index: 2, name: "receipt.pdf", content_type: "application/pdf", size: 1400, url: "/api/v1/webmail/files/tok" }],
};

describe("the rules", () => {
  test("sizes and the quota line", () => {
    expect(bytes(900)).toBe("900 B");
    expect(bytes(340 * 1024)).toBe("340 KB");
    expect(bytes(1.25 * 1024 ** 2)).toBe("1.3 MB");
    expect(quotaLine(120 * 1024 ** 2, 2 * 1024 ** 3)).toBe("120 MB of 2 GB");
  });

  test("addresses as typed, a quoted name's comma kept", () => {
    expect(splitAddresses(` a@b.co, "Obi, Ada" <ada@example.com>; c@d.ng\n`)).toEqual(["a@b.co", `"Obi, Ada" <ada@example.com>`, "c@d.ng"]);
    expect(looksLikeAddress("Ada <ada@example.com>")).toBe(true);
    expect(looksLikeAddress("ada@example")).toBe(false);
    expect(looksLikeAddress("not an address")).toBe(false);
    expect(addressOf({ name: "Obi, Ada", address: "ada@example.com" })).toBe(`"Obi, Ada" <ada@example.com>`);
    expect(addressOf({ name: "", address: "x@y.ng" })).toBe("x@y.ng");
  });

  test("Re: and Fwd: once", () => {
    expect(replySubject("Fees")).toBe("Re: Fees");
    expect(replySubject("RE: Fees")).toBe("RE: Fees");
    expect(forwardSubject("Fwd: Fees")).toBe("Fwd: Fees");
    expect(forwardSubject("Fees")).toBe("Fwd: Fees");
  });

  test("a reply goes to the sender (or their Reply-To); reply all adds the rest, never the school", () => {
    const one = replyDraft(message, "kings@danitex.org", false);
    expect(one.to).toBe("Ada Obi <ada@example.com>");
    expect(one.cc).toBe("");
    expect(one.replyTo).toBe(42);
    expect(one.text).toContain("Ada Obi wrote:\n> Paid in full.\n> Thanks");
    const all = replyDraft(message, "Kings@danitex.org", true);
    expect(all.cc).toBe("bursar@example.com, Head <head@example.com>");
    const viaReplyTo = replyDraft({ ...message, reply_to: [{ name: "", address: "office@ada.example" }] }, "kings@danitex.org", false);
    expect(viaReplyTo.to).toBe("office@ada.example");
    // The school's own sent mail: back to whom it went.
    const sent = replyDraft({ ...message, folder: "sent", from: { name: "Kings College", address: "kings@danitex.org" }, to: [{ name: "", address: "p@example.com" }], cc: [] }, "kings@danitex.org", true);
    expect(sent.to).toBe("p@example.com");
  });

  test("a forward carries the original's headers and words", () => {
    const f = forwardDraft(message);
    expect(f.forwardOf).toBe(42);
    expect(f.subject).toBe("Fwd: Fees receipt");
    expect(f.text).toContain("From: Ada Obi <ada@example.com>\n");
    expect(f.text).toContain("Paid in full.");
  });

  test("what stops a draft", () => {
    const d = { to: "a@example.com", cc: "", bcc: "", subject: "Hi", text: "" };
    expect(draftProblem(d, [])).toBeNull();
    expect(draftProblem({ ...d, to: "" }, [])).toMatch(/somebody/);
    expect(draftProblem({ ...d, cc: "nope" }, [])).toMatch(/nope is not/);
    expect(draftProblem({ ...d, subject: " " }, [])).toMatch(/subject/);
    const many = Array.from({ length: 21 }, (_, i) => `p${i}@example.com`).join(",");
    expect(draftProblem({ ...d, to: many }, [])).toMatch(/20 people/);
    const f = (size: number) => ({ uri: "u", name: "f", type: "x", size });
    expect(draftProblem(d, [f(1), f(1), f(1), f(1)])).toMatch(/3 files/);
    expect(draftProblem(d, [f(MAX_FILE_BYTES), f(1)])).toMatch(/4 MB/);
  });

  test("the page lets nothing load but the school's pictures, and https ones only when asked", () => {
    const off = mailPage("<p>x</p>", { origin, images: false });
    expect(off).toContain(`img-src data: ${origin};`);
    expect(off).toContain("default-src 'none'");
    expect(off).not.toContain("script-src");
    expect(off).toContain("<body><p>x</p></body>");
    expect(mailPage("", { origin, images: true })).toContain(`img-src data: ${origin} https:;`);
  });

  test("the message's own page loads once; links open outside; nothing else loads", () => {
    expect(mailDecision(origin + "/", origin, false)).toBe("load");
    expect(mailDecision("about:blank", origin, false)).toBe("load");
    expect(mailDecision(origin + "/", origin, true)).toBe("open");
    expect(mailDecision("https://bank.example/r", origin, true)).toBe("open");
    expect(mailDecision("mailto:a@example.com", origin, true)).toBe("open");
    expect(mailDecision("javascript:alert(1)", origin, true)).toBe("block");
    expect(mailDecision("file:///etc/hosts", origin, false)).toBe("block");
    expect(mailDecision("intent://x", origin, true)).toBe("block");
  });

  test("moves by folder: sent mail never to Junk or the Inbox", () => {
    expect(movesFor("inbox", false)).toEqual({ archive: true, junk: "junk", restore: null, deleteForGood: false });
    expect(movesFor("junk", false)).toMatchObject({ junk: "not-junk", deleteForGood: true, archive: false });
    expect(movesFor("trash", true)).toMatchObject({ junk: null, restore: "sent", deleteForGood: true });
    expect(movesFor("sent", true)).toMatchObject({ archive: true, junk: null });
  });
});

type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
let summaryStatus: number;
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;
const summary = { address: "kings@danitex.org", name: "Kings College", used_bytes: 120 * 1024 ** 2, quota_bytes: 2 * 1024 ** 3, full: true,
  unread: { inbox: 3, junk: 0 }, manage: true, can_send: true };

beforeEach(() => {
  sent = [];
  summaryStatus = 200;
  configure({ origin, tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    sent.push({ url: u, method, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (u.endsWith("/api/v1/webmail")) return summaryStatus === 200 ? reply(summary) : reply({ detail: "School admins only" }, summaryStatus);
    if (u.includes("/api/v1/webmail/messages?")) {
      return reply({ messages: [{ id: 7, folder: "inbox", from: message.from, to: message.to, subject: u.includes("folder=junk") ? "Prize" : "Fees receipt",
        snippet: "Paid", at: message.at, seen: false, attachments: 1, size: 4000 }], next: "" });
    }
    if (u.includes("/api/v1/webmail/messages/42")) {
      if (method === "PATCH") return reply({ ...message, folder: "archive" });
      return reply({ ...message, remote_images: u.includes("images=true") ? 0 : 1 });
    }
    if (u.endsWith("/api/v1/webmail/send")) return reply({ ...message, id: 50, folder: "sent" }, 201);
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

function wrap(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return <QueryClientProvider client={qc}><ToastHost>{ui}</ToastHost></QueryClientProvider>;
}

test("More shows Mail only to whom the API lets in", async () => {
  await render(wrap(<MailRow />));
  await waitFor(() => expect(screen.getByTestId("more-mail")).toBeTruthy(), slow);
  expect(screen.getByText("kings@danitex.org")).toBeTruthy();
  expect(screen.getByText("3")).toBeTruthy();
  summaryStatus = 403;
  await render(wrap(<MailRow />));
  await waitFor(() => expect(sent.filter((s) => s.url.endsWith("/api/v1/webmail"))).toHaveLength(2), slow);
  expect(screen.queryByTestId("more-mail")).toBeNull();
});

test("a folder: the quota, Mailbox full, the list, and switching folders", async () => {
  await render(wrap(<MailBox />));
  await waitFor(() => expect(screen.getByText("Fees receipt")).toBeTruthy(), slow);
  expect(screen.getByTestId("mail-quota").props.children).toBe("kings@danitex.org · 120 MB of 2 GB");
  expect(screen.getByTestId("mail-full")).toBeTruthy();
  expect(sent.some((s) => s.url.includes("folder=inbox"))).toBe(true);
  await fireEvent.press(screen.getByTestId("mail-folder-junk"));
  await waitFor(() => expect(screen.getByText("Prize")).toBeTruthy(), slow);
  expect(screen.getByTestId("mail-empty")).toBeTruthy();
});

test("reading: the HTML in a web view with no JavaScript, a link opened outside, images on asking", async () => {
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
  await render(wrap(<MailRead id={42} />));
  await waitFor(() => expect(screen.getByTestId("web-view")).toBeTruthy(), slow);
  const view = screen.getByTestId("web-view");
  expect(view.props.javaScriptEnabled).toBe(false);
  expect(view.props.allowFileAccess).toBe(false);
  expect(view.props.source.baseUrl).toBe(origin);
  expect(view.props.source.html).toContain("Content-Security-Policy");
  expect(view.props.source.html).not.toContain("https:;");
  // Its own page loads; after that a link is the phone's browser's.
  expect(view.props.onShouldStartLoadWithRequest({ url: origin })).toBe(true);
  await act(async () => view.props.onLoadEnd());
  expect(view.props.onShouldStartLoadWithRequest({ url: "https://bank.example/r" })).toBe(false);
  expect(open).toHaveBeenCalledWith("https://bank.example/r");
  expect(screen.getByText("receipt.pdf")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("mail-images"));
  await waitFor(() => expect(sent.some((s) => s.url.includes("/messages/42?images=true"))).toBe(true), slow);
  await waitFor(() => expect(screen.getByTestId("web-view").props.source.html).toContain("https:;"), slow);
  await fireEvent.press(screen.getByTestId("mail-archive"));
  await waitFor(() => expect(sent.find((s) => s.method === "PATCH")?.body).toEqual({ folder: "archive" }), slow);
  open.mockRestore();
});

test("a reply to all starts from the original and sends with its file", async () => {
  await render(wrap(<MailCompose reply={42} all />));
  await waitFor(() => expect(screen.getByTestId("mail-to").props.value).toBe("Ada Obi <ada@example.com>"), slow);
  expect(screen.getByTestId("mail-cc").props.value).toBe("bursar@example.com, Head <head@example.com>");
  expect(screen.getByTestId("mail-subject-input").props.value).toBe("Re: Fees receipt");
  await fireEvent.changeText(screen.getByTestId("mail-text-input"), "Thank you.");
  await fireEvent.press(screen.getByTestId("mail-attach"));
  await waitFor(() => expect(screen.getByText("note.pdf")).toBeTruthy(), slow);
  await fireEvent.press(screen.getByTestId("mail-send"));
  await waitFor(() => expect(sent.find((s) => s.url.endsWith("/webmail/send"))).toBeTruthy(), slow);
  expect(sent.find((s) => s.url.endsWith("/webmail/send"))?.body).toEqual({
    to: ["Ada Obi <ada@example.com>"], cc: ["bursar@example.com", "Head <head@example.com>"], bcc: [], subject: "Re: Fees receipt",
    text: "Thank you.", reply_to: 42, attachments: [{ name: "note.pdf", content_type: "application/pdf", data: "JVBERg==" }],
  });
});

test("a draft with nobody to send to is not sent", async () => {
  await render(wrap(<MailCompose />));
  await fireEvent.changeText(screen.getByTestId("mail-subject-input"), "Hello");
  await fireEvent.press(screen.getByTestId("mail-send"));
  await waitFor(() => expect(screen.getByText("Add somebody to send it to")).toBeTruthy(), slow);
  expect(sent.some((s) => s.url.endsWith("/webmail/send"))).toBe(false);
});
