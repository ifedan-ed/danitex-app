// Photosynthesis in pondweed on the phone (web/src/labs/PhotosynthesisBench
// .tsx, the same bench and rules: photosynthesis.ts): set the bench up (the
// room dark, the heat shield in place), move the lamp along the rule, wait
// for the shoot to settle, and count the bubbles for a minute on the tally
// counter, timed with your own stopwatch. The shoot is always working;
// counting is the skill, and so is waiting. On a phone the tally is a big
// button under the thumb, so the eye can stay on the cut end.
import { useId, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Circle, ClipPath, Defs, Ellipse, G, Line, Path, RadialGradient, Rect, Stop, Text as SvgText } from "react-native-svg";

import { Icon } from "@/components/Icon";
import { tap } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { Act, Control, Pick, Said, Seen, row } from "./BenchControls";
import { pointed } from "./guide";
import { Drawing, useKit } from "./kit";
import { paint } from "./paint";
import { advance, furthest, lampStep, moveLamp, nearest, newBench, resetWatch, seen, startWatch, stopWatch, stopwatch,
  type Bench, type PhotosynthesisLab } from "./photosynthesis";
import { Pointed } from "./Pointed";
import { ScaleLens } from "./ScaleLens";
import { Slide } from "./Slide";
import { Stopwatch } from "./Stopwatch";
import type { BenchProps } from "./types";
import { useBenchEvent } from "./useBenchEvent";
import { useTicker } from "./useTicker";

const W = 380;
const H = 270;
const tube = { x: 52, top: 64, bottom: 206, surface: 78, cut: 104 };
const rule = { y: 236, px: 5 };
const lampX = (cm: number) => tube.x + cm * rule.px;

export function PhotosynthesisBench({ practical, lab, table, onRecord, focus, onEvent, now = () => performance.now() }: BenchProps<PhotosynthesisLab> & {
  /** The wall clock, in milliseconds: the tests hand in their own. */
  now?: () => number;
}) {
  const kit = useKit();
  const colors = useColors();
  const st = useSt();
  // SVG ids must be plain names; React's ids carry colons.
  const id = `ps${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [bench, setBench] = useState<Bench>(() => newBench(lab, now()));
  const [at, setAt] = useState(0);
  const [said, setSaid] = useState("");
  // The shoot never stops working, so the bench always runs.
  const clock = useTicker(true, now, (wall) => setBench((b) => advance(lab, b, wall)));
  const act = (change: (b: Bench) => Bench) => { setBench((b) => change(advance(lab, b, clock.current()))); setSaid(""); };
  const rows = (lab.rows ?? []).map((r, i) => ({ row: i, cm: (practical.table?.rows?.[i]?.[lab.distance_column] ?? "").trim(), extra: Boolean(r.extra_hydrogencarbonate) }));
  const chosen = rows[at];
  // The guide is told when the lamp stands at one of the table's distances.
  const stands = rows.find((r) => Math.abs(Number(r.cm) - bench.cm) <= 0.2);
  useBenchEvent(onEvent, stands ? `lamp at ${stands.cm} cm` : null, "moved");
  const shown = stopwatch(bench);
  const running = bench.started !== null;
  const name = (r: (typeof rows)[number]) => `${r.cm} cm${r.extra ? ", extra" : ""}`;
  const recorded = (r: number) => (table[r]?.[lab.count_column] ?? "").trim();
  const record = () => {
    if (!chosen) return;
    onRecord(chosen.row, lab.count_column, String(bench.tally));
    setSaid(`Recorded ${bench.tally} bubbles in one minute for ${name(chosen)}.`);
    onEvent?.("record");
    if (rows.every((r) => r === chosen || recorded(r.row) !== "")) onEvent?.("complete");
  };

  const lx = lampX(bench.cm);
  const dark = !bench.roomLights;
  const described = `A boiling tube of water with a shoot of pondweed in it, cut end up, a lamp ${bench.cm} cm away on a metre rule` +
    `${bench.shield ? ", a beaker of water between them" : ""}. The room lights are ${bench.roomLights ? "on" : "off"} and the lamp is ${bench.lamp ? "on" : "off"}. ${seen(lab, bench)}`;
  const tubePath = `M ${tube.x - 12} ${tube.top} L ${tube.x - 12} ${tube.bottom - 12} A 12 12 0 0 0 ${tube.x + 12} ${tube.bottom - 12} L ${tube.x + 12} ${tube.top}`;
  return (
    <View style={kit.bench}>
      <Drawing w={W} h={H} label={described} testID="pondweed-stage">
        <Defs>
          <ClipPath id={`${id}tube`}><Path d={`${tubePath} Z`} /></ClipPath>
          <RadialGradient id={`${id}glow`}>
            <Stop offset="0%" stopColor="#fff4c2" stopOpacity={0.95} />
            <Stop offset="100%" stopColor="#fff4c2" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={W} height={H} fill="#ffffff" />
        {/* The room darkened: the counts are only the lamp's. */}
        {dark ? <Rect x={0} y={0} width={W} height={H} fill="#0e1116" opacity={0.4} /> : null}
        <Rect x={0} y={H - 22} width={W} height={22} {...paint("lab-top")} />
        {bench.lamp ? (
          <>
            <Path d={`M ${lx} ${tube.cut - 6} L ${tube.x + 14} ${tube.top + 6} L ${tube.x + 14} ${tube.bottom - 4} L ${lx} ${tube.cut + 22} Z`} {...paint("lab-beam")} />
            <Circle cx={lx} cy={tube.cut + 8} r={30} fill={`url(#${id}glow)`} />
          </>
        ) : null}
        {/* The rack, the boiling tube, its water, the shoot and its bubbles. */}
        <Rect x={tube.x - 22} y={tube.bottom - 34} width={44} height={12} rx={2} {...paint("lab-wood")} />
        <G clipPath={`url(#${id}tube)`}>
          <Rect x={tube.x - 12} y={tube.surface} width={24} height={tube.bottom - tube.surface} {...paint("lab-liquid is-water")} />
          {bench.extra ? [0, 1, 2, 3, 4, 5].map((i) => <Circle key={i} cx={tube.x - 7 + i * 2.8} cy={tube.bottom - 3 - (i % 2) * 2} r={1.3} {...paint("lab-grains")} />) : null}
        </G>
        <Path d={`M ${tube.x} ${tube.cut} L ${tube.x + 1} ${tube.bottom - 18}`} {...paint("lab-stem")} />
        {Array.from({ length: 9 }, (_, i) => {
          const y = tube.cut + 10 + i * 9.5;
          return (
            <G key={i}>
              <Ellipse cx={tube.x - 5} cy={y + 3} rx={5.5} ry={1.8} transform={`rotate(30 ${tube.x - 5} ${y + 3})`} {...paint("lab-leaf")} />
              <Ellipse cx={tube.x + 6} cy={y + 3} rx={5.5} ry={1.8} transform={`rotate(-30 ${tube.x + 6} ${y + 3})`} {...paint("lab-leaf")} />
            </G>
          );
        })}
        <Path d={`M ${tube.x - 4} ${tube.bottom - 22} q 4 -6 8 0 q -4 6 -8 0`} {...paint("lab-clip")} />
        {bench.recent.map((t) => {
          const y = tube.cut - 2 - (bench.time - t) * 12;
          return y > tube.surface ? <Circle key={t} cx={tube.x + 0.5} cy={y} r={2} {...paint("lab-bubble is-dark")} /> : null;
        })}
        <Path d={tubePath} {...paint("lab-glass")} />
        <Rect x={tube.x + 5} y={tube.top - 30} width={4} height={tube.bottom - tube.top + 6} rx={2} {...paint("lab-thermometer")} />
        <Circle cx={tube.x + 7} cy={tube.bottom - 22} r={3} {...paint("lab-thread-fill")} />
        {/* The heat shield: a beaker of water between the lamp and the tube. */}
        {bench.shield ? (
          <G>
            <Rect x={tube.x + 15} y={tube.bottom - 74} width={22} height={66} {...paint("lab-liquid is-water")} />
            <Path d={`M ${tube.x + 15} ${tube.bottom - 84} L ${tube.x + 15} ${tube.bottom - 8} L ${tube.x + 37} ${tube.bottom - 8} L ${tube.x + 37} ${tube.bottom - 84}`} {...paint("lab-glass")} />
          </G>
        ) : null}
        {/* The lamp on its stand, facing the tube. */}
        <Rect x={lx + 10} y={tube.cut + 20} width={4} height={H - 22 - tube.cut - 20} {...paint("lab-metal-dark")} />
        <Rect x={lx} y={H - 28} width={24} height={6} rx={2} {...paint("lab-metal-dark")} />
        <Path d={`M ${lx + 24} ${tube.cut - 2} L ${lx + 2} ${tube.cut - 16} L ${lx + 2} ${tube.cut + 32} L ${lx + 24} ${tube.cut + 18} Z`} {...paint("lab-shade")} />
        <Circle cx={lx} cy={tube.cut + 8} r={8} {...paint(bench.lamp ? "lab-bulb is-on" : "lab-bulb")} />
        <Line x1={lx} y1={rule.y - 6} x2={lx} y2={rule.y + 2} {...paint("lab-pointer")} />
        {/* The metre rule along the bench, its zero at the shoot. */}
        <Rect x={tube.x} y={rule.y} width={furthest * rule.px + 6} height={14} {...paint("lab-rule")} />
        {Array.from({ length: furthest + 1 }, (_, k) => (
          <G key={k}>
            <Line x1={tube.x + k * rule.px} x2={tube.x + k * rule.px} y1={rule.y} y2={rule.y + (k % 10 === 0 ? 8 : k % 5 === 0 ? 6 : 3)} {...paint("lab-rule-mark")} />
            {k % 10 === 0 ? <SvgText x={tube.x + k * rule.px} y={rule.y + 13} textAnchor="middle" {...paint("lab-rule-number is-tiny")}>{String(k)}</SvgText> : null}
          </G>
        ))}
      </Drawing>

      <ScaleLens name="The metre rule at the lamp" what="The lamp’s mark" unit="cm" testid="lamp-rule" value={bench.cm} division={0.1} span={4} />
      <Text style={kit.note}>The rule at the lamp, magnified. One small division is 1 mm.</Text>
      <View style={st.lenses}>
        <View style={{ flex: 1, gap: 6 }}>
          <Drawing w={120} h={150} label={`The cut end of the stem, close up. ${seen(lab, bench)}`} maxWidth={150}>
            <Rect x={0} y={0} width={120} height={150} {...paint("lab-liquid is-water")} />
            <Path d="M 52 150 L 52 112 L 68 108 L 68 150 Z" {...paint("lab-stem-cut")} />
            <Ellipse cx={60} cy={110} rx={9} ry={3} {...paint("lab-stem-end")} />
            {bench.recent.map((t) => {
              const y = 104 - (bench.time - t) * 40;
              return y > -10 ? <Circle key={t} cx={60 + Math.sin(t * 7) * 3} cy={y} r={6} {...paint("lab-bubble is-dark")} /> : null;
            })}
          </Drawing>
          <Text style={kit.note}>The cut end, close up.</Text>
        </View>
        <View style={{ width: 110, gap: 6 }}>
          <ScaleLens vertical rising thread name="The thermometer in the tube" what="The top of the thread" unit="°C" testid="water-thermometer"
            value={bench.temp} division={1} numbered={5} span={20} />
          <Text style={kit.note}>The water: 1 °C a division.</Text>
        </View>
      </View>
      <Seen testID="shoot-seen" text={seen(lab, bench)} />

      <Pointed on={pointed(focus, "setup")}>
        <Control label="Setting up">
          <View style={row}>
            <Act icon="bulb" label={bench.roomLights ? "Switch off the room lights" : "Switch on the room lights"}
              onPress={() => { act((b) => ({ ...b, roomLights: !b.roomLights })); if (bench.roomLights) onEvent?.("dark"); }} />
            <Act icon="shield" label={bench.shield ? "Take the heat shield away" : "Put the heat shield in place"}
              onPress={() => { act((b) => ({ ...b, shield: !b.shield })); if (!bench.shield) onEvent?.("shield"); }} />
            <Act kind={bench.lamp ? "outline" : "primary"} icon="bulb" label={bench.lamp ? "Switch off the lamp" : "Switch on the lamp"}
              onPress={() => { act((b) => ({ ...b, lamp: !b.lamp })); if (!bench.lamp) onEvent?.("lamp"); }} testID="pondweed-lamp" />
            <Act icon="plus" disabled={bench.extra} label={bench.extra ? "Extra sodium hydrogencarbonate added" : "Add a spatula of sodium hydrogencarbonate"}
              onPress={() => { act((b) => ({ ...b, extra: true })); onEvent?.("extra"); }} />
          </View>
        </Control>
      </Pointed>

      <Slide id={`${id}lamp`} pointed={pointed(focus, "lamp")} label="Lamp" value={Math.round((bench.cm - nearest) / lampStep)} max={(furthest - nearest) / lampStep} leap={10}
        onChange={(k) => act((b) => moveLamp(b, nearest + k * lampStep))} less="Lamp: a little nearer" more="Lamp: a little further"
        says={`${bench.cm >= 35 ? "far from" : bench.cm >= 20 ? "part of the way to" : "close to"} the tube`}
        note="Read the distance off the magnified rule: it is measured from the shoot to the lamp." />

      <Stopwatch shown={shown} running={running} speed={bench.speed} speeds={[1, 4, 16]}
        onStart={() => { act(startWatch); onEvent?.("started"); }} onStop={() => { act(stopWatch); if (shown >= 55) onEvent?.("minute"); }} onReset={() => act(resetWatch)}
        onSpeed={(speed) => act((b) => ({ ...b, speed }))} pointed={pointed(focus, "watch")}
        note="Faster, the shoot and the stopwatch run faster together. Wait fast if you like; count at a speed you can keep up with." />

      <Pointed on={pointed(focus, "tally")}>
        <View style={st.tally}>
          <Text style={kit.label}>Tally counter</Text>
          <Text style={st.tallyFace} accessibilityLabel={`Tally counter: ${bench.tally}`} testID="tally">{String(bench.tally).padStart(4, "0")}</Text>
          <View style={row}>
            {/* A big target: the learner taps it without looking away from the bubbles. */}
            <Pressable onPress={() => { tap(); setBench((b) => ({ ...b, tally: b.tally + 1 })); }} style={({ pressed }) => [st.count, pressed && { opacity: 0.85 }]}
              accessibilityRole="button" accessibilityLabel="Count a bubble" testID="tally-count">
              <Icon name="plus" size={22} color={colors.primaryFg} />
              <Text style={st.countText}>Count a bubble</Text>
            </Pressable>
            <Act kind="ghost" icon="reset" disabled={bench.tally === 0} label="Reset the counter" onPress={() => setBench((b) => ({ ...b, tally: 0 }))} />
          </View>
        </View>
      </Pointed>

      <Pointed on={pointed(focus, "record")}>
        <Control label="Row of the table">
          <Pick label="Row of the table" value={String(at)} onChange={(v) => { setAt(Number(v)); setSaid(""); }}
            options={rows.map((r, i) => ({ value: String(i), label: name(r), done: recorded(r.row) !== "" }))} />
          <Act kind="primary" disabled={running || !chosen} label={chosen ? `Record ${bench.tally} bubbles for ${name(chosen)}` : "Record"} onPress={record} />
          <Said text={said} />
        </Control>
      </Pointed>
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  lenses: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  tally: { gap: 10, padding: 14, borderRadius: 14, backgroundColor: colors.well },
  // The counter's own green-on-black display, the same in both schemes.
  tallyFace: { alignSelf: "flex-start", fontFamily: "monospace", fontSize: 30, fontWeight: "700", letterSpacing: 3, color: "#7dffb0", backgroundColor: "#10261b",
    paddingHorizontal: 12, paddingVertical: 4, borderRadius: 10, overflow: "hidden" },
  count: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 56, paddingHorizontal: 20, borderRadius: 14, backgroundColor: colors.primary },
  countText: { color: colors.primaryFg, fontSize: 17, fontWeight: "800" },
}));
