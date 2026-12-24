// The prism lab on the phone (the website's web/src/labs/PrismBench.tsx,
// drawn with react-native-svg): the equilateral prism worked with pins, or
// the semicircular block lit by a ray box (SemicircleBench.tsx). The prism
// is worked as the glass block is (RefractionBench.tsx): the incident ray
// and P₁, P₂ are set out for the angle chosen; the learner sights through
// face AC, slides P₃ and then P₄ up or down their lines until each hides
// the images, lifts the prism, and reads the angle of emergence at E and
// the angle of deviation at X off a magnified protractor. The rays are
// drawn through the pins where the learner left them. The rules are
// prism.ts, the server's own sums.
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { Circle, G, Line, Path, Polygon, Rect, Text as SvgText } from "react-native-svg";

import { plainMath } from "@/features/shared/plainMath";
import { Button } from "@/components/ui";
import { makeStyles } from "@/lib/theme";
import { paint } from "./apparatus";
import { Choices, ReadingEntry, UnitBox } from "./entry";
import { pointed } from "./guide";
import { BenchNote, Drawing, useKit, Label } from "./kit";
import { Pointed } from "./Pointed";
import { board, drawn, incidentPins, inLine, pinsFromO, places, prismShape, rowsOf, tracks, view, type Point, type PrismLab, type Sighting, type TriangleLab } from "./prism";
import { readNumber } from "./read";
import { ScaleLens } from "./ScaleLens";
import { SemicircleBench } from "./SemicircleBench";
import { Slide } from "./Slide";
import type { Bench, BenchProps } from "./types";
import { useBenchEvent } from "./useBenchEvent";

export const PrismBench: Bench<"prism"> = (props) => {
  const { lab } = props;
  if (lab.shape === "semicircle" && lab.semicircle) return <SemicircleBench {...props} block={lab.semicircle} />;
  if (lab.shape === "triangle" && lab.triangle) return <TriangleBench {...props} tri={lab.triangle} />;
  return null;
};

// The drawing board: 20 px to the centimetre, as the glass block's.
const px = 20;
// What the eye sees: 100 px to the degree, so a pin a hair out of line shows it.
const sight = { w: 320, h: 104, per: 100 };
const part = { ...paint.boardPart, fontSize: 15 };
const deviationArc = { fill: "none", stroke: "#9a3412", strokeWidth: 1.4 };

function TriangleBench({ practical, lab, tri, table, onRecord, focus, onEvent }: BenchProps<PrismLab> & { tri: TriangleLab }) {
  const kit = useKit();
  const st = useSt();
  const rows = useMemo(() => rowsOf(practical, lab), [practical, lab]);
  const [at, setAt] = useState(0);
  // The sheet is cut to the angle in hand: as tall as its own emergent ray needs.
  const incidences = useMemo(() => [rows[at]?.degrees ?? 0], [rows, at]);
  const n = lab.refractive_index;
  const track = tracks(n, tri, incidences);
  // A fresh sheet for a row: both far pins stuck in halfway up the paper.
  const freshFor = (k: number): Sighting => {
    const half = Math.round(tracks(n, tri, [rows[k]?.degrees ?? 0]).steps / 2);
    return { p3: half, p4: half };
  };
  const fresh = freshFor(at);
  const [s, setS] = useState<Sighting>(fresh);
  const [lifted, setLifted] = useState(false);
  const [typed, setTyped] = useState({ e: "", d: "" });
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");

  const row = rows[at];
  const i = row?.degrees ?? 0;
  // The guide is told when a pin comes into line with the images, as seen through face AC.
  const lined = row ? view(n, tri, incidences, i, s) : null;
  useBenchEvent(onEvent, lined && inLine(lined.p3) ? `p3 at ${at}` : null, "p3");
  useBenchEvent(onEvent, lined && inLine(lined.p3) && inLine(lined.p4) ? `p4 at ${at}` : null, "p4");
  if (!row) return null;

  const { w, h } = board(n, tri, incidences);
  const W = w * px;
  const H = h * px;
  const { A, B, C, O } = prismShape(tri);
  const pins = incidentPins(tri, i);
  const here = places(n, tri, incidences, s);
  const seen = view(n, tri, incidences, i, s);
  const lines = drawn(n, tri, incidences, i, s);
  const name = `i = ${plainMath(row.shown)}°`;
  const recorded = (r: number) => (table[r]?.[tri.deviation_column] ?? "").trim() || (table[r]?.[tri.emergence_column] ?? "").trim();
  const move = (change: Partial<Sighting>) => { setS((prev) => ({ ...prev, ...change })); setLifted(false); setSaid(""); };
  const choose = (to: number) => { setAt(to); setS(freshFor(to)); setLifted(false); setTyped({ e: "", d: "" }); setSaid(""); setProblem(""); onEvent?.("angle"); };

  const record = () => {
    const e = typed.e.trim() === "" ? undefined : readNumber(typed.e);
    const d = typed.d.trim() === "" ? undefined : readNumber(typed.d);
    if (e === null || d === null || (e !== undefined && (e < 0 || e >= 90)) || (d !== undefined && (d < 0 || d >= 90))) {
      setProblem("Type each angle in degrees as a number, for example 47.5.");
      return;
    }
    if (e === undefined && d === undefined) return;
    if (e !== undefined) onRecord(row.row, tri.emergence_column, typed.e.trim());
    if (d !== undefined) onRecord(row.row, tri.deviation_column, typed.d.trim());
    setSaid(`Recorded for ${name}: ${[e !== undefined ? `e = ${typed.e.trim()}°` : "", d !== undefined ? `D = ${typed.d.trim()}°` : ""].filter(Boolean).join(", ")}.`);
    setProblem("");
    setTyped({ e: "", d: "" });
    onEvent?.("record");
    if (rows.every((r) => r === row || recorded(r.row) !== "")) onEvent?.("complete");
  };

  // The view through face AC in words, no closer than the picture shows.
  const side = (a: number) => (inLine(a) ? "in line with" : a < 0 ? "to the left of" : "to the right of");
  const words = `P₃ is ${side(seen.p3)} the images of P₁ and P₂. P₄ is ${side(seen.p4)} them.`;
  const sx = (a: number) => sight.w / 2 + a * sight.per;
  const inView = (a: number) => Math.abs(a) * sight.per < sight.w / 2 - 6;
  const sightPins = [
    { id: "p3", label: "P₃", a: seen.p3, y1: 40, y2: 80, wide: 5 },
    { id: "p4", label: "P₄", a: seen.p4, y1: 56, y2: 98, wide: 7 },
  ];

  const c = (v: number) => v * px;
  const xy = (p: Point) => ({ x: c(p.x), y: c(p.y) });
  const seg = (p: Point, q: Point) => ({ x1: c(p.x), y1: c(p.y), x2: c(q.x), y2: c(q.y) });
  const toward = (p: Point, a: number, k: number): Point => ({ x: p.x + k * Math.cos((a * Math.PI) / 180), y: p.y + k * Math.sin((a * Math.PI) / 180) });
  // The incident ray comes up at (30° − i) below the horizontal; the normal to AB at O
  // points 30° below it into the glass, and the normal to AC at E 30° above it out of the glass.
  const inAngle = 30 - i;
  const from = toward(O, inAngle, -(pinsFromO.p1 + 1.2));
  const head = toward(O, inAngle, -4.5);
  const emergentAngle = lines.e - 30;
  const beyondP4 = toward(here.p4, emergentAngle, 0.8);
  const crossing = lines.X;
  const parallel = "The rays are parallel. Adjust P₃ and P₄ until they hide the pin images.";
  const arc = (centre: Point, a1: number, a2: number, r: number) => {
    const p = xy(toward(centre, a1, r));
    const q = xy(toward(centre, a2, r));
    return `M ${p.x} ${p.y} A ${c(r)} ${c(r)} 0 0 ${a2 > a1 ? 1 : 0} ${q.x} ${q.y}`;
  };
  const described = `A drawing board seen from above. An equilateral glass prism ABC ${lifted ? "has been lifted off its outline" : "stands on its outline"}, apex A at the top. ` +
    `An incident ray meets face AB at O at ${row.shown}° to the normal, with pins P1 and P2 on it. Pins P3 and P4 are beyond face AC. ` +
    (lifted && !crossing ? parallel : lifted ? "The emergent ray is drawn through P4 and P3 to E on AC, and produced back to meet the incident ray produced at X." : "");
  const poly = [A, B, C].map((p) => `${c(p.x)},${c(p.y)}`).join(" ");

  return (
    <View style={kit.bench}>
      <View style={kit.stage}>
        <Drawing w={W} h={H} label={described} testID="prism-board">
          <Rect x={6} y={6} width={W - 12} height={H - 12} rx={4} {...paint.boardPaper} />
          <Polygon points={poly} {...(lifted ? paint.outline : paint.block)} />
          {([["A", A, 0, -8, "middle"], ["B", B, -16, 14, "start"], ["C", C, 6, 16, "start"]] as const).map(([t, p, dx, dy, anchor]) => (
            <SvgText key={t} x={c(p.x) + dx} y={c(p.y) + dy} textAnchor={anchor} {...part}>{t}</SvgText>
          ))}
          <Line {...seg(toward(O, 210, 3.6), toward(O, 30, lifted ? 2.2 : 1.2))} {...paint.normal} />
          <Line {...seg(from, O)} {...paint.ray} />
          <Path d={`M ${c(head.x)} ${c(head.y)} l -9 -4 l 0 8 Z`} transform={`rotate(${inAngle} ${c(head.x)} ${c(head.y)})`} {...paint.rayHead} />
          <Path d={arc(O, 210 - i, 210, 2.2)} {...paint.arc} />
          <SvgText {...xy(toward(O, 210 - i / 2, 2.9))} textAnchor="middle" {...part}>i</SvgText>
          <Circle cx={c(O.x)} cy={c(O.y)} r={2.6} {...paint.node} />
          <SvgText x={c(O.x) + 4} y={c(O.y) + 18} {...part}>O</SvgText>
          {[track.x3, track.x4].map((x) => (
            <Line key={x} x1={c(x)} x2={c(x)} y1={c(track.top)} y2={c(track.bottom)} {...paint.rest} />
          ))}
          {lifted ? (
            <G>
              <Line {...seg(O, lines.E)} {...paint.ray} />
              <Line {...seg(lines.E, beyondP4)} {...paint.ray} />
              <Line {...seg(toward(lines.E, 150, 1.4), toward(lines.E, -30, 3.4))} {...paint.normal} />
              <Path d={arc(lines.E, -30, emergentAngle, 1.8)} {...paint.arc} />
              <SvgText {...xy(toward(lines.E, (emergentAngle - 30) / 2, 2.5))} textAnchor="middle" {...part}>e</SvgText>
              <Circle cx={c(lines.E.x)} cy={c(lines.E.y)} r={2.6} {...paint.node} />
              <SvgText x={c(lines.E.x) - 6} y={c(lines.E.y) + 18} textAnchor="end" {...part}>E</SvgText>
              {crossing && (
                <>
                  <Line {...seg(O, toward(crossing, inAngle, 4.5))} {...paint.rayProduced} />
                  <Line {...seg(lines.E, crossing)} {...paint.rayProduced} />
                  <Path d={arc(crossing, inAngle, emergentAngle, 2.6)} {...deviationArc} />
                  <SvgText {...xy(toward(crossing, (inAngle + emergentAngle) / 2, 3.3))} textAnchor="middle" {...part}>D</SvgText>
                  <Circle cx={c(crossing.x)} cy={c(crossing.y)} r={2.6} {...paint.node} />
                  <SvgText x={c(crossing.x) - 4} y={c(crossing.y) - 8} textAnchor="end" {...part}>X</SvgText>
                </>
              )}
            </G>
          ) : null}
          {([["P₁", pins.p1], ["P₂", pins.p2], ["P₃", here.p3], ["P₄", here.p4]] as const).map(([t, p]) => (
            <G key={t}>
              <Circle cx={c(p.x)} cy={c(p.y)} r={5.5} {...paint.pin} />
              <Circle cx={c(p.x)} cy={c(p.y)} r={1.6} {...paint.pinPrick} />
              <SvgText x={c(p.x) + (t === "P₄" ? -10 : 8)} y={c(p.y) + (t === "P₁" || t === "P₂" ? 20 : -7)} textAnchor={t === "P₄" ? "end" : "start"} {...part}>{t}</SvgText>
            </G>
          ))}
        </Drawing>
      </View>

      <View style={kit.stage}>
        <Drawing w={sight.w} h={sight.h} label={`What your eye sees, looking through face AC. ${words}`} testID="sight">
          <Rect x={0} y={0} width={sight.w} height={sight.h} {...paint.sightGlass} />
          <Line x1={sx(0)} x2={sx(0)} y1={12} y2={64} {...paint.sightImage} />
          <SvgText x={sx(0) + 6} y={22} {...paint.sightName}>P₁, P₂</SvgText>
          {sightPins.map((p) => (inView(p.a) ? (
            <G key={p.id}>
              <Line x1={sx(p.a)} x2={sx(p.a)} y1={p.y1} y2={p.y2} {...paint.sightPin} strokeWidth={p.wide} />
              <SvgText x={sx(p.a) + (p.a < 0 ? -6 : 6)} y={p.y2 - 4} textAnchor={p.a < 0 ? "end" : "start"} {...paint.sightName}>{p.label}</SvgText>
            </G>
          ) : (
            <SvgText key={p.id} x={p.a < 0 ? 8 : sight.w - 8} y={p.y2 - 8} textAnchor={p.a < 0 ? "start" : "end"} {...paint.sightOff}>
              {p.a < 0 ? `‹ ${p.label}` : `${p.label} ›`}
            </SvgText>
          )))}
        </Drawing>
      </View>
      <BenchNote text="What your eye sees through face AC, held where the image of P₂ hides the image of P₁." />
      <Text style={st.seen} testID="sight-seen">{words}</Text>

      <Choices label="Angle of incidence" value={at} pointed={pointed(focus, "angle")} onChange={choose}
        options={rows.map((r, k) => ({ value: k, label: `${plainMath(r.shown)}°`, done: recorded(r.row) !== "" }))} />

      <Slide id="lab-prism-p3" pointed={pointed(focus, "p3")} label="1. Pin P₃" value={s.p3} max={track.steps} leap={25} onChange={(p3) => move({ p3 })}
        less="P₃: a little down the page" more="P₃: a little up the page" says={`P₃ is ${side(seen.p3)} the images of P₁ and P₂`}
        note="Slide it until it hides the images of P₁ and P₂." />
      <Slide id="lab-prism-p4" pointed={pointed(focus, "p4")} label="2. Pin P₄" value={s.p4} max={track.steps} leap={25} onChange={(p4) => move({ p4 })}
        less="P₄: a little down the page" more="P₄: a little up the page" says={`P₄ is ${side(seen.p4)} the images of P₁ and P₂`}
        note="Slide it until it hides P₃ and the images." />

      <Pointed on={pointed(focus, "draw", "reading")}>
        <View style={{ gap: 10 }}>
          <Label>3. Draw and measure</Label>
          <View style={kit.row}>
            <Button kind={lifted ? "outline" : "primary"} icon={lifted ? "eye" : "pencil"} label={lifted ? "Put the prism back" : "Lift the prism and draw the rays"}
              onPress={() => { setLifted(!lifted); setSaid(""); if (!lifted) onEvent?.("lifted"); }} testID="prism-lift" />
            <Button icon="reset" label="Fresh sheet of paper" onPress={() => choose(at)} />
          </View>
          {lifted ? (
            <>
              <View style={kit.stage}>
                <ScaleLens name="The protractor at E" what="The emergent ray" unit="°" testid="protractor-e" value={lines.e} centre={Math.min(lines.e, 78)} division={1} span={24} />
              </View>
              <BenchNote text="Protractor centred on E, zero along the normal to AC. One small division is 1°." />
              {crossing ? (
                <>
                  <View style={kit.stage}>
                    <ScaleLens name="The protractor at X" what="The emergent ray produced back" unit="°" testid="protractor-x" value={lines.D} division={1} span={24} />
                  </View>
                  <BenchNote text="Protractor centred on X, zero along the incident ray produced. One small division is 1°." />
                </>
              ) : <BenchNote text={parallel} />}
              <ReadingEntry label={`Your angles at ${plainMath(row.shown)}°`} value="" onChange={() => {}} unit="" onRecord={record} problem={problem}
                disabled={typed.e.trim() === "" && typed.d.trim() === ""}>
                <View style={st.pair}>
                  <Text style={st.symbol}>e</Text>
                  <UnitBox value={typed.e} onChange={(v) => { setTyped((t) => ({ ...t, e: v })); setProblem(""); }} unit="°" invalid={!!problem} label={`e for ${name}`} testID="prism-e" />
                  <Text style={st.symbol}>D</Text>
                  <UnitBox value={typed.d} onChange={(v) => { setTyped((t) => ({ ...t, d: v })); setProblem(""); }} unit="°" invalid={!!problem} onSubmit={record} label={`D for ${name}`} testID="prism-d" />
                </View>
              </ReadingEntry>
            </>
          ) : (
            <BenchNote text="When P₃ and P₄ both hide the images, lift the prism: the rays are drawn through your pins as you placed them." />
          )}
        </View>
      </Pointed>
      {said ? <Text style={st.said} accessibilityLiveRegion="polite">{said}</Text> : null}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  seen: { color: colors.text, fontSize: 15, fontWeight: "600", lineHeight: 21 },
  said: { color: colors.okFg, fontSize: 15, fontWeight: "600", lineHeight: 21 },
  pair: { flexDirection: "row", alignItems: "center", gap: 8, flexBasis: "100%" },
  symbol: { color: colors.text, fontSize: 16, fontStyle: "italic", fontWeight: "700" },
}));
