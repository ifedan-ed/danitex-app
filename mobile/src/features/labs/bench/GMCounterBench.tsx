// The GM counter on the phone (the website's web/src/labs/
// GMCounterBench.tsx, drawn with react-native-svg). Count the background
// with the source in its box; take the source out with the tongs and set
// the tube's window at the stated distance by the rule (read in the
// magnified view, its value never said); then count for the preset time at
// each time on the stopwatch (half-life: the generator shaken first, the
// watch started as its layers separate) or through each absorber
// (absorption), and record what the scaler shows. The scaler's count is
// the practical's stored one for a reading counted as stated, worked from
// it otherwise (gm.ts, the server's own sums).
import { useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import { G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { Button, Chip, Segmented } from "@/components/ui";
import { makeStyles } from "@/lib/theme";
import { pointed } from "./guide";
import { digits, gates, isLate, isShort, nearestCm, reference, rowFor, rowsOf, scaled, separation, settleS, shakeS, slotOf, stepFor, steps, tubeAt,
  type GMCondition, type GMLab } from "./gm";
import { Drawing, ink, Label, Said, useKit } from "./kit";
import { Pointed } from "./Pointed";
import { ScaleLens } from "./ScaleLens";
import { Slide } from "./Slide";
import { Stopwatch } from "./Stopwatch";
import type { BenchProps } from "./types";
import { useBenchEvent } from "./useBenchEvent";
import { useTicker } from "./useTicker";

const speeds = [1, 2, 5, 10, 20] as const;

// A count on the scaler (as on the website): its start on the bench's
// clock, its preset time, how it was taken and whether the source was in
// its box, the stored reading it is worked from, the stopwatch's reading
// as it began, and when it was stopped by hand.
interface Count { id: number; start: number; gate: number; cond: GMCondition; inBox: boolean; ref: number; watchAt: number | null; stop: number | null }

export function GMCounterBench({ practical, lab, table, onRecord, focus, onEvent, now = () => performance.now() }: BenchProps<GMLab> & {
  /** The wall clock, in milliseconds: the tests hand in their own. */
  now?: () => number;
}) {
  const kit = useKit();
  const st = useSt();
  const half = lab.mode === "half_life";
  const rows = useMemo(() => rowsOf(practical, lab), [practical, lab]);
  const [speed, setSpeed] = useState(1);
  // The bench's clock: where it stood at the last change of speed. State,
  // not a ref, as the render reads it (it changes only with the speed).
  const [base, setBase] = useState<{ sim: number; wall: number }>(() => ({ sim: 0, wall: now() }));
  const [wall, setWall] = useState(() => now());
  const simAt = (w: number) => base.sim + ((w - base.wall) / 1000) * speed;
  const [boxed, setBoxed] = useState(true);
  const [step, setStep] = useState(() => stepFor(lab.start_cm));
  const [slot, setSlot] = useState<readonly number[]>([]);
  const [shakeAt, setShakeAt] = useState<number | null>(null);
  const [watch, setWatch] = useState<{ from: number | null; held: number }>({ from: null, held: 0 });
  const [gate, setGate] = useState<number>(gates[0]);
  const [count, setCount] = useState<Count | null>(null);
  const [recordedAt, setRecordedAt] = useState<number | null>(null);
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");
  const ids = useRef(0);

  const sim = simAt(wall);
  const d = tubeAt(step);
  const inSlot = useMemo(() => new Set(slot), [slot]);
  const stack = slotOf(lab, inSlot);
  const stackMm = stack.al_mm + stack.paper_mm + stack.lead_mm;
  const closest = Math.max(nearestCm, stackMm / 10 + 0.2);
  const since = shakeAt === null ? null : sim - shakeAt;
  const sep = separation(since);
  const shaking = since !== null && since < shakeS;
  // The scaler's gate closes on its preset time, to a microsecond.
  const ran = count ? Math.max(0, (count.stop ?? sim) - count.start) : 0;
  const elapsed = count ? (ran >= count.gate - 1e-6 ? count.gate : ran) : 0;
  const full = count !== null && count.stop === null && elapsed === count.gate;
  const counting = count !== null && count.stop === null && !full;
  const shownCount = count ? scaled(lab, count.ref, { ...count.cond, seconds: elapsed }) : 0;
  const watchRunning = watch.from !== null;
  const watchShown = watch.from === null ? watch.held : watch.held + (sim - watch.from);
  const moving = counting || watchRunning || (since !== null && since < shakeS + settleS + 0.5);
  const clock = useTicker(moving, now, setWall);

  useBenchEvent(onEvent, full ? `counted ${count.id}` : null, "counted");
  useBenchEvent(onEvent, full && isShort(lab, count.gate, count.inBox) ? `short ${count.id}` : null, "short");
  useBenchEvent(onEvent, full && count.inBox ? `background ${count.id}` : null, "background");
  useBenchEvent(onEvent, half && sep === 1 ? `separated ${shakeAt}` : null, "separated");
  useBenchEvent(onEvent, !boxed && Math.abs(d - lab.distance_cm) < 1e-6 ? "placed" : null);
  useBenchEvent(onEvent, recordedAt !== null && Math.abs(d - recordedAt) > 1e-6 ? `moved ${recordedAt}` : null, "moved");

  const tick = () => {
    const w = clock.current();
    setWall(w);
    return simAt(w);
  };
  const changeSpeed = (s: number) => {
    const w = clock.current();
    setBase({ sim: simAt(w), wall: w });
    setWall(w);
    setSpeed(s);
  };
  const still = () => {
    if (!counting) return true;
    setProblem("Leave the set-up as it is until the count ends.");
    return false;
  };
  const condition = (t: number): GMCondition => ({
    boxed: boxed || (half && shakeAt === null),
    start_s: half && shakeAt !== null ? t - (shakeAt + shakeS + settleS) : 0,
    seconds: gate,
    distance_cm: d,
    ...stack,
  });
  const startCount = () => {
    if (half && shaking) { setProblem("Stand the bottle up first."); return; }
    const t = tick();
    const cond = condition(t);
    ids.current += 1;
    setCount({ id: ids.current, start: t, gate, cond, inBox: boxed, ref: reference(lab, cond), watchAt: watchRunning ? watchShown : null, stop: null });
    setSaid("");
    setProblem("");
    onEvent?.("count");
    if (half && !cond.boxed && isLate(rows, cond.start_s)) onEvent?.("late");
  };
  const stopCount = () => {
    if (!count) return;
    setCount({ ...count, stop: tick() });
    onEvent?.("early");
  };
  const toggleBox = () => {
    if (!still() || shaking) return;
    tick();
    setBoxed(!boxed);
    setProblem("");
    onEvent?.(boxed ? "out" : "boxed");
  };
  const shake = () => {
    if (!still()) return;
    setShakeAt(tick());
    setProblem("");
    onEvent?.("shake");
  };
  const slide = (to: number) => {
    if (!still()) return;
    tick();
    const next = Math.min(steps, Math.max(stepFor(closest), to));
    setStep(next);
    setProblem(next > to ? "The sheets in the slot leave no more room." : "");
  };
  const toggleSheet = (i: number) => {
    if (!still()) return;
    const a = (lab.absorbers ?? [])[i];
    if (!a) return;
    const on = !inSlot.has(i);
    if (on && (stackMm + a.mm) / 10 + 0.2 > d + 1e-6) { setProblem("No room in the slot: move the tube back first."); return; }
    tick();
    setSlot(on ? [...slot, i] : slot.filter((x) => x !== i));
    setProblem("");
    onEvent?.("absorber");
    if (on && a.material === "paper") onEvent?.("paper");
    if (on && a.material === "lead") onEvent?.("lead");
  };
  const watchStart = () => { setWatch({ from: tick(), held: watch.held }); onEvent?.("started"); };
  const watchStop = () => { const t = tick(); setWatch({ from: null, held: watchShown + (t - sim) }); };

  const done = count !== null && (full || count.stop !== null);
  const row = done ? rowFor(lab, rows, count.cond, count.watchAt) : null;
  const recorded = (r: number) => (table[r]?.[lab.count_column] ?? "").trim();
  const record = () => {
    if (!count || !row) return;
    onRecord(row.row, lab.count_column, String(shownCount));
    setRecordedAt(d);
    setSaid(`Recorded ${shownCount} for ${half ? `t = ${row.shown} s` : `${row.shown} mm`}.`);
    onEvent?.("record");
    if (rows.every((x) => x.row === row.row || recorded(x.row) !== "")) onEvent?.("complete");
  };

  return (
    <View style={kit.bench}>
      <Pointed on={pointed(focus, "tube", "bottle", "source")}>
        <View style={kit.stage}>
          <GMDrawing lab={lab} d={d} boxed={boxed} sep={sep} shakeSince={shaking ? since : null} slot={inSlot} counting={counting} />
        </View>
      </Pointed>

      <Pointed on={pointed(focus, "box", half ? "bottle" : "source")}>
        <View style={st.keys}>
          <Button kind={boxed ? "primary" : "outline"} icon={boxed ? "flask" : "pack"} onPress={toggleBox} testID="gm-box" lines={2}
            label={boxed ? (half ? "Stand the bottle in its tray with the tongs" : "Take the source out with the tongs") : `Put the ${half ? "bottle" : "source"} back in its box`} />
          {half && <Button kind="outline" icon="refresh" label={shaking ? "Shaking…" : "Shake the bottle"} disabled={boxed || shaking} onPress={shake} />}
        </View>
      </Pointed>

      <Slide id="gm-tube" pointed={pointed(focus, "tube")} label="The GM tube" value={step} max={steps} leap={10} onChange={slide}
        less="Tube: a little in" more="Tube: a little out" says="Read its distance on the rule." note="The single arrows move it a millimetre; the double ones a centimetre." />
      <Pointed on={pointed(focus, "rule")}>
        <View style={{ gap: 4 }}>
          <ScaleLens name="The rule under the tube" what="The tube's window" unit="cm" testid="rule-lens" value={d} division={0.1} span={2} />
          <Text style={[kit.note, { textAlign: "center", fontSize: 12.5 }]}>At the tube’s window</Text>
        </View>
      </Pointed>

      {!half && (
        <Pointed on={pointed(focus, "absorbers")}>
          <View style={{ gap: 8 }}>
            <Label>In the slot</Label>
            <View style={st.keys}>
              {(lab.absorbers ?? []).map((a, i) => <Chip key={a.name} label={a.name} on={inSlot.has(i)} icon={inSlot.has(i) ? "check" : undefined} onPress={() => toggleSheet(i)} />)}
            </View>
          </View>
        </Pointed>
      )}

      <Pointed on={pointed(focus, "scaler")}>
        <View style={st.scaler}>
          <Label>Scaler</Label>
          <View style={st.face}>
            <Text style={st.count} accessibilityLabel="Scaler count" testID="scaler-count">{digits(shownCount)}</Text>
            <Text style={st.time} accessibilityLabel="Scaler time" testID="scaler-time">{`${elapsed.toFixed(1)} s`}</Text>
          </View>
          <Pointed on={pointed(focus, "gate")}>
            <View style={{ gap: 6 }}>
              <Label>Counting time</Label>
              <Segmented value={String(gate)} onChange={(v) => { if (still()) setGate(Number(v)); }} options={gates.map((g) => [String(g), `${g} s`] as [string, string])} />
            </View>
          </Pointed>
          <Button kind={counting ? "danger" : "primary"} icon={counting ? "pause" : "play"} label={counting ? "Stop" : "Count"}
            accessibilityLabel={counting ? "Stop the count" : "Start a count"} onPress={counting ? stopCount : startCount} testID="gm-count" />
          {!half && (
            <View style={{ gap: 6 }}>
              <Label>Speed</Label>
              <Segmented value={String(speed)} onChange={(v) => changeSpeed(Number(v))} options={speeds.map((s) => [String(s), `${s}×`] as [string, string])} />
            </View>
          )}
        </View>
      </Pointed>

      {half && (
        <Stopwatch shown={watchShown} running={watchRunning} onStart={watchStart} onStop={watchStop} onReset={() => setWatch({ from: null, held: 0 })}
          speed={speed} speeds={speeds} onSpeed={changeSpeed} long pointed={pointed(focus, "watch")}
          note="At higher speeds your hand is later in the bench’s seconds." />
      )}

      <Pointed on={pointed(focus, "record")}>
        <View style={{ gap: 6 }}>
          <Button kind="primary" icon="check" disabled={!row} onPress={record} testID="gm-record"
            label={row ? `Record ${shownCount} for ${half ? `t = ${row.shown} s` : `${row.shown} mm`}` : "Record"} />
          {done && !row && count ? <Text style={kit.note}>{count.cond.boxed ? "A count with nothing from the source: no row of the table holds it." : "No row of the table is for that count."}</Text> : null}
        </View>
      </Pointed>
      {problem ? <Said text={problem} why /> : null}
      <Said text={said} />
    </View>
  );
}

// The bench from the side, as on the website: the lead-lined box, the
// source, the GM tube on its stand, its lead to the scaler, a rule along
// the bench from the source's face, 20 units to the centimetre.
const W = 420;
const H = 230;
const BENCH = 204;
const FACE = 112;
const PX = 20;
const TUBE_Y = 112;
// The things on the bench keep their own colours (web/src/labs/gm.css).
const ap = {
  lead: "#5d666e", leadEdge: "#3a4147", onLead: "#f2f4f5", tube: "#c9d1d6", tubeEdge: "#6f7b83", window: "#b08a3e", windowOn: "#e0a526",
  holder: "#8d959c", holderEdge: "#5b636a", source: "#c9542f", sourceEdge: "#7a2e17",
  paper: ["#f4efe0", "#a99d7c"], aluminium: ["#c4ccd2", "#7d8890"], lead2: ["#5d666e", "#333a40"],
  tray: "#9aa3a9", bottle: "#8fa9b8", cap: "#e04f2d", capEdge: "#8e2b16", solvent: "#e9f1f6", aqueous: "#ead36b", mixed: "#ece0a8", boundary: "#b29a30",
};

function GMDrawing({ lab, d, boxed, sep, shakeSince, slot, counting }: {
  lab: GMLab; d: number; boxed: boolean; sep: number | null; shakeSince: number | null; slot: ReadonlySet<number>; counting: boolean;
}) {
  const half = lab.mode === "half_life";
  const win = FACE + d * PX;
  // Each plate in the slot stands just after the one before it.
  const plates = (lab.absorbers ?? []).map((a, i) => ({ a, i })).filter(({ i }) => slot.has(i))
    .reduce<{ a: (typeof lab.absorbers & object)[number]; i: number; x: number; w: number }[]>((out, { a, i }) => {
      const prev = out[out.length - 1];
      out.push({ a, i, x: prev ? prev.x + prev.w + 1 : FACE + 2, w: Math.max(2, a.mm * 2) });
      return out;
    }, []);
  const tilt = shakeSince === null ? 0 : 9 * Math.sin(shakeSince * Math.PI * 4);
  const part = { fontSize: 15, fontWeight: "600" as const, fill: ink.muted };
  const colour = (m: string) => (m === "paper" ? ap.paper : m === "lead" ? ap.lead2 : ap.aluminium);
  const described = `${half ? "A protactinium generator, a sealed bottle of two liquids" : "A strontium-90 source in its holder, a slot in front of it"}${
    boxed ? ", put away in its lead-lined box" : half ? ", standing in its tray" : ""}; a GM tube on a stand, its window towards the ${half ? "top layer" : "source"}, its lead to the scaler; a rule along the bench.${
    half && !boxed && sep !== null ? (sep < 1 ? " The liquids are mixed and cloudy." : " The layers have separated.") : ""}${
    plates.length ? ` In the slot: ${plates.map((p) => p.a.name).join(", ")}.` : ""}`;
  const top = 72;
  const boundary = 128;
  const bottom = BENCH - 10;
  const mixed = sep === null ? 0 : 1 - sep;
  return (
    <Drawing w={W} h={H} label={described} testID="gm-drawing">
      <Rect x={0} y={BENCH} width={W} height={H - BENCH} fill={ink.top} />
      <Rect x={10} y={BENCH - 40} width={56} height={40} rx={3} fill={ap.lead} stroke={ap.leadEdge} />
      <Rect x={6} y={BENCH - 46} width={64} height={8} rx={2} fill={ap.lead} stroke={ap.leadEdge} />
      <SvgText x={38} y={BENCH - 15} textAnchor="middle" fontSize={13} fontWeight="700" fill={ap.onLead}>{boxed ? (half ? "Pa" : "Sr-90") : ""}</SvgText>
      <SvgText x={38} y={BENCH - 52} textAnchor="middle" {...part}>Box</SvgText>
      {half && !boxed && (
        <G rotation={tilt} origin={`86, ${(top + bottom) / 2}`} testID="bottle">
          <Rect x={54} y={BENCH - 8} width={66} height={8} rx={2} fill={ap.tray} />
          <Rect x={62} y={top + 14} width={50} height={boundary - top - 14} fill={ap.solvent} opacity={0.8} />
          <Rect x={62} y={boundary} width={50} height={bottom - boundary - 2} fill={ap.aqueous} />
          <Rect x={62} y={top + 14} width={50} height={bottom - top - 16} fill={ap.mixed} opacity={mixed} />
          {mixed < 0.05 && <Line x1={62} x2={112} y1={boundary} y2={boundary} stroke={ap.boundary} strokeWidth={1.2} />}
          <Rect x={62} y={top} width={50} height={bottom - top} rx={6} fill="none" stroke={ap.bottle} strokeWidth={1.8} />
          <Rect x={74} y={top - 12} width={26} height={13} rx={2} fill={ap.cap} stroke={ap.capEdge} />
        </G>
      )}
      {half && !boxed && <SvgText x={87} y={top - 18} textAnchor="middle" {...part}>Generator</SvgText>}
      {!half && (
        <G>
          <Rect x={92} y={BENCH - 8} width={40} height={8} rx={2} fill={ink.metalDark} />
          <Rect x={104} y={TUBE_Y + 14} width={6} height={BENCH - 8 - TUBE_Y - 14} fill={ink.metal} />
          <Rect x={86} y={TUBE_Y - 14} width={FACE - 86} height={28} rx={3} fill={ap.holder} stroke={ap.holderEdge} />
          {!boxed && <Rect x={FACE - 6} y={TUBE_Y - 8} width={6} height={16} rx={1} fill={ap.source} stroke={ap.sourceEdge} />}
          <SvgText x={99} y={TUBE_Y - 20} textAnchor="middle" {...part}>Source</SvgText>
          <SvgText x={FACE + 4} y={TUBE_Y - 32} {...part}>Slot</SvgText>
        </G>
      )}
      {plates.map((p) => {
        const [fill, edge] = colour(p.a.material);
        return <Rect key={p.i} x={p.x} y={TUBE_Y - 26} width={p.w} height={52} fill={fill} stroke={edge} strokeWidth={0.8} />;
      })}
      <Rect x={FACE} y={BENCH - 14} width={10 * PX + 6} height={12} fill={ink.goldTint} stroke={ink.goldInk} strokeWidth={1} />
      {Array.from({ length: 101 }, (_, i) => (
        <Line key={i} x1={FACE + i * 2} x2={FACE + i * 2} y1={BENCH - 14} y2={BENCH - 14 + (i % 10 === 0 ? 7 : i % 5 === 0 ? 5 : 3)} stroke={ink.goldInk} strokeWidth={1} />
      ))}
      {Array.from({ length: 11 }, (_, i) => (
        <SvgText key={i} x={FACE + i * PX} y={BENCH - 3.5} textAnchor="middle" fontSize={10} fill={ink.goldInk}>{i}</SvgText>
      ))}
      <G testID="tube">
        <Rect x={win + 62} y={BENCH - 8} width={44} height={8} rx={2} fill={ink.metalDark} />
        <Rect x={win + 82} y={TUBE_Y - 4} width={5} height={BENCH - 8 - TUBE_Y + 4} fill={ink.metal} />
        <Rect x={win} y={TUBE_Y - 10} width={96} height={20} rx={4} fill={ap.tube} stroke={ap.tubeEdge} strokeWidth={1.2} />
        <Rect x={win} y={TUBE_Y - 10} width={4} height={20} fill={counting ? ap.windowOn : ap.window} />
        <Rect x={win + 76} y={TUBE_Y - 13} width={16} height={26} rx={3} fill={ink.metalDark} />
        <Path d={`M ${win + 96} ${TUBE_Y} C ${win + 120} ${TUBE_Y}, ${W - 20} ${TUBE_Y - 40}, ${W} ${TUBE_Y - 50}`} fill="none" stroke={ink.text} strokeWidth={1.6} />
      </G>
      <SvgText x={win + 30} y={TUBE_Y - 16} {...part}>GM tube</SvgText>
      <SvgText x={FACE + 10 * PX + 10} y={BENCH - 18} {...part}>Rule</SvgText>
    </Drawing>
  );
}

const useSt = makeStyles((colors) => ({
  keys: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  scaler: { gap: 10, padding: 14, borderRadius: 14, backgroundColor: colors.well },
  // The scaler's dark face and green figures, as the instrument has (the
  // same in both schemes: they are the instrument's own).
  face: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: "#10261b" },
  count: { fontSize: 36, fontWeight: "700", color: "#7dffb0", fontVariant: ["tabular-nums"], letterSpacing: 2 },
  time: { fontSize: 18, color: "#b9e8cc", fontVariant: ["tabular-nums"] },
}));
