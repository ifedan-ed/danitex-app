// The principle of moments on the phone (the website's
// web/src/labs/MomentsBench.tsx, drawn with react-native-svg): choose what
// hangs from the rule, slide the knife edge until the rule stays level,
// and read where the knife edge is against the rule's own scale in the
// magnified view. The value is never said. The rules are moments.ts, the
// server's own sums.
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { makeStyles } from "@/lib/theme";
import { paint } from "./apparatus";
import { Choices, ReadingEntry } from "./entry";
import { pointed } from "./guide";
import { BenchNote, Drawing, useKit } from "./kit";
import { hungOf, pivotAt, stepAt, steps, tilt } from "./moments";
import { readNumber } from "./read";
import { ScaleLens } from "./ScaleLens";
import { Slide } from "./Slide";
import type { Bench } from "./types";
import { useBenchEvent } from "./useBenchEvent";

// The drawing's measurements: the rule is 6 px to the centimetre.
const W = 680;
const H = 250;
const rule = { x: 40, y: 92, px: 6, deep: 16 };

export const MomentsBench: Bench<"moments"> = ({ lab, table, onRecord, focus, onEvent }) => {
  const kit = useKit();
  const st = useSt();
  const hung = useMemo(() => hungOf(lab), [lab]);
  const [at, setAt] = useState(0);
  // The knife edge starts under the 50 cm mark, where a uniform rule would balance.
  const [step, setStep] = useState(() => stepAt(50));
  const [typed, setTyped] = useState("");
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");

  const load = hung[at];
  useBenchEvent(onEvent, load && tilt(lab, load, pivotAt(step)) === 0 ? `balanced with ${at}` : null, "balanced");
  if (!load) return null;
  const pivot = pivotAt(step);
  const called = load.kind === "none" ? "the rule alone" : load.name;
  const tipped = tilt(lab, load, pivot);
  const recorded = (row: number) => (table[row]?.[lab.pivot_column] ?? "").trim();
  const record = () => {
    const v = readNumber(typed);
    if (v === null || v < 0 || v > 100) {
      setProblem("Type the position of the knife edge as a number of centimetres, for example 38.5.");
      return;
    }
    onRecord(load.row, lab.pivot_column, typed.trim());
    setSaid(`Recorded ${typed.trim()} cm for ${called}.`);
    onEvent?.("record");
    if (hung.every((h) => h === load || recorded(h.row) !== "")) onEvent?.("complete");
    setProblem("");
    setTyped("");
  };
  const choose = (i: number) => {
    setAt(i); setSaid(""); setProblem("");
    const kind = hung[i]?.kind;
    if (kind === "unknown") onEvent?.("unknown"); else if (kind === "mass") onEvent?.("load");
  };

  const x = (mark: number) => rule.x + mark * rule.px;
  const apex = { x: x(pivot), y: rule.y + rule.deep };
  // Where the load's thread leaves the tipped rule.
  const a = (tipped * Math.PI) / 180;
  const along = (load.at - pivot) * rule.px;
  const hang = { x: apex.x + along * Math.cos(a), y: apex.y + along * Math.sin(a) };
  const state = tipped === 0 ? "The rule is balanced: it stays level." : tipped > 0 ? "The rule tips down on the right." : "The rule tips down on the left.";
  const described = `A metre rule resting on a knife edge${load.grams > 0 ? `, with ${load.kind === "unknown" ? "the object X" : `a ${load.grams} g mass`} hanging from its ${load.at} cm mark` : ""}. ${state}`;
  const size = load.kind === "unknown" ? 30 : 24;

  return (
    <View style={kit.bench}>
      <View style={kit.stage}>
        <Drawing w={W} h={H} label={described}>
          <Rect x={0} y={H - 12} width={W} height={12} {...paint.top} />
          {/* Level, for the eye to judge the rule against. */}
          <Line x1={12} x2={W - 12} y1={rule.y - 18} y2={rule.y - 18} {...paint.rest} />
          {/* The knife edge on its stand. */}
          <Path d={`M ${apex.x} ${apex.y} L ${apex.x - 13} ${apex.y + 30} L ${apex.x + 13} ${apex.y + 30} Z`} {...paint.metalDark} />
          <Rect x={apex.x - 7} y={apex.y + 30} width={14} height={H - 12 - apex.y - 38} {...paint.metal} />
          <Rect x={apex.x - 42} y={H - 20} width={84} height={8} rx={2} {...paint.metal} />
          {/* The rule, tipped about the knife edge. */}
          <G transform={`rotate(${tipped} ${apex.x} ${apex.y})`}>
            <Rect x={rule.x} y={rule.y} width={100 * rule.px} height={rule.deep} {...paint.rule} />
            {Array.from({ length: 101 }, (_, i) => (
              <Line key={i} x1={x(i)} x2={x(i)} y1={rule.y} y2={rule.y + (i % 10 === 0 ? 10 : i % 5 === 0 ? 7 : 4)} {...paint.ruleMark} />
            ))}
            {Array.from({ length: 11 }, (_, i) => (
              <SvgText key={i} x={x(i * 10)} y={rule.y - 5} textAnchor={i === 0 ? "start" : i === 10 ? "end" : "middle"} {...paint.ruleNumber} fontSize={19}>{String(i * 10)}</SvgText>
            ))}
          </G>
          {load.grams > 0 ? (
            <G>
              <Line x1={hang.x} x2={hang.x} y1={hang.y - rule.deep} y2={hang.y + 44} {...paint.thread} />
              <Rect x={hang.x - size / 2} y={hang.y + 44} width={size} height={size} rx={load.kind === "unknown" ? size / 2 : 3}
                {...(load.kind === "unknown" ? paint.bob : paint.mass)} />
              <SvgText x={hang.x} y={hang.y + 44 + size + 20} textAnchor="middle" {...paint.part} fontSize={19}>{load.kind === "unknown" ? "X" : `${load.grams} g`}</SvgText>
            </G>
          ) : null}
        </Drawing>
      </View>
      <View style={kit.stage}>
        <ScaleLens name="The rule over the knife edge" what="The knife edge" unit="cm" testid="rule-lens" value={pivot} division={0.1} span={4} />
      </View>
      <BenchNote text="The rule over the knife edge, magnified. One small division is 0.1 cm." />

      <Choices label="Hanging from the rule" value={at} pointed={pointed(focus, "load")} onChange={choose}
        options={hung.map((h, i) => ({ value: i, label: h.name, done: recorded(h.row) !== "" }))} />

      <Slide id="lab-knife" pointed={pointed(focus, "knife")} label="Knife edge" value={step} max={steps} leap={20} onChange={(to) => { setStep(to); setSaid(""); }}
        less="Knife edge: a little to the left" more="Knife edge: a little to the right"
        says={tipped === 0 ? "the rule is level" : tipped > 0 ? "the rule tips down on the right" : "the rule tips down on the left"}
        note="Slide it towards the end that tips down. The single arrows move it half a millimetre." />
      <Text style={st.seen}>{state}</Text>

      <ReadingEntry label={`Balance point for ${called}`} value={typed} onChange={(v) => { setTyped(v); setProblem(""); }} unit="cm"
        onRecord={record} problem={problem} pointed={pointed(focus, "reading")} testID="moments-reading" />
      {said ? <Text style={st.said} accessibilityLiveRegion="polite">{said}</Text> : null}
    </View>
  );
};

const useSt = makeStyles((colors) => ({
  seen: { color: colors.text, fontSize: 15, fontWeight: "600" },
  said: { color: colors.okFg, fontSize: 15, fontWeight: "600", lineHeight: 21 },
}));
