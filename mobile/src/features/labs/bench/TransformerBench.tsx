// The demountable transformer on the phone (the website's web/src/labs/
// TransformerBench.tsx, drawn with react-native-svg): slide a secondary
// on, clamp the yoke, switch on and turn the supply's knob until V₁ reads
// Vp, read the four meters, and put the load across the secondary with its
// switch. The meters are needles to be read; the knob's dial is marked only
// in whole volts and shows the supply's own e.m.f., not Vp. The circuit is
// induction.ts, the server's equivalent circuit.
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { Button } from "@/components/ui";
import { makeStyles, palettes } from "@/lib/theme";
import { Choices, ReadingEntry, UnitBox } from "./entry";
import { pointed } from "./guide";
import { benchReading, knobStep, transformerRows, trips, type Coil, type TransformerLab } from "./induction";
import { Drawing, ink, useKit, Label, Said } from "./kit";
import { Meter } from "./Meter";
import { Pointed } from "./Pointed";
import { readNumber } from "./read";
import { Slide } from "./Slide";
import type { BenchProps } from "./types";
import { useBenchEvent } from "./useBenchEvent";

const W = 680;
const H = 300;
const top = 50;
const bottom = 262;
const knob = { x: 72, y: 150, r: 30 };
// The apparatus's own colours (induction.css): grey iron, a wooden bobbin, copper windings.
// The supply is the light theme's grey in both schemes: the drawing sits on paper.
const ap = { core: "#8d959c", coreEdge: "#5b636a", bobbin: "#d9b98f", bobbinEdge: "#8a6a45", wind: "#b8732e", lamp: "#e53935", supply: palettes.light.pressed };

const knobAngle = (v: number, max: number) => -135 + (270 * Math.min(max, Math.max(0, v))) / max;
const polar = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return { x: knob.x + r * Math.sin(a), y: knob.y - r * Math.cos(a) };
};
const zigDown = (x: number, y1: number, y2: number, n = 6) => {
  const h = (y2 - y1) / (n * 2);
  let d = `M ${x} ${y1}`;
  for (let i = 0; i < n * 2; i += 1) d += ` L ${x + (i % 2 === 0 ? -7 : 7)} ${y1 + h * (i + 0.5)}`;
  return `${d} L ${x} ${y2}`;
};

type Typed = { vp: string; vs: string; ip: string; is: string };
const blank: Typed = { vp: "", vs: "", ip: "", is: "" };
const labels = { vp: "Vp", vs: "Vs", ip: "Ip", is: "Is" } as const;

// Where the knob points, as a sighted learner sees its dial.
function knobSays(emf: number): string {
  const below = Math.floor(emf + 1e-9);
  if (emf < 0.05) return "at 0";
  if (Math.abs(emf - Math.round(emf)) < 0.05) return `at the ${Math.round(emf)} mark`;
  return `between the ${below} and ${below + 1} marks`;
}

export function TransformerBench({ practical, lab, table, onRecord, focus, onEvent }: BenchProps<TransformerLab>) {
  const kit = useKit();
  const st = useSt();
  const rows = useMemo(() => transformerRows(practical, lab), [practical, lab]);
  const secondaries = lab.secondaries ?? [];
  const [sec, setSec] = useState<Coil | null>(null);
  const [clamped, setClamped] = useState(false);
  const [on, setOn] = useState(false);
  const [tripped, setTripped] = useState(false);
  const [steps, setSteps] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [typed, setTyped] = useState<Typed>(blank);
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");

  const emf = steps * knobStep;
  const maxSteps = Math.round(lab.supply_max_volts / knobStep);
  // With no secondary on the core the primary is as with an open one, and V₂ reads nothing.
  const fitted = sec ?? secondaries[0];
  const live = on && !tripped && fitted !== undefined;
  const raw = fitted ? benchReading(lab, live, emf, fitted, loaded && sec !== null, clamped) : { vp: 0, ip: 0, vs: 0, is: 0 };
  const r = { ...raw, vs: sec ? raw.vs : 0, is: sec && loaded ? raw.is : 0 };
  const set = live && Math.abs(r.vp - lab.primary_volts) <= 0.02;
  useBenchEvent(onEvent, set ? `vp ${sec?.turns} ${loaded} ${clamped}` : null, "vp_set");

  const row = rows.find((x) => x.turns === sec?.turns && x.loaded === loaded);
  const recorded = (i: number) => (table[i]?.[lab.vs_column] ?? "").trim();

  // The supply's cut-out trips the moment its current passes the limit:
  // checked on every change that could pass it.
  const trip = (next: { on?: boolean; steps?: number; loaded?: boolean; clamped?: boolean }) => {
    const o = { on, steps, loaded, clamped, ...next };
    if (!o.on || tripped || !fitted) return;
    if (trips(lab, benchReading(lab, true, o.steps * knobStep, fitted, o.loaded && sec !== null, o.clamped))) {
      setTripped(true);
      onEvent?.("tripped");
    }
  };
  const turn = (to: number) => {
    setSteps(to);
    trip({ steps: to });
  };
  const fit = (turns: number) => {
    if (on) {
      setProblem("Switch the supply off before changing the secondary.");
      return;
    }
    setSec(secondaries.find((s) => s.turns === turns) ?? null);
    setProblem("");
    setSaid("");
    onEvent?.("coil");
  };
  const clamp = () => {
    if (on && clamped) {
      setProblem("Switch the supply off before loosening the yoke.");
      return;
    }
    setClamped(!clamped);
    trip({ clamped: !clamped });
    setProblem("");
    if (!clamped) onEvent?.("clamp");
  };
  const power = () => {
    setOn(!on);
    setTripped(false);
    setProblem("");
    onEvent?.(on ? "supply_off" : "supply_on");
    if (!on) trip({ on: true });
  };
  const reset = () => {
    setTripped(false);
    setOn(false);
    setLoaded(false);
    onEvent?.("supply_off");
  };
  const load = () => {
    setLoaded(!loaded);
    onEvent?.(loaded ? "load_off" : "load_on");
    trip({ loaded: !loaded });
  };
  const record = () => {
    if (!row) return;
    const cols: [keyof Typed, number][] = [["vp", lab.vp_column], ["vs", lab.vs_column], ["ip", lab.ip_column]];
    if (row.loaded) cols.push(["is", lab.is_column]);
    if (cols.some(([k]) => { const v = readNumber(typed[k]); return v === null || v < 0; })) {
      setProblem(`Type each reading as a number, for example 3.85${row.loaded ? "" : "; with no load Is is already 0"}.`);
      return;
    }
    for (const [k, c] of cols) onRecord(row.row, c, typed[k].trim());
    setSaid(`Recorded row ${row.row + 1}: ${row.shown}.`);
    onEvent?.("record");
    if (rows.every((x) => x === row || recorded(x.row) !== "")) onEvent?.("complete");
    setTyped(blank);
    setProblem("");
  };

  // The drawing.
  const gap = clamped ? 0 : 10;
  const knobTip = polar(knobAngle(emf, lab.supply_max_volts), knob.r - 6);
  const marks = Array.from({ length: Math.round(lab.supply_max_volts) + 1 }, (_, v) => v);
  const winding = (n: number) => Array.from({ length: n }, (_, i) => 120 + (i * 100) / (n - 1));
  const described = `A demountable transformer: a U-core with its yoke ${clamped ? "clamped tight" : "resting loose on top, not clamped"}, the 300-turn primary on the left limb${sec ? `, a ${sec.turns}-turn secondary on the right limb` : ", nothing yet on the right limb"}. `
    + `The supply is ${tripped ? "tripped" : on ? "on" : "off"}; its knob points ${knobSays(emf)}. A₁ is in series with the primary and V₁ across it; V₂ is across the secondary, and A₂ and the 2.0 Ω resistor with its switch, ${loaded ? "closed" : "open"}, are across it in series.`;
  const wire = { fill: "none", stroke: ink.text, strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const part = { fontSize: 19, fontWeight: "600" as const, fill: ink.muted };
  const symbol = (cx: number, cy: number, letter: string) => (
    <G>
      <Circle cx={cx} cy={cy} r={16} fill={ink.surface} stroke={ink.text} strokeWidth={1.6} />
      <SvgText x={cx} y={cy + 6} textAnchor="middle" fontSize={16} fontWeight="700" fill={ink.text}>{letter}</SvgText>
    </G>
  );
  const node = (cx: number, cy: number) => <Circle cx={cx} cy={cy} r={3} fill={ink.text} />;
  const core = { fill: ap.core, stroke: ap.coreEdge, strokeWidth: 1.2 };

  return (
    <View style={kit.bench}>
      <View style={kit.stage}>
        <Drawing w={W} h={H} label={described}>
          <Rect x={20} y={96} width={106} height={120} rx={8} fill={ap.supply} stroke={ink.strong} strokeWidth={1.5} />
          <Circle cx={knob.x} cy={knob.y} r={knob.r} fill={ink.surface} stroke={ink.text} strokeWidth={1.6} />
          {marks.map((v) => {
            const a = polar(knobAngle(v, lab.supply_max_volts), knob.r + 2);
            const b = polar(knobAngle(v, lab.supply_max_volts), knob.r + (v % 2 === 0 ? 8 : 5));
            const t = polar(knobAngle(v, lab.supply_max_volts), knob.r + 16);
            return (
              <G key={v}>
                <Line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={ink.text} strokeWidth={1.3} />
                {v % 4 === 0 ? <SvgText x={t.x} y={t.y + 5} textAnchor="middle" fontSize={14} fill={ink.text}>{String(v)}</SvgText> : null}
              </G>
            );
          })}
          <Line x1={knob.x} y1={knob.y} x2={knobTip.x} y2={knobTip.y} stroke={ink.text} strokeWidth={3} strokeLinecap="round" testID="knob" />
          <Circle cx={40} cy={204} r={4} fill={live ? ap.lamp : palettes.light.border} stroke={ink.strong} />
          <SvgText x={73} y={238} textAnchor="middle" {...part}>a.c. supply</SvgText>
          <Path d={`M 126 116 L 146 116 L 146 ${top} L 168 ${top} M 200 ${top} L 270 ${top} L 270 124 L 280 124`} {...wire} />
          <Path d={`M 126 196 L 146 196 L 146 ${bottom} L 270 ${bottom} L 270 206 L 280 206`} {...wire} />
          {symbol(184, top, "A₁")}
          <Path d={`M 226 ${top} L 226 134 M 226 166 L 226 ${bottom}`} {...wire} />
          {node(226, top)}{node(226, bottom)}
          {symbol(226, 150, "V₁")}
          <Path d="M 296 96 L 296 246 L 444 246 L 444 96 L 412 96 L 412 214 L 328 214 L 328 96 Z" {...core} />
          <G transform={clamped ? undefined : `translate(0 ${-gap}) rotate(-2 370 80)`} testID="yoke">
            <Rect x={290} y={64} width={160} height={32} {...core} />
          </G>
          {clamped ? <Path d="M 284 60 L 284 104 M 456 60 L 456 104 M 284 60 L 456 60" fill="none" stroke={ink.text} strokeWidth={3} strokeLinecap="round" /> : null}
          <Rect x={280} y={114} width={64} height={100} rx={5} fill={ap.bobbin} stroke={ap.bobbinEdge} strokeWidth={1.2} />
          {winding(11).map((y) => <Line key={y} x1={282} x2={342} y1={y} y2={y + 3} stroke={ap.wind} strokeWidth={2.4} strokeLinecap="round" />)}
          <SvgText x={312} y={236} textAnchor="middle" {...part}>300</SvgText>
          {sec ? (
            <G>
              <Rect x={396} y={114} width={64} height={100} rx={5} fill={ap.bobbin} stroke={ap.bobbinEdge} strokeWidth={1.2} />
              {winding(Math.max(3, Math.min(20, Math.round(sec.turns / 45)))).map((y) => <Line key={y} x1={398} x2={458} y1={y} y2={y + 3} stroke={ap.wind} strokeWidth={2.4} strokeLinecap="round" />)}
              <SvgText x={428} y={236} textAnchor="middle" {...part}>{String(sec.turns)}</SvgText>
            </G>
          ) : null}
          <Path d={`M 460 124 L 486 124 L 486 ${top} L 560 ${top} M 592 ${top} L 610 ${top} M 636 ${top} L 650 ${top} L 650 104 M 650 196 L 650 ${bottom} L 486 ${bottom} L 486 206 L 460 206`}
            {...wire} {...(sec ? {} : { strokeDasharray: "4 4", opacity: 0.6 })} />
          <Path d={`M 522 ${top} L 522 134 M 522 166 L 522 ${bottom}`} {...wire} />
          {node(522, top)}{node(522, bottom)}
          {symbol(522, 150, "V₂")}
          {symbol(576, top, "A₂")}
          {node(610, top)}{node(636, top)}
          <Line x1={610} y1={top} x2={loaded ? 636 : 632} y2={loaded ? top : top - 16} stroke={ink.primary} strokeWidth={2.4} strokeLinecap="round" testID="load-switch" />
          <Path d={zigDown(650, 104, 196)} {...wire} strokeWidth={1.8} />
          <SvgText x={636} y={232} textAnchor="end" {...part}>2.0 Ω</SvgText>
        </Drawing>
      </View>

      <Pointed on={pointed(focus, "meters")}>
        <View style={st.meters}>
          {([
            ["Voltmeter V₁", "V₁", "V", r.vp, lab.primary_voltmeter],
            ["Ammeter A₁", "A₁", "A", r.ip, lab.ammeter],
            ["Voltmeter V₂", "V₂", "V", r.vs, lab.secondary_voltmeter],
            ["Ammeter A₂", "A₂", "A", r.is, lab.ammeter],
          ] as const).map(([name, letter, unit, value, range]) => (
            <View key={letter} style={st.meter}>
              <Meter name={name} letter={letter} unit={unit} value={value} max={range.max} division={range.division} />
              <Text style={[kit.note, { textAlign: "center", fontSize: 12.5 }]}>{`${letter}, 0 to ${range.max} ${unit}`}</Text>
            </View>
          ))}
        </View>
      </Pointed>

      <Choices label="Secondary coil" value={sec?.turns ?? 0} pointed={pointed(focus, "coil")} onChange={fit}
        options={secondaries.map((s) => ({ value: s.turns, label: `${s.turns} turns`, done: rows.filter((x) => x.turns === s.turns).every((x) => recorded(x.row) !== "") }))} />
      <Pointed on={pointed(focus, "yoke")}>
        <View style={{ gap: 8 }}>
          <Label>Yoke</Label>
          <Button kind="outline" label={clamped ? "Loosen the clamp" : "Clamp the yoke"} onPress={clamp} />
        </View>
      </Pointed>
      <Pointed on={pointed(focus, "supply")}>
        <View style={{ gap: 8 }}>
          <Label>Supply</Label>
          {tripped
            ? <Button kind="primary" label="Reset the supply" onPress={reset} />
            : <Button kind={on ? "outline" : "primary"} label={on ? "Switch off" : "Switch on"} onPress={power} />}
        </View>
      </Pointed>
      <Slide id="lab-knob" label="Supply knob" value={steps} max={maxSteps} leap={25} onChange={turn}
        less="Knob: a little lower" more="Knob: a little higher" says={`The knob points ${knobSays(emf)}.`} pointed={pointed(focus, "supply")} />
      <Pointed on={pointed(focus, "load")}>
        <View style={{ gap: 8 }}>
          <Label>Load switch</Label>
          <Button kind="outline" label={loaded ? "Open the load switch" : "Close the load switch"} disabled={!sec} onPress={load} />
        </View>
      </Pointed>
      <ReadingEntry label={row ? `Row ${row.row + 1}: ${row.shown}` : "No row of the table has this coil with this load"} value="" unit="" onChange={() => undefined}
        onRecord={record} problem={problem} disabled={!row} pointed={pointed(focus, "reading")}>
        <View style={st.boxes}>
          {(["vp", "vs", "ip", "is"] as const).filter((k) => k !== "is" || row?.loaded).map((k) => (
            <UnitBox key={k} label={labels[k]} value={typed[k]} unit={k.startsWith("v") ? "V" : "A"} invalid={!!problem}
              onChange={(v) => { setTyped((t) => ({ ...t, [k]: v })); setProblem(""); }} testID={`tr-${k}`} />
          ))}
        </View>
      </ReadingEntry>
      <Said text={said} />
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  meters: { flexDirection: "row", flexWrap: "wrap", rowGap: 10 },
  meter: { width: "50%", paddingHorizontal: 3, gap: 2 },
  boxes: { flexDirection: "row", flexWrap: "wrap", gap: 8, flexShrink: 1 },
}));
