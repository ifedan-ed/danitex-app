// The construction sheet on the phone (web/src/labs/ConstructionBench.tsx is
// the website's; construction.ts, copied from it, has the geometry): plain
// paper worked with a pencil, a ruler, compasses and a protractor. A line is
// drawn along the ruler, which lies with its zero where the pencil started,
// so its length is read on the ruler's own marks; the compasses are opened
// between two places and swung from a point; a point is marked where things
// cross. Lengths and angles are read off the drawn scales, magnified in the
// lens: the sheet never writes one out.
//
// Made for a finger, as the website's phone layout is: the instruments in
// two rows of three big buttons, Undo, Lift and Clear under them, then the sheet the full width,
// then what the instrument in hand needs. The lens is laid over the
// instrument rows while the Lens is in hand (under the sheet it would be
// under the hand, over it it would hide the figure, and as a strip of its
// own above the sheet it pushed the sheet down as it came and went), with
// Close beside it to take up the instrument in hand before. A press reaches a long way
// (it lands blind, under the fingertip); a finger already moving reaches
// only a little, steered by eye in the lens. The page does not scroll while
// a finger is on the sheet (components/ScrollHold.tsx).
//
// The guide is told exactly what the website tells it (guide.ts, the
// construction kind's events), at the same moments.
import { memo, useId, useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from "react-native";
import Svg, { Circle, ClipPath, Defs, G, Line as SvgLine, Path, Rect, Text as SvgText } from "react-native-svg";

import { Icon, type IconName } from "@/components/Icon";
import { useScrollHold } from "@/components/ScrollHold";
import { StrokeSurface } from "@/components/StrokeSurface";
import { tap } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import {
  along, aim, angleTo, defaultLabels, described, dist, figureOf, fromStored, givenItems, labelPlace, MAX_STROKES, nameAt, pencilEnd, PROTRACTOR_MM, RULER_MM, snap,
  sweepTo, toStored, TURN,
  type Arc, type ConstructionLab, type Figure, type Item, type Line, type Lying, type Protractor, type Pt, type Ruler,
} from "./construction";
import { pointed } from "./guide";
import { Pointed } from "./Pointed";
import type { BenchProps } from "./types";

type Tool = "pencil" | "ruler" | "compasses" | "point" | "protractor" | "look";
// The compasses as they stand: the needle's place, how far they are open,
// and the direction the pencil leg points.
interface Compasses { needle: Pt; r: number; at: number }
// What the finger is in the middle of, from the press to the lift (the
// website's Drag, less the pointer id: the sheet takes one finger).
interface Drag {
  pressed: Pt;
  from: Pt;
  // The last place the finger was: a lift is taken there, since a phone's
  // release event may not say where it was.
  last: Pt;
  moved: boolean;
  arcFrom: number;
  sweep: number;
  before: Compasses | null;
  // What is under the pencil now, kept here as well as on the screen: the
  // lift must commit the last stroke the finger made, whether or not the
  // screen has caught up with it.
  line: Line | null;
  arc: Arc | null;
  opened: number;
  // Where the press came down on the screen and on the sheet: a moving
  // finger is followed by how far it has gone on the screen, which every
  // platform reports the same way (the place under it is not, on the web
  // build, where it is measured from whatever the finger is over).
  page: { x: number; y: number };
}

// A finger's reach, in screen points (the website's REACH_PX.touch): a press
// lands blind and reaches far; a moving finger is steered by eye in the lens
// and reaches only a little (never less than `fineMm` on the paper), so the
// 7 cm mark of the ruler can be chosen though a point lies a centimetre off.
const REACH = { press: 22, fine: 8, fineMm: 2 };
// The lens shows this much of the sheet at least, in millimetres.
const LENS = { w: 30, h: 21 };
const LEG_MM = 72;
const WIDEST_MM = 130;
// A turn of the pencil leg smaller than this is a tap, not an arc.
const LEAST_SWEEP = (3 * Math.PI) / 180;
const deg = (rad: number) => (rad * 180) / Math.PI;
const f = (n: number) => n.toFixed(2);

// The paper, the graphite and the instruments keep their own colours in both
// schemes (the website's construction.css): things on the desk, not the page.
const paint = {
  paper: "#fbfaf4",
  ink: "#14171c",
  desk: "#e4e6e1",
  line: "#33373d",
  arc: "#4a4f57",
  point: "#23262b",
  chosen: "#0b6bcb",
  targetFill: "rgba(11, 107, 203, 0.14)",
  rulerBody: "rgba(246, 196, 83, 0.26)",
  rulerEdge: "rgba(138, 92, 8, 0.55)",
  rulerInk: "#5d4306",
  protBody: "rgba(120, 178, 232, 0.2)",
  protEdge: "rgba(22, 78, 130, 0.55)",
  protInk: "#123d66",
  leg: "#8a929c",
  grip: "#5b636d",
  needle: "#3a4048",
  lead: "#c98a1b",
};
const letterFont = Platform.select({ ios: "Georgia", android: "serif", default: "Georgia, 'Times New Roman', serif" });
const uiFont = Platform.OS === "web" ? "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" : undefined;

export function ConstructionBench({ lab, drawing, onDrawing, focus, onEvent }: BenchProps<ConstructionLab>) {
  const W = lab.width_cm * 10;
  const H = lab.height_cm * 10;
  const st = useSt();
  const colors = useColors();
  const hold = useScrollHold();
  const [tool, setTool] = useState<Tool>("pencil");
  // The drawing goes on from what the answer already keeps (read once, as
  // the sheet opens), and every change to it is handed up to be kept.
  const [items, setItemsOnly] = useState<readonly Item[]>(() => fromStored(drawing));
  const setItems = (next: readonly Item[]) => {
    setItemsOnly(next);
    onDrawing?.(toStored(next));
  };
  // Each drawing before the last change, for Undo.
  const [past, setPast] = useState<readonly (readonly Item[])[]>([]);
  const [ruler, setRuler] = useState<Ruler | null>(null);
  const [compasses, setCompasses] = useState<Compasses | null>(null);
  const [opening, setOpening] = useState(true);
  const [protractor, setProtractor] = useState<Protractor | null>(null);
  const [draft, setDraft] = useState<Line | Arc | null>(null);
  const [target, setTarget] = useState<Pt | null>(null);
  const [chosen, setChosen] = useState<Pt | null>(null);
  const [look, setLook] = useState<Pt>({ x: W / 2, y: H / 2 });
  const [width, setWidth] = useState(0);
  const drag = useRef<Drag | null>(null);
  const id = `construct${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  // The geometry of the drawing, worked out once per change to it, not on
  // every movement of the finger.
  // The figure the practical printed on the sheet, the pencil's, and both
  // together: the instruments meet the whole sheet; each layer is drawn in
  // its own hand, and Undo and Clear touch only the pencil's.
  const given = useMemo(() => givenItems(lab.given), [lab.given]);
  const printed = useMemo(() => figureOf(given), [given]);
  const pencilled = useMemo(() => figureOf(items), [items]);
  const fig = useMemo(() => figureOf([...given, ...items]), [given, items]);
  // A printed point keeps its letter, so that letter is not offered again.
  const taken = new Set(printed.labels.map((l) => l.text));
  const names = (lab.labels?.length ? lab.labels : defaultLabels).filter((n) => !taken.has(n));
  const canMark = lab.protractor === "draw";
  const hasProtractor = lab.protractor !== "none";

  const commit = (item: Item) => {
    // A full sheet takes no more: the answer could not keep it.
    if (items.length >= MAX_STROKES) return;
    setPast((p) => [...p, items]);
    setItems([...items, item]);
  };
  const undo = () => {
    const before = past[past.length - 1];
    if (!before) return;
    setItems(before);
    setPast(past.slice(0, -1));
    setChosen(null);
  };
  // Clearing the sheet can be undone like anything else drawn on it.
  const clear = () => {
    if (items.length > 0) {
      setPast((p) => [...p, items]);
      setItems([]);
    }
    setRuler(null);
    setProtractor(null);
    setCompasses(null);
    setOpening(true);
    setChosen(null);
  };
  const putAway = () => {
    setRuler(null);
    setProtractor(null);
  };
  // The instrument in hand before the Lens, taken up again when it is put away.
  const before = useRef<Tool>("pencil");
  const choose = (t: Tool) => {
    if (t === "look" && tool !== "look") before.current = tool;
    setTool(t);
    setChosen(null);
    setTarget(null);
  };

  // Screen points to millimetres of paper, and a finger's reach on it.
  const perMm = width > 0 ? width / W : 1;
  const reach = REACH.press / perMm;
  const fine = Math.max(REACH.fineMm, REACH.fine / perMm);
  const onSheet = (x: number, y: number): Pt => ({ x: Math.min(W, Math.max(0, x / perMm)), y: Math.min(H, Math.max(0, y / perMm)) });
  // Where a finger comes down, ringed when it is on something.
  const land = (p: Pt, r: number, lying: Lying = {}) => {
    const s = snap(p, fig, r, lying);
    setTarget(s.to === "free" ? null : s.p);
    return s;
  };

  // The finger's stroke is the sheet's alone (StrokeSurface: on Android a
  // native pan, so the page's scroll view never takes it), and the page's
  // scrolling is held for its length besides (an iPhone's scroll view pans
  // on its own).
  const down = (e: GestureResponderEvent) => {
    if (width <= 0) return;
    hold(true);
    const { locationX, locationY, pageX, pageY } = e.nativeEvent;
    const p = onSheet(locationX, locationY);
    const d: Drag = { pressed: p, from: p, last: p, moved: false, arcFrom: 0, sweep: 0, before: compasses, line: null, arc: null, opened: 0, page: { x: pageX, y: pageY } };
    if (tool === "pencil" || tool === "ruler") {
      // The ruler's zero goes where the finger comes down; it keeps the way
      // it was lying until the finger shows another.
      d.from = land(p, reach, tool === "pencil" ? { ruler, protractor: canMark ? protractor : null } : {}).p;
      setRuler({ zero: d.from, dir: ruler?.dir ?? 0 });
      // One measuring instrument at a time, as on a desk; a protractor that
      // marks angles off stays under the pencil, which draws to its marks.
      if (tool === "ruler" || !canMark) setProtractor(null);
    } else if (tool === "compasses" && opening) {
      d.from = land(p, reach, { ruler }).p;
      setCompasses({ needle: d.from, r: 0, at: compasses?.at ?? 0 });
    } else if (tool === "compasses" && compasses) {
      d.arcFrom = angleTo(compasses.needle, p);
    } else if (tool === "point") {
      d.from = land(p, reach, { ruler, protractor: canMark ? protractor : null }).p;
    } else if (tool === "protractor") {
      d.from = land(p, reach).p;
      setProtractor({ centre: d.from, dir: protractor?.dir ?? 0, flipped: protractor?.flipped ?? false });
      setRuler(null);
    }
    setLook(tool === "compasses" && !opening ? p : d.from);
    drag.current = d;
  };

  const move = (e: GestureResponderEvent) => {
    const d = drag.current;
    // A second finger (a palm, a pinch) is not part of the stroke.
    if (!d || (e.nativeEvent.touches?.length ?? 1) > 1) return;
    const p = onSheet(d.pressed.x * perMm + e.nativeEvent.pageX - d.page.x, d.pressed.y * perMm + e.nativeEvent.pageY - d.page.y);
    d.last = p;
    // A press that has not really gone anywhere is still a tap.
    if (!d.moved && dist(d.pressed, p) < fine && tool !== "look") return;
    d.moved = true;
    if (tool === "pencil") {
      const end = pencilEnd(d.from, p, fig, fine);
      d.line = dist(d.from, end) >= 1 ? { kind: "line", a: d.from, b: end } : null;
      if (d.line) setRuler({ zero: d.from, dir: angleTo(d.from, end) });
      setDraft(d.line);
      setTarget(null);
      setLook(end);
    } else if (tool === "ruler") {
      setRuler({ zero: d.from, dir: aim(d.from, p, fig, fine) });
      setTarget(null);
      setLook(p);
    } else if (tool === "compasses" && opening) {
      const s = land(p, fine, { ruler });
      const r = Math.min(WIDEST_MM, dist(d.from, s.p));
      const at = angleTo(d.from, s.p);
      d.opened = r;
      setCompasses({ needle: d.from, r, at });
      setLook(along(d.from, at, r));
    } else if (tool === "compasses" && d.before) {
      const { needle, r } = d.before;
      d.sweep = sweepTo(d.arcFrom, d.sweep, angleTo(needle, p));
      const at = d.arcFrom + d.sweep;
      d.arc = { kind: "arc", c: needle, r, from: d.arcFrom, sweep: d.sweep };
      setCompasses({ needle, r, at });
      setDraft(d.arc);
      setLook(along(needle, at, r));
    } else if (tool === "point") {
      setLook(land(p, fine, { ruler, protractor: canMark ? protractor : null }).p);
    } else if (tool === "protractor") {
      setProtractor({ centre: d.from, dir: aim(d.from, p, fig, fine), flipped: protractor?.flipped ?? false });
      setTarget(null);
      setLook(p);
    } else setLook(p);
  };

  const up = () => {
    const d = drag.current;
    hold(false);
    if (!d) return;
    drag.current = null;
    const p = d.last;
    setTarget(null);
    if (tool === "pencil") {
      if (d.line) {
        commit(d.line);
        onEvent?.("line");
      }
    } else if (tool === "ruler") {
      if (d.moved) onEvent?.("ruler");
    } else if (tool === "compasses" && opening) {
      // Compasses closed to nothing draw nothing: they stay as they were.
      if (d.opened < 2) setCompasses(d.before);
      else {
        setOpening(false);
        onEvent?.("radius");
      }
    } else if (tool === "compasses" && d.before) {
      if (d.arc && Math.abs(d.arc.sweep) >= LEAST_SWEEP) {
        commit(d.arc);
        onEvent?.(Math.abs(d.arc.sweep) >= TURN - 1e-6 ? "circle" : "arc");
      } else {
        // A tap: the needle is moved to the place tapped, the opening kept.
        const s = snap(p, fig, reach, { ruler });
        setCompasses(s.to === "free" ? d.before : { ...d.before, needle: s.p });
      }
    } else if (tool === "point") {
      // A tap lands blind; a point slid into place under the lens lands where it was put.
      const s = snap(p, fig, d.moved ? fine : reach, { ruler, protractor: canMark ? protractor : null });
      if (s.to !== "point") {
        commit({ kind: "point", p: s.p });
        onEvent?.(s.to === "crossing" ? "crossing" : "point");
      }
      setChosen(s.p);
    } else if (tool === "protractor") {
      onEvent?.("protractor");
    }
    setDraft(null);
  };

  const name = (text: string) => {
    // A printed point already has its letter.
    if (!chosen || nameAt(printed, chosen) !== undefined) return;
    commit({ kind: "label", p: chosen, text });
    onEvent?.("label");
  };

  // A point can be named once one is chosen, unless the practical printed it with its letter.
  const canName = !!chosen && nameAt(printed, chosen) === undefined;
  const tools: { tool: Tool; label: string; icon: IconName }[] = [
    { tool: "pencil", label: "Pencil", icon: "pencil" },
    { tool: "ruler", label: "Ruler", icon: "ruler" },
    { tool: "compasses", label: "Compasses", icon: "compasses" },
    { tool: "point", label: "Point", icon: "point" },
    ...(hasProtractor ? [{ tool: "protractor" as const, label: "Protractor", icon: "protractor" as const }] : []),
    { tool: "look", label: "Lens", icon: "lens" },
  ];
  // The lens is centred on what is being looked at, off the edge of the
  // sheet if need be: a mark at the very edge must still be in its middle.
  const lensBox = `${f(look.x - LENS.w / 2)} ${f(look.y - LENS.h / 2)} ${LENS.w} ${LENS.h}`;
  const scene = { W, H, printed, pencilled, whole: fig, ruler, protractor: hasProtractor ? protractor : null, draft, compasses: tool === "compasses" ? compasses : null, chosen, target };

  return (
    <View style={st.bench} testID="construction">
      {/* The instruments, with the lens laid over them while it is in hand:
          over the rows, not above the sheet, so the sheet never moves (on
          an Android phone, 2026-11-22, the lens pushed the sheet down about
          300 pixels and the next stroke landed off it). */}
      <View>
      <View style={st.tools} accessibilityRole="radiogroup" accessibilityLabel="Instrument"
        importantForAccessibility={tool === "look" ? "no-hide-descendants" : "auto"} accessibilityElementsHidden={tool === "look"}>
        {tools.map((t) => {
          const on = tool === t.tool;
          const ringed = pointed(focus, t.tool === "look" ? "lens" : t.tool);
          return (
            <Pressable key={t.tool} onPress={() => { tap(); choose(t.tool); }} accessibilityRole="radio" accessibilityLabel={t.label}
              accessibilityState={{ checked: on }} accessibilityHint={ringed ? "The step in hand is about this" : undefined}
              style={({ pressed }) => [st.tool, on && { backgroundColor: colors.primary }, ringed && st.ringed, pressed && !on && { backgroundColor: colors.pressed }]}
              testID={`tool-${t.tool}`}>
              <Icon name={t.icon} size={20} color={on ? colors.primaryFg : colors.muted} />
              <Text style={[st.toolText, on && { color: colors.primaryFg }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {tool === "look" ? (
        <View style={st.lensOver} testID="lens-over">
          <Pointed on={pointed(focus, "lens")} style={{ flex: 1, padding: 0 }}>
            <View style={st.lens} accessible accessibilityRole="image" accessibilityLabel="The sheet under the lens, magnified" testID="lens">
              <Svg width="100%" height="100%" viewBox={lensBox} preserveAspectRatio="xMidYMid slice">
                <Scene id={`${id}l`} {...scene} />
              </Svg>
            </View>
          </Pointed>
          <Key icon="x" caption="Close" label="Put the lens away" disabled={false} onPress={() => choose(before.current)} />
        </View>
      ) : null}
      </View>

      <View style={st.lensRow}>
        <View style={[st.keys, st.keysInRow]}>
          <Key icon="undo" caption="Undo" label="Undo" disabled={past.length === 0} onPress={undo} />
          <Key icon="hand" caption="Lift" label="Lift the ruler and protractor" disabled={!ruler && !protractor} onPress={putAway} />
          <Key icon="trash" caption="Clear" label="Clear the sheet" disabled={items.length === 0 && !ruler && !protractor && !compasses} onPress={clear} />
        </View>
      </View>

      <Pointed on={pointed(focus, "sheet")} style={{ padding: 0 }}>
        <View style={[st.sheet, { aspectRatio: W / H }]} testID="paper" onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
          accessible accessibilityRole="image" accessibilityLabel={described(items, lab)}>
          <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
            <Scene id={`${id}s`} {...scene} />
          </Svg>
          {/* The finger's surface over the drawing: a view with nothing in
              it, so the place under a press is measured from the sheet's
              own corner on every platform. */}
          <StrokeSurface style={StyleSheet.absoluteFill} testID="sheet" onStart={down} onMove={move} onEnd={up} />
        </View>
      </Pointed>

      {tool === "compasses" ? (
        <View style={st.pair} accessibilityRole="radiogroup" accessibilityLabel="Compasses">
          <Choice label="Set radius" on={opening} onPress={() => setOpening(true)} />
          <Choice label="Draw arc" on={!opening} disabled={!compasses} onPress={() => setOpening(false)} />
        </View>
      ) : null}
      {tool === "protractor" ? (
        <Pressable onPress={() => { tap(); if (protractor) setProtractor({ ...protractor, flipped: !protractor.flipped }); }} disabled={!protractor}
          accessibilityRole="button" accessibilityLabel="Turn the protractor over" accessibilityState={{ disabled: !protractor }}
          style={({ pressed }) => [st.wide, !protractor && { opacity: 0.45 }, pressed && { backgroundColor: colors.pressed }]}>
          <Icon name="turnOver" size={20} color={colors.text} />
          <Text style={st.wideText}>Turn over</Text>
        </Pressable>
      ) : null}
      {tool === "point" ? (
        <Pointed on={pointed(focus, "names")} style={{ padding: 0 }}>
          <View style={st.names} accessibilityRole="none" accessibilityLabel="Name the point" testID="names">
            {names.map((n) => {
              const on = !!chosen && nameAt(fig, chosen) === n;
              return (
                <Pressable key={n} onPress={() => { tap(); name(n); }} disabled={!canName} accessibilityRole="button"
                  accessibilityLabel={`Name the point ${n}`} accessibilityState={{ disabled: !canName, selected: on }}
                  style={({ pressed }) => [st.letter, on && { backgroundColor: colors.primary, borderColor: colors.primary }, !canName && { opacity: 0.45 },
                    pressed && !on && { backgroundColor: colors.pressed }]}>
                  <Text style={[st.letterText, on && { color: colors.primaryFg }]}>{n}</Text>
                </Pressable>
              );
            })}
          </View>
        </Pointed>
      ) : null}
    </View>
  );
}

// One of Undo, Lift and Clear: a square a finger can hit, its one-word
// caption under the icon (an icon alone left learners guessing), and its
// whole name for a screen reader.
function Key({ icon, caption, label, disabled, onPress }: { icon: IconName; caption: string; label: string; disabled: boolean; onPress: () => void }) {
  const st = useSt();
  const colors = useColors();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ disabled }} style={({ pressed }) => [st.key, disabled && { opacity: 0.45 }, pressed && { backgroundColor: colors.pressed }]}>
      <Icon name={icon} size={20} color={colors.text} />
      <Text style={st.keyText} numberOfLines={1} maxFontSizeMultiplier={1.15}>{caption}</Text>
    </Pressable>
  );
}

// One half of the compasses' Set radius / Draw arc.
function Choice({ label, on, disabled, onPress }: { label: string; on: boolean; disabled?: boolean; onPress: () => void }) {
  const st = useSt();
  const colors = useColors();
  return (
    <Pressable onPress={() => { if (!on) { tap(); onPress(); } }} disabled={disabled} accessibilityRole="radio" accessibilityLabel={label}
      accessibilityState={{ checked: on, disabled: !!disabled }}
      style={[st.choice, on && { backgroundColor: colors.card, borderColor: colors.borderStrong }, disabled && { opacity: 0.45 }]}>
      <Text style={[st.choiceText, on && { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

// Everything on the desk: the paper, the instruments lying on it, the
// drawing, the stroke under way, the compasses in hand, and the rings of a
// chosen point and of where a finger would land. Drawn twice, on the sheet
// and in the lens (react-native-svg cannot show one drawing in two places),
// so the parts that do not change as a finger moves are kept apart.
function Scene({ id, W, H, printed, pencilled, whole, ruler, protractor, draft, compasses, chosen, target }: {
  id: string; W: number; H: number; printed: Figure; pencilled: Figure; whole: Figure; ruler: Ruler | null; protractor: Protractor | null; draft: Line | Arc | null;
  compasses: Compasses | null; chosen: Pt | null; target: Pt | null;
}) {
  return (
    <>
      <Rect x={-400} y={-400} width={W + 800} height={H + 800} fill={paint.desk} />
      <Defs>
        <ClipPath id={`${id}-clip`}><Rect x={0} y={0} width={W} height={H} /></ClipPath>
      </Defs>
      <Rect x={0} y={0} width={W} height={H} fill={paint.paper} />
      <G clipPath={`url(#${id}-clip)`} fontFamily={uiFont}>
        {ruler ? <RulerView ruler={ruler} /> : null}
        {protractor ? <ProtractorView protractor={protractor} /> : null}
        <Drawing fig={printed} whole={whole} given />
        <Drawing fig={pencilled} whole={whole} />
        {draft ? <Stroke item={draft} testID="draft" /> : null}
        {compasses ? <CompassesView compasses={compasses} /> : null}
        {chosen ? <Circle cx={chosen.x} cy={chosen.y} r={2.6} fill="none" stroke={paint.chosen} strokeWidth={0.5} testID="chosen" /> : null}
        {target ? <Circle cx={target.x} cy={target.y} r={2.2} fill={paint.targetFill} stroke={paint.chosen} strokeWidth={0.35} /> : null}
      </G>
    </>
  );
}

// One stroke: pencil, or the ink of a printed figure. The testID says what
// it is, as the website's data-drawn.
function Stroke({ item, testID, given }: { item: Line | Arc; testID?: string; given?: boolean }) {
  if (item.kind === "line") {
    return <SvgLine x1={f(item.a.x)} y1={f(item.a.y)} x2={f(item.b.x)} y2={f(item.b.y)} stroke={given ? paint.ink : paint.line} strokeWidth={given ? 0.55 : 0.42}
      strokeLinecap="round" opacity={given ? 1 : 0.92} testID={testID ?? (given ? "given-line" : "drawn-line")} />;
  }
  const { c, r, from, sweep } = item;
  if (Math.abs(sweep) >= TURN - 1e-6) {
    return <Circle cx={f(c.x)} cy={f(c.y)} r={f(r)} fill="none" stroke={paint.arc} strokeWidth={0.3} opacity={0.85} testID={testID ?? "drawn-circle"} />;
  }
  const a = along(c, from, r);
  const b = along(c, from + sweep, r);
  return <Path d={`M ${f(a.x)} ${f(a.y)} A ${f(r)} ${f(r)} 0 ${Math.abs(sweep) > Math.PI ? 1 : 0} ${sweep > 0 ? 1 : 0} ${f(b.x)} ${f(b.y)}`}
    fill="none" stroke={paint.arc} strokeWidth={0.3} strokeLinecap="round" opacity={0.85} testID={testID ?? "drawn-arc"} />;
}

// One layer of the sheet: the printed figure, or the pencil's. Drawn again
// only when it changes, not each time an instrument or the lens moves over
// it. `whole` is everything on the sheet, so that a letter is written on
// the side of its point away from all of it.
const Drawing = memo(function Drawing({ fig, whole, given }: { fig: Figure; whole: Figure; given?: boolean }) {
  const kind = given ? "given" : "drawn";
  return (
    <G testID={given ? "given" : "drawing"}>
      {fig.arcs.map((a, i) => <Stroke key={`a${i}`} item={a} given={given} />)}
      {fig.lines.map((l, i) => <Stroke key={`l${i}`} item={l} given={given} />)}
      {fig.points.map((p, i) => <Circle key={`p${i}`} cx={f(p.x)} cy={f(p.y)} r={given ? 0.7 : 0.55} fill={paint.point} testID={`${kind}-point`} />)}
      {fig.labels.map((l) => {
        const at = labelPlace(whole, l.p);
        // Centred on its place: the font's middle is about a third of its size above the baseline.
        return (
          <SvgText key={l.text} x={f(at.x)} y={f(at.y + 1.6)} fill={paint.point} fontFamily={letterFont} fontStyle="italic" fontSize={4.6} textAnchor="middle"
            testID={`${kind}-label`}>{l.text}</SvgText>
        );
      })}
    </G>
  );
});

// A drawing kept with an answer, shown as it was left (the website's
// ConstructionDrawing): the sheet, the printed figure and the strokes, with
// no instruments and nothing to press. Nothing for an answer with no drawing.
export function ConstructionDrawing({ lab, figure, label = "The construction" }: { lab: ConstructionLab; figure: unknown; label?: string }) {
  const drawn = useMemo(() => fromStored(figure), [figure]);
  const given = useMemo(() => givenItems(lab.given), [lab.given]);
  const layers = useMemo(() => ({ given: figureOf(given), drawn: figureOf(drawn), whole: figureOf([...given, ...drawn]) }), [given, drawn]);
  if (drawn.length === 0) return null;
  const W = lab.width_cm * 10;
  const H = lab.height_cm * 10;
  return (
    <View style={[kept.sheet, { aspectRatio: W / H }]} accessible accessibilityRole="image" accessibilityLabel={`${label}. ${described(drawn, lab)}`} testID="kept-drawing">
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
        <Rect x={0} y={0} width={W} height={H} fill={paint.paper} />
        <G fontFamily={uiFont}>
          <Drawing fig={layers.given} whole={layers.whole} given />
          <Drawing fig={layers.drawn} whole={layers.whole} />
        </G>
      </Svg>
    </View>
  );
}
const kept = StyleSheet.create({
  sheet: { width: "100%", borderRadius: 4, overflow: "hidden", backgroundColor: paint.paper, borderWidth: 1, borderColor: "rgba(40, 34, 20, 0.16)" },
});

// The ruler's marks, one every millimetre, as one path.
const rulerMarks = Array.from({ length: RULER_MM + 1 }, (_, i) => `M${i} 0V${i % 10 === 0 ? 4.6 : i % 5 === 0 ? 3.3 : 2.1}`).join("");

// The ruler: 20 cm of clear plastic, its zero on the place it was laid
// from. Its body lies below its edge as the reader sees it, whichever way it
// points, and its numbers stay the right way up.
const RulerView = memo(function RulerView({ ruler }: { ruler: Ruler }) {
  const upright = Math.cos(ruler.dir) >= 0;
  const s = upright ? 1 : -1;
  return (
    <G transform={`translate(${f(ruler.zero.x)} ${f(ruler.zero.y)}) rotate(${f(deg(ruler.dir))})`} testID="ruler">
      <Rect x={-6} y={upright ? 0 : -26} width={RULER_MM + 12} height={26} rx={1.5} fill={paint.rulerBody} stroke={paint.rulerEdge} strokeWidth={0.25} />
      <Path d={rulerMarks} transform={upright ? undefined : "scale(1 -1)"} stroke={paint.rulerInk} strokeWidth={0.18} fill="none" />
      {Array.from({ length: RULER_MM / 10 + 1 }, (_, i) => (
        <SvgText key={i} x={i * 10} y={s * 8.6} transform={upright ? undefined : `rotate(180 ${i * 10} ${s * 7.6})`} fill={paint.rulerInk}
          fontSize={3.1} fontWeight="600" textAnchor="middle">{String(i)}</SvgText>
      ))}
      <SvgText x={-3} y={s * 14.5} transform={upright ? undefined : `rotate(180 -3 ${s * 13.5})`} fill={paint.rulerInk} fontSize={2.4} textAnchor="middle">cm</SvgText>
    </G>
  );
});

// The protractor's degree marks along its rim, as one path.
const degreeMarks = (s: number) => Array.from({ length: 181 }, (_, d) => {
  const a = (d * Math.PI) / 180;
  const inner = PROTRACTOR_MM - (d % 10 === 0 ? 4.6 : d % 5 === 0 ? 3.3 : 2);
  return `M${f(PROTRACTOR_MM * Math.cos(a))} ${f(s * PROTRACTOR_MM * Math.sin(a))}L${f(inner * Math.cos(a))} ${f(s * inner * Math.sin(a))}`;
}).join("");
const marksAbove = degreeMarks(-1);
const marksBelow = degreeMarks(1);

// The protractor: a semicircle of clear plastic with two scales, the outer
// from 0° on its 0° line and the inner from 180°, as a real one has, so the
// learner chooses the scale that starts at zero on their arm. The numbers
// stay upright on the page however it is turned.
const ProtractorView = memo(function ProtractorView({ protractor }: { protractor: Protractor }) {
  const s = protractor.flipped ? 1 : -1;
  const R = PROTRACTOR_MM;
  const turn = deg(protractor.dir);
  const number = (d: number, rho: number, shown: number, inner: boolean) => {
    const a = (d * Math.PI) / 180;
    const x = rho * Math.cos(a);
    // The two numbers on the 0° line itself are lifted clear of it.
    const y = s * (rho * Math.sin(a) + (d % 180 === 0 ? 2.6 : 0));
    const size = inner ? 2.2 : 2.7;
    return (
      <SvgText key={`${inner ? "i" : "o"}${d}`} x={f(x)} y={f(y + size * 0.35)} transform={`rotate(${f(-turn)} ${f(x)} ${f(y)})`} fill={paint.protInk}
        fontSize={size} fontWeight={inner ? "500" : "600"} opacity={inner ? 0.8 : 1} textAnchor="middle">{String(shown)}</SvgText>
    );
  };
  const tens = Array.from({ length: 19 }, (_, i) => i * 10);
  return (
    <G transform={`translate(${f(protractor.centre.x)} ${f(protractor.centre.y)}) rotate(${f(turn)})`} testID="protractor">
      <Path d={`M ${-R - 3} 0 H ${R + 3} V ${-s * 6} H ${-R - 3} Z M ${-R} 0 A ${R} ${R} 0 0 ${s < 0 ? 1 : 0} ${R} 0 Z`} fill={paint.protBody} fillRule="evenodd"
        stroke={paint.protEdge} strokeWidth={0.25} />
      <Path d={s < 0 ? marksAbove : marksBelow} stroke={paint.protInk} strokeWidth={0.16} fill="none" />
      <SvgLine x1={-R} x2={R} y1={0} y2={0} stroke={paint.protInk} strokeWidth={0.16} />
      <SvgLine x1={0} x2={0} y1={0} y2={s * 7} stroke={paint.protInk} strokeWidth={0.16} />
      <SvgLine x1={0} x2={0} y1={s * (R - 16)} y2={s * (R - 5)} stroke={paint.protInk} strokeWidth={0.16} opacity={0.5} />
      {tens.map((d) => number(d, R - 7.4, d, false))}
      {tens.map((d) => number(d, R - 12.4, 180 - d, true))}
    </G>
  );
});

// The compasses, seen from above: two legs from a hinge, the needle on its
// point and the pencil at the opening. The hinge keeps to the same side of
// the legs as they turn, so the compasses swing round without jumping.
function CompassesView({ compasses }: { compasses: Compasses }) {
  const { needle, r, at } = compasses;
  const tip = along(needle, at, r);
  const half = r / 2;
  const rise = Math.sqrt(Math.max(0, LEG_MM * LEG_MM - half * half));
  const mid = along(needle, at, half);
  const hinge = along(mid, at - Math.PI / 2, rise);
  const top = along(mid, at - Math.PI / 2, rise + 10);
  // The last few millimetres of each leg: the steel point, and the lead.
  const toward = (from: Pt, to: Pt, d: number): Pt => along(from, angleTo(from, to), d);
  const steel = toward(needle, hinge, 8);
  const lead = toward(tip, hinge, 9);
  const leg = (a: Pt, b: Pt, colour: string, w: number) => <SvgLine x1={f(a.x)} y1={f(a.y)} x2={f(b.x)} y2={f(b.y)} stroke={colour} strokeWidth={w} strokeLinecap="round" />;
  return (
    <G opacity={0.88} testID="compasses">
      {leg(hinge, top, paint.grip, 2.6)}
      {leg(hinge, steel, paint.leg, 1.7)}
      {leg(hinge, lead, paint.leg, 1.7)}
      {leg(steel, needle, paint.needle, 0.7)}
      {leg(lead, tip, paint.lead, 1.2)}
      <Circle cx={f(hinge.x)} cy={f(hinge.y)} r={2.6} fill={paint.grip} stroke={paint.needle} strokeWidth={0.4} />
    </G>
  );
}

const useSt = makeStyles((colors) => ({
  bench: { gap: 12 },
  tools: { flexDirection: "row", flexWrap: "wrap", gap: 4, padding: 4, borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: colors.card },
  // Two rows of three, icon over name: in one row of six "Compasses" and
  // "Protractor" are cut short on a phone. The lens strip only shows with
  // the Lens in hand, so the second row costs the sheet nothing.
  tool: { flexBasis: "31%", flexGrow: 1, height: 52, borderRadius: 10, alignItems: "center", justifyContent: "center", gap: 3, paddingHorizontal: 2 },
  toolText: { color: colors.muted, fontSize: 13, fontWeight: "600" },
  ringed: { borderWidth: 2, borderColor: colors.primary },
  lensRow: { flexDirection: "row", gap: 10, alignItems: "stretch" },
  // Laid over the instrument rows, exactly their height: the sheet below stays put.
  lensOver: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, flexDirection: "row", gap: 8, alignItems: "stretch", backgroundColor: colors.bg },
  lens: { flex: 1, height: "100%", borderRadius: 12, overflow: "hidden", backgroundColor: paint.desk, borderWidth: 1, borderColor: colors.borderStrong },
  keys: { justifyContent: "space-between", gap: 8 },
  // Without the lens the three keys stand in a row of their own, at the right.
  keysInRow: { flex: 1, flexDirection: "row", justifyContent: "flex-end" },
  key: { width: 56, height: 52, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, alignItems: "center", justifyContent: "center",
    gap: 2 },
  keyText: { color: colors.text, fontSize: 12, fontWeight: "600" },
  sheet: { width: "100%", borderRadius: 4, overflow: "hidden", backgroundColor: paint.paper, borderWidth: 1, borderColor: "rgba(40, 34, 20, 0.16)" },
  pair: { flexDirection: "row", gap: 4, padding: 4, borderRadius: 12, backgroundColor: colors.well },
  choice: { flex: 1, height: 46, borderRadius: 9, borderWidth: 1, borderColor: "transparent", alignItems: "center", justifyContent: "center" },
  choiceText: { color: colors.muted, fontSize: 15, fontWeight: "700" },
  wide: { height: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, flexDirection: "row", alignItems: "center",
    justifyContent: "center", gap: 8, paddingHorizontal: 16, alignSelf: "flex-start" },
  wideText: { color: colors.text, fontSize: 15.5, fontWeight: "700" },
  names: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  letter: { width: 48, height: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  letterText: { color: colors.text, fontSize: 21, fontStyle: "italic", fontFamily: letterFont },
}));

