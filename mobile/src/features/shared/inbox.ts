// The Inbox's pages (docs/push.md): newest first, 30 a page, the next page
// asked with `before` (the oldest id held). Pages are joined here, without
// repeating a notice that arrived twice (a notice marked read moves nothing,
// but a refresh of the first page while older pages are held must not show
// it twice). Pure, so the tests hold it.
import type { InboxNotice, InboxPage } from "@/api/learn";

export const INBOX_PAGE = 30;

export function joinPages(pages: readonly InboxPage[]): InboxNotice[] {
  const seen = new Set<number>();
  const out: InboxNotice[] = [];
  for (const p of pages) for (const n of p.notices ?? []) {
    if (seen.has(n.id)) continue;
    seen.add(n.id);
    out.push(n);
  }
  return out;
}

/** The `before` for the page after this one, or undefined at the end. */
export function nextBefore(page: InboxPage): number | undefined {
  const list = page.notices ?? [];
  return page.more && list.length ? list[list.length - 1].id : undefined;
}

/** The icon for a notice's kind. */
export function kindIcon(kind: InboxNotice["kind"]): "award" | "bell" | "chat" | "clipboard" | "info" {
  switch (kind) {
    case "results": return "award";
    case "announcement": return "bell";
    case "message": return "chat";
    case "assignment": return "clipboard";
    default: return "info";
  }
}

/** The empty Inbox's words, naming what arrives in this app, as the
 * website's Inbox does for its address (web/src/inbox/InboxPage.tsx).
 * danitex Prep signs in at the platform, whose Inbox never holds school
 * results: telling a Prep learner "report cards" show here (the Prep app
 * test, 2026-11-17) promised something that cannot come. danitex School
 * signs in at the school, where results, notices and work do arrive. */
export function emptyInboxText(variant: "prep" | "school"): string {
  return variant === "prep"
    ? "Messages and notices from danitex show here."
    : "Results, notices, messages and work from your school show here.";
}
