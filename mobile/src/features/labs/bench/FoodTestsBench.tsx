// The food tests, worked by hand (web/src/labs/FoodTestsBench.tsx): a
// fresh portion of a sample in a clean test tube, the reagents added in the
// order the learner chooses, heated if they heat it. The tube shows what
// such a mixture really looks like (foodTests.ts); the learner says what
// they observe and what it means, and both are recorded. A step left out
// gives the result it gives on the bench.
//
// On the phone the website's two drop-down lists become chips to tap: the
// choices are short and few, and a tap is quicker than a picker sheet.
import { useId, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { ClipPath, Defs, G, Path, Rect, Text as SvgText } from "react-native-svg";

import { Button, Chip, Segmented } from "@/components/ui";
import { bathMinutes, bathSeconds, cleanTube, inferences, look, observations, slotsOf, testOrder, tests, type Test, type Tube } from "./foodTests";
import { pointed } from "./guide";
import { Act, Drawing, ink, Label, liquid, Said, useKit } from "./kit";
import { Pointed } from "./Pointed";
import type { Bench } from "./types";
import { useBenchEvent } from "./useBenchEvent";
import { useTicker } from "./useTicker";

const W = 300;
const H = 300;
const glass = { x: 150, half: 17, top: 36, bottom: 226 };

export const FoodTestsBench: Bench<"food_tests"> = ({ lab, table, onRecord, focus, onEvent }) => {
  const kit = useKit();
  // An SVG id may not hold React's colons on the web build.
  const clip = `tube${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const slots = useMemo(() => slotsOf(lab), [lab]);
  const [sampleAt, setSampleAt] = useState(0);
  const [test, setTest] = useState<Test>(() => slots[0]?.test ?? "iodine");
  const [tube, setTube] = useState<Tube>(cleanTube);
  // When the tube went into the water bath (wall clock), while it is in it.
  const [heating, setHeating] = useState<number | null>(null);
  const [observed, setObserved] = useState("");
  const [inferred, setInferred] = useState("");
  const [said, setSaid] = useState("");
  useTicker(heating !== null, () => performance.now(), (wall) => {
    if (heating === null) return;
    const heated = Math.min(1, (wall - heating) / (bathSeconds * 1000));
    setTube((t) => ({ ...t, heated }));
    if (heated >= 1) setHeating(null);
  });

  const samples = lab.samples ?? [];
  const sample = samples[sampleAt];
  // The guide is told what the tube shows once a test has been carried
  // through: the test's own positive result, or that nothing has changed.
  const shows = sample ? look(sample, test, tube) : null;
  const through = test === "benedict" ? tube.first && tube.heated >= 1 : test === "biuret" ? tube.first && tube.second : tube.first;
  const positive = shows !== null && (shows.hue === "blue-black" || shows.hue === "violet" || shows.precipitate || shows.layer);
  useBenchEvent(onEvent, tube.heated >= 1 ? "heated" : null);
  useBenchEvent(onEvent, shows === null || !through ? null : positive ? `positive_${test}` : "negative");
  if (!sample || !shows) return null;
  const slot = slots.find((s) => s.sample === sampleAt && s.test === test);
  const seen = shows;
  const fresh = (change: () => void) => {
    change();
    setTube(cleanTube());
    setHeating(null);
    setObserved("");
    setInferred("");
    setSaid("");
  };
  const done = (s: number, t: Test) => {
    const at = slots.find((x) => x.sample === s && x.test === t);
    return at !== undefined && (table[at.row]?.[lab.observation_column] ?? "").trim() !== "";
  };
  const add = (which: "first" | "second") => { setTube((t) => ({ ...t, [which]: true })); onEvent?.("reagent"); };
  const record = () => {
    if (!slot) return;
    onRecord(slot.row, lab.observation_column, observed);
    onRecord(slot.row, lab.inference_column, inferred);
    setSaid(`Recorded for ${sample.name}, ${tests[test].phrase}: ${observed}; ${inferred}.`);
    onEvent?.("record");
    if (slots.every((x) => x === slot || (table[x.row]?.[lab.observation_column] ?? "").trim() !== "")) onEvent?.("complete");
  };

  // How full the tube is: 2 cm³ of sample, and the reagent on top of it.
  const big = test !== "iodine";
  const depth = 46 + (tube.first ? (big ? 44 : 3) : 0) + (tube.second ? 4 : 0);
  const surface = glass.bottom - depth;
  const inBath = heating !== null;
  const minutes = Math.floor(tube.heated * bathMinutes * 60);
  const described = `A test tube of sample ${sample.name}${inBath ? " standing in a beaker of boiling water over a Bunsen flame" : " in a rack"}. ${seen.words}`;
  const tubePath = `M ${glass.x - glass.half} ${glass.top} L ${glass.x - glass.half} ${glass.bottom - glass.half} A ${glass.half} ${glass.half} 0 0 0 ${glass.x + glass.half} ${glass.bottom - glass.half} L ${glass.x + glass.half} ${glass.top}`;
  const glassLine = { fill: "none", stroke: ink.muted, strokeWidth: 1.6, strokeLinejoin: "round", strokeLinecap: "round" } as const;
  const water = liquid("water");
  const hue = liquid(seen.hue);

  return (
    <View style={kit.bench}>
      <Drawing w={W} h={H} label={described} maxWidth={340}>
        <Rect x={0} y={0} width={W} height={H} fill={ink.surface} />
        <Rect x={0} y={H - 12} width={W} height={12} fill={ink.top} />
        <Defs>
          <ClipPath id={clip}><Path d={`${tubePath} Z`} /></ClipPath>
        </Defs>
        {inBath ? (
          <G>
            {/* The water bath: a beaker of boiling water on a tripod and gauze over a Bunsen flame. */}
            <Rect x={92} y={150} width={116} height={82} fill={water.fill} opacity={water.opacity} />
            <Path d="M 88 120 L 92 126 L 92 232 L 208 232 L 208 126 L 212 120" {...glassLine} />
            <Rect x={76} y={232} width={148} height={4} fill={ink.metalDark} />
            <Path d="M 84 236 L 74 288 M 216 236 L 226 288" stroke={ink.subtle} strokeWidth={3} strokeLinecap="round" />
            <Rect x={140} y={268} width={20} height={20} rx={2} fill={ink.metal} />
            <Path d="M 150 240 C 141 252 144 262 150 268 C 156 262 159 252 150 240 Z" fill="#3b82f6" opacity={0.85} />
          </G>
        ) : (
          <G>
            {/* The test-tube rack. */}
            <Rect x={70} y={120} width={160} height={10} rx={3} fill={ink.gold} opacity={0.8} />
            <Rect x={70} y={236} width={160} height={12} rx={3} fill={ink.gold} opacity={0.8} />
            <Rect x={76} y={130} width={8} height={106} fill={ink.gold} opacity={0.8} />
            <Rect x={216} y={130} width={8} height={106} fill={ink.gold} opacity={0.8} />
          </G>
        )}
        <G clipPath={`url(#${clip})`} testID="tube">
          <Rect x={glass.x - glass.half} y={surface} width={glass.half * 2} height={depth} fill={hue.fill} opacity={hue.opacity} />
          {seen.layer ? <Rect x={glass.x - glass.half} y={surface} width={glass.half * 2} height={sample.look === "oil" ? 46 : 14} fill={liquid("sudan").fill} testID="layer" /> : null}
          {seen.precipitate ? <Rect x={glass.x - glass.half} y={glass.bottom - 20} width={glass.half * 2} height={20} fill={liquid("precipitate").fill} /> : null}
        </G>
        <Path d={tubePath} {...glassLine} />
        <Path d={`M ${glass.x - glass.half - 3} ${glass.top} L ${glass.x + glass.half + 3} ${glass.top}`} {...glassLine} />
        <SvgText x={12} y={24} fontSize={13} fontWeight="600" fill={ink.muted}>{`Sample ${sample.name}`}</SvgText>
        {inBath || tube.heated > 0 ? (
          <SvgText x={W - 12} y={24} textAnchor="end" fontSize={13} fontWeight="600" fill={ink.muted}>
            {`${Math.floor(minutes / 60)} min ${String(minutes % 60).padStart(2, "0")} s in the bath`}
          </SvgText>
        ) : null}
      </Drawing>

      <Pointed on={pointed(focus, "sample")}>
        <View style={{ gap: 8 }}>
          <Label>Sample</Label>
          <Segmented value={String(sampleAt)} onChange={(v) => fresh(() => setSampleAt(Number(v)))}
            options={samples.map((s, i) => [String(i), s.name] as [string, string])} />
        </View>
      </Pointed>
      <Pointed on={pointed(focus, "test")}>
        <View style={{ gap: 8 }}>
          <Label>Test</Label>
          <View style={kit.row}>
            {testOrder.map((t) => (
              <Chip key={t} label={`${tests[t].name.replace(" test", "")}${done(sampleAt, t) ? " ✓" : ""}`} on={t === test}
                onPress={() => { if (t !== test) fresh(() => setTest(t)); }} testID={`food-test-${t}`} />
            ))}
          </View>
        </View>
      </Pointed>

      <Pointed on={pointed(focus, "reagents")}>
        <View style={{ gap: 8 }}>
          <Label>{`${tests[test].name} on sample ${sample.name}`}</Label>
          {test === "iodine" ? <Button kind="primary" disabled={tube.first} onPress={() => add("first")} label="Add 2 drops of iodine solution" testID="food-add" /> : null}
          {test === "benedict" ? (
            <>
              <Button kind="primary" disabled={tube.first} onPress={() => add("first")} label="Add 2 cm³ of Benedict’s solution" testID="food-add" />
              <Button kind="outline" disabled={inBath || tube.heated >= 1} onPress={() => setHeating(performance.now())} label="Heat in the boiling water bath" testID="food-heat" />
            </>
          ) : null}
          {test === "biuret" ? (
            <>
              <Button kind="primary" disabled={tube.first} onPress={() => add("first")} label="Add 2 cm³ of sodium hydroxide solution" testID="food-add" />
              <Act kind="outline" disabled={tube.second} onPress={() => add("second")} label="Add 3 drops of copper(II) tetraoxosulphate(VI) solution" testID="food-add2" />
            </>
          ) : null}
          {test === "sudan" ? <Act kind="primary" disabled={tube.first} onPress={() => add("first")} label="Add 2 cm³ of water and 3 drops of Sudan III, and shake" testID="food-add" /> : null}
          <Button icon="reset" onPress={() => fresh(() => undefined)} label="Clean test tube, fresh portion" />
          <Text style={[kit.said, { fontWeight: "600" }]} testID="tube-seen">{seen.words}</Text>
        </View>
      </Pointed>

      <Pointed on={pointed(focus, "conclude")}>
        <View style={{ gap: 8 }}>
          <Label>What do you observe?</Label>
          <View style={kit.row}>
            {observations.map((o) => <Chip key={o} label={o} on={observed === o} onPress={() => setObserved(observed === o ? "" : o)} />)}
          </View>
          <Label>What do you infer?</Label>
          <View style={kit.row}>
            {inferences.map((o) => <Chip key={o} label={o} on={inferred === o} onPress={() => setInferred(inferred === o ? "" : o)} />)}
          </View>
          <Act kind="primary" disabled={!slot || observed === "" || inferred === "" || inBath} onPress={record}
            label={`Record for ${sample.name}, ${tests[test].phrase}`} testID="food-record" />
        </View>
      </Pointed>
      <Said text={said} />
    </View>
  );
};
