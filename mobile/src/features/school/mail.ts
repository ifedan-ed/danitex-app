// The school mailbox's rules on the phone (docs/webmail.md), kept apart
// from the screens (Mail.tsx) so the tests hold them: which folders there
// are, what a reply or a forward starts as, who a reply goes to, the limits
// on files, and the page a message's HTML is shown in.
//
// The page matters most. The API has already sanitised the HTML (no
// scripts, no forms, pictures from elsewhere left out unless asked for);
// the phone adds its own walls on top, because a message is written by
// whoever sent it: the web view runs no JavaScript, the page carries a
// Content-Security-Policy that lets nothing load but the school's own
// signed pictures (and https pictures once the reader asks), and no link
// is ever followed inside the app (mailDecision).
import type { Folder, MailMessage, MailPerson } from "@/api/webmail";

export const folders: [Folder, string][] = [
  ["inbox", "Inbox"], ["sent", "Sent"], ["archive", "Archive"], ["junk", "Junk"], ["trash", "Trash"],
];

export function folderName(f: string): string {
  return folders.find(([k]) => k === f)?.[1] ?? "Mail";
}

/** The mail queue's own limits on what one message carries (the API's
 * mail.MaxAttachments and MaxAttachmentBytes): checked here first, so the
 * person hears it before a long upload on mobile data. */
export const MAX_FILES = 3;
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
/** To, Cc and Bcc together (the API's webmailMaxRecipients). */
export const MAX_PEOPLE = 20;

export function bytes(n: number): string {
  if (n >= 1024 ** 3) return `${trim(n / 1024 ** 3)} GB`;
  if (n >= 1024 ** 2) return `${trim(n / 1024 ** 2)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

function trim(x: number): string {
  return x >= 10 ? String(Math.round(x)) : String(Math.round(x * 10) / 10);
}

/** "120 MB of 2 GB". */
export function quotaLine(used: number, quota: number): string {
  return `${bytes(used)} of ${bytes(quota)}`;
}

export function who(p: MailPerson | undefined | null): string {
  if (!p) return "";
  return p.name || p.address;
}

/** A person as an address line takes them: "Name <address>", or the address. */
export function addressOf(p: MailPerson): string {
  if (!p.name || p.name === p.address) return p.address;
  // A name with a comma or quote is quoted, as the API's parser expects.
  const name = /[",;<>@]/.test(p.name) ? `"${p.name.replace(/["\\]/g, "")}"` : p.name;
  return `${name} <${p.address}>`;
}

/** What the person typed in an address box, one address each: split on
 * commas, semicolons and new lines, but never inside a quoted name. */
export function splitAddresses(text: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    if (!quoted && (ch === "," || ch === ";" || ch === "\n")) {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const bare = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/;

/** An address the API will read: a bare address, or a name and one in <>. */
export function looksLikeAddress(a: string): boolean {
  const m = /^(.*)<([^<>]+)>$/.exec(a.trim());
  return bare.test((m ? m[2] : a).trim());
}

function plainAddress(a: string): string {
  const m = /<([^<>]+)>$/.exec(a.trim());
  return (m ? m[1] : a).trim().toLowerCase();
}

/** "Re: Fees", never "Re: Re: Fees". */
export function replySubject(subject: string): string {
  const s = subject.trim();
  return /^re:/i.test(s) ? s : `Re: ${s}`;
}

export function forwardSubject(subject: string): string {
  const s = subject.trim();
  return /^(fwd?|fw):/i.test(s) ? s : `Fwd: ${s}`;
}

/** A date as a quote's line says it, on Lagos time like the rest of the app. */
export function mailDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" }).format(new Date(iso));
}

/** The words of a message for a reply or a forward: the API's text, which
 * for a message with only HTML is the HTML's words, so nothing is derived
 * from markup on the phone. */
function bodyOf(m: MailMessage): string {
  return (m.text || "").replace(/\r\n/g, "\n").trim();
}

/** A reply's body: room to write, then the original quoted. */
export function quoteReply(m: MailMessage): string {
  const quoted = bodyOf(m).split("\n").map((l) => (l ? `> ${l}` : ">")).join("\n");
  return `\n\nOn ${mailDate(m.at)}, ${who(m.from)} wrote:\n${quoted}`;
}

/** A forward's body: room to write, then the original as it was. */
export function quoteForward(m: MailMessage): string {
  const to = (m.to ?? []).map(addressOf).join(", ");
  return `\n\n---------- Forwarded message ----------\nFrom: ${addressOf(m.from)}\nDate: ${mailDate(m.at)}\nSubject: ${m.subject}\nTo: ${to}\n\n${bodyOf(m)}`;
}

export type Draft = { to: string; cc: string; bcc: string; subject: string; text: string; replyTo?: number; forwardOf?: number };

/** What a reply starts as. A reply goes to the Reply-To the sender set,
 * else to whoever sent it; Reply all adds everyone else it went to, but
 * never the school itself. A reply to the school's own sent mail goes back
 * to the people it was sent to. */
export function replyDraft(m: MailMessage, self: string, all: boolean): Draft {
  const me = self.toLowerCase();
  const fromSelf = m.from.address.toLowerCase() === me;
  const first: MailPerson[] = fromSelf ? (m.to ?? []) : (m.reply_to?.length ? m.reply_to : [m.from]);
  const seen = new Set<string>([me]);
  const pick = (list: MailPerson[]) => list.filter((p) => {
    const a = p.address.toLowerCase();
    if (!a || seen.has(a)) return false;
    seen.add(a);
    return true;
  });
  const to = pick(first);
  const cc = all ? pick([...(fromSelf ? [] : m.to ?? []), ...(m.cc ?? [])]) : [];
  return { to: to.map(addressOf).join(", "), cc: cc.map(addressOf).join(", "), bcc: "", subject: replySubject(m.subject), text: quoteReply(m), replyTo: m.id };
}

export function forwardDraft(m: MailMessage): Draft {
  return { to: "", cc: "", bcc: "", subject: forwardSubject(m.subject), text: quoteForward(m), forwardOf: m.id };
}

export type Picked = { uri: string; name: string; type: string; size: number };

/** Why the draft cannot go yet, or null when it can. */
export function draftProblem(d: Draft, files: Picked[]): string | null {
  const lists = [d.to, d.cc, d.bcc].map(splitAddresses);
  if (!lists[0].length) return "Add somebody to send it to";
  const bad = lists.flat().find((a) => !looksLikeAddress(a));
  if (bad) return `${bad} is not an email address`;
  const people = new Set(lists.flat().map(plainAddress));
  if (people.size > MAX_PEOPLE) return `At most ${MAX_PEOPLE} people at once`;
  if (!d.subject.trim()) return "Add a subject";
  return filesProblem(files);
}

export function filesProblem(files: Picked[]): string | null {
  if (files.length > MAX_FILES) return `At most ${MAX_FILES} files`;
  const total = files.reduce((n, f) => n + (f.size || 0), 0);
  if (total > MAX_FILE_BYTES) return `At most ${bytes(MAX_FILE_BYTES)} of files together`;
  return null;
}

/** The page a message's HTML is shown in. Its policy lets the page load no
 * script, no frame, no font and no connection; pictures only from the
 * school's own address (the API's signed addresses for pictures the
 * message carries) and data: pictures, and https ones once the reader has
 * asked to show images. The base styles keep a newsletter's fixed widths
 * inside the phone's screen. */
// The page is white paper with dark ink in both schemes, deliberately: a
// message's HTML carries its sender's own colours (dark text, coloured
// tables) made for a white page, and recolouring it would hide some of it.
// So these literals are palettes.light's paper, paperInk and primary.
export function mailPage(html: string, opts: { origin: string; images: boolean }): string {
  const img = ["data:", opts.origin, opts.images ? "https:" : ""].filter(Boolean).join(" ");
  const csp = `default-src 'none'; style-src 'unsafe-inline'; img-src ${img}; form-action 'none'; base-uri 'none'`;
  return `<!doctype html><html><head><meta charset="utf-8">` +
    `<meta http-equiv="Content-Security-Policy" content="${csp}">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<style>html,body{margin:0;padding:0;background:#fff;color:#16201b;font:16px/1.5 -apple-system,system-ui,sans-serif;word-wrap:break-word;overflow-wrap:anywhere}` +
    `body{padding:4px 2px}img{max-width:100%;height:auto}table{max-width:100%}pre{white-space:pre-wrap}a{color:#1f6b4f}</style>` +
    `</head><body>${html}</body></html>`;
}

/** What the web view does with a navigation: load the message's own page
 * (its first load, from the school's address or about:blank), open a link
 * the person tapped in the phone's browser or mail app, and refuse
 * anything else. Never a second page inside the app. */
export function mailDecision(url: string, origin: string, loaded: boolean): "load" | "open" | "block" {
  const own = url === "about:blank" || url === origin || url === `${origin}/` || url.startsWith("data:text/html");
  if (!loaded && own) return "load";
  if (/^(https?:|mailto:|tel:)/i.test(url)) return "open";
  return "block";
}

/** The moves a message offers, by where it is and whether the school sent
 * it: sent mail never goes to the Inbox or Junk, received mail never to
 * Sent. Trash and Junk delete for good; elsewhere Delete moves to Trash. */
export function movesFor(folder: Folder, sentBySchool: boolean): { archive: boolean; junk: "junk" | "not-junk" | null; restore: Folder | null; deleteForGood: boolean } {
  const binned = folder === "trash" || folder === "junk";
  return {
    archive: folder !== "archive" && folder !== "trash" && folder !== "junk",
    junk: sentBySchool ? null : folder === "junk" ? "not-junk" : folder === "inbox" || folder === "archive" ? "junk" : null,
    restore: folder === "trash" ? (sentBySchool ? "sent" : "inbox") : null,
    deleteForGood: binned,
  };
}
