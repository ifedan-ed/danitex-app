// One figure of the atlas, drawn from its data (types.ts) with
// react-native-svg, as web/src/atlas/AtlasFigure.tsx draws it with SVG: the
// layers that are on, back to front, then the parts' marks. On a phone the
// parts are numbered pins (the names are in the list under the drawing),
// bare spots to tap in the quiz, or one "?" pin on a flashcard. Drawn in
// the learner's theme (look.ts), as the website's figure takes its colours
// from the theme's stylesheet.
import { memo, useEffect, useState } from "react";
import { Platform } from "react-native";
import Svg, { Circle, G, Path, Text as SvgText } from "react-native-svg";

import { arrowAt, fillOf, flowSpeeds, type FlowSpeed, type Look } from "./draw";
import { useAtlasLook } from "./look";
import type { AtlasFigure as Figure, AtlasShape } from "./types";

export type Marks = "pins" | "spots" | "none";

// The numbers and words in the app's own sans-serif: SVG text on the web
// build otherwise falls back to the browser's serif.
const font = Platform.select({ web: "system-ui, -apple-system, Roboto, sans-serif", default: undefined });

export function AtlasFigure({ figure, hidden, marks, selected, right, wrong, onSelect, label, speed = "normal", paused, still, width = "100%" }: {
  figure: Figure;
  hidden?: ReadonlySet<string>;
  marks: Marks;
  selected?: string | null;
  /** The quiz's verdict: the part that was the answer, and the wrong one tapped. */
  right?: string | null;
  wrong?: string | null;
  onSelect?: (part: string) => void;
  label?: string;
  speed?: FlowSpeed;
  /** The flows hold still: paused by the learner, or `still` because the
   * phone asks for less motion (then nothing ever moves). */
  paused?: boolean;
  still?: boolean;
  width?: number | `${number}%`;
}) {
  const look = useAtlasLook();
  const { stage } = look;
  const fill = (name?: string) => fillOf(name, look);
  const [w, h] = figure.size;
  const on = (layer: string) => !hidden?.has(layer);
  const lit = right ?? selected ?? null;
  const parts = figure.parts.filter((p) => on(p.layer));
  // In the quiz a shape must not say which part it is: only the spots are tapped.
  const pressOf = (s: AtlasShape) => (s.part && onSelect && marks !== "spots" ? () => onSelect(s.part!) : undefined);
  const dim = (part?: string) => (lit && part !== lit ? 0.42 : 1);
  const edgeOf = (part?: string) => (part && part === wrong ? stage.wrong : part && part === lit ? stage.accent : stage.line);
  const edgeWidth = (s: AtlasShape) => (s.part && (s.part === lit || s.part === wrong) ? 4 : s.fill === "muscle-deep" ? 1 : look.edge);

  return (
    // A width in points sets the height from the drawing's shape; a share
    // of the screen ("100%") lets the aspect ratio do it.
    <Svg width={width} height={typeof width === "number" ? (width * h) / w : undefined} viewBox={`0 0 ${w} ${h}`}
      style={typeof width === "number" ? undefined : { aspectRatio: w / h }} accessibilityLabel={label ?? figure.name}>
      {figure.shapes.map((s, i) => {
        if (!on(s.layer)) return null;
        const press = pressOf(s);
        if (s.tube) {
          return (
            <G key={i} opacity={dim(s.part)} onPress={press}>
              <Path d={s.d} fill="none" stroke={edgeOf(s.part)} strokeWidth={s.tube + 3.5} strokeLinecap="round" strokeLinejoin="round" />
              <Path d={s.d} fill="none" stroke={fill(s.fill)} strokeWidth={s.tube} strokeLinecap="round" strokeLinejoin="round" />
            </G>
          );
        }
        if (s.line) {
          // A line with no colour is a valve's flaps: pale, with a dark rim
          // drawn under it (the website's drop shadow).
          const valve = !s.fill;
          const colour = s.part && s.part === lit ? stage.accent : valve ? stage.valve : fill(s.fill);
          return (
            <G key={i} opacity={dim(s.part)} onPress={press}>
              {valve ? <Path d={s.d} fill="none" stroke={stage.line} strokeWidth={s.line + 1.6} strokeLinecap="round" strokeLinejoin="round" /> : null}
              <Path d={s.d} fill="none" stroke={colour} strokeWidth={s.line} strokeLinecap="round" strokeLinejoin="round" />
            </G>
          );
        }
        return (
          <Path key={i} d={s.d} fill={fill(s.fill)} opacity={dim(s.part)} onPress={press}
            stroke={s.edge === false ? "none" : edgeOf(s.part)} strokeWidth={edgeWidth(s)} strokeLinejoin="round" />
        );
      })}
      {/* No frames are drawn for flows that are hidden (the quiz, the cards). */}
      <Flows figure={figure} hidden={hidden} speed={speed} look={look} moving={!still && !paused && figure.flows.some((f) => on(f.layer))} />
      {figure.words?.map((t, i) => on(t.layer) ? (
        <G key={i}>
          {/* The halo first, then the word, so it reads on any colour. */}
          <SvgText x={t.at[0]} y={t.at[1]} textAnchor="middle" fontFamily={font} fontSize={14} fontWeight={look.wordWeight} stroke={stage.halo} strokeWidth={3.5} fill={stage.halo}>{t.text}</SvgText>
          <SvgText x={t.at[0]} y={t.at[1]} textAnchor="middle" fontFamily={font} fontSize={14} fontWeight={look.wordWeight} fill={stage.ink}>{t.text}</SvgText>
        </G>
      ) : null)}
      {/* The marks carry a label but no button role: react-native-web turns
          a group with that role into an HTML <button>, which an SVG does not draw. */}
      {marks === "pins" && parts.map((p) => {
        const isLit = p.id === lit;
        return (
          <G key={p.id} onPress={onSelect ? () => onSelect(p.id) : undefined} accessibilityLabel={p.name}>
            {/* A wider ring that cannot be seen takes the finger: parts are at least 30 units apart. */}
            <Circle cx={p.at[0]} cy={p.at[1]} r={17} fill="#000" fillOpacity={0.001} />
            <Circle cx={p.at[0]} cy={p.at[1]} r={13.5} fill={isLit ? stage.accent : stage.halo} stroke={isLit ? stage.onAccent : stage.ink} strokeWidth={1.8} />
            <SvgText x={p.at[0]} y={p.at[1] + 5} textAnchor="middle" fontFamily={font} fontSize={14} fontWeight="700" fill={isLit ? stage.onAccent : stage.ink}>
              {String(figure.parts.indexOf(p) + 1)}
            </SvgText>
          </G>
        );
      })}
      {marks === "spots" && parts.map((p, i) => {
        const colour = p.id === right ? stage.right : p.id === wrong ? stage.wrong : null;
        return (
          <G key={p.id} onPress={onSelect ? () => onSelect(p.id) : undefined} accessibilityLabel={`Spot ${i + 1}`} testID={`spot-${p.id}`}>
            <Circle cx={p.at[0]} cy={p.at[1]} r={15} fill={colour ?? stage.halo} fillOpacity={colour ? 1 : 0.85}
              stroke={colour ? "#ffffff" : stage.ink} strokeWidth={1.8} strokeDasharray={colour ? undefined : "3 3"} />
          </G>
        );
      })}
      {marks === "none" && lit ? figure.parts.filter((p) => p.id === lit).map((p) => (
        <G key={p.id}>
          <Circle cx={p.at[0]} cy={p.at[1]} r={14} fill={stage.accent} stroke={stage.onAccent} strokeWidth={1.8} />
          <SvgText x={p.at[0]} y={p.at[1] + 5.5} textAnchor="middle" fontFamily={font} fontSize={15} fontWeight="800" fill={stage.onAccent}>?</SvgText>
        </G>
      )) : null}
    </Svg>
  );
}

// The flows: dashes that move along each path (the website's CSS dash
// animation), with an arrowhead at the end. Kept in their own component so
// only these few paths are drawn again on each frame, not the figure.
const Flows = memo(function Flows({ figure, hidden, speed, look, moving }: { figure: Figure; hidden?: ReadonlySet<string>; speed: FlowSpeed; look: Look; moving: boolean }) {
  const offset = useDashOffset(moving, flowSpeeds.find((s) => s.id === speed)?.unitsPerSecond ?? 34);
  return (
    <>
      {figure.flows.map((f, i) => {
        if (hidden?.has(f.layer)) return null;
        const colour = f.fill ? fillOf(f.fill, look) : look.stage.flow;
        const arrow = arrowAt(f.d);
        return (
          <G key={i}>
            <Path d={f.d} fill="none" stroke={colour} strokeWidth={2.6} strokeLinecap="round" strokeDasharray="9 9" strokeDashoffset={offset} opacity={0.95} />
            {arrow ? <Path d={arrow} fill={colour} stroke={look.stage.line} strokeWidth={0.8} strokeLinejoin="round" /> : null}
          </G>
        );
      })}
    </>
  );
});

// The dashes' offset, moving one period (18 units) at the flow's speed.
// About 30 frames a second is smooth for dashes and half the work of 60.
function useDashOffset(moving: boolean, unitsPerSecond: number): number {
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    if (!moving) return undefined;
    let frame = 0;
    let last = 0;
    const from = Date.now();
    const start = offset;
    const tick = () => {
      const now = Date.now();
      if (now - last > 32) {
        last = now;
        setOffset(start - (((now - from) / 1000) * unitsPerSecond) % 18);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // The offset it starts from is read once, so a pause holds the dashes where they are.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moving, unitsPerSecond]);
  return offset;
}
