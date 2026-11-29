// The status bar's words over a dark header. The root layout sets the bar
// from the scheme (dark words in light, light words in dark); a screen whose
// top is a dark ground in both schemes (School's Home, under the school's
// deep colour) claims light words while it is the screen in front, and the
// root layout reads the claim in the same place it sets the bar, so the one
// setting decides and a return to the app keeps it. Without this, School's
// Home in light mode drew the clock and the battery dark on dark green
// (walkthrough 2026-11-28).
import { useCallback, useSyncExternalStore } from "react";
import { useFocusEffect } from "expo-router";

let claims = 0;
const listeners = new Set<() => void>();
const notify = () => { for (const l of listeners) l(); };

/** Light words claimed by the screen in front. */
export function useLightBarClaimed(): boolean {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => claims > 0);
}

/** The style the bar's words take: light over a claimed dark header, else the scheme's. */
export function barStyle(scheme: "light" | "dark", claimed: boolean): "light" | "dark" {
  return claimed || scheme === "dark" ? "light" : "dark";
}

/** Claims light words while the calling screen is focused. */
export function useLightStatusBar(): void {
  useFocusEffect(useCallback(() => {
    claims += 1;
    notify();
    return () => { claims -= 1; notify(); };
  }, []));
}
