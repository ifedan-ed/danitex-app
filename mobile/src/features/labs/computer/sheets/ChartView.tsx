// The worksheet's chart, drawn from its two ranges
// (web/src/complabs/sheets/ChartView.tsx). One series, so no legend: the
// title names it. A pie's slices are named in a list under it, so no slice
// is known by its colour alone. The website reads a value off a mark by
// pointing at it; a finger has no pointing, so a tapped mark is read out
// under the chart, and it stays read until another is tapped.
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, G, Path, Rect, Text as SvgText } from "react-native-svg";

import { palettes } from "@/lib/theme";
import { svgFont } from "../palette";
import { seriesOf, type Book, type Chart, type Series } from "./book";

// The chart is part of the pretend spreadsheet program, which keeps a real
// program's light look in both schemes, so it is drawn in the light palette
// and its sheet stays module-level.
const colors = palettes.light;

// Narrower than the website's 560: at a phone's width the same drawing would be scaled to unreadable labels.
const W = 340;
const H = 250;
const M = { top: 14, right: 10, bottom: 40, left: 44 };
// The website's --cl-s1 to --cl-s8 (sheets.css, light).
export const slice = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948"];
const MARK = slice[0] as string;

/** A round number at or above the largest value, and the steps up to it. */
export function scaleTo(max: number): { top: number; ticks: number[] } {
  if (max <= 0) return { top: 1, ticks: [0, 1] };
  const rough = max / 4;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * pow >= rough) ?? 10) * pow;
  const top = Math.ceil(max / step - 1e-9) * step;
  return { top, ticks: Array.from({ length: Math.round(top / step) + 1 }, (_, i) => Number((i * step).toPrecision(12))) };
}

const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const num = (v: number) => String(Number(v.toPrecision(10)));
const tick = { fontFamily: svgFont, fontSize: 11, fill: colors.subtle };
const label = { fontFamily: svgFont, fontSize: 11.5, fill: colors.text };

export function ChartView({ book, chart }: { book: Book; chart: Chart }) {
  const [picked, setPicked] = useState<number | null>(null);
  const data = seriesOf(book, chart);
  if (typeof data === "string") return <Text style={st.fault} accessibilityRole="alert">{`The chart cannot be drawn: ${data}`}</Text>;
  const at = picked === null ? undefined : data[picked];
  return (
    <View style={st.chart} accessibilityLabel={`Chart: ${chart.title || "no title"}`} testID="chart">
      <Text style={[st.title, !chart.title && { color: colors.subtle, fontWeight: "400" }]}>{chart.title || "(no title)"}</Text>
      {chart.kind === "pie" ? <Pie data={data} picked={picked} onPick={setPicked} /> : <Axes kind={chart.kind} data={data} picked={picked} onPick={setPicked} />}
      <Text style={st.read} accessibilityLiveRegion="polite" testID="chart-read">{at ? `${at.label}: ${num(at.value)}` : "Tap a mark to read its value."}</Text>
    </View>
  );
}

type MarkProps = { data: Series[]; picked: number | null; onPick: (i: number) => void };

function Axes({ kind, data, picked, onPick }: MarkProps & { kind: "column" | "bar" | "line" }) {
  const low = Math.min(0, ...data.map((d) => d.value));
  const { top, ticks } = scaleTo(Math.max(...data.map((d) => d.value), 0));
  const bottom = low < 0 ? -scaleTo(-low).top : 0;
  const all = low < 0 ? [...scaleTo(-low).ticks.slice(1).map((v) => -v).reverse(), ...ticks] : ticks;
  const says = `${kind === "line" ? "Line" : kind === "bar" ? "Bar" : "Column"} chart: ${data.map((d) => `${d.label} ${num(d.value)}`).join(", ")}`;
  const grid = (zero: boolean) => ({ stroke: zero ? colors.borderStrong : colors.line, strokeWidth: 1 });
  if (kind === "bar") {
    const left = 92;
    const band = (H - M.top - 26) / data.length;
    const x = (v: number) => left + ((v - bottom) / (top - bottom)) * (W - left - M.right);
    return (
      <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} accessibilityLabel={says}>
        {all.map((v) => <G key={v}><Path d={`M${x(v)} ${M.top} V${H - 26}`} {...grid(v === 0)} /><SvgText x={x(v)} y={H - 9} textAnchor="middle" {...tick}>{num(v)}</SvgText></G>)}
        {data.map((d, i) => {
          const y = M.top + i * band;
          const h = Math.min(22, band - 6);
          return (
            <G key={i} onPress={() => onPick(i)}>
              {/* The whole band takes the tap, not only the bar: a short bar would be too small a target. */}
              <Rect x={0} y={y} width={W} height={band} fill="transparent" />
              <SvgText x={left - 6} y={y + band / 2 + 4} textAnchor="end" {...label}>{short(d.label, 13)}</SvgText>
              <Path d={barPath(Math.min(x(0), x(d.value)), y + (band - h) / 2, Math.abs(x(d.value) - x(0)), h, d.value >= 0 ? "right" : "left")} fill={MARK} opacity={picked === null || picked === i ? 1 : 0.55} />
            </G>
          );
        })}
      </Svg>
    );
  }
  const band = (W - M.left - M.right) / data.length;
  const y = (v: number) => M.top + (1 - (v - bottom) / (top - bottom)) * (H - M.top - M.bottom);
  const cx = (i: number) => M.left + band * (i + 0.5);
  const fits = Math.max(3, Math.floor(band / 7));
  return (
    <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} accessibilityLabel={says}>
      {all.map((v) => <G key={v}><Path d={`M${M.left} ${y(v)} H${W - M.right}`} {...grid(v === 0)} /><SvgText x={M.left - 6} y={y(v) + 4} textAnchor="end" {...tick}>{num(v)}</SvgText></G>)}
      {kind === "line" ? <Path d={data.map((d, i) => `${i === 0 ? "M" : "L"}${cx(i)} ${y(d.value)}`).join(" ")} fill="none" stroke={MARK} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" /> : null}
      {data.map((d, i) => {
        const w = Math.min(28, band - 8);
        return (
          <G key={i} onPress={() => onPick(i)}>
            <Rect x={M.left + i * band} y={M.top} width={band} height={H - M.top} fill="transparent" />
            {kind === "column"
              ? <Path d={barPath(cx(i) - w / 2, Math.min(y(0), y(d.value)), w, Math.abs(y(d.value) - y(0)), d.value >= 0 ? "up" : "down")} fill={MARK} opacity={picked === null || picked === i ? 1 : 0.55} />
              : <Circle cx={cx(i)} cy={y(d.value)} r={picked === i ? 6 : 4.5} fill={MARK} stroke={colors.card} strokeWidth={2} />}
            <SvgText x={cx(i)} y={H - M.bottom + 16} textAnchor="middle" {...label}>{short(d.label, fits)}</SvgText>
          </G>
        );
      })}
    </Svg>
  );
}

// A bar with its data end rounded and its base square on the axis.
function barPath(x: number, y: number, w: number, h: number, end: "up" | "down" | "left" | "right"): string {
  const r = Math.min(4, w / 2, h / 2);
  if (end === "up") return `M${x} ${y + h} V${y + r} Q${x} ${y} ${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h} Z`;
  if (end === "down") return `M${x} ${y} V${y + h - r} Q${x} ${y + h} ${x + r} ${y + h} H${x + w - r} Q${x + w} ${y + h} ${x + w} ${y + h - r} V${y} Z`;
  if (end === "right") return `M${x} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} H${x} Z`;
  return `M${x + w} ${y} H${x + r} Q${x} ${y} ${x} ${y + r} V${y + h - r} Q${x} ${y + h} ${x + r} ${y + h} H${x + w} Z`;
}

export const PIE_MAX = 8;

function Pie({ data, picked, onPick }: MarkProps) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (total <= 0 || data.length > PIE_MAX) {
    return <Text style={st.fault}>{total <= 0 ? "A pie chart needs values that add up to more than nothing." : `A pie chart of more than ${PIE_MAX} slices cannot be read: use a column chart.`}</Text>;
  }
  const R = 110;
  // Each slice from where the one before it ended, starting at twelve o'clock.
  const slices: { d: Series; a: number; z: number }[] = [];
  for (const d of data) {
    const a = slices[slices.length - 1]?.z ?? -Math.PI / 2;
    slices.push({ d, a, z: a + (d.value / total) * Math.PI * 2 });
  }
  const p = (v: number) => `${150 + R * Math.cos(v)} ${150 + R * Math.sin(v)}`;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ alignItems: "center" }}>
        <Svg width={220} height={220} viewBox="0 0 300 300" accessibilityLabel={`Pie chart: ${data.map((d) => `${d.label} ${Math.round((d.value / total) * 100)}%`).join(", ")}`}>
          {slices.map(({ d, a, z }, i) => (d.value === total
            ? <Circle key={i} cx="150" cy="150" r={R} fill={slice[i]} onPress={() => onPick(i)} />
            : d.value > 0 ? <Path key={i} d={`M150 150 L${p(a)} A${R} ${R} 0 ${z - a > Math.PI ? 1 : 0} 1 ${p(z)} Z`} fill={slice[i]} stroke={colors.card} strokeWidth={2}
              opacity={picked === null || picked === i ? 1 : 0.55} onPress={() => onPick(i)} /> : null))}
        </Svg>
      </View>
      <View accessibilityLabel="Slices" style={{ gap: 4 }}>
        {data.map((d, i) => (
          <View key={i} style={st.keyRow}>
            <View style={[st.swatch, { backgroundColor: slice[i] }]} />
            <Text style={st.keyLabel} numberOfLines={1}>{d.label}</Text>
            <Text style={st.keyNum}>{`${num(d.value)} · ${Math.round((d.value / total) * 100)}%`}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  chart: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12, gap: 6, backgroundColor: colors.card },
  title: { color: colors.text, fontSize: 15.5, fontWeight: "700", textAlign: "center" },
  read: { color: colors.muted, fontSize: 13.5, textAlign: "center" },
  fault: { color: colors.dangerFg, fontSize: 14.5, lineHeight: 20 },
  keyRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  keyLabel: { flex: 1, color: colors.text, fontSize: 14 },
  keyNum: { color: colors.muted, fontSize: 13.5, fontVariant: ["tabular-nums"] },
});
