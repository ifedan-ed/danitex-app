// The small pieces every stop of the photosynthesis journey is built from,
// as web/src/photosynthesis/kit.tsx has them for the website: the motion
// hook, a labelled slider, the goal banner, the stage, and a few more a
// phone needs (a button whose words wrap, a switch row, a readings table).
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Platform, Pressable, Switch, Text, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from "react-native";
import Svg, { G } from "react-native-svg";

import { Icon } from "@/components/Icon";
import { tap } from "@/components/ui";
import { contrast, makeStyles, mix, palettes, useColors, type Palette } from "@/lib/theme";
import { ps } from "./palette";

// Dark mode: the drawings keep their own colours (`ps`) on the Stage's warm
// paper in both schemes, as a picture would; the controls, panels and words
// around them follow the phone's scheme.

/** Strong text on a `primarySoft` ground (a goal, a chosen row): the deep
 * green in light, as before. In dark the deep green is a dark ground colour,
 * and the scheme's primary reads at only about 4.1:1 on the soft green, so it
 * is lightened until it reads at 4.5:1 there. */
export function strongInk(c: Palette): string {
  if (c === palettes.light) return c.primaryDeep;
  return (inkMade[c.primary] ??= lift(c.primary, c.primarySoft));
}
const inkMade: Record<string, string> = {};
function lift(colour: string, ground: string): string {
  let ink = colour;
  for (let t = 0.05; contrast(ink, ground) < 4.5 && t <= 1.001; t += 0.05) ink = mix(colour, "#ffffff", t);
  return ink;
}

/** Whether the phone asks for less motion: then every animation jumps to
 * its end. Null until the phone has said, so nothing that runs for as long
 * as it is shown (useLoop) starts before it is known to be wanted. */
export function useReducedMotion(): boolean | null {
  const [reduced, setReduced] = useState<boolean | null>(null);
  useEffect(() => {
    let on = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((r) => { if (on) setReduced(!!r); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", (r: boolean) => setReduced(!!r));
    return () => { on = false; sub?.remove?.(); };
  }, []);
  return reduced;
}

/** One animation at a time, from 0 to 1 over a set time, then a callback: a
 * phase of the light stage, a turn of the Calvin cycle. `p` is where it has
 * got to; 1 when at rest. The clock is Date.now, which the tests' fake
 * timers own, so a test can run an animation to its end. */
export function useAnim() {
  const reduced = useReducedMotion();
  const [p, setP] = useState(1);
  const frame = useRef<ReturnType<typeof requestAnimationFrame> | null>(null);
  const stop = () => { if (frame.current !== null) cancelAnimationFrame(frame.current); frame.current = null; };
  const play = useCallback((ms: number, onEnd?: () => void) => {
    stop();
    if (reduced === true || ms <= 0) { setP(1); onEnd?.(); return; }
    const start = Date.now();
    setP(0);
    const step = () => {
      const q = Math.min(1, Math.max(0, (Date.now() - start) / ms));
      setP(q);
      if (q < 1) frame.current = requestAnimationFrame(step);
      else { frame.current = null; onEnd?.(); }
    };
    frame.current = requestAnimationFrame(step);
  }, [reduced]);
  useEffect(() => stop, []);
  return { p, play, moving: p < 1, reduced: reduced === true };
}

/** Seconds since `on` became true, ticking every frame while on: for what
 * moves for as long as it is shown (bubbles rising, sucrose in the phloem),
 * where the website uses CSS animations. Still (0) for reduced motion. */
export function useLoop(on: boolean): number {
  const reduced = useReducedMotion();
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!on || reduced !== false) { setT(0); return; }
    const start = Date.now();
    let frame = requestAnimationFrame(function tick() {
      setT((Date.now() - start) / 1000);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [on, reduced]);
  return t;
}

/** Easing for the drawings: slow at both ends. */
export const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
/** Part of an animation: 0 before `from`, 1 after `to`, eased between. */
export const span = (p: number, from: number, to: number) => ease(Math.min(1, Math.max(0, (p - from) / (to - from))));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** An arrowhead at (x2, y2) pointing along the line from (x1, y1), as an SVG
 * path: react-native-svg's markers are unreliable across platforms, so each
 * head is drawn as a small triangle of its own. */
export function head(x1: number, y1: number, x2: number, y2: number, size = 7): string {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const p = (da: number) => `${(x2 - size * Math.cos(a + da)).toFixed(1)} ${(y2 - size * Math.sin(a + da)).toFixed(1)}`;
  return `M ${x2.toFixed(1)} ${y2.toFixed(1)} L ${p(0.45)} L ${p(-0.45)} Z`;
}

/** A value held to its range and put on a step, with the float dust a step
 * like 0.005 leaves rounded off. */
export function snapTo(v: number, min: number, max: number, step: number): number {
  const s = Math.round((Math.min(max, Math.max(min, v)) - min) / step) * step + min;
  return Number(s.toFixed(6));
}

/** A slider with its name and its value written beside it. Dragged along
 * its track, or nudged a step at a time with − and + (and by a screen
 * reader's adjust gesture), so a value can be set exactly on a small screen. */
export function Range({ label, value, min, max, step, onChange, shown, says, colour, testID }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void;
  shown: string; says: string; colour?: string; testID?: string;
}) {
  const k = useK();
  // The scheme's primary (the same green as ps.accent in light), so the
  // track's fill stands out on the dark rail too.
  const primary = useColors().primary;
  const fill = colour ?? primary;
  // The track's drag, with the plain responder props (no PanResponder, whose
  // handlers outlive the props they were made with): where the finger first
  // lands sets the value, and it follows the finger's travel from there.
  const [width, setWidth] = useState(1);
  const [grab, setGrab] = useState<{ x: number; page: number } | null>(null);
  // The thumb's centre runs from THUMB/2 to width − THUMB/2, so it never
  // overhangs the − and + beside the track.
  const run = Math.max(1, width - THUMB);
  const at = (x: number) => snapTo(min + ((x - THUMB / 2) / run) * (max - min), min, max, step);
  const drag = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => { const { locationX, pageX } = e.nativeEvent; setGrab({ x: locationX, page: pageX }); onChange(at(locationX)); },
    onResponderMove: (e: GestureResponderEvent) => { if (grab) onChange(at(grab.x + e.nativeEvent.pageX - grab.page)); },
    onResponderRelease: () => setGrab(null),
    onResponderTerminate: () => setGrab(null),
  };
  const share = (value - min) / (max - min || 1);
  const nudge = (by: number) => { tap(); onChange(snapTo(value + by, min, max, step)); };
  return (
    <View style={k.range} testID={testID}>
      <View style={k.rangeHead}>
        <Text style={k.rangeLabel}>{label}</Text>
        <Text style={k.rangeValue}>{shown}</Text>
      </View>
      <View style={k.rangeRow}>
        <Nudge icon="left" label={`Less ${label.toLowerCase()}`} onPress={() => nudge(-step)} disabled={value <= min} />
        <View style={k.track} onLayout={(e) => setWidth(Math.max(1, e.nativeEvent.layout.width))} {...drag}
          accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: says }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => nudge(e.nativeEvent.actionName === "increment" ? step : -step)}>
          <View pointerEvents="none" style={k.rail}><View style={[k.fill, { width: `${share * 100}%`, backgroundColor: fill }]} /></View>
          <View pointerEvents="none" style={[k.thumb, { left: share * run, borderColor: fill }]} />
        </View>
        <Nudge icon="right" label={`More ${label.toLowerCase()}`} onPress={() => nudge(step)} disabled={value >= max} />
      </View>
    </View>
  );
}

function Nudge({ icon, label, onPress, disabled }: { icon: "left" | "right"; label: string; onPress: () => void; disabled: boolean }) {
  const k = useK();
  const colors = useColors();
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={6} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [k.nudge, disabled && { opacity: 0.35 }, pressed && { backgroundColor: colors.pressed }]}>
      <Icon name={icon} size={18} color={colors.text} />
    </Pressable>
  );
}

/** What to do at this stop, ticked once done. */
export function Goal({ text, done }: { text: string; done: boolean }) {
  const k = useK();
  const colors = useColors();
  return (
    <View style={[k.goal, done && k.goalDone]} accessibilityLiveRegion="polite" testID={done ? "goal-done" : "goal"}>
      <Icon name={done ? "check" : "target"} size={18} color={done ? colors.okFg : colors.primary} />
      <Text style={[k.goalText, done && { color: colors.okFg }]}>
        <Text style={{ fontWeight: "800" }}>{done ? "Done  " : "Your goal  "}</Text>{text}
      </Text>
    </View>
  );
}

/** The drawing's stage, in the virtual labs' look: a warm paper ground. */
export function Stage({ label, children, caption, style }: { label: string; children: ReactNode; caption?: string; style?: StyleProp<ViewStyle> }) {
  const k = useK();
  return (
    <View style={[k.stage, style]} accessible={false} accessibilityLabel={label}>
      {children}
      {caption ? <Text style={k.caption}>{caption}</Text> : null}
    </View>
  );
}

/** A drawing in its own units (w × h) at the full width of its box, its
 * height kept to its shape: the box holds the shape, the SVG fills it, which
 * lays out the same on a phone and on the web build. */
export function Draw({ w, h, children, label }: { w: number; h: number; children: ReactNode; label?: string }) {
  return (
    <View style={{ width: "100%", aspectRatio: w / h }} accessible={!!label} accessibilityRole={label ? "image" : undefined} accessibilityLabel={label}>
      {/* The web build's SVG text falls back to a serif face; the phone's own
          drawing text is already the system's sans. */}
      <Svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`}>
        {Platform.OS === "web" ? <G fontFamily="-apple-system, system-ui, Roboto, Helvetica, Arial, sans-serif">{children}</G> : children}
      </Svg>
    </View>
  );
}

/** A white panel of controls or words beside (here: under) a drawing. */
export function Panel({ children, style, title }: { children: ReactNode; style?: StyleProp<ViewStyle>; title?: string }) {
  const k = useK();
  return <View style={[k.panel, style]}>{title ? <Text style={k.micro}>{title.toUpperCase()}</Text> : null}{children}</View>;
}

/** A button whose words wrap: the starch test's steps are whole sentences,
 * which the app's Button would cut to one line. */
export function Act({ label, onPress, disabled, done, kind = "quiet", icon, testID }: {
  label: string; onPress: () => void; disabled?: boolean; done?: boolean; kind?: "quiet" | "primary"; icon?: "check" | "sparkles" | "play" | "reset" | "plus";
  testID?: string;
}) {
  const k = useK();
  const colors = useColors();
  const primary = kind === "primary";
  return (
    <Pressable onPress={() => { tap(); onPress(); }} disabled={disabled} testID={testID} accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [k.act, primary && k.actPrimary, done && k.actDone, disabled && { opacity: 0.45 }, pressed && { opacity: 0.85 }]}>
      {done ? <Icon name="check" size={16} color={colors.okFg} /> : icon ? <Icon name={icon} size={17} color={primary ? colors.primaryFg : colors.text} /> : null}
      <Text style={[k.actText, primary && { color: colors.primaryFg }, done && { color: colors.okFg }]}>{label}</Text>
    </Pressable>
  );
}

/** A switch with its name and what it does. */
export function Toggle({ label, description, value, onChange, disabled }: {
  label: string; description?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean;
}) {
  const k = useK();
  const colors = useColors();
  return (
    <Pressable onPress={() => !disabled && onChange(!value)} style={[k.toggle, disabled && { opacity: 0.5 }]} accessibilityRole="switch"
      accessibilityLabel={label} accessibilityState={{ checked: value, disabled: !!disabled }}>
      <View style={{ flex: 1 }}>
        <Text style={k.toggleLabel}>{label}</Text>
        {description ? <Text style={k.toggleSub}>{description}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: colors.primary, false: colors.borderStrong }}
        importantForAccessibility="no" accessibilityElementsHidden />
    </Pressable>
  );
}

/** Name and value pairs, one a line: what a reading panel shows. */
export function Readings({ rows }: { rows: [string, string | ReactNode][] }) {
  const k = useK();
  return (
    <View style={{ gap: 6 }}>
      {rows.map(([name, value]) => (
        <View key={name} style={k.reading}>
          <Text style={k.readingName}>{name}</Text>
          {typeof value === "string" ? <Text style={k.readingValue}>{value}</Text> : value}
        </View>
      ))}
    </View>
  );
}

/** A thin meter of a share, 0 to 1. */
export function Meter({ value, colour, style }: { value: number; colour?: string; style?: StyleProp<ViewStyle> }) {
  const k = useK();
  const ok = useColors().ok;
  const v = Math.max(0, Math.min(1, value));
  return <View style={[k.meter, style]}><View style={{ width: `${v * 100}%`, height: "100%", backgroundColor: colour ?? ok, borderRadius: 4 }} /></View>;
}

/** Paragraphs of what the stop teaches, under it. */
export function Notes({ children }: { children: ReactNode }) {
  const k = useK();
  return <View style={k.notes}>{children}</View>;
}
export function P({ children, style }: { children: ReactNode; style?: object }) {
  const k = useK();
  return <Text style={[k.p, style]}>{children}</Text>;
}

/** Calls `done` once, the first time `reached` becomes true. */
export function useGoal(reached: boolean, done: () => void) {
  const fired = useRef(false);
  const fn = useRef(done);
  useEffect(() => { fn.current = done; });
  useEffect(() => {
    if (reached && !fired.current) { fired.current = true; fn.current(); }
  }, [reached]);
}

const THUMB = 24;

/** The pieces' styles, made for the scheme on screen. */
const useK = makeStyles((colors) => ({
  range: { gap: 6 },
  rangeHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 },
  rangeLabel: { color: colors.text, fontSize: 14.5, fontWeight: "700", flexShrink: 1 },
  rangeValue: { color: colors.muted, fontSize: 14, fontWeight: "600", fontVariant: ["tabular-nums"] },
  rangeRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  track: { flex: 1, height: 44, justifyContent: "center" },
  rail: { marginHorizontal: THUMB / 2, height: 6, borderRadius: 3, backgroundColor: colors.well, overflow: "hidden" },
  fill: { height: 6 },
  thumb: { position: "absolute", width: THUMB, height: THUMB, borderRadius: THUMB / 2, // The thumb stays white in both schemes, as a phone's own slider thumb
  // does; its coloured ring marks it on a light or a dark rail.
  backgroundColor: "#fff", borderWidth: 3, top: 10 },
  nudge: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center", backgroundColor: colors.card },
  goal: { flexDirection: "row", gap: 10, alignItems: "flex-start", padding: 12, borderRadius: 12, backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.primaryLine },
  goalDone: { backgroundColor: colors.okBg, borderColor: colors.okBd },
  goalText: { flex: 1, color: strongInk(colors), fontSize: 14.5, lineHeight: 20 },
  // The stage keeps the warm paper in both schemes: the drawings on it are
  // drawn for it (see palette.ts).
  stage: { backgroundColor: ps.stage, borderRadius: 14, borderWidth: 1, borderColor: ps.stageBorder, overflow: "hidden" },
  caption: { color: ps.inkMuted, fontSize: 13, lineHeight: 18, padding: 12, paddingTop: 4 },
  panel: { backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 10 },
  micro: { color: colors.subtle, fontSize: 12, fontWeight: "800", letterSpacing: 0.6 },
  act: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 11,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  actPrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
  actDone: { backgroundColor: colors.okBg, borderColor: colors.okBd },
  actText: { flex: 1, color: colors.text, fontSize: 14.5, fontWeight: "600", lineHeight: 19 },
  toggle: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 },
  toggleLabel: { color: colors.text, fontSize: 15, fontWeight: "700" },
  toggleSub: { color: colors.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },
  reading: { flexDirection: "row", justifyContent: "space-between", gap: 12, alignItems: "center" },
  readingName: { color: colors.muted, fontSize: 14, flexShrink: 0, maxWidth: "50%" },
  readingValue: { color: colors.text, fontSize: 14.5, fontWeight: "700", fontVariant: ["tabular-nums"], textAlign: "right", flex: 1 },
  meter: { height: 8, borderRadius: 4, backgroundColor: colors.well, overflow: "hidden" },
  notes: { gap: 10 },
  p: { color: colors.text, fontSize: 15, lineHeight: 22 },
}));
