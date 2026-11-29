// A practical's graph and chart drawn for the review (web/src/prep/
// GraphPlot.tsx and ChartPlot.tsx): the learner's points as crosses with
// rings where they should be, and a bar chart with the right heights
// dashed over the learner's bars, or a pie drawn from her values beside
// the right one. The layout (where bars stand, how a pie is cut) is the
// website's own chart.ts and its axis marks practical.ts's ticks, imported
// rather than copied; only the drawing is the phone's. Every value is also
// listed as text under it in the review, so a drawing is never the only
// way to read it.
//
// The same graph paper is the one a learner plots on while answering
// (PracticalCard), as the website's GraphPlot is: a tap on the grid puts a
// point there (onAdd), read back through the website's fromPixels so the
// value is rounded to the axis as a click is.
import { useState } from "react";
import { Pressable, Text, View, type GestureResponderEvent } from "react-native";
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import type { Practical } from "@/api/prep";
import { slice as sliceColours } from "@/features/labs/computer/sheets/ChartView";
import { plainMath } from "@/features/shared/plainMath";
import { makeStyles, useColors, type Palette } from "@/lib/theme";
import { arc, bars, chartValue, slices, total, whole } from "../../../../web/src/prep/chart";
import { axisName, fromPixels, ticks } from "../../../../web/src/prep/practical";

type Graph = NonNullable<Practical["graph"]>;
type Point = { x: number; y: number };

const W = 320;
const H = 240;
// The graph paper is drawn by code on the card, so its grid, numbers and
// axis names take the scheme's colours and read on a dark card as on a
// light one. The series colours (ChartView's) are mid-tones that read on
// both, so they stay as they are.
const tickOf = (c: Palette) => ({ fontSize: 10, fill: c.subtle });
const axisOf = (c: Palette) => ({ fontSize: 11, fill: c.muted });

/** The graph paper with the learner's points, and (marked) the expected
 * ones as dashed rings. With onAdd, a tap inside the grid plots a point;
 * xName and yName are the axes a learner chose, where she chooses them. */
export function GraphPlot({ graph, points, expected, onAdd, xName, yName }: {
  graph: Graph; points: readonly Point[]; expected?: readonly Point[]; onAdd?: (p: Point) => void; xName?: string; yName?: string;
}) {
  const colors = useColors();
  const tick = tickOf(colors);
  const axis = axisOf(colors);
  const [box, setBox] = useState({ w: 0, h: H });
  const M = { left: 48, right: 12, top: 12, bottom: 40 };
  const IW = W - M.left - M.right;
  const IH = H - M.top - M.bottom;
  const px = (v: number) => M.left + ((v - graph.x.min) / (graph.x.max - graph.x.min || 1)) * IW;
  const py = (v: number) => M.top + IH - ((v - graph.y.min) / (graph.y.max - graph.y.min || 1)) * IH;
  const xLabel = xName || graph.x.label || "x";
  const yLabel = yName || graph.y.label || "y";
  const said = `Graph of ${plainMath(yLabel)} against ${plainMath(xLabel)}: ${points.length} point${points.length === 1 ? "" : "s"} plotted`
    + (expected ? `, ${expected.length} expected` : "");
  // The drawing is fitted into its box keeping its shape (the SVG's
  // default "meet"), so a tap is taken back through that same scale and
  // offset to the drawing's own units before it is read as a value.
  const tapAt = (e: GestureResponderEvent) => {
    if (!onAdd || box.w <= 0) return;
    const k = Math.min(box.w / W, box.h / H);
    const sx = (e.nativeEvent.locationX - (box.w - W * k) / 2) / k - M.left;
    const sy = M.top + IH - (e.nativeEvent.locationY - (box.h - H * k) / 2) / k;
    if (sx < 0 || sx > IW || sy < 0 || sy > IH) return;
    onAdd({ x: fromPixels(sx, graph.x.min, graph.x.max, IW), y: fromPixels(sy, graph.y.min, graph.y.max, IH) });
  };
  const drawing = (
    <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} accessibilityLabel={said}>
      <Rect x={M.left} y={M.top} width={IW} height={IH} fill={colors.card} stroke={colors.borderStrong} />
      {ticks(graph.x.min, graph.x.max).map((v) => (
        <G key={`x${v}`}>
          <Line x1={px(v)} x2={px(v)} y1={M.top} y2={M.top + IH} stroke={colors.border} strokeWidth={0.8} />
          <SvgText x={px(v)} y={M.top + IH + 14} textAnchor="middle" {...tick}>{String(v)}</SvgText>
        </G>
      ))}
      {ticks(graph.y.min, graph.y.max).map((v) => (
        <G key={`y${v}`}>
          <Line x1={M.left} x2={M.left + IW} y1={py(v)} y2={py(v)} stroke={colors.border} strokeWidth={0.8} />
          <SvgText x={M.left - 6} y={py(v) + 4} textAnchor="end" {...tick}>{String(v)}</SvgText>
        </G>
      ))}
      <SvgText x={M.left + IW / 2} y={H - 6} textAnchor="middle" {...axis}>{plainMath(axisName(xLabel, graph.x.unit))}</SvgText>
      <SvgText x={12} y={M.top + IH / 2} textAnchor="middle" transform={`rotate(-90 12 ${M.top + IH / 2})`} {...axis}>{plainMath(axisName(yLabel, graph.y.unit))}</SvgText>
      {(expected ?? []).map((p, i) => <Circle key={`e${i}`} cx={px(p.x)} cy={py(p.y)} r={7} fill="none" stroke={colors.ok} strokeWidth={2} strokeDasharray="3 2" />)}
      {points.map((p, i) => (
        <G key={`p${i}`}>
          <Line x1={px(p.x) - 4} x2={px(p.x) + 4} y1={py(p.y) - 4} y2={py(p.y) + 4} stroke={colors.primary} strokeWidth={2} />
          <Line x1={px(p.x) - 4} x2={px(p.x) + 4} y1={py(p.y) + 4} y2={py(p.y) - 4} stroke={colors.primary} strokeWidth={2} />
        </G>
      ))}
    </Svg>
  );
  if (!onAdd) return drawing;
  return (
    <Pressable onPress={tapAt} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      accessibilityHint="Tap the grid to plot a point" testID="graph-plot-paper">
      {drawing}
    </Pressable>
  );
}

/** A bar or pie chart drawn from the values given each category; a bar
 * chart marked has the right heights dashed over it. */
export function ChartPlot({ graph, values, expected, label }: { graph: Graph; values: readonly string[]; expected?: readonly number[]; label?: string }) {
  const colors = useColors();
  const tick = tickOf(colors);
  const axis = axisOf(colors);
  const cats = graph.categories ?? [];
  const unit = graph.kind === "bar" ? graph.y.unit : undefined;
  const nums = cats.map((_, i) => chartValue(values[i] ?? "", unit));
  if (graph.kind === "pie") return <Pie graph={graph} nums={nums} label={label ?? "Your pie chart"} />;
  const M = { left: 48, right: 12, top: 12, bottom: 52 };
  const IW = W - M.left - M.right;
  const IH = H - M.top - M.bottom;
  const py = (v: number) => M.top + IH - ((v - graph.y.min) / (graph.y.max - graph.y.min || 1)) * IH;
  const laid = bars(nums, graph.y.min, graph.y.max, IW, IH);
  const right = expected ? bars(expected, graph.y.min, graph.y.max, IW, IH) : [];
  const slant = cats.length > 5;
  const said = `${label ?? "Your bar chart"} of ${plainMath(graph.y.label)} by ${plainMath(graph.x.label)}: ${nums.filter((v) => v !== null).length} of ${cats.length} bars drawn`
    + (expected ? "; dashed outlines are the right heights" : "");
  return (
    <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} accessibilityLabel={said}>
      <Rect x={M.left} y={M.top} width={IW} height={IH} fill={colors.card} stroke={colors.borderStrong} />
      {ticks(graph.y.min, graph.y.max).map((v) => (
        <G key={`y${v}`}>
          <Line x1={M.left} x2={M.left + IW} y1={py(v)} y2={py(v)} stroke={colors.border} strokeWidth={0.8} />
          <SvgText x={M.left - 6} y={py(v) + 4} textAnchor="end" {...tick}>{String(v)}</SvgText>
        </G>
      ))}
      {laid.map((b, i) => (b.top !== null && b.height > 0
        ? <Rect key={`b${i}`} x={M.left + b.x} y={M.top + b.top} width={b.width} height={b.height} rx={2} fill={sliceColours[0]} stroke={colors.card} strokeWidth={2} />
        : null))}
      {right.map((b, i) => (b.top !== null
        ? <Rect key={`e${i}`} x={M.left + b.x} y={M.top + b.top} width={b.width} height={Math.max(b.height, 1)} fill="none" stroke={colors.ok} strokeWidth={2} strokeDasharray="4 3" />
        : null))}
      {laid.map((b, i) => {
        const x = M.left + b.x + b.width / 2;
        const y = M.top + IH + 12;
        return (
          <SvgText key={`c${i}`} x={x} y={y} textAnchor={slant ? "end" : "middle"} transform={slant ? `rotate(-35 ${x} ${y})` : undefined} {...tick}>
            {plainMath(cats[i] ?? "")}
          </SvgText>
        );
      })}
      <SvgText x={M.left + IW / 2} y={H - 4} textAnchor="middle" {...axis}>{plainMath(graph.x.label)}</SvgText>
      <SvgText x={12} y={M.top + IH / 2} textAnchor="middle" transform={`rotate(-90 12 ${M.top + IH / 2})`} {...axis}>{plainMath(axisName(graph.y.label, graph.y.unit))}</SvgText>
    </Svg>
  );
}

function Pie({ graph, nums, label }: { graph: Graph; nums: (number | null)[]; label: string }) {
  const colors = useColors();
  const st = useSt();
  const cats = graph.categories ?? [];
  const sign = graph.measure === "percent" ? "%" : "°";
  const sum = total(nums);
  const of = whole(graph.measure);
  return (
    <View style={{ gap: 6 }}>
      <Svg width="100%" height={180} viewBox="0 0 200 200" accessibilityLabel={`${label} of ${plainMath(graph.x.label)}: slices add up to ${sum}${sign} of ${of}${sign}`}>
        <Circle cx={100} cy={100} r={90} fill={colors.well} stroke={colors.borderStrong} />
        {slices(nums, graph.measure).map((s) => (
          <Path key={s.index} d={arc(100, 100, 90, s.from, s.to)} fill={sliceColours[s.index % sliceColours.length]} stroke={colors.card} strokeWidth={1.5} />
        ))}
      </Svg>
      {cats.map((c, i) => (
        <View key={i} style={st.legend}>
          <View style={[st.swatch, { backgroundColor: sliceColours[i % sliceColours.length] }]} />
          <Text style={st.legendText}>{plainMath(c)}</Text>
          <Text style={st.legendNum}>{nums[i] !== null ? `${nums[i]}${sign}` : "—"}</Text>
        </View>
      ))}
      <Text style={st.total}>{`Total ${sum}${sign} of ${of}${sign}`}</Text>
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  legend: { flexDirection: "row", alignItems: "center", gap: 8 },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  legendText: { flex: 1, color: colors.text, fontSize: 14 },
  legendNum: { color: colors.text, fontSize: 14, fontVariant: ["tabular-nums"] },
  total: { color: colors.muted, fontSize: 13.5, fontVariant: ["tabular-nums"] },
}));
