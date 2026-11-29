// The circuit symbols, as examination papers print them, drawn with
// react-native-svg from web/src/electricity/Symbols.tsx (the same shapes
// and measurements; the website's CSS classes become the colours below).
// Each is drawn lying along a gap: from x = -HALF (the gap's first end) to
// x = +HALF, and turned by the board for a gap that runs downwards.
import type { ReactNode } from "react";
import { Platform } from "react-native";
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText, TSpan } from "react-native-svg";

import { palettes, useScheme, type Palette, type Scheme } from "@/lib/theme";
import type { Part } from "./circuit";

export const HALF = 55;

// Lettering in the drawings: the phone's own font. On the web build an SVG
// with no font named falls back to a serif, unlike the rest of the app.
export const svgFont = Platform.OS === "web" ? "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" : undefined;

// The board's own colours (web/src/electricity/electricity.css), for a
// palette. The symbols are line drawings like an examination paper's, and
// they sit on the board and on the tray's cards, so their ink and ground
// follow the scheme. The flow dots are lightened in dark so they still stand
// out on the dark board; the rest (the lamp's glow, the water, the wires'
// insulation, brass, a plug's plastic) are the things' own colours and stay.
function elFor(colors: Palette, scheme: Scheme) {
  return {
    ink: colors.text,
    muted: colors.muted,
    danger: colors.danger,
    current: scheme === "dark" ? "#fb8c4a" : "#c2410c",
    electron: scheme === "dark" ? "#79aef5" : "#1d64c8",
    lamp: "#f6c445",
    water: "#7db7e8",
    pipe: "#4d6b85",
    brown: "#8a5a2b",
    blue: "#2f6fc0",
    green: "#2f9e5b",
    yellow: "#f2d13a",
    brass: "#c9a23e",
    plug: "#eef1f3",
    case: "#dfe5e9",
    surface: colors.card,
  };
}

export type El = ReturnType<typeof elFor>;

// Made once per scheme.
export const els: Record<Scheme, El> = { light: elFor(palettes.light, "light"), dark: elFor(palettes.dark, "dark") };

/** The board's colours, as drawn on paper: the light set, for pictures that
 * stay on a white ground in both schemes (Figures.tsx). */
export const paperEl = els.light;

/** The board's colours for the scheme on screen. */
export function useEl(): El {
  return els[useScheme()];
}

const leadOf = (el: El) => ({ stroke: el.ink, strokeWidth: 2.5, strokeLinecap: "round" as const, fill: "none" });

// Lettering stays upright whichever way its part lies.
function Upright({ x, y, vertical, children }: { x: number; y: number; vertical: boolean; children: ReactNode }) {
  return <G transform={`translate(${x} ${y}) rotate(${vertical ? -90 : 0})`}>{children}</G>;
}

const leads = (lead: ReturnType<typeof leadOf>, inner: number) => (
  <>
    <Line x1={-HALF} y1={0} x2={-inner} y2={0} {...lead} />
    <Line x1={inner} y1={0} x2={HALF} y2={0} {...lead} />
  </>
);

export function PartSymbol({ part, glow = 0, vertical = false }: { part: Pick<Part, "kind" | "reversed" | "open" | "blown" | "id">; glow?: number; vertical?: boolean }) {
  const el = useEl();
  const lead = leadOf(el);
  const n = part.id.slice(part.kind.length);
  const blown = { stroke: el.danger, strokeWidth: 2.5, strokeLinecap: "round" as const, fill: "none" };
  switch (part.kind) {
    case "wire":
      return <Line x1={-HALF} y1={0} x2={HALF} y2={0} {...lead} />;
    case "cell": {
      const plus = part.reversed ? 5 : -5;
      return (
        <>
          {leads(lead, 5)}
          <Line x1={plus} y1={-17} x2={plus} y2={17} stroke={el.ink} strokeWidth={2.5} />
          <Line x1={-plus} y1={-9} x2={-plus} y2={9} stroke={el.ink} strokeWidth={6} />
          <Upright x={plus * 3.4} y={-15} vertical={vertical}><SvgText fontFamily={svgFont} textAnchor="middle" y={5} fontSize={16} fontWeight="700" fill={el.ink}>+</SvgText></Upright>
          <Upright x={-plus * 3.4} y={-15} vertical={vertical}><SvgText fontFamily={svgFont} textAnchor="middle" y={5} fontSize={16} fontWeight="700" fill={el.ink}>−</SvgText></Upright>
        </>
      );
    }
    case "bulb":
      return (
        <>
          {leads(lead, 16)}
          {glow > 0 ? <Circle r={20 + 12 * glow} fill={el.lamp} opacity={0.18 + 0.4 * glow} /> : null}
          <Circle r={16} fill={el.surface} />
          {glow > 0 ? <Circle r={16} fill={el.lamp} opacity={0.35 + 0.65 * glow} /> : null}
          <Circle r={16} fill="none" stroke={el.ink} strokeWidth={2.5} />
          {part.blown
            ? <Path d="M-11,-11 L-3,-3 M3,3 L11,11 M-11,11 L-4,4 M4,-4 L11,-11" {...blown} />
            : <Path d="M-11.3,-11.3 L11.3,11.3 M-11.3,11.3 L11.3,-11.3" {...lead} strokeWidth={2} />}
        </>
      );
    case "switch":
      return (
        <>
          {leads(lead, 18)}
          <Line x1={-18} y1={0} x2={part.open ? 13 : 18} y2={part.open ? -17 : 0} {...lead} />
          <Circle cx={-18} r={3.5} fill={el.surface} stroke={el.ink} strokeWidth={2} />
          <Circle cx={18} r={3.5} fill={el.surface} stroke={el.ink} strokeWidth={2} />
        </>
      );
    case "resistor":
      return (
        <>
          {leads(lead, 24)}
          <Path d="M-24,0 L-20,-8 L-12,8 L-4,-8 L4,8 L12,-8 L20,8 L24,0" {...lead} strokeLinejoin="round" />
        </>
      );
    case "ammeter":
    case "voltmeter":
      return (
        <>
          {leads(lead, 17)}
          <Circle r={17} fill={el.surface} stroke={el.ink} strokeWidth={2.5} />
          <Upright x={0} y={0} vertical={vertical}>
            <SvgText fontFamily={svgFont} textAnchor="middle" y={6} fontSize={16} fontWeight="700" fill={el.ink}>
              {part.kind === "ammeter" ? "A" : "V"}
              {n !== "1" ? <TSpan fontSize={10} dy={3}>{n}</TSpan> : null}
            </SvgText>
          </Upright>
          {part.blown ? <Line x1={-12} y1={12} x2={12} y2={-12} {...blown} /> : null}
        </>
      );
    case "fuse":
      return (
        <>
          {leads(lead, 20)}
          <Rect x={-20} y={-7} width={40} height={14} rx={2} fill={el.surface} stroke={el.ink} strokeWidth={2.5} />
          {part.blown
            ? <Path d="M-20,0 L-6,0 M6,0 L20,0 M-3,-4 L0,-1 M3,4 L0,1" {...blown} />
            : <Line x1={-20} y1={0} x2={20} y2={0} stroke={el.ink} strokeWidth={1.5} />}
        </>
      );
  }
}

/** A part on its own, for the tray. */
export function PartIcon({ kind, width = 54 }: { kind: Part["kind"]; width?: number }) {
  return (
    <Svg width={width} height={width * (44 / 72)} viewBox="-36 -22 72 44">
      <PartSymbol part={{ kind, id: `${kind}1` }} glow={0} />
    </Svg>
  );
}
