// Stop 3, the light-dependent stage, driven by the learner: each flash of
// light runs the thylakoid membrane once (light absorbed, water split,
// electrons passed on, NADP reduced, ATP made), either straight through or
// a step at a time with each step explained. The counts come from the
// model (stages.ts); six flashes make one glucose's worth. A native port of
// web/src/photosynthesis/LightStagePart.tsx (keep the two in step).
import { useState } from "react";
import { Text, View } from "react-native";
import { Circle, Defs, G, Path, RadialGradient, Rect, Stop, Text as SvgText } from "react-native-svg";

import { makeStyles, useColors } from "@/lib/theme";
import { Act, Draw, Goal, Meter, Notes, P, Panel, Readings, Stage, Toggle, lerp, span, useAnim, useGoal } from "./kit";
import { edge, mix, ps } from "./palette";
import { parts as stops } from "./parts";
import { darkThylakoid, equations, flash, flashesPerGlucose, flashPhases, towardsGlucose, type LightStage } from "./stages";

const W = 640;
const H = 360;
const PHASE_MS = 1100;
const membrane = { top: 132, bottom: 172 };
// Where things are on the drawing.
const at = {
  sun: [44, 40], chl: [155, 152], carriers: [[272, 152], [334, 152]], reductase: [425, 146], synthase: [530, 152],
  nadp: [428, 62], adp: [578, 106], water: [[118, 262], [186, 276]], split: [155, 214],
} as const;
// The thylakoid space's standing crowd of hydrogen ions.
const crowd = [[236, 214], [262, 250], [300, 226], [356, 262], [372, 238], [420, 256], [476, 252], [500, 280], [584, 240], [612, 214], [250, 294], [452, 296]] as const;

export function LightStagePart({ onDone }: { onDone: () => void }) {
  const st = useSt();
  const colors = useColors();
  const [counts, setCounts] = useState<LightStage>(darkThylakoid);
  // The phase being shown, and whether the flash runs on by itself.
  const [phase, setPhase] = useState<number | null>(null);
  const [stepwise, setStepwise] = useState(false);
  const [label, setLabel] = useState(false);
  const anim = useAnim();
  const reached = counts.flashes >= flashesPerGlucose;
  useGoal(reached, onDone);

  const finish = () => { setCounts((c) => flash(c)); setPhase(null); };
  // Run phase k, then (unless stepping) the rest of the flash.
  const run = (k: number, onward: boolean) => {
    setPhase(k);
    anim.play(PHASE_MS, () => {
      if (k === flashPhases.length - 1) finish();
      else if (onward) run(k + 1, true);
    });
  };
  const shine = () => { setStepwise(false); run(0, true); };
  const step = () => { setStepwise(true); run(phase === null ? 0 : phase + 1, false); };
  const reset = () => { setCounts(darkThylakoid); setPhase(null); };
  const busy = anim.moving;
  const said = phase === null ? null : flashPhases[phase]!;
  return (
    <View style={{ gap: 12 }}>
      <Goal text={stops[2].goal} done={reached} />
      <Stage label="A thylakoid membrane">
        <Thylakoid phase={phase} p={anim.p} label={label} />
      </Stage>
      <View style={st.phases} accessibilityLabel="The steps of one flash">
        {flashPhases.map((f, i) => {
          const now = phase === i;
          const past = phase !== null && i < phase;
          return (
            <View key={f.id} style={[st.phase, past && st.phasePast, now && st.phaseNow]}>
              <Text style={[st.phaseN, now && { color: colors.primaryFg }]}>{i + 1}</Text>
              <Text style={[st.phaseName, now && { color: colors.primaryFg }]}>{f.name}</Text>
            </View>
          );
        })}
      </View>
      <Panel>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}><Act kind="primary" icon="sparkles" label="Shine a flash of light" onPress={shine} disabled={busy || (stepwise && phase !== null)} testID="flash" /></View>
          <View style={{ flex: 1 }}><Act icon="play" label={phase === null ? "One step at a time" : "Next step"} onPress={step} disabled={busy} testID="flash-step" /></View>
        </View>
        <Text style={st.narration} accessibilityLiveRegion="polite">
          {said ? <Text><Text style={st.micro}>{`STEP ${phase! + 1} OF ${flashPhases.length}: ${said.name.toUpperCase()}\n`}</Text>{said.says}</Text>
            : counts.flashes === 0 ? "The thylakoid is in the dark: nothing happens. Shine a flash of light on it, or go through one flash a step at a time."
              : `Flash ${counts.flashes} done. Each flash splits two molecules of water, gives off one of oxygen, and makes two NADPH and three ATP.`}
        </Text>
      </Panel>
      <Panel title="Made so far">
        <Readings rows={[
          ["Water split", `${counts.water} H₂O`], ["Oxygen given off", `${counts.o2} O₂`], ["NADPH made", String(counts.nadph)], ["ATP made", String(counts.atp)],
        ]} />
        <Text style={st.small}>Towards one glucose: 12 NADPH and 18 ATP</Text>
        <Meter value={towardsGlucose(counts)} />
        <Text style={st.small}>{`${Math.min(counts.flashes, flashesPerGlucose)} of ${flashesPerGlucose} flashes`}</Text>
        <Toggle label="Label the water’s oxygen (¹⁸O)" description="As Ruben and Kamen did in 1941: follow the oxygen atoms of the water." value={label} onChange={setLabel} />
        <Act icon="reset" label="Start again" onPress={reset} disabled={busy || counts.flashes === 0} />
      </Panel>
      <Notes>
        <P>The light-dependent stage happens on the thylakoid membranes of the grana. It turns light energy into chemical energy, in two forms the Calvin cycle can use: ATP (energy) and NADPH (hydrogen, for reducing carbon(IV) oxide to sugar).</P>
        <P>{`Photolysis of water: ${equations.photolysis}`}</P>
        <P>{`The oxygen comes from the water, not from the carbon(IV) oxide. Turn on the label to follow it: every oxygen atom that leaves came from a molecule of water. That is why the full equation has twelve waters on the left: ${equations.full}. The six waters made again in the Calvin cycle cancel six of them, which gives the familiar ${equations.overall}.`}</P>
      </Notes>
    </View>
  );
}

const small = { fontSize: 17, fontWeight: "600" as const, fill: ps.inkMuted };

// The drawing for the phase being shown and how far through it.
function Thylakoid({ phase, p, label }: { phase: number | null; p: number; label: boolean }) {
  const k = phase ?? -1;
  // How far through each phase: done, under way, or not begun.
  const of = (i: number) => (i < k ? 1 : i === k ? p : 0);
  const absorb = of(0);
  const split = of(1);
  const carry = of(2);
  const reduce = of(3);
  const make = of(4);
  const idle = phase === null;

  // The photon, along a zigzag from the sun to the chlorophyll.
  const tPhoton = span(absorb, 0, 0.55);
  const [sx, sy] = at.sun;
  const [cx0, cy0] = at.chl;
  const photon = { x: lerp(sx, cx0, tPhoton), y: lerp(sy, cy0 - 22, tPhoton) };
  const glow = idle ? 0 : absorb < 0.45 ? 0 : Math.max(0, 1 - Math.max(0, carry - 0.1) * 1.2) * span(absorb, 0.45, 0.7);
  // The excited electron: lifted at the chlorophyll, then passed along the carriers.
  const path = [[cx0 + 4, cy0 - 30], [...at.carriers[0]], [...at.carriers[1]], [at.reductase[0], at.reductase[1] - 6]] as const;
  const along = span(carry, 0, 1) * (path.length - 1);
  const seg = Math.min(path.length - 2, Math.floor(along));
  const f = along - seg;
  const electron = carry > 0
    ? { x: lerp(path[seg]![0], path[seg + 1]![0], f), y: lerp(path[seg]![1], path[seg + 1]![1], f) }
    : { x: cx0 + 4, y: lerp(cy0, cy0 - 30, span(absorb, 0.6, 1)) };
  const showElectron = !idle && absorb > 0.6 && reduce < 0.4;

  // Water drawn in, split; O₂ out to the left; four H⁺ spread into the space.
  const gather = span(split, 0, 0.4);
  const waters = at.water.map(([x, y]) => ({ x: lerp(x, at.split[0], gather), y: lerp(y, at.split[1] + 8, gather) }));
  const broken = split > 0.45;
  const o2 = { x: lerp(at.split[0], -30, span(split, 0.5, 1)), y: lerp(at.split[1], 236, span(split, 0.5, 1)) };
  const fresh = [[200, 230], [232, 270], [180, 296], [268, 286]].map(([x, y]) => ({ x: lerp(at.split[0], x!, span(split, 0.45, 0.9)), y: lerp(at.split[1], y!, span(split, 0.45, 0.9)) }));
  // Two H⁺ pumped from the stroma into the space as the electrons pass.
  const pumped = [[300, 92], [350, 100]].map(([x, y], i) => ({ x: lerp(x!, 330 + i * 18, span(carry, 0.3, 0.9)), y: lerp(y!, 232, span(carry, 0.3, 0.9)) }));
  // NADP⁺ comes to the enzyme and leaves as NADPH.
  const [nx, ny] = at.nadp;
  const toEnzyme = span(reduce, 0, 0.45);
  const away = span(reduce, 0.6, 1);
  const nadp = { x: lerp(lerp(nx, at.reductase[0], toEnzyme), nx + 10, away), y: lerp(lerp(ny, at.reductase[1] - 38, toEnzyme), ny - 22, away) };
  const reduced = reduce > 0.5;
  // H⁺ flow back out through ATP synthase; its head turns; ADP + Pi → ATP.
  const [ax, ay] = at.synthase;
  const flow = [0, 1, 2].map((i) => {
    const t = span(make, i * 0.12, 0.6 + i * 0.12);
    const startX = 500 + i * 26;
    const pts = t < 0.5 ? { x: lerp(startX, ax, t * 2), y: lerp(244, membrane.bottom + 8, t * 2) } : { x: ax, y: lerp(membrane.bottom + 8, ay - 76, (t - 0.5) * 2) };
    return { ...pts, on: t > 0 && t < 1 };
  });
  const turn = make * 360;
  const made = make > 0.62;
  const [px, py] = at.adp;
  const oxygen = label ? ps.label : ps.o2;
  const cuticleMid = mix(ps.cuticle, ps.stage, 0.45);
  return (
    <Draw w={W} h={H} label="A thylakoid membrane between the stroma above and the thylakoid space below, with chlorophyll, electron carriers, the enzyme that reduces NADP, and ATP synthase in it.">
      <Defs>
        <RadialGradient id="ps-chl-glow"><Stop offset="0%" stopColor={ps.electron} stopOpacity={1} /><Stop offset="100%" stopColor={ps.electron} stopOpacity={0} /></RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={W} height={membrane.top} fill={ps.stroma} opacity={0.7} />
      <Rect x={0} y={membrane.bottom} width={W} height={H - membrane.bottom} fill={mix(ps.stage, ps.hplus, 0.1)} />
      <SvgText x={86} y={30} fontSize={18} fontWeight="700" letterSpacing={1} fill={ps.inkMuted}>STROMA</SvgText>
      <SvgText x={14} y={H - 14} fontSize={18} fontWeight="700" letterSpacing={1} fill={ps.inkMuted}>THYLAKOID SPACE</SvgText>
      {/* The membrane: two layers of lipid. */}
      <Rect x={0} y={membrane.top} width={W} height={membrane.bottom - membrane.top} fill={cuticleMid} />
      {Array.from({ length: 33 }, (_, i) => (
        <G key={i}>
          <Circle cx={i * 20 + 6} cy={membrane.top + 4} r={4} fill={ps.cuticle} stroke={mix(ps.cuticle, "#000000", 0.5)} strokeWidth={0.8} />
          <Circle cx={i * 20 + 6} cy={membrane.bottom - 4} r={4} fill={ps.cuticle} stroke={mix(ps.cuticle, "#000000", 0.5)} strokeWidth={0.8} />
        </G>
      ))}
      {/* The sun and the photon. */}
      <Circle cx={sx} cy={sy} r={20} fill={ps.sun} stroke={ps.sunInk} strokeWidth={1.5} />
      {!idle && absorb < 0.6 ? (
        <Path d={`M ${photon.x - 18} ${photon.y - 14} l 6 6 l -4 4 l 6 6 l -4 4 l 6 6`} fill="none" stroke={ps.ray} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      ) : null}
      {/* Chlorophyll in the membrane, glowing as it absorbs. */}
      <Circle cx={cx0} cy={cy0} r={52} fill="url(#ps-chl-glow)" opacity={glow} />
      <Rect x={cx0 - 46} y={cy0 - 30} width={92} height={60} rx={16} fill={ps.chloro} stroke={ps.chloroDeep} strokeWidth={2} />
      <SvgText x={cx0} y={cy0 + 6} fontSize={16} fontWeight="700" fill="#fff" textAnchor="middle">chlorophyll</SvgText>
      {at.carriers.map(([x, y]) => <Circle key={x} cx={x} cy={y} r={15} fill={mix(ps.stage, ps.electron, 0.35)} stroke={ps.ink} strokeWidth={1.4} />)}
      <SvgText x={303} y={198} {...small} textAnchor="middle">carriers</SvgText>
      <Rect x={at.reductase[0] - 24} y={at.reductase[1] - 34} width={48} height={54} rx={12} fill={mix(ps.stage, ps.nadph, 0.3)} stroke={ps.nadph} strokeWidth={2} />
      <SvgText x={at.reductase[0]} y={222} {...small} textAnchor="middle">NADP reductase</SvgText>
      {/* ATP synthase: its stalk through the membrane, its head in the stroma. */}
      <Rect x={ax - 16} y={membrane.top - 8} width={32} height={membrane.bottom - membrane.top + 22} rx={8} fill={mix(ps.stage, ps.atp, 0.3)} stroke={ps.atp} strokeWidth={2} />
      <Rect x={ax - 5} y={ay - 64} width={10} height={40} fill={mix(ps.stage, ps.atp, 0.3)} stroke={ps.atp} strokeWidth={2} />
      <G transform={`translate(${ax} ${ay - 82}) rotate(${turn})`}>
        <Circle r={26} fill={mix(ps.stage, ps.atp, 0.3)} stroke={ps.atp} strokeWidth={2} />
        {[0, 120, 240].map((a) => <Circle key={a} r={7} cx={15 * Math.cos((a * Math.PI) / 180)} cy={15 * Math.sin((a * Math.PI) / 180)} fill={ps.atp} opacity={0.7} />)}
      </G>
      <SvgText x={ax} y={206} {...small} textAnchor="middle">ATP synthase</SvgText>
      {/* The standing crowd of hydrogen ions inside the thylakoid. */}
      {crowd.map(([x, y]) => <Ion key={`${x},${y}`} x={x} y={y} />)}
      {/* Water, and what it is split into. */}
      {!broken ? waters.map((w, i) => <Water key={i} x={w.x} y={w.y} oxygen={oxygen} />) : null}
      {broken && split < 1 ? <O2 x={o2.x} y={o2.y} oxygen={oxygen} /> : null}
      {broken && split < 1 ? fresh.map((h, i) => <Ion key={`f${i}`} x={h.x} y={h.y} fresh />) : null}
      {carry > 0 && carry < 1 ? pumped.map((h, i) => <Ion key={`p${i}`} x={h.x} y={h.y} fresh />) : null}
      {showElectron ? (
        <G transform={`translate(${electron.x} ${electron.y})`}>
          <Circle r={10} fill={ps.electron} stroke="#8a6a00" strokeWidth={1.4} />
          <SvgText y={5} fontSize={13} fontWeight="800" fill="#3a2c00" textAnchor="middle">e⁻</SvgText>
        </G>
      ) : null}
      {/* NADP and ADP, waiting in the stroma. */}
      <Pill x={nadp.x} y={nadp.y} text={reduced ? "NADPH" : "NADP⁺"} tone={reduced ? "nadph" : "plain"} />
      <Pill x={px} y={py} text={made ? "ATP" : "ADP + Pi"} tone={made ? "atp" : "plain"} />
      {flow.map((h, i) => (h.on ? <Ion key={`a${i}`} x={h.x} y={h.y} fresh /> : null))}
      {/* The oxygen's way out, once one has left. */}
      {!idle && split >= 1 ? (
        <G><O2 x={30} y={236} oxygen={oxygen} /><SvgText x={54} y={242} {...small}>O₂ out of the leaf</SvgText></G>
      ) : null}
    </Draw>
  );
}

function Ion({ x, y, fresh }: { x: number; y: number; fresh?: boolean }) {
  return (
    <G transform={`translate(${x} ${y})`}>
      <Circle r={10} fill={fresh ? ps.hplus : mix(ps.stage, ps.hplus, 0.25)} stroke={ps.hplus} strokeWidth={1.2} />
      <SvgText y={4} fontSize={11} fontWeight="700" fill={fresh ? "#fff" : ps.hplus} textAnchor="middle">H⁺</SvgText>
    </G>
  );
}

function Water({ x, y, oxygen }: { x: number; y: number; oxygen: string }) {
  return (
    <G transform={`translate(${x} ${y})`}>
      <Circle cx={-13} cy={9} r={7} fill={ps.h} stroke={ps.inkMuted} strokeWidth={1} />
      <Circle cx={13} cy={9} r={7} fill={ps.h} stroke={ps.inkMuted} strokeWidth={1} />
      <Circle r={12} fill={oxygen} stroke={edge(oxygen)} strokeWidth={1.2} />
      <SvgText y={5} fontSize={13} fontWeight="800" fill="#fff" textAnchor="middle">O</SvgText>
    </G>
  );
}

function O2({ x, y, oxygen }: { x: number; y: number; oxygen: string }) {
  return (
    <G transform={`translate(${x} ${y})`}>
      <Circle cx={-9} r={11} fill={oxygen} stroke={edge(oxygen)} strokeWidth={1.2} />
      <Circle cx={9} r={11} fill={oxygen} stroke={edge(oxygen)} strokeWidth={1.2} />
      <SvgText x={-9} y={5} fontSize={13} fontWeight="800" fill="#fff" textAnchor="middle">O</SvgText>
      <SvgText x={9} y={5} fontSize={13} fontWeight="800" fill="#fff" textAnchor="middle">O</SvgText>
    </G>
  );
}

export function Pill({ x, y, text, tone, dim }: { x: number; y: number; text: string; tone: "plain" | "atp" | "nadph"; dim?: boolean }) {
  // Wide enough for the larger type a phone is given.
  const w = text.length * 11 + 22;
  const fill = tone === "atp" ? ps.atp : tone === "nadph" ? ps.nadph : ps.halo;
  return (
    <G transform={`translate(${x} ${y})`} opacity={dim ? 0.35 : 1}>
      <Rect x={-w / 2} y={-15} width={w} height={30} rx={15} fill={fill} stroke={tone === "plain" ? ps.inkMuted : edge(fill)} strokeWidth={1.4} />
      <SvgText y={6} fontSize={16} fontWeight="700" fill={tone === "plain" ? ps.ink : "#fff"} textAnchor="middle">{text}</SvgText>
    </G>
  );
}

const useSt = makeStyles((colors) => ({
  phases: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  phase: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.well },
  phasePast: { backgroundColor: colors.okBg },
  phaseNow: { backgroundColor: colors.primary },
  phaseN: { color: colors.subtle, fontWeight: "800", fontSize: 13 },
  phaseName: { color: colors.text, fontSize: 13.5, fontWeight: "600" },
  narration: { color: colors.text, fontSize: 15, lineHeight: 22 },
  micro: { color: colors.subtle, fontSize: 12, fontWeight: "800", letterSpacing: 0.6 },
  small: { color: colors.muted, fontSize: 13.5 },
}));
