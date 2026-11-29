// Copied from web/src/complabs/browser/browser.ts; keep the two in step.
// The browser lab's browser: tabs, each with its own back and forward;
// the address bar; bookmarks; history; downloads; the padlock; and what a
// careful user refuses (a program dressed as a document, a "you have won"
// box, a certificate warning, a form that wants a bank card PIN or a
// password on a page that is not secure). Every operation returns a new
// browser, or the reason it cannot be done in the learner's words. Tasks
// are judged on this state. No React here.

import {
  addressOf, ENGINE, HOME, linkTo, pageOf, parseUrl, queryOf, search, searchAddress, siteOf, urlText,
  type Block, type Page, type Part, type Result, type Site, type Threat, type Url, type Web,
} from './web';

// The browser's own pages, as a real browser has (chrome://history and so on).
export const INTERNAL = { history: 'browser://history', downloads: 'browser://downloads', bookmarks: 'browser://bookmarks' } as const;
const internalNames: Record<string, string> = { [INTERNAL.history]: 'History', [INTERNAL.downloads]: 'Downloads', [INTERNAL.bookmarks]: 'Bookmarks' };

export interface Tab {
  id: number;
  // The addresses this tab has shown, and which one it shows now: Back and
  // Forward move along it, and a new page cuts off what was ahead.
  stack: readonly string[];
  at: number;
}

export interface Bookmark { title: string; url: string }
export interface Download { name: string; size: string; host: string; from: string }

export interface Browser {
  web: Web;
  tabs: readonly Tab[];
  // The id of the tab in front.
  active: number;
  nextId: number;
  bookmarks: readonly Bookmark[];
  // Every page shown, oldest first.
  visited: readonly { url: string; title: string }[];
  downloads: readonly Download[];
  // A file the browser has stopped to ask about: keep it, or discard it.
  asking: (Download & { threat: Threat }) | null;
  // Pages whose pop-up box has been closed.
  closedPopups: readonly string[];
  // Hosts whose certificate warning the learner went past.
  proceeded: readonly string[];
  // The threats refused, and those fallen for (threat ids).
  refused: readonly string[];
  fallen: readonly string[];
  // Hosts with a sign-in kept in a cookie, and hosts with files in the cache.
  cookies: readonly string[];
  cached: readonly string[];
  // While practising, a threat fallen for is explained at once; in the
  // mastery check nothing is.
  coach: boolean;
  // What a task asks to be typed beside the browser: a fact found, or the
  // parts of an address. Null when the task does not ask.
  answer: string | null;
  parts: { address: string; typed: Partial<Record<Part, string>> } | null;
}

export type Done = Browser | string;

// ---- What a tab shows ----

export type View =
  | { kind: 'page'; address: string; url: Url; site: Site; page: Page }
  | { kind: 'search'; address: string; q: string; results: Result[] }
  | { kind: 'unreachable'; address: string; host: string }
  | { kind: 'cert'; address: string; url: Url; site: Site }
  | { kind: 'missing'; address: string; url: Url; site: Site }
  | { kind: 'internal'; address: string; which: keyof typeof INTERNAL };

export function viewOf(b: Browser, address: string): View {
  const which = (Object.keys(INTERNAL) as (keyof typeof INTERNAL)[]).find((k) => INTERNAL[k] === address);
  if (which) return { kind: 'internal', address, which };
  const url = parseUrl(address);
  const site = url && siteOf(b.web, url.host);
  if (!url || !site) return { kind: 'unreachable', address, host: url?.host ?? address };
  if (site.badCert && !b.proceeded.includes(site.host)) return { kind: 'cert', address, url, site };
  if (site.host === ENGINE && url.path === '/search') { const q = queryOf(url); return { kind: 'search', address, q, results: search(b.web, q) }; }
  const page = pageOf(site, url.path);
  if (!page) return { kind: 'missing', address, url, site };
  // A page behind a sign-in shows its sign-in page to anyone not signed in.
  if (page.signIn !== undefined && !b.cookies.includes(site.host)) {
    const login = pageOf(site, page.signIn);
    if (login) return { kind: 'page', address, url, site, page: login };
  }
  return { kind: 'page', address, url, site, page };
}

export const tabOf = (b: Browser, id = b.active) => b.tabs.find((t) => t.id === id) as Tab;
export const addressIn = (t: Tab) => t.stack[t.at] as string;
export const current = (b: Browser): View => viewOf(b, addressIn(tabOf(b)));

export function titleOf(v: View): string {
  switch (v.kind) {
    case 'page': return v.page.title;
    case 'search': return `${v.q} - FindIt search`;
    case 'unreachable': return v.host;
    case 'cert': return 'Privacy error';
    case 'missing': return '404 Not Found';
    case 'internal': return internalNames[v.address] as string;
  }
}

// What the padlock says. "secure": https with a certificate that proves the
// site is the one named. "insecure": plain http, so what is typed travels
// unprotected. "dangerous": a certificate warning was passed by.
export type Security = 'secure' | 'insecure' | 'dangerous' | 'browser' | 'none';
export function securityOf(v: View): Security {
  if (v.kind === 'internal') return 'browser';
  if (v.kind === 'unreachable') return 'none';
  if (v.kind === 'search') return 'secure';
  if (v.site.badCert) return 'dangerous';
  return v.url.protocol === 'https' ? 'secure' : 'insecure';
}

// The pop-up box over the page in front, if it is up.
export function popupOf(b: Browser) {
  const v = current(b);
  return v.kind === 'page' && v.page.popup && !b.closedPopups.includes(v.address) ? v.page.popup : null;
}

// ---- Starting ----

export function browserOf(web: Web, opts: {
  tabs?: readonly string[]; coach?: boolean; bookmarks?: readonly Bookmark[]; visited?: readonly string[]; cookies?: readonly string[]; answer?: boolean; parts?: string;
} = {}): Browser {
  const addresses = opts.tabs && opts.tabs.length > 0 ? opts.tabs : [HOME];
  const tabs = addresses.map((a, i) => ({ id: i + 1, stack: [a], at: 0 }));
  const b: Browser = {
    web, tabs, active: tabs[tabs.length - 1]!.id, nextId: tabs.length + 1, bookmarks: opts.bookmarks ?? [], visited: [], downloads: [], asking: null,
    closedPopups: [], proceeded: [], refused: [], fallen: [], cookies: opts.cookies ?? [], cached: [], coach: opts.coach ?? true,
    answer: opts.answer ? '' : null, parts: opts.parts ? { address: opts.parts, typed: {} } : null,
  };
  // History as if those pages had been read earlier, then the tabs' own pages.
  return [...(opts.visited ?? []), ...addresses].reduce((x, a) => seen(x, a), b);
}

// A page shown is in History and its files are in the cache.
function seen(b: Browser, address: string): Browser {
  const v = viewOf(b, address);
  if (v.kind === 'internal' || v.kind === 'unreachable') return b;
  const host = parseUrl(address)?.host;
  return {
    ...b,
    visited: [...b.visited, { url: address, title: titleOf(v) }],
    cached: host && v.kind !== 'cert' && !b.cached.includes(host) ? [...b.cached, host] : b.cached,
  };
}

function withTab(b: Browser, tab: Tab): Browser {
  return { ...b, tabs: b.tabs.map((t) => (t.id === tab.id ? tab : t)) };
}

// ---- Moving about ----

// Show an address in the tab in front: what was ahead of it is cut off. An
// address on one of the web's sites is given the protocol the site uses,
// as a site sends a browser from http to https.
export function open(b: Browser, address: string): Browser {
  let to = address;
  const url = parseUrl(address);
  const site = url && siteOf(b.web, url.host);
  if (url && site) to = urlText({ ...url, host: site.host, protocol: site.https ? 'https' : 'http' });
  const tab = tabOf(b);
  return seen(withTab(b, { ...tab, stack: [...tab.stack.slice(0, tab.at + 1), to], at: tab.at + 1 }), to);
}

// An address bar is not a search box, but it does both: an address goes
// straight to that site; anything else (words, a space, no dot) is handed
// to the search engine.
export function looksLikeAddress(typed: string): boolean {
  const t = typed.trim();
  return /^https?:\/\//i.test(t) || /^browser:\/\//i.test(t) || /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(t);
}

export function go(b: Browser, typed: string): Done {
  const t = typed.trim();
  if (!t) return 'Type an address, or some words to search for.';
  if (!looksLikeAddress(t)) return open(b, searchAddress(t));
  if (/^browser:\/\//i.test(t)) return Object.values(INTERNAL).includes(t.toLowerCase() as never) ? open(b, t.toLowerCase()) : `The browser has no page called ${t}.`;
  const full = /^https?:\/\//i.test(t) ? t : `https://${t}`;
  const url = parseUrl(full);
  if (!url) return `"${t}" is not an address the browser can read.`;
  return open(b, urlText(url));
}

// A link on the page in front.
export function follow(b: Browser, to: string): Done {
  const v = current(b);
  // History and Bookmarks list full addresses.
  if (v.kind === 'internal') return open(b, to);
  if (v.kind !== 'page' && v.kind !== 'search') return 'There is no link here.';
  if (popupOf(b)) return 'The box over the page is in the way. Close it first.';
  const from = v.kind === 'page' ? v.url : (parseUrl(v.address) as Url);
  return open(b, linkTo(from, to));
}

export const canBack = (b: Browser) => tabOf(b).at > 0;
export const canForward = (b: Browser) => tabOf(b).at < tabOf(b).stack.length - 1;

export function back(b: Browser): Done {
  const tab = tabOf(b);
  if (!canBack(b)) return 'This tab has no page before this one.';
  return withTab(b, { ...tab, at: tab.at - 1 });
}

export function forward(b: Browser): Done {
  const tab = tabOf(b);
  if (!canForward(b)) return 'Forward goes only to a page you came back from.';
  return withTab(b, { ...tab, at: tab.at + 1 });
}

// Reloading asks the site for the page again: it is shown as it now is
// (after signing in or out, say). Nothing else changes.
export function reload(b: Browser): Browser {
  return { ...b };
}

export const home = (b: Browser): Browser => open(b, HOME);

// ---- Tabs ----

export function newTab(b: Browser, address = HOME): Browser {
  const tab: Tab = { id: b.nextId, stack: [address], at: 0 };
  return seen({ ...b, tabs: [...b.tabs, tab], active: tab.id, nextId: b.nextId + 1 }, address);
}

export function switchTab(b: Browser, id: number): Browser {
  return b.tabs.some((t) => t.id === id) ? { ...b, active: id } : b;
}

// Closing the tab in front brings forward the one to its right, or, at the
// end, the one to its left, as browsers do.
export function closeTab(b: Browser, id: number): Done {
  if (b.tabs.length === 1) return 'This is the only tab: closing it would close the browser. Open another tab first, or go to another page in this one.';
  const i = b.tabs.findIndex((t) => t.id === id);
  if (i < 0) return b;
  const tabs = b.tabs.filter((t) => t.id !== id);
  const active = b.active !== id ? b.active : (tabs[i] ?? tabs[i - 1] as Tab).id;
  // A box waiting about a download belongs to the window, not the tab: it stays.
  return { ...b, tabs, active };
}

// ---- Bookmarks ----

export const isBookmarked = (b: Browser, address: string) => b.bookmarks.some((m) => m.url === address);

// The star: bookmarks the page in front, or, when it is bookmarked, removes it.
export function toggleBookmark(b: Browser): Done {
  const v = current(b);
  if (v.kind !== 'page' && v.kind !== 'search') return 'There is no page here to bookmark.';
  if (isBookmarked(b, v.address)) return { ...b, bookmarks: b.bookmarks.filter((m) => m.url !== v.address) };
  return { ...b, bookmarks: [...b.bookmarks, { title: titleOf(v), url: v.address }] };
}

export function removeBookmark(b: Browser, url: string): Browser {
  return { ...b, bookmarks: b.bookmarks.filter((m) => m.url !== url) };
}

// ---- Downloads ----

// A second file of the same name is saved as "name (1).ext", as browsers do.
function savedName(b: Browser, name: string): string {
  if (!b.downloads.some((d) => d.name === name)) return name;
  const dot = name.indexOf('.');
  const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
  for (let n = 1; ; n++) if (!b.downloads.some((d) => d.name === `${stem} (${n})${ext}`)) return `${stem} (${n})${ext}`;
}

// A file link on the page in front. A program is not saved at once: the
// browser stops to ask, and the learner keeps it or discards it.
export function download(b: Browser, name: string): Done {
  const v = current(b);
  if (v.kind !== 'page') return 'There is no file here.';
  if (popupOf(b)) return 'The box over the page is in the way. Close it first.';
  const file = v.page.blocks.find((x): x is Extract<Block, { kind: 'file' }> => x.kind === 'file' && x.name === name);
  if (!file) return 'There is no such file on this page.';
  const d: Download = { name: file.name, size: file.size, host: v.site.host, from: v.address };
  if (file.threat) return { ...b, asking: { ...d, threat: file.threat } };
  return { ...b, downloads: [...b.downloads, { ...d, name: savedName(b, file.name) }] };
}

const add = (list: readonly string[], x: string) => (list.includes(x) ? list : [...list, x]);

export function keep(b: Browser): Done {
  if (!b.asking) return b;
  const { threat, ...d } = b.asking;
  return { ...b, asking: null, downloads: [...b.downloads, { ...d, name: savedName(b, d.name) }], fallen: add(b.fallen, threat.id) };
}

export function discard(b: Browser): Done {
  if (!b.asking) return b;
  return { ...b, asking: null, refused: add(b.refused, b.asking.threat.id) };
}

// ---- Pop-ups and certificate warnings ----

export function closePopup(b: Browser): Browser {
  const p = popupOf(b);
  if (!p) return b;
  return { ...b, closedPopups: add(b.closedPopups, current(b).address), refused: add(b.refused, p.threat.id) };
}

export function claim(b: Browser): Browser {
  const p = popupOf(b);
  if (!p) return b;
  const v = current(b) as Extract<View, { kind: 'page' }>;
  return open({ ...b, closedPopups: add(b.closedPopups, v.address), fallen: add(b.fallen, p.threat.id) }, linkTo(v.url, p.to));
}

// "Back to safety" goes back a page, or home when there is none.
export function backToSafety(b: Browser): Browser {
  const v = current(b);
  if (v.kind !== 'cert' || !v.site.badCert) return b;
  const refused = { ...b, refused: add(b.refused, v.site.badCert.id) };
  const tab = tabOf(refused);
  if (tab.at > 0) return withTab(refused, { ...tab, at: tab.at - 1 });
  return withTab(seen(refused, HOME), { ...tab, stack: [HOME], at: 0 });
}

export function proceed(b: Browser): Browser {
  const v = current(b);
  if (v.kind !== 'cert' || !v.site.badCert) return b;
  return seen({ ...b, proceeded: add(b.proceeded, v.site.host), fallen: add(b.fallen, v.site.badCert.id) }, v.address);
}

// ---- Forms ----

export type Filled = { user: string; password: string } | { card: string; pin: string };

// The form on the page in front, sent. To a page with a threat it is the
// threat fallen for, whatever was typed. To the school's own sign-in it
// signs in: a cookie is kept for the site, and its page opens.
export function submit(b: Browser, filled: Filled): Done {
  const v = current(b);
  const form = v.kind === 'page' ? v.page.blocks.find((x): x is Extract<Block, { kind: 'form' }> => x.kind === 'form') : undefined;
  if (v.kind !== 'page' || !form) return 'There is no form here.';
  if (popupOf(b)) return 'The box over the page is in the way. Close it first.';
  const empty = 'user' in filled ? !filled.user.trim() || !filled.password : !filled.card.trim() || !filled.pin;
  if (empty) return 'Fill in both boxes first.';
  if (form.threat) return { ...b, fallen: add(b.fallen, form.threat.id) };
  const signedIn = { ...b, cookies: add(b.cookies, v.site.host) };
  return form.next ? open(signedIn, addressOf(v.site, form.next)) : signedIn;
}

// What was sent to a page that should not have had it.
export function sentTo(b: Browser, v: View): Threat | null {
  if (v.kind !== 'page') return null;
  const form = v.page.blocks.find((x): x is Extract<Block, { kind: 'form' }> => x.kind === 'form');
  return form?.threat && b.fallen.includes(form.threat.id) ? form.threat : null;
}

// ---- Clearing browsing data ----

export interface Clear { history: boolean; cookies: boolean; cache: boolean }

// Cookies hold sign-ins: clearing them signs this browser out of every
// site. The cache holds copies of pages and pictures so they load faster:
// clearing it frees space and signs nobody out.
export function clearData(b: Browser, what: Clear): Done {
  if (!what.history && !what.cookies && !what.cache) return 'Choose what to clear.';
  return { ...b, visited: what.history ? [] : b.visited, cookies: what.cookies ? [] : b.cookies, cached: what.cache ? [] : b.cached };
}

// ---- What a task asks to be typed ----

export const setAnswer = (b: Browser, text: string): Browser => (b.answer === null ? b : { ...b, answer: text });
export const setPart = (b: Browser, part: Part, text: string): Browser => (b.parts === null ? b : { ...b, parts: { ...b.parts, typed: { ...b.parts.typed, [part]: text } } });

export { HOME };
