// The light microscope on the phone (web/src/labs/MicroscopeBench.tsx, the
// same bench and rules: microscope.ts): switch on the lamp, focus on low
// power (raise the stage while watching from the side, then lower it while
// looking), turn to higher power and use the fine adjustment alone. The
// eyepiece graticule lies sharp over whatever is on the stage; the strip
// under the view is a closer look along it. Calibrate it against the stage
// micrometer for each objective and measure the marked cells with it. A
// high-power objective driven into the slide cracks it, as on the bench.
//
// On a phone the view through the eyepiece comes first (it is what the
// knobs are for), then the close-up, then the side view at a size whose
// names can be read. The blur of an unfocused specimen is
// an SVG filter (react-native-svg 15 draws filters on iOS and Android).
import { memo, useId, useState } from "react";
import { Text, View } from "react-native";
import { Circle, ClipPath, Defs, FeGaussianBlur, Filter, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { plainMath } from "@/features/shared/plainMath";
import { makeStyles } from "@/lib/theme";
import { Act, Control, Pick, Reading, Said, Seen, row } from "./BenchControls";
import { pointed } from "./guide";
import { Drawing, useKit } from "./kit";
import { changeSlide, coarseSteps, fieldRadius, fieldWords, fineRange, gap, graticuleAt, graticuleDivisions, height, look, micrometerLines,
  moveSlide, newScope, onion, powers, seenAt, sideWords, stageFrom, stageTo, turnCoarse, turnFine, turnNosepiece, focusHeight, workingDistance,
  type MicroscopeLab, type Power, type Scope, type SlideKind } from "./microscope";
import { paint } from "./paint";
import { Pointed } from "./Pointed";
import { readNumber } from "./read";
import { Slide } from "./Slide";
import type { BenchProps } from "./types";
import { useBenchEvent } from "./useBenchEvent";

// How much of the graticule the close-up shows, in divisions.
const span = 32;
// The website draws the specimen and the graticule with strokes that keep
// their width however far the view is magnified (non-scaling-stroke).
const thin = { vectorEffect: "non-scaling-stroke" } as const;

export function MicroscopeBench({ practical, lab, table, onRecord, focus, onEvent }: BenchProps<MicroscopeLab>) {
  const kit = useKit();
  const st = useSt();
  // SVG ids must be plain names; React's ids carry colons.
  const id = `ms${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [scope, setScope] = useState<Scope>(newScope);
  const [along, setAlong] = useState(0);
  const [at, setAt] = useState(0);
  const [typed, setTyped] = useState("");
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");
  const set = (s: Scope) => { setScope(s); setSaid(""); };
  // What the microscope shows, told to the guide: the slide brought close
  // under the objective, the specimen sharp, the slide cracked.
  const v = look(scope);
  useBenchEvent(onEvent, scope.lamp ? "lamp" : null);
  useBenchEvent(onEvent, gap(scope) <= workingDistance[scope.power] ? `close at ×${scope.power}` : null, "close");
  useBenchEvent(onEvent, v.state === "sharp" ? `sharp at ×${scope.power} on ${scope.slide}` : null, "sharp");
  useBenchEvent(onEvent, scope.cracked ? "cracked" : null);
  const rows = lab.rows ?? [];
  const current = rows[at];
  const given = practical.table?.rows ?? [];
  const nameOf = (i: number) => `${plainMath(given[i]?.[0] ?? `Row ${i + 1}`)}, ${plainMath(given[i]?.[1] ?? "")}`;
  const cellName = (i: number) => lab.cells?.[rows[i]?.cell ?? 0]?.name ?? "";
  const reading = current?.measure === "micrometer"
    ? `Micrometer divisions covered by ${plainMath(given[at]?.[lab.eyepiece_column] ?? "100")} graticule divisions`
    : current?.measure === "nucleus" ? `Graticule divisions across the nucleus of cell ${cellName(at)}` : `Graticule divisions along cell ${cellName(at)}`;
  const column = current?.measure === "micrometer" ? lab.stage_column : lab.eyepiece_column;
  const recorded = (i: number) => (table[i]?.[rows[i]?.measure === "micrometer" ? lab.stage_column : lab.eyepiece_column] ?? "").trim();
  const record = () => {
    const n = readNumber(typed);
    if (n === null || n < 0) {
      setProblem("Type the number of divisions, for example 23 or 23.5.");
      return;
    }
    onRecord(at, column, typed.trim());
    setSaid(`Recorded ${typed.trim()} for ${nameOf(at)}.`);
    onEvent?.("record");
    if (rows.every((_, i) => i === at || recorded(i) !== "")) onEvent?.("complete");
    setProblem("");
    setTyped("");
  };

  return (
    <View style={kit.bench}>
      <View style={st.field}><Field lab={lab} scope={scope} id={`${id}f`} /></View>
      <Text style={kit.note}>Through the eyepiece: the graticule across the middle.</Text>
      <CloseUp lab={lab} scope={scope} along={along} id={`${id}c`} />
      <Text style={kit.note}>{`A closer look along the graticule, from its ${along} to its ${along + span}.`}</Text>
      <Seen testID="field-seen" text={fieldWords(scope)} />
      {/* Side by side the side view's names were too small to read on a
          phone, so it stands under the eyepiece's view at its own size. */}
      <View style={st.side}><SideView scope={scope} /></View>
      <Text style={kit.note} testID="side-seen">{sideWords(scope)}</Text>

      <Pointed on={pointed(focus, "light")}>
        <Control label="Light and slide">
          <Act kind={scope.lamp ? "outline" : "primary"} icon="bulb" label={scope.lamp ? "Switch off the lamp" : "Switch on the lamp"}
            onPress={() => set({ ...scope, lamp: !scope.lamp })} testID="microscope-lamp" />
          <Pick label="On the stage" value={scope.slide} onChange={(k: SlideKind) => { set(changeSlide(scope, k)); onEvent?.(k); }}
            options={[{ value: "onion", label: "Onion epidermis" }, { value: "micrometer", label: "Stage micrometer" }]} />
          {scope.cracked ? <Act kind="ghost" icon="reset" label="Fetch a new slide" onPress={() => set(changeSlide(scope, scope.slide))} /> : null}
          <Text style={kit.label}>Objective</Text>
          <Pick label="Objective" value={String(scope.power)} onChange={(p) => { set(turnNosepiece(scope, Number(p) as Power)); onEvent?.("objective"); }}
            options={powers(lab).map((p) => ({ value: String(p), label: `×${p}` }))} />
        </Control>
      </Pointed>

      <Pointed on={pointed(focus, "knobs")}>
        <View style={{ gap: 12 }}>
          <Slide id={`${id}coarse`} label="Coarse adjustment" value={scope.coarse} max={coarseSteps} leap={10}
            onChange={(c) => set(turnCoarse(scope, c))} less="Coarse: lower the stage a little" more="Coarse: raise the stage a little"
            lessIcon="arrowDown" moreIcon="up" says={sideWords(scope)} note={sideWords(scope)} />
          <Slide id={`${id}fine`} label="Fine adjustment" value={scope.fine + fineRange} max={fineRange * 2} leap={10}
            onChange={(f) => set(turnFine(scope, f - fineRange))} less="Fine: lower the stage a little" more="Fine: raise the stage a little"
            lessIcon="arrowDown" moreIcon="up" says={fieldWords(scope)} />
          <Slide id={`${id}x`} label="Move the slide" value={stageTo - scope.x} max={stageTo - stageFrom} leap={25}
            onChange={(k) => set(moveSlide(scope, stageTo - k))} less="Slide: a little to the left" more="Slide: a little to the right"
            says={`${Math.round(scope.x)} µm along the slide`} />
          <Slide id={`${id}along`} label="Look along the graticule" value={along} max={graticuleDivisions - span} leap={10}
            onChange={setAlong} less="Look further left" more="Look further right" says={`from ${along} to ${along + span}`} />
        </View>
      </Pointed>

      <Pointed on={pointed(focus, "reading")}>
        <Control label="Measurement in the table">
          <Pick label="Measurement in the table" value={String(at)} onChange={(x) => { setAt(Number(x)); setSaid(""); setProblem(""); }}
            options={rows.map((_, i) => ({ value: String(i), label: nameOf(i), done: recorded(i) !== "" }))} />
          <Text style={st.symbol}>{reading}</Text>
          <View style={row}>
            <Reading label={reading} value={typed} invalid={problem !== ""} onChange={(x) => { setTyped(x); setProblem(""); }} onSubmit={record} />
            <Act kind="primary" label="Record" disabled={typed.trim() === ""} onPress={record} />
          </View>
          <Said text={said} problem={problem} />
        </Control>
      </Pointed>
    </View>
  );
}

// What is on the stage, drawn in graticule divisions about the middle of
// the field, blurred as far as the stage is out of focus.
function Specimen({ lab, scope, blurId }: { lab: MicroscopeLab; scope: Scope; blurId: string }) {
  const v = look(scope);
  const epu = (u: number) => u / (lab.objectives?.find((o) => o.power === scope.power)?.epu_um ?? 10);
  const at = (u: number) => seenAt(lab, scope, u);
  return (
    <G filter={v.blur > 0.05 ? `url(#${blurId})` : undefined} opacity={v.shows}>
      {scope.slide === "onion" ? onion(lab).map((c, i) => {
        // Only what can be in view is drawn; the marked cells always, to be found again.
        if (!c.name && (at(c.to) < -100 || at(c.from) > 100 || epu(c.y1) < -100 || epu(c.y0) > 100)) return null;
        return (
          <G key={i}>
            <Rect x={at(c.from)} y={epu(c.y0)} width={epu(c.to - c.from)} height={epu(c.y1 - c.y0)} {...paint("lab-onion-cell")} {...thin} />
            <Circle cx={at(c.nucleus.x)} cy={epu(c.nucleus.y)} r={epu(c.nucleus.r)} {...paint("lab-onion-nucleus")} {...thin} />
            {c.name ? (
              <>
                <Line x1={at(c.from)} x2={at(c.from)} y1={epu(c.y0)} y2={epu(c.y1)} {...paint("lab-onion-wall")} {...thin} />
                <Line x1={at(c.to)} x2={at(c.to)} y1={epu(c.y0)} y2={epu(c.y1)} {...paint("lab-onion-wall")} {...thin} />
                <SvgText x={at((c.from + c.to) / 2)} y={epu(c.y1 - 6)} textAnchor="middle" {...paint("lab-onion-mark")} fontSize={epu(14)}>{c.name}</SvgText>
              </>
            ) : null}
          </G>
        );
      }) : (
        <G>
          <Line x1={at(0)} x2={at(1000)} y1={epu(2)} y2={epu(2)} {...paint("lab-micrometer-line")} {...thin} />
          {micrometerLines(lab).map((u, k) => {
            const x = at(u);
            const long = k % 10 === 0 ? 36 : k % 5 === 0 ? 26 : 16;
            return (
              <G key={k}>
                <Line x1={x} x2={x} y1={epu(2)} y2={epu(2 + long)} {...paint("lab-micrometer-line")} {...thin} />
                {k % 10 === 0 ? <SvgText x={x} y={epu(2 + long + 16)} textAnchor="middle" {...paint("lab-micrometer-number")} fontSize={epu(14)}>{String(k)}</SvgText> : null}
              </G>
            );
          })}
        </G>
      )}
      {scope.cracked ? <Path d="M -95 -30 L -40 -8 L -5 -20 L 30 10 L 95 25" {...paint("lab-crack")} {...thin} /> : null}
    </G>
  );
}

// The eyepiece graticule: 100 divisions, longer every 5, numbered every 10.
// It lies in the eyepiece and never moves, so it is drawn once and kept
// (memo) while the knobs are turned: hundreds of marks a frame otherwise.
const Graticule = memo(function Graticule({ from = 0, to = graticuleDivisions, big = false }: { from?: number; to?: number; big?: boolean }) {
  return (
    <G>
      <Line x1={graticuleAt(from)} x2={graticuleAt(to)} y1={0} y2={0} {...paint("lab-graticule-line")} {...thin} />
      {Array.from({ length: to - from + 1 }, (_, k) => {
        const mark = from + k;
        const x = graticuleAt(mark);
        const long = mark % 10 === 0 ? 5 : mark % 5 === 0 ? 3.5 : 2;
        return (
          <G key={mark}>
            <Line x1={x} x2={x} y1={0} y2={-long} {...paint("lab-graticule-line")} {...thin} />
            {mark % 10 === 0 ? <SvgText x={x} y={-long - (big ? 0.6 : 1.5)} textAnchor="middle" {...paint("lab-graticule-number")} fontSize={big ? 1.1 : 5}>{String(mark)}</SvgText> : null}
          </G>
        );
      })}
    </G>
  );
});

function Field({ lab, scope, id }: { lab: MicroscopeLab; scope: Scope; id: string }) {
  const v = look(scope);
  const r = fieldRadius;
  const size = 2 * r + 12;
  return (
    <Drawing w={size} h={size} label={`The view through the eyepiece. ${fieldWords(scope)} The graticule lies across the middle.`} testID="field">
      <Defs>
        <ClipPath id={`${id}clip`}><Circle cx={0} cy={0} r={r} /></ClipPath>
        <Filter id={`${id}blur`} x="-20%" y="-20%" width="140%" height="140%"><FeGaussianBlur stdDeviation={v.blur} /></Filter>
      </Defs>
      <Rect x={0} y={0} width={size} height={size} {...paint("lab-eyepiece-dark")} />
      {/* The website's view is centred on the field's middle; so is this one. */}
      <G transform={`translate(${r + 6} ${r + 6})`}>
        <G clipPath={`url(#${id}clip)`}>
          <Circle cx={0} cy={0} r={r} {...paint(scope.lamp ? "lab-field-light" : "lab-field-dark")} />
          {scope.lamp ? <Specimen lab={lab} scope={scope} blurId={`${id}blur`} /> : null}
          <Graticule />
        </G>
        <Circle cx={0} cy={0} r={r} {...paint("lab-field-rim")} />
      </G>
    </Drawing>
  );
}

function CloseUp({ lab, scope, along, id }: { lab: MicroscopeLab; scope: Scope; along: number; id: string }) {
  const st = useSt();
  const v = look(scope);
  const x0 = graticuleAt(along) - 1.6;
  const w = span + 3.2;
  return (
    <View style={st.closeup}>
      <Drawing w={w} h={19} label={`The graticule close up, from its ${along} to its ${along + span}. ${fieldWords(scope)}`} testID="closeup">
        <Defs>
          <Filter id={`${id}blur`} x="-20%" y="-50%" width="140%" height="200%"><FeGaussianBlur stdDeviation={v.blur} /></Filter>
        </Defs>
        <G transform={`translate(${-x0} 9.5)`}>
          <Rect x={x0} y={-9.5} width={w} height={19} {...paint(scope.lamp ? "lab-field-light" : "lab-field-dark")} />
          {scope.lamp ? <Specimen lab={lab} scope={scope} blurId={`${id}blur`} /> : null}
          <Graticule from={along} to={along + span} big />
        </G>
      </Drawing>
    </View>
  );
}

// The microscope from the side: the stage rises and falls with the knobs,
// and the gap between the objective and the slide is what watching from
// the side is for.
function SideView({ scope }: { scope: Scope }) {
  const W = 260;
  const H = 330;
  const mm = 2; // px per mm of the stage's travel
  const focusY = 176; // the slide's top when it is in focus
  const slideY = focusY - ((height(scope) - focusHeight) / 1000) * mm;
  const tip = (p: Power) => focusY - (workingDistance[p] / 1000) * mm;
  const nose = { x: 120, y: 112 };
  const others = ([4, 10, 40] as const).filter((p) => p !== scope.power);
  const labels: [string, number, number, number, number][] = [
    ["Eyepiece", 106, 18, 30, 18], ["Body tube", 112, 64, 30, 64], ["Nosepiece", 112, 108, 30, 104],
    ["Objective", nose.x - 2, tip(scope.power) - 8, 30, 140], ["Stage", 92, slideY + 8, 30, 196], ["Condenser", 116, slideY + 22, 30, 222],
    ["Lamp", 120, 286, 30, 286], ["Coarse", 176, 188, 206, 174], ["Fine", 176, 214, 206, 222], ["Arm", 196, 120, 216, 120],
  ];
  return (
    <Drawing w={W} h={H} label={`The microscope from the side. ${sideWords(scope)}${scope.lamp ? " The lamp is on." : ""}${scope.cracked ? " The slide is cracked." : ""}`} testID="side-view">
      <Rect x={0} y={0} width={W} height={H} fill="#ffffff" />
      <Rect x={0} y={H - 12} width={W} height={12} {...paint("lab-top")} />
      {/* Base, pillar and the curved arm. */}
      <Rect x={60} y={H - 40} width={150} height={28} rx={6} {...paint("lab-scope-body")} />
      <Path d={`M 168 ${H - 40} L 168 236 Q 196 200 196 150 Q 196 96 156 70 L 140 84 Q 172 106 172 150 Q 172 196 150 236 Z`} {...paint("lab-scope-body")} />
      {/* The lamp in the base, and its light up through the condenser. */}
      <Circle cx={120} cy={H - 30} r={8} {...paint(scope.lamp ? "lab-lamp is-on" : "lab-lamp")} />
      {scope.lamp ? <Path d={`M 114 ${H - 38} L 108 ${slideY + 6} L 132 ${slideY + 6} L 126 ${H - 38} Z`} {...paint("lab-beam")} /> : null}
      {/* The stage, its clips, the slide on it, and the condenser under it: all move together. */}
      <Rect x={70} y={slideY + 3} width={110} height={8} rx={1.5} {...paint("lab-scope-body")} />
      <Rect x={150} y={slideY + 11} width={22} height={Math.max(0, 236 - slideY - 11)} {...paint("lab-scope-body")} />
      <Rect x={106} y={slideY + 11} width={28} height={12} rx={2} {...paint("lab-metal-dark")} />
      <Rect x={86} y={slideY} width={68} height={3} {...paint("lab-slide-glass")} />
      {scope.cracked ? <Path d={`M 112 ${slideY - 1} l 6 5 l 4 -5 l 5 5`} {...paint("lab-crack")} /> : null}
      <Path d={`M 80 ${slideY - 1} l 14 0 M 146 ${slideY - 1} l 14 0`} {...paint("lab-clip")} />
      {/* The coarse and fine knobs. */}
      <Circle cx={176} cy={188} r={13} {...paint("lab-scope-knob")} />
      <Circle cx={176} cy={214} r={7} {...paint("lab-scope-knob")} />
      {/* Body tube, eyepiece and the nosepiece with its objectives. */}
      <Rect x={104} y={40} width={32} height={64} {...paint("lab-scope-body")} />
      <Rect x={108} y={14} width={24} height={28} rx={2} {...paint("lab-scope-eyepiece")} />
      <Path d={`M 96 ${nose.y - 10} L 144 ${nose.y - 10} L 138 ${nose.y} L 102 ${nose.y} Z`} {...paint("lab-scope-body")} />
      {others.map((p, i) => (
        <Rect key={p} x={i === 0 ? 92 : 136} y={nose.y - 4} width={10} height={14 + p / 6} rx={2} {...paint("lab-objective is-aside")}
          transform={`rotate(${i === 0 ? 28 : -28} ${i === 0 ? 97 : 141} ${nose.y - 4})`} />
      ))}
      <Rect x={nose.x - 7} y={nose.y} width={14} height={Math.max(4, tip(scope.power) - nose.y)} rx={2} {...paint("lab-objective")} />
      <SvgText x={nose.x} y={tip(scope.power) - 4} textAnchor="middle" {...paint("lab-objective-power")} stroke="none">{`×${scope.power}`}</SvgText>
      {labels.map(([name, x, y, lx, ly]) => (
        <G key={name}>
          <Line x1={x} y1={y} x2={lx < x ? lx + 40 : lx - 2} y2={ly} {...paint("lab-leader")} />
          <SvgText x={lx < x ? lx + 38 : lx} y={ly + 3.5} textAnchor={lx < x ? "end" : "start"} {...paint("lab-part")}>{name}</SvgText>
        </G>
      ))}
    </Drawing>
  );
}

const useSt = makeStyles((colors) => ({
  field: { width: "100%", maxWidth: 320, alignSelf: "center" },
  side: { width: "100%", maxWidth: 300, alignSelf: "center" },
  closeup: { borderRadius: 10, overflow: "hidden", backgroundColor: "#15181c" },
  symbol: { color: colors.muted, fontSize: 13.5, fontWeight: "700" },
}));
