// Stop 7, testing a leaf for starch, as a small experiment the learner
// runs: choose what to investigate, prepare the plant (destarch it, set the
// experiment up, give it light), then test a leaf at the bench. The plant's
// steps come in the order time allows; the bench's are offered in no
// particular order, so the learner must know it. Safety is enforced as a
// teacher would: no ethanol near a naked flame. A native port of
// web/src/photosynthesis/StarchTestPart.tsx (keep the two in step).
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Circle, ClipPath, Defs, G, Path, Rect, Text as SvgText } from "react-native-svg";

import { Icon } from "@/components/Icon";
import { Chip } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { Act, Draw, Goal, Notes, P, Panel, Readings, Stage, useGoal } from "./kit";
import { edge, mix, ps } from "./palette";
import { parts as stops } from "./parts";
import { act, actionName, canDo, conclusion, conclusionChoices, experiments, fair, newBench, notSetUp, setupName, slipSays, stainSays, type Action, type Bench, type Experiment, type Slip, type Stain } from "./starchTest";

const plantSteps: Action[] = ["destarch", "setup", "sunlight", "pick"];
// Deliberately not in the right order.
const benchSteps: Action[] = ["ethanol", "iodine", "rinse", "boil", "lightFlame", "flameOff"];

const nameOf = (b: Bench, a: Action) => (a === "setup" ? setupName[b.experiment] : actionName[a]);
const slipText = (b: Bench, s: Slip) => (s === "not-set-up" ? notSetUp(b.experiment) : slipSays[s]);

export function StarchTestPart({ onDone }: { onDone: () => void }) {
  const st = useSt();
  const colors = useColors();
  const [bench, setBench] = useState<Bench>(() => newBench("variegated"));
  const [answer, setAnswer] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const right = checked && answer === conclusion[bench.experiment];
  useGoal(right, onDone);
  const exp = experiments.find((e) => e.id === bench.experiment)!;
  const restart = (e: Experiment = bench.experiment) => { setBench(newBench(e)); setAnswer(null); setChecked(false); };
  const doIt = (a: Action) => setBench((b) => act(b, a));
  const lastSlip = bench.done[bench.done.length - 1] === "ethanol" && bench.flame && bench.slips.includes("ethanol-on-flame");
  return (
    <View style={{ gap: 12 }}>
      <Goal text={stops[6].goal} done={right} />
      <Text style={st.label}>Investigate</Text>
      <View style={st.chips}>
        {experiments.map((e) => <Chip key={e.id} label={e.name} on={e.id === bench.experiment} onPress={() => restart(e.id)} testID={`exp-${e.id}`} />)}
      </View>
      <Text style={st.question}>{exp.question}</Text>
      <Stage label="The plant and the bench"><BenchDrawing b={bench} /></Stage>
      {bench.stained ? (
        <Panel title="What the iodine shows">
          <Readings rows={exp.regions.map((r, i) => [r, stainSays[bench.stained![i]!]] as [string, string])} />
          {bench.slips.length > 0 ? (
            <View style={st.warn}>
              {!fair(bench) ? <Text style={st.warnTitle}>This result cannot be trusted</Text> : null}
              {bench.slips.map((s) => <Text key={s} style={st.warnText}>{`• ${slipText(bench, s)}`}</Text>)}
              <Act icon="reset" label="Start again with a new plant" onPress={() => restart()} />
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              <Text style={st.legend}>A fair test. What does it show?</Text>
              {conclusionChoices.map((c) => {
                const isRight = checked && c === conclusion[bench.experiment];
                const isWrong = checked && answer === c && c !== conclusion[bench.experiment];
                return (
                  <Pressable key={c} onPress={() => { if (!right) { setAnswer(c); setChecked(false); } }} accessibilityRole="radio" accessibilityState={{ checked: answer === c }}
                    style={[st.choice, answer === c && st.choiceOn, isRight && st.choiceRight, isWrong && st.choiceWrong]} testID="conclusion">
                    <View style={[st.radio, answer === c && st.radioOn]} />
                    <Text style={st.choiceText}>{c}</Text>
                  </Pressable>
                );
              })}
              <Act kind="primary" icon="check" label="Check" onPress={() => setChecked(true)} disabled={!answer || right} testID="conclusion-check" />
              {checked ? (
                <Text style={[st.mark, { color: right ? colors.okFg : colors.dangerFg }]}>
                  {right ? `Right. ${exp.regions[0]} turned blue-black; ${exp.regions[1].toLowerCase()} stayed the colour of the iodine.`
                    : "Not that. Compare the two regions: what did one have that the other lacked?"}
                </Text>
              ) : null}
            </View>
          )}
        </Panel>
      ) : null}
      <Panel title="The plant">
        {plantSteps.map((a) => <Act key={a} label={nameOf(bench, a)} onPress={() => doIt(a)} disabled={!canDo(bench, a)} done={bench.done.includes(a)} testID={`do-${a}`} />)}
      </Panel>
      <Panel title="At the bench">
        {benchSteps.map((a) => <Act key={a} label={nameOf(bench, a)} onPress={() => doIt(a)} disabled={!canDo(bench, a)} testID={`do-${a}`} />)}
        {lastSlip ? (
          <View style={st.danger} accessibilityRole="alert">
            <Icon name="flag" size={16} color={colors.dangerFg} />
            <Text style={st.dangerText}>{slipSays["ethanol-on-flame"]}</Text>
          </View>
        ) : null}
      </Panel>
      <Panel title="What you have done">
        {bench.done.length === 0 ? <Text style={st.muted}>Nothing yet. Start with the plant.</Text> : (
          <View style={{ gap: 4 }}>
            {bench.done.map((a, i) => {
              const refused = a === "ethanol" && i === bench.done.lastIndexOf("ethanol") && lastSlip;
              return <Text key={i} style={[st.log, refused && { color: colors.dangerFg, textDecorationLine: "line-through" }]}>{`${i + 1}. ${nameOf(bench, a)}`}</Text>;
            })}
          </View>
        )}
        <Act icon="reset" label="Start again" onPress={() => restart()} disabled={bench.done.length === 0} />
      </Panel>
      <Notes>
        <P>Glucose is soon turned into starch in a leaf, so a test for starch shows where photosynthesis has happened. Iodine solution (brown) turns blue-black with starch. But a leaf is green, and its cells are alive and hold the iodine out, so it is prepared first:</P>
        <P>1. Destarch the plant: keep it in the dark for about 48 hours, so that any starch found later was made during the experiment. (Test one leaf at this point to be sure.)</P>
        <P>2. Boil the leaf in water for about a minute: this kills the cells, stops the enzymes, and makes the membranes let the iodine in.</P>
        <P>3. Turn off the flame, then put the leaf in a boiling tube of ethanol stood in the hot water. Ethanol boils at about 78 °C and dissolves the chlorophyll; the leaf goes pale and brittle, and the ethanol green. Ethanol is flammable: never heat it over a naked flame.</P>
        <P>4. Dip the leaf in warm water to soften it, spread it on a white tile, and cover it with iodine solution.</P>
        <P>Blue-black means starch was made there; yellowish-brown (the iodine’s own colour) means none. Each experiment compares two parts that differ in one thing only (chlorophyll, light, or carbon(IV) oxide): that one thing is what the starch depends on.</P>
      </Notes>
    </View>
  );
}

// The colour a region of the leaf shows, from its state.
function leafFill(b: Bench, region: 0 | 1, white: boolean): string {
  if (b.stained) {
    const s: Stain = b.stained[region];
    return s === "blue-black" ? ps.starchOn : ps.iodine;
  }
  if (b.green < 1) return b.green > 0 ? ps.leafPale : ps.leafBleached;
  return white ? ps.leafWhite : ps.leaf;
}

const outline = "M 0 0 C 26 -40 96 -44 132 0 C 96 44 26 40 0 0 Z";

// One leaf with its two regions, as the experiment divides it.
function TestLeaf({ b, x, y, scale = 1, only, id }: { b: Bench; x: number; y: number; scale?: number; only?: 0 | 1; id: string }) {
  const tint = b.stained && b.green > 0;
  const patchy = b.stained && !b.boiled;
  const cracked = b.stained && b.brittle && !b.softened;
  return (
    <G transform={`translate(${x} ${y}) scale(${scale})`}>
      <Defs><ClipPath id={id}><Path d={outline} /></ClipPath></Defs>
      <G clipPath={`url(#${id})`}>
        {b.experiment === "variegated" ? (
          <>
            <Path d={outline} fill={leafFill(b, 1, true)} />
            <Path d="M 14 0 C 34 -24 92 -26 118 0 C 92 26 34 24 14 0 Z" fill={leafFill(b, 0, false)} />
          </>
        ) : null}
        {b.experiment === "foil" ? (
          <>
            <Path d={outline} fill={leafFill(b, 0, false)} />
            <Rect x={52} y={-50} width={28} height={100} fill={leafFill(b, 1, false)} />
            {b.setUp && !b.picked ? <Rect x={52} y={-50} width={28} height={100} fill={ps.foil} stroke="#8a929e" strokeWidth={1} /> : null}
          </>
        ) : null}
        {b.experiment === "co2" ? <Path d={outline} fill={leafFill(b, only ?? 0, false)} /> : null}
        {tint ? <Path d={outline} fill={ps.leaf} opacity={0.55} /> : null}
        {patchy ? [[30, -6], [60, 10], [92, -8], [104, 8], [44, 12]].map(([cx, cy], i) => <Circle key={i} cx={cx} cy={cy} r={7} fill={ps.leafPale} opacity={0.7} />) : null}
        <Path d="M 0 0 Q 66 -3 132 0" fill="none" stroke={ps.vein} strokeWidth={3} />
      </G>
      <Path d={outline} fill="none" stroke={ps.leafDeep} strokeWidth={1.6} />
      {cracked ? <Path d="M 40 -22 l 8 10 l -6 8 l 10 12 M 96 -16 l -6 10 l 8 8" fill="none" stroke={ps.ink} strokeWidth={1.6} /> : null}
      <Path d="M 0 0 l -14 6" fill="none" stroke={ps.leafDeep} strokeWidth={4} strokeLinecap="round" />
    </G>
  );
}

function BenchDrawing({ b }: { b: Bench }) {
  const hot = b.waterHot;
  const ethanolGreen = b.green < 1;
  const twoLeaves = b.experiment === "co2";
  const where = b.picked ? "on the tile" : "on the plant";
  const small = { fontSize: 17, fontWeight: "600" as const, fill: ps.inkMuted };
  const glass = { fill: "none", stroke: ps.ink, strokeWidth: 2, strokeLinejoin: "round" as const };
  const plantLeaf = b.experiment === "variegated" ? { fill: ps.leaf, stroke: ps.leafWhite, strokeWidth: 6 } : { fill: ps.leaf, stroke: ps.leafDeep, strokeWidth: 2 };
  return (
    <Draw w={640} h={330} label={`A potted plant ${b.destarched ? "that has been destarched" : "not destarched"}${b.litHours ? ", after 6 hours of light" : ""}; ${b.flame ? "the Bunsen burner is lit under the beaker of water" : "the Bunsen burner is off"}. The leaf is ${where}${b.stained ? `: ${b.stained.map((s) => stainSays[s]).join(" and ")}` : ""}.`}>
      <Rect x={0} y={282} width={640} height={48} fill={mix("#ecd9a0", ps.stage, 0.45)} />
      {/* The plant: in the dark, or in the sun. */}
      <G transform="translate(40 0)">
        {b.destarched && b.litHours === 0 ? <Rect x={-24} y={20} width={236} height={262} rx={10} fill="#0d1117" opacity={0.82} /> : null}
        {b.litHours > 0 ? <Circle cx={20} cy={40} r={18} fill={ps.sun} stroke={ps.sunInk} strokeWidth={1.5} /> : null}
        <Path d="M 60 282 L 140 282 L 128 222 L 72 222 Z" fill={ps.pot} stroke={edge(ps.pot)} strokeWidth={1.5} />
        <Path d="M 100 222 C 98 180 102 140 100 90" fill="none" stroke={ps.leafDeep} strokeWidth={7} strokeLinecap="round" />
        {!b.picked ? <TestLeaf b={b} x={100} y={120} scale={0.62} id="ps-clip-plant" /> : null}
        <G transform="translate(100 170) scale(-0.55 0.55)"><Path d={outline} {...plantLeaf} /></G>
        <G transform="translate(100 96) scale(-0.45 0.45) rotate(20)"><Path d={outline} {...plantLeaf} /></G>
        {b.experiment === "co2" && b.setUp && !b.picked ? (
          <G transform="translate(150 196)">
            <Path d="M -16 -50 L -16 -26 L -34 20 L 34 20 L 16 -26 L 16 -50 Z" fill={mix(ps.sap, ps.stage, 0.6)} stroke={ps.ink} strokeWidth={1.5} />
            <Rect x={-30} y={4} width={60} height={14} fill={ps.naoh} />
            <SvgText y={42} textAnchor="middle" {...small}>NaOH</SvgText>
          </G>
        ) : null}
        <SvgText x={100} y={312} textAnchor="middle" {...small}>{b.destarched ? (b.litHours ? "destarched, then 6 h light" : "in the dark, 48 h") : b.litHours ? "6 h light, not destarched" : "the plant"}</SvgText>
      </G>
      {/* The water bath on its tripod, over the Bunsen burner. */}
      <G transform="translate(340 0)">
        <Rect x={-4} y={252} width={44} height={30} rx={4} fill={mix(ps.ink, ps.stage, 0.65)} stroke={ps.ink} strokeWidth={1.2} />
        <Rect x={12} y={214} width={12} height={40} fill={mix(ps.ink, ps.stage, 0.65)} stroke={ps.ink} strokeWidth={1.2} />
        {b.flame ? <Path d="M 18 212 C 6 196 12 178 18 166 C 24 178 30 196 18 212 Z" fill={ps.flame} opacity={0.85} /> : null}
        <Path d="M -40 162 L -30 282 M 76 162 L 66 282 M -44 162 L 80 162" fill="none" stroke={ps.ink} strokeWidth={3} strokeLinecap="round" />
        <Path d="M -30 76 L -30 160 L 66 160 L 66 76" {...glass} />
        <Rect x={-28} y={96} width={92} height={62} fill={ps.water} opacity={0.8} />
        {hot && b.flame ? [[-10, 140], [20, 130], [44, 146]].map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={3} fill="none" stroke={ps.ink} strokeWidth={1} />) : null}
        {/* The boiling tube of ethanol, once used. */}
        {b.done.includes("ethanol") && !(b.flame && b.green === 1) ? (
          <G>
            <Path d="M 24 50 L 24 140 A 9 9 0 0 0 42 140 L 42 50" {...glass} />
            <Rect x={26} y={96} width={14} height={50} rx={6} fill={ethanolGreen ? ps.ethanolGreen : ps.ethanol} opacity={0.9} />
          </G>
        ) : null}
        <SvgText x={18} y={312} textAnchor="middle" {...small}>{b.flame ? "flame on" : hot ? "water hot" : "water bath"}</SvgText>
      </G>
      {/* The white tile, with the leaf once picked. */}
      <G transform="translate(456 0)">
        <Rect x={0} y={196} width={170} height={86} rx={6} fill={ps.tile} stroke={ps.inkMuted} strokeWidth={1.4} />
        {b.picked && !twoLeaves ? <TestLeaf b={b} x={18} y={238} id="ps-clip-tile" /> : null}
        {b.picked && twoLeaves ? (
          <>
            <TestLeaf b={b} x={12} y={222} scale={0.55} only={0} id="ps-clip-water" />
            <TestLeaf b={b} x={92} y={262} scale={0.55} only={1} id="ps-clip-naoh" />
            <SvgText x={10} y={214} {...small}>water</SvgText>
            <SvgText x={96} y={250} {...small}>NaOH</SvgText>
          </>
        ) : null}
        {b.stained ? <SvgText x={85} y={186} textAnchor="middle" {...small}>iodine added</SvgText> : null}
        <SvgText x={85} y={312} textAnchor="middle" {...small}>white tile</SvgText>
      </G>
    </Draw>
  );
}

const useSt = makeStyles((colors) => ({
  label: { color: colors.muted, fontSize: 13.5, fontWeight: "700", marginBottom: -4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  question: { color: colors.text, fontSize: 16.5, fontWeight: "700" },
  warn: { gap: 8, padding: 12, borderRadius: 12, backgroundColor: colors.warnBg, borderWidth: 1, borderColor: colors.warnBd },
  warnTitle: { color: colors.warnFg, fontSize: 15, fontWeight: "800" },
  warnText: { color: colors.warnFg, fontSize: 14.5, lineHeight: 20 },
  legend: { color: colors.text, fontSize: 15, fontWeight: "700" },
  choice: { flexDirection: "row", gap: 10, alignItems: "flex-start", padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  choiceOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  choiceRight: { borderColor: colors.okBd, backgroundColor: colors.okBg },
  choiceWrong: { borderColor: colors.dangerBd, backgroundColor: colors.dangerBg },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.borderStrong, marginTop: 1 },
  radioOn: { borderColor: colors.primary, borderWidth: 6 },
  choiceText: { flex: 1, color: colors.text, fontSize: 14.5, lineHeight: 20 },
  mark: { fontSize: 14.5, lineHeight: 20, fontWeight: "600" },
  danger: { flexDirection: "row", gap: 8, padding: 10, borderRadius: 10, backgroundColor: colors.dangerBg, borderWidth: 1, borderColor: colors.dangerBd },
  dangerText: { flex: 1, color: colors.dangerFg, fontSize: 14, lineHeight: 19 },
  muted: { color: colors.muted, fontSize: 14.5 },
  log: { color: colors.text, fontSize: 14, lineHeight: 20 },
}));
