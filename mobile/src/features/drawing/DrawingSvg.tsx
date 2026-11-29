// A drawing as SVG: the pad's page, a thumbnail under an answer, and the
// picture sent with it are all this one component, so what the student
// sees on the pad is exactly what reaches the marker. The page is laid out
// in its own units (1024 by 768) and scaled to whatever width it is given.
import { forwardRef, memo, useMemo, type ReactNode } from "react";
import Svg, { G, Path, Rect, Text as SvgText } from "react-native-svg";

import { graphScene } from "./graph";
import { GRID_INK, INK, PAPER, gridPath, itemPath, labelLayout, type Drawing, type Item } from "./model";

// Graph paper's lines, axes, numbers, joins and points (web/src/drawing/
// graph.ts), under the student's items; worked out again only when the
// graph changes, not on every stroke drawn over it.
const GraphLayer = memo(function GraphLayer({ drawing }: { drawing: Drawing }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const scene = useMemo(() => graphScene(drawing), [drawing.g, drawing.w, drawing.h]);
  return (
    <G>
      {scene.lines.map((l, i) => (
        <Path key={i} d={l.d} stroke={l.c} strokeWidth={l.w} strokeDasharray={l.dash} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {scene.words.map((t, i) => (
        <SvgText key={`w${i}`} x={t.x} y={t.y + t.z * 0.35} fontSize={t.z} fill={INK} textAnchor={t.a} fontFamily="System">{t.t}</SvgText>
      ))}
    </G>
  );
});

function ItemShape({ it, w, h }: { it: Item; w: number; h: number }) {
  const d = itemPath(it);
  // Fitted on to the page as the website fits it (labelLayout): moved to
  // the leader's other side or wrapped near an edge, never cut off.
  const lay = it.k === "text" && it.t ? labelLayout(it, w, h) : null;
  return (
    <>
      {d ? <Path d={d} stroke={INK} strokeWidth={it.k === "text" ? 1.5 : it.s} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
      {/* react-native-svg has no central baseline: a baseline 0.35 of the
          size below the centre puts the line's middle there. */}
      {lay?.lines.map((line, i) => (
        <SvgText key={`t${i}`} x={lay.x} y={lay.y[i] + lay.z * 0.35} fontSize={lay.z} fill={INK} textAnchor={lay.a} fontFamily="System">{line}</SvgText>
      ))}
    </>
  );
}

/** `view` shows part of the page (x, y, width, height in page units) in a
 * square `width` wide: the magnifier while a point is placed. */
export const DrawingSvg = forwardRef<Svg, {
  drawing: Drawing; width: number; live?: Item | null; testID?: string; view?: readonly [number, number, number, number]; children?: ReactNode;
}>(
  function DrawingSvg({ drawing, width, live, testID, view, children }, ref) {
    const h = view ? (width * view[3]) / view[2] : (width * drawing.h) / drawing.w;
    return (
      <Svg ref={ref} width={width} height={h} viewBox={view ? view.join(" ") : `0 0 ${drawing.w} ${drawing.h}`} testID={testID}>
        <Rect x={0} y={0} width={drawing.w} height={drawing.h} fill={PAPER} />
        {drawing.bg === "grid" ? <Path d={gridPath(drawing.w, drawing.h)} stroke={GRID_INK} strokeWidth={1} fill="none" /> : null}
        {drawing.bg === "graph" ? <GraphLayer drawing={drawing} /> : null}
        {drawing.items.map((it, i) => <ItemShape key={i} it={it} w={drawing.w} h={drawing.h} />)}
        {live ? <ItemShape it={live} w={drawing.w} h={drawing.h} /> : null}
        {children}
      </Svg>
    );
  },
);
