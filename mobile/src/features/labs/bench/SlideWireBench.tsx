// The slide-wire bench on the phone (the website's web/src/labs/
// SlideWireBench.tsx, drawn with react-native-svg): close the key, set R on
// the box, tap the jockey along the wire and watch the centre-zero
// galvanometer; find the balance roughly with the protective resistor in,
// short it out and find it to the millimetre, then read the rule at the
// jockey in the magnified view. Wired as a metre bridge or a potentiometer
// (the lab's mode). The rules are slideWire.ts, the server's own circuit.
import { useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { Button } from "@/components/ui";
import { makeStyles, palettes } from "@/lib/theme";
import { Choices, ReadingEntry } from "./entry";
import { pointed } from "./guide";
import { BenchNote, Drawing, ink, useKit, Label, Said } from "./kit";
import { Meter } from "./Meter";
import { Pointed } from "./Pointed";
import { readNumber } from "./read";
import { ScaleLens } from "./ScaleLens";
import { Slide } from "./Slide";
import {
  divisionsOf, endOf, galvanometerAmps, isScraped, mmToCm, needleSays, newWire, readableDivisions, rowsOf, scrape, scrapes, swingOf,
  wireMm, type Cell, type Setup, type Wire,
} from "./slideWire";
import type { Bench } from "./types";
import { useBenchEvent } from "./useBenchEvent";

// The board from above (the website's measurements).
const W = 680;
const H = 300;
const wireAt = { x0: 50, x1: 630, y: 222 };
const x = (cm: number) => wireAt.x0 + ((wireAt.x1 - wireAt.x0) * cm) / 100;
const top = 40;
const mid = 105;
// The apparatus's own colours (labs.css lab-sw-*): the wire, the copper
// strips, the box, its brass plugs, a scraped stretch. The board is the
// light theme's pressed grey in both schemes: the drawing sits on paper.
const sw = { wire: "#8f969d", strip: "#b8733f", box: "#3b3f44", plug: "#c9a227", plugEdge: "#6b5308", scraped: "#d9a441", scratch: "#fff3c4", board: palettes.light.pressed };

type Contact = "up" | "tap" | "held";

const zig = (x1: number, x2: number, y: number, n = 6) => {
  const w = (x2 - x1) / (n * 2);
  let d = `M ${x1} ${y}`;
  for (let i = 0; i < n * 2; i += 1) d += ` L ${x1 + w * (i + 0.5)} ${y + (i % 2 === 0 ? -6 : 6)}`;
  return `${d} L ${x2} ${y}`;
};

export const SlideWireBench: Bench<"slide_wire"> = ({ practical, lab, table, onRecord, focus, onEvent }) => {
  const kit = useKit();
  const st = useSt();
  const pot = lab.mode === "potentiometer";
  const rows = useMemo(() => rowsOf(practical, lab), [practical, lab]);
  const [at, setAt] = useState(0);
  const [driver, setDriver] = useState(false);
  const [across, setAcross] = useState(false);
  const [protectedG, setProtected] = useState(true);
  const [cell, setCell] = useState<Cell>(pot ? "none" : "right");
  const [mm, setMm] = useState(wireMm / 2);
  const [contact, setContact] = useState<Contact>("up");
  const [worn, setWorn] = useState<Wire>(newWire);
  const [typed, setTyped] = useState("");
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");
  const ends = useRef<{ zero?: number; hundred?: number }>({});

  const row = rows[at];
  const setup: Setup = { r: row?.r ?? 1, across: pot ? across : true, driver, protectedG, cell };
  const divsAt = (s: Setup, where: number) => divisionsOf(lab, galvanometerAmps(lab, worn, s, mmToCm(where)));
  const divs = contact === "up" ? 0 : divsAt(setup, mm);
  useBenchEvent(onEvent, swingOf(lab, divs) === "stop" ? "slam" : null);

  if (!row) return null;
  const recorded = (i: number) => (table[i]?.[lab.l_column] ?? "").trim();
  const changed = () => {
    if (contact === "tap") setContact("up");
    ends.current = {};
    setSaid("");
  };
  const choose = (i: number) => { setAt(i); changed(); setProblem(""); onEvent?.("box"); };
  const key = () => { setDriver(!driver); changed(); onEvent?.(driver ? "key_opened" : "key_closed"); };
  const join = (c: Cell) => { setCell(c); changed(); onEvent?.("connect"); };
  const shunt = () => { setAcross(!across); changed(); if (!across) onEvent?.("across"); };
  const protect = () => {
    setProtected(!protectedG);
    if (contact === "tap") setContact("up");
    if (protectedG) onEvent?.("protect_off");
  };
  const slide = (to: number) => {
    if (to === mm) return;
    if (contact === "held") {
      setWorn(scrape(worn, mm, to));
      onEvent?.("drag");
    } else setContact("up");
    setMm(to);
    setSaid("");
  };
  const tap = () => {
    setContact("tap");
    const d = divsAt(setup, mm);
    const seen = Math.abs(d) >= readableDivisions;
    const end = endOf(mmToCm(mm));
    if (end && seen) {
      ends.current = { ...ends.current, [end]: Math.sign(d) };
      const { zero, hundred } = ends.current;
      if (zero !== undefined && hundred !== undefined) onEvent?.(zero !== hundred ? "ends" : "same_way");
    }
    const live = driver && (!pot || cell !== "none");
    if (live && protectedG && !seen) onEvent?.("rough");
    if (live && !protectedG && Math.abs(d) <= 1) onEvent?.("balance");
  };
  const open = pot && !across;
  const record = () => {
    const l = readNumber(typed);
    if (l === null || l <= 0 || l > 100) {
      setProblem("Type the balance length as a number of centimetres, for example 48.6.");
      return;
    }
    onRecord(row.row, lab.l_column, typed.trim());
    setSaid(`Recorded ${typed.trim()} cm for R = ${row.shown} Ω.`);
    onEvent?.("record");
    if (rows.every((r) => r === row || recorded(r.row) !== "")) onEvent?.("complete");
    setProblem("");
    setTyped("");
  };

  const jx = x(mmToCm(mm));
  const down = contact !== "up";
  const tip = down ? wireAt.y - 1 : wireAt.y - 10;
  const lead = pot ? 372 : 480;
  const says = contact === "up" ? "The jockey is lifted off the wire." : needleSays(lab, divs);
  const wire = { fill: "none", stroke: ink.text, strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  // Drawn at half size on a phone: the labels are large in the drawing's own units.
  const part = { fontSize: 24, fontWeight: "600", fill: ink.muted } as const;
  const described = (pot
    ? `A potentiometer: a metre of wire on a board over a metre rule, the accumulator and key K₁ across its ends, the cell C ${cell === "none" ? "not yet joined" : cell === "right" ? "with its positive terminal at the 0 end" : "with its positive terminal at the 100 end"}, and the galvanometer, with its protective resistor, from C to the jockey. The resistance box and K₂ are across C; K₂ is ${across ? "closed" : "open"}.`
    : "A metre bridge: a metre of wire on a board over a metre rule, X in the left gap, the resistance box in the right gap, the accumulator and key K across the ends of the wire, and the galvanometer, with its protective resistor, from the middle strip to the jockey.")
    + ` The key ${pot ? "K₁ " : ""}is ${driver ? "closed" : "open"}; the protective resistor is ${protectedG ? "in" : "shorted out"}.${isScraped(worn) ? " Part of the wire is scraped." : ""}`;
  const plug = (px: number, py: number, w: number, h: number, out: boolean, k?: string) => (
    <Rect key={k} x={px} y={py} width={w} height={h} rx={2} fill={out ? "none" : sw.plug} stroke={out ? sw.wire : sw.plugEdge} strokeWidth={1} strokeDasharray={out ? "2 2" : undefined} />
  );
  const galvanometer = (from: number, g: number) => (
    <G>
      <Path d={`M ${from} ${mid} L ${g - 16} ${mid} M ${g + 16} ${mid} L ${g + 34} ${mid} M ${g + 104} ${mid} L ${lead} ${mid}`} {...wire} />
      <Circle cx={g} cy={mid} r={16} fill={ink.surface} stroke={ink.text} strokeWidth={1.6} />
      <SvgText x={g} y={mid + 6} textAnchor="middle" fontSize={17} fontWeight="700" fill={ink.text}>G</SvgText>
      <Path d={zig(g + 34, g + 104, mid, 6)} {...wire} strokeWidth={1.8} />
      <Path d={`M ${g + 30} ${mid} L ${g + 30} ${mid - 26} L ${g + 56} ${mid - 26} M ${g + 82} ${mid - 26} L ${g + 108} ${mid - 26} L ${g + 108} ${mid}`} {...wire} />
      {plug(g + 56, mid - 30, 26, 8, protectedG)}
      <SvgText x={g + 69} y={mid + 26} textAnchor="middle" {...part}>P</SvgText>
      <Circle cx={lead} cy={mid} r={3.5} fill={ink.text} />
    </G>
  );

  return (
    <View style={kit.bench}>
      <View style={kit.stage}>
        <Drawing w={W} h={H} label={described}>
          <Rect x={24} y={158} width={W - 48} height={104} rx={4} fill={sw.board} stroke={ink.strong} strokeWidth={1} />
          {/* The accumulator (positive, the long plate, towards the 0 end) and its key. */}
          <Path d={`M ${wireAt.x0} 172 L ${wireAt.x0} ${top} L 236 ${top} M 252 ${top} L 420 ${top} M 452 ${top} L ${wireAt.x1} ${top} L ${wireAt.x1} 172`} {...wire} />
          <Line x1={236} x2={236} y1={top - 15} y2={top + 15} {...wire} />
          <Line x1={248} x2={248} y1={top - 8} y2={top + 8} stroke={ink.text} strokeWidth={4} />
          <Path d={`M 248 ${top} L 252 ${top}`} {...wire} />
          <SvgText x={226} y={top - 18} textAnchor="middle" {...part}>+</SvgText>
          <SvgText x={242} y={top + 32} textAnchor="middle" {...part}>2 V</SvgText>
          <Circle cx={420} cy={top} r={3.5} fill={ink.text} />
          <Circle cx={452} cy={top} r={3.5} fill={ink.text} />
          <Line x1={420} y1={top} x2={driver ? 452 : 447} y2={driver ? top : top - 18} stroke={ink.primary} strokeWidth={2.4} strokeLinecap="round" testID="key" />
          <SvgText x={436} y={top + 24} textAnchor="middle" {...part}>{pot ? "K₁" : "K"}</SvgText>
          {pot ? (
            <G>
              <Circle cx={wireAt.x0} cy={mid} r={3} fill={ink.text} />
              <Path d={`M ${wireAt.x0} ${mid} L 126 ${mid} M 158 ${mid} L 214 ${mid}`} {...wire} strokeDasharray={cell === "none" ? "4 4" : undefined} opacity={cell === "none" ? 0.6 : 1} />
              <G transform={cell === "reversed" ? `rotate(180 142 ${mid})` : undefined}>
                <Line x1={134} x2={134} y1={mid - 13} y2={mid + 13} {...wire} />
                <Line x1={146} x2={146} y1={mid - 7} y2={mid + 7} stroke={ink.text} strokeWidth={4} />
                <Path d={`M 126 ${mid} L 134 ${mid} M 146 ${mid} L 158 ${mid}`} {...wire} />
                <SvgText x={124} y={mid - 15} textAnchor="middle" {...part}>+</SvgText>
              </G>
              <SvgText x={158} y={mid - 16} textAnchor="middle" {...part}>C</SvgText>
              <Path d={`M 100 ${mid} L 100 140 L 112 140 M 152 140 L 168 140 M 194 140 L 200 140 L 200 ${mid}`} {...wire} />
              <Circle cx={100} cy={mid} r={3} fill={ink.text} />
              <Circle cx={200} cy={mid} r={3} fill={ink.text} />
              <Rect x={112} y={132} width={40} height={16} rx={2} fill={sw.box} stroke={ink.strong} strokeWidth={1} />
              <SvgText x={132} y={160} textAnchor="middle" {...part}>R</SvgText>
              <Circle cx={168} cy={140} r={3} fill={ink.text} />
              <Circle cx={194} cy={140} r={3} fill={ink.text} />
              <Line x1={168} y1={140} x2={across ? 194 : 190} y2={across ? 140 : 126} stroke={ink.primary} strokeWidth={2.4} strokeLinecap="round" />
              <SvgText x={181} y={160} textAnchor="middle" {...part}>K₂</SvgText>
              {galvanometer(214, 250)}
            </G>
          ) : (
            <G>
              <Path d={`M ${wireAt.x0} ${wireAt.y} L ${wireAt.x0} 172 L 116 172 M 224 172 L 436 172 M 544 172 L ${wireAt.x1} 172 L ${wireAt.x1} ${wireAt.y}`}
                fill="none" stroke={sw.strip} strokeWidth={7} strokeLinejoin="round" />
              <Path d={zig(116, 224, 172, 8)} {...wire} strokeWidth={1.8} />
              <SvgText x={170} y={196} textAnchor="middle" {...part}>X</SvgText>
              <Path d="M 436 172 L 460 172 M 520 172 L 544 172" {...wire} />
              <Rect x={460} y={162} width={60} height={20} rx={2} fill={sw.box} stroke={ink.strong} strokeWidth={1} />
              {[470, 482, 494, 506].map((p, i) => plug(p, 166, 6, 12, i === 0, String(p)))}
              <SvgText x={490} y={196} textAnchor="middle" {...part}>R</SvgText>
              <Circle cx={330} cy={172} r={3.5} fill={ink.text} />
              <Path d={`M 330 172 L 330 ${mid + 16}`} {...wire} />
              {galvanometer(330, 330)}
            </G>
          )}
          {/* The wire and the rule under it, a mark every centimetre. */}
          <Rect x={wireAt.x0 - 4} y={wireAt.y + 8} width={wireAt.x1 - wireAt.x0 + 8} height={22} fill={ink.goldTint} stroke={ink.goldInk} strokeWidth={1} />
          {Array.from({ length: 101 }, (_, i) => (
            <Line key={i} x1={x(i)} x2={x(i)} y1={wireAt.y + 8} y2={wireAt.y + 8 + (i % 10 === 0 ? 9 : i % 5 === 0 ? 6 : 3.5)} stroke={ink.goldInk} strokeWidth={1} />
          ))}
          {Array.from({ length: 11 }, (_, i) => (
            <SvgText key={i} x={x(i * 10)} y={wireAt.y + 27} textAnchor="middle" fontSize={19} fill={ink.subtle}>{String(i * 10)}</SvgText>
          ))}
          <Line x1={wireAt.x0} x2={wireAt.x1} y1={wireAt.y} y2={wireAt.y} stroke={sw.wire} strokeWidth={2.4} strokeLinecap="round" />
          {scrapes(worn).map((s) => (
            <G key={s.from} opacity={0.45 + 0.55 * s.depth} testID="scrape">
              <Line x1={x(s.from / 10)} x2={x(s.to / 10)} y1={wireAt.y} y2={wireAt.y} stroke={sw.scraped} strokeWidth={3.5} />
              {Array.from({ length: Math.max(1, Math.floor((s.to - s.from) / 20)) }, (_, i) => {
                const sx = x((s.from + 10 + i * 20) / 10);
                return <Line key={i} x1={sx - 2} x2={sx + 2} y1={wireAt.y - 3} y2={wireAt.y + 3} stroke={sw.scratch} strokeWidth={1.2} />;
              })}
            </G>
          ))}
          <Circle cx={wireAt.x0} cy={wireAt.y} r={3.5} fill={ink.text} />
          <Circle cx={wireAt.x1} cy={wireAt.y} r={3.5} fill={ink.text} />
          <Path d={`M ${lead} ${mid} C ${lead + 40} ${mid + 30}, ${jx} ${tip - 80}, ${jx} ${tip - 26}`} fill="none" stroke={ink.primary} strokeWidth={1.6} />
          <Rect x={jx - 6} y={tip - 30} width={12} height={18} rx={3} fill={ink.subtle} />
          <Path d={`M ${jx - 5} ${tip - 12} L ${jx + 5} ${tip - 12} L ${jx} ${tip} Z`} fill={ink.strong} testID="jockey" />
          <SvgText x={jx > W - 140 ? jx - 12 : jx + 12} y={tip - 16} textAnchor={jx > W - 140 ? "end" : "start"} {...part}>Jockey</SvgText>
        </Drawing>
      </View>

      <BenchNote text="P: the protective resistor; the plug above it shorts it out." />
      <Pointed on={pointed(focus, "galvanometer")}>
        <View style={{ gap: 4 }}>
          <Meter name="Galvanometer" letter="G" unit="" value={divs} max={lab.divisions} division={1} centre />
          <Text style={[kit.note, { textAlign: "center", fontSize: 12.5 }]}>{`Centre-zero galvanometer, ${lab.divisions} divisions each side.`}</Text>
        </View>
      </Pointed>
      <Pointed on={pointed(focus, "rule")}>
        <View style={kit.stage}>
          <ScaleLens name="The rule at the jockey" what="The jockey’s knife edge" unit="cm" testid="jockey-lens" value={mmToCm(mm)} division={0.1} span={4} />
        </View>
      </Pointed>
      <BenchNote text="The rule at the jockey, magnified; one small division is 0.1 cm." />

      <Pointed on={pointed(focus, "key")}>
        <View style={{ gap: 8 }}>
          <Label>{pot ? "Key K₁" : "Key K"}</Label>
          <Button kind={driver ? "outline" : "primary"} label={driver ? "Open the key" : "Close the key"} onPress={key} testID="sw-key" />
        </View>
      </Pointed>
      {pot ? (
        <Choices label="Cell C, + terminal to" value={cell === "none" ? "" : cell} pointed={pointed(focus, "cell")} onChange={(v) => join(v as Cell)}
          options={[{ value: "right", label: "The 0 end" }, { value: "reversed", label: "The 100 end" }]} />
      ) : null}
      <Choices label="Resistance box R" value={at} pointed={pointed(focus, "box")} onChange={choose}
        options={rows.map((r, i) => ({ value: i, label: `${r.shown} Ω`, done: recorded(r.row) !== "" }))} />
      {pot ? <Button kind="outline" label={across ? "Open K₂" : "Close K₂: R across C"} onPress={shunt} testID="sw-k2" /> : null}
      <Pointed on={pointed(focus, "protective")}>
        <View style={{ gap: 8 }}>
          <Label>Protective resistor</Label>
          <Button kind="outline" label={protectedG ? "Short it out" : "Put it back in"} onPress={protect} testID="sw-protective" />
        </View>
      </Pointed>

      <Slide id="lab-jockey" label="The jockey" value={mm} max={wireMm} leap={50} onChange={slide} pointed={pointed(focus, "jockey")}
        less="Jockey: a little towards 0" more="Jockey: a little towards 100" says={says}
        note="The single arrows move it a millimetre; the double ones 5 cm." />
      <View style={st.keys}>
        <Button kind="primary" label="Tap the jockey" onPress={tap} testID="sw-tap" />
        <Button kind="outline" label={contact === "held" ? "Lift it" : "Hold it down"} onPress={() => setContact(contact === "held" ? "up" : "held")} testID="sw-hold" />
      </View>
      <Text style={st.seen} testID="needle-seen">{says}</Text>

      {open ? (
        <Pointed on={pointed(focus, "reading")}>
          <View style={{ gap: 6 }}>
            <Label>Balance length l₀, K₂ open</Label>
            <Text style={kit.note}>Write l₀ in answer (a) below.</Text>
          </View>
        </Pointed>
      ) : (
        <ReadingEntry label={`Balance length l for R = ${row.shown} Ω`} value={typed} onChange={(v) => { setTyped(v); setProblem(""); }} unit="cm"
          onRecord={record} problem={problem} pointed={pointed(focus, "reading")} testID="sw-reading" />
      )}
      <Said text={said} />
    </View>
  );
};

const useSt = makeStyles((colors) => ({
  keys: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  seen: { color: colors.text, fontSize: 15, fontWeight: "600" },
}));
