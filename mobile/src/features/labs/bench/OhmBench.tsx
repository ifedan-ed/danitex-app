// Ohm's law, worked by hand (web/src/labs/OhmBench.tsx): close the key,
// move the rheostat until the ammeter needle sits on the current wanted,
// read the voltmeter needle and record it. The meters show needles on
// scales and never a number: reading them is the skill, and a careless
// setting or reading is the only error there is.
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { Button, Segmented } from "@/components/ui";
import { plainMath } from "@/features/shared/plainMath";
import { pointed } from "./guide";
import { Drawing, ink, useKit, Label, ReadingField, Said } from "./kit";
import { Meter } from "./Meter";
import { meters, settingsOf, sliderSteps } from "./ohm";
import { Pointed } from "./Pointed";
import { readNumber } from "./read";
import { Slide } from "./Slide";
import type { Bench } from "./types";
import { useBenchEvent } from "./useBenchEvent";

const W = 420;
const H = 200;

export const OhmBench: Bench<"ohm"> = ({ practical, lab, table, onRecord, focus, onEvent }) => {
  const kit = useKit();
  const settings = useMemo(() => settingsOf(practical, lab), [practical, lab]);
  const [at, setAt] = useState(0);
  const [closed, setClosed] = useState(false);
  // The rheostat starts with all its resistance in circuit, as it should.
  const [step, setStep] = useState(0);
  const [typed, setTyped] = useState("");
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");

  const setting = settings[at];
  const m = meters(lab, step, closed);
  // The guide is told when the ammeter reads the current being set: within
  // half a division of it, as near as a needle can be put.
  useBenchEvent(onEvent, setting && closed && Math.abs(m.amps - setting.amps) <= lab.ammeter_division / 2 ? "current_set" : null);
  if (!setting) return null;
  const recorded = (row: number) => (table[row]?.[lab.voltage_column] ?? "").trim();
  const name = `I = ${plainMath(setting.shown)} A`;

  const record = () => {
    const v = readNumber(typed);
    if (v === null || v < 0) { setProblem("Type the voltmeter reading as a number, for example 1.35."); return; }
    onRecord(setting.row, lab.voltage_column, typed.trim());
    setSaid(`Recorded ${typed.trim()} V for ${name}.`);
    onEvent?.("record");
    if (settings.every((x) => x === setting || recorded(x.row))) onEvent?.("complete");
    setProblem("");
    setTyped("");
  };

  const coil = { x1: 300, x2: 380, y: 152 };
  const contact = coil.x1 + ((coil.x2 - coil.x1) * step) / sliderSteps;
  const zig = (x1: number, x2: number, y: number, n = 6) => {
    const w = (x2 - x1) / (n * 2);
    let d = `M ${x1} ${y}`;
    for (let i = 0; i < n * 2; i += 1) d += ` L ${x1 + w * (i + 0.5)} ${y + (i % 2 === 0 ? -6 : 6)}`;
    return `${d} L ${x2} ${y}`;
  };
  const wire = { fill: "none", stroke: ink.text, strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  const part = { fontSize: 12, fontWeight: "600", fill: ink.muted } as const;
  const described = `Circuit diagram: a battery of cells, a key K, a rheostat Rh, an ammeter A and a resistance wire R in series, with a voltmeter V across the wire. The key is ${closed ? "closed" : "open"}.`;

  return (
    <View style={kit.bench}>
      <Drawing w={W} h={H} label={described}>
        <Rect x={0} y={0} width={W} height={H} fill={ink.surface} />
        <Path d={`M 40 40 L 104 40 M 152 40 L 250 40 M 290 40 L 400 40 L 400 152 L ${coil.x2} 152 M ${coil.x1} 152 L 262 152 M 152 152 L 124 152 M 84 152 L 40 152 L 40 40`} {...wire} />
        {[0, 1, 2].map((i) => (
          <G key={i}>
            <Line x1={108 + i * 16} x2={108 + i * 16} y1={26} y2={54} {...wire} />
            <Line x1={116 + i * 16} x2={116 + i * 16} y1={33} y2={47} stroke={ink.text} strokeWidth={4} />
          </G>
        ))}
        <Path d="M 104 40 L 108 40 M 116 40 L 124 40 M 132 40 L 140 40 M 148 40 L 152 40" {...wire} />
        <SvgText x={100} y={24} textAnchor="middle" {...part}>+</SvgText>
        <SvgText x={156} y={24} textAnchor="middle" {...part}>−</SvgText>
        <SvgText x={128} y={72} textAnchor="middle" {...part}>Battery</SvgText>
        <Circle cx={250} cy={40} r={3.5} fill={ink.text} />
        <Circle cx={290} cy={40} r={3.5} fill={ink.text} />
        <Line x1={250} y1={40} x2={closed ? 290 : 284} y2={closed ? 40 : 20} stroke={ink.primary} strokeWidth={2.4} strokeLinecap="round" testID="key" />
        <SvgText x={270} y={64} textAnchor="middle" {...part}>K</SvgText>
        <Circle cx={104} cy={152} r={20} fill={ink.surface} stroke={ink.text} strokeWidth={1.6} />
        <SvgText x={104} y={158} textAnchor="middle" fontSize={17} fontWeight="700" fill={ink.text}>A</SvgText>
        <Path d={zig(152, 262, 152, 7)} {...wire} strokeWidth={1.8} />
        <SvgText x={207} y={136} textAnchor="middle" {...part}>R (wire)</SvgText>
        <Path d="M 152 152 L 152 186 L 194 186 M 220 186 L 262 186 L 262 152" {...wire} />
        <Circle cx={207} cy={186} r={13} fill={ink.surface} stroke={ink.text} strokeWidth={1.6} />
        <SvgText x={207} y={191} textAnchor="middle" fontSize={13} fontWeight="700" fill={ink.text}>V</SvgText>
        <Circle cx={152} cy={152} r={3} fill={ink.text} />
        <Circle cx={262} cy={152} r={3} fill={ink.text} />
        <Path d={zig(coil.x1, coil.x2, coil.y, 6)} {...wire} strokeWidth={1.8} />
        <Path d={`M ${coil.x1} 152 L ${coil.x1} 118 L ${contact} 118 L ${contact} 140`} {...wire} />
        <Path d={`M ${contact - 5} 134 L ${contact} 144 L ${contact + 5} 134 Z`} fill={ink.primary} testID="slider" />
        <SvgText x={340} y={182} textAnchor="middle" {...part}>Rh</SvgText>
      </Drawing>

      {/* One meter under the other, each the width of the phone: reading a
          needle against a small division is the skill, so the scales are
          drawn as large as the screen allows (the website stacks them on a
          narrow screen too). */}
      <View style={{ gap: 10 }}>
        <View style={{ gap: 4 }}>
          <Meter name="Ammeter" letter="A" unit="A" value={m.amps} max={lab.ammeter_max} division={lab.ammeter_division} />
          <Text style={[kit.note, { textAlign: "center", fontSize: 12.5 }]}>{`Ammeter, 0 – ${lab.ammeter_max} A`}</Text>
        </View>
        <View style={{ gap: 4 }}>
          <Meter name="Voltmeter" letter="V" unit="V" value={m.volts} max={lab.voltmeter_max} division={lab.voltmeter_division} />
          <Text style={[kit.note, { textAlign: "center", fontSize: 12.5 }]}>{`Voltmeter, 0 – ${lab.voltmeter_max} V`}</Text>
        </View>
      </View>

      <Pointed on={pointed(focus, "current")}>
        <View style={{ gap: 8 }}>
          <Label>Current to set</Label>
          <Segmented value={String(at)} onChange={(v) => { setAt(Number(v)); setSaid(""); setProblem(""); }}
            options={settings.map((s, i) => [String(i), `${plainMath(s.shown)} A${recorded(s.row) ? " ✓" : ""}`] as [string, string])} />
        </View>
      </Pointed>

      <Pointed on={pointed(focus, "key")}>
        <View style={{ gap: 8 }}>
          <Label>Key K</Label>
          <Button kind={closed ? "outline" : "primary"} label={closed ? "Open the key" : "Close the key"} testID="ohm-key"
            onPress={() => { setClosed(!closed); onEvent?.(closed ? "key_opened" : "key_closed"); }} />
        </View>
      </Pointed>

      {/* 1000 steps end to end: a drag for the large movement, the inner
          arrows a hair at a time and the outer ones ten hairs, because a
          thumb cannot place a needle as finely as a mouse. */}
      <Slide id="lab-rheostat" label="Rheostat" value={step} max={sliderSteps} onChange={setStep} leap={10} pointed={pointed(focus, "rheostat")}
        less="Rheostat: a little more resistance" more="Rheostat: a little less resistance"
        says={`${Math.round((step / sliderSteps) * 100)}% of the way to no resistance`}
        note="Slide right for less resistance and more current. The arrows move it a hair at a time." />

      <Pointed on={pointed(focus, "reading")}>
        <ReadingField label={`Voltmeter reading for ${name}`} value={typed} onChange={(v) => { setTyped(v); setProblem(""); }} unit="V"
          onRecord={record} problem={problem} testID="ohm-volts" />
      </Pointed>
      <Said text={said} />
    </View>
  );
};
