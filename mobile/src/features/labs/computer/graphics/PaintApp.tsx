// The paint program on a phone (web/src/complabs/graphics/PaintApp.tsx):
// tools, a palette, the canvas as wide as the screen, the picture to copy
// and the picture at its actual size, on the website's bitmap (bitmap.ts).
//
// A finger is the mouse here. A stroke is a press, a drag and a lift, as
// with a mouse button: the pencil colours each pixel it passes over, and a
// line or rectangle runs from where the finger went down to where it
// lifted. A tap on its own is a click. A line or rectangle can also be made
// by two taps, its two ends, for a learner who finds dragging hard.
import { useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";

import { Icon, type IconName } from "@/components/Icon";
import { Button, tap } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { at, commit, shapeTo, tools, trail, undo, wrongPixels, type Bitmap, type Paint, type Point, type Tool } from "./bitmap";
import { colourName, colours, hex, type Colour } from "./colours";

const toolIcons: Record<Tool, IconName> = { pencil: "pencil", eraser: "x", line: "edit", rect: "grid", box: "pack", fill: "zap", picker: "eye" };

const gridPath = (w: number, h: number) => {
  let d = "";
  for (let x = 0; x <= w; x++) d += `M${x} 0V${h}`;
  for (let y = 0; y <= h; y++) d += `M0 ${y}H${w}`;
  return d;
};

/** A bitmap drawn as squares, one to a pixel, at a width; `wrong` crosses the pixels that differ from the picture to copy. */
export function Pixels({ bmp, width, wrong, grid = true, label, children }: { bmp: Bitmap; width: number; wrong?: readonly number[]; grid?: boolean; label?: string; children?: ReactNode }) {
  const colors = useColors();
  return (
    <Svg width={width} height={(width * bmp.h) / bmp.w} viewBox={`0 0 ${bmp.w} ${bmp.h}`} accessibilityLabel={label}>
      {bmp.px.map((c, i) => <Rect key={i} x={i % bmp.w} y={Math.floor(i / bmp.w)} width={1.02} height={1.02} fill={hex[c]} />)}
      {/* The grid is drawn over the picture's own pixels, so it is the same in both schemes. */}
      {grid ? <Path d={gridPath(bmp.w, bmp.h)} stroke="rgba(30,40,46,0.25)" strokeWidth={0.04} fill="none" /> : null}
      {wrong?.map((i) => {
        const x = i % bmp.w;
        const y = Math.floor(i / bmp.w);
        return <Path key={`w${i}`} d={`M${x + 0.22} ${y + 0.22} L${x + 0.78} ${y + 0.78} M${x + 0.78} ${y + 0.22} L${x + 0.22} ${y + 0.78}`} stroke={colors.danger} strokeWidth={0.12} strokeLinecap="round" />;
      })}
      {children}
    </Svg>
  );
}

export function PaintApp({ paint, onChange, locked, marking }: { paint: Paint; onChange: (p: Paint) => void; locked?: boolean; marking?: boolean }) {
  const st = useSt();
  const colors = useColors();
  const [tool, setTool] = useState<Tool>("pencil");
  const [colour, setColour] = useState<Colour>("black");
  const [showWrong, setShowWrong] = useState(false);
  const [said, setSaid] = useState("");
  const [width, setWidth] = useState(300);
  const [preview, setPreview] = useState<Bitmap | null>(null);
  // A line or rectangle's first end, when it is being made by two taps.
  const [anchor, setAnchor] = useState<Point | null>(null);
  const stroke = useRef<{ before: Bitmap; from: Point; last: Point; now: Bitmap; moved: boolean; x: number; y: number; px: number; py: number } | null>(null);
  const { bmp, target } = paint;
  const size = width / bmp.w;
  const wrong = target ? wrongPixels(bmp, target) : [];

  const cellAt = (x: number, y: number): Point => ({
    x: Math.min(bmp.w - 1, Math.max(0, Math.floor(x / size))),
    y: Math.min(bmp.h - 1, Math.max(0, Math.floor(y / size))),
  });
  const finish = (before: Bitmap, after: Bitmap) => { if (!locked) onChange(commit(paint, before, after)); };

  const down = (e: GestureResponderEvent) => {
    const { locationX, locationY, pageX, pageY } = e.nativeEvent;
    const p = cellAt(locationX, locationY);
    if (tool === "picker") {
      const c = at(bmp, p) as Colour;
      setColour(c);
      setTool("pencil");
      setSaid(`Colour taken: ${colourName[c]}. The pencil now paints with it.`);
      return;
    }
    setSaid("");
    // With a first end already tapped, this touch is the second end.
    const now = anchor && tool !== "pencil" && tool !== "eraser" && tool !== "fill" ? shapeTo(bmp, tool, anchor, p, colour) : shapeTo(bmp, tool, p, p, colour);
    stroke.current = { before: bmp, from: anchor ?? p, last: p, now, moved: false, x: locationX, y: locationY, px: pageX, py: pageY };
    setPreview(now);
  };
  const move = (e: GestureResponderEvent) => {
    const s = stroke.current;
    if (!s) return;
    // Measured from where the finger went down, so the place is right wherever the finger now is.
    const p = cellAt(s.x + e.nativeEvent.pageX - s.px, s.y + e.nativeEvent.pageY - s.py);
    if (p.x === s.last.x && p.y === s.last.y) return;
    s.moved = true;
    s.now = tool === "pencil" || tool === "eraser" ? trail(s.now, tool, s.last, p, colour) : shapeTo(s.before, tool, s.from, p, colour);
    s.last = p;
    setPreview(s.now);
  };
  const up = () => {
    const s = stroke.current;
    stroke.current = null;
    setPreview(null);
    if (!s) return;
    const shape = tool === "line" || tool === "rect" || tool === "box";
    // A tap with a line or rectangle tool is its first end; the next tap (or a drag) finishes it.
    if (shape && !s.moved && !anchor) {
      setAnchor(s.from);
      setSaid(`First end at column ${s.from.x + 1}, row ${s.from.y + 1}. Tap the other end, or drag from one end to the other.`);
      return;
    }
    setAnchor(null);
    finish(s.before, s.now);
  };

  return (
    <View style={st.app} accessibilityLabel="Paint program">
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={st.tools} accessibilityRole="toolbar" accessibilityLabel="Tools">
        {(Object.keys(tools) as Tool[]).map((t) => (
          <Pressable key={t} disabled={locked} onPress={() => { tap(); setTool(t); setAnchor(null); setSaid(`${tools[t].name}: ${tools[t].does}.`); }} testID={`paint-tool-${t}`}
            accessibilityRole="button" accessibilityState={{ selected: tool === t, disabled: !!locked }} accessibilityLabel={tools[t].name}
            style={[st.tool, tool === t && st.toolOn]}>
            <Icon name={toolIcons[t]} size={16} color={tool === t ? colors.primary : colors.text} />
            <Text style={[st.toolText, tool === t && { color: colors.primary }]}>{tools[t].name}</Text>
          </Pressable>
        ))}
        <Pressable disabled={locked} testID="paint-undo" accessibilityRole="button" accessibilityLabel="Undo" style={st.tool}
          onPress={() => { tap(); const r = undo(paint); if (typeof r === "string") setSaid(r); else { setSaid(""); onChange(r); } }}>
          <Icon name="reset" size={16} color={colors.text} /><Text style={st.toolText}>Undo</Text>
        </Pressable>
      </ScrollView>
      <View style={st.palette} accessibilityRole="radiogroup" accessibilityLabel="Colour">
        {colours.map((c) => (
          <Pressable key={c} disabled={locked} onPress={() => { tap(); setColour(c); }} testID={`paint-colour-${c}`} accessibilityRole="radio" accessibilityLabel={colourName[c]}
            accessibilityState={{ checked: colour === c }} style={[st.swatch, { backgroundColor: hex[c] }, colour === c && st.swatchOn]} />
        ))}
      </View>
      <View onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))} style={st.desk}>
        <View style={{ width, height: size * bmp.h }}>
          <Pixels bmp={preview ?? bmp} width={width} wrong={marking && showWrong ? wrong : undefined}>
            {anchor ? <Rect x={anchor.x + 0.1} y={anchor.y + 0.1} width={0.8} height={0.8} fill="none" stroke={colors.danger} strokeWidth={0.1} strokeDasharray="0.2 0.12" /> : null}
          </Pixels>
          {/* The finger is the canvas's from the first touch to the last: the page must not scroll with a stroke. */}
          <View style={StyleSheet.absoluteFill} testID="paint-canvas" accessible accessibilityLabel={`Canvas, ${bmp.w} by ${bmp.h} pixels. ${tools[tool].name}, ${colourName[colour]}.`}
            onStartShouldSetResponder={() => !locked} onMoveShouldSetResponder={() => !locked} onResponderTerminationRequest={() => false}
            onResponderGrant={down} onResponderMove={move} onResponderRelease={up} onResponderTerminate={up} />
        </View>
      </View>
      <View style={st.figures}>
        {target ? (
          <View style={st.figure}>
            <View style={st.paper}><Pixels bmp={target} width={Math.min(140, width * 0.45)} label={`The picture to copy, ${target.w} by ${target.h} pixels`} /></View>
            <Text style={st.caption}>The picture to copy</Text>
          </View>
        ) : null}
        <View style={st.figure}>
          <View style={[st.paper, { padding: 0 }]}><Pixels bmp={preview ?? bmp} width={bmp.w} grid={false} /></View>
          <Text style={st.caption}>{`Actual size: ${bmp.w} × ${bmp.h} pixels`}</Text>
        </View>
      </View>
      {marking && target ? (
        <View style={st.row}>
          <Button small label={showWrong ? "Hide wrong pixels" : "Show wrong pixels"} onPress={() => setShowWrong(!showWrong)} testID="paint-wrong" />
          {showWrong ? <Text style={st.said} testID="paint-wrong-count">{wrong.length === 0 ? "Every pixel matches." : `${wrong.length} pixel${wrong.length === 1 ? "" : "s"} differ${wrong.length === 1 ? "s" : ""}.`}</Text> : null}
        </View>
      ) : null}
      {said ? <Text style={st.said} accessibilityLiveRegion="polite" testID="paint-said">{said}</Text> : null}
    </View>
  );
}

// The tools and palette are the app's controls and follow the scheme; the
// canvas and the pictures beside it are the picture itself, so they stay on
// white paper in both, as a real paint program's canvas does.
const useSt = makeStyles((colors) => ({
  app: { gap: 10 },
  tools: { gap: 6, paddingVertical: 2 },
  tool: { flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  toolOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  toolText: { color: colors.text, fontSize: 14, fontWeight: "600" },
  palette: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  swatch: { width: 34, height: 34, borderRadius: 8, borderWidth: 1, borderColor: colors.borderStrong },
  swatchOn: { borderWidth: 3, borderColor: colors.primary },
  desk: { backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.borderStrong },
  figures: { flexDirection: "row", flexWrap: "wrap", gap: 16, alignItems: "flex-end" },
  figure: { gap: 4 },
  paper: { backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.borderStrong, alignSelf: "flex-start" },
  caption: { color: colors.muted, fontSize: 13 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 },
  said: { color: colors.muted, fontSize: 14, lineHeight: 20 },
}));
