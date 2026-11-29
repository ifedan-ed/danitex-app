// The flowchart canvas on the phone (web/src/complabs/flowcharts/FlowCanvas.tsx):
// the palette, the chart drawn with react-native-svg from the same
// geometry (route.ts), and the chosen symbol's statement and lines.
//
// A symbol is placed by tapping its palette button and then the canvas; it
// is moved by dragging it with a finger; a line is drawn
// with Line from here (or Yes line, No line) and a tap on the next symbol.
// Each symbol is also a button for a screen reader, whose activate is a tap.
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, type GestureResponderEvent } from "react-native";
import Svg, { Defs, G, Marker, Path, Text as SvgText, TSpan } from "react-native-svg";

import { Button, tap } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { useLabText } from "../LabFrame";
import { svgFont, useCl } from "../palette";
import {
  aKind, addSymbol, canvasHeight, canvasWidth, join, kindName, linesFrom, moveSymbol, nameOf, readSymbol, removeLine, removeSymbol, setText, sizeOf, symbolOf,
  type Branch, type Chart, type Kind, type Sym,
} from "./flow";
import { fontFor, outline, pathOf, route } from "./route";

export const palette: readonly Kind[] = ["terminal", "io", "process", "decision", "connector"];

// A finger that moves less than this (points) has tapped, not dragged.
const slop = 6;

/** How a symbol is named to a screen reader and in the tests. */
export const symbolLabel = (s: Pick<Sym, "kind" | "text">) => `${kindName[s.kind]}: ${s.text.trim() ? s.text.trim().replace(/\n/g, "; ") : "empty"}`;

// The words on the lit symbol: dark on the lamp's gold, which is the same
// gold in both schemes, so this ink is too.
const CURRENT_INK = "#2e2300";

/** One symbol: its outline and its statement, centred, in canvas units. */
export function SymbolShape({ s, look }: { s: Pick<Sym, "kind" | "text" | "x" | "y">; look?: "selected" | "current" | "bad" }) {
  const { w, h } = sizeOf(s);
  const lines = s.text.split("\n");
  const size = fontFor(s);
  const cl = useCl();
  const colors = useColors();
  const fill = look === "current" ? cl.lampOn : look === "selected" ? colors.primarySoft : cl.surface;
  const stroke = look === "current" ? colors.goldInk : look === "selected" ? cl.primary : look === "bad" ? cl.danger : cl.text;
  return (
    <G transform={`translate(${s.x} ${s.y})`}>
      <Path d={outline(s.kind, w, h)} fill={fill} stroke={stroke} strokeWidth={look ? 2.8 : 1.8} strokeDasharray={look === "bad" ? "6 3" : undefined} strokeLinejoin="round" />
      <SvgText fontSize={size} fontWeight="600" fontFamily={svgFont} fill={look === "current" ? CURRENT_INK : cl.text} textAnchor="middle">
        {lines.map((l, i) => <TSpan key={i} x={0} y={(i - (lines.length - 1) / 2) * 16 + size * 0.35}>{l}</TSpan>)}
      </SvgText>
    </G>
  );
}

/** A small drawing of a kind of symbol, for the palette and the key. */
export function SymbolIcon({ kind, size = 30 }: { kind: Kind | "predefined"; size?: number }) {
  const [w, h] = kind === "connector" ? [18, 18] : kind === "decision" ? [30, 21] : [28, 16];
  const cl = useCl();
  return (
    <Svg width={size} height={size * 0.7} viewBox="-17 -12 34 24">
      <Path d={outline(kind, w, h)} fill={cl.surface} stroke={cl.text} strokeWidth={1.6} strokeLinejoin="round" />
    </Svg>
  );
}

/** The chart drawn: its lines with arrows, its symbols, the one being run lit. */
export function ChartArt({ chart, width, current, selected, bad, editable = true }: { chart: Chart; width: number; current?: string | null; selected?: string | null; bad?: ReadonlySet<string>; editable?: boolean }) {
  const height = canvasHeight(chart, editable);
  const cl = useCl();
  return (
    <Svg width={width} height={(width * height) / canvasWidth} viewBox={`0 0 ${canvasWidth} ${height}`} pointerEvents="none">
      <Defs>
        <Marker id="fc-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <Path d="M0 0 L10 5 L0 10 Z" fill={cl.muted} />
        </Marker>
      </Defs>
      {chart.lines.map((l) => {
        const r = route(chart, l);
        if (!r) return null;
        return (
          <G key={l.id}>
            <Path d={pathOf(r.points)} fill="none" stroke={cl.muted} strokeWidth={1.8} strokeLinejoin="round" markerEnd="url(#fc-arrow)" />
            {r.label ? <SvgText x={r.label.x} y={r.label.y} fontSize={11} fontWeight="700" fontFamily={svgFont} fill={cl.text} textAnchor={r.label.anchor}>{r.label.text}</SvgText> : null}
          </G>
        );
      })}
      {chart.symbols.map((s) => (
        <SymbolShape key={s.id} s={s} look={s.id === current ? "current" : s.id === selected ? "selected" : bad?.has(s.id) ? "bad" : undefined} />
      ))}
    </Svg>
  );
}

/** Where a symbol is touched: its own drag and its tap. These are the plain
 * responder props, as the app's other drags (labs/photosynthesis/kit.tsx),
 * not PanResponder, whose handlers are made once and outlive the props they
 * close over; these are made afresh each render. The finger's travel is
 * read from pageX and pageY, which do not move with the symbol. */
function SymbolHit({ s, scale, editable, label, selected, onTap, onDrag, onDrop, testID }: {
  s: Sym; scale: number; editable: boolean; label: string; selected: boolean; testID: string;
  onTap: () => void; onDrag: (dx: number, dy: number) => void; onDrop: (dx: number, dy: number) => void;
}) {
  const [grab, setGrab] = useState<{ x: number; y: number } | null>(null);
  const travel = (e: GestureResponderEvent) => (grab ? { dx: e.nativeEvent.pageX - grab.x, dy: e.nativeEvent.pageY - grab.y } : { dx: 0, dy: 0 });
  const touch = {
    onStartShouldSetResponder: () => editable,
    onMoveShouldSetResponder: () => editable,
    // A ScrollView round the lab must not take the drag away.
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => setGrab({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }),
    onResponderMove: (e: GestureResponderEvent) => { const { dx, dy } = travel(e); onDrag(dx, dy); },
    onResponderRelease: (e: GestureResponderEvent) => {
      const { dx, dy } = travel(e);
      setGrab(null);
      if (Math.hypot(dx, dy) < slop) onTap(); else onDrop(dx, dy);
    },
    onResponderTerminate: () => { setGrab(null); onDrag(0, 0); },
  };
  const { w, h } = sizeOf(s);
  return (
    <View {...touch} style={{ position: "absolute", left: (s.x - w / 2) * scale, top: (s.y - h / 2) * scale, width: w * scale, height: h * scale }}
      accessible accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }}
      accessibilityActions={[{ name: "activate" }]} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === "activate") onTap(); }}
      testID={testID} />
  );
}

export function FlowCanvas({ chart, onChange, locked, current, testID = "flow-canvas" }: {
  chart: Chart; onChange?: (c: Chart) => void; locked?: boolean; current?: string | null; testID?: string;
}) {
  const editable = Boolean(onChange) && !locked;
  const st = useSt();
  const colors = useColors();
  // The canvas's width on the screen; a phone's width until it is laid out.
  const [width, setWidth] = useState(330);
  const scale = width / canvasWidth;
  const [chosenId, setSelected] = useState<string | null>(null);
  const [armed, setArmed] = useState<Kind | null>(null);
  const [lineFrom, setJoining] = useState<{ from: string; branch?: Branch } | null>(null);
  // A symbol deleted, or a task started again, is no longer chosen.
  const selected = chosenId && symbolOf(chart, chosenId) ? chosenId : null;
  const joining = lineFrom && symbolOf(chart, lineFrom.from) ? lineFrom : null;
  const [said, setSaid] = useState<{ text: string; bad?: boolean } | null>(null);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);

  const change = (c: Chart) => onChange?.(c);
  const lineTo = (from: string, to: string, branch?: Branch) => {
    const r = join(chart, from, to, branch);
    setJoining(null);
    if (typeof r === "string") { setSaid({ text: r, bad: true }); return; }
    change(r);
    setSaid({ text: `${branch ? `${branch} line` : "Line"} drawn to ${nameOf(symbolOf(chart, to)!)}.` });
  };
  const tapSymbol = (id: string) => {
    tap();
    if (joining) { lineTo(joining.from, id, joining.branch); return; }
    if (armed) { setSaid({ text: "That place is taken by a symbol: tap an empty part of the canvas.", bad: true }); return; }
    setSelected(id);
    setSaid(null);
  };
  const tapCanvas = (x: number, y: number) => {
    if (armed) {
      const { chart: next, id } = addSymbol(chart, armed, x / scale, y / scale);
      change(next);
      setSelected(id);
      setSaid({ text: `${kindName[armed]} placed. Type its statement.` });
      setArmed(null);
      return;
    }
    if (joining) { setJoining(null); setSaid({ text: "No line drawn: tap a symbol for the line to go to." }); return; }
    setSelected(null);
  };

  const shown = drag ? moveSymbol(chart, drag.id, symbolOf(chart, drag.id)!.x + drag.dx / scale, symbolOf(chart, drag.id)!.y + drag.dy / scale) : chart;
  const height = (canvasHeight(shown, editable) * width) / canvasWidth;
  const bad = new Set(chart.symbols.filter((s) => s.text.trim() !== "" && !readSymbol(s).ok).map((s) => s.id));
  const chosen = selected ? symbolOf(chart, selected) : undefined;

  return (
    <View style={{ gap: 10 }}>
      {editable ? (
        <View style={st.palette} accessibilityLabel="Symbols">
          {palette.map((k) => (
            <Pressable key={k} onPress={() => {
              tap();
              if (armed === k) { setArmed(null); setSaid(null); return; }
              setArmed(k); setJoining(null); setSaid({ text: `Tap the canvas where the ${kindName[k].toLowerCase()} goes.` });
            }} style={[st.pal, armed === k && st.palOn]} accessibilityRole="button" accessibilityState={{ selected: armed === k }} testID={`pal-${k}`}>
              <SymbolIcon kind={k} />
              <Text style={[st.palText, armed === k && { color: colors.primary }]}>{kindName[k]}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {editable ? <Text style={[st.said, said?.bad && { color: colors.dangerFg }]} testID="flow-said" accessibilityLiveRegion="polite">{said?.text ?? ""}</Text> : null}
      <View style={[st.paper, armed && st.paperArmed, { height }]} onLayout={(e) => setWidth(Math.max(200, e.nativeEvent.layout.width - 2))}>
        <Pressable style={StyleSheet.absoluteFill} disabled={!editable} onPress={(e) => tapCanvas(e.nativeEvent.locationX, e.nativeEvent.locationY)}
          accessibilityLabel="Flowchart canvas" testID={testID} />
        <ChartArt chart={shown} width={width} current={current} selected={editable ? selected : null} bad={bad} editable={editable} />
        {shown.symbols.map((s) => (
          <SymbolHit key={s.id} s={s} scale={scale} editable={editable} selected={s.id === selected}
            testID={`${editable ? "sym" : `${testID}-sym`}-${symbolLabel(s)}${s.id === current ? " (now)" : ""}`}
            label={`${symbolLabel(s)}${s.id === current ? " (now)" : ""}`}
            onTap={() => tapSymbol(s.id)}
            onDrag={(dx, dy) => setDrag(dx === 0 && dy === 0 ? null : { id: s.id, dx, dy })}
            onDrop={(dx, dy) => { setDrag(null); change(moveSymbol(chart, s.id, s.x + dx / scale, s.y + dy / scale)); setSelected(s.id); }} />
        ))}
      </View>
      {editable && chosen ? (
        <SymbolPanel key={chosen.id} chart={chart} s={chosen} onChange={change} joining={joining}
          onJoin={(b) => { tap(); setJoining({ from: chosen.id, branch: b }); setArmed(null); setSaid({ text: `Tap the symbol the ${b ? `${b} line` : "line"} goes to.` }); }}
          onDelete={() => { change(removeSymbol(chart, chosen.id)); setSelected(null); setSaid({ text: `${kindName[chosen.kind]} deleted, with its lines.` }); }} />
      ) : null}
    </View>
  );
}

function SymbolPanel({ chart, s, onChange, joining, onJoin, onDelete }: {
  chart: Chart; s: Sym; onChange: (c: Chart) => void; joining: { from: string; branch?: Branch } | null; onJoin: (b?: Branch) => void; onDelete: () => void;
}) {
  const st = useSt();
  const t = useLabText();
  const colors = useColors();
  const read = readSymbol(s);
  const out = linesFrom(chart, s.id);
  const hint: Record<Kind, string> = { terminal: "START or STOP", process: "SUM = A + B", io: "INPUT A, B  or  PRINT SUM", decision: "A > B?", connector: "A" };
  const branches: (Branch | undefined)[] = s.kind === "decision" ? ["Yes", "No"] : [undefined];
  return (
    <View style={st.panel} accessibilityLabel={`The chosen symbol: ${aKind(s.kind)}`}>
      <Text style={st.fieldLabel}>Statement</Text>
      <TextInput style={[st.input, s.kind === "process" && { minHeight: 64, textAlignVertical: "top" }]} value={s.text} placeholder={hint[s.kind]} placeholderTextColor={colors.subtle} selectionColor={colors.primary}
        multiline={s.kind === "process"} autoCapitalize="characters" autoCorrect={false} spellCheck={false}
        onChangeText={(v) => onChange(setText(chart, s.id, v.replace(/[“”]/g, '"')))} accessibilityLabel="Statement" testID="flow-statement" />
      {!read.ok && s.text.trim() !== "" ? <Text style={st.error} testID="flow-statement-error">{read.says}</Text> : null}
      {out.map((l) => {
        const to = symbolOf(chart, l.to);
        const what = `${l.branch ? `${l.branch} line` : "Line"} to ${to ? nameOf(to) : "?"}`;
        return (
          <View key={l.id} style={st.out}>
            <Text style={[t.muted, { flex: 1 }]}>{what}</Text>
            <Button small icon="x" label="Remove" accessibilityLabel={`Remove the ${what}`} onPress={() => onChange(removeLine(chart, l.id))} />
          </View>
        );
      })}
      <View style={t.actions}>
        {branches.filter((b) => (b ? !out.some((l) => l.branch === b) : out.length === 0)).map((b) => (
          <Button key={b ?? "line"} small icon="arrowDown" kind={joining?.from === s.id && joining.branch === b ? "primary" : "outline"} label={b ? `${b} line` : "Line from here"}
            onPress={() => onJoin(b)} testID={`flow-${b ? b.toLowerCase() : "line"}`} />
        ))}
        <Button small icon="trash" label="Delete symbol" onPress={onDelete} testID="flow-delete" />
      </View>
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  palette: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  pal: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 42, paddingLeft: 4, paddingRight: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.card },
  palOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  palText: { color: colors.text, fontSize: 13.5, fontWeight: "600" },
  said: { color: colors.muted, fontSize: 14, lineHeight: 19, minHeight: 19 },
  paper: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, backgroundColor: colors.card, overflow: "hidden" },
  paperArmed: { borderColor: colors.primary, borderWidth: 2 },
  panel: { gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.well },
  fieldLabel: { color: colors.text, fontSize: 14, fontWeight: "700" },
  input: { minHeight: 44, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 10, backgroundColor: colors.input, paddingHorizontal: 12, paddingVertical: 8, color: colors.text, fontSize: 16, fontFamily: "monospace" },
  error: { color: colors.dangerFg, fontSize: 14, lineHeight: 19 },
  out: { flexDirection: "row", alignItems: "center", gap: 8 },
}));
