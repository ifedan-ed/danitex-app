// The graphing mode on the phone: the website's (web/src/calc/Graph.tsx)
// with the same mathematics (expr.ts and graph.ts, through logic.ts),
// drawn with react-native-svg rather than a canvas. A list of lines, each
// with its colour and a hide toggle, above the graph: equations and
// inequalities in x and y (circles too), sliders for a line's letters,
// tables with a fit and its r², a value beside a sum. A line is typed as
// maths, as on the website (components/mathfield, MathLive): a fraction
// stacks and a power rises, with the calculator's maths keys under the
// sheet (MathKeys.tsx) in place of the phone's keyboard. One finger drags,
// two pinch, a tap shows the point there (a zero, a turning point, a
// crossing, a table's point, or the line under the finger), which follows
// its lines as they change and goes when one is removed or hidden
// (graph.ts, follow); the buttons zoom and fit the view to what is drawn
// (graph.ts, fitPlots), as a new table does, and as a new line the
// window hardly shows does unless the view was moved (autoFit.ts). The
// list scrolls inside the sheet; the graph under it always shows whole.
// Its angle unit is the graph's own (state.angle, Rad to start; CalcSheet.tsx has
// the switch).
//
// Speed: the list is compiled once when it changes; a gesture moves a view
// held in a ref and redraws at most once per animation frame, at the
// apps' coarser quality (graph.ts, coarse: SVG costs more per shape than
// a canvas), and the marks are worked out when things are still, not on
// every frame.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type GestureResponderEvent, type LayoutChangeEvent,
} from "react-native";
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { Icon } from "@/components/Icon";
import { MathField, type MathFieldHandle } from "@/components/mathfield/MathField";
import { tap } from "@/components/ui";
import { makeStyles, useColors, useScheme, type Scheme } from "@/lib/theme";
import {
  addFit, addLine, addSliders, addTable, allMarks, coarse, coords, fieldShortcuts, fitPlots, follow, formatValue, fromLatex, homeView, latexFor, lineHint,
  moveSlider, niceStep, pan, pick, plotAll, removeLine, setCell, setLine, setTableHead, shapeOf, sliderLine, sliderOf, stepText, tableExpression, tableFor,
  tappedOf, tickLabel, toGraph, toPx, view0, zoomAt, type FitKind, type GraphLine, type GraphState, type SliderSpec, type Mark, type Plot, type Shape, type Size, type Tapped, type View as GraphView_,
} from "./logic";
import { labelPlace, needsFit } from "./autoFit";
import { pinchFactor } from "./gesture";
import { headText } from "./tableText";

// The website's six line colours (calc.css), and its grid and axes, for
// each scheme: the light set is too dark to read on the dark card, so dark
// has the website's lighter set. A line's colour is its identity (the
// swatch beside it), so they are the graph's own and not theme tokens.
const lineSets: Record<Scheme, readonly string[]> = {
  light: ["#1f6fd1", "#c2410c", "#15803d", "#9333ea", "#b91c6b", "#0e7490"],
  dark: ["#6aa8ff", "#ff9a62", "#5fd08a", "#c79bff", "#ff7eb6", "#4fd1e3"],
};
const graphInk: Record<Scheme, { grid: string; axis: string }> = {
  light: { grid: "rgba(20,32,26,0.08)", axis: "rgba(20,32,26,0.55)" },
  dark: { grid: "rgba(230,240,235,0.09)", axis: "rgba(230,240,235,0.55)" },
};

/** The six line colours for the scheme on screen. */
export function lineColours(scheme: Scheme): readonly string[] {
  return lineSets[scheme];
}

const nothing: Plot = { kind: "empty" };
// One empty list, so "no marks yet" keeps the same identity between renders.
const noMarks: Mark[] = [];

/** The line being typed in: its field, for the maths keys to type into
 * (CalcSheet.tsx shows them), and what a new line from the keys does. */
export type TypedLine = { field: MathFieldHandle; enter: () => void };

export function GraphView({ state, onState, onField, compact }: {
  state: GraphState;
  onState: (g: GraphState) => void;
  // The maths keys are up under the sheet: the graph is lower, so the
  // line being typed keeps its room on a small phone.
  compact?: boolean;
  // A line's field took the focus, or (null) gave it up.
  onField?: (f: TypedLine | null) => void;
}) {
  const colors = useColors();
  const st = useSt();
  const [size, setSize] = useState<Size>({ w: 0, h: 0 });
  // The graph's height: a fifth or so of the screen, so the list above it
  // keeps room inside the sheet's 55% (CalcSheet.tsx) on a small phone.
  const screenH = useWindowDimensions().height;
  const boxH = compact ? 110 : Math.round(Math.min(200, Math.max(140, screenH * 0.22)));
  // The shared starting view (graph0's, 40 pixels a unit, ±4.5 across a
  // phone) shown as the phone's home instead: −10 to 10 across.
  const home = useMemo(() => homeView({ w: size.w, h: size.h }), [size.w, size.h]);
  const wanted = state.view === view0 ? home : state.view;
  const [view, setView] = useState<GraphView_>(wanted);
  // The view put back from outside (Reset view, a fit's zoom): taken while
  // rendering, as React advises for state that follows a prop.
  const [given, setGiven] = useState(wanted);
  if (given !== wanted) {
    setGiven(wanted);
    setView(wanted);
  }
  const viewRef = useRef(view);
  const [chosen, setChosen] = useState<Tapped | null>(null);
  const frame = useRef<number | null>(null);

  // Every line read together (one may use what another defines); a hidden
  // line still defines, it only is not drawn.
  const plots = useMemo(() => plotAll(state.lines, state.angle), [state.lines, state.angle]);
  const shown = useMemo(() => plots.map((p, i) => (state.lines[i]?.hidden ? nothing : p)), [plots, state.lines]);
  // The point tapped follows its lines when the list changes, or goes with
  // them: worked out while rendering, as React advises for state that
  // follows a prop (the plots it was last placed on are kept beside it).
  const [placed, setPlaced] = useState(shown);
  if (placed !== shown) {
    setPlaced(shown);
    if (chosen) setChosen(follow(chosen, state.lines, shown, view, size));
  }
  // What the gesture handlers read: kept up to date after each render.
  const stateRef = useRef(state);
  const shownRef = useRef(shown);
  const sizeRef = useRef(size);
  // Each plot's shapes for this frame, also kept for a tap to search.
  const shapes = useMemo(() => (size.w > 0 ? shown.map((p) => shapeOf(p, view, size, coarse)) : []), [shown, view, size]);
  const shapesRef = useRef<(Shape | null)[]>([]);
  useEffect(() => {
    stateRef.current = state;
    shownRef.current = shown;
    sizeRef.current = size;
    shapesRef.current = shapes;
  });

  useEffect(() => {
    viewRef.current = given;
  }, [given]);
  // The marks for what is on screen, worked out a moment after the lines,
  // the size or the settled view last changed (a slider being dragged
  // finds them when it stops), never while a finger is moving.
  // Kept with what they were found for, so a change hides the old ones at
  // once (no clearing setState in the effect, which would render twice).
  const [found, setFound] = useState<{ shown: Plot[]; size: Size; given: GraphView_; list: Mark[] } | null>(null);
  const marks = found && found.shown === shown && found.size === size && found.given === given ? found.list : noMarks;
  // The plots the marks were found for: a tap before they are found again
  // after a change finds them itself (below), or a tap on a zero would be
  // taken as a point on the curve.
  const marksFor = useRef<Plot[] | null>(null);
  useEffect(() => {
    if (size.w === 0) return;
    const t = setTimeout(() => { marksFor.current = shown; setFound({ shown, size, given, list: allMarks(shown, given, size) }); }, 150);
    return () => clearTimeout(t);
  }, [shown, size, given]);
  useEffect(() => () => { if (frame.current !== null) cancelAnimationFrame(frame.current); }, []);

  const show = (v: GraphView_) => {
    viewRef.current = v;
    if (frame.current === null) {
      frame.current = requestAnimationFrame(() => {
        frame.current = null;
        setView(viewRef.current);
      });
    }
  };
  // A gesture over: the view goes to the page's state (and so the marks follow).
  const settle = () => onState({ ...stateRef.current, view: viewRef.current });
  // The learner has moved or zoomed the view since it was last reset or
  // fitted: a new line then never refits it (autoFit.ts).
  const moved = useRef(false);
  // A line typed or changed that the window hardly shows (y = 3x + 25 in
  // −10..10 by −5..5) fits the window to what is drawn, a moment after
  // typing pauses, unless the learner has moved the view. Not when the
  // graph first opens: the view it was left at stands.
  const lastShown = useRef(shown);
  const toCheck = useRef(false);
  const onStateRef = useRef(onState);
  useEffect(() => { onStateRef.current = onState; });
  useEffect(() => {
    if (lastShown.current !== shown) { lastShown.current = shown; toCheck.current = true; }
    if (!toCheck.current || size.w === 0) return;
    const t = setTimeout(() => {
      toCheck.current = false;
      if (moved.current || !needsFit(shown, viewRef.current, size)) return;
      const fit = fitPlots(shown, size);
      if (fit) onStateRef.current({ ...stateRef.current, view: fit });
    }, 600);
    return () => clearTimeout(t);
  }, [shown, size]);

  // One finger drags, two pinch; a touch that hardly moves is a tap. The
  // view's own responder events, so nothing is made during render.
  const last = useRef<{ x: number; y: number; d: number; n: number } | null>(null);
  const start = useRef<{ x: number; y: number; t: number; moved: boolean } | null>(null);
  const read = (e: GestureResponderEvent) => {
    const t = e.nativeEvent.touches;
    if (t.length >= 2) {
      const a = t[0]!, b = t[1]!;
      return { x: (a.locationX + b.locationX) / 2, y: (a.locationY + b.locationY) / 2, d: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY), n: 2 };
    }
    return { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY, d: 0, n: 1 };
  };
  const gestures = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
      const p = read(e);
      last.current = p;
      start.current = { x: p.x, y: p.y, t: e.nativeEvent.timestamp, moved: false };
    },
    onResponderMove: (e: GestureResponderEvent) => {
      const p = read(e);
      const before = last.current;
      last.current = p;
      if (!before || before.n !== p.n) return;
      let v = pan(viewRef.current, p.x - before.x, p.y - before.y);
      if (p.n === 2) v = zoomAt(v, sizeRef.current, pinchFactor(before.d, p.d), p.x, p.y);
      if (start.current && Math.hypot(p.x - start.current.x, p.y - start.current.y) > 6) start.current.moved = true;
      show(v);
    },
    onResponderRelease: (e: GestureResponderEvent) => {
      const s = start.current;
      start.current = null;
      last.current = null;
      if (s && !s.moved && e.nativeEvent.timestamp - s.t < 500) {
        const now = marksFor.current === shownRef.current ? marks : allMarks(shownRef.current, viewRef.current, sizeRef.current);
        const hit = pick(shownRef.current, now, viewRef.current, sizeRef.current, s.x, s.y, 28, shapesRef.current);
        setChosen(hit && tappedOf(hit, stateRef.current.lines));
        return;
      }
      moved.current = true;
      settle();
    },
  };

  const zoomBy = (f: number) => {
    tap();
    viewRef.current = zoomAt(viewRef.current, size, f, size.w / 2, size.h / 2);
    moved.current = true;
    settle();
  };
  // A state with its view fitted to what it draws (graph.ts, fitPlots): a
  // new table with its curve, a fit with its points, or Reset view. With
  // nothing to fit to, the home window.
  const fitted = (g: GraphState): GraphState => {
    moved.current = false;
    const drawn = plotAll(g.lines, g.angle).map((p, i) => (g.lines[i]?.hidden ? nothing : p));
    return { ...g, view: fitPlots(drawn, size) ?? homeView(size) };
  };

  // The list scrolls above the graph, which stays in view below it; a line
  // added at the end is scrolled to, its top at the top of the list: a new
  // table is taller than the list on a small phone, and scrolled to the
  // list's end it showed only its last row, its head out of sight.
  const list = useRef<ScrollView>(null);
  const count = useRef(state.lines.length);
  const lastId = state.lines[state.lines.length - 1]?.id;
  const toShow = useRef<number | null>(null);
  const grew = () => {
    if (state.lines.length > count.current && lastId === state.nextId - 1) toShow.current = lastId ?? null;
    count.current = state.lines.length;
  };
  // Where each row sits in the list, once laid out: the new one is scrolled to then.
  const rowLaidOut = (id: number) => (e: LayoutChangeEvent) => {
    if (toShow.current !== id) return;
    toShow.current = null;
    list.current?.scrollTo({ y: e.nativeEvent.layout.y, animated: true });
  };

  return (
    <View style={st.wrap}>
      <ScrollView ref={list} style={st.list} contentContainerStyle={st.listInner} keyboardShouldPersistTaps="handled" bounces={false}
        onContentSizeChange={grew} testID="graph-list">
      {state.lines.map((l, i) => (
        <View key={l.id} onLayout={rowLaidOut(l.id)}>
          <LineRow line={l} plot={plots[i]!} i={i} state={state} onState={onState} fitTo={fitted} onField={onField} />
        </View>
      ))}
      <View style={st.adds}>
        <Pressable onPress={() => { tap(); onState(addLine(state)); }} style={st.add} accessibilityRole="button" testID="graph-add">
          <Icon name="plus" size={16} color={colors.muted} />
          <Text style={st.addText}>Add</Text>
        </Pressable>
        <Pressable onPress={() => { tap(); onState(addTable(state)); }} style={st.add} accessibilityRole="button" testID="graph-add-table">
          <Icon name="grid" size={16} color={colors.muted} />
          <Text style={st.addText}>Table</Text>
        </Pressable>
      </View>
      </ScrollView>
      <View style={[st.box, { height: boxH }]} onLayout={(e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        {...gestures} testID="graph" accessibilityLabel="Graph">
        {size.w > 0 ? (
          <Drawing size={size} view={view} shapes={shapes} colours={state.lines.map((l) => l.colour)} marks={marks} chosen={chosen} />
        ) : null}
        {chosen ? <PointLabel view={view} size={size} x={chosen.x} y={chosen.y} /> : null}
        {/* Side by side on the short graph the maths keys leave: three in a
            column (122 points) ran past its 110 and cut Reset view in half. */}
        <View style={[st.tools, compact && st.toolsRow]}>
          <Tool icon="plus" label="Zoom in" onPress={() => zoomBy(1.5)} />
          <Tool text="−" label="Zoom out" onPress={() => zoomBy(1 / 1.5)} />
          <Tool icon="reset" label="Reset view" onPress={() => { tap(); setChosen(null); onState(fitted(state)); }} />
        </View>
      </View>
    </View>
  );
}

/** The point tapped's coordinates, beside it: it moves with the point as
 * the graph is dragged or zoomed, and goes while the point is out of view.
 * Pinned at the graph's top left, it stayed there while the point moved
 * away (iPhone test, 2026-11-21). */
function PointLabel({ view, size, x, y }: { view: GraphView_; size: Size; x: number; y: number }) {
  const st = useSt();
  const text = coords(x, y);
  // Its width, measured once drawn; a guess from the characters until then.
  const [width, setWidth] = useState(0);
  const at = labelPlace(view, size, x, y, width || text.length * 8 + 18);
  if (!at) return null;
  return (
    <Text style={[st.point, at]} testID="graph-point" pointerEvents="none"
      onLayout={(e) => { const w = Math.ceil(e.nativeEvent.layout.width); if (w !== width) setWidth(w); }}>{text}</Text>
  );
}

// ── One line of the list ───────────────────────────────────────────────

// m_1 as m₁, where a name is shown as text.
const subs: Record<string, string> = { 0: "₀", 1: "₁", 2: "₂", 3: "₃", 4: "₄", 5: "₅", 6: "₆", 7: "₇", 8: "₈", 9: "₉" };
const subscript = (name: string) => name.replace(/_(\d+)$/, (_m, d: string) => [...d].map((c) => subs[c] ?? c).join(""));

function LineRow({ line: l, plot: p, i, state, onState, fitTo, onField }: {
  line: GraphLine; plot: Plot; i: number; state: GraphState; onState: (g: GraphState) => void; fitTo: (g: GraphState) => GraphState;
  onField?: (f: TypedLine | null) => void;
}) {
  const colors = useColors();
  const st = useSt();
  const lines = lineColours(useScheme());
  const bad = p.kind === "error";
  const slider = p.kind === "value" && p.slider ? sliderLine(l.text) : null;
  const readout = p.kind === "value" && !p.slider ? formatValue(p.value) : null;
  const canTable = !l.table && p.kind === "curve" && p.rel === "=" && tableExpression(l.text, "x_1") !== null;
  // A new line under this one, from the latest state: the keys hold this
  // from when the field took the focus, many renders ago.
  const latest = useRef({ state, onState });
  useEffect(() => { latest.current = { state, onState }; });
  const enter = useCallback(() => latest.current.onState(addLine(latest.current.state, {}, l.id)), [l.id]);
  return (
    <View style={st.lineWrap}>
      <View style={[st.line, l.table && { alignItems: "flex-start" }]}>
        <Pressable onPress={() => { tap(); onState(setLine(state, l.id, { hidden: !l.hidden })); }} hitSlop={6}
          accessibilityRole="button" accessibilityLabel={l.hidden ? `Show line ${i + 1}` : `Hide line ${i + 1}`} testID={`graph-swatch-${i}`}
          style={[st.swatch, { borderColor: lines[l.colour] }, !l.hidden && { backgroundColor: lines[l.colour] }, l.table && { marginTop: 5 }]} />
        {l.table ? (
          <TableEditor line={l} plot={p} i={i} state={state} onState={onState} fitTo={fitTo} />
        ) : (
          <View style={st.field}>
            <MathField latex={latexFor(l)} label={`Line ${i + 1}`} placeholder={i === 0 ? lineHint : ""} bad={bad} dim={l.hidden}
              shortcuts={fieldShortcuts} testID={`graph-line-${i}`}
              // The line just added (Add, or a new line from the keys): typed in at once.
              autoFocus={l.id === state.nextId - 1 && l.text === "" && i > 0}
              // Read into the line's text by the website's reader, the LaTeX
              // kept beside it so the field shows the same structure again.
              onChange={(latex) => onState(setLine(state, l.id, { text: fromLatex(latex), latex }))}
              onEnter={enter} onFocus={(field) => onField?.({ field, enter })} onBlur={() => onField?.(null)}
              style={readout !== null ? { paddingRight: 80 } : undefined} />
            {readout !== null ? <Text style={st.readout} numberOfLines={1} testID={`graph-value-${i}`}>= {readout}</Text> : null}
          </View>
        )}
        {canTable ? (
          // The table, and the view fitted to it and its curve.
          <Pressable onPress={() => { tap(); onState(fitTo(tableFor(state, l.id))); }} hitSlop={8} accessibilityRole="button"
            accessibilityLabel={`Table for line ${i + 1}`} testID={`graph-table-for-${i}`}>
            <Icon name="grid" size={18} color={colors.muted} />
          </Pressable>
        ) : null}
        <Pressable onPress={() => onState(removeLine(state, l.id))} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove line ${i + 1}`}
          style={l.table ? { marginTop: 6 } : undefined}>
          <Icon name="x" size={18} color={colors.muted} />
        </Pressable>
      </View>
      {bad && p.missing?.length ? (
        <View style={st.under}>
          <Text style={st.underText}>add slider:</Text>
          {p.missing.map((m) => <Chip key={m} label={subscript(m)} testID={`graph-slider-add-${m}`} onPress={() => onState(addSliders(state, l.id, [m]))} />)}
          {p.missing.length > 1 ? <Chip label="all" testID="graph-slider-add-all" onPress={() => onState(addSliders(state, l.id, p.missing!))} /> : null}
        </View>
      ) : bad && l.text.trim() !== "" ? (
        <Text style={[st.under, st.error]}>{p.message}</Text>
      ) : null}
      {slider ? (
        <SliderRow value={slider.value} name={slider.name} spec={sliderOf(l, slider.value)} onMove={(v) => onState(moveSlider(state, l.id, v))}
          onSpec={(spec) => onState(setLine(state, l.id, { slider: spec }))} />
      ) : null}
      {p.kind === "fit" ? (
        <View style={st.under} testID={`graph-fit-${i}`}>
          {p.params.map((q) => <Text key={q.name} style={st.fitText}>{subscript(q.name)} = {formatValue(Number(q.value.toPrecision(6)))}</Text>)}
          <Text style={st.fitText}>r² = {formatValue(Number(p.r2.toPrecision(6)))}</Text>
        </View>
      ) : null}
    </View>
  );
}

function Chip({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) {
  const st = useSt();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" testID={testID} style={({ pressed }) => [st.chip, pressed && { opacity: 0.7 }]}>
      <Text style={st.chipText}>{label}</Text>
    </Pressable>
  );
}

// A slider under a line a = 2: a track the finger drags along, snapped to
// the step (graph.ts, moveSlider), its least and greatest either side and
// its step after, each typed over to change it, as on the website
// (web/src/calc/Graph.tsx SliderRow). React Native has no slider of its own
// any more; this one is a responder on a track.
function SliderRow({ value, name, spec, onMove, onSpec }: {
  value: number; name: string; spec: SliderSpec; onMove: (v: number) => void; onSpec: (s: SliderSpec) => void;
}) {
  const st = useSt();
  const line0 = lineColours(useScheme())[0];
  const width = useRef(0);
  const at = (x: number) => spec.min + (Math.min(Math.max(x, 0), width.current) / Math.max(1, width.current)) * (spec.max - spec.min);
  const frac = (value - spec.min) / (spec.max - spec.min);
  const n = subscript(name);
  // A range that would be empty or backwards, or a negative step, is
  // refused here as on the website; the box then shows what stands again
  // (the website leaves the refused number in it, which reads as taken).
  const set = (change: Partial<SliderSpec>): boolean => {
    const next = { ...spec, ...change };
    if (!(next.min < next.max && next.step >= 0)) return false;
    onSpec(next);
    return true;
  };
  return (
    <View style={st.slider}>
      <Bound value={spec.min} label={`Least ${n}`} onSet={(min) => set({ min })} testID={`graph-slider-min-${name}`} />
      <View style={st.track} onLayout={(e) => { width.current = e.nativeEvent.layout.width; }} testID={`graph-slider-${name}`}
        accessibilityRole="adjustable" accessibilityLabel={`Slider ${n}`} accessibilityValue={{ text: stepText(value, spec.step) }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => onMove(value + (e.nativeEvent.actionName === "increment" ? 1 : -1) * (spec.step || (spec.max - spec.min) / 100))}
        onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => onMove(at(e.nativeEvent.locationX))} onResponderMove={(e) => onMove(at(e.nativeEvent.locationX))}>
        <View style={st.rail} />
        <View style={[st.fill, { backgroundColor: line0, width: `${Math.max(0, Math.min(1, frac)) * 100}%` }]} />
        <View style={[st.thumb, { borderColor: line0, left: `${Math.max(0, Math.min(1, frac)) * 100}%` }]} />
      </View>
      <Bound value={spec.max} label={`Greatest ${n}`} onSet={(max) => set({ max })} testID={`graph-slider-max-${name}`} />
      <Text style={st.underText}>step</Text>
      <Bound value={spec.step} label={`Step of ${n}`} onSet={(step) => set({ step })} testID={`graph-slider-step-${name}`} />
    </View>
  );
}

// A small number box, taken when it is left or Return is pressed, never as
// it is typed: a half-typed −1 would otherwise narrow the slider at "−".
// Anything that is not a number, or is refused, puts back what stands.
function Bound({ value, label, onSet, testID }: { value: number; label: string; onSet: (v: number) => boolean; testID?: string }) {
  const st = useSt();
  const [text, setText] = useState(String(value));
  const [was, setWas] = useState(value);
  if (was !== value) { setWas(value); setText(String(value)); }
  const commit = () => {
    const v = Number(text.replace("−", "-"));
    if (!(text.trim() !== "" && Number.isFinite(v) && onSet(v))) setText(String(value));
  };
  return (
    <TextInput value={text} onChangeText={setText} onEndEditing={commit} onSubmitEditing={commit} keyboardType="numbers-and-punctuation"
      returnKeyType="done" autoCorrect={false} selectTextOnFocus style={st.boundBox} accessibilityLabel={label} testID={testID} />
  );
}

// A table: its two column names (the second may be worked out from the
// first, x_1^2, its cells then filled in) and its cells; the fits below
// write a regression line under it and bring the points into view.
function TableEditor({ line, plot, i, state, onState, fitTo }: {
  line: GraphLine; plot: Plot; i: number; state: GraphState; onState: (g: GraphState) => void; fitTo: (g: GraphState) => GraphState;
}) {
  const st = useSt();
  const t = line.table!;
  const worked = plot.kind === "points" ? plot.worked : undefined;
  const named = /^[a-z](_\w+)?$/i.test(t.y.trim());
  const fit = (kind: FitKind) => {
    const next = addFit(state, line.id, kind);
    onState(plot.kind === "points" && plot.xs.length ? fitTo(next) : next);
  };
  // Each cell is a box of fixed height with its text centred in it: a
  // TextInput given a lineHeight (as these once were) draws its text at the
  // bottom of the line on iOS, so the typed column sat half a row below the
  // worked one and the heads were cut in half by the row under them.
  return (
    <View style={st.table}>
      <View style={st.tableRow}>
        <HeadCell value={t.x} onChange={(v) => onState(setTableHead(state, line.id, 0, v))} label={`Table ${i + 1} first column`} testID={`graph-head-${i}-0`} />
        <HeadCell value={t.y} onChange={(v) => onState(setTableHead(state, line.id, 1, v))} label={`Table ${i + 1} second column`} testID={`graph-head-${i}-1`} />
      </View>
      {t.rows.map((r, k) => (
        <View key={k} style={st.tableRow}>
          <View style={st.cell}>
            <TextInput value={r[0]} onChangeText={(v) => onState(setCell(state, line.id, k, 0, v))} style={st.cellInput} keyboardType="numbers-and-punctuation"
              accessibilityLabel={`Table ${i + 1} row ${k + 1} first`} testID={`graph-cell-${i}-${k}-0`} />
          </View>
          {named ? (
            <View style={st.cell}>
              <TextInput value={r[1]} onChangeText={(v) => onState(setCell(state, line.id, k, 1, v))} style={st.cellInput} keyboardType="numbers-and-punctuation"
                accessibilityLabel={`Table ${i + 1} row ${k + 1} second`} testID={`graph-cell-${i}-${k}-1`} />
            </View>
          ) : (
            <View style={[st.cell, st.worked]}>
              <Text style={[st.cellText, st.workedText]} numberOfLines={1} testID={`graph-cell-${i}-${k}-1`}>{cellText(worked?.[k])}</Text>
            </View>
          )}
        </View>
      ))}
      {named ? (
        <View style={st.under0}>
          <Text style={st.underText}>Fit</Text>
          <Chip label="Linear" testID={`graph-fit-linear-${i}`} onPress={() => fit("linear")} />
          <Chip label="Quadratic" onPress={() => fit("quadratic")} />
          <Chip label="Exponential" onPress={() => fit("exponential")} />
        </View>
      ) : null}
    </View>
  );
}

// A column's head: its name as maths (tableText.ts, x_1 as x₁), shrunk to
// fit a long one; a tap gives the plain text to type in, as the website's
// head shows KaTeX until it has the focus.
function HeadCell({ value, onChange, label, testID }: { value: string; onChange: (v: string) => void; label: string; testID?: string }) {
  const st = useSt();
  const [typing, setTyping] = useState(false);
  return (
    <View style={[st.cell, st.head]}>
      {typing ? (
        <TextInput value={value} onChangeText={onChange} onBlur={() => setTyping(false)} onSubmitEditing={() => setTyping(false)} autoFocus
          style={[st.cellInput, st.headText]} autoCapitalize="none" autoCorrect={false} accessibilityLabel={label} testID={testID} />
      ) : (
        <Pressable onPress={() => setTyping(true)} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={st.headPress}>
          <Text style={[st.cellText, st.headText]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{headText(value)}</Text>
        </Pressable>
      )}
    </View>
  );
}

const cellText = (v: number | undefined) => (v === undefined || !Number.isFinite(v) ? "" : formatValue(Number(v.toPrecision(8))));

// A zoom or reset button over the graph: an icon, or a sign where the set has none.
function Tool({ icon, label, onPress, text }: { icon?: "plus" | "reset"; label: string; onPress: () => void; text?: string }) {
  const colors = useColors();
  const st = useSt();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [st.tool, pressed && { opacity: 0.7 }]}>
      {icon ? <Icon name={icon} size={16} color={colors.text} /> : <Text style={st.toolText}>{text}</Text>}
    </Pressable>
  );
}

// ── One frame ──────────────────────────────────────────────────────────

const path = (r: Float64Array, close = false) => {
  let d = `M${r[0]!.toFixed(1)} ${r[1]!.toFixed(1)}`;
  for (let k = 2; k < r.length; k += 2) d += `L${r[k]!.toFixed(1)} ${r[k + 1]!.toFixed(1)}`;
  return close ? `${d}Z` : d;
};

// As the website's paint(): grid, axes and numbers, each plot's shapes
// (graph.ts, shapeOf: lines, shading, dots), the marks and the point
// tapped. A plot's lines are one Path, its shading another, so ten plots
// stay a few dozen SVG elements however much they draw.
function Drawing({ size: s, view: v, shapes, colours, marks, chosen }: {
  size: Size; view: GraphView_; shapes: (Shape | null)[]; colours: number[]; marks: Mark[]; chosen: Tapped | null;
}) {
  const colors = useColors();
  const scheme = useScheme();
  const ink = graphInk[scheme];
  const lines = lineColours(scheme);
  // A grid step for each axis: a fitted view scales them apart (graph.ts, View).
  // Lines about 48 points apart on both: the phone's graph is under 200
  // points high, and at the website's 80 the home view's y had only ±5, at
  // the very edges, so no y number showed at all. One scale keeps square cells.
  const step = niceStep(v.scale, 48);
  const ystep = v.yScale === undefined ? step : niceStep(v.yScale, 48);
  const lo = toGraph(v, s, 0, s.h);
  const hi = toGraph(v, s, s.w, 0);
  const o = toPx(v, s, 0, 0);
  const xs: number[] = [];
  for (let x = Math.ceil(lo.x / step) * step; x <= hi.x; x += step) xs.push(x);
  const ys: number[] = [];
  for (let y = Math.ceil(lo.y / ystep) * ystep; y <= hi.y; y += ystep) ys.push(y);
  const ay = Math.min(s.h - 4, Math.max(12, o.py + 13));
  const ax = Math.min(s.w - 4, Math.max(4, o.px - 5));
  return (
    <Svg width={s.w} height={s.h}>
      <Rect x={0} y={0} width={s.w} height={s.h} fill={colors.card} />
      {xs.map((x) => <Line key={`gx${x}`} x1={toPx(v, s, x, 0).px} x2={toPx(v, s, x, 0).px} y1={0} y2={s.h} stroke={ink.grid} strokeWidth={1} />)}
      {ys.map((y) => <Line key={`gy${y}`} y1={toPx(v, s, 0, y).py} y2={toPx(v, s, 0, y).py} x1={0} x2={s.w} stroke={ink.grid} strokeWidth={1} />)}
      <Line x1={0} x2={s.w} y1={o.py} y2={o.py} stroke={ink.axis} strokeWidth={1} />
      <Line x1={o.px} x2={o.px} y1={0} y2={s.h} stroke={ink.axis} strokeWidth={1} />
      {/* A number is left off where it would be cut by the graph's edge. */}
      {xs.filter((x) => Math.abs(x) >= step / 2 && toPx(v, s, x, 0).px > 14 && toPx(v, s, x, 0).px < s.w - 14).map((x) => (
        <SvgText key={`lx${x}`} x={toPx(v, s, x, 0).px} y={ay} fontSize={10} fill={colors.muted} textAnchor="middle">{tickLabel(x, step)}</SvgText>
      ))}
      {ys.filter((y) => Math.abs(y) >= ystep / 2 && toPx(v, s, 0, y).py > 9 && toPx(v, s, 0, y).py < s.h - 8
        && Math.abs(toPx(v, s, 0, y).py + 4 - ay) > 11).map((y) => (
        <SvgText key={`ly${y}`} x={ax < 30 ? ax + 4 : ax} y={toPx(v, s, 0, y).py + 4} fontSize={10} fill={colors.muted} textAnchor={ax < 30 ? "start" : "end"}>{tickLabel(y, ystep)}</SvgText>
      ))}
      {shapes.map((sh, i) => {
        if (!sh) return null;
        const c = lines[colours[i] ?? 0];
        let shade = sh.fills.map((f) => path(f, true)).join("");
        const cells = sh.cells;
        if (cells) for (let k = 0; k < cells.length; k += 4) shade += `M${cells[k]!.toFixed(1)} ${cells[k + 1]}h${cells[k + 2]!.toFixed(1)}v${cells[k + 3]}h${(-cells[k + 2]!).toFixed(1)}Z`;
        const strokes = sh.lines.map((r) => path(r)).join("");
        const dots: number[] = sh.dots ? Array.from(sh.dots) : [];
        return (
          <G key={i}>
            {shade ? <Path d={shade} fill={c} fillOpacity={0.16} /> : null}
            {strokes ? <Path d={strokes} stroke={c} strokeWidth={2.25} fill="none" strokeLinejoin="round" strokeDasharray={sh.dashed ? "7 5" : undefined} /> : null}
            {dots.map((_, k) => (k % 2 === 0 ? <Circle key={`d${k}`} cx={dots[k]} cy={dots[k + 1]} r={4.5} fill={c} /> : null))}
          </G>
        );
      })}
      {marks.map((m, i) => {
        const q = toPx(v, s, m.x, m.y);
        return <Circle key={`m${i}`} cx={q.px} cy={q.py} r={3.5} fill={colors.card} stroke={colors.muted} strokeWidth={1.75} />;
      })}
      {chosen ? <Circle cx={toPx(v, s, chosen.x, chosen.y).px} cy={toPx(v, s, chosen.x, chosen.y).py} r={5} fill={colors.text} /> : null}
    </Svg>
  );
}

const useSt = makeStyles((colors) => ({
  // Shrinks with the sheet: the list gives way (scrolling), the graph keeps its height.
  wrap: { gap: 8, flexShrink: 1, minHeight: 0 },
  list: { flexGrow: 0, flexShrink: 1, minHeight: 48 },
  listInner: { gap: 8 },
  lineWrap: { gap: 4 },
  line: { flexDirection: "row", alignItems: "center", gap: 8 },
  swatch: { width: 24, height: 24, borderRadius: 12, borderWidth: 2 },
  field: { flex: 1, justifyContent: "center" },
  readout: { position: "absolute", right: 8, maxWidth: 76, paddingHorizontal: 6, borderRadius: 6, backgroundColor: colors.well, color: colors.muted, fontSize: 13, fontVariant: ["tabular-nums"], overflow: "hidden" },
  under: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginLeft: 32 },
  under0: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 4 },
  underText: { color: colors.muted, fontSize: 13 },
  error: { color: colors.danger, fontSize: 13 },
  chip: { minHeight: 28, minWidth: 30, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.well, alignItems: "center", justifyContent: "center" },
  chipText: { color: colors.text, fontSize: 13, fontWeight: "600" },
  fitText: { color: colors.text, fontSize: 13, fontVariant: ["tabular-nums"], marginRight: 6 },
  slider: { flexDirection: "row", alignItems: "center", gap: 8, marginLeft: 32 },
  boundBox: { minWidth: 38, height: 28, paddingHorizontal: 4, paddingVertical: 0, borderRadius: 6, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.well, color: colors.muted, fontSize: 12.5, fontVariant: ["tabular-nums"], textAlign: "center" },
  track: { flex: 1, height: 32, justifyContent: "center" },
  rail: { height: 4, borderRadius: 2, backgroundColor: colors.border },
  // The fill and the thumb take the first line colour inline (SliderRow).
  fill: { position: "absolute", left: 0, height: 4, borderRadius: 2 },
  thumb: { position: "absolute", width: 22, height: 22, marginLeft: -11, borderRadius: 11, backgroundColor: colors.card, borderWidth: 2 },
  table: { flex: 1 },
  tableRow: { flexDirection: "row" },
  // A cell is a box; its text or field fills it, centred, with no lineHeight
  // (see TableEditor).
  cell: { flex: 1, minWidth: 0, height: 34, justifyContent: "center", borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.card },
  cellInput: { height: 34, margin: 0, paddingVertical: 0, paddingHorizontal: 8, color: colors.text, fontSize: 15, fontVariant: ["tabular-nums"], textAlignVertical: "center", includeFontPadding: false },
  cellText: { paddingHorizontal: 8, color: colors.text, fontSize: 15, fontVariant: ["tabular-nums"], includeFontPadding: false },
  head: { backgroundColor: colors.well },
  headPress: { height: 34, justifyContent: "center" },
  headText: { fontWeight: "700" },
  worked: { backgroundColor: colors.well },
  workedText: { color: colors.muted },
  adds: { flexDirection: "row", gap: 8 },
  add: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", paddingVertical: 4, paddingHorizontal: 8, borderRadius: 8, borderWidth: 1, borderStyle: "dashed", borderColor: colors.border },
  addText: { color: colors.muted, fontSize: 14 },
  // Its height is set in GraphView (boxH), short enough that the sheet
  // keeps within 55% of the screen with room for the list.
  box: { flexShrink: 0, borderRadius: 12, borderWidth: 1, borderColor: colors.border, overflow: "hidden" },
  tools: { position: "absolute", right: 8, top: 8, gap: 6 },
  toolsRow: { flexDirection: "row" },
  tool: { width: 34, height: 34, borderRadius: 9, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  toolText: { color: colors.text, fontSize: 20, fontWeight: "700", marginTop: -2 },
  // Placed beside the point (PointLabel, autoFit.ts labelPlace).
  point: { position: "absolute", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, color: colors.text, fontVariant: ["tabular-nums"], fontSize: 14 },
}));
