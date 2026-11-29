// A web link that opened the app from outside it: an exam's address in an
// email or a WhatsApp message, https://kings.danitex.org/exams/12, or a
// computer's sign-in QR code read by the phone's own camera,
// https://app.danitex.org/qr/<id> (danitex School claims /exams/* and /qr/*
// on every school's address, danitex Prep /qr/* on app.danitex.org:
// app.config.ts and the apple-app-site-association files). The router hands it over before the
// app knows who is signed in, or at which school, so it is held here and
// opened by the root layout once somebody is signed in (openLink: the
// exam's screen when the link is on the school signed in to, the in-app
// browser for another school's). Signed out, it waits through choosing the
// school and signing in. Kept in memory only: a link is about now.
import { useSyncExternalStore } from "react";

import { originOf, PLATFORM_HOST, PREP_SCHEME, VARIANT, type Variant } from "./config";

let held: string | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const l of listeners) l();
}

/** Holds a link to open once somebody is signed in; a newer one replaces it. */
export function holdLink(url: string): void {
  held = url;
  notify();
}

/** The held link, handed over once: it is no longer held. */
export function takeLink(): string | null {
  const url = held;
  held = null;
  if (url) notify();
  return url;
}

/** The held link, for a screen to react when one arrives. */
export function useHeldLink(): string | null {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => held);
}

/** What the router opens for a system path (+native-intent.tsx). A web
 * link is held and the router goes to the app's start (on launch) or stays
 * where it is (already open); the app's own scheme's paths go on as they are,
 * but for a platform sign-in code danitex School handed on to Prep
 * (danitex-prep://qr/<id>, lib/links.ts "handoff"), which is held as the
 * web link it came from, so it waits for sign-in and is checked against the
 * address signed in to like any other. */
export function systemPath(path: string, initial: boolean, variant: Variant = VARIANT): string | null {
  const handed = variant === "prep" ? handedQr(path) : null;
  if (handed) {
    holdLink(`${originOf(PLATFORM_HOST)}/qr/${handed}`);
    return initial ? "/" : null;
  }
  if (!/^https?:\/\//i.test(path)) return path;
  holdLink(path);
  return initial ? "/" : null;
}

// The code's id in danitex-prep://qr/<id>, or null; the id's rule is the
// web link's (lib/links.ts QR_PATH, lib/signin qrIdFrom).
function handedQr(path: string): string | null {
  const prefix = `${PREP_SCHEME}://qr/`.toLowerCase();
  if (!path.toLowerCase().startsWith(prefix)) return null;
  const id = path.slice(prefix.length).replace(/\/$/, "");
  return /^[A-Za-z0-9_-]{16,}$/.test(id) ? id : null;
}
