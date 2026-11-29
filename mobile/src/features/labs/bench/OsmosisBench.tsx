// Osmosis in potato strips, worked by hand (web/src/labs/OsmosisBench.tsx):
// weigh each strip, put it in its solution, leave them, take each out, blot
// it and weigh it again. The balance shows what such a strip weighs
// (osmosis.ts); a strip weighed wet, or before its time, weighs what it
// would on the bench. On the phone a strip can also be chosen by tapping
// it in the drawing, as one picks it up off the tile.
import { useState } from "react";
import { Text, View } from "react-native";
import { G, Path, Rect, Text as SvgText } from "react-native-svg";

import { Button, Segmented } from "@/components/ui";
import { plainMath } from "@/features/shared/plainMath";
import { palettes, useColors } from "@/lib/theme";
import { pointed } from "./guide";
import { Act, Drawing, ink, useKit, Label, liquid, Said } from "./kit";
import { balance, blot, grams, immerse, newStrips, swell, takeOut, wait, weigh, type Strip } from "./osmosis";
import { Pointed } from "./Pointed";
import type { Bench } from "./types";
import { useBenchEvent } from "./useBenchEvent";

const W = 360;
const H = 300;
const pan = { x: 282, y: 196 };
// The drawing's own colours: the light theme's in both schemes, as every
// bench drawing sits on paper (kit.tsx).
const drawn = palettes.light;

export const OsmosisBench: Bench<"osmosis"> = ({ practical, lab, table, onRecord, focus, onEvent }) => {
  const kit = useKit();
  const colors = useColors();
  const facts = lab.strips ?? [];
  const [strips, setStrips] = useState<Strip[]>(() => newStrips(lab));
  const [at, setAt] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [said, setSaid] = useState("");

  const strip = strips[at];
  useBenchEvent(onEvent, strips.length > 0 && strips.every((x) => x.place === "beaker") ? "all_immersed" : null);
  if (!strip) return null;
  const unit = practical.table?.columns?.[lab.concentration_column]?.unit ?? "";
  const conc = (i: number) => plainMath(practical.table?.rows?.[i]?.[lab.concentration_column] ?? String(i + 1));
  const name = (i: number) => `${conc(i)} ${plainMath(unit)}`.trim();
  const reads = balance(lab, strips);
  const on = strips.findIndex((s) => s.place === "balance");
  const after = on >= 0 && (strips[on]?.soaked ?? 0) > 0;
  const soaking = strips.some((s) => s.place === "beaker");
  const cell = (i: number, column: number) => (table[i]?.[column] ?? "").trim();
  const act = (next: Strip[], say = "") => { setStrips(next); setSaid(say); };
  const choose = (i: number) => { setAt(i); setSaid(""); };

  const where = strip.place === "beaker" ? `in its beaker${strip.soaked > 0 ? `, ${strip.soaked} minutes so far` : ""}`
    : `${strip.place === "balance" ? "on the balance" : "on the tile"}${strip.soaked > 0 ? (strip.blotted ? ", blotted dry" : ", still wet with solution") : ""}`;
  const record = () => {
    if (on < 0) return;
    onRecord(on, after ? lab.final_column : lab.initial_column, grams(reads));
    setSaid(`Recorded ${grams(reads)} g as the mass ${after ? "after" : "before"}, ${name(on)}.`);
    onEvent?.(after ? "record_after" : "record_before");
    if (after && strips.every((_, i) => i === on || cell(i, lab.final_column) !== "")) onEvent?.("complete");
  };

  const n = strips.length;
  const gap = (W - 24) / n;
  const bw = Math.min(54, gap - 8);
  const bx = (i: number) => 12 + gap * i + (gap - bw) / 2;
  const slot = (i: number) => ({ x: 26, y: 158 + (i * 104) / Math.max(1, n) });
  // A strip as a thick line: longer and straight when turgid, shorter and
  // bent when flaccid. A wet strip has a blue sheen; the chosen one a ring.
  const body = (i: number, x: number, y: number, upright: boolean) => {
    const f = facts[i];
    const s = strips[i];
    if (!f || !s) return null;
    const sw = swell(lab, f, s);
    const len = (upright ? 46 : 60) * (1 + sw);
    const bend = sw < -0.02 ? Math.min(12, -sw * 60) : 0;
    const d = upright ? `M ${x} ${y} Q ${x + bend} ${y - len / 2} ${x + 5} ${y - len}` : `M ${x} ${y} Q ${x + len / 2} ${y + bend} ${x + len} ${y}`;
    const wet = s.soaked > 0 && !s.blotted && !upright;
    return (
      <G key={i} onPress={() => choose(i)} testID={`strip-${i}`}>
        {i === at ? <Path d={d} fill="none" stroke={drawn.primary} strokeWidth={13} opacity={0.35} /> : null}
        {wet ? <Path d={d} fill="none" stroke="#3b9be0" strokeWidth={12} opacity={0.5} /> : null}
        <Path d={d} fill="none" stroke={i === at ? "#d9b93f" : "#e8d48a"} strokeWidth={9} />
      </G>
    );
  };
  const water = liquid("water");
  const part = (i: number) => ({ fontSize: 12, fontWeight: "600", fill: i === at ? drawn.primary : ink.muted }) as const;
  const described = `${n} beakers of ${lab.solute} solution, a white tile and a balance. ` +
    strips.map((s, i) => `The ${name(i)} strip is ${s.place === "beaker" ? "in its beaker" : s.place === "balance" ? "on the balance" : "on the tile"}.`).join(" ") +
    ` The balance reads ${grams(reads)} g.`;

  return (
    <View style={kit.bench}>
      <Drawing w={W} h={H} label={described}>
        <Rect x={0} y={0} width={W} height={H} fill={ink.surface} />
        <Rect x={0} y={H - 12} width={W} height={12} fill={ink.top} />
        {strips.map((s, i) => (
          <G key={i}>
            <Rect x={bx(i) + 1} y={62} width={bw - 2} height={58} fill={water.fill} opacity={water.opacity} onPress={() => choose(i)} />
            {s.place === "beaker" ? body(i, bx(i) + bw / 2 - 4, 116, true) : null}
            <Path d={`M ${bx(i) - 3} 34 L ${bx(i)} 40 L ${bx(i)} 120 L ${bx(i) + bw} 120 L ${bx(i) + bw} 40 L ${bx(i) + bw + 3} 34`} fill="none" stroke={ink.muted} strokeWidth={1.6} />
            <SvgText x={bx(i) + bw / 2} y={136} textAnchor="middle" {...part(i)}>{conc(i)}</SvgText>
          </G>
        ))}
        <SvgText x={W / 2} y={22} textAnchor="middle" fontSize={12} fontWeight="600" fill={ink.muted}>{`${lab.solute} solution, ${plainMath(unit)}`}</SvgText>
        <Rect x={14} y={146} width={190} height={130} rx={4} fill={drawn.well} stroke={ink.strong} strokeWidth={1} />
        {strips.map((s, i) => (
          <G key={i}>
            <SvgText x={slot(i).x + 78} y={slot(i).y + 4} {...part(i)}>{conc(i)}</SvgText>
            {s.place === "tile" ? body(i, slot(i).x, slot(i).y, false) : null}
          </G>
        ))}
        <Rect x={pan.x - 50} y={pan.y} width={100} height={6} rx={2} fill={ink.metalDark} />
        <Rect x={pan.x - 6} y={pan.y + 6} width={12} height={10} fill={ink.metal} />
        <Rect x={pan.x - 60} y={pan.y + 16} width={120} height={60} rx={8} fill={ink.metal} />
        <Rect x={pan.x - 46} y={pan.y + 28} width={92} height={34} rx={4} fill="#10261b" />
        <SvgText x={pan.x} y={pan.y + 52} textAnchor="middle" fontSize={17} fontWeight="600" fill="#7dffb0" testID="balance">{`${grams(reads)} g`}</SvgText>
        {on >= 0 ? body(on, pan.x - 30, pan.y - 6, false) : null}
        <SvgText x={pan.x} y={158} textAnchor="middle" fontSize={12} fontWeight="600" fill={ink.muted}>{`Time: ${elapsed} min`}</SvgText>
      </Drawing>

      <Pointed on={pointed(focus, "strip")}>
        <View style={{ gap: 8 }}>
          <Label>{`Strip, by its solution (${plainMath(unit)})`}</Label>
          <Segmented value={String(at)} onChange={(v) => choose(Number(v))}
            options={strips.map((_, i) => [String(i), `${conc(i)}${cell(i, lab.initial_column) && cell(i, lab.final_column) ? " ✓" : ""}`] as [string, string])} />
          <Text style={kit.note} testID="strip-where">{`This strip is ${where}. Tap a strip in the drawing to choose it.`}</Text>
        </View>
      </Pointed>

      <Pointed on={pointed(focus, "handle")}>
        <View style={{ gap: 8 }}>
          <Label>{`The ${name(at)} strip`}</Label>
          <Button kind="outline" label="Put it on the balance" disabled={strip.place === "balance"} testID="osmosis-weigh"
            onPress={() => { act(weigh(strips, at)); onEvent?.(strip.soaked > 0 ? "weigh_after" : "weigh_before"); }} />
          {strip.place === "beaker"
            ? <Button kind="outline" label="Take it out of its beaker" onPress={() => { act(takeOut(strips, at)); onEvent?.("take_out"); }} testID="osmosis-out" />
            : <Button kind="outline" label="Put it in its beaker" onPress={() => { act(immerse(strips, at)); onEvent?.("immerse"); }} testID="osmosis-in" />}
          <Button kind="outline" label="Blot it with filter paper" disabled={strip.place === "beaker" || strip.blotted}
            onPress={() => { act(blot(strips, at), "Blotted dry with filter paper."); onEvent?.("blot"); }} testID="osmosis-blot" />
        </View>
      </Pointed>

      <Pointed on={pointed(focus, "time")}>
        <View style={{ gap: 8 }}>
          <Label>Time</Label>
          <Button icon="clock" kind="outline" label={`Leave the strips for ${lab.minutes} minutes`} disabled={!soaking} testID="osmosis-wait"
            onPress={() => { act(wait(strips, lab.minutes), `${lab.minutes} minutes have passed.`); setElapsed((t) => t + lab.minutes); onEvent?.("wait"); }} />
        </View>
      </Pointed>

      <Pointed on={pointed(focus, "balance")}>
        <View style={{ gap: 8 }}>
          <Label>Balance</Label>
          <Text style={{ fontSize: 34, fontWeight: "700", color: colors.text, fontVariant: ["tabular-nums"] }} accessibilityLabel={`Balance: ${grams(reads)} grams`}>
            {grams(reads)}<Text style={{ fontSize: 17, fontWeight: "400", color: colors.subtle }}> g</Text>
          </Text>
          <Act kind="primary" disabled={on < 0} onPress={record} testID="osmosis-record"
            label={on < 0 ? "Record the mass" : `Record ${grams(reads)} g as the mass ${after ? "after" : "before"}, ${name(on)}`} />
        </View>
      </Pointed>
      <Said text={said} />
    </View>
  );
};
