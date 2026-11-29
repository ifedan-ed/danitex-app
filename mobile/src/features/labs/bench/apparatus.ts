// The website's apparatus classes (web/src/labs/labs.css, light theme) as
// react-native-svg props, so a bench ported from the website keeps its
// drawing word for word: `className="lab-metal"` becomes `{...paint.metal}`.
// Only the classes the Hooke's law, refraction, moments, rates and salts
// benches draw with are here; add others as they are needed, by the same
// name as on the website.
//
// The apparatus keeps these light-theme colours in dark mode too: a bench is
// drawn on its own paper-white stage (kit.tsx Stage/Drawing), as a
// photograph of the bench would be, so the website's light drawing reads the
// same in both schemes and light mode is unchanged.
import { palettes } from "@/lib/theme";

const colors = palettes.light;

const text = colors.text;
const font = { fontWeight: "600" as const };

export const paint = {
  top: { fill: colors.pressed },
  metal: { fill: colors.borderStrong },
  metalDark: { fill: colors.subtle },
  rule: { fill: colors.goldSoft, stroke: colors.goldInk, strokeWidth: 1 },
  ruleMark: { stroke: colors.goldInk, strokeWidth: 1 },
  ruleNumber: { fill: colors.subtle, fontSize: 10 },
  rest: { stroke: colors.borderStrong, strokeWidth: 1, strokeDasharray: "3 4" },
  thread: { stroke: text, strokeWidth: 1.4 },
  bob: { fill: colors.primary, stroke: text, strokeWidth: 1 },
  part: { fill: colors.muted, fontSize: 11, ...font },
  glass: { fill: "none", stroke: colors.muted, strokeWidth: 1.6, strokeLinejoin: "round" as const, strokeLinecap: "round" as const },
  glassMark: { stroke: colors.muted, strokeWidth: 0.8 },
  tile: { fill: "#ffffff", stroke: colors.borderStrong, strokeWidth: 1 },
  leg: { stroke: colors.subtle, strokeWidth: 3, strokeLinecap: "round" as const },
  flame: { fill: "#3b82f6", opacity: 0.85 },
  mirror: { fill: "#c5d2dd", stroke: colors.borderStrong, strokeWidth: 1, opacity: 0.9 },
  threadFill: { fill: "#d2232f" },
  thermometer: { fill: colors.card, stroke: colors.muted, strokeWidth: 1.2 },
  spring: { fill: "none", stroke: colors.muted, strokeWidth: 2, strokeLinejoin: "round" as const },
  pointer: { stroke: colors.danger, strokeWidth: 2, strokeLinecap: "round" as const },
  mass: { fill: colors.gold, stroke: colors.goldInk, strokeWidth: 1 },
  eye: { fill: colors.card, stroke: text, strokeWidth: 1.3 },
  eyePupil: { fill: text },
  // The refraction board.
  boardPaper: { fill: "#fbfaf4", stroke: colors.border, strokeWidth: 1 },
  block: { fill: "#bfe3ee", fillOpacity: 0.55, stroke: "#4b8ea6", strokeWidth: 1.6 },
  outline: { fill: "none", stroke: "#3a4652", strokeWidth: 1.2 },
  normal: { stroke: "#3a4652", strokeWidth: 1, strokeDasharray: "6 4" },
  ray: { stroke: "#1d2733", strokeWidth: 1.5 },
  rayProduced: { stroke: "#1d2733", strokeDasharray: "5 4", strokeWidth: 1, opacity: 0.7 },
  rayHead: { fill: "#1d2733" },
  arc: { fill: "none", stroke: "#1d2733", strokeWidth: 1 },
  boardPart: { fill: "#3a4652", fontSize: 19, ...font },
  node: { fill: "#1d2733" },
  pin: { fill: "#e7b416", stroke: "#6b5308", strokeWidth: 1 },
  pinPrick: { fill: "#1d2733" },
  sightGlass: { fill: "#dcecf2" },
  sightPin: { stroke: "#6b5308", strokeWidth: 5, strokeLinecap: "round" as const },
  sightImage: { stroke: "#8a8f96", strokeWidth: 6, strokeLinecap: "round" as const },
  sightName: { fill: "#1d2733", fontSize: 12, ...font },
  sightOff: { fill: "#8a4b00", fontSize: 12, ...font },
  // The disappearing cross.
  cross: { stroke: "#111111", strokeWidth: 7, strokeLinecap: "round" as const },
  water: { fill: "#9cc9e8", opacity: 0.35 },
  sulphur: { fill: "#f1e7a8" },
  // The analysis of salts.
  card: { fill: "#2d3742" },
  saltsGlass: { fill: "none", stroke: "#c9d1d9", strokeWidth: 1.6, strokeLinejoin: "round" as const, strokeLinecap: "round" as const },
  bubble: { fill: "none", stroke: "#e6f2fa", strokeWidth: 1 },
  delivery: { fill: "none", stroke: colors.muted, strokeWidth: 3, strokeLinejoin: "round" as const },
  flameCone: { fill: "#3b6fd6", opacity: 0.75 },
  wireRod: { stroke: colors.subtle, strokeWidth: 2 },
  wireLoop: { fill: "none", stroke: colors.subtle, strokeWidth: 1.6 },
  wood: { fill: colors.gold, opacity: 0.8 },
};

/** The colour of a salt's tube contents by its hue (labs.css lab-liquid.is-*). */
export const liquid: Record<string, { fill: string; opacity?: number }> = {
  colourless: { fill: "#9cc9e8", opacity: 0.35 },
  cu: { fill: "#4f9fe0", opacity: 0.55 },
  fe2: { fill: "#b9dca0", opacity: 0.55 },
  fe3: { fill: "#d79a3d", opacity: 0.6 },
  "deep-blue": { fill: "#2340c4", opacity: 0.9 },
  white: { fill: "#f4f4f0" },
  "blue-ppt": { fill: "#3d86d8" },
  "pale-blue-ppt": { fill: "#9fcbef" },
  "green-ppt": { fill: "#6b7f3a" },
  "brown-ppt": { fill: "#8a3a17" },
  "black-ppt": { fill: "#141414" },
  "acid-layer": { fill: "#e4ecf2", opacity: 0.5 },
  "brown-ring": { fill: "#6b3410" },
  "limewater-clear": { fill: "#9cc9e8", opacity: 0.35 },
  "limewater-milky": { fill: "#f2f1ea" },
};

/** A test flame's colour (labs.css lab-test-flame.is-*). */
export const testFlame: Record<string, { fill: string; opacity: number }> = {
  none: { fill: "#8fb7f0", opacity: 0.55 },
  plain: { fill: "#8fb7f0", opacity: 0.55 },
  yellow: { fill: "#ffc21a", opacity: 0.9 },
  lilac: { fill: "#c79be8", opacity: 0.9 },
  "brick-red": { fill: "#d4502a", opacity: 0.9 },
  "blue-green": { fill: "#2fb7a2", opacity: 0.9 },
};

export const litmus = { red: "#d9534f", blue: "#3366cc" };
