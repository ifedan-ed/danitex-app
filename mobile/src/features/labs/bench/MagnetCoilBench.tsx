// The magnet and the coil on the phone (the website's web/src/labs/
// MagnetCoilBench.tsx, drawn with react-native-svg): set the
// galvanometer's zero, find which way a current turns it with the cell and
// its high resistance, push the magnet in and pull it out, and stop the
// needle at its furthest swing to read it. The needle swings as a damped
// galvanometer does (induction.ts, the server's own equation and step);
// the reading is the learner's own. On the phone the magnet is moved by its
// buttons: a drag along a coil a few centimetres wide on a phone's screen
// would be too short a stroke to judge a speed by.
import { useMemo, useRef, useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";
import { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { Button } from "@/components/ui";
import { useColors } from "@/lib/theme";
import { Choices, ReadingEntry, UnitBox } from "./entry";
import { pointed } from "./guide";
import {
  actionRows, advance, begin, caught, coilOf, inside, newRun, outside, readableDiv, stepS, testDivisions, zeroStepDiv,
  type MagnetCoilLab, type Pole, type Run, type Setup,
} from "./induction";
import { Drawing, ink, Label, Said, useKit } from "./kit";
import { Meter } from "./Meter";
import { Pointed } from "./Pointed";
import { readNumber } from "./read";
import type { BenchProps } from "./types";
import { useBenchEvent } from "./useBenchEvent";
import { useTicker } from "./useTicker";

// The website's measurements: the coil seen from the side along y = axisY,
// 18 px to the centimetre, the galvanometer's symbol above it.
const W = 680;
const H = 250;
const px = 18;
const axisY = 176;
const coilX = 470;
const gX = 470;
const gY = 64;
const slowRate = 0.25;
const maxStepsAFrame = 4000;
// The apparatus's own colours (induction.css): copper turns, painted poles.
const ap = { turn: "#b8732e", back: "#8a5a2b", north: "#c62828", northEdge: "#7f1414", south: "#2f5f9e", southEdge: "#1b3a63", former: ink.top };

type Way = "right" | "left" | "none";

export function MagnetCoilBench({ practical, lab, table, onRecord, focus, onEvent, now = () => performance.now() }: BenchProps<MagnetCoilLab> & {
  /** The wall clock, in milliseconds: the tests hand in their own. */
  now?: () => number;
}) {
  const kit = useKit();
  const colors = useColors();
  const rows = useMemo(() => actionRows(practical, lab), [practical, lab]);
  const coils = lab.coils ?? [];
  const first = coils[0];
  const [at, setAt] = useState(0);
  const [turns, setTurns] = useState(first?.turns ?? 0);
  const [magnets, setMagnets] = useState(1);
  const [pole, setPole] = useState<Pole>("N");
  const [run, setRun] = useState<Run>(() => newRun(lab));
  const [zero, setZero] = useState(lab.zero_error_div);
  const [frozen, setFrozen] = useState(false);
  const [slow, setSlow] = useState(false);
  const [way, setWay] = useState<Way | "">("");
  const [typed, setTyped] = useState("");
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");
  // Simulated time, in s, and the wall clock it was last stepped at.
  const sim = useRef({ seconds: 0, wall: 0 });

  const coil = coilOf(lab, turns) ?? first;
  const setup: Setup | null = coil ? { coil, magnets, pole } : null;
  const settled = Math.abs(run.needle.speed) < 1e-3 && Math.abs(run.needle.at - (run.testing ? testDivisions(lab) : 0)) < 1e-4;
  const moving = !frozen && (run.move !== null || !settled);
  // The run brought up to the wall clock: on each frame, and at the very
  // moment Stop is pressed, so the needle is caught where the thumb caught it.
  const upTo = (r: Run, wall: number): Run => {
    if (!setup) return r;
    const s = sim.current;
    s.seconds += (Math.max(0, wall - s.wall) / 1000) * (slow ? slowRate : 1);
    s.wall = wall;
    return advance(lab, r, setup, Math.min(r.step + maxStepsAFrame, Math.floor(s.seconds / stepS + 1e-9)));
  };
  const clock = useTicker(moving, now, (wall) => setRun((r) => upTo(r, wall)));
  // The clock is picked up again from now whenever the bench starts moving
  // or is let go after a stop: the time it stood still never counted.
  const restart = () => {
    sim.current = { seconds: run.step * stepS, wall: clock.current() };
  };

  const shown = zero + run.needle.at;
  useBenchEvent(onEvent, run.move === null && run.last ? `${run.last} ${run.rested}` : null, run.last ?? undefined);
  const still = inside(run) && !run.testing && settled && Math.abs(run.needle.at) < readableDiv;
  useBenchEvent(onEvent, still ? `still ${run.rested}` : null, "still");
  const row = rows[at];
  if (!row || !setup || !coil) return null;

  const idle = !frozen && run.move === null;
  const canPush = idle && outside(lab, run) && !run.testing;
  const canPull = idle && inside(run) && !run.testing;
  const recorded = (i: number) => (table[i]?.[lab.size_column] ?? "").trim();

  const go = (speed: number, into: boolean) => {
    restart();
    setRun((r) => begin(lab, r, speed, into));
    setSaid("");
  };
  // Changing the coil or the magnet means taking the magnet out first.
  const arrange = (next: { turns?: number; magnets?: number; pole?: Pole }) => {
    if (run.move) return;
    if (next.turns !== undefined) setTurns(next.turns);
    if (next.magnets !== undefined) setMagnets(next.magnets);
    if (next.pole !== undefined) setPole(next.pole);
    setRun((r) => ({ ...r, z: -lab.travel_cm / 100 }));
    setSaid("");
  };
  const choose = (i: number) => {
    const a = rows[i]?.action;
    setAt(i);
    setProblem("");
    if (a && (a.turns !== turns || a.magnets !== magnets || a.pole !== pole)) arrange({ turns: a.turns, magnets: a.magnets, pole: a.pole });
    onEvent?.("row");
  };
  const screw = (by: number) => {
    const next = Math.round((zero + by) / zeroStepDiv) * zeroStepDiv;
    setZero(next);
    if (Math.abs(next) < readableDiv) onEvent?.("zero");
  };
  const test = () => {
    restart();
    setRun((r) => ({ ...r, testing: !r.testing, swing: { peak: null } }));
    if (!run.testing) onEvent?.("tested");
  };
  const freeze = () => {
    if (frozen) {
      restart();
      setFrozen(false);
      return;
    }
    const next = moving ? upTo(run, clock.current()) : run;
    setRun(next);
    setFrozen(true);
    const got = caught(lab, next, setup);
    if (got) onEvent?.(got);
  };
  const record = () => {
    const size = readNumber(typed);
    if (way === "" || size === null || size < 0) {
      setProblem("Choose the way the needle kicked and type the largest deflection, in divisions, for example 12.");
      return;
    }
    onRecord(row.row, lab.direction_column, way);
    onRecord(row.row, lab.size_column, typed.trim());
    setSaid(`Recorded ${way === "none" ? "no deflection" : `${typed.trim()} divisions to the ${way}`} for row ${row.row + 1}.`);
    onEvent?.("record");
    if (rows.every((x) => x === row || recorded(x.row) !== "")) onEvent?.("complete");
    setProblem("");
    setTyped("");
    setWay("");
  };

  // The drawing.
  const half = lab.coil_length_cm / 2;
  const left = coilX - half * px;
  const right = coilX + half * px;
  const r = lab.coil_radius_cm * px;
  const loops = Math.round(coil.turns / 20);
  const pitch = (right - left) / loops;
  const mx = coilX + run.z * 100 * px;
  const mHalf = (lab.magnet_length_cm / 2) * px;
  const bar = magnets === 2 ? 14 : 20;
  const bars = magnets === 2 ? [axisY - 8, axisY + 8] : [axisY];
  const back = pole === "N" ? "S" : "N";
  const where = run.move ? (run.move.into ? "moving into the coil" : "moving out of the coil") : inside(run) ? "inside the coil" : "at rest outside the coil";
  const described = `A ${coil.turns}-turn coil on the bench, its ends joined to the galvanometer${run.testing ? ", which is joined instead to the 1.5 V cell through 100 kΩ" : ""}. `
    + `${magnets === 2 ? "Two bar magnets side by side" : "A bar magnet"} on the coil's axis, ${pole} pole towards the coil, ${where}.`;
  const wire = { fill: "none", stroke: ink.text, strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const loose = (live: boolean) => (live ? wire : { ...wire, strokeDasharray: "4 4", opacity: 0.6 });
  const part = { fontSize: 19, fontWeight: "600" as const, fill: ink.muted };
  const half2 = (p: Pole) => (p === "N" ? { fill: ap.north, stroke: ap.northEdge } : { fill: ap.south, stroke: ap.southEdge });

  return (
    <View style={kit.bench}>
      <View style={kit.stage}>
        <Drawing w={W} h={H} label={described}>
          <Line x1={20} x2={W - 20} y1={axisY + r + 14} y2={axisY + r + 14} stroke={ink.strong} strokeWidth={2} />
          {/* The galvanometer, + on the right, and the test cell through 100 kΩ. */}
          <Circle cx={gX} cy={gY} r={20} fill={ink.surface} stroke={ink.text} strokeWidth={1.6} />
          <SvgText x={gX} y={gY + 7} textAnchor="middle" fontSize={17} fontWeight="700" fill={ink.text}>G</SvgText>
          <SvgText x={gX + 30} y={gY - 10} textAnchor="middle" {...part}>+</SvgText>
          <SvgText x={gX - 30} y={gY - 10} textAnchor="middle" {...part}>−</SvgText>
          <Circle cx={gX - 24} cy={gY} r={3} fill={ink.text} />
          <Circle cx={gX + 24} cy={gY} r={3} fill={ink.text} />
          <Path d={`M ${left} ${axisY - r} L ${left} ${gY} L ${gX - 24} ${gY}`} {...loose(!run.testing)} />
          <Path d={`M ${right} ${axisY - r} L ${right} ${gY} L ${gX + 24} ${gY}`} {...loose(!run.testing)} />
          <Path d={`M ${gX - 24} ${gY} L 196 ${gY} M 180 ${gY} L 140 ${gY} L 140 22 L 220 22 M 290 22 L ${gX + 44} 22 L ${gX + 44} ${gY} L ${gX + 24} ${gY}`} {...loose(run.testing)} />
          <Line x1={180} x2={180} y1={gY - 13} y2={gY + 13} {...wire} />
          <Line x1={192} x2={192} y1={gY - 7} y2={gY + 7} stroke={ink.text} strokeWidth={4} />
          <SvgText x={172} y={gY - 16} textAnchor="middle" {...part}>+</SvgText>
          <SvgText x={186} y={gY + 36} textAnchor="middle" {...part}>1.5 V</SvgText>
          <Rect x={220} y={14} width={70} height={16} rx={2} fill={ink.surface} stroke={ink.text} strokeWidth={1.6} />
          <SvgText x={255} y={52} textAnchor="middle" {...part}>100 kΩ</SvgText>
          {/* The coil: its former, the back of each turn, the magnet in the bore, the front of each turn. */}
          <Rect x={left - 4} y={axisY - r + 4} width={right - left + 8} height={2 * r - 8} rx={3} fill={ap.former} stroke={ink.strong} strokeWidth={1} />
          {Array.from({ length: loops }, (_, i) => (
            <Line key={`b${i}`} x1={left + (i + 0.5) * pitch} y1={axisY - r} x2={left + (i + 1) * pitch} y2={axisY + r} stroke={ap.back} strokeWidth={1.6} opacity={0.55} />
          ))}
          <G testID="magnet">
            {bars.map((y) => (
              <G key={y}>
                <Rect x={mx - mHalf} y={y - bar / 2} width={mHalf} height={bar} strokeWidth={1} {...half2(back)} />
                <Rect x={mx} y={y - bar / 2} width={mHalf} height={bar} strokeWidth={1} {...half2(pole)} />
                <SvgText x={mx - mHalf / 2} y={y + 5} textAnchor="middle" fontSize={13} fontWeight="700" fill="#fff">{back}</SvgText>
                <SvgText x={mx + mHalf / 2} y={y + 5} textAnchor="middle" fontSize={13} fontWeight="700" fill="#fff">{pole}</SvgText>
              </G>
            ))}
          </G>
          {Array.from({ length: loops }, (_, i) => (
            <Line key={`f${i}`} x1={left + i * pitch} y1={axisY + r} x2={left + (i + 0.5) * pitch} y2={axisY - r} stroke={ap.turn} strokeWidth={2.2} strokeLinecap="round" />
          ))}
          <SvgText x={coilX} y={axisY + r + 38} textAnchor="middle" {...part}>{`${coil.turns}-turn coil`}</SvgText>
        </Drawing>
      </View>

      <Pointed on={pointed(focus, "galvanometer")}>
        <View style={{ gap: 4 }}>
          <Meter name="Galvanometer" letter="G" unit="" value={shown} max={lab.divisions} division={1} centre />
          <Text style={[kit.note, { textAlign: "center", fontSize: 12.5 }]}>{`Centre-zero galvanometer, ${lab.divisions} divisions each side.${frozen ? " Stopped." : ""}`}</Text>
        </View>
      </Pointed>
      <Pointed on={pointed(focus, "freeze")}>
        <View style={{ gap: 8 }}>
          <Button kind={frozen ? "outline" : "primary"} label={frozen ? "Let the needle go" : "Stop the needle"} onPress={freeze} testID="ind-freeze" />
          <View style={st.switchRow}>
            <Text style={[kit.said, { flex: 1 }]}>Slow motion</Text>
            <Switch value={slow} onValueChange={(v) => { restart(); setSlow(v); }} accessibilityLabel="Slow motion" trackColor={{ true: colors.primary, false: colors.borderStrong }} />
          </View>
        </View>
      </Pointed>
      <Pointed on={pointed(focus, "zero")}>
        <View style={{ gap: 8 }}>
          <Label>Zero screw</Label>
          <View style={st.keys}>
            <Button kind="outline" icon="left" label="Turn left" accessibilityLabel="Zero screw: turn to the left" onPress={() => screw(-zeroStepDiv)} small />
            <Button kind="outline" icon="right" label="Turn right" accessibilityLabel="Zero screw: turn to the right" onPress={() => screw(zeroStepDiv)} small />
          </View>
        </View>
      </Pointed>
      <Pointed on={pointed(focus, "test")}>
        <View style={{ gap: 8 }}>
          <Label>Test cell, 1.5 V and 100 kΩ</Label>
          <Button kind="outline" label={run.testing ? "Join the coil again" : "Join the cell, current in at +"} disabled={!idle} onPress={test} />
        </View>
      </Pointed>

      <Choices label="Row" value={at} pointed={pointed(focus, "row")} onChange={choose}
        options={rows.map((x, i) => ({ value: i, label: String(x.row + 1), done: recorded(x.row) !== "" }))} />
      <Text style={kit.note}>{row.shown}</Text>
      <Pointed on={pointed(focus, "coil")}>
        <View style={{ gap: 8 }}>
          <Choices label="Coil" value={turns} onChange={(v) => arrange({ turns: v })} options={coils.map((c) => ({ value: c.turns, label: `${c.turns} turns` }))} />
          <Choices label="Magnets" value={magnets} onChange={(v) => arrange({ magnets: v })} options={[{ value: 1, label: "One magnet" }, { value: 2, label: "Two magnets" }]} />
          <Button kind="quiet" label="Turn the magnet round" onPress={() => arrange({ pole: pole === "N" ? "S" : "N" })} />
        </View>
      </Pointed>
      <Pointed on={pointed(focus, "magnet")}>
        <View style={{ gap: 8 }}>
          <Label>The magnet</Label>
          <View style={st.keys}>
            <Button kind="primary" label="Push in slowly" disabled={!canPush} onPress={() => go(lab.slow_cm_s, true)} />
            <Button kind="primary" label="Push in quickly" disabled={!canPush} onPress={() => go(lab.quick_cm_s, true)} />
            <Button kind="outline" label="Pull out slowly" disabled={!canPull} onPress={() => go(lab.slow_cm_s, false)} />
            <Button kind="outline" label="Pull out quickly" disabled={!canPull} onPress={() => go(lab.quick_cm_s, false)} />
          </View>
        </View>
      </Pointed>

      <ReadingEntry label={`Row ${row.row + 1}: largest deflection`} value={typed} unit="divisions" onChange={() => undefined} onRecord={record}
        problem={problem} disabled={typed.trim() === "" || way === ""} pointed={pointed(focus, "reading")}>
        <View style={{ gap: 8, flexShrink: 1 }}>
          <Choices label="The needle kicked" value={way} onChange={(v) => { setWay(v); setProblem(""); }}
            options={[{ value: "left" as const, label: "Left" }, { value: "none" as const, label: "None" }, { value: "right" as const, label: "Right" }]} />
          <UnitBox label="Largest deflection" value={typed} unit="divisions" invalid={!!problem} onChange={(v) => { setTyped(v); setProblem(""); }} onSubmit={record} testID="ind-kick" />
        </View>
      </ReadingEntry>
      <Said text={said} />
    </View>
  );
}

const st = StyleSheet.create({
  keys: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12 },
});
