// The drawing program on a phone (web/src/complabs/graphics/DrawApp.tsx):
// tools, the arranging commands, the page as wide as the screen, the
// chosen object's fill, outline, size and position, and the list of
// objects, on the website's vector drawing (vector.ts).
//
// A finger is the mouse: drag on the page to draw a shape from corner to
// corner (a tap alone makes one of a standard size), drag an object to
// move it, drag a corner handle to resize it. Shift and click, to choose
// several objects, is Add to selection and then taps.
import { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type GestureResponderEvent } from "react-native";
import Svg, { Ellipse, G, Line, Path, Polygon, Rect, Text as SvgText } from "react-native-svg";

import { Icon, type IconName } from "@/components/Icon";
import { tap } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { DialogChoice, LabDialog } from "../Dialog";
import { svgFont } from "../palette";
import { colourName, colours, hex, type Colour } from "./colours";
import {
  PAGE, add, align, aligns, bounds, describe, duplicate, group, hit, isGroup, kinds, leafOf, moveBy, norm, polygon, remove, reorder, select, selectAll, setBox, setFill, setStroke, setText, setWidth, snap, ungroup,
  type Align, type Box, type Drawing, type Kind, type Leaf, type Shape,
} from "./vector";

type Tool = "select" | Kind;
const toolList: readonly { tool: Tool; name: string; icon: IconName }[] = [
  { tool: "select", name: "Select", icon: "target" }, { tool: "rect", name: "Rectangle", icon: "grid" }, { tool: "ellipse", name: "Ellipse", icon: "pulse" },
  { tool: "triangle", name: "Triangle", icon: "up" }, { tool: "star", name: "Star", icon: "star" }, { tool: "line", name: "Line", icon: "edit" }, { tool: "text", name: "Text", icon: "doc" },
];
const widths = [1, 2, 4, 6, 8, 10] as const;

/** One object drawn as the program keeps it. */
export function ShapeView({ s }: { s: Shape }) {
  if (isGroup(s)) return <G>{s.children.map((c) => <ShapeView key={c.id} s={c} />)}</G>;
  const fill = s.fill ? hex[s.fill] : "none";
  const stroke = s.stroke ? hex[s.stroke] : "none";
  const sw = s.stroke ? s.width : 0;
  const b = norm(s);
  switch (s.kind) {
    case "rect": return <Rect x={b.x} y={b.y} width={b.w} height={b.h} fill={fill} stroke={stroke} strokeWidth={sw} />;
    case "ellipse": return <Ellipse cx={b.x + b.w / 2} cy={b.y + b.h / 2} rx={b.w / 2} ry={b.h / 2} fill={fill} stroke={stroke} strokeWidth={sw} />;
    case "triangle": case "star": return <Polygon points={polygon(s).map((p) => `${p.x},${p.y}`).join(" ")} fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />;
    case "line": return <Line x1={s.x} y1={s.y} x2={s.x + s.w} y2={s.y + s.h} stroke={stroke} strokeWidth={s.width} strokeLinecap="round" />;
    case "text":
      // The letters fill the object's box, so what is drawn is the box that is checked.
      return <SvgText x={s.x} y={s.y + s.h * 0.8} fontSize={s.h} fontWeight="600" fontFamily={svgFont} textLength={s.w} lengthAdjust="spacingAndGlyphs" fill={fill}>{s.text}</SvgText>;
  }
}

// The page is the drawing program's own (white, a faint 20-unit grid, its
// rulers' numbers, the blue selection marks below): the picture itself, so it
// looks the same in both schemes, as a real program's page does.
function PageBack() {
  let d = "";
  for (let x = 20; x < PAGE.w; x += 20) d += `M${x} 0V${PAGE.h}`;
  for (let y = 20; y < PAGE.h; y += 20) d += `M0 ${y}H${PAGE.w}`;
  return (
    <>
      <Rect width={PAGE.w} height={PAGE.h} fill="#ffffff" />
      <Path d={d} stroke="#e3e8eb" strokeWidth={1} fill="none" />
      {[100, 200, 300].map((x) => <SvgText key={`x${x}`} x={x + 2} y={10} fontSize={9} fill="#9aa6ad" fontFamily={svgFont}>{x}</SvgText>)}
      {[100, 200].map((y) => <SvgText key={`y${y}`} x={2} y={y - 3} fontSize={9} fill="#9aa6ad" fontFamily={svgFont}>{y}</SvgText>)}
    </>
  );
}

/** A drawing shown small and still: the picture to copy. */
export function DrawingView({ shapes, width, label }: { shapes: readonly Shape[]; width: number; label: string }) {
  return (
    <Svg width={width} height={(width * PAGE.h) / PAGE.w} viewBox={`0 0 ${PAGE.w} ${PAGE.h}`} accessibilityLabel={label}>
      <PageBack />
      {shapes.map((s) => <ShapeView key={s.id} s={s} />)}
    </Svg>
  );
}

function NumField({ label, value, onValue, disabled }: { label: string; value: number; onValue: (n: number) => void; disabled?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const st = useSt();
  return (
    <View style={st.num}>
      <Text style={st.label}>{label}</Text>
      <TextInput style={[st.input, disabled && { opacity: 0.5 }]} editable={!disabled} keyboardType="numeric" accessibilityLabel={label} testID={`draw-${label}`}
        value={draft ?? String(Math.round(value))} onBlur={() => setDraft(null)}
        onChangeText={(v) => { setDraft(v); const n = Number(v); if (v.trim() !== "" && Number.isFinite(n)) onValue(n); }} />
    </View>
  );
}

type Corner = "nw" | "ne" | "sw" | "se" | "a" | "b";
type Drag =
  | { mode: "move"; from: Drawing }
  | { mode: "resize"; corner: Corner; from: Drawing; box: Box }
  | { mode: "new" };

export function DrawApp<D extends Drawing>({ drawing, onChange, locked, target }: { drawing: D; onChange: (d: D) => void; locked?: boolean; target?: readonly Shape[] | null }) {
  const st = useSt();
  const colors = useColors();
  const [tool, setTool] = useState<Tool>("select");
  const [adding, setAdding] = useState(false);
  const [said, setSaid] = useState("");
  const [style, setStyle] = useState<{ fill: Colour | null; stroke: Colour | null; width: number }>({ fill: "sky", stroke: "black", width: 2 });
  const [draft, setDraft] = useState<Box | null>(null);
  const [aligning, setAligning] = useState(false);
  const [span, setSpan] = useState(300);
  const drag = useRef<(Drag & { start: { x: number; y: number }; page: { x: number; y: number }; moved: boolean }) | null>(null);
  const scale = span / PAGE.w;

  const chosen = drawing.shapes.filter((s) => drawing.selected.includes(s.id));
  const one = chosen.length === 1 ? (chosen[0] as Shape) : null;
  const oneLeaf = one && !isGroup(one) ? one : null;
  const box = one ? (isGroup(one) ? bounds(one) : (one as Leaf)) : null;

  const act = (next: D | string, says = "") => {
    if (locked) return;
    if (typeof next === "string") { setSaid(next); return; }
    setSaid(says);
    onChange(next);
  };

  const handles = (): { id: Corner; x: number; y: number }[] => {
    if (!one || !box) return [];
    if (oneLeaf?.kind === "line") return [{ id: "a", x: oneLeaf.x, y: oneLeaf.y }, { id: "b", x: oneLeaf.x + oneLeaf.w, y: oneLeaf.y + oneLeaf.h }];
    return [{ id: "nw", x: box.x, y: box.y }, { id: "ne", x: box.x + box.w, y: box.y }, { id: "sw", x: box.x, y: box.y + box.h }, { id: "se", x: box.x + box.w, y: box.y + box.h }];
  };

  // Where the finger is, in the page's units, from where it went down.
  const pointOf = (e: GestureResponderEvent) => {
    const d = drag.current;
    if (!d) return { x: e.nativeEvent.locationX / scale, y: e.nativeEvent.locationY / scale };
    return { x: d.start.x + (e.nativeEvent.pageX - d.page.x) / scale, y: d.start.y + (e.nativeEvent.pageY - d.page.y) / scale };
  };

  const down = (e: GestureResponderEvent) => {
    const p = { x: e.nativeEvent.locationX / scale, y: e.nativeEvent.locationY / scale };
    const base = { start: p, page: { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }, moved: false };
    // A corner handle is a large target for a finger: within 16 units of it.
    const handle = handles().find((h) => Math.hypot(h.x - p.x, h.y - p.y) <= 16);
    if (handle && box) { drag.current = { ...base, mode: "resize", corner: handle.id, from: drawing, box }; return; }
    if (tool !== "select") { drag.current = { ...base, mode: "new" }; return; }
    const id = hit(drawing, p);
    if (id === null) { if (!adding) act(select(drawing, null)); drag.current = null; return; }
    const next = adding || !drawing.selected.includes(id) ? select(drawing, id, adding) : drawing;
    if (next !== drawing) act(next);
    drag.current = { ...base, mode: "move", from: next };
  };
  const move = (e: GestureResponderEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = pointOf(e);
    d.moved = true;
    if (d.mode === "new") {
      setDraft({ x: snap(d.start.x), y: snap(d.start.y), w: snap(p.x) - snap(d.start.x), h: snap(p.y) - snap(d.start.y) });
    } else if (d.mode === "move") {
      if (d.from.selected.length > 0) act(moveBy(d.from as D, snap(p.x - d.start.x), snap(p.y - d.start.y)));
    } else {
      const { box: b, corner } = d;
      const x = snap(p.x);
      const y = snap(p.y);
      let next: Partial<Box>;
      if (corner === "a") next = { x, y, w: b.x + b.w - x, h: b.y + b.h - y };
      else if (corner === "b") next = { w: x - b.x, h: y - b.y };
      else {
        const left = corner === "nw" || corner === "sw" ? Math.min(x, b.x + b.w - 5) : b.x;
        const right = corner === "ne" || corner === "se" ? Math.max(x, b.x + 5) : b.x + b.w;
        const top = corner === "nw" || corner === "ne" ? Math.min(y, b.y + b.h - 5) : b.y;
        const bottom = corner === "sw" || corner === "se" ? Math.max(y, b.y + 5) : b.y + b.h;
        next = { x: left, y: top, w: right - left, h: bottom - top };
      }
      const r = setBox(d.from as D, next);
      if (typeof r !== "string") act(r);
    }
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    setDraft(null);
    if (!d || d.mode !== "new" || tool === "select") return;
    const kind = tool as Kind;
    const x = snap(d.start.x);
    const y = snap(d.start.y);
    const dragged = d.moved && draft && (Math.abs(draft.w) >= 5 || Math.abs(draft.h) >= 5) ? draft : null;
    // A tap alone makes the object at a standard size.
    const b: Box = dragged ?? (kind === "line" ? { x, y, w: 80, h: 0 } : kind === "text" ? { x, y, w: 0, h: 20 } : { x, y, w: 80, h: 60 });
    act(add(drawing, leafOf(kind, b, style)), kind === "text" ? "Type the words in the Text box." : `A ${kinds[kind]} is drawn and chosen.`);
    setTool("select");
  };

  const fillTo = (c: Colour | null) => { setStyle({ ...style, fill: c }); if (chosen.length > 0) act(setFill(drawing, c)); };
  const strokeTo = (c: Colour | null) => { setStyle({ ...style, stroke: c }); if (chosen.length > 0) act(setStroke(drawing, c, style.width)); };
  const widthTo = (w: number) => { setStyle({ ...style, width: w }); if (chosen.length > 0) act(setWidth(drawing, w)); };
  const shownFill = oneLeaf ? oneLeaf.fill : style.fill;
  const shownStroke = oneLeaf ? oneLeaf.stroke : style.stroke;
  const shownWidth = oneLeaf?.stroke ? oneLeaf.width : style.width;

  return (
    <View style={st.app} accessibilityLabel="Drawing program">
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={st.tools} accessibilityRole="toolbar" accessibilityLabel="Tools">
        {toolList.map((t) => (
          <ToolButton key={t.tool} icon={t.icon} label={t.name} on={tool === t.tool} disabled={locked} testID={`draw-tool-${t.tool}`}
            onPress={() => { setTool(t.tool); setSaid(t.tool === "select" ? "" : `${t.name}: drag on the page from one corner to the other, or tap for a standard size.`); }} />
        ))}
      </ScrollView>
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={st.tools} accessibilityRole="toolbar" accessibilityLabel="Arrange">
        <ToolButton icon="plus" label="Add to selection" on={adding} disabled={locked} onPress={() => setAdding(!adding)} testID="draw-adding" />
        <ToolButton icon="check" label="Select all" disabled={locked} onPress={() => act(selectAll(drawing))} testID="draw-all" />
        <ToolButton icon="up" label="Bring forward" disabled={locked} onPress={() => act(reorder(drawing, "forward"))} testID="draw-forward" />
        <ToolButton icon="down" label="Send backward" disabled={locked} onPress={() => act(reorder(drawing, "backward"))} testID="draw-backward" />
        <ToolButton icon="up" label="Bring to front" disabled={locked} onPress={() => act(reorder(drawing, "front"))} testID="draw-front" />
        <ToolButton icon="down" label="Send to back" disabled={locked} onPress={() => act(reorder(drawing, "back"))} testID="draw-back" />
        <ToolButton icon="pack" label="Group" disabled={locked} onPress={() => act(group(drawing), "Grouped: they now move and resize as one.")} testID="draw-group" />
        <ToolButton icon="flip" label="Ungroup" disabled={locked} onPress={() => act(ungroup(drawing))} testID="draw-ungroup" />
        <ToolButton icon="lists" label="Align" disabled={locked} onPress={() => setAligning(true)} testID="draw-align" />
        <ToolButton icon="copy" label="Duplicate" disabled={locked} onPress={() => act(duplicate(drawing))} testID="draw-duplicate" />
        <ToolButton icon="trash" label="Delete" disabled={locked} onPress={() => act(remove(drawing))} testID="draw-delete" />
      </ScrollView>
      <View onLayout={(e) => setSpan(Math.floor(e.nativeEvent.layout.width))} style={st.desk}>
        <View style={{ width: span, height: (span * PAGE.h) / PAGE.w }}>
          <Svg width={span} height={(span * PAGE.h) / PAGE.w} viewBox={`0 0 ${PAGE.w} ${PAGE.h}`}>
            <PageBack />
            {drawing.shapes.map((s) => <ShapeView key={s.id} s={s} />)}
            {chosen.map((s) => { const b = bounds(s); return <Rect key={`sel${s.id}`} x={b.x - 3} y={b.y - 3} width={b.w + 6} height={b.h + 6} fill="none" stroke="#1f6fd6" strokeWidth={1.5} strokeDasharray="5 4" />; })}
            {!locked ? handles().map((h) => <Rect key={h.id} x={h.x - 6} y={h.y - 6} width={12} height={12} fill="#ffffff" stroke="#1f6fd6" strokeWidth={1.5} />) : null}
            {draft ? (tool === "line"
              ? <Line x1={draft.x} y1={draft.y} x2={draft.x + draft.w} y2={draft.y + draft.h} stroke="#1f6fd6" strokeWidth={1.5} strokeDasharray="4 3" />
              : <Rect x={norm(draft).x} y={norm(draft).y} width={norm(draft).w} height={norm(draft).h} fill="rgba(31,111,214,0.08)" stroke="#1f6fd6" strokeWidth={1.5} strokeDasharray="4 3" />) : null}
          </Svg>
          {/* The finger is the page's from the first touch to the last: the screen must not scroll with a drag. */}
          <View style={StyleSheet.absoluteFill} testID="draw-page" accessible accessibilityLabel={`Page, ${PAGE.w} by ${PAGE.h}. ${drawing.shapes.length} objects; ${chosen.length} chosen.`}
            onStartShouldSetResponder={() => !locked} onMoveShouldSetResponder={() => !locked} onResponderTerminationRequest={() => false}
            onResponderGrant={down} onResponderMove={move} onResponderRelease={up} onResponderTerminate={up} />
        </View>
      </View>
      {target ? (
        <View style={{ gap: 4 }}>
          <View style={st.paper}><DrawingView shapes={target} width={Math.min(220, span * 0.6)} label="The picture to copy" /></View>
          <Text style={st.caption}>The picture to copy</Text>
        </View>
      ) : null}
      <View style={st.props}>
        <Text style={st.legend} testID="draw-chosen">{one ? describe(one) : chosen.length > 1 ? `${chosen.length} objects chosen` : "For the next object"}</Text>
        <Swatches label="Fill" none="No fill" value={shownFill} onPick={fillTo} disabled={locked} />
        <Swatches label="Outline" none="No outline" value={shownStroke} onPick={strokeTo} disabled={locked} />
        <View style={{ gap: 4 }}>
          <Text style={st.label}>Outline width</Text>
          <View style={st.chips} accessibilityRole="radiogroup" accessibilityLabel="Outline width">
            {widths.map((w) => (
              <Pressable key={w} disabled={locked} onPress={() => { tap(); widthTo(w); }} testID={`draw-width-${w}`} accessibilityRole="radio" accessibilityState={{ checked: shownWidth === w }}
                style={[st.chip, shownWidth === w && st.chipOn]}><Text style={[st.chipText, shownWidth === w && { color: colors.primary }]}>{w}</Text></Pressable>
            ))}
          </View>
        </View>
        {one && box ? (
          <View style={st.nums}>
            <NumField key={`x${one.id}`} label="X" value={box.x} disabled={locked} onValue={(n) => act(setBox(drawing, { x: n }))} />
            <NumField key={`y${one.id}`} label="Y" value={box.y} disabled={locked} onValue={(n) => act(setBox(drawing, { y: n }))} />
            <NumField key={`w${one.id}`} label="W" value={box.w} disabled={locked || oneLeaf?.kind === "text"} onValue={(n) => act(setBox(drawing, { w: n }))} />
            <NumField key={`h${one.id}`} label="H" value={box.h} disabled={locked} onValue={(n) => act(setBox(drawing, { h: n }))} />
          </View>
        ) : null}
        {oneLeaf?.kind === "text" ? (
          <View style={{ gap: 4 }}>
            <Text style={st.label}>Text</Text>
            <TextInput style={st.input} value={oneLeaf.text ?? ""} editable={!locked} autoCorrect={false} accessibilityLabel="Text" testID="draw-text" onChangeText={(v) => act(setText(drawing, v))} />
          </View>
        ) : null}
      </View>
      <View style={{ gap: 4 }} accessibilityLabel="Objects, front first">
        <Text style={st.label}>Objects, front first</Text>
        {drawing.shapes.length === 0 ? <Text style={st.said}>None yet.</Text> : [...drawing.shapes].reverse().map((s) => (
          <Pressable key={s.id} disabled={locked} onPress={() => { tap(); act(select(drawing, s.id, adding)); }} testID={`draw-object-${s.id}`}
            accessibilityRole="button" accessibilityState={{ selected: drawing.selected.includes(s.id) }} style={[st.object, drawing.selected.includes(s.id) && st.objectOn]}>
            <Text style={[st.objectText, drawing.selected.includes(s.id) && { color: colors.primary }]}>{describe(s)}</Text>
          </Pressable>
        ))}
      </View>
      {said ? <Text style={st.said} accessibilityLiveRegion="polite" testID="draw-said">{said}</Text> : null}
      {aligning ? (
        <LabDialog title="Align" description={chosen.length === 1 ? "One object lines up with the page." : "The chosen objects line up with each other."} confirmLabel="Close" onCancel={() => setAligning(false)} onConfirm={() => setAligning(false)}>
          <DialogChoice label="Align" value={"" as Align} options={(Object.keys(aligns) as Align[]).map((a) => [a, aligns[a]] as const)} testID="align"
            onChange={(a) => { act(align(drawing, a), chosen.length === 1 ? `${aligns[a]}, with the page.` : `${aligns[a]}, with each other.`); setAligning(false); }} />
        </LabDialog>
      ) : null}
    </View>
  );
}

function ToolButton({ icon, label, on, onPress, disabled, testID }: { icon: IconName; label: string; on?: boolean; onPress: () => void; disabled?: boolean; testID: string }) {
  const st = useSt();
  const colors = useColors();
  return (
    <Pressable disabled={disabled} onPress={() => { tap(); onPress(); }} testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled, selected: !!on }}
      style={({ pressed }) => [st.tool, on && st.toolOn, disabled && { opacity: 0.5 }, pressed && { backgroundColor: colors.primarySoft }]}>
      <Icon name={icon} size={16} color={on ? colors.primary : colors.text} />
      <Text style={[st.toolText, on && { color: colors.primary }]}>{label}</Text>
    </Pressable>
  );
}

function Swatches({ label, none, value, onPick, disabled }: { label: "Fill" | "Outline"; none: string; value: Colour | null; onPick: (c: Colour | null) => void; disabled?: boolean }) {
  const st = useSt();
  return (
    <View style={{ gap: 4 }}>
      <Text style={st.label}>{label}</Text>
      <View style={st.chips} accessibilityRole="radiogroup" accessibilityLabel={label}>
        <Pressable disabled={disabled} onPress={() => { tap(); onPick(null); }} testID={`draw-${label.toLowerCase()}-none`} accessibilityRole="radio" accessibilityLabel={none}
          accessibilityState={{ checked: value === null }} style={[st.swatch, st.none, value === null && st.swatchOn]}><View style={st.noneBar} /></Pressable>
        {colours.map((c) => (
          <Pressable key={c} disabled={disabled} onPress={() => { tap(); onPick(c); }} testID={`draw-${label.toLowerCase()}-${c}`} accessibilityRole="radio" accessibilityLabel={`${label} ${colourName[c]}`}
            accessibilityState={{ checked: value === c }} style={[st.swatch, { backgroundColor: hex[c] }, value === c && st.swatchOn]} />
        ))}
      </View>
    </View>
  );
}

// The tools and fields are the app's controls and follow the scheme; the
// page (desk) stays white paper in both.
const useSt = makeStyles((colors) => ({
  app: { gap: 10 },
  tools: { gap: 6, paddingVertical: 2 },
  tool: { flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  toolOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  toolText: { color: colors.text, fontSize: 14, fontWeight: "600" },
  desk: { borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.paper },
  paper: { borderWidth: 1, borderColor: colors.borderStrong, alignSelf: "flex-start" },
  caption: { color: colors.muted, fontSize: 13 },
  props: { gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.well },
  legend: { color: colors.text, fontSize: 15, fontWeight: "700" },
  label: { color: colors.muted, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.4, textTransform: "uppercase" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  swatch: { width: 32, height: 32, borderRadius: 7, borderWidth: 1, borderColor: colors.borderStrong },
  swatchOn: { borderWidth: 3, borderColor: colors.primary },
  // No fill shows the white page through, crossed out.
  none: { backgroundColor: colors.paper, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  noneBar: { width: 40, height: 3, backgroundColor: colors.danger, transform: [{ rotate: "-45deg" }] },
  chip: { minWidth: 40, height: 36, paddingHorizontal: 10, borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  chipOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  chipText: { color: colors.text, fontSize: 14, fontWeight: "700" },
  nums: { flexDirection: "row", gap: 8 },
  num: { flex: 1, gap: 4 },
  input: { borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 10, minHeight: 44, paddingHorizontal: 10, fontSize: 16, color: colors.text, backgroundColor: colors.input },
  object: { paddingVertical: 8, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  objectOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  objectText: { color: colors.text, fontSize: 14 },
  said: { color: colors.muted, fontSize: 14, lineHeight: 20 },
}));
