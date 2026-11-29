// Hooke's law on the phone (the website's web/src/labs/HookeBench.tsx,
// drawn with react-native-svg): add the slotted masses one at a time, wait
// for the spring to stop bobbing, bring the eye level with the pointer (it
// then hides its image in the mirror) and read it against the rule. The
// rule is read in the magnified view beside the stand and its value is
// never said. A spring loaded past its elastic limit stays stretched, as a
// real one does. The rules are hooke.ts, the server's own sums.
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { Button } from "@/components/ui";
import { makeStyles } from "@/lib/theme";
import { paint } from "./apparatus";
import { Heading, ReadingEntry } from "./entry";
import { pointed } from "./guide";
import { bob, capacity, eyeStepCm, loadsOf, pointerAt, rowFor, ruleCm, seen, settleSeconds } from "./hooke";
import { BenchNote, Drawing, useKit } from "./kit";
import { Pointed } from "./Pointed";
import { readNumber } from "./read";
import { ScaleLens } from "./ScaleLens";
import { Slide } from "./Slide";
import type { BenchProps, Lab } from "./types";
import { useBenchEvent } from "./useBenchEvent";
import { useTicker } from "./useTicker";

// The drawing's measurements: the rule runs down the right of the stand.
const W = 300;
const H = 360;
const rule = { x: 214, top: 44, px: 5.6 };
const spring = { x: 128, top: 44 };

export const HookeBench = ({ practical, lab, table, onRecord, focus, onEvent, now = () => performance.now() }: BenchProps<NonNullable<Lab["hooke"]>> & {
  /** The wall clock, in milliseconds: the tests hand in their own, so the
   * spring's bob moves only when they move time (as the newer benches). */
  now?: () => number;
}) => {
  const kit = useKit();
  const st = useSt();
  const loads = useMemo(() => loadsOf(practical, lab), [practical, lab]);
  const most = capacity(lab, loads);
  const [grams, setGrams] = useState(0);
  // The heaviest load this spring has carried.
  const [carried, setCarried] = useState(0);
  // The last change of load: when (wall clock) and how far the rest position moved.
  const [moved, setMoved] = useState<{ at: number; by: number } | null>(null);
  const [wall, setWall] = useState(0);
  // The eye starts well above the pointer, as a learner standing at the bench does.
  const [eye, setEye] = useState(() => Math.max(0, Math.round(lab.zero_cm - 8)));
  const [typed, setTyped] = useState("");
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");

  const elapsed = moved ? (wall - moved.at) / 1000 : settleSeconds;
  const bobbing = moved !== null && elapsed < settleSeconds;
  const clock = useTicker(bobbing, now, setWall);
  const rest = pointerAt(lab, grams, carried);
  const pointer = rest + (moved && bobbing ? bob(moved.by, elapsed) : 0);
  const view = seen(pointer, eye);
  const slot = rowFor(loads, grams, carried);
  // Level when the pointer hides its image; told each time it comes level at rest.
  const level = Math.abs(view.pointer - view.image) <= 0.02;
  useBenchEvent(onEvent, level && !bobbing ? `level at ${grams} g` : null, "level");

  const load = (to: number, heaviest = Math.max(carried, to)) => {
    const next = pointerAt(lab, to, heaviest);
    const t = clock.current();
    setMoved({ at: t, by: next - pointer });
    setWall(t);
    setGrams(to);
    setCarried(heaviest);
    setSaid("");
    setProblem("");
    const limitG = (lab.limit_n / lab.g) * 1000;
    if (to > grams) onEvent?.("load");
    if (to > limitG && grams <= limitG) onEvent?.("beyond_limit");
    if (to === 0 && grams > 0) {
      onEvent?.("unloaded");
      if (heaviest > limitG) onEvent?.("permanent");
    }
  };
  const look = (to: number) => setEye(Math.min(ruleCm, Math.max(0, Math.round(to / eyeStepCm) * eyeStepCm)));
  const record = () => {
    const v = readNumber(typed);
    if (v === null || v < 0) {
      setProblem("Type the pointer reading as a number of centimetres, for example 14.3.");
      return;
    }
    if (!slot) return;
    onRecord(slot.row, lab.reading_column, typed.trim());
    setSaid(`Recorded ${typed.trim()} cm for ${grams} g${slot.after ? ", with the masses taken off again" : ""}.`);
    onEvent?.("record");
    if (loads.every((l) => l === slot || (table[l.row]?.[lab.reading_column] ?? "").trim() !== "")) onEvent?.("complete");
    setProblem("");
    setTyped("");
  };

  const py = rule.top + pointer * rule.px;
  const ey = rule.top + eye * rule.px;
  // The spring: a zigzag from the clamp down to just above the pointer.
  const coils = 14;
  const bottom = py - 14;
  const zig = Array.from({ length: coils * 2 + 1 }, (_, i) => {
    const y = spring.top + 10 + ((bottom - spring.top - 10) * i) / (coils * 2);
    return `${i === 0 ? "M" : "L"} ${spring.x + (i === 0 || i === coils * 2 ? 0 : i % 2 === 0 ? -11 : 11)} ${y}`;
  }).join(" ");
  const slotted = grams / lab.step_g;
  const described = `A spiral spring hanging from a clamp beside a half-metre rule, with a pointer at its lower end and ${grams} g on its hanger. ` +
    (bobbing ? "The spring is bobbing up and down." : "The spring is at rest.");

  return (
    <View style={kit.bench}>
      {/* The stand and the magnified rule side by side: the reading is taken
          in the lens while the eye is moved, so both stay in sight. */}
      <View style={st.stageRow}>
        <View style={[kit.stage, { flex: 1.65 }]}>
          <Drawing w={W} h={H} label={described}>
            <Rect x={0} y={H - 12} width={W} height={12} {...paint.top} />
            <Rect x={22} y={H - 24} width={120} height={12} rx={3} {...paint.metal} />
            <Rect x={44} y={20} width={7} height={H - 44} rx={2} {...paint.metal} />
            <Rect x={38} y={30} width={19} height={16} rx={3} {...paint.metalDark} />
            <Rect x={51} y={35} width={spring.x - 51 + 14} height={6} rx={2} {...paint.metal} />
            {/* The half-metre rule with its strip of mirror, clamped upright. */}
            <Rect x={rule.x} y={rule.top} width={24} height={ruleCm * rule.px} {...paint.rule} />
            <Rect x={rule.x + 24} y={rule.top} width={7} height={ruleCm * rule.px} {...paint.mirror} />
            {Array.from({ length: ruleCm + 1 }, (_, i) => (
              <G key={i}>
                <Line x1={rule.x} x2={rule.x + (i % 10 === 0 ? 14 : i % 5 === 0 ? 10 : 5)} y1={rule.top + i * rule.px} y2={rule.top + i * rule.px} {...paint.ruleMark} />
                {i % 10 === 0 ? <SvgText x={rule.x + 36} y={rule.top + i * rule.px + 3.5} {...paint.ruleNumber} fontSize={12}>{i}</SvgText> : null}
              </G>
            ))}
            <SvgText x={rule.x + 12} y={rule.top - 8} textAnchor="middle" {...paint.ruleNumber} fontSize={12}>cm</SvgText>
            {/* The spring, its pointer, the hanger and the slotted masses on it. */}
            <Path d={zig} {...paint.spring} />
            <Line x1={spring.x} x2={spring.x} y1={spring.top} y2={spring.top + 10} {...paint.spring} />
            <Line x1={spring.x} x2={spring.x} y1={bottom} y2={py + 26} {...paint.thread} />
            <Line x1={spring.x} x2={rule.x + 4} y1={py} y2={py} {...paint.pointer} />
            <Rect x={spring.x - 16} y={py + 26 + slotted * 7} width={32} height={4} rx={1} {...paint.metalDark} />
            <Line x1={spring.x} x2={spring.x} y1={py + 26} y2={py + 26 + slotted * 7} {...paint.thread} />
            {Array.from({ length: slotted }, (_, i) => (
              <Rect key={i} x={spring.x - 14} y={py + 26 + i * 7} width={28} height={6} rx={1.5} {...paint.mass} />
            ))}
            {/* Where the eye is: the line of sight to the rule. */}
            <Line x1={rule.x + 31} x2={W - 26} y1={ey} y2={ey} {...paint.rest} />
            <Path d={`M ${W - 26} ${ey} q 9 -8 18 0 q -9 8 -18 0 Z`} {...paint.eye} />
            <Circle cx={W - 17} cy={ey} r={2.6} {...paint.eyePupil} />
          </Drawing>
        </View>
        <View style={[kit.stage, { flex: 1 }]}>
          <ScaleLens vertical name="The rule at the pointer" what="The pointer" unit="cm" testid="rule-lens"
            value={view.pointer} centre={pointer} ghost={view.image} division={0.1} span={3} />
        </View>
      </View>
      <BenchNote text="The rule at the pointer, magnified. One small division is 0.1 cm. The grey line in the mirror strip is the pointer’s image." />

      <Pointed on={pointed(focus, "masses")}>
        <View style={st.group}>
          <Heading>{`On the hanger: ${grams} g`}</Heading>
          <View style={kit.row}>
            <Button kind="primary" icon="plus" label={`Add ${lab.step_g} g`} disabled={grams >= most} onPress={() => load(grams + lab.step_g)} testID="hooke-add" />
            <Button kind="outline" label={`Take ${lab.step_g} g off`} disabled={grams <= 0} onPress={() => load(grams - lab.step_g)} />
          </View>
          <Button label="Take all the masses off" disabled={grams <= 0} onPress={() => load(0)} style={{ alignSelf: "flex-start" }} />
          <Text style={st.seen}>{bobbing ? "The spring is still bobbing. Wait for it to come to rest." : "The spring is at rest."}</Text>
        </View>
      </Pointed>

      <Slide id="lab-eye" pointed={pointed(focus, "eye")} label="Your eye" value={Math.round(eye / eyeStepCm)} max={ruleCm / eyeStepCm}
        onChange={(step) => look(step * eyeStepCm)}
        less="Eye: a little higher" more="Eye: a little lower" lessIcon="up" moreIcon="down"
        says={view.pointer > view.image + 0.02 ? "above the pointer" : view.pointer < view.image - 0.02 ? "below the pointer" : "level with the pointer"}
        note="Slide right to lower your eye. It is level with the pointer when the pointer hides its image in the mirror." />

      <ReadingEntry label={`Pointer reading for ${grams} g`} value={typed} onChange={(v) => { setTyped(v); setProblem(""); }} unit="cm"
        onRecord={record} problem={problem} disabled={!slot} pointed={pointed(focus, "reading")} testID="hooke-reading"
        note={!slot ? `The table has no row for ${grams} g.` : undefined} />

      <Button icon="reset" label="Fit a new spring" style={{ alignSelf: "flex-start" }}
        onPress={() => { load(0, 0); setSaid("A new spring of the same kind is on the clamp."); }} />
      {said ? <Text style={st.said} accessibilityLiveRegion="polite">{said}</Text> : null}
    </View>
  );
};

const useSt = makeStyles((colors) => ({
  stageRow: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  group: { gap: 8 },
  seen: { color: colors.text, fontSize: 15, fontWeight: "600" },
  said: { color: colors.okFg, fontSize: 15, fontWeight: "600", lineHeight: 21 },
}));
