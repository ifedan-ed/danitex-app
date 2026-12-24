// The mathematics bench (web/src/labs/GraphPaperBench.tsx): a sheet of graph
// paper at the scale the question sets. It shows the learner's own plotted
// points, sorted into the sheet's graphs and each joined as it asks (a
// smooth curve, or a line ruled through them) in its own colour with a key,
// and the tools a learner uses on paper: a ruler along y = k and one along
// x = k, pins, a straight edge through two points, a gradient triangle, a
// tangent ruler turned against a curve, the unit circle beside a sheet in
// degrees, and a zoom. Every tool sits where the learner puts it and the
// answers are read off the squares by eye: nothing here says where anything
// crosses, how long a side is or what a gradient comes to, on the screen or
// to a screen reader (each slider says only that it was moved by hand).
//
// On the phone the paper is also where points are plotted: a tap puts a
// cross on the nearest crossing of the small squares, a tap on a cross
// rubs it out (paperTap.ts). With Pin or Edge on, a tap places a pin or an
// end of the edge instead, where the finger put it. The tools sit in one
// row that scrolls sideways, and only the tools that are on show their
// controls under the paper, so the bench stays short.
import { useMemo, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from "react-native";
import { Circle, ClipPath, Defs, G, Line, Polygon, Polyline, Rect, Text as SvgText } from "react-native-svg";

import type { Practical } from "@/api/prep";
import { Icon, type IconName } from "@/components/Icon";
import { Button, Chip, tap as haptic } from "@/components/ui";
import { makeStyles, palettes, useColors } from "@/lib/theme";
import { plainMath } from "@/features/shared/plainMath";
import {
  along, curve, fit, heightAt, inDegrees, ordered, rules, sortInto, tangentEdge, through, triangle, type Edge, type GraphPaperLab, type PaperGraph,
} from "./graphPaper";
import { Drawing, Label, useKit } from "./kit";
import { marginsOf, paperSize, placeAt, pointAt, U } from "./paperTap";
import { Slide } from "./Slide";
import { UnitCircle } from "./UnitCircle";

type Point = { x: number; y: number };
type Graph = NonNullable<Practical["graph"]>;
type Tool = "h" | "v" | "pin" | "edge" | "tri" | "tan" | "circle" | "zoom";

// Graph paper stays paper in dark mode too: the sheet, its squares and what
// is drawn on it keep the light theme's colours, as a printed sheet would.
// Only the words and controls under it follow the scheme.
const pen = palettes.light;

const tidy = (v: number) => String(Number(v.toFixed(6))).replace("-", "−");
// Each graph of a sheet in its own colour, as pencils of two colours.
const inks = [pen.info, pen.danger, "#7b3fa0", "#1f6b4f"];
// The one graph of a sheet that names none: every point, one smooth curve.
const plain: PaperGraph[] = [{ label: "", column: 1, join: "curve" }];
const none: readonly (readonly string[])[] = [];
const MAX_PINS = 12;
// The tangent turns a quarter of a degree a step, up to 85° either way.
const TURN = 340;
// Zoomed, the paper is drawn this many times the bench's width and scrolls
// sideways under the finger.
const ZOOM = 2;

export function GraphPaperBench({ graph, lab, points, onTap, given = none, table = none }: {
  graph: Graph;
  lab: GraphPaperLab;
  points: readonly Point[];
  /** The practical's table as given, and the learner's entries: a sheet of
   * several graphs sorts the points by them (graphPaper.ts, sortInto). */
  given?: readonly (readonly string[] | null)[];
  table?: readonly (readonly string[])[];
  /** A tap on the paper, at the crossing nearest it; absent when locked. */
  onTap?: (p: Point) => void;
}) {
  const kit = useKit();
  const st = useSt();
  const colors = useColors();
  // The bench's own width (for the zoomed paper) and the paper's as drawn.
  const [room, setRoom] = useState(0);
  const [width, setWidth] = useState(0);
  const paperRef = useRef<View>(null);

  const xs = rules(graph.x.min, graph.x.max, lab.small_x);
  const ys = rules(graph.y.min, graph.y.max, lab.small_y);
  const squares = xs.length - 1;
  const ny = ys.length - 1;
  const w = squares * U;
  const h = ny * U;
  const size = paperSize(graph, lab);
  const M = marginsOf(graph);
  const px = (x: number) => M.left + ((x - graph.x.min) / lab.small_x) * U;
  const py = (y: number) => M.top + h - ((y - graph.y.min) / lab.small_y) * U;
  const x0 = px(Math.min(graph.x.max, Math.max(graph.x.min, 0)));
  const y0 = py(Math.min(graph.y.max, Math.max(graph.y.min, 0)));
  const named = (lab.graphs?.length ?? 0) > 0;
  const graphs = named ? lab.graphs! : plain;
  const several = graphs.length > 1;
  const degrees = inDegrees(graph.x.unit);
  const unit = degrees ? "°" : "";
  // Sorting and the splines run again only when the points or the table
  // change, not as a tool moves.
  const drawn = useMemo(() => {
    const inside = (p: Point) => p.x >= graph.x.min && p.x <= graph.x.max && p.y >= graph.y.min && p.y <= graph.y.max;
    const plotted = points.filter(inside);
    const sets = named ? sortInto(graphs, given, table, plotted) : [plotted];
    return graphs.map((g, k) => {
      const own = ordered(sets[k] ?? []);
      return { graph: g, points: own, line: g.join === "line" ? fit(own) : null, curve: g.join === "curve" ? curve(own) : [] };
    });
  }, [points, graph, graphs, named, given, table]);

  // The tools, each laid on or taken off from the row. The y-ruler is on
  // from the start, along the x-axis where there is one, as the first
  // bench's ruler was; the x-ruler stands on the y-axis (0° on a sheet in
  // degrees, so the unit circle starts level).
  const [on, setOn] = useState<Record<Tool, boolean>>({ h: true, v: false, pin: false, edge: false, tri: false, tan: false, circle: false, zoom: false });
  const toggle = (t: Tool) => setOn((o) => {
    const next = { ...o, [t]: !o[t] };
    // Pin and edge are what a tap on the paper does: one at a time.
    if (t === "pin" && next.pin) next.edge = false;
    if (t === "edge" && next.edge) next.pin = false;
    return next;
  });
  // The x-ruler steps a degree on a sheet in degrees, a small square on any other.
  const xStep = degrees ? 1 : lab.small_x;
  const nx = Math.round((graph.x.max - graph.x.min) / xStep);
  const xAt = (i: number) => Number((graph.x.min + i * xStep).toFixed(9));
  const yAt = (i: number) => Number((graph.y.min + i * lab.small_y).toFixed(9));
  const [iy, setIy] = useState(() => Math.round((Math.min(graph.y.max, Math.max(graph.y.min, 0)) - graph.y.min) / lab.small_y));
  const [ix, setIx] = useState(() => Math.round((Math.min(graph.x.max, Math.max(graph.x.min, 0)) - graph.x.min) / xStep));
  const ky = yAt(iy);
  const kx = xAt(ix);
  // The levels the practical gives (solve f(x) = k): the y-ruler is laid at
  // one with a press, and only then is its value named.
  const levels = lab.levels ?? [];
  const stepOf = (v: number) => Math.round((v - graph.y.min) / lab.small_y);
  const atLevel = levels.find((v) => stepOf(v) === iy);
  const [pins, setPins] = useState<Point[]>([]);
  const [edge, setEdge] = useState<Point[]>([]);

  // The tangent: which curve it touches, where (in x-ruler steps), and how
  // far it is turned from level.
  const curves = drawn.map((d, k) => ({ d, k })).filter(({ d }) => d.graph.join === "curve");
  const [touching, setTouching] = useState(0);
  const [ta, setTa] = useState(() => Math.round(nx / 2));
  const [turn, setTurn] = useState(0);
  const tanCurve = curves.find(({ k }) => k === touching) ?? curves[0];
  const tanY = tanCurve ? heightAt(tanCurve.d.curve, xAt(ta)) : null;
  const tangent = on.tan && tanCurve ? tangentEdge(tanCurve.d.curve, xAt(ta), turn / 4, lab.small_x, lab.small_y) : null;
  const ruled = edge.length === 2 ? through(edge[0]!, edge[1]!) : null;
  // The triangle rides on one of the straight edges on the paper: a ruled
  // graph, the tangent or the straight edge.
  const edges: { key: string; label: string; e: Edge }[] = [
    ...drawn.flatMap((d, k) => (d.line ? [{ key: `g${k}`, label: d.graph.label ? plainMath(d.graph.label) : "Line", e: d.line }] : [])),
    ...(tangent ? [{ key: "tan", label: "Tangent", e: tangent }] : []),
    ...(on.edge && ruled ? [{ key: "edge", label: "Edge", e: ruled }] : []),
  ];
  const [rides, setRides] = useState("");
  const ride = edges.find((e) => e.key === rides) ?? edges[0];
  const [tx, setTx] = useState(() => Math.round(squares / 4));
  const [run, setRun] = useState(() => Math.max(1, Math.round(squares / 4)));
  const corners = on.tri && ride ? triangle(ride.e, graph.x.min + tx * lab.small_x, Math.max(1, Math.min(run, squares - tx)) * lab.small_x) : null;

  // The tap's place on the paper, turned into the drawing's own units. A
  // phone gives it relative to the paper (locationX); the web build's
  // press event is the browser's, measured from whichever line was hit, so
  // there it is taken from the window against the paper's own box.
  const tapped = (e: GestureResponderEvent) => {
    if (width <= 0) return;
    let x = e.nativeEvent.locationX;
    let y = e.nativeEvent.locationY;
    const dom = e.nativeEvent as unknown as { clientX?: number; clientY?: number };
    const box = Platform.OS === "web" ? (paperRef.current as unknown as HTMLElement | null)?.getBoundingClientRect?.() : undefined;
    if (box && dom.clientX !== undefined && dom.clientY !== undefined) { x = dom.clientX - box.left; y = dom.clientY - box.top; }
    const scale = size.w / width;
    if (on.pin || on.edge) {
      // Where the finger put it, never moved onto anything drawn.
      const p = placeAt(x * scale, y * scale, graph, lab);
      if (!p) return;
      if (on.pin) setPins((ps) => [...ps, p].slice(-MAX_PINS));
      else setEdge((es) => (es.length >= 2 ? [p] : [...es, p]));
      return;
    }
    if (!onTap) return;
    const p = pointAt(x * scale, y * scale, graph, lab);
    if (p) onTap(p);
  };
  const tapping = !!onTap || on.pin || on.edge;

  // A straight edge drawn across the whole sheet; the sheet's clip trims it.
  const across = (e: Edge) => ({ x1: px(graph.x.min), y1: py(along(e, graph.x.min)), x2: px(graph.x.max), y2: py(along(e, graph.x.max)) });
  const plottedCount = drawn.reduce((s, d) => s + d.points.length, 0);
  const joinedAs = (d: (typeof drawn)[number]) => (d.line ? ", joined by a ruled line" : d.curve.length ? ", joined by a smooth curve" : "");
  const short = drawn.some((d) => d.points.length < (d.graph.join === "line" ? 2 : 3));
  const described = `Graph paper from x = ${tidy(graph.x.min)}${unit} to ${tidy(graph.x.max)}${unit} and y = ${tidy(graph.y.min)} to ${tidy(graph.y.max)}. ` +
    `One small square is ${lab.small_x}${unit} along x and ${lab.small_y} along y. ` +
    (several
      ? drawn.map((d) => `${plainMath(d.graph.label)}: ${d.points.length} point${d.points.length === 1 ? "" : "s"}${joinedAs(d)}.`).join(" ")
      : `${plottedCount} point${plottedCount === 1 ? "" : "s"} plotted${joinedAs(drawn[0]!)}.`) +
    // Where a ruler lies is never said (moved onto a crossing it would say
    // the answer); only a level the practical itself gives is named.
    (on.h ? (atLevel !== undefined ? ` A ruler lies along y = ${tidy(atLevel)}.` : " A ruler lies across the y-axis.") : "") +
    (on.v ? " A ruler stands across the x-axis." : "") +
    (pins.length ? ` ${pins.length} pin${pins.length === 1 ? "" : "s"} on the paper.` : "");
  const big = (r: { weight: string }) => (r.weight === "big" ? { stroke: "#7fb08d", strokeWidth: 1 } : r.weight === "mid" ? { stroke: "#a7cbb1", strokeWidth: 0.7 } : { stroke: "#d3e6d8", strokeWidth: 0.5 });
  const tools: { t: Tool; icon: IconName; label: string }[] = [
    { t: "h", icon: "rulerY", label: "y-ruler" },
    { t: "v", icon: "rulerX", label: "x-ruler" },
    { t: "pin", icon: "pin", label: "Pin" },
    { t: "edge", icon: "edge", label: "Edge" },
    { t: "tri", icon: "triangle", label: "Triangle" },
    ...(curves.length ? [{ t: "tan" as const, icon: "tangent" as const, label: "Tangent" }] : []),
    ...(degrees ? [{ t: "circle" as const, icon: "circle" as const, label: "Unit circle" }] : []),
    { t: "zoom", icon: "lens", label: "Zoom" },
  ];
  const leap = degrees ? 10 : 5;
  const zoomed = on.zoom && room > 0;

  const sheet = (
    <Pressable ref={paperRef} onPress={tapped} disabled={!tapping} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessibilityHint={on.pin ? "Tap to put a pin there" : on.edge ? "Tap two places to lay the edge through them"
        : onTap ? "Tap a crossing to plot a point there; tap a point to rub it out" : undefined}
      testID="graph-paper" style={zoomed ? { width: ZOOM * room } : undefined}>
      <Drawing w={size.w} h={size.h} label={described}>
        <Rect x={0} y={0} width={size.w} height={size.h} fill={pen.paper} />
        <Rect x={M.left} y={M.top} width={w} height={h} fill="#fbfdf9" />
        {xs.map((r) => <Line key={`x${r.value}`} x1={px(r.value)} x2={px(r.value)} y1={M.top} y2={M.top + h} {...big(r)} />)}
        {ys.map((r) => <Line key={`y${r.value}`} x1={M.left} x2={M.left + w} y1={py(r.value)} y2={py(r.value)} {...big(r)} />)}
        <Line x1={M.left} x2={M.left + w} y1={y0} y2={y0} stroke={pen.text} strokeWidth={1.3} />
        <Line x1={x0} x2={x0} y1={M.top} y2={M.top + h} stroke={pen.text} strokeWidth={1.3} />
        {xs.filter((r) => r.weight === "big" && r.value !== 0).map((r) => (
          <SvgText key={`xn${r.value}`} x={px(r.value)} y={y0 + 17 <= M.top + h + M.bottom ? y0 + 17 : y0 - 6} textAnchor="middle" fontSize={12} fill={pen.text}>{tidy(r.value)}{unit}</SvgText>
        ))}
        {ys.filter((r) => r.weight === "big" && r.value !== 0).map((r) => (
          <SvgText key={`yn${r.value}`} x={x0 - 5 >= 26 ? x0 - 5 : x0 + 30} y={py(r.value) + 4} textAnchor="end" fontSize={12} fill={pen.text}>{tidy(r.value)}</SvgText>
        ))}
        <SvgText x={M.left + w - 4} y={y0 - 6} textAnchor="end" fontSize={13} fontStyle="italic" fontWeight="700" fill={pen.text}>x</SvgText>
        <SvgText x={x0 + 7} y={M.top + 12} fontSize={13} fontStyle="italic" fontWeight="700" fill={pen.text}>y</SvgText>
        <Defs><ClipPath id="paper-sheet"><Rect x={M.left} y={M.top} width={w} height={h} /></ClipPath></Defs>
        <G clipPath="url(#paper-sheet)">
          {drawn.map((d, i) => (d.line ? (
            <Line key={i} {...across(d.line)} stroke={inks[i]} strokeWidth={1.6} testID={several ? `line-${i}` : "line"} />
          ) : d.curve.length > 0 ? (
            // A curve's points far off the paper are left out: the clip hides them anyway.
            <Polyline key={i} points={d.curve.filter((p) => p.y >= graph.y.min - lab.small_y * 5 && p.y <= graph.y.max + lab.small_y * 5).map((p) => `${px(p.x).toFixed(2)},${py(p.y).toFixed(2)}`).join(" ")}
              fill="none" stroke={inks[i]} strokeWidth={1.6} testID={several ? `curve-${i}` : "curve"} />
          ) : null))}
          {corners ? (
            <G testID="triangle">
              <Polygon points={corners.map((p) => `${px(p.x).toFixed(2)},${py(p.y).toFixed(2)}`).join(" ")} fill={pen.gold} opacity={0.16} />
              <Line x1={px(corners[0].x)} x2={px(corners[1].x)} y1={py(corners[0].y)} y2={py(corners[1].y)} stroke={pen.goldInk} strokeWidth={1.8} />
              <Line x1={px(corners[1].x)} x2={px(corners[2].x)} y1={py(corners[1].y)} y2={py(corners[2].y)} stroke={pen.goldInk} strokeWidth={1.8} />
            </G>
          ) : null}
          {tangent ? <Line {...across(tangent)} stroke={pen.text} strokeWidth={1.4} strokeDasharray="6 3" testID="tangent" /> : null}
          {on.edge && edge.length === 2 ? (ruled
            ? <Line {...across(ruled)} stroke={pen.muted} strokeWidth={1.2} testID="edge" />
            : <Line x1={px(edge[0]!.x)} x2={px(edge[0]!.x)} y1={M.top} y2={M.top + h} stroke={pen.muted} strokeWidth={1.2} testID="edge" />) : null}
        </G>
        {drawn.map((d, i) => d.points.map((p) => (
          <G key={`${i}:${p.x},${p.y}`}>
            <Line x1={px(p.x) - 4} x2={px(p.x) + 4} y1={py(p.y) - 4} y2={py(p.y) + 4} stroke={several ? inks[i] : pen.danger} strokeWidth={1.6} />
            <Line x1={px(p.x) - 4} x2={px(p.x) + 4} y1={py(p.y) + 4} y2={py(p.y) - 4} stroke={several ? inks[i] : pen.danger} strokeWidth={1.6} />
          </G>
        )))}
        {tangent && tanY !== null ? <Circle cx={px(xAt(ta))} cy={py(tanY)} r={2.5} fill={pen.card} stroke={pen.text} strokeWidth={1.2} /> : null}
        {on.edge ? edge.map((p, i) => <Rect key={i} x={px(p.x) - 3} y={py(p.y) - 3} width={6} height={6} fill={pen.card} stroke={pen.text} strokeWidth={1.2} />) : null}
        {on.h ? (
          <G testID="ruler">
            <Rect x={M.left} y={py(ky)} width={w} height={U * 3} fill={pen.gold} opacity={0.28} />
            <Line x1={M.left} x2={M.left + w} y1={py(ky)} y2={py(ky)} stroke={pen.goldInk} strokeWidth={1.2} />
          </G>
        ) : null}
        {on.v ? (
          <G testID="ruler-x">
            <Rect x={px(kx)} y={M.top} width={U * 3} height={h} fill={pen.gold} opacity={0.28} />
            <Line x1={px(kx)} x2={px(kx)} y1={M.top} y2={M.top + h} stroke={pen.goldInk} strokeWidth={1.2} />
          </G>
        ) : null}
        {pins.map((p, i) => (
          <G key={i} testID="pin">
            <Line x1={px(p.x)} x2={px(p.x) + 5} y1={py(p.y)} y2={py(p.y) - 9} stroke={pen.text} strokeWidth={1.3} />
            <Circle cx={px(p.x) + 5.5} cy={py(p.y) - 10} r={3.2} fill={pen.danger} stroke={pen.card} strokeWidth={1} />
            <Circle cx={px(p.x)} cy={py(p.y)} r={1.9} fill={pen.text} stroke={pen.card} strokeWidth={0.6} />
          </G>
        ))}
      </Drawing>
    </Pressable>
  );

  return (
    <View style={kit.bench} testID="paper-bench" onLayout={(e: LayoutChangeEvent) => setRoom(e.nativeEvent.layout.width)}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.tools} accessibilityRole="toolbar" accessibilityLabel="Tools">
        {tools.map(({ t, icon, label }) => (
          <Pressable key={t} onPress={() => { haptic(); toggle(t); }} accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on[t] }}
            style={({ pressed }) => [st.tool, on[t] && { borderColor: colors.primary, backgroundColor: colors.primarySoft }, pressed && { opacity: 0.8 }]}
            testID={`paper-tool-${t}`}>
            <Icon name={icon} size={18} color={on[t] ? colors.primary : colors.muted} />
            <Text style={[st.toolText, on[t] && { color: colors.primary }]}>{label}</Text>
          </Pressable>
        ))}
        {pins.length > 0 || edge.length > 0 ? (
          <Pressable onPress={() => { haptic(); setPins([]); setEdge([]); }} accessibilityRole="button" accessibilityLabel="Clear pins and edge" style={st.tool}>
            <Icon name="eraser" size={18} color={colors.muted} />
            <Text style={st.toolText}>Clear</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {zoomed ? <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator testID="paper-zoom">{sheet}</ScrollView> : sheet}

      {several ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }} accessibilityLabel="Key">
          {graphs.map((g, i) => (
            <View key={g.label} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <View style={{ width: 22, height: 3, borderRadius: 2, backgroundColor: inks[i] }} />
              <Text style={{ color: colors.text, fontSize: 15 }}>{plainMath(g.label)}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {short ? <Text style={kit.note}>{named ? "Plot your points to draw each graph." : "Plot at least three points and the curve through them is drawn."}</Text> : null}

      {on.h ? (
        <>
          <Slide id="lab-ruler" label="y-ruler" value={iy} max={ny} onChange={setIy} lessIcon="down" moreIcon="up"
            less="Ruler down one small square" more="Ruler up one small square" says="moved by hand" />
          {levels.length > 0 ? (
            <View style={st.chips} accessibilityLabel="Lay at">
              {levels.map((v) => <Chip key={v} label={`y = ${tidy(v)}`} on={atLevel === v} onPress={() => setIy(stepOf(v))} />)}
            </View>
          ) : null}
        </>
      ) : null}
      {on.v ? (
        <Slide id="lab-ruler-x" label="x-ruler" value={ix} max={nx} onChange={setIx}
          less={degrees ? "Ruler left one degree" : "Ruler left one small square"} more={degrees ? "Ruler right one degree" : "Ruler right one small square"}
          says="moved by hand" leap={leap} farLess={`Ruler left ${leap} ${degrees ? "degrees" : "small squares"}`} farMore={`Ruler right ${leap} ${degrees ? "degrees" : "small squares"}`} />
      ) : null}
      {on.h && on.v ? (
        <Button label="Pin the crossing" icon="pin" small onPress={() => setPins((ps) => [...ps, { x: kx, y: ky }].slice(-MAX_PINS))} style={{ alignSelf: "flex-start" }} />
      ) : null}
      {on.tan && tanCurve ? (
        <>
          {curves.length > 1 ? (
            <View style={st.choose}>
              <Label>Touching</Label>
              <View style={st.chips}>
                {curves.map(({ d, k }) => <Chip key={k} label={plainMath(d.graph.label)} on={tanCurve.k === k} onPress={() => setTouching(k)} />)}
              </View>
            </View>
          ) : null}
          <Slide id="lab-tangent" label="Tangent" value={ta} max={nx} onChange={setTa} less="Tangent a little left" more="Tangent a little right" says="moved by hand" leap={leap} />
          <Slide id="lab-turn" label="Turn" value={turn + TURN} max={2 * TURN} onChange={(v) => setTurn(v - TURN)} lessIcon="turnRight" moreIcon="turnLeft"
            less="Turn a little clockwise" more="Turn a little anticlockwise" says="turned by hand" leap={8} />
        </>
      ) : null}
      {on.tri ? (ride ? (
        <>
          {edges.length > 1 ? (
            <View style={st.choose}>
              <Label>Along</Label>
              <View style={st.chips}>
                {edges.map((e) => <Chip key={e.key} label={e.label} on={ride.key === e.key} onPress={() => setRides(e.key)} />)}
              </View>
            </View>
          ) : null}
          <Slide id="lab-tri-x" label="Slide" value={tx} max={squares - 1} onChange={setTx} less="Triangle a little left" more="Triangle a little right" says="slid by hand" leap={5} />
          <Slide id="lab-tri-run" label="Stretch" value={run} max={squares} onChange={(v) => setRun(Math.max(1, v))}
            less="Triangle a little narrower" more="Triangle a little wider" says="stretched by hand" leap={5} />
        </>
      ) : <Text style={kit.note}>Lay the triangle on a ruled line, the edge or the tangent.</Text>) : null}
      {on.circle ? <UnitCircle degrees={kx} /> : null}
      <Text style={kit.note}>{`Small square: ${lab.small_x}${unit} on x, ${lab.small_y} on y.`}</Text>
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  tools: { gap: 6, paddingVertical: 2 },
  tool: { flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  toolText: { color: colors.muted, fontSize: 14, fontWeight: "600" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choose: { gap: 6 },
}));
