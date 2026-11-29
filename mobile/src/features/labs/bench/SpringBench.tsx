// The loaded spring set oscillating on the phone (the website's
// web/src/labs/SpringBench.tsx, drawn with react-native-svg): choose the
// load, set the pin level with the pointer at rest, pull the hanger down and
// let it go, and time the oscillations with the stopwatch from a pass of the
// pin to the twentieth pass after it. What is wrong in a time is the
// learner's own: their thumb, their count, a pull too deep for the load (the
// hanger jumps off its hook) or too hard for the spring (it passes its
// elastic limit and is softer from then on). The rules are spring.ts, the
// server's own sums.
import { useMemo, useState } from "react";
import { Switch, Text, View } from "react-native";
import { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { Button, Segmented } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { paint } from "./apparatus";
import { pointed } from "./guide";
import { BenchNote, Drawing, ink, useKit, Label, Said } from "./kit";
import { Pointed, PointRing } from "./Pointed";
import { Slide } from "./Slide";
import { counted, displacement, hold, leavesAt, letGo, loadsOf, newRun, period, pullMaxCm, pullN, pullStepCm, reading, reset, restAt, ruleCm, slottedFor,
  start, staticCm, stiffness, stop, stopwatch, tick, timesAbout, type Run, type SpringLab } from "./spring";
import type { BenchProps } from "./types";
import { useBenchEvent } from "./useBenchEvent";
import { useTicker } from "./useTicker";

// The website's measurements.
const W = 300;
const H = 380;
const rule = { x: 214, top: 44, px: 5.6 };
const spring = { x: 128, top: 44 };
const rod = { x: 44, w: 7 };
const near = { w: 120, h: 240, px: 24 };
// The pin keeps its own colours (spring.css): a brass head on a steel pin.
const pinHead = { fill: "#e7b416", stroke: "#6b5308", strokeWidth: 1 };

const speeds: [string, string][] = [["1", "1×"], ["2", "2×"], ["4", "4×"]];

export function SpringBench({ practical, lab, table, onRecord, focus, onEvent, now = () => performance.now() }: BenchProps<SpringLab> & {
  /** The wall clock, in milliseconds: the tests hand in their own. */
  now?: () => number;
}) {
  const kit = useKit();
  const colors = useColors();
  const sb = useSb();
  const loads = useMemo(() => loadsOf(practical, lab), [practical, lab]);
  const [at, setAt] = useState(0);
  const [run, setRun] = useState<Run>(() => newRun(now()));
  // The most the spring has ever been pulled with, in newtons.
  const [most, setMost] = useState(0);
  const [pullSteps, setPullSteps] = useState(0);
  const first = loads[0];
  // The pin starts below the first load's rest: it is set level by hand.
  const [pin, setPin] = useState(() => (first ? restAt(lab, first.kg, lab.spring_constant) + 5 : lab.zero_cm));
  const [count, setCount] = useState(true);
  const [said, setSaid] = useState("");

  const swinging = run.released !== null;
  const running = run.started !== null;
  const clock = useTicker(swinging || running, now, (wall) => setRun((r) => tick(r, wall)));

  const load = loads[at];
  const k = stiffness(lab, most);
  const kg = load?.kg ?? 0;
  const T = period(k, kg, lab.spring_mass_g / 1000);
  const pull = pullSteps * pullStepCm;
  const rest = restAt(lab, kg, k);
  const since = run.released === null ? 0 : run.time - run.released;
  const leaves = leavesAt(pull, staticCm(lab, kg, k), T);
  const off = swinging && leaves !== null && since >= leaves;
  useBenchEvent(onEvent, off ? `off at ${run.released}` : null, "off_hook");

  if (!load) return null;
  // Whatever is pressed happens at the moment it is pressed.
  const act = (change: (r: Run) => Run) => setRun((r) => change(tick(r, clock.current())));
  const shown = stopwatch(run);
  const n = lab.oscillations;
  const tally = counted(run, pull, pin - rest, T);
  const stopped = !running && shown > 0;
  const fits = stopped && !off && timesAbout(run, T, n);
  const about = Math.round(shown / T);
  const why = !stopped || fits || off ? "" : `That time covers about ${about} oscillations, not ${n}. Press Reset and time ${n} again.`;
  const recorded = (row: number) => (table[row]?.[lab.time_column] ?? "").trim();
  const name = `m = ${load.shown} ${lab.mass_unit}`;

  const choose = (i: number) => {
    setAt(i);
    setPullSteps(0);
    setSaid("");
    act((r) => reset(hold(r)));
    onEvent?.("load");
  };
  const pullTo = (steps: number) => {
    const force = pullN(lab, kg, k, steps * pullStepCm);
    if (force > most) {
      if (most <= lab.limit_n && force > lab.limit_n) onEvent?.("overstretched");
      setMost(force);
    }
    if (swinging) act(hold);
    setPullSteps(steps);
    setSaid("");
    if (steps > 0) onEvent?.("pull");
  };
  const putBack = () => {
    act(hold);
    setPullSteps(0);
  };
  const stopWatch = () => {
    const next = stop(tick(run, clock.current()));
    setRun(next);
    if (timesAbout(next, T, n)) onEvent?.("timed");
  };
  const record = () => {
    const value = reading(shown);
    onRecord(load.row, lab.time_column, value);
    setSaid(`Recorded ${value} s for ${name}.`);
    onEvent?.("record");
    if (loads.every((l) => l === load || recorded(l.row))) onEvent?.("complete");
  };

  const pointer = off ? lab.zero_cm : rest + (swinging ? displacement(pull, since, T) : pull);
  const y = (cm: number) => rule.top + cm * rule.px;
  const py = y(pointer);
  const coils = 14;
  const bottom = py - 14;
  const zig = Array.from({ length: coils * 2 + 1 }, (_, i) => {
    const yy = spring.top + 10 + ((bottom - spring.top - 10) * i) / (coils * 2);
    return `${i === 0 ? "M" : "L"} ${spring.x + (i === 0 || i === coils * 2 ? 0 : i % 2 === 0 ? -11 : 11)} ${yy.toFixed(2)}`;
  }).join(" ");
  const slotted = slottedFor(lab, kg);
  const rodLen = 12 + slotted * 7;
  const hangerTop = off ? H - 12 - 5 - rodLen : py + 7;
  const pinY = y(pin);
  const described = `A spiral spring hanging from a clamp beside a half-metre rule, with a pointer at its lower end, a pin clamped beside it, and ${load.shown} ${lab.mass_unit} on its hanger. ` +
    (off ? "The hanger has jumped off the hook and lies on the bench." : swinging ? "The load is oscillating up and down." : pull > 0 ? "The hanger is held pulled down." : "The load is at rest.");
  const ny = (cm: number) => near.h / 2 + (cm - pin) * near.px;
  const nearPointer = ny(pointer);
  const nearMarks = Array.from({ length: 101 }, (_, i) => Math.floor(pin - 5) + i / 10).filter((cm) => ny(cm) >= 0 && ny(cm) <= near.h);
  const nearSays = off ? "The hanger is off the hook." : Math.abs(pointer - pin) < 0.05 ? "The pointer is level with the pin."
    : pointer < pin ? "The pointer is above the pin." : "The pointer is below the pin.";

  return (
    <View style={kit.bench}>
      <View style={sb.stageRow}>
        <View style={[kit.stage, { flex: 1.65 }]}>
          <Drawing w={W} h={H} label={described} testID="spring-drawing">
            <Rect x={0} y={H - 12} width={W} height={12} {...paint.top} />
            <Rect x={22} y={H - 24} width={120} height={12} rx={3} {...paint.metal} />
            <Rect x={rod.x} y={20} width={rod.w} height={H - 44} rx={2} {...paint.metal} />
            <Rect x={38} y={30} width={19} height={16} rx={3} {...paint.metalDark} />
            <Rect x={51} y={35} width={spring.x - 51 + 14} height={6} rx={2} {...paint.metal} />
            <Rect x={rule.x} y={rule.top} width={24} height={ruleCm * rule.px} {...paint.rule} />
            {Array.from({ length: ruleCm + 1 }, (_, i) => (
              <G key={i}>
                <Line x1={rule.x} x2={rule.x + (i % 10 === 0 ? 14 : i % 5 === 0 ? 10 : 5)} y1={y(i)} y2={y(i)} {...paint.ruleMark} />
                {i % 10 === 0 ? <SvgText x={rule.x + 30} y={y(i) + 3.5} {...paint.ruleNumber} fontSize={12}>{String(i)}</SvgText> : null}
              </G>
            ))}
            <SvgText x={rule.x + 12} y={rule.top - 8} textAnchor="middle" {...paint.ruleNumber} fontSize={12}>cm</SvgText>
            {/* The pin in its clamp on the stand: the fiducial mark. */}
            <Rect x={rod.x - 4} y={pinY - 6} width={rod.w + 8} height={12} rx={2} {...paint.metalDark} />
            <Line x1={rod.x + rod.w + 4} x2={spring.x - 18} y1={pinY} y2={pinY} stroke={ink.text} strokeWidth={1.6} strokeLinecap="round" testID="pin" />
            <Circle cx={rod.x + rod.w + 6} cy={pinY} r={3.2} {...pinHead} />
            <Path d={zig} {...paint.spring} />
            <Line x1={spring.x} x2={spring.x} y1={spring.top} y2={spring.top + 10} {...paint.spring} />
            <Path d={`M ${spring.x} ${bottom} V ${py + 2} q 0 5 -5 5`} fill="none" stroke={ink.text} strokeWidth={1.6} />
            <Line x1={spring.x} x2={rule.x + 4} y1={py} y2={py} {...paint.pointer} testID="pointer" />
            <PointRing on={focus === "hanger" && !swinging} cx={spring.x} cy={hangerTop + rodLen / 2} r={26} />
            <G transform={off ? "translate(50 0)" : undefined}>
              <Line x1={spring.x} x2={spring.x} y1={hangerTop} y2={hangerTop + rodLen} {...paint.thread} />
              <Path d={`M ${spring.x} ${hangerTop} q 0 -6 5 -6`} fill="none" stroke={ink.text} strokeWidth={1.6} />
              {Array.from({ length: slotted }, (_, i) => (
                <Rect key={i} x={spring.x - 14} y={hangerTop + rodLen - (i + 1) * 7} width={28} height={6} rx={1.5} {...paint.mass} />
              ))}
              <Rect x={spring.x - 16} y={hangerTop + rodLen} width={32} height={5} rx={1} {...paint.metalDark} />
            </G>
          </Drawing>
        </View>
        <Pointed on={pointed(focus, "pin")} style={{ flex: 1 }}>
          <View style={kit.stage}>
            <Drawing w={near.w} h={near.h} label={`The pin and the pointer, close up. ${nearSays}`} testID="spring-near">
              <Rect x={0} y={0} width={near.w} height={near.h} fill={ink.goldTint} />
              {nearMarks.map((cm) => {
                const whole = Math.abs(cm - Math.round(cm)) < 1e-6;
                const half = Math.abs(cm * 2 - Math.round(cm * 2)) < 1e-6;
                return <Line key={cm.toFixed(1)} x1={near.w - 4} x2={near.w - (whole ? 22 : half ? 16 : 10)} y1={ny(cm)} y2={ny(cm)} {...paint.ruleMark} />;
              })}
              <Line x1={0} x2={48} y1={near.h / 2} y2={near.h / 2} stroke={ink.text} strokeWidth={3} strokeLinecap="round" />
              <Circle cx={4} cy={near.h / 2} r={5} {...pinHead} />
              {!off ? (
                <G>
                  <Line x1={64} x2={64} y1={0} y2={nearPointer - 6} {...paint.spring} strokeWidth={3} />
                  <Line x1={54} x2={near.w - 4} y1={nearPointer} y2={nearPointer} {...paint.pointer} strokeWidth={3.5} />
                  <Line x1={64} x2={64} y1={nearPointer} y2={near.h} {...paint.thread} />
                </G>
              ) : null}
            </Drawing>
          </View>
        </Pointed>
      </View>
      <BenchNote text="The pin and the pointer, close up, beside the stand." />

      <Pointed on={pointed(focus, "masses")}>
        <View style={sb.group}>
          <Label>Load on the spring</Label>
          <Segmented value={String(at)} onChange={(v) => choose(Number(v))}
            options={loads.map((l, i) => [String(i), `${l.shown}${recorded(l.row) ? " ✓" : ""}`] as [string, string])} />
          <Text style={kit.note}>{`Loads in ${lab.mass_unit}. A tick: its time is recorded.`}</Text>
        </View>
      </Pointed>

      <Pointed on={pointed(focus, "pin")}>
        <Button kind="outline" label="Set the pin level with the pointer" disabled={swinging || pull > 0}
          onPress={() => { setPin(rest); onEvent?.("pin"); }} testID="spring-pin" />
      </Pointed>

      <Pointed on={pointed(focus, "hanger")}>
        <View style={sb.group}>
          <Slide id="lab-pull" label={`Pull the hanger down: ${pull.toFixed(1)} cm`} value={pullSteps} max={pullMaxCm / pullStepCm} onChange={pullTo}
            less="Pull: a little less" more="Pull: a little more" lessIcon="up" moreIcon="down"
            says={pull === 0 ? "Not pulled" : `Held ${pull.toFixed(1)} cm below its rest position`} />
          {off
            ? <Button kind="outline" icon="reset" label="Hang the hanger back on" onPress={putBack} testID="spring-hang" />
            : <Button kind="outline" icon={swinging ? "pause" : "play"} label={swinging ? "Stop the hanger" : "Release the hanger"}
                disabled={!swinging && pull === 0} onPress={swinging ? putBack : () => { act(letGo); onEvent?.("release"); }} testID="spring-release" />}
        </View>
      </Pointed>

      <Pointed on={pointed(focus, "watch")}>
        <View style={sb.watch}>
          <Label>Stopwatch</Label>
          <Text style={sb.face} accessibilityRole="timer" accessibilityLabel={`Stopwatch: ${reading(shown)} seconds`}>
            {reading(shown)}<Text style={sb.unit}> s</Text>
          </Text>
          <View style={kit.row}>
            <Button kind={running ? "danger" : "primary"} icon={running ? "pause" : "play"} label={running ? "Stop" : "Start"} style={{ flex: 1 }}
              onPress={() => { if (running) stopWatch(); else { act(start); onEvent?.("started"); } }} testID="watch-startstop" />
            <Button icon="reset" label="Reset" disabled={running || shown === 0} onPress={() => act(reset)} />
          </View>
          {count ? <Text style={kit.note} testID="spring-tally">{`Passes of the pin going down since Start: ${tally} of ${n}`}</Text> : null}
        </View>
      </Pointed>

      <View style={sb.switchRow}>
        <View style={{ flex: 1 }}>
          <Text style={sb.switchTitle}>Count for me</Text>
          <Text style={kit.note}>Turn it off to count the passes of the pin yourself.</Text>
        </View>
        <Switch value={count} onValueChange={setCount} accessibilityLabel="Count for me" trackColor={{ true: colors.primary, false: colors.borderStrong }} />
      </View>

      <View style={sb.group}>
        <Label>Speed</Label>
        <Segmented value={String(run.speed)} onChange={(v) => act((r) => ({ ...r, speed: Number(v) }))} options={speeds} />
        <BenchNote text="Faster, the stopwatch runs faster too: your hand is no quicker." />
      </View>

      <Pointed on={focus === "record" && fits}>
        <Button kind="primary" icon="check" disabled={!fits} onPress={record} testID="spring-record"
          label={fits ? `Record ${reading(shown)} s for ${name}` : `Record the time for ${name}`} />
      </Pointed>
      <Said text={why} why />
      <Button icon="reset" label="Fit a new spring" style={{ alignSelf: "flex-start" }}
        onPress={() => { setMost(0); act((r) => reset(hold(r))); setPullSteps(0); setSaid("A new spring of the same kind is on the clamp."); }} />
      <Said text={said} />
    </View>
  );
}

const useSb = makeStyles((colors) => ({
  stageRow: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  group: { gap: 8 },
  watch: { gap: 10, padding: 14, borderRadius: 14, backgroundColor: colors.well },
  face: { fontSize: 40, fontWeight: "700", color: colors.text, fontVariant: ["tabular-nums"] },
  unit: { fontSize: 18, fontWeight: "400", color: colors.subtle },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  switchTitle: { color: colors.text, fontSize: 15.5, fontWeight: "700" },
}));
