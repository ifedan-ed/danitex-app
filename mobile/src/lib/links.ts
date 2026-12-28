// Where a link in a lesson, a help article, a forum post or a tutor answer
// goes when it is tapped. A link to a danitex page the app has a screen for
// opens that screen in the app (a lesson links the next lesson; a help
// article links another); every other link opens in the in-app browser
// sheet, so the reader comes straight back; mail and phone links go to the
// phone's own apps. The mapping is pure (appRouteForLink), so tests hold it.
import { Linking } from "react-native";
import * as WebBrowser from "expo-web-browser";

import { currentOrigin } from "@/api/client";
import { BASE_DOMAIN, PLATFORM_HOST, PREP_SCHEME, VARIANT, type Variant } from "./config";

// "handoff": another danitex app's link, tried first; when that app is not
// on the phone the system refuses it and the web page opens instead.
export type LinkTarget =
  | { kind: "app"; route: string }
  | { kind: "web"; url: string }
  | { kind: "os"; url: string }
  | { kind: "handoff"; url: string; fallback: string };

// A sign-in QR code's path (the server's /qr/<id>: internal/api/signin_qr.go;
// lib/signin qrIdFrom reads the same id).
const QR_PATH = /^\/qr\/([A-Za-z0-9_-]{16,})\/?$/;

type Rule = [RegExp, (m: RegExpMatchArray) => string];

// The website's paths (web/src/App.tsx, forum/ForumRoutes.tsx,
// help/HelpCentre.tsx) and the app's screen for each. Help and the forums
// are in both apps' trees; Prep's learning and School's daily pages each
// only in their own app.
const BOTH: Rule[] = [
  [/^\/schools\/help\/?$/, () => "/help"],
  [/^\/schools\/help\/c\/([^/]+)\/?$/, (m) => `/help/collection/${m[1]}`],
  [/^\/schools\/help\/([^/]+)\/?$/, (m) => `/help/article/${m[1]}`],
  [/^\/inbox\/?$/, () => "/inbox"],
  [/^\/(account|settings)\/?$/, () => "/account"],
];

const PREP: Rule[] = [
  [/^\/forums\/?$/, () => "/forums"],
  [/^\/forums\/t\/(\d+)\/?$/, (m) => `/forums/thread/${m[1]}`],
  [/^\/forums\/b\/([^/]+)\/?$/, (m) => `/forums/board/${m[1]}`],
  [/^\/forums\/groups\/?$/, () => "/forums/groups"],
  [/^\/forums\/groups\/(\d+)\/?$/, (m) => `/forums/group/${m[1]}`],
  // Search, notifications, a person, the forum name and a group's invite (app/(app)/forums).
  [/^\/forums\/search\/?$/, () => "/forums/search"],
  [/^\/forums\/notifications\/?$/, () => "/forums/notifications"],
  [/^\/forums\/people\/([a-z0-9_]{3,30})\/?$/, (m) => `/forums/person/${m[1]}`],
  [/^\/forums\/settings\/?$/, () => "/forums/settings"],
  [/^\/forums\/invites\/([A-Za-z0-9-]{10,14})\/?$/, (m) => `/forums/invite/${m[1]}`],
  [/^\/learn\/?$/, () => "/learn"],
  // The website's Lessons page is the Learn tab's lessons and their search.
  [/^\/learn\/lessons\/?$/, () => "/learn"],
  [/^\/learn\/lessons\/subjects\/(\d+)\/?$/, (m) => `/learn/subject/${m[1]}`],
  [/^\/learn\/lessons\/(\d+)\/?$/, (m) => `/learn/lesson/${m[1]}`],
  [/^\/learn\/videos\/?$/, () => "/learn/videos"],
  // The virtual labs (web/src/learn/VirtualLabsPage.tsx and the pages it opens).
  [/^\/learn\/labs\/?$/, () => "/learn/labs"],
  [/^\/learn\/labs\/sessions\/(\d+)\/?$/, (m) => `/prep/session/${m[1]}`],
  // A lab session's result and review are a session's, as the website's are.
  [/^\/learn\/labs\/sessions\/(\d+)\/result\/?$/, (m) => `/prep/result/${m[1]}`],
  [/^\/learn\/labs\/sessions\/(\d+)\/review\/?$/, (m) => `/prep/review/${m[1]}`],
  [/^\/learn\/photosynthesis\/?$/, () => "/learn/labs/photosynthesis"],
  [/^\/learn\/photosynthesis\/([a-z-]+)\/?$/, (m) => `/learn/labs/photosynthesis/${m[1]}`],
  [/^\/learn\/electricity\/?$/, () => "/learn/labs/electricity"],
  [/^\/learn\/electricity\/([a-z]+)\/?$/, (m) => `/learn/labs/electricity/${m[1]}`],
  [/^\/learn\/computer-labs\/?$/, () => "/learn/labs/computer"],
  [/^\/learn\/computer-labs\/([a-z]+)\/?$/, (m) => `/learn/labs/computer/${m[1]}`],
  [/^\/learn\/atlas\/?$/, () => "/learn/atlas"],
  [/^\/learn\/atlas\/([a-z0-9-]+)\/?$/, (m) => `/learn/atlas/${m[1]}`],
  [/^\/library\/?$/, () => "/learn/library"],
  [/^\/library\/([^/]+)\/?$/, (m) => `/learn/book/${m[1]}`],
  [/^\/library\/([^/]+)\/read\/([^/]+)\/?$/, (m) => `/learn/book/${m[1]}/${m[2]}`],
  // "Read" with no chapter opens the book's page, its chapters one tap away.
  [/^\/library\/([^/]+)\/read\/?$/, (m) => `/learn/book/${m[1]}`],
  [/^\/forums\/q\/(\d+)\/?$/, (m) => `/forums/question/${m[1]}`],
  // Scholarships and mentoring for a learner (web/src/scholarships, web/src/programmes/public, web/src/mentoring).
  [/^\/scholarships\/?$/, () => "/scholarships"],
  [/^\/scholarships\/sit\/?$/, () => "/scholarships/sit"],
  [/^\/s\/([^/]+)\/([^/]+)\/?$/, (m) => `/scholarships/${m[1]}/${m[2]}`],
  [/^\/s\/([^/]+)\/([^/]+)\/winners\/?$/, (m) => `/scholarships/${m[1]}/${m[2]}/winners`],
  [/^\/mentoring\/?$/, () => "/mentoring"],
  [/^\/mentoring\/(\d+)\/?$/, (m) => `/mentoring/${m[1]}`],
  [/^\/mentoring\/meetings\/(\d+)\/?$/, (m) => `/mentoring/meeting/${m[1]}`],
  [/^\/prep\/?$/, () => "/"],
  [/^\/prep\/browse\/?$/, () => "/prep/browse"],
  [/^\/prep\/browse\/(\d+)\/?$/, (m) => `/prep/browse/${m[1]}`],
  [/^\/prep\/tutor\/?$/, () => "/tutor"],
  [/^\/prep\/tutor\/(\d+)\/?$/, (m) => `/tutor/${m[1]}`],
  [/^\/prep\/sessions\/(\d+)\/?$/, (m) => `/prep/session/${m[1]}`],
  [/^\/prep\/sessions\/(\d+)\/result\/?$/, (m) => `/prep/result/${m[1]}`],
  [/^\/prep\/sessions\/(\d+)\/review\/?$/, (m) => `/prep/review/${m[1]}`],
  [/^\/prep\/(start|saved|history|packs|cbt|mocks|practicals|theory)\/?$/, (m) => `/prep/${m[1]}`],
  [/^\/prep\/(practicals|theory)\/(\d+)\/?$/, (m) => `/prep/${m[1]}/${m[2]}`],
  // A JAMB CBT paper is a session in the app's player, and its result the
  // session's result; a SAT practice test has its own screens.
  [/^\/prep\/cbt\/(\d+)\/?$/, (m) => `/prep/session/${m[1]}`],
  [/^\/prep\/cbt\/(\d+)\/result\/?$/, (m) => `/prep/result/${m[1]}`],
  [/^\/prep\/sat\/?$/, () => "/prep/sat"],
  [/^\/prep\/sat\/(\d+)\/?$/, (m) => `/prep/sat/${m[1]}`],
  [/^\/prep\/sat\/(\d+)\/result\/?$/, (m) => `/prep/sat/${m[1]}/result`],
  // An organisation's page of programmes, and danitex's own scholarships'
  // older address (web/src/scholarships/RegisterPage.tsx: danitex is the
  // organisation "danitex").
  [/^\/s\/([^/]+)\/?$/, (m) => `/scholarships/${m[1]}`],
  [/^\/scholarships\/(?!sit\/?$)([^/]+)\/?$/, (m) => `/scholarships/danitex/${m[1]}`],
];

const SCHOOL: Rule[] = [
  [/^\/results\/?$/, () => "/results"],
  [/^\/fees\/?$/, () => "/school/fees"],
  [/^\/pay\/([^/]+)\/?$/, (m) => `/school/fees/${m[1]}`],
  [/^\/messages\/?$/, () => "/school/messages"],
  [/^\/messages\/(\d+)\/?$/, (m) => `/school/messages/${m[1]}`],
  [/^\/assignments\/?$/, () => "/school/assignments"],
  [/^\/leave\/?$/, () => "/school/leave"],
  [/^\/timetable\/?$/, () => "/school/timetable"],
  [/^\/my-library-books\/?$/, () => "/school/my-library-books"],
  [/^\/staff\/school-library\/?$/, () => "/school/library-desk"],
  [/^\/exams\/?$/, () => "/school/exams"],
  [/^\/exams\/(\d+)\/?$/, (m) => `/school/exam/${m[1]}`],
  [/^\/exams\/(\d+)\/result\/?$/, (m) => `/school/exam/${m[1]}/result`],
  [/^\/events\/(\d+)\/?$/, (m) => `/school/event/${m[1]}`],
];

const PLATFORM = [BASE_DOMAIN, `www.${BASE_DOMAIN}`, PLATFORM_HOST];

/** The app's screen for a link, or where else it opens. `origin` is where
 * the app is signed in (api/client currentOrigin): a relative link is on it. */
export function appRouteForLink(href: string, origin: string, variant: Variant = VARIANT): LinkTarget | null {
  const raw = String(href || "").trim();
  if (!raw) return null;
  if (/^(mailto|tel|sms):/i.test(raw)) return { kind: "os", url: raw };
  let url: URL;
  try {
    url = new URL(raw, origin || `https://${PLATFORM_HOST}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const here = (() => { try { return new URL(origin).host.toLowerCase(); } catch { return ""; } })();
  const host = url.host.toLowerCase();
  // Pages on the address signed in to have the app's screens. On
  // danitex's own addresses (the help centre, Prep's pages) the help
  // centre is in both apps; another school's address is never this one's.
  // A computer's sign-in QR code (https://<address>/qr/<id>, the website's
  // QrApprovePage), read by the phone's own camera or tapped in a message,
  // opens the app's approve screen on that code, as scanning it in the app
  // does; only for the address this phone is signed in to, the one place
  // whose sign-ins it can approve (lib/signin qrIdFrom's rule).
  const qr = url.pathname.match(QR_PATH);
  if (qr && host === here) return { kind: "app", route: `/approve-signin?qr=${qr[1]}` };
  // A platform code reached danitex School: School's wildcard link
  // (app.config.ts) covers app.danitex.org too, so a phone with both apps
  // may open it here. Only Prep can approve it (it signs in there), so it
  // goes on to Prep by Prep's scheme, and to the website when Prep is not
  // on the phone.
  if (qr && variant === "school" && host === PLATFORM_HOST) {
    return { kind: "handoff", url: `${PREP_SCHEME}://qr/${qr[1]}`, fallback: url.toString() };
  }
  const rules = host === here ? [...BOTH, ...(variant === "prep" ? PREP : SCHOOL)]
    : PLATFORM.includes(host) ? [...BOTH, ...(variant === "prep" ? PREP : [])]
      : [];
  for (const [re, to] of rules) {
    const m = url.pathname.match(re);
    if (m) return { kind: "app", route: to(m) };
  }
  return { kind: "web", url: url.toString() };
}

/** Opens a tapped link where it belongs (`variant` for tests, as
 * appRouteForLink's). */
export function openLink(href: string, variant: Variant = VARIANT): void {
  const t = appRouteForLink(href, currentOrigin(), variant);
  if (!t) return;
  // expo-router is loaded when a link is first tapped, not when MathText
  // is: every screen draws text through MathText, and the router module
  // (navigation's ES modules) has no business in a text component's imports.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  if (t.kind === "app") (require("expo-router") as typeof import("expo-router")).router.push(t.route as never);
  else if (t.kind === "os") Linking.openURL(t.url).catch(() => {});
  else if (t.kind === "handoff") Linking.openURL(t.url).catch(() => WebBrowser.openBrowserAsync(t.fallback).catch(() => {}));
  else WebBrowser.openBrowserAsync(t.url).catch(() => {});
}
