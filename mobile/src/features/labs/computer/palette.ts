// The computer labs' drawing colours: the website's --cl-* tokens
// (web/src/complabs/complabs.css), light and dark, so a part looks the same
// on the phone as in the browser in either scheme. A drawing takes them from
// useCl(), which follows the phone's light or dark setting.
import { Platform } from "react-native";

import { palettes, useScheme, type Scheme } from "@/lib/theme";

// The drawn parts, as the website's light block.
const drawnLight = {
  case: "#e9edf0", cage: "#dde3e7", bay: "#cfd7dc", pcb: "#2f7d5b", trace: "#5fb08b",
  metal: "#c3ccd2", metalLine: "#8f9ba3", dark: "#232a2f", chip: "#2c343a", gold: "#d9a93a",
  ram: "#2d6fb3", cablePower: "#e0a800", cableData: "#d64545", label: "#f7f8f9", outline: "#56636b",
  folder: "#f2c14e", folderBack: "#dba42f", sheet: "#ffffff", sheetEdge: "#9aa6ad",
  purple: "#8b5fbf", green: "#3fa66b", blue: "#3b78c4", pink: "#e58aa8",
  lampOff: "#d5dadd", lampOn: "#f6c445",
};

// The website's dark block, value for value (purple, green, blue and pink
// have no dark values there, so they stay).
const drawnDark: typeof drawnLight = {
  ...drawnLight,
  case: "#1b2226", cage: "#222b30", bay: "#131a1d", pcb: "#215c43", trace: "#3f8a69",
  metal: "#6c7980", metalLine: "#414c52", dark: "#0b0f11", chip: "#0f1417", gold: "#c79a35",
  ram: "#2f67a3", cablePower: "#d9a400", cableData: "#d0504f", label: "#c9d2d7", outline: "#8c99a1",
  folder: "#d9a93a", folderBack: "#b98a25", sheet: "#dfe6ea", sheetEdge: "#74828a",
  lampOff: "#2c363b", lampOn: "#f6c445",
};

function make(scheme: Scheme) {
  const c = palettes[scheme];
  return {
    ...(scheme === "dark" ? drawnDark : drawnLight),
    // The app's own, for what is live or marked on a drawing.
    primary: c.primary, ok: c.ok, danger: c.danger, text: c.text, muted: c.muted, subtle: c.subtle,
    surface: c.card, surface2: c.well, borderStrong: c.borderStrong,
  };
}

export type LabColours = ReturnType<typeof make>;

// Both sets are made once, here, and only picked from while drawing.
const sets: Record<Scheme, LabColours> = { light: make("light"), dark: make("dark") };

/** The drawing colours for a scheme (for code that is not a component). */
export function clFor(scheme: Scheme): LabColours {
  return sets[scheme];
}

/** The drawing colours on screen now. */
export function useCl(): LabColours {
  return sets[useScheme()];
}

/** The words on a drawing in the app's own sans-serif. On a phone the
 * drawing's default is already the system font; a browser's SVG default is
 * a serif, which the web build (screenshots) would otherwise show. */
export const svgFont = Platform.OS === "web" ? "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" : undefined;

/** A file's extension band, by kind (the website's .cl-ext-* fills). The
 * same in both schemes: a coloured band with white letters on it, as a
 * real file manager draws it. */
export const extFill: Record<string, string> = {
  doc: "#2b62b5", txt: "#6b7780", sheet: "#1f7a4a", slide: "#c2542d", pdf: "#c62828",
  image: "#7a4fb5", sound: "#b0497a", video: "#8a5a12", app: "#37474f", other: "#6b7780",
};
