// Each science lab's apparatus, drawn small for its card on Virtual labs:
// a native port of web/src/learn/LabKindArt.tsx (the same drawings in the
// same 96 × 72 units; keep the two in step). The website colours them by
// CSS classes (virtual-labs.css); here each class is a set of SVG props,
// in the light stage's colours, so a drawing reads the same on the phone.
import type { ReactNode } from "react";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";

import { palettes } from "@/lib/theme";

// The light stage's ink in both schemes: the card the art sits on gives it
// a light ground in dark (learn/labs/science.tsx), so the drawing is the
// same picture there.
const stageInk = palettes.light.text;

// The website's vl-* classes as SVG props (virtual-labs.css, light theme).
// Strokes do not scale with the drawing there (non-scaling-stroke); the art
// is drawn at about its own size on the card, so plain widths match it.
const c = {
  ink: { fill: "none", stroke: stageInk, strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" },
  thick: { strokeWidth: 2.6 },
  dash: { strokeDasharray: "3 3", opacity: 0.6 },
  dot: { fill: stageInk },
  glass: { fill: "rgba(207,227,241,0.55)", stroke: stageInk, strokeWidth: 1.5, strokeLinejoin: "round" },
  block: { fill: "rgba(196,221,226,0.7)" },
  metal: { fill: "#b9c0c5", stroke: stageInk, strokeWidth: 1.4 },
  meter: { fill: "#fbfdfc", stroke: stageInk, strokeWidth: 1.5 },
  wire: { fill: "#f1dfa6", stroke: stageInk, strokeWidth: 1.4 },
  wood: { fill: "none", stroke: "#c79a63", strokeWidth: 6, strokeLinecap: "round" },
  copper: { fill: "#c97b4a", stroke: stageInk, strokeWidth: 1.2 },
  potato: { fill: "#efe2b0", stroke: "#9a7f3c", strokeWidth: 1.2 },
  plant: { fill: "none", stroke: "#5f8f3a", strokeWidth: 2.4, strokeLinecap: "round" },
  bubble: { fill: "none", stroke: stageInk, strokeWidth: 1 },
  lamp: { fill: "#ffd84a", stroke: stageInk, strokeWidth: 1.4 },
  ray: { fill: "none", stroke: "#c62828", strokeWidth: 2.2, strokeLinecap: "round" },
  paper: { fill: "#fbfaf3", stroke: stageInk, strokeWidth: 1.2 },
  gridline: { stroke: "#9fc4a8", strokeWidth: 0.8 },
  clear: { fill: "rgba(159,211,240,0.55)" },
  pink: { fill: "#f08bb4" },
  blue: { fill: "#3f7fd0" },
  brick: { fill: "#c9542f" },
  violet: { fill: "#7b4bb3" },
  green: { fill: "#6aa84f" },
  brown: { fill: "#9a6a3a" },
  yellow: { fill: "#e3c35a" },
  cloud: { fill: "rgba(232,220,160,0.85)" },
} as const;

// The ink classes stack on the website (vl-ink vl-thick); spread them here.
const thick = { ...c.ink, ...c.thick };
const dashed = { ...c.ink, ...c.dash };

export function LabKindArt({ kind, size = 56 }: { kind: string; size?: number }) {
  return (
    <Svg width={size} height={(size * 72) / 96} viewBox="0 0 96 72" accessible={false}>
      {art[kind] ?? art.default}
    </Svg>
  );
}

const art: Record<string, ReactNode> = {
  pendulum: (
    <>
      <Path d="M18 10 h60" {...thick} />
      <Path d="M48 10 L62 52" {...c.ink} />
      <Circle cx="63" cy="55" r="6" {...c.metal} />
      <Path d="M48 10 L48 56" {...dashed} />
      <Path d="M40 46 A 24 24 0 0 0 56 46" {...dashed} />
      <Circle cx="48" cy="10" r="2" {...c.dot} />
    </>
  ),
  ohm: (
    <>
      <Path d="M14 20 h68 v34 h-68 z" {...c.ink} />
      <Rect x="34" y="15" width="28" height="10" rx="2" {...c.wire} />
      <Circle cx="14" cy="37" r="9" {...c.meter} />
      <Path d="M14 37 L19 31" {...c.ink} />
      <Circle cx="82" cy="37" r="9" {...c.meter} />
      <Path d="M82 37 L86 30" {...c.ink} />
      <Path d="M42 50 v8 M50 47 v14" {...thick} />
    </>
  ),
  titration: (
    <>
      <Rect x="44" y="4" width="8" height="40" rx="1" {...c.glass} />
      <Rect x="45" y="18" width="6" height="26" {...c.clear} />
      <Path d="M46 44 h4 l-1 8 h-2 z" {...c.ink} />
      <Path d="M34 70 L42 52 h12 l8 18 z" {...c.glass} />
      <Path d="M37 69 L42 58 h12 l5 11 z" {...c.pink} />
      <Circle cx="48" cy="55" r="1.4" {...c.pink} />
    </>
  ),
  food_tests: (
    <>
      {[16, 36, 56, 76].map((x, i) => (
        <G key={x}>
          <Path d={`M${x - 6} 10 v44 a6 6 0 0 0 12 0 v-44`} {...c.glass} />
          <Path d={`M${x - 6} 34 v20 a6 6 0 0 0 12 0 v-20 z`} {...[c.blue, c.brick, c.violet, c.clear][i]} />
        </G>
      ))}
    </>
  ),
  osmosis: (
    <>
      <Path d="M12 24 h30 v40 h-30 z" {...c.glass} />
      <Path d="M12 34 h30 v30 h-30 z" {...c.clear} />
      <Path d="M54 24 h30 v40 h-30 z" {...c.glass} />
      <Path d="M54 34 h30 v30 h-30 z" {...c.clear} />
      <Rect x="22" y="30" width="10" height="30" rx="1.5" {...c.potato} />
      <Rect x="65" y="36" width="8" height="24" rx="1.5" {...c.potato} />
    </>
  ),
  hooke: (
    <>
      <Path d="M20 8 h56" {...thick} />
      <Path d="M48 8 v6 l-8 3 l16 4 l-16 4 l16 4 l-16 4 l16 4 l-8 3 v6" {...c.ink} />
      <Rect x="40" y="48" width="16" height="14" rx="2" {...c.metal} />
      <Path d="M74 10 v54" {...c.ink} />
      {[16, 26, 36, 46, 56].map((y) => <Path key={y} d={`M70 ${y} h4`} {...c.ink} />)}
    </>
  ),
  refraction: (
    <>
      <Rect x="28" y="22" width="40" height="28" rx="1" {...c.glass} {...c.block} />
      <Path d="M10 6 L36 22 L52 50 L80 66" {...c.ray} />
      <Path d="M36 12 v48" {...dashed} />
      <Circle cx="10" cy="6" r="2" {...c.dot} />
      <Circle cx="80" cy="66" r="2" {...c.dot} />
    </>
  ),
  moments: (
    <>
      <Path d="M8 34 h80" {...c.wood} />
      <Path d="M48 36 l-7 14 h14 z" {...c.metal} />
      <Path d="M20 36 v10 M76 36 v6" {...c.ink} />
      <Rect x="14" y="46" width="12" height="12" rx="1.5" {...c.metal} />
      <Rect x="71" y="42" width="10" height="9" rx="1.5" {...c.metal} />
      <Path d="M8 62 h80" {...c.ink} />
    </>
  ),
  rates: (
    <>
      <Path d="M26 20 h44 v34 a4 4 0 0 1 -4 4 h-36 a4 4 0 0 1 -4 -4 z" {...c.glass} />
      <Path d="M26 30 h44 v24 a4 4 0 0 1 -4 4 h-36 a4 4 0 0 1 -4 -4 z" {...c.cloud} />
      <Path d="M18 64 h60" {...c.ink} />
      <Path d="M40 64 l8 -6 l8 6" {...thick} />
      <Circle cx="78" cy="14" r="8" {...c.meter} />
      <Path d="M78 14 v-5 M78 14 l4 2" {...c.ink} />
    </>
  ),
  salts: (
    <>
      {[22, 48, 74].map((x, i) => (
        <G key={x}>
          <Path d={`M${x - 6} 8 v46 a6 6 0 0 0 12 0 v-46`} {...c.glass} />
          <Path d={`M${x - 6} 30 v24 a6 6 0 0 0 12 0 v-24 z`} {...[c.blue, c.green, c.cloud][i]} />
        </G>
      ))}
    </>
  ),
  electrolysis: (
    <>
      <Path d="M14 26 h68 v34 a4 4 0 0 1 -4 4 h-60 a4 4 0 0 1 -4 -4 z" {...c.glass} />
      <Path d="M14 36 h68 v24 a4 4 0 0 1 -4 4 h-60 a4 4 0 0 1 -4 -4 z" {...c.blue} />
      <Rect x="30" y="16" width="6" height="40" {...c.copper} />
      <Rect x="60" y="16" width="6" height="40" {...c.copper} />
      <Path d="M33 16 v-8 h30 v8" {...c.ink} />
      <Path d="M44 4 v8 M52 6 v4" {...thick} />
    </>
  ),
  microscope: (
    <>
      <Path d="M30 66 h36" {...thick} />
      <Path d="M44 66 v-14 h14" {...thick} />
      <Rect x="40" y="6" width="10" height="34" rx="2" transform="rotate(-18 45 23)" {...c.metal} />
      <Path d="M30 48 h40" {...thick} />
      <Circle cx="68" cy="22" r="6" {...c.meter} />
    </>
  ),
  photosynthesis: (
    <>
      <Path d="M36 14 h28 v48 a4 4 0 0 1 -4 4 h-20 a4 4 0 0 1 -4 -4 z" {...c.glass} />
      <Path d="M36 22 h28 v40 a4 4 0 0 1 -4 4 h-20 a4 4 0 0 1 -4 -4 z" {...c.clear} />
      <Path d="M50 64 C 46 50, 54 44, 48 30 M48 46 l-6 -4 M50 40 l6 -4 M49 54 l6 -3" {...c.plant} />
      <Circle cx="49" cy="26" r="1.6" {...c.bubble} />
      <Circle cx="51" cy="20" r="1.3" {...c.bubble} />
      <Circle cx="14" cy="30" r="7" {...c.lamp} />
      <Path d="M24 30 h8 M22 22 l7 3 M22 38 l7 -3" {...c.ray} />
    </>
  ),
  chromatography: (
    <>
      <Path d="M14 10 v56 h68 v-56" {...c.glass} />
      <Rect x="15" y="54" width="66" height="11" {...c.clear} />
      <Rect x="30" y="8" width="36" height="56" rx="1" {...c.paper} />
      <Path d="M32 52 h32" {...c.ink} />
      <Circle cx="40" cy="44" r="2.6" {...c.pink} />
      <Circle cx="40" cy="27" r="2.6" {...c.yellow} />
      <Circle cx="56" cy="38" r="2.6" {...c.yellow} />
      <Circle cx="56" cy="20" r="2.6" {...c.blue} />
    </>
  ),
  enzymes: (
    <>
      <Rect x="10" y="30" width="76" height="34" rx="4" {...c.glass} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Circle key={i} cx={20 + i * 11.2} cy="47" r="4.2" {...(i < 2 ? c.violet : i < 4 ? c.brown : c.yellow)} />
      ))}
      <Path d="M48 6 v18 M44 10 h8" {...c.ink} />
    </>
  ),
  lens: (
    <>
      <Path d="M6 58 h84" {...c.ink} {...c.thick} />
      <Rect x="8" y="30" width="12" height="20" rx="2" {...c.metal} />
      <Circle cx="20" cy="40" r="2" {...c.lamp} />
      <Path d="M44 22 q 6 18 0 36 q -6 -18 0 -36 z" {...c.glass} />
      <Path d="M20 40 L44 30 L76 46 M20 40 L44 50 L76 34" {...c.ray} />
      <Rect x="76" y="24" width="4" height="34" {...c.paper} />
    </>
  ),
  concave_mirror: (
    <>
      <Path d="M6 62 h84" {...c.ink} {...c.thick} />
      <Path d="M16 12 q -12 24 0 48" {...c.ink} {...c.thick} />
      <Path d="M12 36 H80" {...c.ink} {...c.dash} />
      <Path d="M58 62 V37 M36 62 V37" {...c.ink} {...c.thick} />
      <Path d="M36 14 V35" {...c.ray} />
      <Path d="M78 36 q 6 -6 12 0 q -6 6 -12 0 z" {...c.ink} />
      <Circle cx="84" cy="36" r="1.8" {...c.dot} />
    </>
  ),
  spring_oscillation: (
    <>
      <Path d="M8 8 h44 M30 8 v6 l-7 3 l14 5 l-14 5 l14 5 l-14 5 l14 5 l-7 3 v4" {...c.ink} />
      <Rect x="20" y="48" width="20" height="5" rx="1" {...c.metal} />
      <Rect x="22" y="53" width="16" height="5" rx="1" {...c.metal} />
      <Path d="M8 44 h10" {...c.ink} {...c.thick} />
      <Path d="M48 36 v16 M45 39 l3 -3 l3 3 M45 49 l3 3 l3 -3" {...c.ray} />
      <Rect x="66" y="22" width="22" height="30" rx="4" {...c.paper} />
      <Circle cx="77" cy="38" r="8" {...c.ink} />
      <Path d="M77 38 v-5 M74 20 h6" {...c.ink} />
    </>
  ),
  slide_wire: (
    <>
      <Path d="M6 62 h84" {...c.wood} />
      <Path d="M12 52 h72" {...c.ink} {...c.thick} />
      <Rect x="10" y="34" width="20" height="5" {...c.copper} />
      <Rect x="66" y="34" width="20" height="5" {...c.copper} />
      <Circle cx="48" cy="20" r="10" {...c.glass} />
      <Path d="M48 20 l5 -7" {...c.ink} />
      <Path d="M48 30 C 50 38, 58 38, 58 44" {...c.ink} />
      <Path d="M55 44 l3 7 l3 -7 z" {...c.metal} />
    </>
  ),
  calorimetry: (
    <>
      <Rect x="8" y="24" width="48" height="42" rx="3" {...c.metal} />
      <Rect x="16" y="32" width="32" height="30" {...c.clear} />
      <Path d="M16 30 v32 h32 v-32" {...c.ink} {...c.thick} />
      <Path d="M12 28 h40" {...c.ink} {...c.thick} />
      <Path d="M24 14 v44 m-5 0 h9" {...c.ink} />
      <Rect x="36" y="6" width="6" height="54" rx="3" {...c.glass} />
      <Path d="M39 57 V 32" {...c.ray} />
      <Path d="M62 64 h28 v-10 h-28 z" {...c.metal} />
      <Rect x="68" y="34" width="16" height="12" rx="2" {...c.copper} />
      <Path d="M76 14 v20" {...c.ink} />
    </>
  ),
  graph_paper: (
    <>
      <Rect x="10" y="6" width="76" height="60" rx="2" {...c.paper} />
      {[18, 28, 38, 48, 58].map((y) => <Path key={y} d={`M10 ${y} h76`} {...c.gridline} />)}
      {[22, 34, 46, 58, 70].map((x) => <Path key={x} d={`M${x} 6 v60`} {...c.gridline} />)}
      <Path d="M14 14 Q 48 92 82 14" {...c.ray} />
    </>
  ),
  construction: (
    <>
      <Rect x="10" y="6" width="76" height="60" rx="2" {...c.paper} />
      <Path d="M22 54 H74 L44 20 Z" {...c.ink} />
      <Path d="M36 16 A 40 40 0 0 1 54 18" {...dashed} />
      <Path d="M52 14 A 38 38 0 0 0 38 22" {...dashed} />
      <Circle cx="44" cy="20" r="2" {...c.dot} />
    </>
  ),
  prism: (
    <>
      <Path d="M40 8 L16 50 H64 Z" {...c.glass} {...c.block} />
      <Path d="M4 40 L28 29 L52 29 L90 54" {...c.ray} />
      <Path d="M28 29 L58 15" {...dashed} />
      <Circle cx="4" cy="40" r="2" {...c.dot} />
      <Circle cx="90" cy="54" r="2" {...c.dot} />
    </>
  ),
  resonance_tube: (
    <>
      <Path d="M30 22 V66 H66 V22" {...c.glass} />
      <Rect x="31" y="40" width="34" height="25" {...c.clear} />
      <Path d="M43 12 V58 M53 12 V58" {...c.ink} />
      <Path d="M40 8 H58 q4 0 4 -3 q0 -3 -4 -3 H40" {...thick} />
      <Path d="M48 16 V38" {...dashed} />
    </>
  ),
  induction: (
    <>
      <Path d="M6 64 h84" {...c.ink} {...c.thick} />
      <Rect x="8" y="42" width="16" height="10" fill="#c9542f" />
      <Rect x="24" y="42" width="16" height="10" fill="#3f7fd0" />
      {[50, 56, 62, 68, 74, 80].map((x) => <Path key={x} d={`M${x} 56 l4 -18`} {...c.ink} />)}
      <Path d="M50 38 V20 H60 M76 20 H84 V38" {...c.ink} />
      <Circle cx="68" cy="20" r="8" {...c.glass} />
      <Path d="M68 20 l4 -6" {...c.ink} />
    </>
  ),
  photoelectric: (
    <>
      <Circle cx="13" cy="36" r="7" {...c.lamp} />
      <Path d="M22 32 L40 30 M22 40 L40 42" {...c.ray} />
      <Path d="M40 12 H88 V62 H40 Z" {...c.ink} />
      <Path d="M38 8 H90" {...thick} />
      <Circle cx="64" cy="36" r="16" {...c.glass} />
      <Path d="M70 24 Q 80 36 70 48" {...thick} />
      <Path d="M60 28 V44" {...c.ink} />
      <Path d="M60 52 V66 M72 50 V66" {...dashed} />
    </>
  ),
  gm_counter: (
    <>
      <Path d="M6 64 h84" {...c.ink} {...c.thick} />
      <Rect x="10" y="40" width="10" height="22" fill="#c9542f" />
      <Rect x="34" y="44" width="34" height="12" rx="3" {...c.glass} />
      <Path d="M34 44 v12 M60 56 V64 M68 50 q10 0 12 -18" {...c.ink} />
      <Rect x="66" y="14" width="26" height="18" rx="2" {...c.glass} />
      <Path d="M71 23 h16" {...c.ink} {...c.thick} />
      <Path d="M22 50 h8 M22 46 l7 -3 M22 54 l7 3" {...c.ink} {...c.dash} />
    </>
  ),
  default: <Path d="M30 14 h36 M38 14 v18 l-14 28 a4 4 0 0 0 4 6 h40 a4 4 0 0 0 4 -6 l-14 -28 v-18" {...c.glass} />,
};
