// Stop 4, the Calvin cycle (the light-independent stage), simply: the
// learner fixes carbon(IV) oxide one molecule at a time. Each turn is drawn
// as carbon atoms (beads): CO₂ joins RuBP (5 carbons), the six split into
// two GP (3 each), ATP and NADPH reduce them to triose phosphate, ATP
// rebuilds RuBP, and one carbon in six goes on to make glucose. Switch the
// light off and the ATP and NADPH run out; take the CO₂ away and there is
// nothing to fix. A native port of web/src/photosynthesis/CalvinPart.tsx
// (keep the two in step).
import { useState } from "react";
import { Text, View } from "react-native";
import { Circle, G, Line, Path, Polygon, Rect, Text as SvgText } from "react-native-svg";

import { makeStyles } from "@/lib/theme";
import { Act, Draw, Goal, Meter, Notes, P, Panel, Readings, Stage, Toggle, head, lerp, span, useAnim, useGoal } from "./kit";
import { Pill } from "./LightStagePart";
import { edge, ps } from "./palette";
import { parts as stops } from "./parts";
import { co2PerGlucose, fix, freshStroma, perCO2, type Calvin } from "./stages";

const W = 640;
const H = 420;
const C = { x: 290, y: 218, r: 124 };
const TURN_MS = 2200;
const deg = (a: number) => (a * Math.PI) / 180;
const onRing = (a: number, r = C.r) => ({ x: C.x + r * Math.cos(deg(a)), y: C.y + r * Math.sin(deg(a)) });
// The three steps' places on the ring, by angle.
const FIX = -90;
const REDUCE = 30;
const REGEN = 150;
const stock = { x: 580, y: 176 };
const store = { x: 560, y: 300 };

export function CalvinPart({ onDone }: { onDone: () => void }) {
  const st = useSt();
  const [calvin, setCalvin] = useState<Calvin>(freshStroma);
  const [why, setWhy] = useState<"no-co2" | "no-atp" | null>(null);
  const [seenDark, setSeenDark] = useState(false);
  const [turning, setTurning] = useState(false);
  const anim = useAnim();
  const reached = calvin.glucose >= 1 && seenDark;
  useGoal(reached, onDone);

  const turn = () => {
    const r = fix(calvin);
    if (!r.ok) {
      setWhy(r.why);
      if (r.why === "no-atp") setSeenDark(true);
      return;
    }
    setWhy(null);
    setTurning(true);
    anim.play(TURN_MS, () => { setCalvin(r.calvin); setTurning(false); });
  };
  // The light stage, switched on, restocks the stroma with ATP and NADPH at once.
  const setLight = (on: boolean) => { setCalvin((c) => ({ ...c, light: on, ...(on ? { atp: freshStroma.atp, nadph: freshStroma.nadph } : {}) })); setWhy(null); };
  const setCO2 = (on: boolean) => { setCalvin((c) => ({ ...c, co2: on })); setWhy(null); };
  const reset = () => { setCalvin(freshStroma); setWhy(null); };
  const inBuilder = calvin.fixed % co2PerGlucose;
  const said = why === "no-atp"
    ? "Nothing happens: there is no ATP or NADPH left. In the dark the light-dependent stage stops, and the Calvin cycle stops within moments after it. “Light-independent” does not mean it goes on at night."
    : why === "no-co2"
      ? "Nothing to fix: there is no carbon(IV) oxide. In a leaf this happens when the stomata close, in a drought or the midday heat, and the rate of photosynthesis falls."
      : turning ? "One CO₂ is fixed onto RuBP, reduced with ATP and NADPH, and RuBP is rebuilt."
        : calvin.glucose > 0 ? `${calvin.glucose === 1 ? "One glucose" : `${calvin.glucose} glucose molecules`} made from ${calvin.fixed} CO₂. ${calvin.light ? "Now switch the light off and keep fixing." : ""}`
          : "The stroma holds 18 ATP and 12 NADPH from the light-dependent stage: one glucose’s worth. Fix carbon(IV) oxide one molecule at a time.";
  return (
    <View style={{ gap: 12 }}>
      <Goal text={stops[3].goal} done={reached} />
      <Stage label="The Calvin cycle in the stroma">
        <Cycle p={turning ? anim.p : 0} turning={turning} light={calvin.light} co2={calvin.co2} beads={inBuilder} glucose={calvin.glucose} />
      </Stage>
      <Panel>
        <Act kind="primary" icon="plus" label="Fix one CO₂" onPress={turn} disabled={turning} testID="fix" />
        <Text style={st.narration} accessibilityLiveRegion="polite">{said}</Text>
        <Readings rows={[
          ["ATP", <Fuel key="atp" value={calvin.atp} max={freshStroma.atp} colour={ps.atp} />],
          ["NADPH", <Fuel key="nadph" value={calvin.nadph} max={freshStroma.nadph} colour={ps.nadph} />],
          ["CO₂ fixed", String(calvin.fixed)],
          ["Glucose made", String(calvin.glucose)],
        ]} />
      </Panel>
      <Panel>
        <Toggle label="Light on the leaf" description={calvin.light ? "The light stage keeps the ATP and NADPH topped up." : "No new ATP or NADPH is being made."} value={calvin.light} onChange={setLight} disabled={turning} />
        <Toggle label="Carbon(IV) oxide in the air" description="Diffusing in through the stomata." value={calvin.co2} onChange={setCO2} disabled={turning} />
        <Act icon="reset" label="Start again" onPress={reset} disabled={turning || calvin.fixed === 0} />
      </Panel>
      <Notes>
        <P>The light-independent stage happens in the stroma, and every step is controlled by an enzyme, which is why temperature matters to it. It has three steps:</P>
        <P>1. Carbon fixation: carbon(IV) oxide joins ribulose bisphosphate (RuBP, a 5-carbon sugar), helped by the enzyme rubisco. The 6-carbon compound splits at once into two molecules of glycerate 3-phosphate (GP, also called phosphoglyceric acid, PGA), each with 3 carbons.</P>
        <P>2. Reduction: ATP gives energy and NADPH gives hydrogen, turning GP into triose phosphate (a 3-carbon sugar). This is where the products of the light stage are used.</P>
        <P>3. Regeneration: most triose phosphate is rebuilt into RuBP, using more ATP, so the cycle can take in more CO₂. One carbon in every six leaves the cycle: six turns, six CO₂, make the carbon of one glucose (C₆H₁₂O₆).</P>
        <P>{`So each CO₂ costs ${perCO2.atp} ATP and ${perCO2.nadph} NADPH, and one glucose costs 18 ATP and 12 NADPH: exactly what six flashes made at the last stop.`}</P>
      </Notes>
    </View>
  );
}

function Fuel({ value, max, colour }: { value: number; max: number; colour: string }) {
  const st = useSt();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1, justifyContent: "flex-end" }}>
      <Meter value={value / max} colour={colour} style={{ width: 110 }} />
      <Text style={st.num}>{value}</Text>
    </View>
  );
}

const beadFill: Record<string, string> = { co2: ps.co2, rubp: "#7ec3a4", gp: "#9cc7f0", triose: ps.glucose };

/** A chain of carbon atoms (beads), centred on x, y. */
function Beads({ x, y, n, tone, label }: { x: number; y: number; n: number; tone: string; label?: string }) {
  const gap = 16;
  return (
    <G transform={`translate(${x} ${y})`}>
      {n > 1 ? <Line x1={(-(n - 1) * gap) / 2} x2={((n - 1) * gap) / 2} y1={0} y2={0} stroke={ps.ink} strokeWidth={2} /> : null}
      {Array.from({ length: n }, (_, i) => <Circle key={i} cx={(i - (n - 1) / 2) * gap} cy={0} r={7} fill={beadFill[tone]} stroke={ps.ink} strokeWidth={1.2} />)}
      {label ? <SvgText y={26} fontSize={16} fontWeight="700" fill={ps.inkMuted} textAnchor="middle">{label}</SvgText> : null}
    </G>
  );
}

// The cycle at point p (0 to 1) of a turn.
function Cycle({ p, turning, light, co2, beads, glucose }: { p: number; turning: boolean; light: boolean; co2: boolean; beads: number; glucose: number }) {
  const fixAt = onRing(FIX);
  const redAt = onRing(REDUCE);
  const regAt = onRing(REGEN);
  // CO₂ flies in and joins RuBP.
  const tIn = span(p, 0, 0.22);
  const co2Pos = { x: lerp(70, fixAt.x - 26, tIn), y: lerp(76, fixAt.y, tIn) };
  const joined = p > 0.22;
  // The two GP travel round to the reduction step.
  const tToRed = span(p, 0.3, 0.52);
  const gpPos = onRing(lerp(FIX, REDUCE, tToRed));
  // ATP and NADPH fly in from the light stage.
  const tFuel = span(p, 0.42, 0.6);
  const reducedNow = p > 0.6;
  // The triose phosphate travel on to regeneration; one carbon leaves.
  const tToReg = span(p, 0.66, 0.86);
  const trPos = onRing(lerp(REDUCE, REGEN, tToReg));
  const tOut = span(p, 0.66, 0.9);
  const slot = (i: number) => ({ x: store.x - 14 + (i % 3) * 14 - 14, y: store.y - 20 + Math.floor(i / 3) * 14 });
  const outPos = { x: lerp(redAt.x + 10, slot(beads).x, tOut), y: lerp(redAt.y + 6, slot(beads).y, tOut) };
  const tATP2 = span(p, 0.72, 0.88);
  const rebuilt = p > 0.9;
  const arc = (a: number, b: number) => { const s = onRing(a); const e = onRing(b); return { d: `M ${s.x} ${s.y} A ${C.r} ${C.r} 0 0 1 ${e.x} ${e.y}`, e, before: onRing(b - 4) }; };
  const label = { fontSize: 16, fontWeight: "600" as const, fill: ps.inkMuted };
  return (
    <Draw w={W} h={H} label={`The Calvin cycle as a ring of three steps: carbon fixation at the top, reduction at the lower right, regeneration of RuBP at the lower left. Light ${light ? "on" : "off"}; carbon(IV) oxide ${co2 ? "present" : "absent"}. ${glucose} glucose made.`}>
      <Rect x={0} y={0} width={W} height={H} fill={ps.stroma} opacity={0.45} />
      <SvgText x={14} y={28} fontSize={18} fontWeight="700" letterSpacing={1} fill={ps.inkMuted}>STROMA</SvgText>
      {/* The ring, as three arrows. */}
      {[[FIX + 12, REDUCE - 14], [REDUCE + 14, REGEN - 14], [REGEN + 14, 270 - 12]].map(([a, b], i) => {
        const r = arc(a!, b!);
        return (
          <G key={i}>
            <Path d={r.d} fill="none" stroke={ps.lead} strokeWidth={5} strokeLinecap="round" />
            <Path d={head(r.before.x, r.before.y, r.e.x, r.e.y, 14)} fill={ps.lead} />
          </G>
        );
      })}
      <Station x={fixAt.x} y={fixAt.y - 42} n={1} name="Carbon fixation" says="CO₂ + RuBP → 2 GP" />
      <Station x={C.x + 112} y={C.y + C.r + 30} n={2} name="Reduction" says="GP → triose phosphate" />
      <Station x={C.x - 130} y={C.y + C.r + 30} n={3} name="Regeneration" says="triose phosphate → RuBP" />
      {/* CO₂ from the air. */}
      <SvgText x={22} y={62} {...label} opacity={co2 ? 1 : 0.35}>{co2 ? "CO₂ from the air" : "no CO₂"}</SvgText>
      {turning && !joined ? <Beads x={co2Pos.x} y={co2Pos.y} n={1} tone="co2" label="CO₂" /> : null}
      {/* RuBP waiting at the fixation step, until the CO₂ joins it. */}
      {!turning || rebuilt ? <Beads x={fixAt.x} y={fixAt.y} n={5} tone="rubp" label="RuBP" /> : null}
      {turning && joined && tToRed === 0 ? <Beads x={fixAt.x} y={fixAt.y} n={6} tone="gp" label="6C, splits" /> : null}
      {turning && tToRed > 0 && !reducedNow ? (
        <>
          <Beads x={gpPos.x - 14} y={gpPos.y - 12} n={3} tone="gp" />
          <Beads x={gpPos.x + 14} y={gpPos.y + 12} n={3} tone="gp" label="2 GP" />
        </>
      ) : null}
      {turning && reducedNow && tToReg < 1 ? (
        <>
          <Beads x={trPos.x - 14} y={trPos.y - 12} n={tOut > 0 ? 2 : 3} tone="triose" />
          <Beads x={trPos.x + 14} y={trPos.y + 12} n={3} tone="triose" label="triose P" />
        </>
      ) : null}
      {turning && tToReg >= 1 && !rebuilt ? <Beads x={regAt.x} y={regAt.y} n={5} tone="rubp" label="RuBP rebuilt" /> : null}
      {/* The fuel from the light stage. */}
      <SvgText x={stock.x} y={stock.y - 40} {...label} textAnchor="middle">from the</SvgText>
      <SvgText x={stock.x} y={stock.y - 22} {...label} textAnchor="middle">light stage</SvgText>
      <Pill x={stock.x} y={stock.y} text="ATP" tone="atp" dim={!light} />
      <Pill x={stock.x} y={stock.y + 34} text="NADPH" tone="nadph" dim={!light} />
      {turning && tFuel > 0 && tFuel < 1 ? (
        <>
          <Pill x={lerp(stock.x, redAt.x + 8, tFuel)} y={lerp(stock.y, redAt.y - 8, tFuel)} text="ATP" tone="atp" />
          <Pill x={lerp(stock.x, redAt.x + 14, tFuel)} y={lerp(stock.y + 34, redAt.y + 14, tFuel)} text="NADPH" tone="nadph" />
        </>
      ) : null}
      {turning && tATP2 > 0 && tATP2 < 1 ? <Pill x={lerp(stock.x, regAt.x, tATP2)} y={lerp(stock.y, regAt.y - 20, tATP2)} text="ATP" tone="atp" /> : null}
      {/* The glucose being built, a carbon at a time, and those made. */}
      <SvgText x={store.x} y={store.y - 46} {...label} textAnchor="middle">carbon for glucose</SvgText>
      <Rect x={store.x - 50} y={store.y - 36} width={100} height={44} rx={10} fill={ps.halo} stroke={ps.inkMuted} strokeWidth={1.2} strokeDasharray="4 3" />
      {Array.from({ length: co2PerGlucose }, (_, i) => {
        const s = slot(i);
        return <Circle key={i} cx={s.x + 14} cy={s.y + 4} r={6} fill={i < beads ? ps.glucose : "none"} stroke={i < beads ? ps.ink : ps.inkMuted} strokeWidth={1} strokeDasharray={i < beads ? undefined : "2 2"} />;
      })}
      <Glucose x={store.x} y={store.y + 44} n={glucose} />
      {turning && tOut > 0 && tOut < 1 ? <Circle cx={outPos.x + 14} cy={outPos.y + 4} r={7} fill={ps.glucose} stroke={ps.ink} strokeWidth={1.2} /> : null}
    </Draw>
  );
}

function Station({ x, y, n, name, says }: { x: number; y: number; n: number; name: string; says: string }) {
  return (
    <G transform={`translate(${x} ${y})`}>
      <SvgText y={0} textAnchor="middle" fontSize={18} fontWeight="700" fill={ps.ink}>{`${n}. ${name}`}</SvgText>
      <SvgText y={20} textAnchor="middle" fontSize={15} fontWeight="600" fill={ps.inkMuted}>{says}</SvgText>
    </G>
  );
}

// The glucose made: a hexagon each, up to four drawn and the rest counted.
function Glucose({ x, y, n }: { x: number; y: number; n: number }) {
  const hex = (cx: number, cy: number) => Array.from({ length: 6 }, (_, i) => `${cx + 12 * Math.cos(deg(60 * i + 30))},${cy + 12 * Math.sin(deg(60 * i + 30))}`).join(" ");
  const shown = Math.min(n, 4);
  return (
    <G>
      {n === 0 ? <SvgText x={x} y={y + 5} textAnchor="middle" fontSize={16} fontWeight="600" fill={ps.inkMuted}>no glucose yet</SvgText> : null}
      {Array.from({ length: shown }, (_, i) => <Polygon key={i} points={hex(x - ((shown - 1) * 28) / 2 + i * 28, y)} fill={ps.glucose} stroke={edge(ps.glucose)} strokeWidth={2} />)}
      {n > 0 ? <SvgText x={x} y={y + 34} textAnchor="middle" fontSize={16} fontWeight="600" fill={ps.inkMuted}>{`${n} glucose`}</SvgText> : null}
    </G>
  );
}

const useSt = makeStyles((colors) => ({
  narration: { color: colors.text, fontSize: 15, lineHeight: 22 },
  num: { color: colors.text, fontSize: 14.5, fontWeight: "700", minWidth: 24, textAlign: "right" },
}));
