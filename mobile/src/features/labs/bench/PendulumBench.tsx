// The simple pendulum, worked by hand (web/src/labs/PendulumBench.tsx): set
// a length, release the bob, time the oscillations with the stopwatch,
// record the time in the table. The bob moves as a real one does
// (pendulum.ts, the server's own period); the only error in a reading is
// the learner's own thumb on the stopwatch, which is the error the
// experiment is about.
import { useMemo, useState } from "react";
import { Switch, Text, View } from "react-native";
import { Circle, G, Line, Rect, Text as SvgText } from "react-native-svg";

import { Button, Segmented } from "@/components/ui";
import { plainMath } from "@/features/shared/plainMath";
import { makeStyles, useColors } from "@/lib/theme";
import { BenchNote, Drawing, ink, useKit, Label, Said } from "./kit";
import { advance, angleAt, catchBob, counted, lengthsOf, newBench, period, reading, release, resetWatch, startWatch, stopWatch, stopwatch,
  timesCount, type Bench } from "./pendulum";
import { Pointed, PointRing } from "./Pointed";
import type { Bench as BenchOf } from "./types";
import { useTicker } from "./useTicker";

const W = 320;
const H = 400;
const pivot = { x: 196, y: 52 };
const drop = 292; // how far down the longest thread reaches

const speeds: [string, string][] = [["1", "1×"], ["2", "2×"], ["4", "4×"]];

export const PendulumBench: BenchOf<"pendulum"> = ({ practical, lab, table, onRecord, focus, onEvent }) => {
  const kit = useKit();
  const colors = useColors();
  const pb = usePb();
  const lengths = useMemo(() => lengthsOf(practical, lab), [practical, lab]);
  const [at, setAt] = useState(0);
  const [bench, setBench] = useState<Bench>(() => newBench(performance.now()));
  const [count, setCount] = useState(true);
  const [said, setSaid] = useState("");

  const moving = bench.released !== null || bench.started !== null;
  useTicker(moving, () => performance.now(), (wall) => setBench((b) => advance(b, wall)));

  const length = lengths[at];
  if (!length) return null;
  const unit = lab.length_unit;
  const T = period(length.metres, lab.g, lab.amplitude_deg);
  // Whatever is pressed happens at the moment it is pressed, not at the
  // last frame drawn: a stopwatch is only as good as its button.
  const act = (change: (b: Bench) => Bench) => setBench((b) => change(advance(b, performance.now())));

  const longest = Math.max(1, ...lengths.map((l) => l.metres));
  const px = drop / longest;
  const theta = bench.released === null ? 0 : angleAt(bench.time - bench.released, T, lab.amplitude_deg);
  const bob = { x: pivot.x + length.metres * px * Math.sin(theta), y: pivot.y + length.metres * px * Math.cos(theta) };
  const shown = stopwatch(bench);
  const running = bench.started !== null;
  const swinging = bench.released !== null;
  const recorded = (row: number) => (table[row]?.[lab.time_column] ?? "").trim();
  const name = `l = ${plainMath(length.shown)} ${unit}`;
  // The table asks for the time of so many oscillations: a time that is not
  // for that many is not taken, and she is told why.
  const n = lab.oscillations;
  const stopped = !running && shown > 0;
  const fits = stopped && timesCount(bench, T, n);
  const about = Math.round(shown / T);
  const why = !stopped || fits ? "" : about < n
    ? `That time covers about ${about} of the ${n} oscillations. Press Reset, start again, and stop the watch at the end of the ${n}th.`
    : `That time covers about ${about} oscillations, more than ${n}. Press Reset, start again, and stop the watch at the end of the ${n}th.`;

  const choose = (i: number) => {
    setAt(i);
    setSaid("");
    act((b) => resetWatch(catchBob(b)));
    onEvent?.("length");
  };
  // Stopped on the bench as it stands at this moment, so the guide is told
  // at once whether the time is one to record.
  const stop = () => {
    const next = stopWatch(advance(bench, performance.now()));
    setBench(next);
    if (timesCount(next, T, n)) onEvent?.("timed");
  };
  const record = () => {
    const value = reading(shown);
    onRecord(length.row, lab.time_column, value);
    setSaid(`Recorded ${value} s for ${name}.`);
    onEvent?.("record");
    if (lengths.every((l) => l === length || recorded(l.row))) onEvent?.("complete");
  };

  const marks = Array.from({ length: 11 }, (_, i) => i);
  const top = longest * (unit === "cm" ? 100 : 1);
  const described = `A simple pendulum: a bob on a thread ${plainMath(length.shown)} ${unit} long, hanging from a clamp beside a metre rule. ` +
    (swinging ? "The bob is swinging." : "The bob is at rest.");

  return (
    <View style={kit.bench}>
      <Drawing w={W} h={H} label={described} maxWidth={330}>
        <Rect x={0} y={0} width={W} height={H} fill={ink.surface} />
        {/* The bench top, the stand, the clamp and its split cork. */}
        <Rect x={0} y={H - 14} width={W} height={14} fill={ink.top} />
        <Rect x={26} y={H - 26} width={132} height={12} rx={3} fill={ink.metal} />
        <Rect x={52} y={22} width={7} height={H - 48} rx={2} fill={ink.metal} />
        <Rect x={46} y={36} width={19} height={16} rx={3} fill={ink.metalDark} />
        <Rect x={59} y={41} width={pivot.x - 72} height={6} rx={2} fill={ink.metal} />
        <Rect x={pivot.x - 14} y={36} width={28} height={16} rx={3} fill={ink.cork} />
        <Line x1={pivot.x} x2={pivot.x} y1={36} y2={52} stroke="#3a2a00" strokeWidth={1} />
        {/* The metre rule, zero at the point of suspension. */}
        <Rect x={262} y={pivot.y} width={22} height={drop} fill={ink.goldTint} stroke={ink.goldInk} strokeWidth={1} />
        {marks.map((i) => {
          const y = pivot.y + (drop * i) / 10;
          return (
            <G key={i}>
              <Line x1={262} x2={i % 2 === 0 ? 274 : 269} y1={y} y2={y} stroke={ink.goldInk} strokeWidth={1} />
              {i % 2 === 0 && i > 0 ? <SvgText x={290} y={y + 4} fontSize={11} fill={ink.subtle}>{String(Number(((top * i) / 10).toPrecision(3)))}</SvgText> : null}
            </G>
          );
        })}
        <SvgText x={273} y={pivot.y - 8} textAnchor="middle" fontSize={11} fill={ink.subtle}>{unit}</SvgText>
        {/* Where the bob hangs at rest, and how long the thread is. */}
        <Line x1={pivot.x} x2={pivot.x} y1={pivot.y} y2={pivot.y + length.metres * px + 26} stroke={ink.strong} strokeWidth={1} strokeDasharray="3 4" />
        <Line x1={pivot.x + 22} x2={262} y1={pivot.y + length.metres * px} y2={pivot.y + length.metres * px} stroke={ink.strong} strokeWidth={1} strokeDasharray="3 4" />
        <PointRing on={focus === "bob" && !swinging} cx={bob.x} cy={bob.y} r={20} />
        <Line x1={pivot.x} x2={bob.x} y1={pivot.y} y2={bob.y} stroke={ink.text} strokeWidth={1.4} />
        <Circle cx={bob.x} cy={bob.y} r={12} fill={ink.primary} stroke={ink.text} strokeWidth={1} testID="bob" />
        <Circle cx={bob.x - 4} cy={bob.y - 4} r={3} fill="#fff" opacity={0.45} />
        <SvgText x={pivot.x - 16} y={pivot.y + (length.metres * px) / 2} textAnchor="end" fontSize={13} fontWeight="600" fill={ink.text}>{name}</SvgText>
      </Drawing>

      <Pointed on={focus === "length"}>
        <View style={{ gap: 8 }}>
          <Label>Length of the pendulum</Label>
          <Segmented value={String(at)} onChange={(v) => choose(Number(v))}
            options={lengths.map((l, i) => [String(i), `${plainMath(l.shown)}${recorded(l.row) ? " ✓" : ""}`] as [string, string])} />
          <Text style={kit.note}>{`Lengths in ${unit}. A tick: its time is recorded.`}</Text>
        </View>
      </Pointed>

      <Pointed on={focus === "bob" && !swinging}>
        <Button kind="outline" icon={swinging ? "pause" : "play"} label={swinging ? "Catch the bob" : "Release the bob"}
          onPress={() => { act(swinging ? catchBob : release); if (!swinging) onEvent?.("release"); }} testID="pendulum-release" />
      </Pointed>

      <Pointed on={focus === "watch"}>
        <View style={pb.watch}>
          <Label>Stopwatch</Label>
          <Text style={pb.face} accessibilityRole="timer" accessibilityLabel={`Stopwatch: ${reading(shown)} seconds`}>
            {reading(shown)}<Text style={pb.unit}> s</Text>
          </Text>
          <View style={kit.row}>
            <Button kind={running ? "danger" : "primary"} icon={running ? "pause" : "play"} label={running ? "Stop" : "Start"} style={{ flex: 1 }}
              onPress={() => { if (running) stop(); else { act(startWatch); onEvent?.("started"); } }} testID="watch-startstop" />
            <Button icon="reset" label="Reset" disabled={running || shown === 0} onPress={() => act(resetWatch)} />
          </View>
          {count ? (
            <Text style={kit.note}>{`Oscillations since Start: ${swinging || shown > 0 ? counted(bench, T) : 0} of ${lab.oscillations}`}</Text>
          ) : null}
        </View>
      </Pointed>

      <View style={pb.switchRow}>
        <View style={{ flex: 1 }}>
          <Text style={pb.switchTitle}>Count for me</Text>
          <Text style={kit.note}>Turn it off to count the oscillations yourself, as in the laboratory.</Text>
        </View>
        <Switch value={count} onValueChange={setCount} accessibilityLabel="Count for me" trackColor={{ true: colors.primary, false: colors.borderStrong }} />
      </View>

      <View style={{ gap: 8 }}>
        <Label>Speed</Label>
        <Segmented value={String(bench.speed)} onChange={(v) => act((b) => ({ ...b, speed: Number(v) }))} options={speeds} />
        <BenchNote text="Faster, the stopwatch runs faster too: the reading is the same, but your hand is no quicker." />
      </View>

      <Pointed on={focus === "record" && fits}>
        <Button kind="primary" icon="check" disabled={!fits} onPress={record} testID="pendulum-record"
          label={fits ? `Record ${reading(shown)} s for ${name}` : `Record the time for ${name}`} />
      </Pointed>
      <Said text={why} why />
      <Said text={said} />
    </View>
  );
};

const usePb = makeStyles((colors) => ({
  watch: { gap: 10, padding: 14, borderRadius: 14, backgroundColor: colors.well },
  face: { fontSize: 40, fontWeight: "700", color: colors.text, fontVariant: ["tabular-nums"] },
  unit: { fontSize: 18, fontWeight: "400", color: colors.subtle },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  switchTitle: { color: colors.text, fontSize: 15.5, fontWeight: "700" },
}));
