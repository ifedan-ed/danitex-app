// The learner's atlas theme, kept on the phone (the website keeps it in the
// browser: web/src/atlas/theme.ts). One value shared by every drawing on
// screen, so choosing a theme redraws the list, the figure and its
// thumbnails together. It names the phone's preference, not the person, so
// it stays through a sign-out (lib/wipe.ts, KEPT).
import { useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { lookOf, type AtlasTheme, type Look } from "./draw";

export const THEME_KEY = "dx:atlas-theme";

let current: Look = lookOf(null);
let loaded = false;
// Set by a choice made before the stored one was read, which then must not undo it.
let chosen = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

// Read once, on the first drawing that asks: until then Textbook stands in,
// which is also what a phone with nothing stored shows.
function load() {
  if (loaded) return;
  loaded = true;
  AsyncStorage.getItem(THEME_KEY).then((v) => {
    const look = lookOf(v);
    if (!chosen && look !== current) { current = look; tell(); }
  }, () => {});
}

function subscribe(on: () => void) {
  load();
  listeners.add(on);
  return () => { listeners.delete(on); };
}

const read = () => current;

/** The look every atlas drawing is in. */
export function useAtlasLook(): Look {
  return useSyncExternalStore(subscribe, read, read);
}

/** Choose a theme: shown at once, and kept for next time. A phone that
 * cannot save keeps it for this visit. */
export function setAtlasTheme(theme: AtlasTheme): void {
  chosen = true;
  current = lookOf(theme);
  tell();
  AsyncStorage.setItem(THEME_KEY, theme).catch(() => {});
}

/** For tests: forget what was read, as a fresh start of the app. */
export function forgetAtlasLook(): void {
  current = lookOf(null);
  loaded = false;
  chosen = false;
}
