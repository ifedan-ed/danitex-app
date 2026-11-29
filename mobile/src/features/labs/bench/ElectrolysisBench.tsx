// Electrolysis on the phone (web/src/labs/ElectrolysisBench.tsx, the same
// bench and rules: electrolysis.ts): close the key, set the current with
// the rheostat by the ammeter's needle, time the run on your own stopwatch.
// Acidified water in a Hofmann voltameter gives its gases into two
// graduated tubes, read in a magnified view; copper plates in copper(II)
// tetraoxosulphate(VI) are taken out, rinsed, dried and weighed. The charge
// that has really passed decides what is there, so a late hand on the key
// or a needle off its mark shows in the readings.
import { useState } from "react";
import { Text, View } from "react-native";
import { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { makeStyles } from "@/lib/theme";
import { Act, Control, Pick, Reading, Said, Seen, row } from "./BenchControls";
import { advance, balanceReads, blueness, canSwap, copperDeposited, dry, flowing, grams, letOut, newBench, putIn, resetWatch, rinse, seen,
  setKey, sliderSteps, splint, startWatch, stopWatch, stopwatch, takeOut, tubes, fitElectrodes, weigh, type Bench, type ElectrolysisLab } from "./electrolysis";
import { pointed } from "./guide";
import { Drawing, useKit } from "./kit";
import { Meter } from "./Meter";
import { paint } from "./paint";
import { Pointed } from "./Pointed";
import { readNumber } from "./read";
import { ScaleLens } from "./ScaleLens";
import { Slide } from "./Slide";
import { Stopwatch } from "./Stopwatch";
import type { BenchProps } from "./types";
import { useBenchEvent } from "./useBenchEvent";
import { useTicker } from "./useTicker";

export function ElectrolysisBench({ practical, lab, table, onRecord, focus, onEvent, now = () => performance.now() }: BenchProps<ElectrolysisLab> & {
  /** The wall clock, in milliseconds: the tests hand in their own. */
  now?: () => number;
}) {
  const kit = useKit();
  const st = useSt();
  const water = lab.cell === "water";
  const rows = (practical.table?.rows ?? []).map((r, i) => ({ row: i, minutes: (r?.[lab.time_column] ?? "").trim() }));
  const [at, setAt] = useState(0);
  const [bench, setBench] = useState<Bench>(() => newBench(lab, now()));
  const [cathodeTyped, setCathodeTyped] = useState("");
  const [anodeTyped, setAnodeTyped] = useState("");
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");
  const amps = flowing(lab, bench);
  const clock = useTicker(amps > 0 || bench.started !== null, now, (wall) => setBench((b) => advance(lab, b, wall)));
  // Whatever is pressed happens at the moment it is pressed, not at the last frame drawn.
  const act = (change: (b: Bench) => Bench) => { setBench((b) => change(advance(lab, b, clock.current()))); setSaid(""); };
  // What the cell shows without a press, told to the guide: the ammeter
  // reading the current asked for (to half a division), gas at a carbon
  // anode, and what a splint did.
  useBenchEvent(onEvent, amps > 0 && Math.abs(amps - lab.current_a) <= lab.ammeter_division / 2 ? "current_set" : null);
  useBenchEvent(onEvent, !water && bench.electrodes === "carbon" && amps > 0 ? "carbon" : null);
  useBenchEvent(onEvent, bench.splint.includes("squeaky pop") ? "pop" : bench.splint.includes("relights in") ? "relight" : null);
  const chosen = rows[at];
  if (!chosen) return null;
  const shown = stopwatch(bench);
  const running = bench.started !== null;
  const gas = tubes(lab, bench);
  const reads = balanceReads(lab, bench);
  const done = (r: number) => (water ? [lab.hydrogen_column, lab.oxygen_column] : [lab.cathode_column, lab.anode_column])
    .every((c) => (table[r]?.[c ?? -1] ?? "").trim() !== "");
  const when = `${chosen.minutes} min`;

  const recordGas = () => {
    const c = readNumber(cathodeTyped);
    const a = readNumber(anodeTyped);
    if (c === null || a === null || c < 0 || a < 0) {
      setProblem("Type each volume as a number of cm³, for example 7.4.");
      return;
    }
    onRecord(chosen.row, lab.hydrogen_column ?? 1, cathodeTyped.trim());
    onRecord(chosen.row, lab.oxygen_column ?? 2, anodeTyped.trim());
    setSaid(`Recorded ${cathodeTyped.trim()} cm³ at the cathode and ${anodeTyped.trim()} cm³ at the anode for ${when}.`);
    setProblem("");
    setCathodeTyped("");
    setAnodeTyped("");
    onEvent?.("record");
    if (rows.every((r) => r === chosen || done(r.row))) onEvent?.("complete");
  };
  const recordMass = () => {
    if (!bench.pan) return;
    onRecord(chosen.row, (bench.pan === "cathode" ? lab.cathode_column : lab.anode_column) ?? 0, grams(reads));
    setSaid(`Recorded ${grams(reads)} g as the mass of the ${bench.pan} at ${when}.`);
    onEvent?.("record");
    // The last mass of all: every other row done, and this row's other plate.
    const other = (bench.pan === "cathode" ? lab.anode_column : lab.cathode_column) ?? -1;
    if ((table[chosen.row]?.[other] ?? "").trim() !== "" && rows.every((r) => r === chosen || done(r.row))) onEvent?.("complete");
  };

  return (
    <View style={kit.bench}>
      {water ? <Hofmann lab={lab} bench={bench} amps={amps} /> : <CopperCell lab={lab} bench={bench} amps={amps} reads={reads} />}
      <Seen testID="cell-seen" text={seen(lab, bench)} />
      <View style={st.side}>
        <View style={{ flex: 1, minWidth: 180, gap: 4 }}>
          <Meter name="Ammeter" letter="A" unit="A" value={amps} max={lab.ammeter_max} division={lab.ammeter_division} />
          <Text style={kit.note}>{`The ammeter. One small division is ${lab.ammeter_division} A.`}</Text>
        </View>
        {water ? (
          <View style={{ gap: 4 }}>
            <View style={st.lenses}>
              <View style={st.lens}>
                <ScaleLens vertical name="The cathode’s tube" what="The bottom of the meniscus" unit="cm³" testid="cathode-tube"
                  value={gas.cathode} centre={Math.max(2, gas.cathode)} division={0.2} numbered={5} span={4} />
              </View>
              <View style={st.lens}>
                <ScaleLens vertical name="The anode’s tube" what="The bottom of the meniscus" unit="cm³" testid="anode-tube"
                  value={gas.anode} centre={Math.max(2, gas.anode)} division={0.2} numbered={5} span={4} />
              </View>
            </View>
            <Text style={[kit.note, { maxWidth: 236 }]}>The tubes at the meniscus: cathode left, anode right. 0.2 cm³ a division.</Text>
          </View>
        ) : null}
      </View>

      <Pointed on={pointed(focus, "circuit")}>
        <Control label="The circuit">
          <Act kind={bench.closed ? "outline" : "primary"} icon="plug" label={bench.closed ? "Open the key" : "Close the key"} testID="electrolysis-key"
            onPress={() => { act((b) => setKey(b, !b.closed)); onEvent?.(bench.closed ? "key_opened" : "key_closed"); }} />
          <Slide id="electrolysis-rheostat" label="Rheostat" value={bench.step} max={sliderSteps} leap={20}
            onChange={(step) => act((b) => ({ ...b, step }))}
            less="Rheostat: a little more resistance" more="Rheostat: a little less resistance"
            says={`${Math.round((100 * bench.step) / sliderSteps)}% of the way along the coil`}
            note={`Slide right for less resistance and more current. Set ${lab.current_a.toFixed(2)} A by the ammeter's needle.`} />
        </Control>
      </Pointed>

      <Stopwatch shown={shown} running={running} long speed={bench.speed} speeds={water ? [1, 4, 10] : [1, 10, 60]}
        onStart={() => { act(startWatch); onEvent?.("started"); }} onStop={() => act(stopWatch)} onReset={() => act(resetWatch)}
        onSpeed={(speed) => act((b) => ({ ...b, speed }))} pointed={pointed(focus, "watch")}
        note="Faster, the current and the stopwatch run faster together: the charge passed is the same, but your hand is no quicker." />

      {water ? (
        <Pointed on={pointed(focus, "tubes")}>
          <Control label="The tubes">
            <Act icon="refresh" label="Open the taps and let the gas out" onPress={() => { act(letOut); onEvent?.("let_out"); }} />
            <View style={row}>
              {(["cathode", "anode"] as const).flatMap((tapAt) => (["lighted", "glowing"] as const).map((kind) => (
                <Act key={tapAt + kind} label={`${kind === "lighted" ? "Lighted" : "Glowing"} splint at the ${tapAt}`} onPress={() => act((b) => splint(lab, b, tapAt, kind))} />
              )))}
            </View>
            {bench.splint ? <Seen testID="splint-seen" text={bench.splint} /> : null}
          </Control>
        </Pointed>
      ) : (
        <Pointed on={pointed(focus, "plates")}>
          <Control label="The electrodes">
            <Pick label="Electrodes" value={bench.electrodes} onChange={(v) => act((b) => fitElectrodes(b, v))}
              options={(["copper", "carbon"] as const).map((k) => ({ value: k, label: k === "copper" ? "Copper plates" : "Carbon rods" }))} />
            {!canSwap(bench, bench.electrodes === "copper" ? "carbon" : "copper") ? (
              <Text style={kit.note}>{bench.closed ? "Open the key to change the electrodes." : "Take the copper plates out first to use the carbon rods."}</Text>
            ) : null}
            <View style={row}>
              {bench.plates === "cell"
                ? <Act disabled={bench.closed || bench.electrodes !== "copper"} label="Take the plates out" onPress={() => { act(takeOut); onEvent?.("take_out"); }} />
                : <Act disabled={bench.electrodes !== "copper"} label="Put the plates in the cell" onPress={() => { act(putIn); onEvent?.("put_in"); }} />}
              <Act disabled={bench.plates !== "out"} label="Rinse in distilled water" onPress={() => { act(rinse); onEvent?.("rinse"); }} />
              <Act disabled={bench.plates !== "out"} label="Rinse in propanone and dry" onPress={() => { act(dry); onEvent?.("dry"); }} />
            </View>
            <View style={row}>
              <Act kind={bench.pan === "cathode" ? "primary" : "outline"} disabled={bench.plates !== "out"} label="Weigh the cathode" onPress={() => { act((b) => weigh(b, "cathode")); onEvent?.("weigh"); }} />
              <Act kind={bench.pan === "anode" ? "primary" : "outline"} disabled={bench.plates !== "out"} label="Weigh the anode" onPress={() => { act((b) => weigh(b, "anode")); onEvent?.("weigh"); }} />
            </View>
            <Text style={kit.note} testID="plates-state">{platesWords(bench)}</Text>
          </Control>
        </Pointed>
      )}

      <Pointed on={pointed(focus, "reading")}>
        <Control label="Time in the table">
          <Pick label="Time in the table" value={String(at)} onChange={(v) => { setAt(Number(v)); setSaid(""); }}
            options={rows.map((r, i) => ({ value: String(i), label: `${r.minutes} min`, done: done(r.row) }))} />
          {water ? (
            <>
              <View style={row}>
                <View style={{ gap: 4 }}>
                  <Text style={st.symbol}>{`Cathode at ${when}`}</Text>
                  <Reading label={`Cathode volume at ${when}`} value={cathodeTyped} unit="cm³" invalid={problem !== ""} onChange={(v) => { setCathodeTyped(v); setProblem(""); }} />
                </View>
                <View style={{ gap: 4 }}>
                  <Text style={st.symbol}>{`Anode at ${when}`}</Text>
                  <Reading label={`Anode volume at ${when}`} value={anodeTyped} unit="cm³" invalid={problem !== ""} onChange={(v) => { setAnodeTyped(v); setProblem(""); }} onSubmit={recordGas} />
                </View>
              </View>
              <Act kind="primary" label="Record" disabled={cathodeTyped.trim() === "" || anodeTyped.trim() === ""} onPress={recordGas} />
            </>
          ) : (
            <Act kind="primary" disabled={!bench.pan || bench.plates !== "out"} onPress={recordMass}
              label={bench.pan && bench.plates === "out" ? `Record ${grams(reads)} g as the ${bench.pan} at ${when}` : "Put a plate on the balance to record it"} />
          )}
          <Said text={said} problem={problem} />
        </Control>
      </Pointed>
    </View>
  );
}

function platesWords(b: Bench): string {
  if (b.plates === "cell") return "The copper plates are in the cell.";
  const wet = { solution: "wet with the solution", water: "wet with distilled water", dry: "clean and dry", crust: "dry, but never rinsed" }[b.wet];
  return `The copper plates are on the tile, ${wet}.${b.pan ? ` The ${b.pan} is on the balance.` : ""}`;
}

// The battery, the key, the rheostat and the ammeter, drawn as a strip of
// circuit joining the two electrodes' leads, which come to it from `from`.
function Circuit({ y, from, left, right, closed }: { y: number; from: number; left: number; right: number; closed: boolean }) {
  const mid = (left + right) / 2;
  return (
    <G>
      <Path d={`M ${left} ${from} L ${left} ${y} L ${mid - 50} ${y}`} {...paint("lab-wire")} />
      {/* The battery: the long plate is positive, towards the anode's side. */}
      <Line x1={mid - 50} y1={y - 5} x2={mid - 50} y2={y + 5} {...paint("lab-cell-short")} />
      <Line x1={mid - 44} y1={y - 9} x2={mid - 44} y2={y + 9} {...paint("lab-wire")} />
      <Path d={`M ${mid - 44} ${y} L ${mid - 34} ${y}`} {...paint("lab-wire")} />
      {/* The key. */}
      <Circle cx={mid - 34} cy={y} r={2.2} {...paint("lab-terminal")} />
      <Line x1={mid - 34} y1={y} x2={mid - 20} y2={closed ? y : y - 8} {...paint("lab-key")} />
      <Circle cx={mid - 20} cy={y} r={2.2} {...paint("lab-terminal")} />
      {/* The rheostat. */}
      <Path d={`M ${mid - 20} ${y} L ${mid - 14} ${y} l 3 -5 l 5 10 l 5 -10 l 5 10 l 5 -10 l 5 10 l 5 -10 l 3 5 L ${mid + 26} ${y}`} {...paint("lab-wire is-resistor")} />
      <Path d={`M ${mid - 12} ${y + 9} L ${mid + 18} ${y - 11}`} {...paint("lab-wire")} />
      <Path d={`M ${mid + 18} ${y - 11} l -6 1 l 3 4 z`} {...paint("lab-arrow")} />
      {/* The ammeter. */}
      <Circle cx={mid + 36} cy={y} r={10} {...paint("lab-symbol")} />
      <SvgText x={mid + 36} y={y + 4.5} textAnchor="middle" {...paint("lab-symbol-letter is-small")}>A</SvgText>
      <Path d={`M ${mid + 46} ${y} L ${right} ${y} L ${right} ${from}`} {...paint("lab-wire")} />
    </G>
  );
}

// Bubbles rising between two heights: their places follow the bench's own
// clock, so they move only while the current flows.
function Bubbles({ x, from, to, n, time, rate, spread = 5 }: { x: number; from: number; to: number; n: number; time: number; rate: number; spread?: number }) {
  const span = Math.max(1, from - to);
  return (
    <G>
      {Array.from({ length: n }, (_, i) => {
        const y = from - (((time * rate * 30) + (i * span) / n) % span);
        return <Circle key={i} cx={x + ((i * 7) % (spread * 2)) - spread} cy={y} r={1.3 + (i % 3) * 0.4} {...paint("lab-bubble is-dark")} />;
      })}
    </G>
  );
}

function Hofmann({ lab, bench, amps }: { lab: ElectrolysisLab; bench: Bench; amps: number }) {
  const W = 320;
  const H = 360;
  const top = 46;
  const px = 4; // per cm³
  const cap = lab.tube_cm3 ?? 50;
  const bottom = top + cap * px + 18;
  const gas = tubes(lab, bench);
  const tubesAt = [{ x: 82, v: gas.cathode, name: "Cathode (−)" }, { x: 238, v: gas.anode, name: "Anode (+)" }];
  // The reservoir's level rises as the gas pushes the solution up into it.
  const lift = (gas.cathode + gas.anode) * 0.9;
  const described = "A Hofmann voltameter full of dilute acid, a platinum electrode at the foot of each side tube, joined through a key, a rheostat and an ammeter to a battery. " +
    `${seen(lab, bench)} Gas has collected at the top of ${gas.cathode > 0.05 ? "both tubes, more at the cathode" : "neither tube yet"}.`;
  const [c, a] = tubesAt as [(typeof tubesAt)[number], (typeof tubesAt)[number]];
  return (
    <Drawing w={W} h={H} label={described} maxWidth={420} testID="hofmann">
      <Rect x={0} y={0} width={W} height={H} fill="#ffffff" />
      {/* The reservoir, its bulb, and the cross-tube joining the three. */}
      <Rect x={146} y={top + 40} width={28} height={bottom - top - 40} {...paint("lab-liquid is-water")} />
      <Rect x={146} y={top + 40 - lift} width={28} height={lift} {...paint("lab-liquid is-water")} />
      <Path d={`M 146 ${bottom} L 146 ${top + 40} C 120 ${top + 30} 120 ${top - 20} 160 ${top - 26} C 200 ${top - 20} 200 ${top + 30} 174 ${top + 40} L 174 ${bottom}`} {...paint("lab-glass")} />
      <Rect x={c.x - 12} y={bottom} width={a.x - c.x + 24} height={16} {...paint("lab-liquid is-water")} />
      <Path d={`M ${c.x - 12} ${bottom} L ${c.x - 12} ${bottom + 16} L ${a.x + 12} ${bottom + 16} L ${a.x + 12} ${bottom}`} {...paint("lab-glass")} />
      {tubesAt.map((t) => {
        const level = top + t.v * px;
        const cathode = t.name.startsWith("C");
        return (
          <G key={t.name}>
            <Rect x={t.x - 12} y={level} width={24} height={bottom - level} {...paint("lab-liquid is-water")} />
            <Rect x={t.x - 12} y={top} width={24} height={Math.max(0, level - top)} {...paint("lab-gas")} />
            <Path d={`M ${t.x - 12} ${level} Q ${t.x} ${level + 4} ${t.x + 12} ${level}`} {...paint("lab-meniscus")} />
            <Path d={`M ${t.x - 12} ${bottom} L ${t.x - 12} ${top} M ${t.x + 12} ${top} L ${t.x + 12} ${bottom}`} {...paint("lab-glass")} />
            {/* The tap. */}
            <Rect x={t.x - 4} y={top - 20} width={8} height={20} {...paint("lab-glass-tap")} />
            <Rect x={t.x - 9} y={top - 13} width={18} height={6} rx={2} {...paint("lab-metal-dark")} />
            {/* Graduations: every cm³, longer every 5, numbered every 10 from the top down. */}
            {Array.from({ length: cap + 1 }, (_, k) => (
              <G key={k}>
                <Line x1={t.x + 12 - (k % 10 === 0 ? 10 : k % 5 === 0 ? 7 : 4)} x2={t.x + 12} y1={top + k * px} y2={top + k * px} {...paint("lab-glass-mark")} />
                {k % 10 === 0 ? <SvgText x={t.x + 16} y={top + k * px + 3.5} {...paint("lab-rule-number")}>{String(k)}</SvgText> : null}
              </G>
            ))}
            {/* The platinum electrode at the foot of the tube. */}
            <Rect x={t.x - 4} y={bottom - 30} width={8} height={18} {...paint("lab-platinum")} />
            <Line x1={t.x} y1={bottom - 12} x2={t.x} y2={bottom + 34} {...paint("lab-wire")} />
            {amps > 0 ? <Bubbles x={t.x} from={bottom - 30} to={level + 3} n={cathode ? 8 : 4} time={bench.time} rate={cathode ? 1 : 0.5} /> : null}
            <SvgText x={cathode ? t.x - 6 : t.x + 6} y={bottom + 40} textAnchor={cathode ? "end" : "start"} {...paint("lab-part")}>{t.name}</SvgText>
          </G>
        );
      })}
      <Circuit y={H - 14} from={bottom + 34} left={c.x} right={a.x} closed={bench.closed} />
    </Drawing>
  );
}

function CopperCell({ lab, bench, amps, reads }: { lab: ElectrolysisLab; bench: Bench; amps: number; reads: number }) {
  const W = 380;
  const H = 320;
  const beaker = { x: 24, y: 112, w: 160, h: 150 };
  const surface = beaker.y + 26;
  const plate = { cathode: 52, anode: 156 };
  const coat = Math.min(5, copperDeposited(bench.copperQ, 1) * 8);
  const carbonCoat = Math.min(4, copperDeposited(bench.carbonQ, 1) * 8);
  const out = bench.plates === "out";
  const carbon = bench.electrodes === "carbon";
  const inCell = carbon || !out;
  const wet = out && (bench.wet === "solution" || bench.wet === "water");
  const described = "A beaker of blue copper(II) tetraoxosulphate(VI) solution, joined through a key, a rheostat and an ammeter to a battery; a tile and a balance beside it. " +
    `${seen(lab, bench)} The balance reads ${grams(reads)} g.`;
  // A plate drawn upright in the cell, or lying on the tile. A wet plate
  // has a blue sheen round it (the website's drop shadow).
  const plateAt = (which: "cathode" | "anode", x: number, y: number, lying: boolean) => {
    const thick = which === "cathode" ? 8 + coat : Math.max(3, 8 - coat);
    const look = paint(`lab-copper${which === "cathode" && coat > 0.2 ? " is-plated" : ""}`);
    return lying ? (
      <G key={which}>
        {wet ? <Rect x={x - 1.5} y={y - thick - 1.5} width={59} height={thick + 3} rx={2.5} fill="#3b9be0" opacity={0.45} /> : null}
        <Rect x={x} y={y - thick} width={56} height={thick} rx={1.5} {...look} />
      </G>
    ) : <Rect key={which} x={x - thick / 2} y={beaker.y - 18} width={thick} height={118} rx={1.5} {...look} />;
  };
  const sheetH = H - 40;
  return (
    <Drawing w={W} h={sheetH} label={described} maxWidth={460} testID="copper-cell">
      <Rect x={0} y={0} width={W} height={sheetH} fill="#ffffff" />
      <Rect x={0} y={H - 52} width={W} height={10} {...paint("lab-top")} />
      {/* The solution, fading only where carbon rods take the copper out of it. */}
      <Rect x={beaker.x} y={surface} width={beaker.w} height={beaker.y + beaker.h - surface} {...paint("lab-liquid is-copper-sulphate")} opacity={0.25 + 0.6 * blueness(bench)} />
      <Path d={`M ${beaker.x} ${beaker.y} L ${beaker.x} ${beaker.y + beaker.h} L ${beaker.x + beaker.w} ${beaker.y + beaker.h} L ${beaker.x + beaker.w} ${beaker.y}`} {...paint("lab-glass")} />
      <Rect x={beaker.x - 6} y={beaker.y - 24} width={beaker.w + 12} height={8} rx={2} {...paint("lab-wood")} />
      {carbon ? (
        <G>
          <Rect x={plate.cathode - 5 - carbonCoat / 2} y={beaker.y - 20} width={10 + carbonCoat} height={118} rx={3} {...paint("lab-carbon")} />
          {carbonCoat > 0.2 ? <Rect x={plate.cathode - 5 - carbonCoat / 2} y={surface + 6} width={10 + carbonCoat} height={beaker.y + 98 - surface - 6} rx={3} {...paint("lab-copper is-plated")} /> : null}
          <Rect x={plate.anode - 5} y={beaker.y - 20} width={10} height={118} rx={3} {...paint("lab-carbon")} />
          {amps > 0 ? <Bubbles x={plate.anode} from={beaker.y + 96} to={surface + 2} n={7} time={bench.time} rate={0.6} spread={7} /> : null}
        </G>
      ) : (
        !out ? <>{plateAt("cathode", plate.cathode, 0, false)}{plateAt("anode", plate.anode, 0, false)}</> : null
      )}
      {inCell ? (
        <>
          <SvgText x={plate.cathode - 8} y={beaker.y + beaker.h + 16} textAnchor="start" {...paint("lab-part")}>Cathode (−)</SvgText>
          <SvgText x={plate.anode + 8} y={beaker.y + beaker.h + 16} textAnchor="end" {...paint("lab-part")}>Anode (+)</SvgText>
        </>
      ) : null}
      {/* The tile, with the copper plates on it when they are out. */}
      <Rect x={200} y={H - 70} width={74} height={18} rx={2} {...paint("lab-tile")} />
      {out && bench.pan !== "cathode" ? plateAt("cathode", 209, H - 70, true) : null}
      {out && bench.pan !== "anode" ? plateAt("anode", 209, H - 70 - (bench.pan === "cathode" ? 0 : 14), true) : null}
      {/* The balance, its pan and its display. */}
      <Rect x={284} y={H - 82} width={88} height={30} rx={5} {...paint("lab-metal")} />
      <Rect x={292} y={H - 74} width={72} height={17} rx={2} {...paint("lab-display")} />
      <SvgText x={360} y={H - 61} textAnchor="end" {...paint("lab-display-text")} fontFamily="monospace">{grams(reads)}</SvgText>
      <Rect x={294} y={H - 92} width={68} height={6} rx={3} {...paint("lab-metal-dark")} />
      {out && bench.pan ? plateAt(bench.pan, 300, H - 92, true) : null}
      <SvgText x={328} y={H - 102 - (out && bench.pan ? 12 : 0)} textAnchor="middle" {...paint("lab-part")}>{out && bench.pan ? `The ${bench.pan}` : "Balance"}</SvgText>
      <Circuit y={40} from={beaker.y - 20} left={plate.cathode} right={plate.anode} closed={bench.closed} />
    </Drawing>
  );
}

const useSt = makeStyles((colors) => ({
  side: { flexDirection: "row", flexWrap: "wrap", gap: 12, alignItems: "flex-start" },
  lenses: { flexDirection: "row", gap: 8 },
  lens: { width: 110 },
  symbol: { color: colors.muted, fontSize: 13, fontWeight: "700" },
}));
