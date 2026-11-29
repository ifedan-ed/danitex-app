// Paper chromatography on the phone (web/src/labs/ChromatographyBench.tsx,
// the same bench and rules: chromatography.ts): draw the base line, spot
// the samples, pour the solvent, stand the paper in the tank and take it
// out when the front is near the top; mark the front before it dries, then
// lay the rule along the paper and read each distance from the base line.
// The bench never says a distance: the rule is drawn and the learner reads
// it.
//
// With a guide, it points out the part the step in hand is about (focus:
// line, spots, tank, watch, front, rule) and says what happens (onEvent):
// what the learner does (line, felt, spot, blot, uncovered, stand, out,
// mark, dry, front, record, complete) and what the tank then shows
// (drowned, ink, separating, near_top, top, lost), the names guide.ts and
// the bank's labEvents list.
import { useId, useState } from "react";
import { Text, View } from "react-native";
import { Defs, Ellipse, FeGaussianBlur, Filter, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { makeStyles } from "@/lib/theme";
import { Act, Control, Pick, Reading, Said, Seen, row } from "./BenchControls";
import { advance, clockText, cover, depthsFor, drawLine, dry, dyesOf, fresh, frontNow, lanesOf, markFront, newBench, overTop, pour, seen,
  speeds, spot, spoiled, spotOfRow, spotsOf, stand, takeOut, type Bench, type ChromatographyLab, type Spot } from "./chromatography";
import { pointed } from "./guide";
import { Drawing, useKit } from "./kit";
import { paint } from "./paint";
import { Pointed } from "./Pointed";
import { readNumber } from "./read";
import { among, ticksBetween } from "./scale";
import type { BenchProps } from "./types";
import { useBenchEvent } from "./useBenchEvent";
import { useTicker } from "./useTicker";

// The tank and the sheet, in the drawing's units.
const W = 300;
const H = 340;
const tank = { left: 34, right: 266, top: 58, bottom: 326 };
const sheet = { left: 62, right: 238, bottom: 322, top: 74 };
// The magnified rule.
const lens = { w: 150, h: 300, span: 3 };

export function ChromatographyBench({ practical, lab, table, onRecord, focus, onEvent, now = () => performance.now() }: BenchProps<ChromatographyLab> & {
  /** The wall clock, in milliseconds: the tests hand in their own. */
  now?: () => number;
}) {
  const kit = useKit();
  const st = useSt();
  // SVG ids must be plain names; React's ids carry colons.
  const id = `ch${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [bench, setBench] = useState<Bench>(() => newBench(now()));
  const [target, setTarget] = useState("front");
  const [typed, setTyped] = useState("");
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");
  const running = bench.standing && !bench.out && !overTop(lab, bench);
  const clock = useTicker(running, now, (wall) => setBench((b) => advance(b, wall)));
  const act = (change: (b: Bench) => Bench) => setBench((b) => change(advance(b, clock.current())));

  const lanes = lanesOf(lab);
  const dyes = dyesOf(lab);
  const given = practical.table?.rows ?? [];
  const rows = Math.max(table.length, given.length);
  const why = spoiled(lab, bench);
  const front = frontNow(lab, bench);
  const measurable = bench.out && why !== "drowned" && why !== "ink" && why !== "top";
  const frontSeen = bench.out && (bench.marked || !bench.dry);
  // What the tank shows, said once each time it comes about (a fresh sheet
  // can show it again), as seen() words it.
  const inTank = bench.standing && !bench.out;
  useBenchEvent(onEvent, why === "drowned" || why === "ink" || why === "top" || why === "lost" ? why : null);
  useBenchEvent(onEvent, inTank && !why && front > 0 ? "separating" : null);
  useBenchEvent(onEvent, inTank && !why && lab.paper_cm - lab.base_line_cm - front < 1.5 ? "near_top" : null);
  const nameOf = (r: number) => (given[r] ?? []).find((c, i) => c.trim() !== "" && i !== lab.distance_column && i !== lab.solvent_column && i !== lab.rf_column)
    ?? `Row ${r + 1}`;
  const recorded = (r: number, col: number) => (table[r]?.[col] ?? "").trim();

  // The drawing's scale: the whole sheet fits the tank.
  const per = (sheet.bottom - sheet.top) / lab.paper_cm;
  const yOf = (cmFromBottom: number) => sheet.bottom - cmFromBottom * per;
  const base = yOf(lab.base_line_cm);
  const laneX = (i: number) => sheet.left + ((i + 0.5) * (sheet.right - sheet.left)) / Math.max(1, lanes.length);
  const wetTop = bench.standing ? yOf(Math.min(lab.paper_cm, front + lab.base_line_cm)) : sheet.bottom;

  const record = () => {
    const v = readNumber(typed);
    if (v === null || v < 0 || v > lab.paper_cm) {
      setProblem(`Type the distance from the base line as a number of centimetres, from 0 to ${lab.paper_cm}.`);
      return;
    }
    let spotsDone: boolean;
    if (target === "front") {
      for (let r = 0; r < rows; r += 1) onRecord(r, lab.solvent_column, typed.trim());
      setSaid(`Recorded ${typed.trim()} cm as the distance moved by the solvent, in every row.`);
      onEvent?.("front");
      spotsDone = Array.from({ length: rows }, (_, r) => r).every((r) => recorded(r, lab.distance_column) !== "");
    } else {
      const r0 = Number(target);
      onRecord(r0, lab.distance_column, typed.trim());
      setSaid(`Recorded ${typed.trim()} cm for ${nameOf(r0)}.`);
      onEvent?.("record");
      spotsDone = Array.from({ length: rows }, (_, r) => r).every((r) => r === r0 || recorded(r, lab.distance_column) !== "");
    }
    // Every spot's distance in, and the solvent's: the readings are done.
    const frontDone = target === "front" || recorded(0, lab.solvent_column) !== "";
    if (spotsDone && frontDone) onEvent?.("complete");
    setProblem("");
    setTyped("");
  };

  // What the rule is laid against.
  const chosen: Spot | null = target === "front" ? null : spotOfRow(lab, bench, Number(target));
  const centre = target === "front" ? Math.max(0, bench.front) : (chosen?.centre ?? 0);
  const described = `A sheet of chromatography paper${bench.standing && !bench.out ? ` standing in a ${bench.covered ? "covered" : "open"} tank of ${lab.solvent}, ${bench.depth} cm deep` : ""}. ${seen(lab, bench)}`;

  const tankDrawing = (
    <Drawing w={W} h={H} label={described} testID="tank" maxWidth={measurable ? undefined : 360}>
      <Defs>
        <Filter id={`${id}soft`} x="-50%" y="-50%" width="200%" height="200%"><FeGaussianBlur stdDeviation={0.9} /></Filter>
      </Defs>
      <Rect x={0} y={0} width={W} height={H} fill="#ffffff" />
      {bench.standing && !bench.out ? (
        <>
          <Path d={`M ${tank.left} ${tank.top} L ${tank.left} ${tank.bottom} L ${tank.right} ${tank.bottom} L ${tank.right} ${tank.top}`} {...paint("lab-glass")} />
          <Rect x={tank.left + 1} y={yOf(bench.depth)} width={tank.right - tank.left - 2} height={tank.bottom - yOf(bench.depth)}
            {...paint(`lab-liquid ${why === "drowned" ? "is-orange" : "is-water"}`)} opacity={0.35} />
          {bench.covered ? <Rect x={tank.left - 8} y={tank.top - 8} width={tank.right - tank.left + 16} height={8} rx={2} {...paint("lab-glass")} /> : null}
        </>
      ) : null}
      <Rect x={sheet.left} y={sheet.top} width={sheet.right - sheet.left} height={sheet.bottom - sheet.top} {...paint("lab-tile")} />
      {bench.standing && !bench.dry ? <Rect x={sheet.left} y={wetTop} width={sheet.right - sheet.left} height={sheet.bottom - wetTop} {...paint("chrom-wet")} /> : null}
      {bench.out && bench.marked ? <Line x1={sheet.left} x2={sheet.right} y1={yOf(bench.front + lab.base_line_cm)} y2={yOf(bench.front + lab.base_line_cm)} {...paint("chrom-pencil")} /> : null}
      {bench.line ? <Line x1={sheet.left + 6} x2={sheet.right - 6} y1={base} y2={base} {...paint(bench.line === "felt" ? "chrom-felt" : "chrom-pencil")} /> : null}
      {why === "ink" ? [0.25, 0.55, 0.85].map((rf, k) => (
        <Rect key={rf} x={sheet.left + 6} y={base - rf * front * per - 4} width={sheet.right - sheet.left - 12} height={8 + rf * 10}
          {...paint(`chrom-dye is-${["purple", "blue", "black"][k]}`)} opacity={0.35} />
      )) : null}
      {lanes.map((l, i) => (
        <G key={l.label}>
          {bench.line ? <SvgText x={laneX(i)} y={base + 16} textAnchor="middle" {...paint("chrom-label")}>{l.label}</SvgText> : null}
          {bench.spotting ? spotsOf(lab, bench, i).map((s) => (
            <Ellipse key={s.dye} cx={laneX(i)} cy={base - s.centre * per} rx={(s.width * per) / 2} ry={(s.height * per) / 2}
              {...paint(`chrom-dye is-${dyes[s.dye]?.colour ?? "black"}`)} opacity={why === "drowned" ? 0.25 : 0.85} filter={`url(#${id}soft)`} />
          )) : null}
        </G>
      ))}
    </Drawing>
  );

  return (
    <View style={kit.bench}>
      {/* The rule sits beside the paper once there is something to read, as on the website. */}
      {measurable ? (
        <View style={st.lensed}>
          <View style={{ flex: 1 }}>{tankDrawing}</View>
          <View style={{ width: 108, gap: 4 }}>
            <RuleLens soft={`${id}lens`} centre={centre} spot={chosen} colour={chosen ? dyes[chosen.dye]?.colour ?? "black" : null}
              front={target === "front" && frontSeen ? bench.front : null} marked={bench.marked} />
            <Text style={kit.note}>The rule, zero on the base line; 0.1 cm a division.</Text>
          </View>
        </View>
      ) : tankDrawing}

      <Seen testID="tank-seen" text={seen(lab, bench)} />
      {why && why !== "lost" ? <Text style={st.error} accessibilityRole="alert">This sheet is spoiled. Start again with a fresh sheet of paper.</Text> : null}

      {!bench.standing ? (
        <>
          <Pointed on={pointed(focus, "line")}>
            <Control label={`Base line, ${lab.base_line_cm} cm from the bottom`}>
              <View style={row}>
                <Act kind={bench.line === "pencil" ? "primary" : "outline"} icon="pencil" disabled={!!bench.spotting} label="Draw it in pencil"
                  onPress={() => { act((b) => drawLine(b, "pencil")); onEvent?.("line"); }} testID="chrom-pencil" />
                <Act kind={bench.line === "felt" ? "primary" : "outline"} disabled={!!bench.spotting} label="Draw it in felt-tip pen"
                  onPress={() => { act((b) => drawLine(b, "felt")); onEvent?.("felt"); }} />
              </View>
            </Control>
          </Pointed>
          <Pointed on={pointed(focus, "spots")}>
            <Control label="Spot the samples">
              <View style={row}>
                <Act kind={bench.spotting === "small" ? "primary" : "outline"} disabled={!bench.line} label="A small spot, dried and spotted again"
                  onPress={() => { act((b) => spot(b, "small")); onEvent?.("spot"); }} testID="chrom-small" />
                <Act kind={bench.spotting === "large" ? "primary" : "outline"} disabled={!bench.line} label="One large spot"
                  onPress={() => { act((b) => spot(b, "large")); onEvent?.("blot"); }} />
              </View>
            </Control>
          </Pointed>
          <Pointed on={pointed(focus, "tank")}>
            <Control label="Solvent in the tank">
              <Pick label="Depth of solvent" value={String(bench.depth)} onChange={(v) => act((b) => pour(b, Number(v)))}
                options={depthsFor(lab).map((d) => ({ value: String(d), label: `${d} cm` }))} />
              <Pick label="Lid" value={bench.covered ? "on" : "off"} onChange={(v) => { act((b) => cover(b, v === "on")); if (v === "off") onEvent?.("uncovered"); }}
                options={[{ value: "on", label: "Lid on" }, { value: "off", label: "No lid" }]} />
              <Act kind="primary" disabled={!bench.line || !bench.spotting} label="Stand the paper in the tank" onPress={() => { act(stand); onEvent?.("stand"); }} testID="chrom-stand" />
            </Control>
          </Pointed>
        </>
      ) : null}

      {bench.standing && !bench.out ? (
        <Pointed on={pointed(focus, "watch")}>
          <Control label="In the tank">
            <Text style={st.face} accessibilityLabel={`Time in the tank: ${clockText(bench.minutes)} minutes`}>{clockText(bench.minutes)}<Text style={st.faceUnit}> min</Text></Text>
            <Pick label="Speed" value={String(bench.speed)} onChange={(v) => act((b) => ({ ...b, speed: Number(v) }))}
              options={speeds.map((s) => ({ value: String(s), label: `${s}×` }))} />
            <Act kind="primary" label="Take the paper out" onPress={() => { act((b) => takeOut(lab, b)); onEvent?.("out"); }} testID="chrom-out" />
          </Control>
        </Pointed>
      ) : null}

      {bench.out && !bench.dry ? (
        <Pointed on={pointed(focus, "front")}>
          <Control label="Out of the tank">
            <View style={row}>
              <Act kind={bench.marked ? "outline" : "primary"} icon="pencil" disabled={bench.marked || why !== null} label="Mark the solvent front in pencil"
                onPress={() => { act(markFront); onEvent?.("mark"); }} />
              {/* Dried unmarked, the front is lost: said by the tank (lost), not as a step done. */}
              <Act label="Let the paper dry" onPress={() => { act(dry); if (bench.marked) onEvent?.("dry"); }} />
            </View>
          </Control>
        </Pointed>
      ) : null}

      {measurable ? (
        <Pointed on={pointed(focus, "rule")}>
          <Control label="Lay the rule against">
            <Pick label="Lay the rule against" value={target} onChange={(v) => { setTarget(v); setSaid(""); setProblem(""); }}
              options={[{ value: "front", label: "The solvent front", done: recorded(0, lab.solvent_column) !== "" },
                ...Array.from({ length: rows }, (_, r) => ({ value: String(r), label: nameOf(r), done: recorded(r, lab.distance_column) !== "" }))]} />
            <Text style={kit.label}>Distance from the base line</Text>
            <View style={row}>
              <Reading label="Distance from the base line, in centimetres" value={typed} unit="cm" invalid={problem !== ""}
                onChange={(v) => { setTyped(v); setProblem(""); }} onSubmit={record} />
              <Act kind="primary" label="Record" disabled={typed.trim() === ""} onPress={record} />
            </View>
          </Control>
        </Pointed>
      ) : null}

      {bench.line || bench.standing ? (
        <Act kind="ghost" icon="reset" label="Start again" onPress={() => { act((b) => fresh(b, clock.current())); setSaid(""); setProblem(""); setTarget("front"); }} />
      ) : null}
      <Said text={said} problem={problem} />
    </View>
  );
}

// The rule laid along the paper, magnified around what is read: a spot
// (its blot drawn, the centre left to the eye) or the front's pencil line.
// The marks and their numbers are drawn; the distance is never written.
function RuleLens({ soft, centre, spot: s, colour, front, marked }: {
  soft: string; centre: number; spot: Spot | null; colour: string | null; front: number | null; marked: boolean;
}) {
  const per = lens.h / lens.span;
  const y = (cm: number) => lens.h / 2 - (cm - centre) * per;
  const ticks = ticksBetween(centre - lens.span / 2, centre + lens.span / 2, 0.1, 10).filter((t) => t.value >= -1e-9);
  const words = s
    ? `The middle of the spot is ${among(s.centre, 0.1)}; its top is ${among(s.centre + s.height / 2, 0.1)}.`
    : front !== null ? `The ${marked ? "pencil line" : "wet edge"} of the solvent front is ${among(front, 0.1)}.` : "The front cannot be seen.";
  return (
    <Drawing w={lens.w} h={lens.h} label={`The rule, magnified: each small division is 0.1 cm. ${words}`} testID="rule">
      <Defs><Filter id={soft} x="-50%" y="-50%" width="200%" height="200%"><FeGaussianBlur stdDeviation={3} /></Filter></Defs>
      <Rect x={0} y={0} width={lens.w} height={lens.h} {...paint("lab-tile")} />
      {s && colour ? (
        <Ellipse cx={96} cy={y(s.centre)} rx={Math.min(40, (s.width * per) / 2)} ry={(s.height * per) / 2}
          {...paint(`chrom-dye is-${colour}`)} opacity={0.8} filter={`url(#${soft})`} />
      ) : null}
      {front !== null ? <Line x1={62} x2={lens.w} y1={y(front)} y2={y(front)} {...paint(marked ? "chrom-pencil" : "chrom-wet-edge")} /> : null}
      <Rect x={0} y={0} width={56} height={lens.h} {...paint("lab-rule")} />
      {ticks.map((t) => {
        const len = t.kind === "numbered" ? 26 : t.kind === "mid" ? 19 : 12;
        return (
          <G key={t.value.toFixed(3)}>
            <Line x1={56 - len} x2={56} y1={y(t.value)} y2={y(t.value)} {...paint(t.kind === "small" ? "lab-scale-tick" : "lab-scale-tick is-major")} />
            {t.text && y(t.value) > 14 && y(t.value) < lens.h - 14 ? <SvgText x={8} y={y(t.value) + 5} {...paint("lab-scale-number")}>{t.text}</SvgText> : null}
          </G>
        );
      })}
    </Drawing>
  );
}

const useSt = makeStyles((colors) => ({
  lensed: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  error: { color: colors.dangerFg, fontSize: 14, lineHeight: 20 },
  face: { fontFamily: "monospace", fontSize: 30, fontWeight: "700", color: colors.text },
  faceUnit: { fontSize: 16, color: colors.subtle, fontWeight: "400" },
}));
