// Night reading: a warm tint over the whole app that takes out much of the
// blue light, for studying late, as the website has it (web/src/ui/night.ts;
// the hours and the choices are the same). Off, on, or on from 7 pm to 6 am
// by the phone's clock, at one of three strengths. Kept on this phone only
// (AsyncStorage, "dx:night"), never on the account, and kept through a
// sign-out (lib/wipe.ts KEPT): it is about the phone and the room, not the
// person signed in.
//
// How it is drawn (components/NightTint): a see-through amber view laid over
// the screen that takes no touches. The website multiplies instead
// (mix-blend-mode), which keeps black black; on a phone that needs Android
// 10 or later and draws the whole screen twice more on every frame on
// Android, which the cheap phones many students use cannot spare, and a
// phone without it would show a solid amber sheet. A plain see-through layer
// works on every phone, costs nothing per frame, and only needs gentler
// amounts on the dark scheme so black does not turn brown (TINTS below).
//
// Automatic is checked when the hour turns 7 pm or 6 am (a timer set to the
// next change, never polling) and whenever the app comes back to the front,
// since timers stop while the app is in the background.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AppState } from "react-native";

import type { Scheme } from "@/lib/theme";

export type NightMode = "off" | "on" | "auto";
export type NightStrength = "gentle" | "medium" | "strong";
export type Night = { mode: NightMode; strength: NightStrength };

/** The default: off, at the middle strength once turned on. */
export const NIGHT_DEFAULT: Night = { mode: "off", strength: "medium" };

/** Automatic's hours, by the phone's clock: from 7 pm until 6 am. */
export const NIGHT_FROM_HOUR = 19;
export const NIGHT_TO_HOUR = 6;

export const NIGHT_KEY = "dx:night";

/** The words for each choice, as on the website. Automatic says its hours,
 * so nobody has to guess when it comes on. */
export const nightModeWords: Record<NightMode, string> = { off: "Off", on: "On", auto: "7 pm–6 am" };
export const nightStrengthWords: Record<NightStrength, string> = { gentle: "Gentle", medium: "Medium", strong: "Strong" };

/** The layer's colour and how much of it covers the screen, per scheme and
 * strength. On white, light's strong keeps about 70% of the blue and 87% of
 * the green; dark uses less and a deeper amber, so its black stays near
 * black while its white text warms. */
export const NIGHT_TINTS: Record<Scheme, { colour: string; alpha: Record<NightStrength, number> }> = {
  light: { colour: "255,140,30", alpha: { gentle: 0.14, medium: 0.24, strong: 0.34 } },
  dark: { colour: "200,90,0", alpha: { gentle: 0.08, medium: 0.13, strong: 0.19 } },
};

/** The layer's colour for a scheme and strength, as rgba(). */
export function tintFor(scheme: Scheme, strength: NightStrength): string {
  const t = NIGHT_TINTS[scheme];
  return `rgba(${t.colour},${t.alpha[strength]})`;
}

const MODES: readonly NightMode[] = ["off", "on", "auto"];
const STRENGTHS: readonly NightStrength[] = ["gentle", "medium", "strong"];

/** True from 7 pm until 6 am on the phone's clock. */
export function isNightHour(now: Date): boolean {
  const h = now.getHours();
  return h >= NIGHT_FROM_HOUR || h < NIGHT_TO_HOUR;
}

/** Whether the tint shows now for this setting. */
export function nightShows(n: Night, now: Date): boolean {
  return n.mode === "on" || (n.mode === "auto" && isNightHour(now));
}

/** The next 7 pm or 6 am after `now`: when Automatic next changes. */
export function nextNightChange(now: Date): Date {
  const at = (day: number, hour: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + day, hour, 0, 0, 0);
  const h = now.getHours();
  if (h < NIGHT_TO_HOUR) return at(0, NIGHT_TO_HOUR);
  if (h < NIGHT_FROM_HOUR) return at(0, NIGHT_FROM_HOUR);
  return at(1, NIGHT_TO_HOUR);
}

/** A stored value read back; anything unreadable is the default, field by
 * field. */
export function parseNight(raw: string | null): Night {
  if (!raw) return NIGHT_DEFAULT;
  try {
    const v = JSON.parse(raw) as Partial<Night> | null;
    return {
      mode: MODES.includes(v?.mode as NightMode) ? (v?.mode as NightMode) : NIGHT_DEFAULT.mode,
      strength: STRENGTHS.includes(v?.strength as NightStrength) ? (v?.strength as NightStrength) : NIGHT_DEFAULT.strength,
    };
  } catch {
    return NIGHT_DEFAULT;
  }
}

type Ctx = { night: Night; setNight: (n: Night) => void; showing: NightStrength | null; loaded: boolean };
const NightCtx = createContext<Ctx>({ night: NIGHT_DEFAULT, setNight: () => {}, showing: null, loaded: true });

// The phone's clock; one function for good, so the timer below is not set
// again on every render.
const clock = () => new Date();

// Longest wait between checks on Automatic, in case the phone's clock is
// changed while the app is open.
const MAX_WAIT_MS = 10 * 60_000;

// Keep the first frame tinted when storage responds normally. An optional
// preference must not keep the app on its splash if storage stops replying.
const TINT_WAIT_MS = 2500;

/** Holds the setting for the whole app and works out, on Automatic's hours
 * and on coming back to the front, whether the tint shows. `now` fixes the
 * clock (tests). */
export function NightProvider({ children, now = clock }: { children: ReactNode; now?: () => Date }) {
  const [night, setState] = useState<Night>(NIGHT_DEFAULT);
  // The splash can go once the read succeeds, fails or takes too long.
  const [loaded, setLoaded] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => { if (live) setLoaded(true); }, TINT_WAIT_MS);
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(NIGHT_KEY);
        // A late read still applies unless the reader has chosen a new
        // setting. Only the initial state is the default object itself.
        if (live) setState((cur) => (cur === NIGHT_DEFAULT ? parseNight(raw) : cur));
      } catch {
        // Leave the stored value alone and keep the current tint.
      } finally {
        clearTimeout(timer);
        if (live) setLoaded(true);
      }
    })();
    return () => { live = false; clearTimeout(timer); };
  }, []);
  // Automatic only: wake at the next change and on coming back to the front.
  // On and Off never change by themselves, so they set no timer at all.
  useEffect(() => {
    if (night.mode !== "auto") return;
    const t0 = now();
    const wait = Math.min(nextNightChange(t0).getTime() - t0.getTime(), MAX_WAIT_MS);
    const timer = setTimeout(() => setTick((n) => n + 1), Math.max(wait, 1000));
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") setTick((n) => n + 1); });
    return () => { clearTimeout(timer); sub.remove(); };
  }, [night.mode, tick, now]);
  const setNight = useCallback((n: Night) => {
    setState(n);
    AsyncStorage.setItem(NIGHT_KEY, JSON.stringify(n)).catch(() => {});
  }, []);
  // Worked out on each render: a timer or a return to the front renders
  // again (setTick), and so reads the hour again.
  const showing = nightShows(night, now()) ? night.strength : null;
  // The value changes only when what the controls or the layer show does,
  // so a timer's or a return to the front's check that changes nothing
  // re-renders nothing below.
  const value = useMemo(() => ({ night, setNight, showing, loaded }), [night, setNight, showing, loaded]);
  return createElement(NightCtx.Provider, { value }, children);
}

/** The setting on this phone, and a way to change it. */
export function useNight(): [Night, (n: Night) => void] {
  const c = useContext(NightCtx);
  return [c.night, c.setNight];
}

/** Whether the splash can stop waiting for the stored tint. */
export function useNightLoaded(): boolean {
  return useContext(NightCtx).loaded;
}

/** The strength showing now, or null while the tint is off. */
export function useNightShowing(): NightStrength | null {
  return useContext(NightCtx).showing;
}
