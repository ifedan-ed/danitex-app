// The circuit board on the phone, its tray of parts and what the circuit
// is doing: web/src/electricity/Bench.tsx, worked by touch. Choose a part
// in the tray, then tap a gap between two terminals to put it there; tap a
// part on the board to work it (a switch opens and closes at once) or take
// it off. Everything the board shows comes from the same solver as the
// website (circuit.ts): a bulb lights only when its circuit is complete,
// and a meter put in wrongly does what a real one does.
//
// The drawing is one react-native-svg picture scaled to the phone's width;
// the gaps are real buttons laid over it (not taps on SVG shapes), so each
// is a large target, is named for a screen reader, and is found by tests.
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { Button, Segmented } from "@/components/ui";
import { makeStyles, palettes, useColors, useScheme, type Palette, type Scheme } from "@/lib/theme";
import {
  COLS, FLOWS, ROWS, blewSays, breakBulb, brightness, edges, ends, kindName, partAt, partName, partOf, place, placeName, readings, remove, renew, settle,
  showAmps, showVolts, solve, state, toggle, turn,
  type Board as BoardT, type Kind, type Part, type Solution, type StateKind,
} from "./circuit";
import { HALF, PartIcon, PartSymbol, svgFont, useEl } from "./Symbols";

export type View_ = "conventional" | "electrons";

const GAP = 2 * HALF;
const X0 = 44;
const Y0 = 48;
const W = X0 + (COLS - 1) * GAP + 96;
const H = Y0 + (ROWS - 1) * GAP + 34;
const at = (node: number) => ({ x: X0 + (node % COLS) * GAP, y: Y0 + Math.floor(node / COLS) * GAP });

const about: Record<Kind, string> = {
  wire: "A connecting wire: copper, with so little resistance that it is taken as none.",
  cell: "A 1.5 V cell with an internal resistance of 0.5 Ω. The long thin line is its + terminal; the short thick line is its −.",
  bulb: "A torch bulb made for 1.5 V. Its filament has a resistance of 7 Ω.",
  switch: "A switch (a key). Open, it is a gap in the circuit; closed, it is a piece of wire. Tap it on the board to work it.",
  resistor: "A 10 Ω resistor.",
  ammeter: "An ammeter reads the current passing through it, in amperes. Its resistance is 0.05 Ω, and a 2 A fuse protects it.",
  voltmeter: "A voltmeter reads the p.d. between its two terminals, in volts. Its resistance is 10 000 Ω.",
  fuse: "A 1 A fuse: a thin wire that melts if the current through it goes above 1 A.",
};

// How far each symbol's body reaches from the middle of its gap: the moving dots are drawn on the leads either side of it.
const inner: Record<Kind, number> = { wire: 0, cell: 8, bulb: 17, switch: 18, resistor: 24, ammeter: 18, voltmeter: 18, fuse: 20 };

// What is written beside a part on the board.
function tag(p: Part, s: Solution): string {
  switch (p.kind) {
    case "cell": return "1.5 V";
    case "bulb": return p.blown ? "blown" : `Bulb ${p.id.slice(4)}`;
    case "resistor": return "10 Ω";
    case "ammeter": return p.blown ? "blown" : showAmps(s.amps[p.id] as number);
    case "voltmeter": return showVolts(s.pd[p.id] as number);
    case "fuse": return p.blown ? "melted" : "1 A fuse";
    default: return "";
  }
}

/** Where a gap is said for a screen reader (and found by the tests). */
export function gapLabel(board: BoardT, edge: string): string {
  const p = partAt(board, edge);
  const vertical = edge[0] === "v";
  if (!p) return `Empty gap, ${placeName(edge)}`;
  const sw = p.kind === "switch" ? (p.open ? ", open" : ", closed") : "";
  const cell = p.kind === "cell" ? `, + terminal ${vertical ? (p.reversed ? "at the bottom" : "at the top") : (p.reversed ? "on the right" : "on the left")}` : "";
  return `${partName(p)}, ${placeName(edge)}${sw}${cell}`;
}

const toneFor = (colors: Palette): Record<StateKind, { bg: string; bd: string; fg: string }> => ({
  on: { bg: colors.okBg, bd: colors.okBd, fg: colors.okFg },
  short: { bg: colors.dangerBg, bd: colors.dangerBd, fg: colors.dangerFg },
  blown: { bg: colors.dangerBg, bd: colors.dangerBd, fg: colors.dangerFg },
  trickle: { bg: colors.warnBg, bd: colors.warnBd, fg: colors.warnFg },
  opposed: { bg: colors.warnBg, bd: colors.warnBd, fg: colors.warnFg },
  open: { bg: colors.well, bd: colors.border, fg: colors.text },
  gap: { bg: colors.well, bd: colors.border, fg: colors.text },
  empty: { bg: colors.well, bd: colors.border, fg: colors.text },
  "no-cell": { bg: colors.well, bd: colors.border, fg: colors.text },
});

// Made once per scheme.
const tones: Record<Scheme, ReturnType<typeof toneFor>> = { light: toneFor(palettes.light), dark: toneFor(palettes.dark) };

// The moving dots: a clock in seconds, ticking about 30 times a second
// while charge is flowing on the board, still for anyone who asks the
// phone for less motion (the website's prefers-reduced-motion).
function useFlowClock(moving: boolean): number {
  const [t, setT] = useState(0);
  const [still, setStill] = useState(false);
  useEffect(() => {
    let on = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { if (on) setStill(v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", setStill);
    return () => { on = false; sub?.remove(); };
  }, []);
  const last = useRef(0);
  useEffect(() => {
    if (!moving || still) return undefined;
    const t0 = Date.now() - last.current * 1000;
    let frame = requestAnimationFrame(function tick() {
      const now = (Date.now() - t0) / 1000;
      // Re-render the board no oftener than every 33 ms: smooth enough for
      // dots, and light on an older phone.
      if (now - last.current >= 0.033) { last.current = now; setT(now); }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [moving, still]);
  return t;
}

export function Board({ board, onBoard, tray, start, locked, onView }: {
  /** start: what "Start again" puts back. */
  board: BoardT; onBoard: (b: BoardT) => void; tray: readonly Kind[]; start: BoardT; locked?: boolean; onView?: (v: View_) => void;
}) {
  const colors = useColors();
  const scheme = useScheme();
  const el = useEl();
  const st = useSt();
  const [tool, setTool] = useState<Kind | null>(tray[0] ?? null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [said, setSaid] = useState<{ text: string; bad?: boolean }>({ text: "" });
  const [view, setView] = useState<View_>("conventional");
  const [width, setWidth] = useState(0);
  const s = solve(board);
  const now = state(board);
  const selected = chosen ? partOf(board, chosen) : undefined;
  const flowing = board.some((p) => Math.abs(s.amps[p.id] ?? 0) > FLOWS);
  const clock = useFlowClock(flowing);
  const scale = width / W;
  const list = readings(board, s);

  const apply = (next: BoardT, text: string) => {
    const after = settle(next);
    onBoard(after.board);
    setSaid(after.blew.length > 0 ? { text: after.blew.map((b) => blewSays(b, after.board)).join(" "), bad: true } : { text });
  };
  const onGap = (edge: string) => {
    if (locked) return;
    const p = partAt(board, edge);
    if (p) {
      setChosen(p.id);
      if (p.kind === "switch") apply(toggle(board, p.id), p.open ? "Switch closed." : "Switch opened.");
      else setSaid({ text: "" });
      return;
    }
    if (!tool) { setSaid({ text: "Choose a part from the tray first.", bad: true }); return; }
    const placed = place(board, tool, edge);
    if ("refused" in placed) { setSaid({ text: placed.refused, bad: true }); return; }
    setChosen(placed.id);
    apply(placed.board, `${kindName[tool]} placed.`);
  };
  const sign = view === "electrons" ? -1 : 1;
  const flowColour = view === "electrons" ? el.electron : el.current;
  const tone = tones[scheme][now.kind];
  // A gap's press: the danitex green at 8% in light, as before; in dark a
  // faint light wash, which shows on the dark board where the green would not.
  const pressWash = scheme === "dark" ? colors.line : "rgba(31,107,79,0.08)";

  return (
    <View style={st.wrap}>
      {!locked && tray.length > 0 ? (
        <View style={st.tray} accessibilityLabel="Parts tray" accessibilityRole="toolbar">
          {tray.map((k) => (
            <Pressable key={k} onPress={() => setTool(k)} style={[st.tool, tool === k && st.toolOn]}
              accessibilityRole="button" accessibilityLabel={kindName[k]} accessibilityState={{ selected: tool === k }} testID={`tray-${k}`}>
              <PartIcon kind={k} width={42} />
              <Text style={[st.toolText, tool === k && { color: colors.primaryDeep }]}>{kindName[k]}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={st.board} testID="circuit-board" onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Svg width={width} height={width * (H / W)} viewBox={`0 0 ${W} ${H}`} accessibilityLabel="The circuit board">
            {edges.map((edge) => {
              const [a, b] = ends(edge);
              const pa = at(a);
              const pb = at(b);
              const vertical = edge[0] === "v";
              const p = partAt(board, edge);
              const amps = p ? (s.amps[p.id] as number) : 0;
              const flows = Math.abs(amps) > FLOWS;
              const forward = amps * sign > 0;
              // The website's dots run 16 units in this many seconds: faster for a larger current.
              const period = Math.min(3, Math.max(0.14, 0.13 / Math.abs(amps || 1e-9)));
              const offset = 16 - ((clock / period) * 16) % 16;
              return (
                <G key={edge} transform={`translate(${(pa.x + pb.x) / 2} ${(pa.y + pb.y) / 2}) rotate(${vertical ? 90 : 0})`}>
                  {p && chosen === p.id && !locked ? (
                    <Rect x={-HALF + 8} y={-22} width={GAP - 16} height={44} rx={8} fill={colors.primarySoft} stroke={colors.primary} strokeWidth={2} strokeDasharray={[5, 4]} />
                  ) : null}
                  {!p ? <Line x1={-HALF + 12} y1={0} x2={HALF - 12} y2={0} stroke={colors.borderStrong} strokeWidth={2} strokeDasharray={[3, 7]} strokeLinecap="round" /> : null}
                  {p ? <PartSymbol part={p} vertical={vertical} glow={p.kind === "bulb" && !p.blown ? brightness(Math.abs(amps)).glow : 0} /> : null}
                  {p && flows ? (forward ? [[-HALF, -inner[p.kind]], [inner[p.kind], HALF]] : [[HALF, inner[p.kind]], [-inner[p.kind], -HALF]]).map(([from, to]) => (
                    from !== to ? (
                      <Line key={from} x1={from} y1={0} x2={to} y2={0} stroke={flowColour} strokeWidth={5} strokeLinecap="round"
                        strokeDasharray={[0.1, 15.9]} strokeDashoffset={offset} opacity={0.9} />
                    ) : null
                  )) : null}
                  {p && flows && p.kind === "wire" ? <Path d="M-7,-7 L7,0 L-7,7 Z" fill={flowColour} transform={forward ? undefined : "rotate(180)"} /> : null}
                </G>
              );
            })}
            {Array.from({ length: ROWS * COLS }, (_, n) => <Circle key={n} cx={at(n).x} cy={at(n).y} r={4.5} fill={el.surface} stroke={colors.muted} strokeWidth={2} />)}
            {board.map((p) => {
              const [a, b] = ends(p.edge);
              const mx = (at(a).x + at(b).x) / 2;
              const my = (at(a).y + at(b).y) / 2;
              const text = tag(p, s);
              if (!text) return null;
              const meter = p.kind === "ammeter" || p.kind === "voltmeter";
              const style = { fontFamily: svgFont, fontSize: meter ? 16 : 15, fontWeight: (meter ? "700" : "600") as "700" | "600", fill: p.blown ? colors.danger : meter ? colors.text : colors.muted };
              return p.edge[0] === "h"
                ? <SvgText key={p.id} x={mx} y={my - 26} textAnchor="middle" {...style}>{text}</SvgText>
                : <SvgText key={p.id} x={mx + 28} y={my + 5} {...style}>{text}</SvgText>;
            })}
          </Svg>
        ) : <View style={{ aspectRatio: W / H }} />}
        {width > 0 ? edges.map((edge) => {
          const [a, b] = ends(edge);
          const mx = ((at(a).x + at(b).x) / 2) * scale;
          const my = ((at(a).y + at(b).y) / 2) * scale;
          const vertical = edge[0] === "v";
          // Long along the gap, and as tall as the drawing allows without
          // reaching the next gap: about 70 × 40 points on a 390-point phone.
          const long = (GAP - 16) * scale;
          const short = 52 * scale;
          const [w, h] = vertical ? [short, long] : [long, short];
          const p = partAt(board, edge);
          return (
            <Pressable key={edge} onPress={() => onGap(edge)} disabled={locked} testID={`gap-${edge}`}
              accessibilityRole="button" accessibilityLabel={gapLabel(board, edge)} accessibilityState={{ selected: !!p && chosen === p.id, disabled: !!locked }}
              style={({ pressed }) => [st.hit, { left: mx - w / 2, top: my - h / 2, width: w, height: h }, pressed && !locked && { backgroundColor: pressWash }]} />
          );
        }) : null}
      </View>

      <View style={{ gap: 6 }}>
        <Segmented value={view} onChange={(v) => { setView(v); onView?.(v); }} options={[["conventional", "Conventional current"], ["electrons", "Electrons"]]} />
        <Text style={st.small}>
          {view === "conventional"
            ? "Conventional current: from the + terminal, round the circuit, to the − terminal. Every rule and diagram uses this direction."
            : "Electrons: the negative charges that really move in the wires, from the − terminal round to the +. The opposite way to conventional current."}
        </Text>
      </View>

      <View style={[st.state, { backgroundColor: tone.bg, borderColor: tone.bd }]} accessibilityLabel="The circuit" accessibilityLiveRegion="polite">
        <Text style={[st.stateText, { color: tone.fg }]}>{now.says}</Text>
      </View>
      {said.text ? (
        <Text style={[st.said, said.bad && { color: colors.dangerFg }]} accessibilityLiveRegion="polite" accessibilityLabel="What happened">{said.text}</Text>
      ) : null}

      {selected && !locked ? (
        <View style={st.part} accessibilityLabel="The chosen part">
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <PartIcon kind={selected.kind} width={40} />
            <Text style={st.partName}>{partName(selected)}</Text>
          </View>
          <Text style={st.small}>{about[selected.kind]}</Text>
          <View style={st.actions}>
            {selected.kind === "cell" ? <Button small icon="refresh" label="Turn it round" onPress={() => apply(turn(board, selected.id), "Cell turned round.")} /> : null}
            {selected.kind === "switch" ? <Button small label={selected.open ? "Close the switch" : "Open the switch"} onPress={() => apply(toggle(board, selected.id), selected.open ? "Switch closed." : "Switch opened.")} /> : null}
            {selected.kind === "bulb" && !selected.blown ? <Button small icon="zap" label="Break its filament" onPress={() => apply(breakBulb(board, selected.id), `${partName(selected)}'s filament is broken, as when a bulb blows.`)} /> : null}
            {selected.kind === "bulb" && selected.blown ? <Button small label="Fit a new bulb" onPress={() => apply(renew(board, selected.id), "A new bulb is in.")} /> : null}
            {(selected.kind === "ammeter" || selected.kind === "fuse") && selected.blown ? <Button small label="Fit a new fuse" onPress={() => apply(renew(board, selected.id), "A new fuse is in.")} /> : null}
            <Button small icon="x" label="Take it off the board" onPress={() => { apply(remove(board, selected.id), `${partName(selected)} taken off the board.`); setChosen(null); }} />
          </View>
        </View>
      ) : null}

      {list.length > 0 ? (
        <View style={st.readings} accessibilityLabel="Readings">
          {list.map((r) => (
            <View key={r.id} style={st.reading}>
              <Text style={st.readingName}>{r.name}</Text>
              <Text style={st.readingValue} testID={`reading-${r.id}`}>{r.shows}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {!locked && board !== start ? (
        <Button small icon="reset" label="Start again" style={{ alignSelf: "flex-start" }}
          onPress={() => { onBoard(start); setChosen(null); setSaid({ text: start.length === 0 ? "The board is cleared." : "The board is as it was at the start." }); }} />
      ) : null}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  wrap: { gap: 12 },
  tray: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  // Up to five parts share one row on a phone; a sixth wraps.
  tool: { alignItems: "center", gap: 2, flexGrow: 1, flexBasis: 54, maxWidth: 96, minHeight: 64, paddingVertical: 6, paddingHorizontal: 4, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card },
  toolOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  toolText: { color: colors.text, fontSize: 13, fontWeight: "700" },
  // The board's ground: a near-white in light, as before; in dark a ground a
  // shade below the card, as a field's is, for the symbols drawn in the
  // scheme's ink.
  board: { borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors === palettes.light ? "#fbfdfc" : colors.input, overflow: "hidden" },
  hit: { position: "absolute", borderRadius: 8 },
  small: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
  state: { borderWidth: 1, borderRadius: 12, padding: 12 },
  stateText: { fontSize: 14.5, lineHeight: 21 },
  said: { color: colors.text, fontSize: 14.5, lineHeight: 21 },
  part: { gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  partName: { color: colors.text, fontSize: 16, fontWeight: "800" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  readings: { borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, overflow: "hidden" },
  reading: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingHorizontal: 12, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  readingName: { color: colors.muted, fontSize: 14.5, fontWeight: "600" },
  readingValue: { color: colors.text, fontSize: 15, fontWeight: "800", fontVariant: ["tabular-nums"] },
}));
