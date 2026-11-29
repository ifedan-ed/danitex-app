// The photoelectric bench on the phone (the website's web/src/labs/
// PhotoelectricBench.tsx, drawn with react-native-svg): put the lid on the
// box, check the microammeter's zero with the window covered, put a
// filter in the window, raise the reverse p.d. on the potentiometer until
// the microammeter's needle just rests on zero on its 50 nA range, and
// read the voltmeter's needle: that is V_s. Both meters are needles to be
// read, never numbers. The rules are photoelectric.ts, the server's own
// sums.
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { Circle, Ellipse, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { Button } from "@/components/ui";
import { makeStyles } from "@/lib/theme";
import { paint } from "./apparatus";
import { Choices, ReadingEntry } from "./entry";
import { pointed } from "./guide";
import { Drawing, ink, useKit, Said } from "./kit";
import { Meter } from "./Meter";
import { beamColour, irisNames, irisShare, lineName, linesOf, needle, overloaded, pdAt, pdSteps, rangeOf, ranges, readingOf, totalCurrent,
  type Iris, type PhotoelectricLab, type Range, type Setting } from "./photoelectric";
import { Pointed } from "./Pointed";
import { readNumber } from "./read";
import { Slide } from "./Slide";
import type { BenchProps } from "./types";
import { useBenchEvent } from "./useBenchEvent";

export function PhotoelectricBench({ practical, lab, table, onRecord, focus, onEvent }: BenchProps<PhotoelectricLab>) {
  const kit = useKit();
  const st = useSt();
  const lines = useMemo(() => linesOf(practical, lab), [practical, lab]);
  // As the last class left it: the lid off, no filter in the window, the
  // iris open, the 5 µA range, no p.d. (-1: no filter chosen).
  const [at, setAt] = useState(-1);
  const [lid, setLid] = useState(false);
  const [covered, setCovered] = useState(false);
  const [iris, setIris] = useState<Iris>("open");
  const [range, setRange] = useState<Range["id"]>("coarse");
  const [step, setStep] = useState(0);
  const [typed, setTyped] = useState("");
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");

  const line = lines[at];
  const r = rangeOf(range);
  const s: Setting = { line, covered, lid, iris, v: pdAt(step) };
  const ua = totalCurrent(lab, s);
  const reading = readingOf(lab, s, r);
  useBenchEvent(onEvent, reading ? `${reading} ${at} ${iris} ${range} ${lid}` : null, reading ?? undefined);
  useBenchEvent(onEvent, lid && covered && needle(r, ua) === 0 ? "dark" : null);

  const recorded = (row: number) => (table[row]?.[lab.v_column] ?? "").trim();
  const choose = (i: number) => {
    setAt(i);
    setSaid("");
    setProblem("");
    onEvent?.("filter");
  };
  const putLid = () => {
    setLid(!lid);
    if (!lid) onEvent?.("lid");
  };
  const switchRange = (to: Range["id"]) => {
    setRange(to);
    if (to === "sensitive") onEvent?.("sensitive");
  };
  const record = () => {
    if (!line) return;
    const v = readNumber(typed);
    if (v === null || v < 0 || v > lab.pd_max_v) {
      setProblem(`Type the voltmeter reading in volts, 0 to ${lab.pd_max_v}, for example 0.85.`);
      return;
    }
    onRecord(line.row, lab.v_column, typed.trim());
    setSaid(`Recorded ${typed.trim()} V for ${line.shown} nm.`);
    onEvent?.("record");
    if (lines.every((x) => x === line || recorded(x.row) !== "")) onEvent?.("complete");
    setProblem("");
    setTyped("");
  };

  const fraction = step / pdSteps(lab);
  const says = `The potentiometer's slider is ${Math.round(fraction * 100)}% of the way along.`;
  return (
    <View style={kit.bench}>
      <Pointed on={pointed(focus, "lid", "shutter", "filters", "iris")}>
        <View style={kit.stage}>
          <Apparatus line={line?.nm ?? null} covered={covered} lid={lid} iris={iris} />
        </View>
      </Pointed>
      <Pointed on={pointed(focus, "potentiometer")}>
        <View style={kit.stage}>
          <Circuit line={line?.nm ?? null} fraction={fraction} />
        </View>
      </Pointed>

      <Pointed on={pointed(focus, "voltmeter")}>
        <View style={st.meter}>
          <Meter name="Voltmeter" letter="V" unit="V" value={pdAt(step)} max={lab.pd_max_v} division={lab.voltmeter_division_v} />
          <Text style={st.caption}>{`Voltmeter, 0 – ${lab.pd_max_v} V`}</Text>
        </View>
      </Pointed>
      <Pointed on={pointed(focus, "microammeter")}>
        <View style={st.meter}>
          <Meter name="Microammeter" letter={r.unit} unit={r.unit} value={needle(r, ua)} max={r.max} division={r.division} />
          <Text style={st.caption}>{`Microammeter, 0 – ${r.label}${overloaded(r, ua) ? ": the needle is against its stop" : ""}`}</Text>
        </View>
      </Pointed>

      <View style={kit.row}>
        <Pointed on={pointed(focus, "lid")}>
          <Button kind={lid ? "outline" : "primary"} label={lid ? "Take the lid off" : "Put the lid on"} onPress={putLid} testID="pe-lid" />
        </Pointed>
        <Pointed on={pointed(focus, "shutter")}>
          <Button kind="outline" label={covered ? "Uncover the window" : "Cover the window"} onPress={() => setCovered(!covered)} testID="pe-cover" />
        </Pointed>
      </View>
      <Choices label="Filter" value={at} pointed={pointed(focus, "filters")} onChange={choose}
        options={lines.map((x, i) => ({ value: i, label: `${x.shown} nm`, done: recorded(x.row) !== "" }))} />
      <Choices label="Iris" value={iris} pointed={pointed(focus, "iris")} onChange={(v) => { setIris(v); onEvent?.("iris"); }}
        options={(Object.keys(irisShare) as Iris[]).map((k) => ({ value: k, label: irisNames[k] }))} />
      <Choices label="Microammeter range" value={range} pointed={pointed(focus, "range")} onChange={switchRange}
        options={ranges.map((x) => ({ value: x.id, label: x.label }))} />
      <Slide id="lab-pd" pointed={pointed(focus, "potentiometer")} label="Reverse p.d." value={step} max={pdSteps(lab)} leap={20}
        onChange={setStep} less="Reverse p.d.: a little less" more="Reverse p.d.: a little more" says={says}
        note="The single arrows move it 5 mV; the double ones 0.1 V." />

      <ReadingEntry label={line ? `Stopping potential V_s for ${line.shown} nm` : "Stopping potential V_s"} value={typed}
        onChange={(v) => { setTyped(v); setProblem(""); }} unit="V" disabled={!line}
        onRecord={record} problem={problem} pointed={pointed(focus, "reading")} testID="pe-reading" />
      <Said text={said} />
    </View>
  );
}

// The apparatus from the side (the website's drawing and measures): the
// lamp, the iris, the beam through the filter, the box cut away with the
// photocell in it, the lid on or leant beside it with the room's light
// falling in. The box, lamp and cell keep their own colours.
const A = { w: 400, h: 210, y: 112 };
const pe = {
  housing: { fill: "#3d4148", stroke: "#23262b", strokeWidth: 1 },
  mercury: { fill: "#e7e2ff", stroke: "#b7a8f0", strokeWidth: 1.5 },
  plate: { fill: "#4a4f57" },
  box: { fill: "#2a2e35", stroke: "#15181c", strokeWidth: 1.5 },
  inside: { fill: "#1b1e23" },
  cover: { fill: "#6b7079", stroke: "#3a3e44", strokeWidth: 1 },
  lid: { fill: "#3a3f47", stroke: "#15181c", strokeWidth: 1 },
  bulb: { fill: "#dcebf5", fillOpacity: 0.12, stroke: "#9fb3c2", strokeWidth: 1.4 },
  cathode: { fill: "none", stroke: "#c9a227", strokeWidth: 5, strokeLinecap: "round" as const },
  anode: { stroke: "#c0c6cc", strokeWidth: 2 },
  lead: { fill: "none", stroke: "#c0c6cc", strokeWidth: 1.4 },
  label: { fill: "#d5dae0", fontSize: 13, fontWeight: "600" as const },
  room: { stroke: "#f2c94c", strokeWidth: 1.6, strokeDasharray: "5 5", opacity: 0.85 },
};
const part = { ...paint.part, fontSize: 13 };

function Apparatus({ line, covered, lid, iris }: { line: number | null; covered: boolean; lid: boolean; iris: Iris }) {
  const gap = 34 * Math.sqrt(irisShare[iris]);
  const colour = line === null ? null : beamColour(line);
  const lit = colour !== null && !covered;
  const described = `A mercury lamp behind an iris ${iris === "open" ? "opened fully" : `closed to ${iris === "half" ? "a half" : "a quarter"}`}, shining on the window of a light-tight box. ${
    line === null ? "The window holds its blank plate." : `The ${line} nm filter (${lineName(line)}) is in the window${covered ? ", covered" : ""}.`} Inside the box a photocell, its curved cathode facing the window and a wire anode before it. ${
    lid ? "The lid is on." : "The lid is off, and the room’s light falls into the box."}`;
  return (
    <Drawing w={A.w} h={A.h} label={described} testID="pe-apparatus">
      <Rect x={0} y={196} width={A.w} height={14} {...paint.top} />
      <Rect x={30} y={140} width={14} height={56} {...paint.metal} />
      <Rect x={14} y={192} width={46} height={5} rx={2} {...paint.metalDark} />
      <Rect x={8} y={78} width={58} height={64} rx={5} {...pe.housing} />
      <Rect x={28} y={88} width={14} height={44} rx={7} {...pe.mercury} />
      <SvgText x={37} y={70} textAnchor="middle" {...part}>Lamp</SvgText>
      <Rect x={76} y={78} width={6} height={A.y - gap / 2 - 78} {...pe.plate} />
      <Rect x={76} y={A.y + gap / 2} width={6} height={146 - A.y - gap / 2} {...pe.plate} />
      <SvgText x={79} y={162} textAnchor="middle" {...part}>Iris</SvgText>
      <Path d={`M 82 ${A.y - gap / 2} L 150 ${A.y - 11} L 150 ${A.y + 11} L 82 ${A.y + gap / 2} Z`} fill={colour ?? "#d9d4f2"} opacity={0.22 + 0.45 * irisShare[iris]} />
      <Rect x={150} y={44} width={200} height={150} {...pe.box} />
      <Rect x={156} y={50} width={188} height={138} {...pe.inside} />
      <Rect x={147} y={A.y - 13} width={9} height={26} fill={colour ?? "#8a8f96"} />
      {covered ? <Rect x={139} y={A.y - 17} width={8} height={34} rx={1} {...pe.cover} /> : null}
      {lit ? <Path d={`M 156 ${A.y - 11} L 286 ${A.y - 34} L 286 ${A.y + 34} L 156 ${A.y + 11} Z`} fill={colour ?? undefined} opacity={0.16 + 0.34 * irisShare[iris]} /> : null}
      <Ellipse cx={268} cy={A.y} rx={46} ry={52} {...pe.bulb} />
      <Path d={`M 284 ${A.y - 38} Q 318 ${A.y} 284 ${A.y + 38}`} {...pe.cathode} />
      <Line x1={256} x2={256} y1={A.y - 26} y2={A.y + 26} {...pe.anode} />
      <Path d={`M 256 ${A.y + 26} V 194 M 300 ${A.y + 30} V 194`} {...pe.lead} />
      <SvgText x={304} y={A.y - 40} {...pe.label}>C</SvgText>
      <SvgText x={246} y={A.y - 28} textAnchor="end" {...pe.label}>A</SvgText>
      <SvgText x={190} y={66} textAnchor="middle" {...pe.label}>Photocell</SvgText>
      {lid ? (
        <Rect x={146} y={36} width={208} height={9} rx={2} {...pe.lid} />
      ) : (
        <G>
          <Rect x={356} y={58} width={9} height={138} rx={2} {...pe.lid} transform="rotate(-8 360 196)" />
          {[176, 220, 264, 308].map((x) => <Line key={x} x1={x + 26} y1={2} x2={x} y2={80} {...pe.room} />)}
        </G>
      )}
      <SvgText x={lid ? 250 : 384} y={lid ? 28 : 46} textAnchor="middle" {...part}>Lid</SvgText>
      <SvgText x={118} y={A.y - 22} textAnchor="middle" {...part}>Filter</SvgText>
    </Drawing>
  );
}

// The circuit, as the lesson draws it (the website's drawing): the
// photocell, the microammeter in series, the voltmeter across it, and the
// potentiometer across a cell, its slider standing where the p.d. is set.
const K = { w: 400, h: 236, track: { x0: 120, x1: 300, y: 150 } };

function Circuit({ line, fraction }: { line: number | null; fraction: number }) {
  const { x0, x1, y } = K.track;
  const xs = x0 + (x1 - x0) * fraction;
  const zig = Array.from({ length: 12 }, (_, i) => `L ${x0 + ((i + 0.5) * (x1 - x0)) / 12} ${y + (i % 2 ? 6 : -6)}`).join(" ");
  const wire = { fill: "none", stroke: ink.text, strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  const symbol = { fill: ink.surface, stroke: ink.text, strokeWidth: 1.6 };
  return (
    <Drawing w={K.w} h={K.h} testID="pe-circuit"
      label={`The circuit: the photocell's cathode joined to the positive end of the potentiometer, its anode through the microammeter to the slider, the voltmeter across the photocell. The slider is ${Math.round(fraction * 100)}% of the way along.`}>
      <Circle cx={110} cy={70} r={30} {...symbol} />
      <Path d="M 98 50 Q 82 70 98 90" fill="none" stroke={ink.text} strokeWidth={3} strokeLinecap="round" />
      <Line x1={122} x2={122} y1={58} y2={82} {...wire} />
      <Path d="M 80 70 H 30 V 150 H 120 M 140 70 H 340 V 97" {...wire} />
      {line !== null ? (
        <G transform="rotate(145 152 34)" fill="none" stroke={beamColour(line)} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M 152 34 l 4 -4 l 4 8 l 4 -8 l 4 8 l 4 -8 l 4 8 l 4 -4" />
          <Path d="M 176 30 l 6 4 l -6 4" />
        </G>
      ) : null}
      <SvgText x={88} y={114} textAnchor="middle" {...part}>C</SvgText>
      <SvgText x={132} y={114} textAnchor="middle" {...part}>A</SvgText>
      <Path d="M 55 70 V 22 H 96 M 124 22 H 165 V 70" {...wire} />
      <Circle cx={110} cy={22} r={14} {...symbol} />
      <SvgText x={110} y={27} textAnchor="middle" fontSize={13} fontWeight="700" fill={ink.text}>V</SvgText>
      <Circle cx={55} cy={70} r={3} fill={ink.text} />
      <Circle cx={165} cy={70} r={3} fill={ink.text} />
      <Circle cx={340} cy={111} r={14} {...symbol} />
      <SvgText x={340} y={116} textAnchor="middle" fontSize={13} fontWeight="700" fill={ink.text}>µA</SvgText>
      <Path d={`M 340 125 V 128 H ${xs} V 138`} {...wire} />
      <Path d={`M ${xs - 5} 135 L ${xs} 145 L ${xs + 5} 135 Z`} fill={ink.primary} />
      <Path d={`M ${x0} ${y} ${zig} L ${x1} ${y}`} {...wire} strokeWidth={1.8} />
      <Path d={`M ${x0} ${y} V 206 H 202 M 218 206 H ${x1} V ${y}`} {...wire} />
      <Line x1={202} x2={202} y1={194} y2={218} {...wire} />
      <Line x1={218} x2={218} y1={200} y2={212} stroke={ink.text} strokeWidth={4} />
      <SvgText x={194} y={196} textAnchor="middle" {...part}>+</SvgText>
      <SvgText x={210} y={232} textAnchor="middle" {...part}>1.5 V</SvgText>
      <SvgText x={(x0 + x1) / 2} y={y + 26} textAnchor="middle" {...part}>Potentiometer</SvgText>
    </Drawing>
  );
}

const useSt = makeStyles((colors) => ({
  meter: { gap: 4, width: "100%", maxWidth: 360, alignSelf: "center" },
  // kit's note, centred and smaller.
  caption: { color: colors.muted, fontSize: 12.5, lineHeight: 20, textAlign: "center" },
}));
