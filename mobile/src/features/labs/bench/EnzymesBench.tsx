// Amylase and temperature on the phone (web/src/labs/EnzymesBench.tsx, the
// same bench and rules: enzymes.ts): stand the starch and the amylase in
// the bath until the thermometer reads its temperature, pour one into the
// other and start the stopwatch together, then put a drop of the mixture on
// the iodine in the next well every half minute. The time is the first drop
// that leaves the iodine yellowish-brown. The reaction runs at whatever
// temperature the mixture really is, so a learner who mixes before the
// tubes are warm gets the answer that hurry gives.
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Circle, G, Path, Rect, Text as SvgText } from "react-native-svg";

import { Act, Control, Pick, Reading, Said, Seen, row } from "./BenchControls";
import { advance, cleanTile, lookWords, mix, newBench, resetWatch, spot, standInBath, startWatch, stopWatch, stopwatch, thermometer, wells,
  type Bench, type EnzymesLab } from "./enzymes";
import { pointed } from "./guide";
import { Drawing, useKit } from "./kit";
import { paint } from "./paint";
import { Pointed } from "./Pointed";
import { readNumber } from "./read";
import { ScaleLens } from "./ScaleLens";
import { Stopwatch, watchClock } from "./Stopwatch";
import type { BenchProps } from "./types";
import { useBenchEvent } from "./useBenchEvent";
import { useTicker } from "./useTicker";

const W = 380;
const H = 300;
const bath = { x: 16, y: 96, w: 150, h: 150 };
const tileAt = { x: 196, y: 100, cols: 6, gap: 30 };
const control = "control";

export function EnzymesBench({ practical, lab, table, onRecord, focus, onEvent, now = () => performance.now() }: BenchProps<EnzymesLab> & {
  /** The wall clock, in milliseconds: the tests hand in their own. */
  now?: () => number;
}) {
  const kit = useKit();
  const rows = (practical.table?.rows ?? []).map((r, i) => ({ row: i, temp: Number((r?.[lab.temperature_column] ?? "").trim()) }));
  const [choice, setChoice] = useState("0");
  const boiled = choice === control;
  const chosen = boiled ? undefined : rows[Number(choice)];
  const bathTemp = chosen?.temp ?? lab.reference_c;
  const [bench, setBench] = useState<Bench>(() => newBench(lab, rows[0]?.temp ?? lab.reference_c, false, now()));
  const [typed, setTyped] = useState("");
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");
  const moving = bench.started !== null || bench.inBath || bench.mixed;
  const clock = useTicker(moving, now, (wall) => setBench((b) => advance(lab, b, wall)));
  // Whatever is pressed happens at the moment it is pressed, not at the last frame drawn.
  const act = (change: (b: Bench) => Bench) => { setBench((b) => change(advance(lab, b, clock.current()))); setSaid(""); };
  const choose = (v: string) => {
    setChoice(v);
    const r = v === control ? undefined : rows[Number(v)];
    // A new bath is fresh solutions and a clean tile; the speed is kept.
    setBench((b) => ({ ...newBench(lab, r?.temp ?? lab.reference_c, v === control, clock.current()), speed: b.speed }));
    setTyped("");
    setSaid("");
    setProblem("");
    if (v === control) onEvent?.("control");
  };
  // What the bench shows without a press, told to the guide: the starch at
  // the bath's temperature, and what each drop does to the iodine.
  const drop = bench.tile[bench.tile.length - 1];
  useBenchEvent(onEvent, bench.inBath && !bench.mixed && Math.abs(thermometer(bench) - bench.bath) <= 0.5 ? `at ${choice}` : null, "at_temperature");
  useBenchEvent(onEvent, drop ? `drop ${bench.tile.length} ${drop.look}` : null, drop?.look === "blue-black" ? "blue_black" : drop?.look === "purple" ? "purple" : "starch_gone");
  const shown = stopwatch(bench);
  const running = bench.started !== null;
  const recorded = (r: number) => (table[r]?.[lab.time_column] ?? "").trim();
  const record = () => {
    const v = readNumber(typed);
    if (!chosen) return;
    if (v === null || v <= 0) {
      setProblem("Type the time in minutes, for example 2.5 for 2 minutes 30 seconds.");
      return;
    }
    onRecord(chosen.row, lab.time_column, typed.trim());
    setSaid(`Recorded ${typed.trim()} minutes at ${chosen.temp} °C.`);
    onEvent?.("record");
    if (rows.every((r) => r === chosen || recorded(r.row) !== "")) onEvent?.("complete");
    setProblem("");
    setTyped("");
  };

  const temp = thermometer(bench);
  const described = `A water bath at ${bathTemp} °C, a tube of starch solution with a thermometer in it and a tube of ${boiled ? "boiled " : ""}amylase solution, ` +
    `${bench.inBath ? "both standing in the bath" : "both in the rack"}${bench.mixed ? ", the amylase now poured into the starch" : ""}. ` +
    `A spotting tile with a drop of iodine in each well; ${bench.tile.length} of them have had a drop of the mixture.` +
    (drop ? ` The last turned the iodine ${lookWords[drop.look]}.` : "");
  const tubeX = bench.inBath ? [56, 104] : [210, 250];
  const tubeTop = bench.inBath ? bath.y - 40 : 18;
  const tubes = bench.mixed ? [{ x: tubeX[0], what: "mixture" }] : [{ x: tubeX[0], what: "starch" }, { x: tubeX[1], what: "amylase" }];
  return (
    <View style={kit.bench}>
      <Drawing w={W} h={H} label={described} testID="enzymes-stage">
        <Rect x={0} y={0} width={W} height={H} fill="#ffffff" />
        <Rect x={0} y={H - 14} width={W} height={14} {...paint("lab-top")} />
        {/* The water bath, its temperature on its front. */}
        <Rect x={bath.x} y={bath.y + 18} width={bath.w} height={bath.h - 18} {...paint("lab-liquid is-water")} />
        <Path d={`M ${bath.x} ${bath.y} L ${bath.x} ${bath.y + bath.h} L ${bath.x + bath.w} ${bath.y + bath.h} L ${bath.x + bath.w} ${bath.y}`} {...paint("lab-glass")} />
        <SvgText x={bath.x + bath.w / 2} y={bath.y + bath.h - 10} textAnchor="middle" {...paint("lab-part")}>{`Water bath, ${bathTemp} °C`}</SvgText>
        {/* The rack, empty while the tubes are in the bath. */}
        <Rect x={190} y={128} width={80} height={10} rx={2} {...paint("lab-wood")} />
        {tubes.map((t) => {
          const fill = t.what === "amylase" ? 34 : t.what === "starch" ? 70 : 84;
          const bottom = tubeTop + 120;
          return (
            <G key={t.what}>
              <Rect x={t.x - 9} y={bottom - fill} width={18} height={fill} {...paint(`lab-liquid ${t.what === "amylase" ? "is-amylase" : "is-starch"}`)} />
              <Path d={`M ${t.x - 9} ${tubeTop} L ${t.x - 9} ${bottom - 9} A 9 9 0 0 0 ${t.x + 9} ${bottom - 9} L ${t.x + 9} ${tubeTop}`} {...paint("lab-glass")} />
              <SvgText x={t.what === "amylase" ? t.x : t.x - 4} y={tubeTop - 6} textAnchor={t.what === "amylase" ? "middle" : "end"} {...paint("lab-part")}>
                {t.what === "mixture" ? "Mixture" : t.what === "starch" ? "Starch" : boiled ? "Boiled amylase" : "Amylase"}
              </SvgText>
              {t.what !== "amylase" ? (
                <>
                  <Rect x={t.x + 2} y={tubeTop - 26} width={4} height={140} rx={2} {...paint("lab-thermometer")} />
                  <Circle cx={t.x + 4} cy={bottom - 10} r={3} {...paint("lab-thread-fill")} />
                </>
              ) : null}
            </G>
          );
        })}
        {/* The spotting tile: a drop of iodine in each well, and what each drop of the mixture did to it. */}
        <Rect x={tileAt.x - 18} y={tileAt.y + 54} width={tileAt.cols * tileAt.gap + 8} height={(wells / tileAt.cols) * 30 + 6} rx={5} {...paint("lab-tile")} />
        {Array.from({ length: wells }, (_, i) => {
          const w = bench.tile[i];
          const cx = tileAt.x + (i % tileAt.cols) * tileAt.gap;
          const cy = tileAt.y + 66 + Math.floor(i / tileAt.cols) * 30;
          return (
            <G key={i}>
              <Circle cx={cx} cy={cy} r={8.5} {...paint("lab-well")} />
              <Circle cx={cx} cy={cy} r={6.5} {...paint(`lab-liquid is-iodine-${w ? w.look : "iodine"}`)} />
              {w ? <SvgText x={cx} y={cy + 16} textAnchor="middle" {...paint("lab-well-time")}>{watchClock(w.at).replace(/\.\d$/, "")}</SvgText> : null}
            </G>
          );
        })}
      </Drawing>

      <View style={st.lensRow}>
        <View style={st.lens}>
          <ScaleLens vertical rising thread name={bench.mixed ? "The thermometer in the mixture" : "The thermometer in the starch"} what="The top of the thread" unit="°C"
            testid="tube-thermometer" value={temp} division={1} numbered={5} span={20} />
        </View>
        <View style={{ flex: 1, gap: 8 }}>
          <Text style={kit.note}>The thermometer, magnified. One small division is 1 °C.</Text>
          <Seen testID="tile-seen" text={drop ? `Drop ${bench.tile.length}, at ${watchClock(drop.at)}: the iodine is ${lookWords[drop.look]}.` : "No drops on the tile yet."} />
        </View>
      </View>

      <Pointed on={pointed(focus, "bath")}>
        <Control label="Water bath">
          <Pick label="Water bath" value={choice} onChange={choose}
            options={[...rows.map((r, i) => ({ value: String(i), label: `${r.temp} °C`, done: recorded(r.row) !== "" })),
              { value: control, label: "Control: boiled amylase" }]} />
          <Text style={kit.note}>A new bath gives fresh solutions and a clean tile.</Text>
        </Control>
      </Pointed>

      <Pointed on={pointed(focus, "tubes")}>
        <Control label="The tubes">
          <View style={row}>
            <Act kind={bench.inBath ? "outline" : "primary"} icon="flask" disabled={bench.inBath} label={bench.inBath ? "Standing in the bath" : "Stand both tubes in the bath"}
              onPress={() => { act(standInBath); onEvent?.("bath"); }} />
            <Act icon="flask" disabled={bench.mixed} label="Pour the amylase into the starch" onPress={() => { act(mix); onEvent?.("mix"); }} />
          </View>
          <View style={row}>
            <Act kind="primary" icon="plus" disabled={bench.tile.length >= wells} label="Add a drop to the next well" onPress={() => { act(spot); onEvent?.("spot"); }} testID="enzymes-drop" />
            <Act kind="ghost" icon="reset" disabled={bench.tile.length === 0} label="Use a clean tile" onPress={() => act(cleanTile)} />
          </View>
        </Control>
      </Pointed>

      <Stopwatch shown={shown} running={running} long speed={bench.speed} speeds={[1, 10, 30]}
        onStart={() => act(startWatch)} onStop={() => act(stopWatch)} onReset={() => act(resetWatch)} onSpeed={(speed) => act((b) => ({ ...b, speed }))}
        pointed={pointed(focus, "watch")}
        note="Faster, the bath, the reaction and the stopwatch run faster together: the times are the same, but your hand is no quicker." />

      <Pointed on={pointed(focus, "reading")}>
        <Control label={chosen ? `Time for the starch to disappear at ${chosen.temp} °C` : "The control has no row in the table"}>
          <View style={row}>
            <Reading label="Time for the starch to disappear, in minutes" value={typed} unit="min" invalid={problem !== ""} disabled={!chosen}
              onChange={(v) => { setTyped(v); setProblem(""); }} onSubmit={record} />
            <Act kind="primary" label="Record" disabled={!chosen || typed.trim() === ""} onPress={record} />
          </View>
          <Said text={said} problem={problem} />
        </Control>
      </Pointed>
    </View>
  );
}

const st = StyleSheet.create({
  lensRow: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  lens: { width: 96 },
});
