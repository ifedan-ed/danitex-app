// The concave mirror by no parallax on the phone (the website's
// web/src/labs/MirrorBench.tsx, drawn with react-native-svg): choose the
// object distance, look into the mirror along the axis and move the head
// from side to side, slide the search pin I until its tip stays on the tip
// of the inverted image however the head moves, find both ends of that
// stretch and set I in the middle, then read the rule at the pole and at I
// in the magnified views (v is the difference). The rule's value is never
// said; the parting is judged by eye. The rules are mirror.ts, the
// server's own sums.
import { useId, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import { Circle, ClipPath, Defs, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { makeStyles } from "@/lib/theme";
import { paint } from "./apparatus";
import { Choices, ReadingEntry } from "./entry";
import { pointed } from "./guide";
import { BenchNote, Drawing, ink, useKit } from "./kit";
import {
  distancesOf, headMaxCm, headStepCm, headWords, movePin, objectMark, pinAt, pinLimits, rimMark, says, sideOf, stepFor, swayCm, view,
  type Pin, type Side,
} from "./mirror";
import { Pointed } from "./Pointed";
import { readNumber } from "./read";
import { among, ticksBetween } from "./scale";
import { ScaleLens } from "./ScaleLens";
import { Slide } from "./Slide";
import type { Bench, Lab } from "./types";
import { useBenchEvent } from "./useBenchEvent";

type MirrorLab = NonNullable<Lab["concave_mirror"]>;

// The bench from the side (the website's measurements).
const W = 680;
const H = 212;
const rail = { x: 20, y: 132, w: 640 };
const axisCm = 10;
// What the eye sees about the tips: 6000 to the radian (the website's).
const sight = { w: 320, h: 150, per: 6000 };
const headSteps = Math.round(headMaxCm / headStepCm);
// What the eye sees keeps its own colours (mirror.css): a bright mirror
// in a dim room, steel pins, the dimmer image of a pin.
const seenInk = { room: "#2b2f35", disc: "#cfd7de", edge: "#7d8791", image: "#5a626b", steel: "#30353b", steelEdge: "#aeb6be",
  name: "#14181d", halo: "#eef1f4", face: "#9fb6c8", pin: "#8a929b", cork: "#c8a27a", corkEdge: "#8a6a45", glass: "#b9c9d6" };

export const MirrorBench: Bench<"concave_mirror"> = ({ practical, lab, table, onRecord, focus, onEvent }) => {
  const kit = useKit();
  const st = useSt();
  const distances = useMemo(() => distancesOf(practical, lab), [practical, lab]);
  const [at, setAt] = useState(0);
  const d = distances[at];
  const u = d?.u ?? 0;
  const [lo, hi] = pinLimits(lab);
  const [mark, setMark] = useState(() => movePin(lab, u, lab.pole_cm + 8, lab.pole_cm + 8));
  const [head, setHead] = useState(0);
  const [swung, setSwung] = useState({ left: false, right: false });
  const [typed, setTyped] = useState("");
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");
  // The side of the no-parallax range I came in from, while it is in it.
  const entered = useRef<Side | null>(null);
  const clip = `mirrordisc${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  const h = head * headStepCm;
  const look = view(lab, u, mark, h);
  const inSight = d !== undefined && look.image.inSight;
  const side = sideOf(lab, u, mark);
  useBenchEvent(onEvent, swung.left && swung.right ? `sway at ${at}` : null, "sway");
  useBenchEvent(onEvent, d && !inSight ? `lost at ${at}` : null, "lost");
  useBenchEvent(onEvent, inSight && look.pin.x !== 0 ? `apart at ${at}` : null, "apart");
  useBenchEvent(onEvent, inSight && Math.abs(h) >= swayCm - 1e-9 && side === "in" ? `together at ${at}` : null, "together");

  if (!d) return null;
  const recorded = (row: number) => (table[row]?.[lab.v_column] ?? "").trim();
  const place = (i: number) => {
    setAt(i);
    setMark((m) => movePin(lab, distances[i]?.u ?? u, m, m));
    setSwung({ left: false, right: false });
    entered.current = null;
    setSaid("");
    setProblem("");
    onEvent?.("place");
  };
  const slide = (to: number) => {
    const next = movePin(lab, u, mark, pinAt(to));
    const now = sideOf(lab, u, next);
    if (side !== "in" && now === "in") entered.current = side;
    if (side === "in" && now !== "in") {
      if (entered.current && entered.current !== now) onEvent?.("past");
      entered.current = null;
    }
    setMark(next);
    setSaid("");
  };
  const sway = (step: number) => {
    const to = step - headSteps;
    const cm = to * headStepCm;
    if (view(lab, u, mark, cm).image.inSight && Math.abs(cm) >= swayCm - 1e-9) {
      setSwung((s) => (cm < 0 ? { ...s, left: true } : { ...s, right: true }));
    }
    setHead(to);
  };
  const record = () => {
    const v = readNumber(typed);
    if (v === null || v <= 0) {
      setProblem("Type the image distance as a number of centimetres, for example 37.4.");
      return;
    }
    onRecord(d.row, lab.v_column, typed.trim());
    setSaid(`Recorded ${typed.trim()} cm for u = ${d.u.toFixed(1)} cm.`);
    onEvent?.("record");
    if (distances.every((x) => x === d || recorded(x.row) !== "")) onEvent?.("complete");
    setProblem("");
    setTyped("");
  };

  const px = rail.w / lab.bench_cm;
  const x = (cm: number) => rail.x + cm * px;
  const axisY = rail.y - axisCm * px;
  const tens = Math.floor(lab.bench_cm / 10);
  const o = objectMark(lab, u);
  const rim = rimMark(lab);
  const half = (lab.aperture_cm / 2) * px;
  const xp = x(lab.pole_cm);
  const words = says(lab, u, mark, h);
  const described = `An optical bench with a rule along it: a concave mirror in its holder at the ${lab.pole_cm} cm end, facing along the bench; the object pin O ${d.u.toFixed(1)} cm in front of its pole; the search pin I; and your eye at the far end, looking into the mirror along the axis.`;

  const stand = (at: number, name: string, label: { x: number; y: number; anchor: "middle" | "start" }) => (
    <G>
      <Rect x={x(at) - px} y={rail.y - 5} width={2 * px} height={5} rx={1} {...paint.metalDark} />
      <Rect x={x(at) - 1.2} y={axisY + 34} width={2.4} height={rail.y - 5 - axisY - 34} {...paint.metal} />
      <Rect x={x(at) - 4} y={axisY + 26} width={8} height={8} rx={1.5} fill={seenInk.cork} stroke={seenInk.corkEdge} strokeWidth={0.8} />
      <Line x1={x(at)} x2={x(at)} y1={axisY + 26} y2={axisY} stroke={seenInk.pin} strokeWidth={1.6} strokeLinecap="round" />
      <SvgText x={x(at) + label.x} y={label.y} textAnchor={label.anchor} {...paint.part} fontSize={28}>{name}</SvgText>
    </G>
  );

  const sx = (v: number) => sight.w / 2 + v * sight.per;
  const cy = sight.h / 2;
  const shape = (p: Pin, up: boolean) => {
    const cx = sx(p.x);
    const w = Math.max(2, p.width * sight.per) / 2;
    const t = p.point * sight.per;
    const s = up ? 1 : -1;
    const end = up ? sight.h + 2 : -2;
    return `M ${cx - w} ${end} L ${cx - w} ${cy + s * t} L ${cx} ${cy} L ${cx + w} ${cy + s * t} L ${cx + w} ${end} Z`;
  };
  const inView = (p: Pin) => Math.abs(p.x * sight.per) < sight.w / 2 - 6;
  const pins = [
    { id: "pin", name: "I", p: look.pin, labelY: sight.h - 8 },
    { id: "object", name: "O", p: look.object, labelY: sight.h - 30 },
  ].sort((a, b) => b.p.distance - a.p.distance);
  const name = { fill: seenInk.name, fontSize: 13, fontWeight: "600" as const, stroke: seenInk.halo, strokeWidth: 3, paintOrder: "stroke" as const, strokeLinejoin: "round" as const };

  return (
    <View style={kit.bench}>
      <View style={kit.stage}>
        <Drawing w={W} h={H} label={described}>
          <Rect x={0} y={H - 12} width={W} height={12} {...paint.top} />
          {/* The rule, drawn at about half size on a phone, so its numbers and names are large in the drawing's units. */}
          <Rect x={rail.x - 6} y={rail.y + 24} width={rail.w + 12} height={10} rx={2} {...paint.metal} />
          <Rect x={rail.x} y={rail.y} width={rail.w} height={24} {...paint.rule} />
          {Array.from({ length: tens * 10 + 1 }, (_, i) => (
            <Line key={i} x1={x(i)} x2={x(i)} y1={rail.y} y2={rail.y + (i % 10 === 0 ? 8 : i % 5 === 0 ? 5 : 3)} {...paint.ruleMark} />
          ))}
          {/* Every 20 cm on a phone: at half size "90" and "100" would run together. */}
          {Array.from({ length: tens + 1 }, (_, i) => i % 2 === 1 ? null : (
            <SvgText key={i} x={x(i * 10)} y={rail.y + 54} textAnchor={i === 0 ? "start" : i === tens ? "end" : "middle"} {...paint.ruleNumber} fontSize={27}>{String(i * 10)}</SvgText>
          ))}
          <Line x1={xp} x2={x(lab.eye_cm) - 14} y1={axisY} y2={axisY} stroke={ink.subtle} strokeWidth={1} strokeDasharray="5 4" />
          {/* The mirror to scale: its face curves back from the rim to the pole; the foot's index line is under the pole. */}
          <Path d={`M ${x(rim)} ${axisY - half} Q ${2 * xp - x(rim)} ${axisY} ${x(rim)} ${axisY + half} L ${x(rim) - 4} ${axisY + half} Q ${2 * xp - x(rim) - 4} ${axisY} ${x(rim) - 4} ${axisY - half} Z`}
            {...paint.metalDark} />
          <Path d={`M ${x(rim)} ${axisY - half} Q ${2 * xp - x(rim)} ${axisY} ${x(rim)} ${axisY + half}`} fill="none" stroke={seenInk.face} strokeWidth={2.5} />
          <Rect x={xp - 3} y={axisY + half} width={4} height={rail.y - 8 - axisY - half} {...paint.metal} />
          <Rect x={xp - 12} y={rail.y - 8} width={24} height={8} rx={2} {...paint.metalDark} />
          <Line x1={xp} x2={xp} y1={rail.y - 8} y2={rail.y} {...paint.pointer} />
          {/* O named above its tip; I beside its shaft, so the two names never meet as I passes O. */}
          {stand(o, "O", { x: 0, y: axisY - 8, anchor: "middle" })}
          {stand(mark, "I", { x: 5, y: axisY + 22, anchor: "start" })}
          <Path d={`M ${x(lab.eye_cm) - 14} ${axisY} q 10 -9 20 0 q -10 9 -20 0 Z`} {...paint.eye} />
          <Circle cx={x(lab.eye_cm) - 9} cy={axisY} r={3} {...paint.eyePupil} />
          <SvgText x={xp - 6} y={axisY - half - 8} textAnchor="start" {...paint.part} fontSize={28}>Mirror</SvgText>
          <SvgText x={x(lab.eye_cm) - 4} y={axisY - 16} textAnchor="end" {...paint.part} fontSize={28}>Eye</SvgText>
        </Drawing>
      </View>

      <Pointed on={pointed(focus, "eye")}>
        <View style={kit.stage}>
          <Drawing w={sight.w} h={sight.h} label={`What your eye sees around the tips, magnified. ${words}`} testID="sight" maxWidth={420}>
            <Defs>
              <ClipPath id={clip}><Circle cx={sx(look.disc.x)} cy={cy} r={look.disc.r * sight.per} /></ClipPath>
            </Defs>
            <Rect x={0} y={0} width={sight.w} height={sight.h} fill={seenInk.room} />
            <Circle cx={sx(look.disc.x)} cy={cy} r={look.disc.r * sight.per} fill={seenInk.disc} stroke={seenInk.edge} strokeWidth={4} />
            {look.image.inSight ? (
              <G clipPath={`url(#${clip})`}><Path d={shape(look.image, false)} fill={seenInk.image} /></G>
            ) : null}
            {pins.map(({ id, name: n, p, labelY }) => (inView(p) ? (
              <G key={id}>
                <Path d={shape(p, true)} fill={seenInk.steel} stroke={seenInk.steelEdge} strokeWidth={1.2} />
                <SvgText x={sx(p.x) + Math.max(2, p.width * sight.per) / 2 + 5} y={labelY} {...name}>{n}</SvgText>
              </G>
            ) : (
              <SvgText key={id} x={p.x < 0 ? 8 : sight.w - 8} y={labelY} textAnchor={p.x < 0 ? "start" : "end"} {...name}>{p.x < 0 ? `‹ ${n}` : `${n} ›`}</SvgText>
            )))}
            {look.image.inSight ? <SvgText x={sx(0) + Math.max(2, look.image.width * sight.per) / 2 + 5} y={18} {...name}>Image of O</SvgText> : null}
          </Drawing>
        </View>
      </Pointed>
      <Text style={st.seen} testID="eye-seen">{words}</Text>

      <Pointed on={pointed(focus, "rule")}>
        <View style={{ gap: 6 }}>
          <View style={kit.stage}><MirrorFoot lab={lab} /></View>
          <View style={kit.stage}>
            <ScaleLens name="The rule at the search pin" what="The search pin" unit="cm" testid="pin-lens" value={mark} division={0.1} span={4} />
          </View>
        </View>
      </Pointed>
      <BenchNote text="What your eye sees, magnified: the image of O upside down, tip to tip with the pins. Below, the rule at the mirror's holder (its foot's index line is under the pole; the rim stands in front of it) and at the search pin; one small division is 0.1 cm." />

      <Choices label="Object distance, u" value={at} pointed={pointed(focus, "object")} onChange={place}
        options={distances.map((x, i) => ({ value: i, label: `${x.u.toFixed(1)} cm`, done: recorded(x.row) !== "" }))} />

      <Slide id="lab-head" pointed={pointed(focus, "eye")} label="Your head" value={head + headSteps} max={2 * headSteps} leap={10}
        onChange={sway} less="Head: a little to the left" more="Head: a little to the right" says={headWords(h)}
        note="Move it from side to side and watch the tips." />

      <Slide id="lab-pin" pointed={pointed(focus, "pin")} label="The search pin I" value={stepFor(mark) - stepFor(lo)} max={stepFor(hi) - stepFor(lo)} leap={50}
        onChange={(to) => slide(to + stepFor(lo))} less="I: a little towards the mirror" more="I: a little away from the mirror"
        says={words} note="The single arrows move it a millimetre; the double ones 5 cm." />

      <ReadingEntry label={`Image distance v for u = ${d.u.toFixed(1)} cm`} value={typed} onChange={(v) => { setTyped(v); setProblem(""); }} unit="cm"
        onRecord={record} problem={problem} pointed={pointed(focus, "reading")} testID="mirror-reading" />
      {said ? <Text style={st.said} accessibilityLiveRegion="polite">{said}</Text> : null}
    </View>
  );
};

// The rule at the mirror's holder, magnified as ScaleLens magnifies a rule,
// with the bottom of the mirror's frame above it (the website's MirrorFoot).
const foot = { w: 300, h: 132, top: 60, span: 4 };
function MirrorFoot({ lab }: { lab: MirrorLab }) {
  const rim = rimMark(lab);
  const mid = (lab.pole_cm + rim) / 2;
  const per = foot.w / foot.span;
  const at = (v: number) => foot.w / 2 + (v - mid) * per;
  const ticks = ticksBetween(mid - foot.span / 2, mid + foot.span / 2, 0.1, 10);
  const described = `The rule at the mirror’s holder, magnified: each small division is 0.1 cm. The index line under the pole is ${among(lab.pole_cm, 0.1)}; the front of the mirror’s rim is ${among(rim, 0.1)}.`;
  return (
    <Drawing w={foot.w} h={foot.h} label={described} maxWidth={420} testID="mirror-lens">
      <Rect x={0} y={0} width={foot.w} height={foot.h} fill={ink.surface} />
      <Rect x={at(lab.pole_cm - 0.45)} y={0} width={at(rim) - at(lab.pole_cm - 0.45)} height={30} {...paint.metalDark} />
      <Rect x={at(rim) - 0.15 * per} y={0} width={0.15 * per} height={30} fill={seenInk.glass} />
      <Rect x={at(lab.pole_cm) - 6} y={30} width={12} height={14} {...paint.metal} />
      <Rect x={at(lab.pole_cm - 1.2)} y={44} width={2.4 * per} height={foot.top - 44} rx={3} {...paint.metalDark} />
      <Rect x={0} y={foot.top} width={foot.w} height={56} fill={ink.goldTint} stroke={ink.goldInk} strokeWidth={1} />
      {ticks.map((t) => {
        const len = t.kind === "numbered" ? 26 : t.kind === "mid" ? 19 : 12;
        return (
          <G key={t.value.toFixed(6)}>
            <Line x1={at(t.value)} x2={at(t.value)} y1={foot.top} y2={foot.top + len} stroke={ink.goldInk} strokeWidth={t.kind === "small" ? 1 : 1.6} />
            {t.text && at(t.value) > 16 && at(t.value) < foot.w - 16
              ? <SvgText x={at(t.value)} y={foot.top + 50} textAnchor="middle" fontSize={15} fontWeight="600" fill={ink.text}>{t.text}</SvgText> : null}
          </G>
        );
      })}
      <Line x1={at(rim)} x2={at(rim)} y1={0} y2={foot.top + 8} stroke={ink.text} strokeWidth={2.2} />
      <Line x1={at(lab.pole_cm)} x2={at(lab.pole_cm)} y1={44} y2={foot.h - 8} stroke={ink.needle} strokeWidth={2} strokeLinecap="round" />
    </Drawing>
  );
}

const useSt = makeStyles((colors) => ({
  seen: { color: colors.text, fontSize: 15, fontWeight: "600" },
  said: { color: colors.okFg, fontSize: 15, fontWeight: "600", lineHeight: 21 },
}));
