// A moving-coil meter, drawn to be read (web/src/labs/Meter.tsx, the same
// drawing and props): an arc of equal divisions, every tenth numbered, and
// a thin needle. The value is never written out; the learner reads the
// needle against the scale, as on the bench. A screen reader is told the
// scale and between which marks the needle rests, never the value.
import { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { Drawing, ink } from "./kit";
import { centreNeedleAngle, centreScaleMarks, needleAngle, scaleMarks } from "./ohm";

const W = 280;
const H = 172;
const pivot = { x: W / 2, y: 150 };
const R = 118;

const at = (angle: number, r: number) => {
  const a = (angle * Math.PI) / 180;
  return { x: pivot.x + r * Math.sin(a), y: pivot.y - r * Math.cos(a) };
};

/** What a screen reader hears: the scale and where the needle rests. */
export function meterSays(name: string, unit: string, value: number, max: number, division: number): string {
  const below = Math.min(max, Math.max(0, Math.floor(value / division + 1e-9) * division));
  const on = Math.abs(value - below) < division / 50;
  const places = Math.max(0, -Math.floor(Math.log10(division) + 1e-9));
  const where = value <= 0 ? "at zero" : on ? `on the ${below.toFixed(places)} mark`
    : `between the ${below.toFixed(places)} and ${(below + division).toFixed(places)} marks`;
  return `${name}: a scale from 0 to ${max} ${unit}, each small division ${division} ${unit}. The needle is ${where}.`;
}

/** A centre-zero meter (a galvanometer) as a sighted learner sees it: a
 * needle under a fifth of a division from zero cannot be told from zero. */
export function centreMeterSays(name: string, unit: string, value: number, max: number, division: number): string {
  const units = unit ? ` ${unit}` : " divisions";
  const scale = `${name}: a centre-zero scale, ${max}${units} each side of zero.`;
  const size = Math.abs(value);
  const side = value > 0 ? "right" : "left";
  if (size < division / 5) return `${scale} The needle is on zero.`;
  if (size > max) return `${scale} The needle is against its stop on the ${side}.`;
  const below = Math.floor(size / division + 1e-9) * division;
  const places = Math.max(0, -Math.floor(Math.log10(division) + 1e-9));
  const where = below === 0 ? `between zero and the first mark on the ${side}`
    : `between the ${below.toFixed(places)} and ${(below + division).toFixed(places)} marks on the ${side}`;
  return `${scale} The needle is ${where}.`;
}

export function Meter({ name, letter, unit, value, max, division, centre }: {
  name: string;
  letter: string;
  unit: string;
  value: number;
  max: number;
  division: number;
  /** A centre-zero meter (a galvanometer): zero in the middle. */
  centre?: boolean;
}) {
  const marks = centre ? centreScaleMarks(max, division) : scaleMarks(max, division);
  const angle = centre ? centreNeedleAngle(value, max) : needleAngle(value, max);
  const tip = at(angle, R - 3);
  const tail = at(angle + 180, 14);
  const a = at(-60, R);
  const b = at(60, R);
  return (
    <Drawing w={W} h={H} maxWidth={360} label={centre ? centreMeterSays(name, unit, value, max, division) : meterSays(name, unit, value, max, division)}>
      <Rect x={1} y={1} width={W - 2} height={H - 2} rx={12} fill={ink.surface} stroke={ink.strong} strokeWidth={1.5} />
      <Path d={`M ${a.x} ${a.y} A ${R} ${R} 0 0 1 ${b.x} ${b.y}`} fill="none" stroke={ink.text} strokeWidth={1} />
      {marks.map((m) => {
        const p = at(m.angle, R);
        const q = at(m.angle, R - (m.kind === "numbered" ? 13 : m.kind === "mid" ? 10 : 6));
        const t = at(m.angle, R + 11);
        return (
          <G key={m.value}>
            <Line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={m.kind === "small" ? ink.muted : ink.text} strokeWidth={m.kind === "small" ? 0.8 : 1.3} />
            {m.text ? <SvgText x={t.x} y={t.y + 4} textAnchor="middle" fontSize={11} fill={ink.text}>{m.text}</SvgText> : null}
          </G>
        );
      })}
      <SvgText x={pivot.x} y={pivot.y - 44} textAnchor="middle" fontSize={24} fontWeight="700" fill={ink.subtle}>{letter}</SvgText>
      <Line x1={tail.x} y1={tail.y} x2={tip.x} y2={tip.y} stroke={ink.needle} strokeWidth={1.1} strokeLinecap="round" testID={`needle-${letter}`} />
      <Circle cx={pivot.x} cy={pivot.y} r={6} fill={ink.text} />
    </Drawing>
  );
}
