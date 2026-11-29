// How the atlas's data is turned into colours and marks on the phone,
// apart from React. The colours are the website's (web/src/atlas/atlas.css),
// in its three themes for the stage the drawings stand on: Textbook (light
// paper), Lab (a dark bench) and Exam (black on white, bold outlines). The
// app is light only, so Textbook and Exam are their light versions; Lab is
// dark in both on the website too. The anatomy keeps the same meaning
// (oxygenated red, deoxygenated blue, filtrate yellow) in every theme, so a
// learner moving between the phone and the website sees one atlas.
import type { AtlasFigure, AtlasFill, AtlasPart } from "./types";

export const fills: Record<AtlasFill, string> = {
  muscle: "#dfa193", "muscle-deep": "#c98577", cavity: "#f7e9e4", oxygenated: "#d4483f", deoxygenated: "#4377bd",
  mixed: "#8a5fa8", tissue: "#e8b4a8", "tissue-deep": "#c9837a", lining: "#f3cdbd", bone: "#efe3c8",
  cartilage: "#bcd3e0", enamel: "#fbfaf3", dentine: "#ecd9a0", fat: "#f6d77a", nerve: "#e0a81e",
  lymph: "#b9d98a", air: "#e3f1fb", fluid: "#f4e58a", liver: "#a5584a", bile: "#7fa650",
  gland: "#eab676", skin: "#d9a878", "skin-deep": "#a8683f", keratin: "#6b4a35", cell: "#f9dcd6",
  nucleus: "#6f4a9c", plasma: "#f6ecc0", mucus: "#cfe3f5", ink: "#4d2d28", "grey-matter": "#c4aca6",
  "white-matter": "#f6efe8", myelin: "#fbf1cf", pigment: "#5b3a2e", lens: "#e8f3f8", "clear-fluid": "#d7ebf5",
  fibrous: "#ece6d6", marrow: "#d9776a", fsh: "#2f74c9", lh: "#25935a", oestrogen: "#c23f8c",
  progesterone: "#d4820f", "relay-neurone": "#8a5fb3", "motor-neurone": "#4f8f3a", light: "#e09a12", glass: "#cfe4f0",
  insulin: "#1f8f8a", glucagon: "#c2571f", glucose: "#fff3c9",
  pathogen: "#7fae9a", antigen: "#c8366e", antibody: "#2c6fb7", toxin: "#e8892b", decay: "#5a3a22", pus: "#e8d27a",
};

// The Lab bench takes the website's dark colours for the anatomy: the
// light ones glare on a dark stage (atlas.css, [data-atlas-theme='lab']).
const labFills: Record<AtlasFill, string> = {
  muscle: "#a8695d", "muscle-deep": "#8c5247", cavity: "#3b2b28", oxygenated: "#d9534a", deoxygenated: "#4a80c8",
  mixed: "#8f66b0", tissue: "#b07a6f", "tissue-deep": "#8f554c", lining: "#c49a8a", bone: "#cfc3a4",
  cartilage: "#7f9aab", enamel: "#e9e7dc", dentine: "#c9b67c", fat: "#cfae55", nerve: "#d9a52a",
  lymph: "#8fb364", air: "#2a3d50", fluid: "#c9b955", liver: "#8a463a", bile: "#6d9145",
  gland: "#c4935a", skin: "#b98a5e", "skin-deep": "#8a5433", keratin: "#7a5a45", cell: "#c9a59e",
  nucleus: "#8a63b8", plasma: "#5a5238", mucus: "#6f93b8", ink: "#f0e4df", "grey-matter": "#8f7570",
  "white-matter": "#c2b6ab", myelin: "#d8c98f", pigment: "#3d2620", lens: "#58798a", "clear-fluid": "#33536a",
  fibrous: "#b9b2a2", marrow: "#b05a4f", fsh: "#5b9cf0", lh: "#4cc27e", oestrogen: "#e46bb2",
  progesterone: "#f0a540", "relay-neurone": "#a783d6", "motor-neurone": "#78b85a", light: "#f5c445", glass: "#4d7287",
  insulin: "#3fc1b8", glucagon: "#f08a4f", glucose: "#e9dca4",
  pathogen: "#5f9483", antigen: "#e3679a", antibody: "#5e9ce6", toxin: "#f2a552", decay: "#7d5638", pus: "#c9b45a",
};

/** The themes, as the website names them (web/src/atlas/theme.ts; that
 * file reads the browser's storage, so it is not imported). */
export const atlasThemes = [
  { id: "textbook", name: "Textbook" },
  { id: "lab", name: "Lab" },
  { id: "exam", name: "Exam" },
] as const;
export type AtlasTheme = (typeof atlasThemes)[number]["id"];
export const isAtlasTheme = (v: unknown): v is AtlasTheme => atlasThemes.some((t) => t.id === v);

/** The stage the drawings stand on, and the marks drawn over them. */
export interface Stage {
  bg: string; border: string; ink: string; inkMuted: string; halo: string; lead: string;
  line: string; valve: string; flow: string;
  /** The lit part, and the ink on it. */
  accent: string; onAccent: string;
  right: string; wrong: string;
}

/** Everything a theme sets: the stage, the anatomy's colours, how thick the
 * outlines are and how heavy the words on the drawing. */
export interface Look {
  theme: AtlasTheme;
  stage: Stage;
  fills: Record<AtlasFill, string>;
  edge: number;
  wordWeight: "700" | "800";
}

const verdict = { right: "#15803d", wrong: "#c62828" };

export const looks: Record<AtlasTheme, Look> = {
  textbook: {
    theme: "textbook", fills, edge: 2, wordWeight: "700",
    stage: {
      bg: "#fbf9f4", border: "#e6dfd2", ink: "#2b2522", inkMuted: "#6b625c", halo: "#fbf9f4", lead: "#a39890",
      line: "#4d2d28", valve: "#fff3c4", flow: "#ffffff",
      // The website's gold accent, with dark ink on it.
      accent: "#e3b341", onAccent: "#3b2a05", ...verdict,
    },
  },
  lab: {
    theme: "lab", fills: labFills, edge: 2, wordWeight: "700",
    stage: {
      bg: "#0d1a2c", border: "#1d3049", ink: "#e2ecf6", inkMuted: "#93a7bd", halo: "#0d1a2c", lead: "#55728f",
      line: "#160d0c", valve: "#ffe9a8", flow: "#ffffff",
      accent: "#5eead4", onAccent: "#042420", ...verdict,
    },
  },
  exam: {
    // As a paper prints it: the parts keep their colours, the lines go black and bolder.
    theme: "exam", fills, edge: 2.6, wordWeight: "800",
    stage: {
      bg: "#ffffff", border: "#111111", ink: "#000000", inkMuted: "#1f1f1f", halo: "#ffffff", lead: "#000000",
      line: "#000000", valve: "#fff3c4", flow: "#ffffff",
      accent: "#ffd400", onAccent: "#000000", ...verdict,
    },
  },
};

/** The theme a stored value names, or Textbook (the website's default)
 * for nothing stored or a value this build does not know. */
export const lookOf = (v: unknown): Look => looks[isAtlasTheme(v) ? v : "textbook"];

/** A named colour in a look, or the drawing's line colour for a name this
 * app does not know yet (newer content than the app): drawn, never left blank. */
export const fillOf = (name: string | undefined, look: Look = looks.textbook): string =>
  (name && name in look.fills ? look.fills[name as AtlasFill] : look.stage.line);

/** The layers that move (blood flow, gases): left out of the quiz, the
 * flashcards and the pictures on cards (web/src/atlas/content.ts). */
export function movingLayers(figure: AtlasFigure): ReadonlySet<string> {
  return new Set(figure.layers.filter((l) => l.moving).map((l) => l.id));
}

/** About how long a path is, in the drawing's units: the straight runs
 * between the points its data names (web/src/atlas/AtlasFigure.tsx
 * pathLength). Every path in the atlas is written in absolute coordinates. */
export function pathLength(d: string): number {
  const nums = (d.match(/-?\d*\.?\d+/g) ?? []).map(Number);
  let total = 0;
  for (let i = 2; i + 1 < nums.length; i += 2) {
    total += Math.hypot((nums[i] ?? 0) - (nums[i - 2] ?? 0), (nums[i + 1] ?? 0) - (nums[i - 1] ?? 0));
  }
  return total;
}

/** The arrowhead at a flow's end, as a small triangle's path, pointing the
 * way the path's last run goes. Drawn by hand rather than with an SVG
 * marker, which react-native-svg draws differently on each platform. */
export function arrowAt(d: string, size = 6): string | null {
  const nums = (d.match(/-?\d*\.?\d+/g) ?? []).map(Number);
  if (nums.length < 4) return null;
  const [x1, y1, x2, y2] = nums.slice(-4) as [number, number, number, number];
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len === 0) return null;
  const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
  const bx = x2 - ux * size * 1.6, by = y2 - uy * size * 1.6;
  const f = (n: number) => n.toFixed(1);
  return `M ${f(x2 + ux * 2)} ${f(y2 + uy * 2)} L ${f(bx - uy * size)} ${f(by + ux * size)} L ${f(bx + uy * size)} ${f(by - ux * size)} Z`;
}

/** The parts of a figure that are on, with the layers hidden. */
export const partsShown = (figure: AtlasFigure, hidden: ReadonlySet<string>): AtlasPart[] => figure.parts.filter((p) => !hidden.has(p.layer));

/** A part's name inside a sentence: "the left ventricle", "the aorta". */
export const lower = (name: string): string => name.charAt(0).toLowerCase() + name.slice(1);

/** The flows' speeds, in drawing units a second (web/src/atlas/theme.ts). */
export const flowSpeeds = [
  { id: "slow", name: "Slow", unitsPerSecond: 16 },
  { id: "normal", name: "Normal", unitsPerSecond: 34 },
  { id: "fast", name: "Fast", unitsPerSecond: 72 },
] as const;
export type FlowSpeed = (typeof flowSpeeds)[number]["id"];

/** How a learner stands in one system: the best quiz on any of its
 * figures, and the flashcards due (web/src/atlas/AtlasHomePage.tsx). */
export function standing(
  progress: { quizzes?: { system_id: string; best_percent: number }[] | null; decks?: { system_id: string; due: number }[] | null } | undefined,
  id: string,
): { best: number | null; due: number } {
  const quizzes = (progress?.quizzes ?? []).filter((q) => q.system_id === id);
  return {
    best: quizzes.length > 0 ? Math.max(...quizzes.map((q) => q.best_percent)) : null,
    due: progress?.decks?.find((d) => d.system_id === id)?.due ?? 0,
  };
}
