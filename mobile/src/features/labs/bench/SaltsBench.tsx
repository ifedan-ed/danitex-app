// The analysis of salts on the phone (the website's
// web/src/labs/SaltsBench.tsx, drawn with react-native-svg): a fresh
// portion of a sample in a clean test tube, the reagents added one step at
// a time in the order the learner chooses, warmed if they warm it. The tube
// shows what such a mixture really looks like at every step, held against
// a dark card as a white precipitate is looked for on a real bench. The
// learner says what they observe and what they infer for the stage they
// have reached, and both go in the examiners' table. The rules are
// salts.ts, the server's own words.
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Circle, ClipPath, Defs, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { Icon } from "@/components/Icon";
import { Button, tap } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { liquid, litmus, paint, testFlame } from "./apparatus";
import { ChoiceSheet, Choices, Heading } from "./entry";
import { pointed } from "./guide";
import { Drawing, useKit } from "./kit";
import { Pointed } from "./Pointed";
import { inferences, look, observations, slotsOf, stageNames, stageReached, steps, tests, testsOf, type Action, type Test, type Tube } from "./salts";
import type { Bench } from "./types";
import { useBenchEvent } from "./useBenchEvent";

// The drawing's measurements.
const W = 300;
const H = 300;
const glass = { x: 118, half: 15, top: 46, bottom: 236 };
const clip = "salts-tube";

export const SaltsBench: Bench<"salts"> = ({ lab, table, onRecord, focus, onEvent }) => {
  const kit = useKit();
  const st = useSt();
  const slots = useMemo(() => slotsOf(lab), [lab]);
  const asked = useMemo(() => testsOf(lab), [lab]);
  const samples = lab.samples ?? [];
  const [sampleAt, setSampleAt] = useState(0);
  const [test, setTest] = useState<Test>(() => asked[0] ?? "naoh");
  const [tube, setTube] = useState<Tube>(() => new Set());
  const [observed, setObserved] = useState("");
  const [inferred, setInferred] = useState("");
  const [said, setSaid] = useState("");

  const sample = samples[sampleAt];
  // What the tube shows as the reagents go in, told to the guide: a
  // precipitate forming and dissolving, a gas, litmus turned blue, lime
  // water turned milky, the brown ring, a flame's colour.
  const shows = sample ? look(sample, test, tube) : null;
  // Whether this portion has shown a precipitate: then its going is "dissolved".
  // Kept as state (set as the precipitate first shows), not a ref read while drawing.
  const [hadSolid, setHadSolid] = useState(false);
  const solid = shows !== null && shows.precipitate !== null;
  if (solid && !hadSolid) setHadSolid(true);
  useBenchEvent(onEvent, solid ? "precipitate" : hadSolid && tube.size > 0 ? "dissolved" : null);
  useBenchEvent(onEvent, shows?.gas ? "gas" : null);
  useBenchEvent(onEvent, shows?.litmus === "blue" ? "ammonia" : null);
  useBenchEvent(onEvent, shows?.limewater === "milky" ? "milky" : null);
  useBenchEvent(onEvent, shows?.ring ? "ring" : null);
  useBenchEvent(onEvent, shows && tube.has("clean") && tube.has("burn") && shows.flame !== "none" && shows.flame !== "plain" ? "flame" : null);
  if (!sample || !shows) return null;
  const seen = shows;
  const stage = stageReached(test, tube);
  const slot = slots.find((s) => s.sample === sampleAt && s.stage === stage);
  const recorded = (row: number) => (table[row]?.[lab.observation_column] ?? "").trim() !== "";
  // A test is done on a sample when every row the table has for it is filled in.
  const done = (s: number, t: Test) => {
    const rows = slots.filter((x) => x.sample === s && tests[t].stages.includes(x.stage));
    return rows.length > 0 && rows.every((x) => recorded(x.row));
  };
  const fresh = (change: () => void) => {
    change();
    setTube(new Set());
    setHadSolid(false);
    setObserved("");
    setInferred("");
    setSaid("");
  };
  const act = (a: Action) => { setTube((t) => new Set([...t, a])); setSaid(""); onEvent?.("reagent"); };
  const record = () => {
    if (!slot) return;
    onRecord(slot.row, lab.observation_column, observed);
    onRecord(slot.row, lab.inference_column, inferred);
    setSaid(`Recorded for ${sample.name}, ${stageNames[stage]}: ${observed}; ${inferred}.`);
    onEvent?.("record");
    if (slots.every((x) => x === slot || recorded(x.row))) onEvent?.("complete");
  };

  const flameTest = test === "flame";
  // How full the tube is: 2 cm³ of the sample, and what has been added to it.
  const added = [...tube].filter((a) => !["warm", "litmus", "limewater", "clean", "burn"].includes(a)).length;
  const depth = 44 + Math.min(4, added) * 14 + (tube.has("excess") ? 26 : 0);
  const surface = glass.bottom - depth;
  const tubePath = `M ${glass.x - glass.half} ${glass.top} L ${glass.x - glass.half} ${glass.bottom - glass.half} A ${glass.half} ${glass.half} 0 0 0 ${glass.x + glass.half} ${glass.bottom - glass.half} L ${glass.x + glass.half} ${glass.top}`;
  // Specks of a precipitate hanging in the liquid: fixed places, so the picture is the same every time.
  const specks = Array.from({ length: 26 }, (_, i) => ({ x: glass.x - glass.half + 3 + ((i * 37) % (glass.half * 2 - 6)), y: surface + 6 + ((i * 53) % Math.max(8, depth - 18)) }));
  const described = flameTest
    ? `A Bunsen burner with a non-luminous flame and a nichrome wire. ${seen.words}`
    : `A test tube of sample ${sample.name}, held against a dark card${seen.warmed ? " and warmed over a small flame" : ""}. ${seen.words}`;
  const stageNote = flameTest ? "the flame test" : stageNames[stage];
  const ppt = seen.precipitate ? liquid[seen.precipitate] : null;

  return (
    <View style={kit.bench}>
      <View style={kit.stage}>
        <Drawing w={W} h={H} label={described} maxWidth={360}>
          <Defs><ClipPath id={clip}><Path d={`${tubePath} Z`} /></ClipPath></Defs>
          <Rect x={0} y={H - 12} width={W} height={12} {...paint.top} />
          <SvgText x={12} y={24} {...paint.part} fontSize={15}>{`Sample ${sample.name}`}</SvgText>
          {flameTest ? (
            <G>
              {/* The Bunsen burner, its flame, and the wire held in the edge of it. */}
              <Rect x={136} y={200} width={18} height={76} rx={2} {...paint.metal} />
              <Rect x={118} y={270} width={54} height={10} rx={3} {...paint.metalDark} />
              <Rect x={133} y={236} width={24} height={8} rx={2} {...paint.metalDark} />
              <Path d="M 145 200 C 120 170 132 120 145 84 C 158 120 170 170 145 200 Z" {...testFlame[seen.flame]} />
              <Path d="M 145 200 C 136 186 139 168 145 154 C 151 168 154 186 145 200 Z" {...paint.flameCone} />
              <Line x1={40} y1={96} x2={138} y2={140} {...paint.wireRod} />
              <Circle cx={141} cy={141.5} r={4} {...paint.wireLoop} />
              <Rect x={22} y={88} width={28} height={12} rx={3} transform="rotate(24 36 94)" {...paint.wood} />
            </G>
          ) : (
            <G>
              {/* The dark card a white precipitate is seen against. */}
              <Rect x={glass.x - 40} y={glass.top - 10} width={80} height={glass.bottom - glass.top + 20} rx={6} {...paint.card} />
              <G clipPath={`url(#${clip})`}>
                <Rect x={glass.x - glass.half} y={surface} width={glass.half * 2} height={depth} {...liquid[seen.liquid]} />
                {seen.layers ? <Rect x={glass.x - glass.half} y={glass.bottom - 30} width={glass.half * 2} height={30} {...liquid["acid-layer"]} /> : null}
                {seen.ring ? <Rect x={glass.x - glass.half} y={glass.bottom - 34} width={glass.half * 2} height={7} {...liquid["brown-ring"]} /> : null}
                {ppt ? (
                  <G>
                    <Rect x={glass.x - glass.half} y={surface} width={glass.half * 2} height={depth} fill={ppt.fill} opacity={0.55} />
                    <Rect x={glass.x - glass.half} y={glass.bottom - 22} width={glass.half * 2} height={22} fill={ppt.fill} />
                    {specks.map((s, i) => <Circle key={i} cx={s.x} cy={s.y} r={1.4 + (i % 3) * 0.5} fill={ppt.fill} />)}
                  </G>
                ) : null}
                {seen.alloy ? [0, 1, 2, 3, 4].map((i) => <Circle key={i} cx={glass.x - 8 + i * 4} cy={glass.bottom - 4 - (i % 2) * 2} r={2} {...paint.metalDark} />) : null}
                {seen.gas ? [0, 1, 2, 3, 4, 5].map((i) => <Circle key={i} cx={glass.x - 8 + ((i * 7) % 17)} cy={surface + 10 + ((i * 23) % Math.max(10, depth - 20))} r={1.6 + (i % 2)} {...paint.bubble} />) : null}
              </G>
              <Path d={tubePath} {...paint.saltsGlass} />
              <Line x1={glass.x - glass.half - 3} x2={glass.x + glass.half + 3} y1={glass.top} y2={glass.top} {...paint.saltsGlass} />
              {seen.warmed ? (
                <G>
                  <Rect x={glass.x - 9} y={H - 34} width={18} height={22} rx={2} {...paint.metal} />
                  <Path d={`M ${glass.x} ${glass.bottom + 6} C ${glass.x - 7} ${glass.bottom + 16} ${glass.x - 5} ${H - 38} ${glass.x} ${H - 34} C ${glass.x + 5} ${H - 38} ${glass.x + 7} ${glass.bottom + 16} ${glass.x} ${glass.bottom + 6} Z`} {...paint.flame} />
                </G>
              ) : null}
              {seen.litmus ? (
                <G>
                  <Line x1={glass.x + 4} y1={glass.top - 34} x2={glass.x + 4} y2={glass.top - 6} {...paint.thread} />
                  <Rect x={glass.x - 2} y={glass.top - 30} width={12} height={22} rx={1} fill={litmus[seen.litmus]} />
                </G>
              ) : null}
              {seen.limewater ? (
                <G>
                  {/* A delivery tube to a second test tube of lime water. */}
                  <Path d={`M ${glass.x} ${glass.top - 4} L ${glass.x} ${glass.top - 22} L 226 ${glass.top - 22} L 226 ${glass.bottom - 30}`} {...paint.delivery} />
                  <Rect x={212} y={glass.bottom - 80} width={28} height={80} rx={4} {...liquid[`limewater-${seen.limewater}`]} />
                  <Path d={`M 212 ${glass.top + 40} L 212 ${glass.bottom - 12} A 14 14 0 0 0 240 ${glass.bottom - 12} L 240 ${glass.top + 40}`} {...paint.glass} />
                  <SvgText x={226} y={glass.bottom + 22} textAnchor="middle" {...paint.part} fontSize={13}>Lime water</SvgText>
                </G>
              ) : null}
            </G>
          )}
        </Drawing>
      </View>
      <Text style={st.seen} accessibilityLiveRegion="polite">{seen.words}</Text>

      <Choices label="Sample" value={sampleAt} pointed={pointed(focus, "sample")} onChange={(v) => fresh(() => setSampleAt(v))}
        options={samples.map((s, i) => ({ value: i, label: s.name }))} />
      <Choices label="Test" value={test} pointed={pointed(focus, "test")} onChange={(v) => fresh(() => setTest(v))}
        options={asked.map((t) => ({ value: t, label: tests[t].name, done: done(sampleAt, t) }))} />

      <Pointed on={pointed(focus, "reagents")}>
        <View style={{ gap: 8 }}>
          <Heading>{flameTest ? `Flame test on ${sample.name}` : `${tests[test].name} on ${sample.name}`}</Heading>
          {steps[test].map((s, i) => (
            <View key={s.action} style={st.step}>
              <Text style={st.stepN}>{i + 1}</Text>
              <StepKey label={s.label} done={tube.has(s.action)} onPress={() => act(s.action)} testID={`salts-${s.action}`} />
            </View>
          ))}
          <Button icon="reset" label={flameTest ? "Start the flame test again" : "Clean tube, fresh portion"} onPress={() => fresh(() => undefined)} style={{ alignSelf: "flex-start" }} />
        </View>
      </Pointed>

      <Pointed on={pointed(focus, "conclude")}>
        <View style={{ gap: 10 }}>
          <Text style={st.stage}>{`Stage reached: ${stageNote}`}</Text>
          <ChoiceSheet label="What do you observe?" value={observed} options={observations} onChange={setObserved} testID="salts-observed" />
          <ChoiceSheet label="What do you infer?" value={inferred} options={inferences} onChange={setInferred} testID="salts-inferred" />
          <Button kind="primary" label="Record it" disabled={!slot || tube.size === 0 || observed === "" || inferred === ""} onPress={record} testID="salts-record" />
          {!slot && tube.size > 0 ? <Text style={st.note}>{`The table has no row for ${sample.name}, ${stageNote}.`}</Text> : null}
        </View>
      </Pointed>
      {said ? <Text style={st.said} accessibilityLiveRegion="polite">{said}</Text> : null}
    </View>
  );
};

/** One step of a test, as a key whose words may run to two lines (the
 * app's Button keeps to one, and "Dip the wire in the sample and hold it in
 * the flame" does not fit a phone's width). Done, it stays ticked. */
function StepKey({ label, done, onPress, testID }: { label: string; done: boolean; onPress: () => void; testID?: string }) {
  const colors = useColors();
  const st = useSt();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} disabled={done} accessibilityRole="button" accessibilityState={{ disabled: done, checked: done }}
      accessibilityLabel={label} testID={testID}
      style={({ pressed }) => [st.key, done ? st.keyDone : null, pressed && { opacity: 0.85 }]}>
      {done ? <Icon name="check" size={18} color={colors.primary} /> : null}
      <Text style={[st.keyText, done && { color: colors.primary }]}>{label}</Text>
    </Pressable>
  );
}

const useSt = makeStyles((colors) => ({
  key: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12,
    backgroundColor: colors.primary, borderWidth: 1.5, borderColor: colors.primary },
  keyDone: { backgroundColor: colors.card, borderColor: colors.primaryLine },
  keyText: { flex: 1, color: colors.primaryFg, fontSize: 15, fontWeight: "700", lineHeight: 20 },
  seen: { color: colors.text, fontSize: 15, fontWeight: "600", lineHeight: 21 },
  stage: { color: colors.text, fontSize: 15, fontWeight: "700" },
  step: { flexDirection: "row", alignItems: "center", gap: 10 },
  stepN: { width: 20, textAlign: "center", color: colors.subtle, fontWeight: "800", fontSize: 14 },
  note: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
  said: { color: colors.okFg, fontSize: 15, fontWeight: "600", lineHeight: 21 },
}));
