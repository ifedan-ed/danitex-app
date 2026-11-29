// danitex's look on the phone: the website's tokens (web/src/theme/tokens.css),
// light and dark, so the app and the site feel like one product; the shapes,
// spacing and type follow PedsHub's app, the standard the owner set
// (ui-quality-pedshub-standard). A school's own colour replaces `primary`
// in the School app once a school is chosen (useBrand in lib/brand.tsx); every
// other colour stays danitex's.
//
// Light or dark follows the phone's own setting (app.config.ts
// userInterfaceStyle "automatic") and changes while the app is open. So no
// screen reads a colour when its file loads: a component takes its palette
// from useColors() and its styles from a makeStyles() hook, and both follow
// the scheme SchemeProvider (app/_layout.tsx) passes down.
import { createContext, createElement, useContext, type ReactNode } from "react";
import { StyleSheet, useColorScheme } from "react-native";

export type Scheme = "light" | "dark";

const light = {
  bg: "#f3f6f4",
  card: "#ffffff",
  well: "#eef2ef",
  pressed: "#e4eae6",
  border: "#dfe6e2",
  borderStrong: "#c3cec8",
  line: "rgba(22,32,27,0.08)",
  /** A text field's ground. */
  input: "#ffffff",
  /** Pictures, and figures drawn as on paper: white in both schemes. */
  paper: "#ffffff",
  /** Text and lines drawn on `paper`: dark in both schemes. */
  paperInk: "#16201b",
  /** The dimmed screen behind a sheet or a dialog. */
  scrim: "rgba(10,22,16,0.48)",
  text: "#16201b",
  muted: "#4f5c55",
  subtle: "#626e67",
  primary: "#1f6b4f",
  primaryDeep: "#123e2e",
  primaryFg: "#ffffff",
  primarySoft: "#e9f2ee",
  primaryLine: "#a8c8ba",
  gold: "#e3b341",
  goldInk: "#8a6510",
  goldSoft: "#fcf4dc",
  /** Text on a gold fill. */
  onGold: "#231a00",
  ok: "#15803d",
  okBg: "#e7f5ec",
  okBd: "#a6d9b8",
  okFg: "#14532d",
  danger: "#c62828",
  dangerBg: "#fdecec",
  dangerBd: "#f3b4b4",
  dangerFg: "#8f1d1d",
  /** Text on a solid `danger` fill. */
  onDanger: "#ffffff",
  warn: "#b7791f",
  warnBg: "#fff5dc",
  warnBd: "#f1d38c",
  warnFg: "#6f4b00",
  info: "#2563a8",
  infoBg: "#eaf2fb",
  infoBd: "#aac8ea",
  infoFg: "#1d4a80",
  /** A card's lift: soft in light, a plain dark edge in dark. */
  shadow: {
    shadowColor: "#0e1a14",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
};

export type Palette = typeof light;

// The web's dark block, value for value. primary and its set are made by
// brandFrom below, as a school's colour is.
const darkBase: Palette = {
  ...light,
  bg: "#0e1311",
  card: "#151b18",
  well: "#1b2320",
  pressed: "#232d29",
  border: "#28332e",
  borderStrong: "#3a4741",
  line: "rgba(230,236,233,0.09)",
  input: "#111714",
  scrim: "rgba(0,0,0,0.62)",
  text: "#e6ece9",
  muted: "#a8b5af",
  subtle: "#8a9690",
  goldInk: "#f0c75e",
  goldSoft: "#2c2410",
  ok: "#5fd08e",
  okBg: "#10291b",
  okBd: "#2a6a45",
  okFg: "#a8ecc3",
  danger: "#ff8a80",
  dangerBg: "#33130f",
  dangerBd: "#7a2f28",
  dangerFg: "#ffc2bc",
  onDanger: "#2a0b08",
  warn: "#f0c75e",
  warnBg: "#2d2511",
  warnBd: "#6b5520",
  warnFg: "#f6dc9a",
  info: "#8fb8ff",
  infoBg: "#12223a",
  infoBd: "#2f4f7d",
  infoFg: "#c6dafc",
  shadow: {
    shadowColor: "#000000",
    shadowOpacity: 0.4,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
};

export const gutter = 16;
export const radius = 14;

/** #rrggbb: a mixed with b, `t` of the way from a to b. Anything unreadable
 * comes back as a. */
export function mix(a: string, b: string, t: number): string {
  const pa = /^#?([0-9a-f]{6})$/i.exec(a.trim());
  const pb = /^#?([0-9a-f]{6})$/i.exec(b.trim());
  if (!pa || !pb) return a;
  const na = parseInt(pa[1], 16);
  const nb = parseInt(pb[1], 16);
  const ch = (shift: number) => Math.round(((na >> shift) & 255) * (1 - t) + ((nb >> shift) & 255) * t);
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("")}`;
}

/** A colour a little darker, for a pressed or deep surface made from a
 * school's colour (hex in, hex out; anything unreadable comes back as is). */
export function darken(hex: string, amount = 0.3): string {
  return mix(hex, "#000000", amount);
}

/** The same colour mixed toward white: a soft ground behind the colour. */
export function soften(hex: string, amount = 0.9): string {
  return mix(hex, "#ffffff", amount);
}

/** Relative luminance (WCAG) of a #rrggbb colour. */
export function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const lin = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

/** WCAG contrast ratio of two #rrggbb colours. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export type Brand = { primary: string; deep: string; soft: string; line: string; onPrimary: string };

/** The whole set from one colour (danitex green when the colour is
 * unusable), for the scheme. One `primary` serves as a fill and as text on
 * a card, so in dark it is lightened until it reads at 4.5:1 on the dark
 * card. The text on it is white when white reads at 4.5:1, else dark. */
export function brandFrom(colour: string | null | undefined, scheme: Scheme = "light"): Brand {
  const base = colour && /^#[0-9a-f]{6}$/i.test(colour.trim()) ? colour.trim() : light.primary;
  if (scheme === "light") {
    const onPrimary = contrast(base, "#ffffff") >= 4.5 ? "#ffffff" : light.text;
    return { primary: base, deep: darken(base, 0.42), soft: soften(base, 0.9), line: soften(base, 0.6), onPrimary };
  }
  let primary = base;
  for (let t = 0.05; contrast(primary, darkBase.card) < 4.5 && t <= 1.001; t += 0.05) primary = mix(base, "#ffffff", t);
  const onPrimary = contrast(primary, "#ffffff") >= 4.5 ? "#ffffff" : darkBase.bg;
  return {
    primary,
    // The header and other deep grounds: the colour darkened, then toward the
    // dark page (the web's --header-bg in dark).
    deep: mix(darken(base, 0.42), "#050a08", 0.38),
    soft: mix(base, "#121815", 0.78),
    line: mix(base, "#121815", 0.45),
    onPrimary,
  };
}

function branded(p: Palette, scheme: Scheme): Palette {
  const b = brandFrom(p.primary, scheme);
  return { ...p, primary: b.primary, primaryDeep: b.deep, primaryFg: b.onPrimary, primarySoft: b.soft, primaryLine: b.line };
}

// Light keeps its hand-picked soft and line (the web's); dark derives them.
export const palettes: Record<Scheme, Palette> = { light, dark: branded(darkBase, "dark") };

const SchemeCtx = createContext<Scheme>("light");

/** Passes the phone's scheme down; `scheme` fixes one (tests, previews). */
export function SchemeProvider({ scheme, children }: { scheme?: Scheme; children: ReactNode }) {
  const phone = useColorScheme();
  const value: Scheme = scheme ?? (phone === "dark" ? "dark" : "light");
  return createElement(SchemeCtx.Provider, { value }, children);
}

/** "light" or "dark": what is on screen now. */
export function useScheme(): Scheme {
  return useContext(SchemeCtx);
}

/** The palette on screen now. */
export function useColors(): Palette {
  return palettes[useContext(SchemeCtx)];
}

/** A component's styles made from the palette:
 *   const useSt = makeStyles((c) => ({ box: { backgroundColor: c.card } }));
 * then `const st = useSt()` in each component that uses them. Each scheme's
 * sheet is made once, the first time it is asked for, and kept. */
export function makeStyles<T extends StyleSheet.NamedStyles<T> | StyleSheet.NamedStyles<any>>(
  make: (c: Palette) => T & StyleSheet.NamedStyles<any>,
): () => T {
  const made: Partial<Record<Scheme, T>> = {};
  return function useStyles(): T {
    const scheme = useContext(SchemeCtx);
    return (made[scheme] ??= StyleSheet.create(make(palettes[scheme])));
  };
}
