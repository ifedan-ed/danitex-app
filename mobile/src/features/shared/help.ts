// Ike's rules on the phone, the website's (web/src/help/help.ts):
// the conversation sent with each question (the last turns, each cut to
// 4000 characters), why a person is being asked in, and an article's
// pictures, which its Markdown names `pictures/<name>` and the API lists
// with their addresses; a collection's page and an article's contents;
// and the Ike conversation as the phone keeps it. Pure.
import type { HelpArticle, HelpCollection } from "@/api/learn";
import type { IconName } from "@/components/Icon";
import { headings } from "@/features/learn/reading";

export type ChatItem = { kind: "you" | "bot"; text: string; cited?: { slug: string; title: string }[]; offer?: boolean };
export type HandoverReason = "asked" | "not_found" | "account" | "upset";

/** How many turns go back with a question: enough for "and the second one?". */
export const HISTORY_TURNS = 24;

export function historyOf(items: readonly ChatItem[]): { role: "user" | "assistant"; text: string }[] {
  return items.map((it) => ({ role: it.kind === "you" ? ("user" as const) : ("assistant" as const), text: it.text.slice(0, 4000) })).slice(-HISTORY_TURNS);
}

export const reasonText: Record<HandoverReason, string> = {
  asked: "You asked for a person.",
  not_found: "Our articles could not sort this out, so a person will answer.",
  account: "This needs someone to look at the account itself.",
  upset: "Sorry this has not sorted it out yet.",
};

/** The article's Markdown with its pictures pointed at their addresses, as
 * the lesson reader takes them (key → address). */
/** Whether a picture key is one of an article's own. */
export const helpKey = (key: string) => /^pictures\/[A-Za-z0-9._-]+$/.test(key);

export function articlePictures(a: Pick<HelpArticle, "body" | "pictures">): { body: string; images: Record<string, string>; sizes: Record<string, { width: number; height: number }> } {
  const images: Record<string, string> = {};
  const sizes: Record<string, { width: number; height: number }> = {};
  const byName = new Map((a.pictures ?? []).map((p) => [p.src.replace(/^pictures\//, ""), p]));
  // Only the article's own pictures, by their name; anything else in the
  // Markdown is left for the reader, which shows it as a missing picture.
  const body = a.body.replace(/!\[([^\]]*)\]\(pictures\/([^)\s]+)\)/g, (whole, alt: string, name: string) => {
    const p = byName.get(name);
    if (!p) return whole;
    const key = `pictures/${name}`;
    // The phone-sized copy where there is one (images.md).
    const shown = p.phone ?? p;
    images[key] = shown.url;
    sizes[key] = { width: shown.width, height: shown.height };
    return `![${alt}](${key})`;
  });
  return { body, images, sizes };
}

// ── The live chat with support (help desk) ────────────────────────────
// After a handover while somebody from support is online, the person and
// support write in the same place (docs/help-centre.md, Handing over). The
// app asks for what is new every few seconds, as the website does
// (web/src/help/help.ts), keyed by the chat's own key (X-Chat-Key), not the
// sign-in: the key is what the handover handed this phone.

export type LiveMessage = { id: number; author: "person" | "support" | "system"; name: string; body: string; created_at: string };
export type LiveChat = { reference: string; key: string; status: "waiting" | "active" | "ended"; messages: LiveMessage[] };

/** What arrived merged into what the screen has, in order, each once. */
export function mergeMessages(have: readonly LiveMessage[], arrived: readonly LiveMessage[]): LiveMessage[] {
  const byID = new Map(have.map((m) => [m.id, m]));
  for (const m of arrived) byID.set(m.id, m);
  return [...byID.values()].sort((a, b) => a.id - b.id);
}

/** The newest message's id: the next poll asks only for what came after. */
export const lastID = (ms: readonly LiveMessage[]) => ms.reduce((n, m) => Math.max(n, m.id), 0);

/** How often to ask: every 3 s while the app is in front (support may be
 * typing back), every 15 s behind, as the website does for a hidden tab. */
export function pollEvery(inFront: boolean): number {
  return inFront ? 3_000 : 15_000;
}

/** Where a chat is kept on the phone, so leaving Ike (or the app)
 * and coming back carries on the same chat. */
export const LIVE_CHAT_KEY = "dx:help-live-chat";

// ── Collections ──────────────────────────────────────────────────────
// A collection has a page of its own, as on the website
// (web/src/help/CollectionPage.tsx): its articles in the collection's
// order, each with its one line.

type Entry = { slug: string; title: string; summary: string };

/** The collection and its articles, in its order; a slug the library does
 * not list is skipped (the website does the same). Null for no such
 * collection. */
export function collectionOf<E extends Entry>(lib: { collections?: HelpCollection[] | null; articles?: E[] | null } | undefined, slug: string): { collection: HelpCollection; articles: E[] } | null {
  const collection = lib?.collections?.find((c) => c.slug === slug);
  if (!collection) return null;
  const bySlug = new Map((lib?.articles ?? []).map((a) => [a.slug, a]));
  const articles = (collection.articles ?? []).map((s) => bySlug.get(s)).filter((a): a is E => a !== undefined);
  return { collection, articles };
}

/** "1 article", "12 articles". */
export const articleCount = (n: number) => `${n} ${n === 1 ? "article" : "articles"}`;

// The collections' icons as collections.txt names them (lucide's names,
// web/src/help/icons.ts), drawn with the app's own icons. A name not here
// is a book, as on the website.
const COLLECTION_ICONS: Record<string, IconName> = {
  rocket: "zap",
  settings: "gear",
  users: "users",
  "file-text": "doc",
  "graduation-cap": "school",
  "clipboard-list": "clipboard",
  "bed-double": "home",
  timer: "timer",
  "book-open": "book",
  "shield-check": "shield",
  "credit-card": "money",
  lock: "lock",
  receipt: "doc",
  award: "award",
};
export const collectionIcon = (name: string): IconName => COLLECTION_ICONS[name] ?? "book";

// ── An article's contents ────────────────────────────────────────────
// The website lists the ## headings ("On this page") when there are two or
// more. `k` is the heading's place among ALL the headings, which is how
// ReadingView reports where each is drawn (onHeadingAt), so a tap can
// scroll to it as a lesson's contents do.

export function articleContents(body: string): { k: number; text: string }[] {
  const list = headings(body).map((h, k) => ({ k, text: h.text, level: h.level })).filter((h) => h.level === 2);
  return list.length > 1 ? list.map(({ k, text }) => ({ k, text })) : [];
}

// ── The Ike conversation, kept ───────────────────────────────
// The website keeps it in the tab (sessionStorage, web/src/help/help.ts),
// so it follows the reader from article to article. A phone has no tab,
// so the app keeps it under ASK_KEY until the person starts a new one,
// signs out (lib/wipe.ts: it is one person's) or leaves it a week; a
// conversation older than that is no longer one anybody is in.

/** A request a person answers by email, which the learner can still write
 * to (the website's AddToRequest): its reference and the chat key the
 * hand-off gave, and what they have added since, each shown "Sent to the
 * team". Kept with the conversation, so it outlives an ended live chat,
 * whose own record the phone lets go of (LIVE_CHAT_KEY). */
export type AddTo = { reference: string; key: string };
export type KeptAsk = { items: ChatItem[]; handover: { reason: HandoverReason; summary: string } | null; sent: string | null; to?: AddTo | null; added?: string[] };
export const emptyAsk: KeptAsk = { items: [], handover: null, sent: null };
export const ASK_KEY = "dx:help-ask";
export const ASK_KEPT_FOR = 7 * 24 * 3_600_000;
// At most this many messages are kept: the API reads back only the last
// HISTORY_TURNS, and a kept chat should never grow without end.
export const ASK_KEPT_ITEMS = 100;

const isItem = (x: unknown): x is ChatItem =>
  !!x && typeof x === "object" && ((x as ChatItem).kind === "you" || (x as ChatItem).kind === "bot") && typeof (x as ChatItem).text === "string";

/** What was kept, or an empty conversation when nothing (or nothing
 * usable, or nothing recent) was. Never throws: what is kept is a
 * convenience. */
export function readAsk(raw: string | null | undefined, now: number): KeptAsk {
  if (!raw) return emptyAsk;
  try {
    const c = JSON.parse(raw) as Partial<KeptAsk> & { at?: number };
    if (typeof c.at !== "number" || now - c.at > ASK_KEPT_FOR) return emptyAsk;
    const items = Array.isArray(c.items) ? c.items.filter(isItem) : [];
    const handover = c.handover && typeof c.handover.summary === "string" && c.handover.reason in reasonText ? c.handover : null;
    const to = c.to && typeof c.to.reference === "string" && typeof c.to.key === "string" ? { reference: c.to.reference, key: c.to.key } : null;
    const added = to && Array.isArray(c.added) ? c.added.filter((t): t is string => typeof t === "string") : [];
    return { items, handover, sent: typeof c.sent === "string" ? c.sent : null, ...(to ? { to, added } : {}) };
  } catch {
    return emptyAsk;
  }
}

/** The conversation as it is kept, or null when there is nothing to keep
 * (the key is then removed). */
export function writeAsk(c: KeptAsk, now: number): string | null {
  if (!c.items.length && !c.handover && !c.sent && !c.to) return null;
  const request = c.to ? { to: c.to, added: (c.added ?? []).slice(-ASK_KEPT_ITEMS) } : {};
  return JSON.stringify({ items: c.items.slice(-ASK_KEPT_ITEMS), handover: c.handover, sent: c.sent, ...request, at: now });
}
