// The unit circle beside a sheet in degrees (web/src/labs/UnitCircle.tsx):
// its radius turned to the angle the learner has set with the x-ruler, and
// the radius's end dropped onto both axes, so cos x is seen as the run along
// the horizontal axis and sin x as the height, changing sign round the
// quadrants. Nothing is numbered, not even the angle: the x-ruler's place is
// the learner's to read off the squares.
import { Circle, Line, Path } from "react-native-svg";

import { palettes } from "@/lib/theme";
import { Drawing, ink } from "./kit";

export function UnitCircle({ degrees }: { degrees: number }) {
  const r = 40;
  const t = (degrees * Math.PI) / 180;
  const px = 50 + r * Math.cos(t);
  const py = 50 - r * Math.sin(t);
  // The arc of the angle, from the positive x-axis round to the radius.
  const arc = 12;
  const turned = ((degrees % 360) + 360) % 360;
  const large = turned > 180 ? 1 : 0;
  const ax = 50 + arc * Math.cos(t);
  const ay = 50 - arc * Math.sin(t);
  const whole = turned === 0 && degrees !== 0;
  return (
    <Drawing w={100} h={100} maxWidth={150} label="Unit circle, its radius at the x-ruler's angle." testID="unit-circle">
      <Line x1={4} x2={96} y1={50} y2={50} stroke={ink.muted} strokeWidth={0.6} />
      <Line x1={50} x2={50} y1={4} y2={96} stroke={ink.muted} strokeWidth={0.6} />
      <Circle cx={50} cy={50} r={r} fill="none" stroke={ink.text} strokeWidth={0.9} />
      {degrees !== 0 ? (whole
        ? <Circle cx={50} cy={50} r={arc} fill="none" stroke={ink.goldInk} strokeWidth={0.9} />
        : <Path d={`M ${50 + arc} 50 A ${arc} ${arc} 0 ${large} 0 ${ax.toFixed(2)} ${ay.toFixed(2)}`} fill="none" stroke={ink.goldInk} strokeWidth={0.9} />) : null}
      <Line x1={50} x2={px} y1={50} y2={50} stroke={ink.needle} strokeWidth={2.4} strokeLinecap="round" testID="circle-cos" />
      <Line x1={px} x2={px} y1={50} y2={py} stroke={palettes.light.info} strokeWidth={2.4} strokeLinecap="round" testID="circle-sin" />
      <Line x1={50} x2={px} y1={50} y2={py} stroke={ink.text} strokeWidth={1.4} strokeLinecap="round" />
      <Circle cx={px} cy={py} r={2.6} fill={ink.text} />
    </Drawing>
  );
}
