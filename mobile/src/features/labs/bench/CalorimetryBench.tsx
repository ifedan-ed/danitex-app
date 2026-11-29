// The calorimetry bench on the phone (the website's
// web/src/labs/CalorimetryBench.tsx, drawn with react-native-svg): the
// calorimeter weighed, filled, stood in its jacket with the lid on and
// stirred; the hot block carried across, the ice dried and added, or the
// heater switched on with the stopwatch; the thermometer read through the
// magnifier and typed in. The rules are calorimetry.ts, the server's own
// sums; what is wrong in a reading is the learner's own doing.
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { Button, Segmented } from "@/components/ui";
import { addIce, advance, balance, emptied, grams, happening, lift, lower, minutesOf, newBench, piecesLeft, piecesOf, pour, resetWatch, startWatch,
  stopWatch, stopwatch, thermometer, trialsOf, type Bench, type CalorimetryLab, type IceLab, type MixturesLab, type Place } from "./calorimetry";
import { Choices, ReadingEntry } from "./entry";
import { pointed } from "./guide";
import { Act, BenchNote, Drawing, Label, Said, useKit } from "./kit";
import { Meter } from "./Meter";
import { paint } from "./paint";
import { Pointed } from "./Pointed";
import { readNumber } from "./read";
import { ScaleLens } from "./ScaleLens";
import { Stopwatch } from "./Stopwatch";
import type { BenchProps } from "./types";
import { useBenchEvent } from "./useBenchEvent";
import { useTicker } from "./useTicker";

// The website's measurements.
const W = 420;
const H = 240;
const top = H - 36;
const named = top + 30;
const spots: Record<Place, number> = { jacket: 182, bench: 262, balance: 356 };
const can = { w: 54, h: 64 };
const slowCarry = 5;
const speeds = [1, 2, 5, 10];
// The apparatus's own colours (web/src/labs/calorimetry.css): copper, felt,
// a wooden lid, ice, a cloth, aluminium, oil.
const own = {
  felt: "#5f5247", feltInner: "#7a6b5d", copper: "#b5652e", lid: "#8a6a44", lidEdge: "#5b4329", ice: "#eaf6ff", iceEdge: "#8fb9d6",
  cloth: "#efe9da", clothEdge: "#b5a989", aluminium: "#c9ced3", aluminiumEdge: "#7d868f", oil: "#d9ad3c", drop: "#7fb8e0",
};
// Names under the drawing, large enough to read at a phone's width.
const name = { ...paint("lab-part"), fontSize: 15 };

export function CalorimetryBench({ practical, lab, table, onRecord, focus, onEvent, now = () => performance.now() }: BenchProps<CalorimetryLab> & {
  /** The wall clock, in milliseconds: the tests hand in their own. */
  now?: () => number;
}) {
  const kit = useKit();
  const [bench, setBench] = useState<Bench>(() => newBench(lab, now()));
  const [at, setAt] = useState(0);
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState("");
  const [said, setSaid] = useState("");
  const trials = useMemo(() => (lab.mixtures ? trialsOf(practical, lab.mixtures) : []), [practical, lab]);
  const minutes = useMemo(() => (lab.electrical ? minutesOf(practical, lab.electrical) : []), [practical, lab]);
  const [minuteAt, setMinuteAt] = useState(0);

  const electrical = lab.mode === "electrical";
  const moving = !bench.paused && (electrical || bench.pot !== null);
  const clock = useTicker(moving, now, (wall) => setBench((b) => advance(lab, b, wall)));
  const seen = happening(lab, bench);
  useBenchEvent(onEvent, seen.steady ? `steady ${at}` : null, "steady");
  useBenchEvent(onEvent, seen.highest ? `highest ${at}` : null, "highest");
  useBenchEvent(onEvent, seen.melted ? "melted" : null, "melted");
  useBenchEvent(onEvent, seen.lowest ? "lowest" : null, "lowest");

  // Whatever is pressed happens at the moment it is pressed.
  const act = (change: (b: Bench) => Bench) => setBench((b) => change(advance(lab, b, clock.current())));
  const cell = (row: number, col: number) => (table[row]?.[col] ?? "").trim();
  const tell = (event: string) => onEvent?.(event);
  const put = (row: number, col: number, value: string, all: [number, number][], what: string) => {
    onRecord(row, col, value);
    setSaid(`Recorded ${value} for ${what}.`);
    tell("record");
    if (all.every(([r, c]) => (r === row && c === col) || cell(r, c) !== "")) tell("complete");
  };

  // Where the typed temperature goes.
  let target: { row: number; col: number; name: string } | null = null;
  let cells: [number, number][] = [];
  const mix = lab.mixtures as MixturesLab | undefined;
  const ice = lab.ice as IceLab | undefined;
  const trial = trials[at];
  if (mix && trial) {
    cells = trials.flatMap((t) => [[t.row, mix.theta1_column], [t.row, mix.theta2_column]] as [number, number][]);
    if (bench.pot) target = bench.pot.blockIn ? { row: trial.row, col: mix.theta2_column, name: `θ₂, ${trial.shown} g of water` }
      : { row: trial.row, col: mix.theta1_column, name: `θ₁, ${trial.shown} g of water` };
  } else if (ice) {
    const v = ice.value_column;
    cells = [ice.empty_row, ice.water_row, ice.final_row, ice.theta1_row, ice.theta2_row].map((r) => [r, v] as [number, number]);
    if (bench.pot) target = bench.added === 0 ? { row: ice.theta1_row, col: v, name: "θ₁, the warm water" } : { row: ice.theta2_row, col: v, name: "θ₂, the lowest" };
  } else if (lab.electrical) {
    const e = lab.electrical;
    cells = minutes.map((m) => [m.row, e.theta_column] as [number, number]);
    const m = minutes[minuteAt];
    if (m) target = { row: m.row, col: e.theta_column, name: `θ at t = ${m.shown} min` };
  }
  const recordTyped = () => {
    if (!target) return;
    if (readNumber(typed) === null) {
      setProblem("Type the temperature as a number of degrees, for example 38.5.");
      return;
    }
    put(target.row, target.col, typed.trim(), cells, target.name);
    setTyped("");
    setProblem("");
    if (lab.electrical) {
      const next = minutes.findIndex((m, i) => i > minuteAt && cell(m.row, lab.electrical!.theta_column) === "");
      if (next >= 0) setMinuteAt(next);
    }
  };

  const onPan = balance(lab, bench);
  const massRow = ice ? (bench.pot === null ? ice.empty_row : bench.added === 0 ? ice.water_row : ice.final_row) : -1;
  const massName = !ice ? "" : bench.pot === null ? "the empty calorimeter" : bench.added === 0 ? "the calorimeter and water" : "the calorimeter, water and melted ice";

  const lowerIn = () => {
    const wall = clock.current();
    const { bench: next, carry } = lower(lab, advance(lab, bench, wall), wall);
    setBench(next);
    tell("block_in");
    if (carry > slowCarry) tell("slow");
  };
  const addPiece = () => {
    const { bench: next, wet } = addIce(lab, advance(lab, bench, clock.current()));
    setBench(next);
    tell(wet ? "wet_ice" : "ice_in");
  };
  const theta = thermometer(lab, bench);
  const pause = <Button icon={bench.paused ? "play" : "pause"} label={bench.paused ? "Go on" : "Pause the bench"} style={{ alignSelf: "flex-start" }}
    onPress={() => act((b) => ({ ...b, paused: !b.paused }))} testID="cal-pause" />;

  return (
    <View style={kit.bench}>
      <View style={kit.stage}>
        <Drawing w={W} h={H} label={electrical ? describeElectrical(bench) : describeCalorimeter(lab, bench, ice)} testID="calorimetry-drawing">
          <Rect x={0} y={top} width={W} height={12} {...paint("lab-top")} />
          {electrical ? <HeatedBlock bench={bench} /> : <Calorimetry lab={lab} bench={bench} onPan={onPan} />}
        </Drawing>
      </View>
      <View style={cs.lensRow}>
        <Pointed on={pointed(focus, "thermometer")} style={{ width: 112 }}>
          <View style={kit.stage}>
            <ScaleLens vertical rising thread name="The thermometer" what="The top of the thread" unit="°C" testid="thermometer" value={theta} division={1} span={20} />
          </View>
        </Pointed>
        <BenchNote style={{ flex: 1 }} text="The thermometer, magnified. One small division is 1 °C." />
      </View>
      {lab.electrical ? (
        <Pointed on={pointed(focus, "circuit")}>
          <View style={cs.meters}>
            <View style={{ flex: 1 }}><Meter name="Ammeter" letter="A" unit="A" value={bench.on ? lab.electrical.amps : 0} max={5} division={0.1} /></View>
            <View style={{ flex: 1 }}><Meter name="Voltmeter" letter="V" unit="V" value={bench.on ? lab.electrical.volts : 0} max={15} division={0.5} /></View>
          </View>
        </Pointed>
      ) : null}

      {mix ? (
        <Choices label="Trial: mass of water" value={at} pointed={pointed(focus, "trial")}
          onChange={(i) => { setAt(i); setSaid(""); act(emptied); tell("trial"); }}
          options={trials.map((t, i) => ({ value: i, label: `${t.shown} g`, done: cell(t.row, mix.theta1_column) !== "" && cell(t.row, mix.theta2_column) !== "" }))} />
      ) : null}

      {!electrical ? (
        <>
          <Choices label="The calorimeter" value={bench.place} pointed={pointed(focus, "calorimeter", "balance")}
            onChange={(place) => { act((b) => ({ ...b, place })); if (place === "balance") tell("balance"); if (place === "jacket") tell("jacket"); }}
            options={[{ value: "balance" as Place, label: "On the balance" }, { value: "jacket" as Place, label: "In its jacket" }, { value: "bench" as Place, label: "On the bench" }]} />
          <View style={kit.row}>
            <Act kind={bench.pot ? "quiet" : "primary"} disabled={bench.pot !== null} label={ice ? "Pour in the warm water" : `Pour in ${trial?.shown ?? ""} g of water`}
              onPress={() => { act((b) => pour(lab, b, ice ? ice.water_g : trial?.grams ?? 0)); setSaid(""); tell("pour"); }} />
            <Act label={bench.lid ? "Take the lid off" : "Put the lid on"} onPress={() => { const on = !bench.lid; act((b) => ({ ...b, lid: on })); if (on) tell("lid"); }} />
          </View>
          {ice ? (
            <Pointed on={pointed(focus, "balance")}>
              <Act kind="outline" disabled={bench.place !== "balance"} onPress={() => put(massRow, ice.value_column, grams(onPan), cells, massName)}
                label={bench.place === "balance" ? `Record ${grams(onPan)} g: ${massName}` : "Record the mass: stand it on the balance"} />
            </Pointed>
          ) : null}
          <Pointed on={pointed(focus, "stirrer")}>
            <Button kind={bench.stir ? "quiet" : "primary"} label={bench.stir ? "Stop stirring" : "Stir"} disabled={!bench.pot} style={{ alignSelf: "flex-start" }}
              onPress={() => { const on = !bench.stir; act((b) => ({ ...b, stir: on })); if (on) tell("stir"); }} />
          </Pointed>
        </>
      ) : null}

      {mix ? (
        <Pointed on={pointed(focus, "block")}>
          <View style={{ gap: 8 }}>
            <Label>The copper block</Label>
            {bench.block === "boiling" ? <Act label="Lift the block out" onPress={() => { act((b) => lift(b, clock.current())); tell("lift"); }} /> : null}
            {bench.block === "air" ? <Act kind="primary" label="Lower it into the calorimeter" disabled={!bench.pot} onPress={lowerIn} /> : null}
            {bench.block === "in" ? <Text style={kit.said}>In the calorimeter.</Text> : null}
          </View>
        </Pointed>
      ) : null}

      {ice ? (
        <Pointed on={pointed(focus, "ice")}>
          <View style={{ gap: 8 }}>
            <Label>{`Ice: ${piecesLeft(ice, bench)} of ${piecesOf(ice).length} pieces to add`}</Label>
            <View style={kit.row}>
              <Act label="Dry the next piece on the cloth" disabled={bench.dried || piecesLeft(ice, bench) === 0} onPress={() => { act((b) => ({ ...b, dried: true })); tell("dry"); }} />
              <Act label="Add the next piece" disabled={!bench.pot || piecesLeft(ice, bench) === 0} onPress={addPiece} />
            </View>
          </View>
        </Pointed>
      ) : null}

      {lab.electrical ? (
        <>
          <Pointed on={pointed(focus, "block")}>
            <View style={kit.row}>
              <Act label={bench.oil ? "Oil in both holes" : "Put oil in both holes"} disabled={bench.oil} onPress={() => { act((b) => ({ ...b, oil: true })); tell("oil"); }} />
              <Act label={bench.lagged ? "Take the lagging off" : "Wrap the lagging round the block"}
                onPress={() => { const on = !bench.lagged; act((b) => ({ ...b, lagged: on })); if (on) tell("lag"); }} />
            </View>
          </Pointed>
          <Pointed on={pointed(focus, "circuit")}>
            <Button kind={bench.on ? "danger" : "primary"} label={bench.on ? "Open the switch" : "Close the switch"} style={{ alignSelf: "flex-start" }}
              onPress={() => { const on = !bench.on; act((b) => ({ ...b, on })); tell(on ? "switch_on" : "switch_off"); }} />
          </Pointed>
          <Stopwatch shown={stopwatch(bench)} running={bench.started !== null} long pointed={pointed(focus, "watch")}
            onStart={() => { act(startWatch); tell("started"); }} onStop={() => act(stopWatch)} onReset={() => act(resetWatch)}
            speed={bench.speed} speeds={speeds} onSpeed={(s) => act((b) => ({ ...b, speed: s }))} note="Faster, the stopwatch runs faster too." />
          {pause}
          <Choices label="Reading for" value={minuteAt} onChange={setMinuteAt}
            options={minutes.map((m, i) => ({ value: i, label: `${m.shown} min`, done: cell(m.row, lab.electrical!.theta_column) !== "" }))} />
        </>
      ) : null}

      <ReadingEntry label={target ? target.name : "Thermometer reading"} value={typed} onChange={(v) => { setTyped(v); setProblem(""); }} unit="°C"
        onRecord={recordTyped} problem={problem} disabled={!target} pointed={pointed(focus, "reading")} testID="cal-reading" />

      {!electrical ? (
        <View style={{ gap: 8 }}>
          <Label>Speed</Label>
          <Segmented value={String(bench.speed)} onChange={(v) => act((b) => ({ ...b, speed: Number(v) }))} options={speeds.map((s) => [String(s), `${s}×`] as [string, string])} />
          {pause}
        </View>
      ) : null}
      <Said text={said} />
    </View>
  );
}

function describeCalorimeter(lab: CalorimetryLab, b: Bench, ice: IceLab | undefined): string {
  const where = b.place === "jacket" ? "standing in its insulating jacket" : b.place === "balance" ? "on the balance" : "on the bench";
  const parts = [`A copper calorimeter with a stirrer and a thermometer, ${where}, ${b.pot ? "with water in it" : "empty"}, the lid ${b.lid ? "on" : "off"}.`];
  if (b.stir) parts.push("The stirrer is moving.");
  if (lab.mode === "mixtures") {
    parts.push(b.block === "boiling" ? "The copper block hangs in a beaker of boiling water." : b.block === "air" ? "The copper block is being carried across." : "The copper block is in the calorimeter.");
  } else if (ice) {
    parts.push(`${piecesLeft(ice, b)} pieces of ice are to add${b.dried ? ", and one has been dried on the cloth" : ""}.`);
    if (b.pot && b.pot.ice.length > 0) parts.push("Ice is melting in the water.");
  }
  if (b.place === "balance") parts.push(`The balance reads ${grams(balance(lab, b))} g.`);
  return parts.join(" ");
}

function describeElectrical(b: Bench): string {
  return `An aluminium block with an immersion heater and a thermometer in its two holes${b.oil ? ", oil in both" : ""}, ${b.lagged ? "wrapped in lagging" : "unlagged"}, ` +
    `wired to a 12 V supply through a switch and an ammeter, with a voltmeter across the heater. The switch is ${b.on ? "closed" : "open"}.`;
}

function Calorimetry({ lab, bench, onPan }: { lab: CalorimetryLab; bench: Bench; onPan: number }) {
  const x = spots[bench.place];
  const base = bench.place === "jacket" ? top - 10 : bench.place === "balance" ? top - 30 : top;
  const pot = bench.pot;
  const ice = lab.ice;
  const inCan = pot ? pot.water + pot.ice.reduce((a, m) => a + m, 0) : 0;
  const depth = Math.min(can.h - 12, (inCan / 230) * (can.h - 8));
  const surface = base - depth;
  const bob = bench.stir ? 7 * Math.sin((2 * Math.PI * bench.time) / 1.2) : 0;
  const tube = { x: x + 12, top: base - 128, bottom: base - 8 };
  const thread = tube.bottom - 6 - ((thermometer(lab, bench) + 10) / 120) * (tube.bottom - 6 - tube.top - 4);
  const side = (m: number) => 6 + Math.cbrt(m) * 3.2;
  const dish = ice ? piecesLeft(ice, bench) - (bench.dried ? 1 : 0) : 0;
  return (
    <G>
      <Rect x={spots.jacket - 40} y={top - 84} width={80} height={84} rx={4} fill={own.felt} />
      <Rect x={spots.jacket - 33} y={top - 78} width={66} height={68} rx={2} fill={own.feltInner} />
      <Rect x={spots.jacket - 30} y={top - 10} width={60} height={8} {...paint("lab-cork")} />
      <SvgText x={spots.jacket} y={named} textAnchor="middle" {...name}>Jacket</SvgText>
      <Rect x={spots.balance - 50} y={top - 24} width={100} height={24} rx={4} {...paint("lab-metal")} />
      <Rect x={spots.balance - 42} y={top - 30} width={84} height={6} rx={2} {...paint("lab-metal-dark")} />
      <Rect x={spots.balance - 30} y={top - 20} width={60} height={16} rx={3} {...paint("lab-display")} />
      <SvgText x={spots.balance + 26} y={top - 7.5} textAnchor="end" {...paint("lab-display-text")} fontSize={12} testID="balance-display">
        {bench.place === "balance" ? grams(onPan) : "0.0"}
      </SvgText>
      <SvgText x={spots.balance} y={named} textAnchor="middle" {...name}>Balance</SvgText>

      {lab.mixtures ? <BoilingWater bench={bench} /> : null}
      {ice ? (
        <G>
          <Path d={`M 10 ${top - 16} q 4 14 22 14 h 36 q 18 0 22 -14 Z`} {...paint("lab-glass")} />
          {Array.from({ length: Math.max(0, dish) }, (_, i) => (
            <Rect key={i} x={20 + (i % 3) * 22} y={top - 22 - Math.floor(i / 3) * 10} width={15} height={13} rx={3} fill={own.ice} stroke={own.iceEdge} strokeWidth={1} />
          ))}
          <Rect x={96} y={top - 8} width={52} height={8} rx={2} fill={own.cloth} stroke={own.clothEdge} strokeWidth={1} />
          {bench.dried ? <Rect x={114} y={top - 21} width={15} height={13} rx={3} fill={own.ice} stroke={own.iceEdge} strokeWidth={1} testID="dried-piece" /> : null}
          <SvgText x={50} y={named} textAnchor="middle" {...name}>Ice</SvgText>
          <SvgText x={118} y={named} textAnchor="middle" {...name}>Cloth</SvgText>
        </G>
      ) : null}

      {pot ? <Rect x={x - can.w / 2 + 2} y={surface} width={can.w - 4} height={depth} {...paint("lab-liquid is-water")} /> : null}
      {pot?.blockIn ? <Rect x={x - 16} y={base - 22} width={24} height={20} rx={2} {...paint("lab-copper")} /> : null}
      {pot?.ice.map((m, i) => <Rect key={i} x={x - 20 + i * 9} y={surface - 3} width={side(m)} height={side(m) * 0.8} rx={2} fill={own.ice} stroke={own.iceEdge} strokeWidth={1} />)}
      <Path d={`M ${x - can.w / 2} ${base - can.h} V ${base} H ${x + can.w / 2} V ${base - can.h}`} fill="none" stroke={own.copper} strokeWidth={3} strokeLinejoin="round" />
      <Path d={`M ${x - 12} ${base - can.h - 30 + bob} V ${base - 8 + bob} m -9 0 h 16`} fill="none" stroke={own.copper} strokeWidth={2} strokeLinecap="round" />
      <Rect x={tube.x - 3} y={tube.top} width={6} height={tube.bottom - tube.top} rx={3} {...paint("lab-thermometer")} />
      <Circle cx={tube.x} cy={tube.bottom - 3} r={4} {...paint("lab-thread-fill")} />
      <Rect x={tube.x - 1} y={thread} width={2} height={tube.bottom - 3 - thread} {...paint("lab-thread-fill")} />
      {bench.lid ? <Rect x={x - can.w / 2 - 4} y={base - can.h - 5} width={can.w + 8} height={6} rx={2} fill={own.lid} stroke={own.lidEdge} strokeWidth={1} testID="lid" /> : null}
    </G>
  );
}

function BoilingWater({ bench }: { bench: Bench }) {
  const beaker = { x: 56, base: top - 62 };
  const bubbles = [0, 1, 2, 3, 4].map((i) => ({ x: beaker.x - 18 + i * 9, y: beaker.base - 8 - ((bench.time * 22 + i * 13) % 40) }));
  return (
    <G>
      <Path d={`M ${beaker.x - 30} ${beaker.base + 2} L ${beaker.x - 38} ${top} M ${beaker.x + 30} ${beaker.base + 2} L ${beaker.x + 38} ${top}`} {...paint("lab-leg")} />
      <Rect x={beaker.x - 34} y={beaker.base} width={68} height={4} {...paint("lab-metal-dark")} />
      <Rect x={beaker.x - 7} y={top - 16} width={14} height={16} rx={2} {...paint("lab-metal")} />
      <Path d={`M ${beaker.x} ${beaker.base + 6} c -7 9 -5 22 0 26 c 5 -4 7 -17 0 -26 Z`} {...paint("lab-flame")} />
      <Rect x={beaker.x - 26} y={beaker.base - 48} width={52} height={44} {...paint("lab-liquid is-water")} />
      {bubbles.map((b, i) => <Circle key={i} cx={b.x} cy={b.y} r={2.4} {...paint("lab-bubble is-dark")} />)}
      <Path d={`M ${beaker.x - 28} ${beaker.base - 62} V ${beaker.base} H ${beaker.x + 28} V ${beaker.base - 62}`} {...paint("lab-glass")} />
      {bench.block === "boiling" ? (
        <G>
          <Line x1={beaker.x} x2={beaker.x} y1={4} y2={beaker.base - 30} {...paint("lab-thread")} />
          <Rect x={beaker.x - 12} y={beaker.base - 30} width={24} height={20} rx={2} {...paint("lab-copper")} testID="block" />
        </G>
      ) : null}
      {bench.block === "air" ? (
        <G>
          <Line x1={128} x2={128} y1={4} y2={40} {...paint("lab-thread")} />
          <Rect x={116} y={40} width={24} height={20} rx={2} {...paint("lab-copper")} testID="block" />
          <Circle cx={122} cy={68} r={1.8} fill={own.drop} />
          <Circle cx={133} cy={74} r={1.8} fill={own.drop} />
        </G>
      ) : null}
      <SvgText x={beaker.x} y={named} textAnchor="middle" {...name}>Boiling water</SvgText>
    </G>
  );
}

function HeatedBlock({ bench }: { bench: Bench }) {
  const block = { x: 40, y: top - 102, w: 160, h: 96 };
  const heater = 100;
  const thermo = 62;
  const pin = block.y - 18;
  const bulb = block.y + 72;
  const thread = bulb - ((bench.heated.thermo + 10) / 120) * (bulb - 14);
  const wire = paint("lab-wire");
  const closed = bench.on;
  return (
    <G>
      <Rect x={block.x - 14} y={top - 6} width={block.w + 28} height={6} {...paint("lab-tile is-soft")} />
      {bench.lagged ? <Rect x={block.x - 10} y={block.y - 6} width={block.w + 20} height={block.h + 6} rx={6} fill={own.felt} testID="lagging" /> : null}
      <Rect x={block.x} y={block.y} width={block.w} height={block.h} rx={3} fill={own.aluminium} stroke={own.aluminiumEdge} strokeWidth={1.2} />
      {bench.oil ? (
        <G>
          <Rect x={heater - 6} y={block.y} width={20} height={5} fill={own.oil} />
          <Rect x={thermo - 5} y={block.y} width={10} height={5} fill={own.oil} />
        </G>
      ) : null}
      <SvgText x={block.x + block.w / 2} y={named} textAnchor="middle" {...name}>Aluminium block</SvgText>
      <Rect x={heater - 3} y={pin + 4} width={14} height={74} rx={3} {...paint("lab-metal-dark")} />
      <Circle cx={heater - 8} cy={pin} r={2.5} {...paint("lab-terminal")} />
      <Circle cx={heater + 16} cy={pin} r={2.5} {...paint("lab-terminal")} />
      <Rect x={thermo - 3} y={8} width={6} height={bulb - 4} rx={3} {...paint("lab-thermometer")} />
      <Circle cx={thermo} cy={bulb} r={4} {...paint("lab-thread-fill")} />
      <Rect x={thermo - 1} y={thread} width={2} height={bulb - thread} {...paint("lab-thread-fill")} />
      <Path d={`M ${heater - 8} ${pin} V 22 H 248`} {...wire} />
      <Circle cx={260} cy={22} r={12} {...paint("lab-symbol")} />
      <SvgText x={260} y={26.5} textAnchor="middle" {...paint("lab-symbol-letter")}>A</SvgText>
      <Path d="M 272 22 H 392 V 104" {...wire} />
      <Circle cx={392} cy={104} r={2.5} {...paint("lab-terminal")} />
      <Circle cx={392} cy={134} r={2.5} {...paint("lab-terminal")} />
      <Line x1={392} y1={104} x2={closed ? 392 : 408} y2={closed ? 134 : 128} {...paint("lab-key")} testID="switch" />
      <Path d={`M 392 134 V ${top - 44}`} {...wire} />
      <Rect x={340} y={top - 44} width={64} height={34} rx={3} {...paint("lab-metal-dark")} />
      <SvgText x={372} y={top - 22} textAnchor="middle" fill="#ffffff" fontSize={12} fontWeight="600">12 V</SvgText>
      <Path d={`M 340 ${top - 27} H 236 V 66 H ${heater + 16} V ${pin}`} {...wire} />
      <Path d={`M ${heater - 8} 44 H 140`} {...wire} />
      <Circle cx={152} cy={44} r={12} {...paint("lab-symbol")} />
      <SvgText x={152} y={48.5} textAnchor="middle" {...paint("lab-symbol-letter")}>V</SvgText>
      <Path d="M 164 44 H 182 V 66" {...wire} />
      <Circle cx={heater - 8} cy={44} r={2.2} {...paint("lab-node")} />
      <Circle cx={182} cy={66} r={2.2} {...paint("lab-node")} />
      <SvgText x={372} y={named} textAnchor="middle" {...name}>Supply</SvgText>
      <SvgText x={384} y={124} textAnchor="end" {...name} fontSize={13}>Switch</SvgText>
    </G>
  );
}

const cs = StyleSheet.create({
  lensRow: { flexDirection: "row", gap: 12, alignItems: "center" },
  meters: { flexDirection: "row", gap: 8 },
});

