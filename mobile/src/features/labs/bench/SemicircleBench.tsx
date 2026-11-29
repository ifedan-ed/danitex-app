// The semicircular block on the phone (the website's
// web/src/labs/SemicircleBench.tsx, drawn with react-native-svg). The ray
// box is laid along a line from a mark on the curved face to O; the
// learner turns it about that mark until its ray meets the flat face
// exactly at O (it then runs along a radius and does not bend at the
// curve). For each angle in the glass the angle in the air is read where
// the ray leaving the flat face crosses a magnified protractor; in the
// critical angle's row the learner turns the ray box until the ray leaving
// the face grazes it and then goes, and reads the angle in the glass. The
// light out and the light reflected back are drawn as bright as Fresnel's
// equations make them. The rules are prism.ts, the server's own sums.
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { Circle, G, Line, Path, Polygon, Rect, Text as SvgText } from "react-native-svg";

import { plainMath } from "@/features/shared/plainMath";
import { makeStyles } from "@/lib/theme";
import { paint } from "./apparatus";
import { Choices, ReadingEntry } from "./entry";
import { pointed } from "./guide";
import { BenchNote, Drawing, useKit } from "./kit";
import { aim, leaving, meets, offAt, rowsOf, thetaAt, trace, turn, type BlockLab, type Point, type PrismLab, type Traced } from "./prism";
import { readNumber } from "./read";
import { ScaleLens } from "./ScaleLens";
import { Slide } from "./Slide";
import type { BenchProps } from "./types";
import { useBenchEvent } from "./useBenchEvent";

// The sheet of paper: 30 px to the centimetre.
const px = 30;
// A ray box's light on white paper, and the box itself: their own colours in both themes.
const light = { stroke: "#f08c00", strokeWidth: 3.5, strokeLinecap: "round" as const };
const rayBox = { fill: "#2f3a45", stroke: "#1d2733", strokeWidth: 1 };
const faceLine = { stroke: "#3a4652", strokeWidth: 1 };
const part = { ...paint.boardPart, fontSize: 17 };

const leavingWords = {
  clear: "A ray leaves the flat face, bent away from the normal.",
  close: "The ray leaving the flat face is close along it, and fainter.",
  graze: "The ray leaving the flat face grazes along it, very faint.",
  none: "No ray leaves the flat face: all the light is reflected back into the glass.",
} as const;
const backWords = (t: Traced) => (t.light.back >= 1 ? "" : t.light.back < 0.15 ? " A weak reflection goes back into the glass." : t.light.back < 0.6
  ? " The reflection back into the glass is brighter." : " The reflection back into the glass is bright.");
const meetWords = { at: "at O", left: "to the left of O", right: "to the right of O" } as const;

export function SemicircleBench({ practical, lab, block, table, onRecord, focus, onEvent }: BenchProps<PrismLab> & { block: BlockLab }) {
  const kit = useKit();
  const st = useSt();
  const rows = useMemo(() => rowsOf(practical, lab), [practical, lab]);
  const n = lab.refractive_index;
  const R = block.radius_cm;
  const [at, setAt] = useState(0);
  const [aimStep, setAimStep] = useState(aim.start);
  const [turnStep, setTurnStep] = useState(turn.start);
  const [typed, setTyped] = useState("");
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");

  const row = rows[at];
  const critical = row?.degrees === null;
  const theta = row ? (row.degrees ?? thetaAt(turnStep)) : 0;
  const t = trace(n, R, theta, offAt(aimStep));
  const out = leaving(t);
  useBenchEvent(onEvent, row && meets(t) === "at" ? "aimed" : null, "aimed");
  useBenchEvent(onEvent, row && critical && out === "graze" ? "graze" : null, "graze");
  useBenchEvent(onEvent, row && critical && out === "none" ? "total" : null, "total");
  if (!row) return null;

  const col = critical ? block.glass_column : block.air_column;
  const recorded = (r: number) => (table[r]?.[rows.find((x) => x.row === r)?.degrees === null ? block.glass_column : block.air_column] ?? "").trim();
  const choose = (to: number) => { setAt(to); setTyped(""); setSaid(""); setProblem(""); onEvent?.("angle"); };
  const record = () => {
    const v = readNumber(typed);
    if (v === null || v < 0 || v > 90) {
      setProblem("Type the angle in degrees as a number, for example 41.5.");
      return;
    }
    onRecord(row.row, col, typed.trim());
    setSaid(critical ? `Recorded C = ${typed.trim()}°.` : `Recorded e = ${typed.trim()}° for θ = ${row.shown}°.`);
    setProblem("");
    setTyped("");
    onEvent?.("record");
    if (!critical && rows.every((r) => r.degrees === null || r === row || recorded(r.row) !== "")) onEvent?.("complete");
  };

  // The paper, in centimetres: O, the middle of the flat face, with the air above it and the curve and ray box below.
  const O = { x: R + 2.6, y: R + 1.4 };
  const W = (2 * R + 5.2) * px;
  const H = (O.y + R + 4.4) * px;
  const b = (p: Point) => ({ x: (O.x + p.x) * px, y: (O.y + p.y) * px });
  const along = (p: Point, d: Point, k: number): Point => ({ x: p.x + k * d.x, y: p.y + k * d.y });
  const seg = (p: Point, q: Point) => { const a = b(p); const z = b(q); return { x1: a.x, y1: a.y, x2: z.x, y2: z.y }; };
  const a = ((theta + offAt(aimStep)) * Math.PI) / 180;
  const u = { x: Math.sin(a), y: -Math.cos(a) };
  const across = { x: Math.cos(a), y: Math.sin(a) };
  const mouth = along(t.Q, u, -0.5);
  const tail = along(t.Q, u, -3.7);
  const box = [along(mouth, across, 0.65), along(mouth, across, -0.65), along(tail, across, -0.65), along(tail, across, 0.65)].map((p) => { const q = b(p); return `${q.x},${q.y}`; }).join(" ");
  const dim = (share: number) => 0.08 + 0.92 * share;
  const words = `The ray meets the flat face ${meetWords[meets(t)]}. ${leavingWords[out]}${backWords(t)}`;
  const lo = b({ x: -R, y: 0 });
  const hi = b({ x: R, y: 0 });
  const o = b({ x: 0, y: 0 });
  const described = `A sheet of paper seen from above. A semicircular glass block lies with its flat face along AB, its middle at O, the curved face below. ` +
    `A ray box below shines a ray through the curved face towards O at ${critical ? "the angle you have turned it to" : `${row.shown}°`} to the normal. ${words}`;

  return (
    <View style={kit.bench}>
      <View style={kit.stage}>
        <Drawing w={W} h={H} label={described} testID="block-board">
          <Rect x={6} y={6} width={W - 12} height={H - 12} rx={4} {...paint.boardPaper} />
          <Path d={`M ${lo.x} ${lo.y} A ${R * px} ${R * px} 0 0 0 ${hi.x} ${hi.y} Z`} {...paint.block} />
          <Line {...seg({ x: -R - 1.6, y: 0 }, { x: R + 1.6, y: 0 })} {...faceLine} />
          <Line {...seg({ x: 0, y: -R - 0.9 }, { x: 0, y: R + 1.0 })} {...paint.normal} />
          {([["A", -R - 1.5, -0.3, "start"], ["B", R + 1.5, -0.3, "end"], ["N", 0.3, -R - 0.5, "start"], ["M", 0.3, R + 0.9, "start"]] as const).map(([l, x, y, anchor]) => (
            <SvgText key={l} x={b({ x, y }).x} y={b({ x, y }).y} textAnchor={anchor} {...part}>{l}</SvgText>
          ))}
          <G>
            <Line {...seg(mouth, t.Q)} {...light} />
            <Line {...seg(t.Q, t.P)} {...light} />
            {t.air ? <Line {...seg(t.P, along(t.P, t.air, R + 1.4))} {...light} opacity={dim(t.light.out)} /> : null}
            <Line {...seg(t.P, t.W)} {...light} opacity={dim(t.light.back)} />
            {t.backOut ? <Line {...seg(t.W, along(t.W, t.backOut, 1.6))} {...light} opacity={dim(t.light.back)} /> : null}
          </G>
          <Polygon points={box} {...rayBox} />
          <Circle cx={b(t.Q).x} cy={b(t.Q).y} r={2.4} {...paint.node} />
          <Circle cx={o.x} cy={o.y} r={3} {...paint.node} />
          <SvgText x={o.x - 8} y={o.y - 8} textAnchor="end" {...part}>O</SvgText>
        </Drawing>
      </View>
      <Text style={st.seen} testID="block-seen">{words}</Text>

      <Choices label="Angle in the glass" value={at} pointed={pointed(focus, "angle")} onChange={choose}
        options={rows.map((r, k) => ({ value: k, label: r.degrees === null ? "C" : `${plainMath(r.shown)}°`, done: recorded(r.row) !== "" }))} />

      <Slide id="lab-block-aim" pointed={pointed(focus, "aim")} label="1. Aim the ray box" value={aimStep} max={aim.steps} onChange={setAimStep}
        less="Ray box: turn a little anticlockwise" more="Ray box: turn a little clockwise" says={`The ray meets the flat face ${meetWords[meets(t)]}`}
        note="Turn it about its mark on the curve until its ray meets the flat face exactly at O." />
      {critical ? (
        <Slide id="lab-block-turn" pointed={pointed(focus, "turn")} label="2. Turn the ray box" value={turnStep} max={turn.steps} leap={10} onChange={setTurnStep}
          less="Ray box: a little to a smaller angle" more="Ray box: a little to a larger angle" says={leavingWords[out]}
          note="Turn it slowly to larger angles until the ray leaving the flat face grazes it." />
      ) : null}

      <View style={kit.stage}>
        <ScaleLens name="The protractor at the curved face" what="The ray in the glass" unit="°" testid="protractor-glass" value={theta} division={1} span={24} />
      </View>
      <BenchNote text="Protractor centred on O, zero along OM: where the ray crosses the curved face. One small division is 1°." />
      <View style={kit.stage}>
        <ScaleLens name="The protractor above the flat face" what="The ray in the air" unit="°" testid="protractor-air" value={t.reading}
          centre={t.reading === null ? 78 : Math.min(t.reading, 78)} division={1} span={24} />
      </View>
      <BenchNote text="Protractor centred on O, zero along ON: where the ray leaving the flat face crosses its edge. One small division is 1°." />

      <ReadingEntry label={critical ? "The critical angle C" : `Angle in the air for θ = ${plainMath(row.shown)}°`} value={typed}
        onChange={(v) => { setTyped(v); setProblem(""); }} unit="°" onRecord={record} problem={problem} pointed={pointed(focus, "reading")} testID="block-reading" />
      {said ? <Text style={st.said} accessibilityLiveRegion="polite">{said}</Text> : null}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  seen: { color: colors.text, fontSize: 15, fontWeight: "600", lineHeight: 21 },
  said: { color: colors.okFg, fontSize: 15, fontWeight: "600", lineHeight: 21 },
}));
