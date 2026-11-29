// The converging lens on the phone (the website's web/src/labs/LensBench.tsx,
// drawn with react-native-svg): place the lens at the object distance the
// table gives, slide the screen until the image of the cross-wire is sharp,
// find both ends of the range over which it looks sharp and set the screen
// in the middle, then read the rule at the lens and at the screen in the
// magnified views (v is the difference). The rule's value is never said;
// the image is judged by eye. The rules are lens.ts, the server's own sums.
import { useId, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import { Defs, FeGaussianBlur, Filter, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { makeStyles } from "@/lib/theme";
import { paint } from "./apparatus";
import { Choices, ReadingEntry } from "./entry";
import { pointed } from "./guide";
import { BenchNote, Drawing, useKit } from "./kit";
import { blurCm, distancesOf, drawnBlur, lensMark, looksSharp, objectCm, onScreen, screenAt, screenLimits, sideOf, stepFor, type Side } from "./lens";
import { Pointed } from "./Pointed";
import { readNumber } from "./read";
import { ScaleLens } from "./ScaleLens";
import { Slide } from "./Slide";
import type { Bench } from "./types";
import { useBenchEvent } from "./useBenchEvent";

// The bench from the side (the website's measurements).
const W = 680;
const H = 212;
const rail = { x: 20, y: 132, w: 640 };
// The screen seen face on: 12 cm of it, 16 px to the centimetre.
const face = { size: 192, cm: 12 };
const pxPerCm = face.size / face.cm;
// The screen and the image keep their own colours (labs.css lab-screen-*):
// a white screen in a darkened room, the lamp's warm light, the dark wire.
const screenInk = { room: "#6f7377", light: "#fff6d2", wire: "#26282b", card: "#ecebe4", lamp: "#ffd65a", lampEdge: "#b58a00", glass: "#cfe6f2" };

export const LensBench: Bench<"lens"> = ({ practical, lab, table, onRecord, focus, onEvent }) => {
  const kit = useKit();
  const st = useSt();
  const distances = useMemo(() => distancesOf(practical, lab), [practical, lab]);
  const [at, setAt] = useState(0);
  const d = distances[at];
  const u = d?.u ?? 0;
  const [step, setStep] = useState(() => stepFor(screenLimits(lab, u)[0] + 2));
  const [typed, setTyped] = useState("");
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");
  // The side of the sharp range the screen came in from, while it is in it.
  const entered = useRef<Side | null>(null);
  const blurId = `lensblur${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  const [lo, hi] = screenLimits(lab, u);
  const mark = Math.min(hi, Math.max(lo, screenAt(step)));
  const lens = lensMark(lab, u);
  const s = mark - lens;
  const sharp = d !== undefined && looksSharp(blurCm(lab, u, s));
  useBenchEvent(onEvent, sharp ? `sharp at ${at}` : null, "sharp");

  if (!d) return null;
  const recorded = (row: number) => (table[row]?.[lab.v_column] ?? "").trim();
  const place = (i: number) => {
    setAt(i);
    entered.current = null;
    setSaid("");
    setProblem("");
    onEvent?.("place");
  };
  const slide = (to: number) => {
    const next = Math.min(stepFor(hi), Math.max(stepFor(lo), to));
    const was = sideOf(lab, u, s);
    const now = sideOf(lab, u, screenAt(next) - lens);
    // Into the sharp range from one side, out of it on the other: both ends found.
    if (was !== "sharp" && now === "sharp") entered.current = was;
    if (was === "sharp" && now !== "sharp") {
      if (entered.current && entered.current !== now) onEvent?.("past");
      entered.current = null;
    }
    setStep(next);
    setSaid("");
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
  const look = onScreen(lab, u, s);
  const half = (look.heightCm * pxPerCm) / 2;
  const c = face.size / 2;
  const sigma = drawnBlur(look);
  const tens = Math.floor(lab.bench_cm / 10);
  const described = `An optical bench with a rule along it: the lamp box with its cross-wire at the ${lab.object_cm} cm mark, the lens ${d.u.toFixed(1)} cm from it and the white screen further along.`;
  const screenSays = !look.image ? "A wide, faint patch of light: no image forms."
    : sharp ? "The image of the cross-wire is sharp." : look.extraBlurCm < 0.4 ? "The image is a little blurred." : "The image is blurred.";

  return (
    <View style={kit.bench}>
      <View style={kit.stage}>
        <Drawing w={W} h={H} label={described}>
          <Rect x={0} y={H - 12} width={W} height={12} {...paint.top} />
          {/* The rule: a mark every centimetre, longer at 5 and 10, the tens
              numbered under the bench. Drawn at about half size on a phone,
              so its numbers and names are large in the drawing's units. */}
          <Rect x={rail.x - 6} y={rail.y + 24} width={rail.w + 12} height={10} rx={2} {...paint.metal} />
          <Rect x={rail.x} y={rail.y} width={rail.w} height={24} {...paint.rule} />
          {Array.from({ length: tens * 10 + 1 }, (_, i) => (
            <Line key={i} x1={x(i)} x2={x(i)} y1={rail.y} y2={rail.y + (i % 10 === 0 ? 8 : i % 5 === 0 ? 5 : 3)} {...paint.ruleMark} />
          ))}
          {/* Every 20 cm on a phone: at half size "90" and "100" would run together. */}
          {Array.from({ length: tens + 1 }, (_, i) => i % 2 === 1 ? null : (
            <SvgText key={i} x={x(i * 10)} y={rail.y + 54} textAnchor={i === 0 ? "start" : i === tens ? "end" : "middle"} {...paint.ruleNumber} fontSize={27}>{String(i * 10)}</SvgText>
          ))}
          {/* The lamp box, its cross-wire facing the lens. */}
          <Rect x={x(lab.object_cm) - 30} y={rail.y - 62} width={30} height={46} rx={4} {...paint.metalDark} />
          <Rect x={x(lab.object_cm) - 3} y={rail.y - 52} width={5} height={26} fill={screenInk.lamp} stroke={screenInk.lampEdge} strokeWidth={1} />
          <Line x1={x(lab.object_cm)} x2={x(lab.object_cm)} y1={rail.y - 16} y2={rail.y} {...paint.thread} />
          {/* The lens in its holder, its centre line marked on the holder's foot. */}
          <Path d={`M ${x(lens)} ${rail.y - 78} q 7 22 0 44 q -7 -22 0 -44 Z`} {...paint.glass} fill={screenInk.glass} fillOpacity={0.7} />
          <Rect x={x(lens) - 2} y={rail.y - 34} width={4} height={26} {...paint.metal} />
          <Rect x={x(lens) - 14} y={rail.y - 8} width={28} height={8} rx={2} {...paint.metalDark} />
          <Line x1={x(lens)} x2={x(lens)} y1={rail.y - 8} y2={rail.y} {...paint.pointer} />
          {/* The screen in its holder. */}
          <Rect x={x(mark) - 3} y={rail.y - 82} width={6} height={56} fill={screenInk.card} stroke="#8a8f96" strokeWidth={1} />
          <Rect x={x(mark) - 2} y={rail.y - 26} width={4} height={18} {...paint.metal} />
          <Rect x={x(mark) - 14} y={rail.y - 8} width={28} height={8} rx={2} {...paint.metalDark} />
          <Line x1={x(mark)} x2={x(mark)} y1={rail.y - 8} y2={rail.y} {...paint.pointer} />
          <SvgText x={x(lab.object_cm) - 15} y={rail.y - 68} textAnchor="middle" {...paint.part} fontSize={28}>Object</SvgText>
          <SvgText x={x(lens)} y={rail.y - 82} textAnchor="middle" {...paint.part} fontSize={28}>Lens</SvgText>
          <SvgText x={x(mark)} y={rail.y - 110} textAnchor="middle" {...paint.part} fontSize={28}>Screen</SvgText>
        </Drawing>
      </View>

      {/* The screen face on beside the two magnified rules: the screen is
          moved while the image is watched, so both stay in sight. */}
      <View style={st.views}>
        <Pointed on={pointed(focus, "screen")} style={{ flex: 1 }}>
          <View style={kit.stage}>
            <Drawing w={face.size} h={face.size} label={`The white screen, seen from in front. ${screenSays}`} testID="lens-face">
              <Defs>
                <Filter id={blurId} x="-50%" y="-50%" width="200%" height="200%"><FeGaussianBlur stdDeviation={sigma} /></Filter>
              </Defs>
              <Rect x={0} y={0} width={face.size} height={face.size} fill={screenInk.room} />
              <G filter={sigma > 0 ? `url(#${blurId})` : undefined} opacity={look.brightness}>
                <Rect x={c - half} y={c - half} width={half * 2} height={half * 2} fill={screenInk.light} />
                {look.image ? (
                  <G>
                    <Line x1={c - half} x2={c + half} y1={c} y2={c} stroke={screenInk.wire} strokeWidth={2} />
                    <Line x1={c} x2={c} y1={c - half} y2={c + half} stroke={screenInk.wire} strokeWidth={2} />
                    <Path d={`M ${c - half} ${c + half} l ${half * 0.35} 0 l ${-half * 0.35} ${-half * 0.35} Z`} fill={screenInk.wire} />
                  </G>
                ) : null}
              </G>
            </Drawing>
          </View>
        </Pointed>
        <Pointed on={pointed(focus, "rule")} style={{ flex: 1.3 }}>
          <View style={{ gap: 6 }}>
            <View style={kit.stage}>
              <ScaleLens name="The rule at the lens" what="The lens’s centre line" unit="cm" testid="lens-lens" value={lens} division={0.1} span={4} />
            </View>
            <View style={kit.stage}>
              <ScaleLens name="The rule at the screen" what="The screen" unit="cm" testid="screen-lens" value={mark} division={0.1} span={4} />
            </View>
          </View>
        </Pointed>
      </View>
      <BenchNote text={`The screen face on: the cross-wire’s square is ${objectCm} cm high, its image upside down. Beside it, the rule at the lens (above) and at the screen, magnified; one small division is 0.1 cm.`} />

      <Choices label="Object distance, u" value={at} pointed={pointed(focus, "lens")} onChange={place}
        options={distances.map((x, i) => ({ value: i, label: `${x.u.toFixed(1)} cm`, done: recorded(x.row) !== "" }))} />

      <Slide id="lab-screen" pointed={pointed(focus, "screen")} label="The screen" value={stepFor(mark) - stepFor(lo)} max={stepFor(hi) - stepFor(lo)} leap={50}
        onChange={(to) => slide(to + stepFor(lo))} less="Screen: a little towards the lens" more="Screen: a little away from the lens"
        says={screenSays} note="The single arrows move it a millimetre; the double ones 5 cm." />
      <Text style={st.seen} testID="screen-seen">{screenSays}</Text>

      <ReadingEntry label={`Image distance v for u = ${d.u.toFixed(1)} cm`} value={typed} onChange={(v) => { setTyped(v); setProblem(""); }} unit="cm"
        onRecord={record} problem={problem} pointed={pointed(focus, "reading")} testID="lens-reading" />
      {said ? <Text style={st.said} accessibilityLiveRegion="polite">{said}</Text> : null}
    </View>
  );
};

const useSt = makeStyles((colors) => ({
  views: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  seen: { color: colors.text, fontSize: 15, fontWeight: "600" },
  said: { color: colors.okFg, fontSize: 15, fontWeight: "600", lineHeight: 21 },
}));
