// The resonance tube on the phone (the website's web/src/labs/
// ResonanceBench.tsx, drawn with react-native-svg): choose a fork, strike
// it on the rubber pad and hold it over the tube, raise the tube until the
// loudness meter is highest, go through the peak and come back to it, then
// read the upright rule at the top of the tube and at the bottom of the
// water's meniscus in the magnified views: l is the difference. The fork's
// sound dies away and must be struck again; the rule's value is never
// said. The meter stands in for the ear, so the bench is worked silently,
// as a phone in a classroom is; the app sounds no tone. The rules are
// resonance.ts, the server's own sums.
import { useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { Button } from "@/components/ui";
import { makeStyles, palettes } from "@/lib/theme";
import { paint } from "./apparatus";
import { Choices, ReadingEntry } from "./entry";
import { pointed } from "./guide";
import { BenchNote, Drawing, useKit, Said } from "./kit";
import { Pointed } from "./Pointed";
import { readNumber } from "./read";
import { amplitude, atPeak, columnAt, forksOf, heard, isFaint, isShort, isSilent, longestCm, loudness, rimMark, shortestCm, sideOf, startCm, stepFor, topMark,
  type ResonanceLab, type Side } from "./resonance";
import { LoudnessMeter, RuleView, rtInk } from "./ResonanceViews";
import { ScaleLens } from "./ScaleLens";
import { Slide } from "./Slide";
import type { BenchProps } from "./types";
import { useBenchEvent } from "./useBenchEvent";
import { useTicker } from "./useTicker";

export function ResonanceBench({ practical, lab, table, onRecord, focus, onEvent, now = () => performance.now() }: BenchProps<ResonanceLab> & {
  /** The wall clock, in milliseconds: the tests hand in their own. */
  now?: () => number;
}) {
  const kit = useKit();
  const st = useSt();
  const forks = useMemo(() => forksOf(practical, lab), [practical, lab]);
  // No fork in the hand until one is chosen from the set (-1).
  const [at, setAt] = useState(-1);
  const [step, setStep] = useState(() => stepFor(startCm(lab)));
  const [struck, setStruck] = useState<number | null>(null);
  const [wall, setWall] = useState(() => now());
  const [typed, setTyped] = useState("");
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");
  const entered = useRef<Side | null>(null);

  const fork = forks[at];
  const f = fork?.f ?? 0;
  const l = Math.min(longestCm(lab), Math.max(shortestCm, columnAt(step)));
  const since = struck === null ? null : (wall - struck) / 1000;
  const sounding = fork !== undefined && struck !== null && !isSilent(lab, since);
  const clock = useTicker(sounding, now, setWall);
  const faint = isFaint(lab, since);
  const meter = fork ? loudness(lab, f, l, since) : 0;
  const peak = fork && !faint ? atPeak(lab, f, l) : null;
  useBenchEvent(onEvent, fork && struck !== null && faint ? `faint ${struck}` : null, "faint");
  useBenchEvent(onEvent, peak === 1 ? `loudest ${at}` : null, "loudest");
  useBenchEvent(onEvent, peak === 2 ? `second ${at}` : null, "second");
  useBenchEvent(onEvent, fork && isShort(lab, f, l) ? `short ${at}` : null, "short");

  const recorded = (row: number) => (table[row]?.[lab.l_column] ?? "").trim();
  const choose = (i: number) => {
    setAt(i);
    setStruck(null);
    entered.current = null;
    setSaid("");
    setProblem("");
    onEvent?.("fork");
  };
  const strike = () => {
    const t = clock.current();
    setStruck(t);
    setWall(t);
    setSaid("");
    onEvent?.("strike");
  };
  // Into a peak from one side and out on the other (or over it in one
  // leap) is going through it; with the fork faded, nothing was heard.
  const slide = (to: number) => {
    const t = clock.current();
    setWall(t);
    const next = Math.min(stepFor(longestCm(lab)), Math.max(stepFor(shortestCm), to));
    const heardNow = fork !== undefined && struck !== null && !isFaint(lab, (t - struck) / 1000);
    if (fork && heardNow) {
      const was = sideOf(lab, f, l);
      const now = sideOf(lab, f, columnAt(next));
      if (was !== "peak" && now === "peak") entered.current = was;
      if (was === "peak" && now !== "peak") {
        if (entered.current && entered.current !== now) onEvent?.("past");
        entered.current = null;
      }
      if (was !== "peak" && now !== "peak" && was !== now) onEvent?.("past");
    } else entered.current = null;
    setStep(next);
    setSaid("");
  };
  const record = () => {
    if (!fork) return;
    const v = readNumber(typed);
    if (v === null || v <= 0 || v > 100) {
      setProblem("Type the length of the air column in centimetres, for example 26.3.");
      return;
    }
    onRecord(fork.row, lab.l_column, typed.trim());
    setSaid(`Recorded ${typed.trim()} cm for ${fork.shown} Hz.`);
    onEvent?.("record");
    if (forks.every((x) => x === fork || recorded(x.row) !== "")) onEvent?.("complete");
    setProblem("");
    setTyped("");
  };

  const says = fork ? heard(lab, f, l, since) : "Choose a fork from the set.";
  const top = topMark(lab, l);
  return (
    <View style={kit.bench}>
      <Pointed on={pointed(focus, "tube")}>
        <View style={kit.stage}>
          <TubeDrawing lab={lab} l={l} fork={fork?.shown ?? null} hum={fork ? amplitude(lab, since) : 0} />
        </View>
      </Pointed>

      <Choices label="Tuning fork" value={at} pointed={pointed(focus, "forks")} onChange={choose}
        options={forks.map((x, i) => ({ value: i, label: `${x.shown} Hz`, done: recorded(x.row) !== "" }))} />

      <Pointed on={pointed(focus, "strike")}>
        <Button kind="primary" label="Strike the fork on the pad" disabled={!fork} onPress={strike} testID="rt-strike" />
      </Pointed>

      <Pointed on={pointed(focus, "meter")}>
        <View style={[kit.stage, { padding: 6 }]}>
          <LoudnessMeter value={meter} />
        </View>
      </Pointed>
      <Text style={st.seen} testID="heard">{says}</Text>

      <Slide id="lab-tube" pointed={pointed(focus, "tube")} label="The tube" value={stepFor(l) - stepFor(shortestCm)} max={stepFor(longestCm(lab)) - stepFor(shortestCm)}
        leap={50} lessIcon="down" moreIcon="up" onChange={(to) => slide(to + stepFor(shortestCm))}
        less="Tube: a little lower" more="Tube: a little higher" says={says} note="The single arrows move it a millimetre; the double ones 5 cm." />

      <View style={st.views}>
        <Pointed on={pointed(focus, "rule")} style={{ flex: 1 }}>
          <View style={kit.stage}>
            <RuleView lab={lab} top={top} centre={top} span={4} name="The rule beside the top of the tube" testid="top-lens" />
          </View>
        </Pointed>
        <Pointed on={pointed(focus, "rule")} style={{ flex: 1 }}>
          <View style={kit.stage}>
            <RuleView lab={lab} top={top} centre={(lab.water_mark_cm + rimMark(lab)) / 2} span={5} name="The rule beside the water" testid="water-lens" />
          </View>
        </Pointed>
        <Pointed on={pointed(focus, "thermometer")} style={{ flex: 1 }}>
          <View style={kit.stage}>
            <ScaleLens name="The thermometer" what="The top of the thread" unit="°C" testid="thermometer-lens" value={lab.room_c} division={1} span={24} vertical rising thread />
          </View>
        </Pointed>
      </View>
      <BenchNote text="The rule beside the tube’s top and beside the water, and the room’s thermometer, magnified. One small division of the rule is 0.1 cm." />

      <ReadingEntry label={fork ? `Length of the air column l for ${fork.shown} Hz` : "Length of the air column l"} value={typed}
        onChange={(v) => { setTyped(v); setProblem(""); }} unit="cm" disabled={!fork}
        onRecord={record} problem={problem} pointed={pointed(focus, "reading")} testID="rt-reading" />
      <Said text={said} />
    </View>
  );
}

// The bench from the front (the website's drawing and measures): the tall
// jar of water, the tube in its clamp on a stand, the metre rule beside the
// jar, the thermometer, the rubber pad, and the fork over the tube's mouth.
const D = { w: 300, h: 470, bench: 456, ruleX: 40, jar: { x: 150, half: 36 }, tube: { half: 11 }, rod: 262 };
const part = { ...paint.part, fontSize: 13 };

function TubeDrawing({ lab, l, fork, hum }: { lab: ResonanceLab; l: number; fork: string | null; hum: number }) {
  const water = lab.water_mark_cm;
  const top = topMark(lab, l);
  const floorCm = water - (lab.tube_cm - shortestCm) - 2.5;
  const yFloor = D.bench - 6;
  const px = (yFloor - 24) / (100 - floorCm);
  const y = (cm: number) => yFloor - (cm - floorCm) * px;
  const jl = D.jar.x - D.jar.half;
  const jr = D.jar.x + D.jar.half;
  const tl = D.jar.x - D.tube.half;
  const tr = D.jar.x + D.tube.half;
  const yTop = y(top);
  const yTubeBottom = y(top - lab.tube_cm);
  const yRim = y(rimMark(lab));
  const yWater = y(water);
  const forkY = yTop - 8;
  const glass = { ...paint.glass, stroke: rtInk.jar };
  const described = `A tall glass jar of water on the bench, a tube open at both ends standing in it, held in a clamp on a stand; a metre rule clamped upright beside the jar, a thermometer hanging from the stand and a rubber pad on the bench. ${
    fork ? `The ${fork} Hz fork is held over the mouth of the tube${hum > 0.3 ? ", humming" : ""}.` : "The forks are in their box."}`;
  return (
    <Drawing w={D.w} h={D.h} label={described} maxWidth={300} testID="rt-drawing">
      <Rect x={0} y={D.bench} width={D.w} height={D.h - D.bench} {...paint.top} />
      <Rect x={D.ruleX + 6} y={y(0)} width={4} height={D.bench - y(0)} {...paint.metal} />
      <Rect x={D.ruleX - 8} y={D.bench - 6} width={36} height={6} rx={2} {...paint.metalDark} />
      <Rect x={D.ruleX} y={y(100)} width={16} height={y(0) - y(100)} {...paint.rule} />
      {Array.from({ length: 101 }, (_, i) => (
        <Line key={i} x1={D.ruleX + 16} x2={D.ruleX + 16 - (i % 10 === 0 ? 9 : i % 5 === 0 ? 6 : 3)} y1={y(i)} y2={y(i)} {...paint.ruleMark} />
      ))}
      {Array.from({ length: 11 }, (_, i) => (
        <SvgText key={i} x={D.ruleX - 3} y={y(i * 10) + 4} textAnchor="end" {...paint.ruleNumber} fontSize={12}>{String(i * 10)}</SvgText>
      ))}
      <Rect x={jl} y={yWater} width={jr - jl} height={yFloor - yWater} fill={rtInk.water} opacity={0.35} />
      <Path d={`M ${jl - 3} ${yRim} H ${jl} V ${yFloor} H ${jr} V ${yRim} H ${jr + 3}`} {...glass} />
      <Rect x={jl - 4} y={yFloor} width={jr - jl + 8} height={D.bench - yFloor} rx={2} {...glass} />
      <Rect x={tl} y={yTop} width={tr - tl} height={yTubeBottom - yTop} fill="#e6f0f5" fillOpacity={0.35} />
      <Line x1={tl} x2={tl} y1={yTop} y2={yTubeBottom} {...paint.glass} />
      <Line x1={tr} x2={tr} y1={yTop} y2={yTubeBottom} {...paint.glass} />
      <Rect x={236} y={D.bench - 8} width={60} height={8} rx={2} {...paint.metalDark} />
      <Rect x={D.rod - 2.5} y={40} width={5} height={D.bench - 48} {...paint.metal} />
      <Rect x={D.rod - 7} y={yTop + 3} width={14} height={12} rx={2} {...paint.metalDark} />
      <Rect x={tr} y={yTop + 6} width={D.rod - 7 - tr} height={5} {...paint.metal} />
      <Rect x={tr - 2} y={yTop + 2} width={7} height={13} rx={2} {...paint.metalDark} />
      <Line x1={D.rod} x2={282} y1={52} y2={52} {...paint.thread} />
      <Line x1={282} x2={282} y1={52} y2={64} {...paint.thread} />
      <Rect x={279} y={64} width={6} height={92} rx={3} {...paint.thermometer} />
      <Circle cx={282} cy={160} r={5} {...paint.thermometer} />
      <Circle cx={282} cy={160} r={3} {...paint.threadFill} />
      <Rect x={281} y={156 - ((lab.room_c + 10) / 120) * 88} width={2} height={((lab.room_c + 10) / 120) * 88} {...paint.threadFill} />
      <Rect x={196} y={D.bench - 7} width={32} height={7} rx={2} fill={rtInk.pad} />
      {fork ? (
        <G>
          <Path d={`M ${tl - 4} ${forkY - 16} H ${tr + 6} q 8 0 8 8 q 0 8 -8 8 H ${tl - 4}`} fill="none" stroke={rtInk.fork} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
          <Line x1={tr + 14} x2={tr + 40} y1={forkY - 8} y2={forkY - 8} stroke={rtInk.fork} strokeWidth={4.5} strokeLinecap="round" />
          {hum > 0.05 ? [0, 1].map((k) => (
            <G key={k} opacity={Math.min(1, hum * 1.3)}>
              <Path d={`M ${tl - 2 + k * 10} ${forkY - 22 - k * 3} q 6 -4 12 0`} fill="none" stroke={palettes.light.primary} strokeWidth={1.4} strokeLinecap="round" />
              <Path d={`M ${tl - 2 + k * 10} ${forkY + 6 + k * 3} q 6 4 12 0`} fill="none" stroke={palettes.light.primary} strokeWidth={1.4} strokeLinecap="round" />
            </G>
          )) : null}
        </G>
      ) : null}
      <SvgText x={D.ruleX + 8} y={y(100) - 8} textAnchor="middle" {...part}>Rule</SvgText>
      <SvgText x={jr + 6} y={y(water - 30)} {...part}>Water</SvgText>
      <SvgText x={jr + 6} y={y(water - 45)} {...part}>Jar</SvgText>
      <SvgText x={tl - 5} y={Math.min(yTop + 30, yRim - 6)} textAnchor="end" {...part}>Tube</SvgText>
      {fork ? <SvgText x={tr + 42} y={forkY - 4} {...part}>{`${fork} Hz`}</SvgText> : null}
      <SvgText x={296} y={182} textAnchor="end" {...part}>θ</SvgText>
      <SvgText x={212} y={D.bench - 12} textAnchor="middle" {...part}>Pad</SvgText>
    </Drawing>
  );
}

const useSt = makeStyles((colors) => ({
  views: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  seen: { color: colors.text, fontSize: 15, fontWeight: "600" },
}));
