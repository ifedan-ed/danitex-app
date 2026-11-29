// The resonance tube's close-ups on the phone (the website's
// web/src/labs/ResonanceViews.tsx, the same drawings): the loudness meter,
// and the upright metre rule magnified beside the tube's top and beside the
// water. The rule's marks and numbers are drawn and the readings never
// written out; what is beside the rule (the tube's rim, the water's
// meniscus, the jar's rim) is drawn where it stands, so the learner
// chooses what to read.
import { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { Drawing, ink } from "./kit";
import { needleAngle, scaleMarks } from "./ohm";
import { meniscusCm, rimMark, type ResonanceLab } from "./resonance";
import { among, ticksBetween } from "./scale";

// Water, glass and the jar's lip keep their own colours (resonance.css).
export const rtInk = { water: "#9cc9e8", surface: "#2f6f99", wall: "#cfe0ea", wallEdge: "#6c8797", fork: "#8e979e", pad: "#3b3f45", jar: "#8fa9b8" };

const M = { w: 280, h: 160, x: 140, y: 140, r: 112 };
const onArc = (angle: number, r: number) => {
  const a = (angle * Math.PI) / 180;
  return { x: M.x + r * Math.sin(a), y: M.y - r * Math.cos(a) };
};

/** The meter stands in for the ear: its needle swings with the sound's
 * power, 0 to 10, so the rise and fall around a resonance is seen with the
 * phone's sound off. It has no unit; only where it is highest matters. */
export function LoudnessMeter({ value }: { value: number }) {
  const marks = scaleMarks(10, 0.2);
  const tip = onArc(needleAngle(value, 10), M.r - 4);
  const tail = onArc(needleAngle(value, 10) + 180, 12);
  const a = onArc(-60, M.r);
  const b = onArc(60, M.r);
  const where = value < 0.05 ? "at zero" : among(Math.min(value, 10), 0.2);
  return (
    <Drawing w={M.w} h={M.h} maxWidth={320} label={`Loudness meter, 0 to 10. The needle is ${where}.`} testID="loudness">
      <Rect x={1} y={1} width={M.w - 2} height={M.h - 2} rx={12} fill={ink.surface} stroke={ink.strong} strokeWidth={1.5} />
      <Path d={`M ${a.x} ${a.y} A ${M.r} ${M.r} 0 0 1 ${b.x} ${b.y}`} fill="none" stroke={ink.text} strokeWidth={1} />
      {marks.map((m) => {
        const p = onArc(m.angle, M.r);
        const q = onArc(m.angle, M.r - (m.kind === "numbered" ? 13 : m.kind === "mid" ? 9 : 5));
        const t = onArc(m.angle, M.r + 11);
        return (
          <G key={m.value}>
            <Line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={m.kind === "small" ? ink.muted : ink.text} strokeWidth={m.kind === "small" ? 0.8 : 1.3} />
            {m.text ? <SvgText x={t.x} y={t.y + 4} textAnchor="middle" fontSize={11} fill={ink.text}>{m.text}</SvgText> : null}
          </G>
        );
      })}
      <SvgText x={M.x} y={M.y - 40} textAnchor="middle" fontSize={15} fontWeight="700" fill={ink.subtle}>Loudness</SvgText>
      <Line x1={tail.x} y1={tail.y} x2={tip.x} y2={tip.y} stroke={ink.needle} strokeWidth={1.1} strokeLinecap="round" />
      <Circle cx={M.x} cy={M.y} r={6} fill={ink.text} />
    </Drawing>
  );
}

const V = { w: 150, h: 300 };
// Across the close-up, left to right: the rule, the jar's glass wall, the
// water between jar and tube, the tube's two walls with the air column (or
// the water) between them. Not to scale across; to scale up and down.
const X = { jar: 70, tubeL: 92, tubeR: 146, wall: 4 };

export function RuleView({ lab, top, centre, span, name, testid }: {
  lab: ResonanceLab; top: number; centre: number; span: number; name: string; testid: string;
}) {
  const per = V.h / span;
  const y = (cm: number) => V.h / 2 - (cm - centre) * per;
  const lo = centre - span / 2;
  const hi = centre + span / 2;
  const seen = (cm: number) => cm > lo && cm < hi;
  const ticks = ticksBetween(lo, hi, 0.1, 10);
  const water = lab.water_mark_cm;
  const rim = rimMark(lab);
  const yw = y(water);
  const ym = y(water + meniscusCm);
  const menisc = (a: number, b: number) => {
    const mid = (a + b) / 2;
    return `M ${a} ${ym} Q ${a + (mid - a) * 0.3} ${yw} ${mid} ${yw} Q ${b - (b - mid) * 0.3} ${yw} ${b} ${ym}`;
  };
  const bottom = V.h + 4;
  const tubeTop = Math.max(-4, y(top));
  const things: string[] = [];
  if (seen(top)) things.push(`The top of the tube is ${among(top, 0.1)}.`);
  if (seen(water)) things.push(`The bottom of the water's meniscus is ${among(water, 0.1)}.`);
  if (seen(rim)) things.push(`The rim of the jar is ${among(rim, 0.1)}.`);
  const described = `${name}, magnified: each small division is 0.1 cm. ${things.length ? things.join(" ") : "Only the tube’s glass is beside the rule here."}`;
  return (
    <Drawing w={V.w} h={V.h} label={described} maxWidth={140} testID={testid}>
      <Rect x={0} y={0} width={V.w} height={V.h} fill={ink.surface} />
      <Rect x={0} y={0} width={62} height={V.h} fill={ink.goldTint} stroke={ink.goldInk} strokeWidth={1} />
      {ticks.map((t) => {
        const len = t.kind === "numbered" ? 24 : t.kind === "mid" ? 17 : 10;
        const at = y(t.value);
        return (
          <G key={t.value.toFixed(3)}>
            <Line x1={0} x2={len} y1={at} y2={at} stroke={ink.goldInk} strokeWidth={t.kind === "small" ? 1 : 1.6} />
            {t.text && at > 14 && at < V.h - 14 ? <SvgText x={58} y={at + 5.5} textAnchor="end" fontSize={15} fontWeight="600" fill={ink.text}>{t.text}</SvgText> : null}
          </G>
        );
      })}
      {yw < bottom ? <Path d={`${menisc(X.jar, X.tubeL)} L ${X.tubeL} ${bottom} L ${X.jar} ${bottom} Z`} fill={rtInk.water} opacity={0.35} /> : null}
      {yw < bottom ? <Path d={menisc(X.jar, X.tubeL)} fill="none" stroke={rtInk.surface} strokeWidth={1.8} /> : null}
      {y(rim) < bottom ? <Line x1={X.jar} x2={X.jar} y1={Math.max(-4, y(rim))} y2={bottom} stroke={rtInk.wallEdge} strokeWidth={3} /> : null}
      {y(rim) < bottom && seen(rim) ? <Rect x={X.jar - 6} y={y(rim)} width={10} height={5} rx={1.5} fill={rtInk.wall} stroke={rtInk.wallEdge} strokeWidth={1} /> : null}
      {yw < bottom ? <Path d={`${menisc(X.tubeL + X.wall, X.tubeR - X.wall)} L ${X.tubeR - X.wall} ${bottom} L ${X.tubeL + X.wall} ${bottom} Z`} fill={rtInk.water} opacity={0.35} /> : null}
      {yw < bottom ? <Path d={menisc(X.tubeL + X.wall, X.tubeR - X.wall)} fill="none" stroke={rtInk.surface} strokeWidth={1.8} /> : null}
      {tubeTop < bottom ? <Rect x={X.tubeL} y={tubeTop} width={X.wall} height={bottom - tubeTop} fill={rtInk.wall} stroke={rtInk.wallEdge} strokeWidth={1} /> : null}
      {tubeTop < bottom ? <Rect x={X.tubeR - X.wall} y={tubeTop} width={X.wall} height={bottom - tubeTop} fill={rtInk.wall} stroke={rtInk.wallEdge} strokeWidth={1} /> : null}
    </Drawing>
  );
}
