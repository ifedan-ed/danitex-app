// The drawing pad, full screen over the answer: a labelled biology drawing,
// a circuit, a graph sketch or a piece of apparatus, drawn with a finger or
// a stylus (an Apple Pencil or an Android stylus arrives as a touch). The
// page is the website's (model.ts), so a drawing made here opens there.
//
// Touch goes through React Native's own responder system on a plain view
// laid over the page, not a gesture library: no native module to add to
// the apps, and a view with no children reports where it was touched in its
// own coordinates, which the page's are a scale of. The pad keeps the
// responder until the finger lifts, so the answer's scroll view behind it
// never takes a stroke for a scroll.
//
// On graph paper (graph.ts) three more tools place things rather than draw
// them: Plot points puts a point on the nearest small-square corner, or
// picks one up to move it; Tangent puts a straight line's point on a
// joined curve (or a corner) and turns it with the finger, its gradient
// shown as it turns; and Axes moves the origin and shows the axes' names
// and scales. A small square is about 5 points across on a phone, so while
// a finger is down a magnifier above it shows the squares under it and the
// point's value or the tangent's gradient.
import { useRef, useState, type ReactNode } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type GestureResponderEvent, type LayoutChangeEvent } from "react-native";
import { StrokeSurface } from "@/components/StrokeSurface";
import { Modal } from "@/components/Modal";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path, Rect } from "react-native-svg";

import { Icon } from "@/components/Icon";
import { KeyboardRoom } from "@/components/KeyboardRoom";
import { Button, tap } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { useSidePadding } from "@/lib/page";
import { makeStyles, useColors } from "@/lib/theme";
import { DrawingSvg } from "./DrawingSvg";
import {
  addSet, canAddSet, currentJoin, loupeView, placeBegin, placeEnd, placeMove, readScale, readout, removeTangent, setAxes, setJoin, tangentPath,
  turnBegin, turnEnd, turnMove, turnReadout, type Placing, type Turning,
} from "./graph";
import {
  change, cleared, emptyDrawing, erase, finish, full, hasInk, redo, startHistory, tangents, undo, withPaper, worthKeeping, LIMITS, PAGE_H, PAGE_W, WIDTHS,
  type Background, type Drawing, type History, type Item, type Join,
} from "./model";
import { pictureOf } from "./picture";

export type Tool = "pen" | "eraser" | "line" | "rect" | "ellipse" | "arrow" | "text" | "point" | "tangent" | "axes";

const TOOLS: { tool: Tool; label: string }[] = [
  { tool: "pen", label: "Pen" }, { tool: "eraser", label: "Eraser" }, { tool: "line", label: "Line" }, { tool: "rect", label: "Rectangle" },
  { tool: "ellipse", label: "Circle" }, { tool: "arrow", label: "Arrow" }, { tool: "text", label: "Label" },
];
const GRAPH_TOOLS: { tool: Tool; label: string }[] = [
  { tool: "point", label: "Plot points" }, { tool: "tangent", label: "Tangent" }, { tool: "axes", label: "Axes" },
];
const PAPERS: { bg: Background; label: string; glyph: GlyphName }[] = [
  { bg: "grid", label: "Squared paper", glyph: "grid" }, { bg: "graph", label: "Graph paper", glyph: "graph" }, { bg: "plain", label: "Plain paper", glyph: "plain" },
];
const JOIN_BUTTONS: { j: Join | null; label: string; glyph: GlyphName }[] = [
  { j: null, label: "No join", glyph: "nojoin" }, { j: "curve", label: "Smooth curve", glyph: "curve" },
  { j: "line", label: "Straight lines", glyph: "lines" }, { j: "fit", label: "Line of best fit", glyph: "fit" },
];
// How near a finger must press to a plotted point to pick it up, in points.
const REACH = 22;
// The magnifier's size, in points, and how far above the finger it sits.
const LOUPE = 112;
const LOUPE_LIFT = 36;

// The eraser's reach, in page units: about a fingertip on a phone's page.
const ERASER = 14;
// A finger that moves less than this between reports has not moved: the
// points would only make the stroke longer.
const STEP = 1.5;

/** A small glyph for each tool, drawn here: the app's icon set has no line,
 * shape or eraser icons, and words would crowd a phone's toolbar. */
type GlyphName = Tool | "undo" | "redo" | "grid" | "plain" | "graph" | "nojoin" | "curve" | "lines" | "fit" | "plus" | "pan";
function Glyph({ name, color }: { name: GlyphName; color: string }) {
  const p = { stroke: color, strokeWidth: 2, fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      {name === "pen" ? <Path d="M4 20l4-1 11-11-3-3L5 16z" {...p} /> : null}
      {name === "eraser" ? <Path d="M8 20h12M5 15l9-9 5 5-9 9H8z" {...p} /> : null}
      {name === "line" ? <Path d="M5 19L19 5" {...p} /> : null}
      {name === "rect" ? <Rect x={4} y={6} width={16} height={12} {...p} /> : null}
      {name === "ellipse" ? <Circle cx={12} cy={12} r={8} {...p} /> : null}
      {name === "arrow" ? <Path d="M5 19L19 5M10 5h9v9" {...p} /> : null}
      {name === "text" ? <Path d="M5 6h10M10 6v12M14 15l6-6" {...p} /> : null}
      {name === "undo" ? <Path d="M9 6L4 11l5 5M4 11h10a6 6 0 0 1 0 12" {...p} /> : null}
      {name === "redo" ? <Path d="M15 6l5 5-5 5M20 11H10a6 6 0 0 0 0 12" {...p} /> : null}
      {name === "grid" ? <Path d="M4 4h16v16H4zM4 12h16M12 4v16" {...p} /> : null}
      {name === "plain" ? <Rect x={4} y={4} width={16} height={16} {...p} /> : null}
      {name === "graph" ? <Path d="M4 4v16h16M7 17c3-9 6-9 10-11" {...p} /> : null}
      {name === "point" ? <Path d="M7 7l10 10M17 7L7 17" {...p} /> : null}
      {name === "tangent" ? <Path d="M3 21Q12-3 21 21M2.1 19.2L12.9 4.8" {...p} /> : null}
      {name === "axes" ? <Path d="M12 3v18M3 12h18M9 6l3-3 3 3M18 9l3 3-3 3" {...p} /> : null}
      {name === "pan" ? <Path d="M8 13V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v7c0 4-2.5 7-6 7-2.5 0-4-1.2-5.5-3.5L4 13a1.5 1.5 0 0 1 2.5-1.6L8 13" {...p} /> : null}
      {name === "nojoin" ? <Path d="M6 15h.01M12 9h.01M18 13h.01" {...p} strokeWidth={3.5} /> : null}
      {name === "curve" ? <Path d="M4 18C8 4 16 4 20 18" {...p} /> : null}
      {name === "lines" ? <Path d="M4 18l5-9 5 5 6-9" {...p} /> : null}
      {name === "fit" ? <Path d="M4 19L20 5M7 13h.01M12 12h.01M15 7h.01" {...p} /> : null}
      {name === "plus" ? <Path d="M12 5v14M5 12h14" {...p} /> : null}
    </Svg>
  );
}

function ToolButton({ on, label, onPress, disabled, children, testID }: {
  on?: boolean; label: string; onPress: () => void; disabled?: boolean; children: React.ReactNode; testID?: string;
}) {
  const b = useBrand();
  const st = useSt();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ selected: !!on, disabled: !!disabled }} testID={testID}
      style={({ pressed }) => [st.tool, on && { backgroundColor: b.soft, borderColor: b.primary }, disabled && { opacity: 0.4 }, pressed && { opacity: 0.7 }]}>
      {children}
    </Pressable>
  );
}

export function DrawPad({ open, initial, picture, onDone, onCancel }: {
  open: boolean;
  /** The drawing to change, or null for a new one. */
  initial: Drawing | null;
  /** Make the PNG on Done: an exam answer or assignment work sends it; Prep
   * theory keeps the drawing on the phone and needs none. */
  picture: boolean;
  onDone: (drawing: Drawing, png: string | null) => void;
  onCancel: () => void;
}) {
  const insets = useSafeAreaInsets();
  const sides = useSidePadding();
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const [history, setHistory] = useState<History>(() => startHistory(initial ?? emptyDrawing()));
  const [tool, setTool] = useState<Tool>("pen");
  const [width, setWidth] = useState<number>(WIDTHS[1]);
  const [live, setLive] = useState<Item | null>(null);
  // The drawing as the eraser leaves it while the finger is still down.
  const [preview, setPreview] = useState<Drawing | null>(null);
  const [area, setArea] = useState({ w: 0, h: 0 });
  // A label waiting for its words: where it goes and what it points at.
  const [label, setLabel] = useState<{ p: [number, number]; l?: [number, number] } | null>(null);
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);
  // A point being placed or the axes being moved, while the finger is down.
  const [placing, setPlacing] = useState<Placing | null>(null);
  const placingRef = useRef<Placing | null>(null);
  // A tangent being turned, and the one chosen (the last turned or
  // tapped), which Remove tangent takes off.
  const [turning, setTurning] = useState<Turning | null>(null);
  const turningRef = useRef<Turning | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  // A word for the student when a press does nothing (no room for another
  // tangent), cleared by the next press.
  const [problem, setProblem] = useState<string | null>(null);
  // Pan: on a sheet larger than the screen (graph paper grown to a stem's
  // scale), a finger moves the sheet instead of drawing; any tool ends it.
  const [pan, setPan] = useState(false);
  const svg = useRef<Svg>(null);
  // The stroke being drawn and the drawing as the eraser leaves it, held
  // outside state too: touch events arrive faster than renders.
  const drawing = useRef<Item | null>(null);
  const erasing = useRef<Drawing | null>(null);

  // Opened again (another drawing, or the same one after a save): start
  // from what it is now.
  // Done while rendering, not in an effect, so the old drawing never shows
  // for a frame (React's "adjusting state when a prop changes").
  const [openedFor, setOpenedFor] = useState<[boolean, typeof initial]>(() => [false, initial]);
  if (openedFor[0] !== open || openedFor[1] !== initial) {
    setOpenedFor([open, initial]);
    if (open) {
    setHistory(startHistory(initial ?? emptyDrawing()));
    setTool(initial?.bg === "graph" ? "point" : "pen");
    setPan(false);
    setPlacing(null);
    setTurning(null);
    setChosen(null);
    setProblem(null);
    setLive(null);
    setLabel(null);
    setWords("");
    setBusy(false);
    }
  }

  const now = history.now;
  // An ordinary page fits the space left under the toolbar, 4:3 whichever
  // way the phone is held. A larger sheet is drawn at the same size per
  // square, so its squares are as easy to hit, and scrolls (with Pan).
  const big = now.w > PAGE_W || now.h > PAGE_H;
  const pageW = Math.max(0, Math.min(area.w, (area.h * PAGE_W) / PAGE_H)) * (now.w / PAGE_W);
  const scale = pageW > 0 ? now.w / pageW : 1;
  const at = (e: GestureResponderEvent): [number, number] => {
    const x = Math.max(0, Math.min(now.w, e.nativeEvent.locationX * scale));
    const y = Math.max(0, Math.min(now.h, e.nativeEvent.locationY * scale));
    return [x, y];
  };
  const tooFull = full(now);

  const start = (e: GestureResponderEvent) => {
    const [x, y] = at(e);
    setProblem(null);
    if (tool === "tangent") {
      const tr = turnBegin(now, x, y, REACH * scale);
      turningRef.current = tr;
      setTurning(tr);
      if (!tr) setProblem("This graph has as many tangents as it may hold.");
      else setChosen(tr.fresh ? null : tr.i);
      return;
    }
    if (tool === "point" || tool === "axes") {
      const pl = placeBegin(now, tool, x, y, REACH * scale);
      placingRef.current = pl;
      setPlacing(pl);
      return;
    }
    if (tool === "eraser") {
      erasing.current = erase(now, x, y, ERASER);
      setPreview(erasing.current);
      return;
    }
    if (tooFull) return;
    const it: Item = tool === "pen" ? { k: "pen", s: width, p: [x, y] }
      : tool === "text" ? { k: "text", s: 1.5, p: [x, y], t: "" }
      : { k: tool, s: width, p: [x, y, x, y] };
    drawing.current = it;
    setLive(it);
  };

  const move = (e: GestureResponderEvent) => {
    // A second finger (a palm, a pinch) is not a stroke.
    if ((e.nativeEvent.touches?.length ?? 1) > 1) return;
    const [x, y] = at(e);
    if (turningRef.current) {
      const next = turnMove(turningRef.current, x, y);
      if (next !== turningRef.current) {
        turningRef.current = next;
        setTurning(next);
      }
      return;
    }
    if (placingRef.current) {
      placingRef.current = placeMove(placingRef.current, x, y);
      setPlacing(placingRef.current);
      return;
    }
    if (tool === "eraser") {
      const next = erase(erasing.current ?? now, x, y, ERASER);
      if (next !== erasing.current) {
        erasing.current = next;
        setPreview(next);
      }
      return;
    }
    const it = drawing.current;
    if (!it) return;
    let next: Item;
    if (it.k === "pen") {
      const n = it.p.length;
      if (Math.hypot(x - it.p[n - 2], y - it.p[n - 1]) < STEP) return;
      next = { ...it, p: [...it.p, x, y] };
    } else if (it.k === "text") {
      next = { ...it, l: [x, y] };
    } else {
      next = { ...it, p: [it.p[0], it.p[1], x, y] };
    }
    drawing.current = next;
    setLive(next);
  };

  const end = () => {
    const tr = turningRef.current;
    if (tr) {
      turningRef.current = null;
      setTurning(null);
      const r = turnEnd(tr);
      setChosen(r.chosen);
      setHistory((h) => change(h, r.drawing));
      return;
    }
    const pl = placingRef.current;
    if (pl) {
      placingRef.current = null;
      setPlacing(null);
      const next = placeEnd(pl);
      setHistory((h) => change(h, next));
      return;
    }
    if (tool === "eraser") {
      const left = erasing.current;
      if (left) setHistory((h) => change(h, left));
      erasing.current = null;
      setPreview(null);
      return;
    }
    const it = drawing.current;
    drawing.current = null;
    setLive(null);
    if (!it) return;
    if (it.k === "text") {
      // A drag of a few units is a tap: a label with no leader line.
      const leader = it.l && Math.hypot(it.l[0] - it.p[0], it.l[1] - it.p[1]) > 12 ? (it.l as [number, number]) : undefined;
      setLabel({ p: [it.p[0], it.p[1]], l: leader });
      setWords("");
      return;
    }
    const done = finish(it);
    if (worthKeeping(done)) setHistory((h) => change(h, { ...h.now, items: [...h.now.items, done] }));
  };

  const placeLabel = () => {
    if (!label) return;
    const it = finish({ k: "text", s: 1.5, p: label.p, t: words, l: label.l });
    if (worthKeeping(it)) setHistory((h) => change(h, { ...h.now, items: [...h.now.items, it] }));
    setLabel(null);
    setWords("");
  };

  // Cancel, the close button or the phone's Back throws away only what was
  // drawn since the pad opened, so it asks first when anything was, as the
  // website's pad does; an untouched pad just closes.
  const askCancel = () => {
    if (busy) return;
    if (!history.past.length) { onCancel(); return; }
    Alert.alert("Discard this drawing?", undefined, [
      { text: "Keep drawing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: onCancel },
    ]);
  };

  const done = async () => {
    // Done is off on an empty page and while a label is being written (the
    // website's rule): an empty Done used to close as Cancel, which left an
    // opened drawing that had been rubbed out looking saved.
    if (busy || !hasInk(now) || label) return;
    setBusy(true);
    const png = picture ? await pictureOf(svg.current, now.w, now.h) : null;
    setBusy(false);
    if (picture && !png) return; // never more than the limit: kept on the pad to thin out
    onDone(now, png);
  };

  const paper = (bg: Background) => {
    setHistory((h) => change(h, withPaper(h.now, bg)));
    // On graph paper the axes come first: their scales are set before
    // anything is plotted, as on an exam's graph sheet.
    if (bg === "graph") setTool("axes");
    else if (tool === "point" || tool === "axes" || tool === "tangent") setTool("pen");
  };
  const pick = (t: Tool) => {
    setTool(t);
    setPan(false);
    setChosen(null);
    setProblem(null);
  };
  const graph = now.bg === "graph" ? now.g : undefined;
  const join = currentJoin(now);
  const page = placing?.drawing ?? turning?.drawing ?? preview ?? now;
  const drawsWidth = tool !== "eraser" && tool !== "text" && tool !== "point" && tool !== "axes" && tool !== "tangent";
  // The tangent chosen, while the tangent tool is out and it is still on
  // the page (Undo may have taken it), and the one to mark on the page.
  const picked = tool === "tangent" && chosen !== null && chosen < tangents(now) ? chosen : null;
  const marked = turning ? (turning.turned || !turning.fresh ? turning.i : null) : picked;

  const layout = (e: LayoutChangeEvent) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });

  return (
    <Modal visible={open} animationType="slide" onRequestClose={askCancel} supportedOrientations={["portrait", "landscape"]} statusBarTranslucent>
      <KeyboardRoom style={{ flex: 1 }}>
        <View style={[st.screen, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 8) }, sides]} testID="draw-pad">
          <View style={st.head}>
            <Pressable onPress={askCancel} style={st.headBtn} accessibilityRole="button" accessibilityLabel="Cancel" hitSlop={6} testID="draw-cancel">
              <Icon name="x" size={22} />
            </Pressable>
            <Text style={st.title} accessibilityRole="header">Drawing</Text>
            <Button small kind="primary" icon="check" label="Done" busy={busy} disabled={!hasInk(now) || !!label} onPress={() => void done()} testID="draw-done" />
          </View>
          <View style={st.bar}>
            {TOOLS.map(({ tool: t, label: l }) => (
              <ToolButton key={t} on={tool === t} label={l} onPress={() => pick(t)} testID={`draw-tool-${t}`}>
                <Glyph name={t} color={tool === t ? b.primary : colors.text} />
              </ToolButton>
            ))}
          </View>
          <View style={st.bar}>
            {WIDTHS.map((w) => (
              <ToolButton key={w} on={drawsWidth && width === w} disabled={!drawsWidth} label={w === WIDTHS[0] ? "Fine" : w === WIDTHS[1] ? "Medium" : "Bold"} onPress={() => setWidth(w)} testID={`draw-width-${w}`}>
                <View style={{ width: w * 2 + 2, height: w * 2 + 2, borderRadius: w + 1, backgroundColor: width === w ? b.primary : colors.text }} />
              </ToolButton>
            ))}
            <View style={st.gap} />
            <ToolButton label="Undo" disabled={!history.past.length} onPress={() => setHistory(undo)} testID="draw-undo"><Glyph name="undo" color={colors.text} /></ToolButton>
            <ToolButton label="Redo" disabled={!history.future.length} onPress={() => setHistory(redo)} testID="draw-redo"><Glyph name="redo" color={colors.text} /></ToolButton>
            <ToolButton label="Clear" disabled={!hasInk(now)} onPress={() => setHistory((h) => change(h, cleared(h.now)))} testID="draw-clear">
              <Icon name="trash" size={20} color={colors.text} />
            </ToolButton>
          </View>
          <View style={st.bar}>
            {PAPERS.map((p) => (
              <ToolButton key={p.bg} on={now.bg === p.bg} label={p.label} onPress={() => paper(p.bg)} testID={`draw-paper-${p.bg}`}>
                <Glyph name={p.glyph} color={now.bg === p.bg ? b.primary : colors.text} />
              </ToolButton>
            ))}
            {graph ? <View style={st.gap} /> : null}
            {graph ? GRAPH_TOOLS.map(({ tool: t, label: l }) => (
              <ToolButton key={t} on={tool === t} label={l} onPress={() => pick(t)} testID={`draw-tool-${t}`}>
                <Glyph name={t} color={tool === t ? b.primary : colors.text} />
              </ToolButton>
            )) : null}
            {graph && big ? (
              <ToolButton on={pan} label="Pan" onPress={() => setPan((v) => !v)} testID="draw-pan">
                <Glyph name="pan" color={pan ? b.primary : colors.text} />
              </ToolButton>
            ) : null}
            {picked !== null ? (
              <ToolButton label="Remove tangent" onPress={() => { setHistory((h) => change(h, removeTangent(h.now, picked))); setChosen(null); }} testID="draw-tangent-remove">
                <Icon name="trash" size={20} color={colors.text} />
              </ToolButton>
            ) : null}
            {graph ? JOIN_BUTTONS.map((o) => (
              <ToolButton key={o.label} on={join === o.j} label={o.label} onPress={() => setHistory((h) => change(h, setJoin(h.now, o.j)))} testID={`draw-join-${o.j ?? "none"}`}>
                <Glyph name={o.glyph} color={join === o.j ? b.primary : colors.text} />
              </ToolButton>
            )) : null}
            {graph ? (
              <ToolButton label="New set of points" disabled={!canAddSet(now)} onPress={() => setHistory((h) => change(h, addSet(h.now)))} testID="draw-set-add">
                <Glyph name="plus" color={colors.text} />
              </ToolButton>
            ) : null}
          </View>
          {graph && tool === "axes" ? (
            <View style={st.axes}>
              <AxisFields axis="x" name={graph.lx} scale={graph.x} onChange={(c) => setHistory((h) => change(h, setAxes(h.now, c)))} />
              <AxisFields axis="y" name={graph.ly} scale={graph.y} onChange={(c) => setHistory((h) => change(h, setAxes(h.now, c)))} />
            </View>
          ) : null}
          {label ? (
            <View style={st.labelRow}>
              <TextInput value={words} onChangeText={setWords} autoFocus maxLength={LIMITS.label} placeholder="Label" placeholderTextColor={colors.subtle}
                onSubmitEditing={placeLabel} returnKeyType="done" style={st.labelInput} accessibilityLabel="Label" testID="draw-label" />
              <Button small kind="primary" label="Add" onPress={placeLabel} disabled={!words.trim()} testID="draw-label-add" />
              <Pressable onPress={() => setLabel(null)} hitSlop={6} accessibilityRole="button" accessibilityLabel="Cancel label" style={st.headBtn}>
                <Icon name="x" size={20} />
              </Pressable>
            </View>
          ) : problem ? <Text style={[st.hint, { color: colors.warnFg }]}>{problem}</Text>
            : tooFull ? <Text style={[st.hint, { color: colors.warnFg }]}>This drawing is full.</Text>
            : tool === "text" ? <Text style={st.hint}>Drag from the label to the part.</Text> : null}
          <View style={st.area} onLayout={layout} testID="draw-area">
            {pageW > 0 ? (
              <Sheet big={big} pan={pan} origin={now.g?.o} pageW={pageW} pageH={(pageW * now.h) / now.w} unit={pageW / now.w} area={area}>
              {/* The magnifier is beside the page, not in it: the page
                  clips to its rounded corners, and the magnifier may stand
                  above. */}
              <View style={{ width: pageW, height: (pageW * now.h) / now.w }}>
                <View style={[st.page, { width: pageW, height: (pageW * now.h) / now.w }]}>
                  <DrawingSvg ref={svg} drawing={page} width={pageW} live={live} />
                  {/* The pad's own marks, in an Svg of their own over the
                      page, since the picture is made from the page's Svg:
                      the chosen tangent under a pale band, and a turning
                      one's line right across the page, as a ruler. */}
                  {marked !== null || turning?.guide ? (
                    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} viewBox={`0 0 ${now.w} ${now.h}`} testID="draw-tangent-marks">
                      {marked !== null ? <Path d={tangentPath(page, marked)} stroke={b.primary} strokeOpacity={0.25} strokeWidth={9} strokeLinecap="round" fill="none" /> : null}
                      {turning?.guide ? <Path d={turning.guide} stroke={b.primary} strokeOpacity={0.6} strokeWidth={1.5} fill="none" /> : null}
                    </Svg>
                  ) : null}
                  {/* The stroke is the pad's alone: on Android a native pan, so the page's scroll view never takes it (StrokeSurface). */}
                  <StrokeSurface style={StyleSheet.absoluteFill} testID="draw-surface" pointerEvents={pan ? "none" : "auto"} onStart={start} onMove={move} onEnd={end} />
                </View>
                {placing ? (
                  <Placed drawing={placing.drawing} at={placing.page} pageW={pageW}
                    text={placing.tool === "point" ? readout(placing.value[0], placing.value[1]) : null} />
                ) : null}
                {turning ? <Placed drawing={turning.drawing} at={turning.page} pageW={pageW} text={turnReadout(turning)} guide={turning.guide} /> : null}
              </View>
              </Sheet>
            ) : null}
          </View>
        </View>
      </KeyboardRoom>
    </Modal>
  );
}

// The page, and for a sheet larger than the screen two scroll views, one
// each way, that move only with Pan on (a finger otherwise draws), opened
// on the graph's origin.
function Sheet({ big, pan, origin, pageW, pageH, unit, area, children }: {
  big: boolean; pan: boolean; origin: number[] | undefined; pageW: number; pageH: number; unit: number; area: { w: number; h: number }; children: ReactNode;
}) {
  const ox = origin ? Math.max(0, origin[0]! * unit - area.w / 2) : 0;
  const oy = origin ? Math.max(0, origin[1]! * unit - area.h / 2) : 0;
  if (!big) return <>{children}</>;
  return (
    <ScrollView style={{ width: area.w, height: area.h }} scrollEnabled={pan} contentOffset={{ x: 0, y: oy }} testID="draw-sheet-v"
      showsVerticalScrollIndicator>
      <ScrollView horizontal scrollEnabled={pan} contentOffset={{ x: ox, y: 0 }} testID="draw-sheet-h" showsHorizontalScrollIndicator nestedScrollEnabled>
        <View style={{ width: pageW, height: pageH }}>{children}</View>
      </ScrollView>
    </ScrollView>
  );
}

// While a point is placed or a tangent turned: a magnifier above the
// finger (below it near the top of the page) showing the small squares the
// finger hides, a cross at the point, and the point's value on the graph
// or the tangent's gradient. `guide` is a turning tangent's line across
// the page, so the corner it passes through by the finger can be seen.
function Placed({ drawing: d, at, pageW, text, guide }: {
  drawing: Drawing; at: [number, number]; pageW: number; text: string | null; guide?: string;
}) {
  const b = useBrand();
  const st = useSt();
  const k = pageW / d.w;
  const [px, py] = at;
  const view = loupeView(at, d.w, d.h);
  const above = py * k > LOUPE + LOUPE_LIFT;
  const left = Math.max(-8, Math.min(pageW - LOUPE + 8, px * k - LOUPE / 2));
  const top = above ? py * k - LOUPE - LOUPE_LIFT : py * k + LOUPE_LIFT;
  return (
    <View pointerEvents="none" style={[st.placed, { left, top }]} testID="draw-loupe">
      <View style={[st.loupe, { borderColor: b.primary }]}>
        <DrawingSvg drawing={d} width={LOUPE} view={view}>
          {guide ? <Path d={guide} stroke={b.primary} strokeWidth={1} fill="none" /> : null}
          <Path d={`M${px - 14} ${py}H${px + 14}M${px} ${py - 14}V${py + 14}`} stroke={b.primary} strokeWidth={1} fill="none" />
        </DrawingSvg>
      </View>
      {text ? <Text style={st.readout} testID="draw-readout">{text}</Text> : null}
    </View>
  );
}

// An axis's name and its scale as the units one big square stands for,
// kept when typing ends, so Undo steps back a whole change.
function AxisFields({ axis, name, scale, onChange }: {
  axis: "x" | "y"; name: string; scale: number; onChange: (c: { x?: number; y?: number; lx?: string; ly?: string }) => void;
}) {
  const colors = useColors();
  const st = useSt();
  const [nameText, setNameText] = useState(name);
  const [scaleText, setScaleText] = useState(String(scale));
  // A new name or scale from outside (Undo, another drawing) replaces what
  // is typed, adjusted while rendering rather than in an effect.
  const [given, setGiven] = useState({ name, scale });
  if (given.name !== name || given.scale !== scale) {
    setGiven({ name, scale });
    if (given.name !== name) setNameText(name);
    if (given.scale !== scale) setScaleText(String(scale));
  }
  const bad = readScale(scaleText) === null;
  const keep = () => {
    const n = readScale(scaleText);
    if (n === null) setScaleText(String(scale));
    onChange(axis === "x" ? { x: n ?? scale, lx: nameText } : { y: n ?? scale, ly: nameText });
  };
  return (
    <View style={st.axis}>
      <Text style={st.axisName}>{axis} axis</Text>
      <TextInput value={nameText} onChangeText={setNameText} onEndEditing={keep} onSubmitEditing={keep} maxLength={LIMITS.axisLabel}
        style={[st.field, { width: 64 }]} accessibilityLabel={`${axis} axis name`} testID={`draw-${axis}-name`} returnKeyType="done" />
      <TextInput value={scaleText} onChangeText={setScaleText} onEndEditing={keep} onSubmitEditing={keep} keyboardType="decimal-pad"
        style={[st.field, { width: 56, textAlign: "right" }, bad && { borderColor: colors.danger }]}
        accessibilityLabel={`${axis} per square`} testID={`draw-${axis}-scale`} returnKeyType="done" />
      <Text style={st.axisUnit}>per square</Text>
    </View>
  );
}

// The page is paper in both schemes (model.ts PAPER and INK, which
// DrawingSvg draws with): a drawing is a picture handed in, so it looks the
// same to the teacher on the website, in the PNG and in light or dark here.
// Only the pad around it (toolbars, fields) follows the scheme.
const useSt = makeStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  head: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8, paddingVertical: 6 },
  headBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, color: colors.text, fontSize: 18, fontWeight: "800" },
  bar: { flexDirection: "row", flexWrap: "wrap", gap: 6, paddingHorizontal: 10, paddingBottom: 6, alignItems: "center" },
  gap: { flex: 1, minWidth: 4 },
  tool: {
    width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card,
    alignItems: "center", justifyContent: "center",
  },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingBottom: 6 },
  labelInput: { flex: 1, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 10, paddingHorizontal: 12, height: 44, fontSize: 16, color: colors.text, backgroundColor: colors.card },
  hint: { color: colors.muted, fontSize: 13.5, paddingHorizontal: 12, paddingBottom: 6 },
  area: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  axes: { flexDirection: "row", flexWrap: "wrap", gap: 12, paddingHorizontal: 10, paddingBottom: 6 },
  axis: { flexDirection: "row", alignItems: "center", gap: 6 },
  axisName: { color: colors.text, fontSize: 14, fontWeight: "700" },
  axisUnit: { color: colors.muted, fontSize: 13.5 },
  field: { height: 40, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 10, paddingHorizontal: 8, fontSize: 16, color: colors.text, backgroundColor: colors.card },
  placed: { position: "absolute", width: LOUPE, alignItems: "center", gap: 4 },
  loupe: { width: LOUPE, height: LOUPE, borderRadius: LOUPE / 2, borderWidth: 2, overflow: "hidden", backgroundColor: colors.paper },
  // A dark tag under the magnifier, over the white page: on paper in both
  // schemes, so its colours are fixed too.
  readout: { backgroundColor: "#1f2328", color: "#fff", fontSize: 13, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, overflow: "hidden", fontVariant: ["tabular-nums"] },
  page: { borderRadius: 4, overflow: "hidden", borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.paper },
}));
