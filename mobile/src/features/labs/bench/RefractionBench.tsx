// Refraction through a rectangular glass block by the pin method, on the
// phone (the website's web/src/labs/RefractionBench.tsx, drawn with
// react-native-svg). The incident ray and its two pins are set out for the
// angle chosen. The learner sights through the block, the eye held where
// the image of P₂ hides the image of P₁: P₃ is slid until it hides the two
// images, and P₄ until it hides P₃ as well. With the block lifted, the rays
// are drawn through the learner's own pins, and the angle of refraction and
// the lateral displacement are read off a protractor and a rule. The rules
// are refraction.ts, the server's own sums.
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { plainMath } from "@/features/shared/plainMath";
import { Button } from "@/components/ui";
import { makeStyles } from "@/lib/theme";
import { paint } from "./apparatus";
import { Choices, ReadingEntry, UnitBox } from "./entry";
import { pointed } from "./guide";
import { BenchNote, Drawing, useKit, Label } from "./kit";
import { Pointed } from "./Pointed";
import { readNumber } from "./read";
import { anglesOf, beyond, block, board, drawn, farFace, incidentPins, O, places, stepsAlong, view, type Sighting } from "./refraction";
import { ScaleLens } from "./ScaleLens";
import { Slide } from "./Slide";
import type { Bench } from "./types";
import { useBenchEvent } from "./useBenchEvent";

// The drawing board: 20 px to the centimetre.
const px = 20;
// What the eye sees: 100 px to the degree, so a pin a hair out of line shows it.
const sight = { w: 320, h: 104, per: 100 };
// A fresh sheet: both far pins stuck in straight below O.
const start: Sighting = { p3: 125, p4: 125 };

export const RefractionBench: Bench<"refraction"> = ({ practical, lab, table, onRecord, focus, onEvent }) => {
  const kit = useKit();
  const st = useSt();
  const angles = useMemo(() => anglesOf(practical, lab), [practical, lab]);
  const [at, setAt] = useState(0);
  const [s, setS] = useState<Sighting>(start);
  const [lifted, setLifted] = useState(false);
  const [typed, setTyped] = useState({ r: "", d: "" });
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");

  const angle = angles[at];
  // The guide is told when a pin comes into line with the images, as seen through the block.
  const lined = angle ? view(lab, angle.degrees, s) : null;
  const inLine = (a: number) => Math.abs(a) * sight.per < 2.5;
  useBenchEvent(onEvent, lined && inLine(lined.p3) ? `p3 at ${at}` : null, "p3");
  useBenchEvent(onEvent, lined && inLine(lined.p3) && inLine(lined.p4) ? `p4 at ${at}` : null, "p4");
  if (!angle) return null;
  const i = angle.degrees;
  const far = farFace(lab);
  const { w, h } = board(lab);
  const W = w * px;
  // A strip above the board's own top, so P₁ and its name are never cut by
  // the frame at the small angles, where P₁ stands nearest the top edge.
  const room = 22;
  const H = h * px + room;
  const pins = incidentPins(i);
  const here = places(lab, s);
  const seen = view(lab, i, s);
  const lines = drawn(lab, i, s);
  const name = `i = ${plainMath(angle.shown)}°`;
  const recorded = (row: number) => (table[row]?.[lab.refraction_column] ?? "").trim();
  const move = (change: Partial<Sighting>) => { setS((prev) => ({ ...prev, ...change })); setLifted(false); setSaid(""); };
  const choose = (to: number) => { setAt(to); setS(start); setLifted(false); setTyped({ r: "", d: "" }); setSaid(""); setProblem(""); onEvent?.("angle"); };

  const record = () => {
    const r = typed.r.trim() === "" ? undefined : readNumber(typed.r);
    const d = typed.d.trim() === "" ? undefined : readNumber(typed.d);
    if (r === null || d === null || (r !== undefined && (r < 0 || r >= 90)) || (d !== undefined && d < 0)) {
      setProblem("Type the angle in degrees and the displacement in centimetres as numbers, for example 25.5 and 1.7.");
      return;
    }
    if (r === undefined && d === undefined) return;
    if (r !== undefined) onRecord(angle.row, lab.refraction_column, typed.r.trim());
    if (d !== undefined) onRecord(angle.row, lab.displacement_column, typed.d.trim());
    setSaid(`Recorded for ${name}: ${[r !== undefined ? `r = ${typed.r.trim()}°` : "", d !== undefined ? `d = ${typed.d.trim()} cm` : ""].filter(Boolean).join(", ")}.`);
    setProblem("");
    setTyped({ r: "", d: "" });
    onEvent?.("record");
    if (r !== undefined && angles.every((a) => a === angle || recorded(a.row) !== "")) onEvent?.("complete");
  };

  // The view through the block in words, no closer than the picture shows:
  // in line within 0.025°, about what an eye can tell, and wider than half
  // the angle one step of a pin moves through, so a careful learner can reach it.
  const side = (a: number) => (Math.abs(a) * sight.per < 2.5 ? "in line with" : a < 0 ? "to the left of" : "to the right of");
  const words = `P₃ is ${side(seen.p3)} the images of P₁ and P₂. P₄ is ${side(seen.p4)} them.`;
  const sx = (a: number) => sight.w / 2 + a * sight.per;
  const inView = (a: number) => Math.abs(a) * sight.per < sight.w / 2 - 6;
  const sightPins = [
    { id: "p3", label: "P₃", a: seen.p3, y1: 40, y2: 80, wide: 5 },
    { id: "p4", label: "P₄", a: seen.p4, y1: 56, y2: 98, wide: 7 },
  ];

  const c = (v: number) => v * px;
  const rad = (i * Math.PI) / 180;
  // The incident ray, drawn from beyond P₁ to O, and produced beyond O when the block is lifted.
  const along = (t: number) => ({ x: O.x + t * Math.sin(rad), y: O.y + t * Math.cos(rad) });
  const from = along(-7.5);
  const produced = along((far + beyond.p4 + 1 - O.y) / Math.cos(rad));
  const beyondP4 = { x: here.p4.x + (here.p4.x - here.p3.x) * 0.6, y: here.p4.y + (here.p4.y - here.p3.y) * 0.6 };
  const described = `A drawing board seen from above. A rectangular glass block ${lifted ? "has been lifted off its outline" : "lies on its outline"}. ` +
    `An incident ray meets it at O at ${angle.shown}° to the normal, with pins P1 and P2 on it. Pins P3 and P4 are on the far side. ` +
    (lifted ? "The emergent ray is drawn through P4 and P3 and the refracted ray joins O to where it meets the block." : "");
  const head = along(-4);

  return (
    <View style={kit.bench}>
      <View style={kit.stage}>
        <Drawing w={W} h={H} label={described}>
          <G transform={`translate(0 ${room})`}>
          <Rect x={6} y={6 - room} width={W - 12} height={H - 12} rx={4} {...paint.boardPaper} />
          {/* The block on its outline ABCD. */}
          <Rect x={c(block.left)} y={c(block.top)} width={c(block.right - block.left)} height={c(lab.thickness_cm)} {...(lifted ? paint.outline : paint.block)} />
          {([["A", block.left, block.top, -16, -6], ["B", block.right, block.top, 6, -6], ["C", block.right, far, 6, 20], ["D", block.left, far, -16, 20]] as const).map(([t, x, y, dx, dy]) => (
            <SvgText key={t} x={c(x) + dx} y={c(y) + dy} {...paint.boardPart}>{t}</SvgText>
          ))}
          {/* The normal at O, and the incident ray with its arrow. */}
          <Line x1={c(O.x)} x2={c(O.x)} y1={c(O.y - 4.6)} y2={c(lifted ? far + 1 : O.y + 1.2)} {...paint.normal} />
          <SvgText x={c(O.x) + 6} y={c(O.y - 4.1)} {...paint.boardPart}>N</SvgText>
          <Line x1={c(from.x)} y1={c(from.y)} x2={c(O.x)} y2={c(O.y)} {...paint.ray} />
          <Path d={`M ${c(head.x)} ${c(head.y)} l -4 -9 l 9 3 Z`} transform={`rotate(${-i + 22} ${c(head.x)} ${c(head.y)})`} {...paint.rayHead} />
          <Path d={`M ${c(O.x)} ${c(O.y - 2.2)} A ${c(2.2)} ${c(2.2)} 0 0 0 ${c(along(-2.2).x)} ${c(along(-2.2).y)}`} {...paint.arc} />
          <SvgText x={c(O.x - 1.9 * Math.sin(rad / 2)) - 4} y={c(O.y - 3)} textAnchor="middle" {...paint.boardPart}>i</SvgText>
          <Circle cx={c(O.x)} cy={c(O.y)} r={2.6} {...paint.node} />
          <SvgText x={c(O.x) + 7} y={c(O.y) + 19} {...paint.boardPart}>O</SvgText>
          {/* The lines P₃, P₄ and the eye move along. */}
          {[beyond.p3, beyond.p4].map((b) => (
            <Line key={b} x1={c(block.left)} x2={W - 16} y1={c(far + b)} y2={c(far + b)} {...paint.rest} />
          ))}
          {lifted ? (
            <G>
              <Line x1={c(O.x)} y1={c(O.y)} x2={c(produced.x)} y2={c(produced.y)} {...paint.rayProduced} />
              <Line x1={c(O.x)} y1={c(O.y)} x2={c(lines.E.x)} y2={c(lines.E.y)} {...paint.ray} />
              <Line x1={c(lines.E.x)} y1={c(lines.E.y)} x2={c(beyondP4.x)} y2={c(beyondP4.y)} {...paint.ray} />
              <Circle cx={c(lines.E.x)} cy={c(lines.E.y)} r={2.6} {...paint.node} />
              <SvgText x={c(lines.E.x) - 18} y={c(lines.E.y) + 19} {...paint.boardPart}>E</SvgText>
              <SvgText x={c(O.x) + 8} y={c(O.y) + 48} {...paint.boardPart}>r</SvgText>
            </G>
          ) : null}
          {/* The four pins. */}
          {([["P₁", pins.p1], ["P₂", pins.p2], ["P₃", here.p3], ["P₄", here.p4]] as const).map(([t, p]) => (
            <G key={t}>
              <Circle cx={c(p.x)} cy={c(p.y)} r={5.5} {...paint.pin} />
              <Circle cx={c(p.x)} cy={c(p.y)} r={1.6} {...paint.pinPrick} />
              <SvgText x={c(p.x) + 10} y={c(p.y) - 7} {...paint.boardPart}>{t}</SvgText>
            </G>
          ))}
          </G>
        </Drawing>
      </View>

      <View style={kit.stage}>
        <Drawing w={sight.w} h={sight.h} label={`What your eye sees, looking through the block. ${words}`} testID="sight">
          <Rect x={0} y={0} width={sight.w} height={sight.h} {...paint.sightGlass} />
          {/* The image of P₂, with the image of P₁ hidden behind it. */}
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
      <BenchNote text="What your eye sees, held where the image of P₂ hides the image of P₁. P₃ and P₄ are on your side of the block." />
      <Text style={st.seen}>{words}</Text>

      <Choices label="Angle of incidence" value={at} pointed={pointed(focus, "angle")} onChange={choose}
        options={angles.map((a, k) => ({ value: k, label: `${plainMath(a.shown)}°`, done: recorded(a.row) !== "" }))} />

      <Slide id="lab-p3" pointed={pointed(focus, "p3")} label="1. Pin P₃" value={s.p3} max={stepsAlong} leap={25} onChange={(p3) => move({ p3 })}
        less="P₃: a little to the left" more="P₃: a little to the right" says={`P₃ is ${side(seen.p3)} the images of P₁ and P₂`}
        note="Slide it until it hides the images of P₁ and P₂." />
      <Slide id="lab-p4" pointed={pointed(focus, "p4")} label="2. Pin P₄" value={s.p4} max={stepsAlong} leap={25} onChange={(p4) => move({ p4 })}
        less="P₄: a little to the left" more="P₄: a little to the right" says={`P₄ is ${side(seen.p4)} the images of P₁ and P₂`}
        note="Slide it until it hides P₃ and the images." />

      <Pointed on={pointed(focus, "draw", "reading")}>
        <View style={{ gap: 10 }}>
          <Label>3. Draw and measure</Label>
          <View style={kit.row}>
            <Button kind={lifted ? "outline" : "primary"} icon={lifted ? "eye" : "pencil"} label={lifted ? "Put the block back" : "Lift the block and draw the rays"}
              onPress={() => { setLifted(!lifted); setSaid(""); if (!lifted) onEvent?.("lifted"); }} testID="refraction-lift" />
            <Button icon="reset" label="Fresh sheet of paper" onPress={() => choose(at)} />
          </View>
          {lifted ? (
            <>
              <View style={kit.stage}>
                <ScaleLens name="The protractor at the refracted ray" what="The refracted ray OE" unit="°" testid="protractor" value={lines.refraction} division={1} span={24} />
              </View>
              <BenchNote text="Protractor centred on O, zero along the normal: where OE crosses its scale. One small division is 1°." />
              <View style={kit.stage}>
                <ScaleLens name="The rule across the two rays" what="The emergent ray" unit="cm" testid="displacement" value={lines.displacement} division={0.1} span={4} />
              </View>
              <BenchNote text="Rule at right angles to the rays, zero on the incident ray produced: where the emergent ray crosses it. One small division is 0.1 cm." />
              <ReadingEntry label={`Your readings at ${plainMath(angle.shown)}°`} value="" onChange={() => {}} unit="" onRecord={record} problem={problem}
                disabled={typed.r.trim() === "" && typed.d.trim() === ""}>
                <View style={st.pair}>
                  <Text style={st.symbol}>r</Text>
                  <UnitBox value={typed.r} onChange={(v) => { setTyped((t) => ({ ...t, r: v })); setProblem(""); }} unit="°" invalid={!!problem} label={`r for ${name}`} testID="refraction-r" />
                  <Text style={st.symbol}>d</Text>
                  <UnitBox value={typed.d} onChange={(v) => { setTyped((t) => ({ ...t, d: v })); setProblem(""); }} unit="cm" invalid={!!problem} onSubmit={record} label={`d for ${name}`} testID="refraction-d" />
                </View>
              </ReadingEntry>
            </>
          ) : (
            <BenchNote text="When P₃ and P₄ both hide the images, lift the block: the rays are drawn through your pins as you placed them." />
          )}
        </View>
      </Pointed>
      {said ? <Text style={st.said} accessibilityLiveRegion="polite">{said}</Text> : null}
    </View>
  );
};

const useSt = makeStyles((colors) => ({
  seen: { color: colors.text, fontSize: 15, fontWeight: "600", lineHeight: 21 },
  said: { color: colors.okFg, fontSize: 15, fontWeight: "600", lineHeight: 21 },
  pair: { flexDirection: "row", alignItems: "center", gap: 8, flexBasis: "100%" },
  symbol: { color: colors.text, fontSize: 16, fontStyle: "italic", fontWeight: "700" },
}));
