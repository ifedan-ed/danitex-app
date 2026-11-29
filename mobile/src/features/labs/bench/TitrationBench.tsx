// An acid–base titration, worked by hand (web/src/labs/TitrationBench.tsx):
// fill the burette, pipette the base into the flask, add the indicator,
// and work the tap until the colour changes. The burette is read off its
// own scale at the meniscus, magnified beside it, which the bench never
// reads out. The only error in a titre is the learner's: acid run past the
// end point, or a meniscus misread.
import { useMemo, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { Button, Segmented } from "@/components/ui";
import { useColors, useScheme } from "@/lib/theme";
import { BenchNote, Drawing, ink, useKit, Label, liquid, Said } from "./kit";
import { Pointed } from "./Pointed";
import { readNumber } from "./read";
import { addIndicator, advance, buretteCm3, canRun, colour, fill, flashing, newBench, oneDrop, pipette, reading, runsOf, seen, setTap,
  type Bench, type Tap } from "./titration";
import type { Bench as BenchOf } from "./types";
import { useBenchEvent } from "./useBenchEvent";
import { useTicker } from "./useTicker";
import { doneBar } from "@/components/KeyboardDone";

const W = 260;
const H = 440;
const tube = { x: 150, half: 7, zero: 52, perCm3: 4.8 };
const taps: [Tap, string][] = [["closed", "Closed"], ["slow", "Drop by drop"], ["open", "Open"]];
const indicators: Record<string, string> = { methyl_orange: "methyl orange", phenolphthalein: "phenolphthalein" };
// The magnified view of the burette at the meniscus: a tenth of a cubic
// centimetre is this many units tall.
const lens = { w: 200, h: 300, tenth: 13, left: 58, right: 134 };

export const TitrationBench: BenchOf<"titration"> = ({ practical, lab, table, onRecord, focus, onEvent }) => {
  const kit = useKit();
  const colors = useColors();
  const runs = useMemo(() => runsOf(practical, lab), [practical, lab]);
  const [bench, setBench] = useState<Bench>(() => newBench(performance.now()));
  const [at, setAt] = useState(0);
  const [typed, setTyped] = useState("");
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");
  useTicker(bench.tap !== "closed", () => performance.now(), (wall) => setBench((b) => advance(b, wall)));
  // Whatever is pressed happens at the moment it is pressed, not at the
  // last frame drawn: a tap closed late is acid in the flask.
  const act = (change: (b: Bench) => Bench) => setBench((b) => change(advance(b, performance.now())));

  // What the flask shows is told to the guide as it changes: the colour
  // comes from acid running in, not from anything pressed.
  const flask = bench.flask;
  const hue = colour(lab, flask);
  useBenchEvent(onEvent, flashing(lab, flask) ? "near" : null);
  useBenchEvent(onEvent, flask.drops === 0 ? null : hue === "orange" ? "end" : hue === "pink" ? "past" : null);

  const run = runs[at];
  if (!run) return null;
  const level = reading(bench);
  const indicator = indicators[lab.indicator] ?? lab.indicator;
  const empty = level !== null && level >= buretteCm3;

  const record = (which: "initial" | "final") => {
    const v = readNumber(typed);
    if (v === null || v < 0 || v > buretteCm3) {
      setProblem(`Type the burette reading as a number from 0.00 to ${buretteCm3.toFixed(2)}.`);
      return;
    }
    onRecord(which === "initial" ? lab.initial_row : lab.final_row, run.column, typed.trim());
    setSaid(`Recorded ${typed.trim()} cm³ as the ${which} reading, ${run.name}.`);
    onEvent?.(which);
    setProblem("");
    setTyped("");
  };
  const cell = (row: number) => (table[row]?.[run.column] ?? "").trim();

  const y = (cm3: number) => tube.zero + cm3 * tube.perCm3;
  const bottom = y(buretteCm3) + 12;
  const whole = Array.from({ length: buretteCm3 + 1 }, (_, i) => i);
  // The flask's liquid stands a little higher as acid is added.
  const depth = flask.base ? 16 + Math.min(14, flask.drops / 60) : 0;
  const acid = liquid("acid");
  const glass = { fill: "none", stroke: ink.muted, strokeWidth: 1.6, strokeLinejoin: "round", strokeLinecap: "round" } as const;
  const described = `A burette clamped above a conical flask on a white tile. ${level === null ? "The burette is empty." : "The burette holds acid."} ` +
    `${seen(lab, flask)} The tap is ${bench.tap === "closed" ? "closed" : bench.tap === "open" ? "open" : "letting acid through drop by drop"}.`;

  const mid = lens.h / 2;
  const tenths = level === null ? [] : Array.from({ length: 25 }, (_, i) => Math.round(level * 10) - 12 + i)
    .filter((t) => t >= 0 && t <= buretteCm3 * 10);
  const ly = (t: number) => mid + (t / 10 - (level ?? 0)) * lens.tenth * 10;
  const magnified = level === null ? "Magnified view of the burette: it is empty."
    : "Magnified view of the burette at the meniscus. Each small division is 0.1 cm³ and the numbers increase downwards. Read the mark level with the bottom of the meniscus.";

  return (
    <View style={kit.bench}>
      {/* The burette and its magnified meniscus side by side, as one looks
          from the apparatus to the lens and back. */}
      <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
        <View style={{ flex: 1.15 }}>
          <Drawing w={W} h={H} label={described}>
            <Rect x={0} y={0} width={W} height={H} fill={ink.surface} />
            <Rect x={0} y={H - 12} width={W} height={12} fill={ink.top} />
            <Rect x={8} y={H - 24} width={74} height={12} rx={3} fill={ink.metal} />
            <Rect x={30} y={18} width={7} height={H - 42} rx={2} fill={ink.metal} />
            <Rect x={24} y={150} width={19} height={16} rx={3} fill={ink.metalDark} />
            <Rect x={37} y={155} width={tube.x - tube.half - 37} height={6} rx={2} fill={ink.metal} />
            <Rect x={tube.x - tube.half - 4} y={150} width={tube.half * 2 + 8} height={16} rx={3} fill={ink.metalDark} />
            {level !== null ? (
              <G>
                <Rect x={tube.x - tube.half + 1} y={y(level)} width={tube.half * 2 - 2} height={bottom - y(level)} fill={acid.fill} opacity={acid.opacity} />
                <Path d={`M ${tube.x - tube.half + 1} ${bottom} L ${tube.x + tube.half - 1} ${bottom} L ${tube.x + 2} ${bottom + 14} L ${tube.x + 2} ${bottom + 44} L ${tube.x - 2} ${bottom + 44} L ${tube.x - 2} ${bottom + 14} Z`}
                  fill={acid.fill} opacity={acid.opacity} />
              </G>
            ) : null}
            <Path d={`M ${tube.x - tube.half} 26 L ${tube.x - tube.half} ${bottom} L ${tube.x - 3} ${bottom + 14} L ${tube.x - 3} ${bottom + 44} M ${tube.x + tube.half} 26 L ${tube.x + tube.half} ${bottom} L ${tube.x + 3} ${bottom + 14} L ${tube.x + 3} ${bottom + 44}`} {...glass} />
            {whole.map((v) => (
              <G key={v}>
                <Line x1={tube.x - tube.half} x2={tube.x - tube.half + (v % 5 === 0 ? 9 : 5)} y1={y(v)} y2={y(v)} stroke={ink.muted} strokeWidth={0.8} />
                {v % 10 === 0 ? <SvgText x={tube.x + tube.half + 5} y={y(v) + 4} fontSize={11} fill={ink.subtle}>{String(v)}</SvgText> : null}
              </G>
            ))}
            <Rect x={tube.x - 13} y={bottom + 18} width={26} height={7} rx={3} fill={ink.primary}
              transform={bench.tap === "closed" ? undefined : `rotate(90 ${tube.x} ${bottom + 21.5})`} testID="tap" />
            {bench.tap === "open" ? <Line x1={tube.x} x2={tube.x} y1={bottom + 44} y2={H - 38} stroke="#9cc9e8" strokeWidth={1.6} /> : null}
            {bench.tap === "slow" ? <Circle cx={tube.x} cy={bottom + 52} r={2.6} fill="#9cc9e8" stroke={ink.muted} strokeWidth={0.5} /> : null}
            <Rect x={tube.x - 62} y={H - 20} width={124} height={8} rx={2} fill="#fff" stroke={ink.strong} strokeWidth={1} />
            {flask.base ? (
              <Path d={`M ${tube.x - 38 + (depth * 26) / 62} ${H - 22 - depth} L ${tube.x + 38 - (depth * 26) / 62} ${H - 22 - depth} L ${tube.x + 38} ${H - 22} L ${tube.x - 38} ${H - 22} Z`}
                fill={liquid(hue).fill} opacity={liquid(hue).opacity} testID="flask-liquid" />
            ) : null}
            <Path d={`M ${tube.x - 12} ${H - 106} L ${tube.x - 12} ${H - 84} L ${tube.x - 38} ${H - 22} L ${tube.x + 38} ${H - 22} L ${tube.x + 12} ${H - 84} L ${tube.x + 12} ${H - 106}`} {...glass} />
            <SvgText x={tube.x + 46} y={H - 50} fontSize={12} fontWeight="600" fill={ink.muted}>{lab.base_name.split(" ")[0]}</SvgText>
            <SvgText x={tube.x + 22} y={40} fontSize={12} fontWeight="600" fill={ink.muted}>{lab.acid_name.split(" ")[0]}</SvgText>
          </Drawing>
        </View>
        <Pointed on={focus === "reading"} style={{ flex: 1 }}>
          <View style={{ gap: 4 }}>
            <Drawing w={lens.w} h={lens.h} label={magnified}>
              <Rect x={0} y={0} width={lens.w} height={lens.h} fill={ink.surface} />
              {level !== null ? (
                <Path d={`M ${lens.left} ${mid - 8} Q ${(lens.left + lens.right) / 2} ${mid + 8} ${lens.right} ${mid - 8} L ${lens.right} ${lens.h} L ${lens.left} ${lens.h} Z`}
                  fill={acid.fill} opacity={acid.opacity} />
              ) : null}
              {tenths.map((t) => (
                <G key={t}>
                  <Line x1={lens.left} x2={lens.left + (t % 10 === 0 ? 44 : t % 5 === 0 ? 32 : 20)} y1={ly(t)} y2={ly(t)}
                    stroke={t % 10 === 0 ? ink.text : ink.muted} strokeWidth={t % 10 === 0 ? 1.4 : 0.8} />
                  {t % 10 === 0 ? <SvgText x={lens.right + 10} y={ly(t) + 6} fontSize={18} fontWeight="600" fill={ink.text}>{String(t / 10)}</SvgText> : null}
                </G>
              ))}
              {level !== null ? <Path d={`M ${lens.left} ${mid - 8} Q ${(lens.left + lens.right) / 2} ${mid + 8} ${lens.right} ${mid - 8}`} fill="none" stroke={ink.text} strokeWidth={1.6} testID="meniscus" /> : null}
              <Path d={`M ${lens.left} 0 L ${lens.left} ${lens.h} M ${lens.right} 0 L ${lens.right} ${lens.h}`} {...glass} />
              {level === null ? <SvgText x={lens.w / 2} y={mid} textAnchor="middle" fontSize={14} fontWeight="600" fill={ink.muted}>Empty</SvgText> : null}
            </Drawing>
            <Text style={[kit.note, { fontSize: 12.5, textAlign: "center" }]}>The meniscus, magnified. One small division is 0.1 cm³.</Text>
          </View>
        </Pointed>
      </View>

      <Pointed on={focus === "setup"}>
        <View style={{ gap: 8 }}>
          <Label>Set up</Label>
          <Button kind={level === null || empty ? "primary" : "outline"} label="Fill the burette" testID="titration-fill"
            onPress={() => { act(fill); setSaid("The burette is filled to the zero mark and its jet is full."); onEvent?.("fill"); }} />
          <Button kind={!flask.base && level !== null ? "primary" : "outline"} label={`Pipette ${lab.pipette_cm3.toFixed(1)} cm³ into a clean flask`} testID="titration-pipette"
            onPress={() => { act(pipette); setSaid(`${lab.pipette_cm3.toFixed(1)} cm³ of ${lab.base_name} is in a clean flask.`); onEvent?.("pipette"); }} />
          <Button kind={flask.base && !flask.indicator ? "primary" : "outline"} label={`Add 2 drops of ${indicator}`} disabled={!flask.base || flask.indicator}
            onPress={() => { act(addIndicator); setSaid(`Two drops of ${indicator} added.`); onEvent?.("indicator"); }} testID="titration-indicator" />
          <BenchNote text={`Burette: ${lab.acid_name}. Flask: ${lab.base_name}.`} />
        </View>
      </Pointed>

      <Pointed on={focus === "tap"}>
        <View style={{ gap: 8 }}>
          <Label>Tap</Label>
          {/* The tap only opens over a flask ready to titrate; the choice
              is refused rather than greyed, which the app's segmented
              control cannot show. */}
          <Segmented value={bench.tap} options={taps} onChange={(v) => { if (v === "closed" || canRun(bench)) act((b) => setTap(b, v)); }} />
          <Button icon="plus" label="One drop" disabled={!canRun(bench)} onPress={() => act(oneDrop)} style={{ alignSelf: "flex-start" }} testID="titration-drop" />
          {!canRun(bench) ? <BenchNote text="The tap opens once the burette is filled and the flask has its base and indicator." /> : null}
          <Text style={[kit.said, { fontWeight: "600" }]} testID="flask-seen">{seen(lab, flask)}</Text>
          {empty ? <Text style={{ color: colors.dangerFg }} accessibilityRole="alert">The burette has run down to its last mark. This titration is spoiled: refill and start it again with a fresh portion.</Text> : null}
        </View>
      </Pointed>

      <Pointed on={focus === "reading"}>
        <View style={{ gap: 8 }}>
          <Label>Titration</Label>
          <Segmented value={String(at)} onChange={(v) => { setAt(Number(v)); setSaid(""); setProblem(""); }}
            options={runs.map((r, i) => [String(i), r.name] as [string, string])} />
          <Label>Burette reading</Label>
          <View style={kit.row}>
            <View style={[kit.row, { flexWrap: "nowrap" }]}>
              <ReadingInput value={typed} onChange={(v) => { setTyped(v); setProblem(""); }} invalid={!!problem} />
              <Text style={kit.unit}>cm³</Text>
            </View>
          </View>
          <View style={kit.row}>
            <Button kind="outline" small label="Record as initial" disabled={typed.trim() === ""} onPress={() => record("initial")} testID="titration-initial" />
            <Button kind="primary" small label="Record as final" disabled={typed.trim() === ""} onPress={() => record("final")} testID="titration-final" />
          </View>
          {problem ? <Text style={{ color: colors.dangerFg }} accessibilityRole="alert">{problem}</Text> : null}
          <BenchNote text={`${run.name}: initial ${cell(lab.initial_row) || "not recorded"}, final ${cell(lab.final_row) || "not recorded"}.`} />
        </View>
      </Pointed>
      <Said text={said} />
    </View>
  );
};


function ReadingInput({ value, onChange, invalid }: { value: string; onChange: (v: string) => void; invalid: boolean }) {
  const kit = useKit();
  const colors = useColors();
  const scheme = useScheme();
  return (
    <TextInput value={value} onChangeText={onChange} keyboardType="decimal-pad" inputAccessoryViewID={doneBar} accessibilityLabel="Burette reading" testID="titration-reading"
      style={[kit.input, invalid ? { borderColor: colors.dangerBd, backgroundColor: colors.dangerBg } : null]}
      selectionColor={colors.primary} keyboardAppearance={scheme} />
  );
}
