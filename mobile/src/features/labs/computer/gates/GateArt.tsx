// A circuit of logic gates drawn from its description, with react-native-svg:
// a native port of web/src/complabs/gates/GateArt.tsx (the same symbols and
// the same placing; keep the two in step). With values for the inputs, the
// wires carrying a 1 are lit and the lamp shows the output.
import { Fragment } from "react";
import { View } from "react-native";
import Svg, { Circle, G, Path, Rect, Text as SvgText } from "react-native-svg";

import { svgFont, useCl, type LabColours } from "../palette";
import { gateOut, type Bit, type Choice, type Circuit, type GateKind, type Template } from "./logic";

// The gates' symbols (the distinctive shapes of the American standard,
// which WAEC and NECO papers print), each in a box 60 wide and 40 high
// with its output at the middle of the right edge.
const AND = "M0 0 H30 A20 20 0 0 1 30 40 H0 Z";
const OR = "M0 0 C8 12 8 28 0 40 C24 40 46 34 60 20 C46 6 24 0 0 0 Z";
const AND_SHORT = "M0 0 H26 A20 20 0 0 1 26 40 H0 Z";
const OR_SHORT = "M0 0 C8 12 8 28 0 40 C20 40 38 34 48 20 C38 6 20 0 0 0 Z";
const NOT = "M0 2 L46 20 L0 38 Z";
const XOR_BACK = "M-7 0 C1 12 1 28 -7 40";

const gatePropsOf = (cl: LabColours) => ({ fill: cl.surface, stroke: cl.text, strokeWidth: 2, strokeLinejoin: "round" as const });
const openPropsOf = (cl: LabColours) => ({ fill: "none", stroke: cl.text, strokeWidth: 2 });

export function GateShape({ kind }: { kind: GateKind }) {
  const cl = useCl();
  const gateProps = gatePropsOf(cl);
  const openProps = openPropsOf(cl);
  const bubble = <Circle cx="53" cy="20" r="5.5" {...gateProps} />;
  switch (kind) {
    case "AND": return <Path d={AND} {...gateProps} />;
    case "OR": return <Path d={OR} {...gateProps} />;
    case "NOT": return <><Path d={NOT} {...gateProps} />{bubble}</>;
    case "NAND": return <><Path d={AND_SHORT} {...gateProps} />{bubble}</>;
    case "NOR": return <><Path d={OR_SHORT} {...gateProps} />{bubble}</>;
    case "XOR": return <><Path d={XOR_BACK} {...openProps} /><Path d={OR} {...gateProps} /></>;
    case "XNOR": return <><Path d={XOR_BACK} {...openProps} /><Path d={OR_SHORT} {...gateProps} />{bubble}</>;
  }
}

// What is drawn: a circuit, or a template with the gates chosen so far.
export type Drawn = string | { kind: Choice | null; slot?: string; in: Drawn[] };

export function fromCircuit(c: Circuit): Drawn {
  return typeof c === "string" ? c : { kind: c.gate, in: c.in.map(fromCircuit) };
}

export function fromTemplate(t: Template, choices: Readonly<Record<string, Choice | undefined>>): Drawn {
  return typeof t === "string" ? t : { kind: choices[t.slot] ?? null, slot: t.slot, in: t.in.map((i) => fromTemplate(i, choices)) };
}

const COL = 104;
const ROW = 46;
const X0 = 58;
const TOP = 28;

interface Placed {
  gates: { kind: Choice | null; slot?: string; x: number; y: number; value: Bit | null }[];
  wires: { d: string; value: Bit | null }[];
  inputs: { name: string; y: number; value: Bit | null }[];
}

const depth = (d: Drawn): number => (typeof d === "string" ? 0 : 1 + Math.max(...d.in.map(depth)));

/** Place a circuit: inputs down the left, each gate in the column of its
 * depth, level with the middle of what feeds it. Pure, so tested. */
export function place(root: Drawn, env: Readonly<Record<string, Bit>> | undefined) {
  const placed: Placed = { gates: [], wires: [], inputs: [] };
  let row = 0;
  const walk = (d: Drawn): { x: number; y: number; value: Bit | null } => {
    if (typeof d === "string") {
      const y = TOP + row++ * ROW;
      const value = env ? (env[d] ?? null) : null;
      placed.inputs.push({ name: d, y, value });
      return { x: 30, y, value };
    }
    const from = d.in.map(walk);
    const x = X0 + (depth(d) - 1) * COL;
    const y = from.reduce((n, f) => n + f.y, 0) / from.length;
    const pins = from.length === 1 ? [y] : [y - 10, y + 10];
    from.forEach((f, i) => {
      const pin = pins[i] as number;
      const bend = x - 16 - (from.length === 2 && i === 1 ? 6 : 0);
      // The wire runs a little way into the gate, under its outline, so it meets a curved back.
      placed.wires.push({ d: `M${f.x} ${f.y} H${bend} V${pin} H${x + 6}`, value: f.value });
    });
    let value: Bit | null = null;
    const a = from[0]?.value ?? null;
    const b = from[1]?.value ?? null;
    if (d.kind === "WIRE") value = a;
    else if (d.kind && a !== null && (from.length === 1 || b !== null)) value = gateOut(d.kind, a, b ?? 0);
    placed.gates.push({ kind: d.kind, slot: d.slot, x, y, value });
    return { x: x + 60, y, value };
  };
  const out = walk(root);
  const width = X0 + (Math.max(1, depth(root)) - 1) * COL + 60 + 70;
  const height = TOP * 2 + Math.max(0, row - 1) * ROW;
  return { placed, out, width, height };
}

// The lamp's lit gold is the same in both schemes, so its rim and the 1 on
// it are dark gold inks in both.
const LAMP_RIM = "#8a6510";
const LAMP_INK = "#3b2c00";

const wireOf = (cl: LabColours, v: Bit | null) => ({ fill: "none", strokeLinejoin: "round" as const, stroke: v === 1 ? cl.primary : v === 0 ? cl.subtle : cl.borderStrong, strokeWidth: v === 1 ? 3.5 : 2.5 });

/** The circuit, as wide as the phone allows: it scales to the width it is
 * given, never wider than one and a half times its own size (as the website). */
export function CircuitArt({ drawn, env, label, output = "X" }: { drawn: Drawn; env?: Readonly<Record<string, Bit>>; label: string; output?: string }) {
  const { placed, out, width, height } = place(drawn, env);
  const cl = useCl();
  const wire = (v: Bit | null) => wireOf(cl, v);
  return (
    <View style={{ width: "100%", maxWidth: width * 1.5, alignSelf: "center", aspectRatio: width / height }} accessible accessibilityRole="image" accessibilityLabel={label}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`} fontFamily={svgFont}>
        {placed.wires.map((w, i) => <Path key={i} d={w.d} {...wire(w.value)} />)}
        <Path d={`M${out.x} ${out.y} H${width - 34}`} {...wire(out.value)} />
        {placed.inputs.map((p, i) => (
          <G key={i}>
            <Circle cx="30" cy={p.y} r="3" fill={p.value === 1 ? cl.primary : cl.subtle} />
            <SvgText x="18" y={p.y + 5} textAnchor="end" fontSize="14" fontWeight="700" fill={cl.text}>{p.name}</SvgText>
            {p.value !== null ? <SvgText x="30" y={p.y - 8} textAnchor="middle" fontSize="11" fontWeight="600" fill={cl.muted}>{String(p.value)}</SvgText> : null}
          </G>
        ))}
        {placed.gates.map((g, i) => (
          <G key={i} transform={`translate(${g.x} ${g.y - 20})`}>
            {g.kind === null ? (
              <>
                <Rect width="60" height="40" rx="6" fill={cl.surface2} stroke={cl.primary} strokeWidth={1.5} strokeDasharray="5 4" />
                <SvgText x="30" y="25" textAnchor="middle" fontSize="15" fontWeight="700" fill={cl.primary}>{g.slot}</SvgText>
              </>
            ) : g.kind === "WIRE" ? (
              <>
                <Path d="M0 20 H60" {...wire(g.value)} />
                <SvgText x="30" y="12" textAnchor="middle" fontSize="9" fontWeight="600" fill={cl.subtle}>{`${g.slot}: wire`}</SvgText>
              </>
            ) : (
              <Fragment>
                <GateShape kind={g.kind} />
                <SvgText x={g.kind === "NOT" ? 15 : g.kind === "AND" || g.kind === "NAND" ? 22 : 26} y="24" textAnchor="middle" fontSize="8.5" fontWeight="700" fill={cl.muted}>{g.kind}</SvgText>
                {g.slot ? <SvgText x="30" y="-5" textAnchor="middle" fontSize="9" fontWeight="600" fill={cl.subtle}>{`Gate ${g.slot}`}</SvgText> : null}
              </Fragment>
            )}
          </G>
        ))}
        <Circle cx={width - 22} cy={out.y} r="11" fill={out.value === 1 ? cl.lampOn : cl.lampOff} stroke={out.value === 1 ? LAMP_RIM : cl.subtle} strokeWidth={1.5} />
        <SvgText x={width - 22} y={out.y + 28} textAnchor="middle" fontSize="14" fontWeight="700" fill={cl.text}>{output}</SvgText>
        {out.value !== null ? <SvgText x={width - 22} y={out.y + 4.5} textAnchor="middle" fontSize="12" fontWeight="700" fill={out.value === 1 ? LAMP_INK : cl.muted}>{String(out.value)}</SvgText> : null}
      </Svg>
    </View>
  );
}
