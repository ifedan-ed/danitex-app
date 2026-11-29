// A scale magnified around what is being read on it (web/src/labs/
// ScaleLens.tsx, the same props): a pointer against a rule, a knife edge
// under a rule, a drawn line across a protractor, the thread of a
// thermometer. The marks and their numbers are drawn; the value is never
// written out. `ghost` is a second, fainter mark: the pointer's image in
// the strip of mirror beside a scale, which the pointer hides when the eye
// is level with it.
import { G, Line, Rect, Text as SvgText } from "react-native-svg";

import { Drawing, ink } from "./kit";
import { among, ticksBetween } from "./scale";

const long = 300;
const short = 104;

export function ScaleLens({ name, what, unit, value, centre, division, numbered = 10, span, ghost, thread, vertical, rising, testid }: {
  name: string;
  what: string;
  unit: string;
  value: number | null;
  centre?: number;
  division: number;
  numbered?: number;
  span: number;
  ghost?: number | null;
  thread?: boolean;
  vertical?: boolean;
  rising?: boolean;
  testid: string;
}) {
  const mid = centre ?? value ?? 0;
  const per = long / span;
  const at = (v: number) => long / 2 + (rising ? -1 : 1) * (v - mid) * per;
  const ticks = ticksBetween(mid - span / 2, mid + span / 2, division, numbered);
  const w = vertical ? short + 36 : long;
  const h = vertical ? long : short;
  const xy = (along: number, across: number) => (vertical ? { x: across, y: along } : { x: along, y: across });
  const line = (along: number, from: number, to: number) => {
    const a = xy(along, from);
    const b = xy(along, to);
    return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  };
  const described = `${name}, magnified: each small division is ${division} ${unit}. ` +
    (value === null ? `There is nothing to read yet.` : `${what} is ${among(value, division)}.`) +
    (ghost !== null && ghost !== undefined && value !== null
      ? (Math.abs(ghost - value) < division / 4 ? " It hides its image in the mirror." : " Its image in the mirror shows beside it.") : "");
  const body = vertical ? { x: 8, y: 0, width: 66, height: long } : { x: 0, y: 8, width: long, height: 56 };
  const mirror = vertical ? { x: 74, y: 0, width: 22, height: long } : { x: 0, y: 64, width: long, height: 18 };
  return (
    // A vertical lens is tall and thin: kept narrow so it does not fill the screen.
    <Drawing w={w} h={h} label={described} maxWidth={vertical ? 140 : 420} testID={testid}>
      <Rect x={0} y={0} width={w} height={h} fill={ink.surface} />
      <Rect {...body} fill={ink.goldTint} stroke={ink.goldInk} strokeWidth={1} />
      {ghost !== undefined ? <Rect {...mirror} fill={ink.mirror} stroke={ink.strong} strokeWidth={1} opacity={0.9} /> : null}
      {thread && value !== null ? (
        <Rect {...(vertical ? { x: 48, y: at(value), width: 9, height: Math.max(0, long - at(value)) } : { x: 0, y: 40, width: Math.max(0, at(value)), height: 9 })}
          fill={ink.thread} />
      ) : null}
      {ticks.map((t) => {
        const len = t.kind === "numbered" ? 26 : t.kind === "mid" ? 19 : 12;
        const label = xy(at(t.value), 0);
        const showNumber = t.text && at(t.value) > 16 && at(t.value) < long - 16;
        return (
          <G key={t.value.toFixed(6)}>
            <Line {...line(at(t.value), 8, 8 + len)} stroke={ink.goldInk} strokeWidth={t.kind === "small" ? 1 : 1.6} />
            {/* A number that would be cut by the edge of the view is left off, as the edge of a lens hides it. */}
            {showNumber ? (vertical
              ? <SvgText x={102} y={label.y + 6} fontSize={15} fontWeight="600" fill={ink.text}>{t.text}</SvgText>
              : <SvgText x={label.x} y={58} textAnchor="middle" fontSize={15} fontWeight="600" fill={ink.text}>{t.text}</SvgText>) : null}
          </G>
        );
      })}
      {ghost !== null && ghost !== undefined ? <Line {...line(at(ghost), 64, 96)} stroke={ink.subtle} strokeWidth={2} strokeDasharray="4 3" opacity={0.8} /> : null}
      {value !== null && !thread ? <Line {...line(at(value), 0, vertical ? 96 : short - 8)} stroke={ink.needle} strokeWidth={2} strokeLinecap="round" /> : null}
      {value !== null && thread ? <Line {...line(at(value), 42, 63)} stroke={ink.needle} strokeWidth={2} strokeLinecap="round" /> : null}
    </Drawing>
  );
}
