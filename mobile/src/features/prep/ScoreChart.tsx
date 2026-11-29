// Scores in finished sessions, oldest on the left, as a small line (the
// website's ProgressChart): "am I getting better", not "how often". Drawn
// with react-native-svg; its words are said for a screen reader. It is drawn
// at the width it is given (measured), so a tablet's chart spreads across
// its card instead of a phone-sized one sitting in the middle; past
// MAX_W it stays centred, since a line of a dozen points that wide says no
// more.
import { useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";

import type { ScorePoint } from "@/api/prep";
import { useBrand } from "@/lib/brand";
import { useColors } from "@/lib/theme";

/** The width it is laid out for before it is measured (a phone's card), and
 * the widest it is drawn. */
const PHONE_W = 320;
const MAX_W = 900;

/** `outOf` labels the scale in marks instead of percent (a CBT paper's 400);
 * the points are still placed by their percent. */
export function ScoreChart({ points, height = 140, outOf }: { points: readonly ScorePoint[]; height?: number; outOf?: number }) {
  const brand = useBrand();
  // Drawn by code on the card, so its grid and labels take the scheme's
  // colours and read on a dark card.
  const colors = useColors();
  const [room, setRoom] = useState(PHONE_W);
  // Drawn in points, one viewBox unit a point, so the labels keep their
  // size; a little taller as it gets wider, to keep its slope readable.
  const W = Math.max(200, Math.min(MAX_W, Math.floor(room)));
  const tall = Math.max(height, Math.min(220, Math.round(W * 0.28)));
  const L = 30, R = 8, T = 10, B = 10;
  const h = tall - T - B;
  const step = points.length > 1 ? (W - L - R) / (points.length - 1) : 0;
  const xy = points.map((p, i) => ({ x: L + (points.length > 1 ? i * step : (W - L - R) / 2), y: T + h - (Math.max(0, Math.min(100, p.percent)) / 100) * h }));
  const path = xy.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const last = points[points.length - 1];
  return (
    <View onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={{ alignItems: "center" }} accessible accessibilityLabel={last ? `Your last ${points.length} scores; the latest ${outOf ? `${last.correct} of ${outOf}` : `${last.percent}%`}` : "No finished sessions yet"}>
      <Svg width={W} height={tall} viewBox={`0 0 ${W} ${tall}`}>
        {[0, 50, 100].map((v) => {
          const y = T + h - (v / 100) * h;
          return [<Line key={`l${v}`} x1={L} x2={W - R} y1={y} y2={y} stroke={colors.border} strokeWidth={1} />,
            <SvgText key={`t${v}`} x={L - 6} y={y + 4} fontSize={10} fill={colors.subtle} textAnchor="end">{outOf ? String((v * outOf) / 100) : `${v}%`}</SvgText>];
        })}
        {xy.length > 1 ? <Path d={path} stroke={brand.primary} strokeWidth={2.5} fill="none" strokeLinejoin="round" /> : null}
        {xy.map((p, i) => <Circle key={i} cx={p.x} cy={p.y} r={i === xy.length - 1 ? 5 : 3.5} fill={i === xy.length - 1 ? colors.gold : brand.primary} />)}
      </Svg>
    </View>
  );
}
