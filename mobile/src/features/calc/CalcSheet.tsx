// The calculator on the phone: a sheet across the bottom of the screen's
// question area, at most 55% of the screen's height (scrolling inside when
// a small phone needs more), so the question stays readable above it while
// the sum is worked (on a computer the website floats it beside the
// question; a phone has no beside). Not a modal: the page above stays
// scrollable, and the screen pads its scroll by the sheet's height
// (onHeight), so the question and every option can be brought above it.
// The phone's Back closes it.
//
// Basic, as JAMB's CBT has, scientific, as WAEC, NECO, IGCSE and the SAT
// allow, or graphing (GraphView.tsx), with the same keys in the same places
// as the website's (logic.ts, from web/src/calc), and a light tick under
// the finger. The sums live in the screen that opens it, not here, so
// closing and opening it keeps them.
import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";

import { Icon } from "@/components/Icon";
import { MathWarm } from "@/components/mathfield/MathField";
import { Segmented, tap } from "@/components/ui";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { GraphView, type TypedLine } from "./GraphView";
import { MathKeys } from "./MathKeys";
import { Pad } from "./Pad";
import {
  basicColumns, basicPad, expression, fieldShortcuts, modeLabel, pending, press, pressSci, sciFunctionColumns, sciFunctions, sciNumberColumns, sciNumbers,
  type Angle, type CalcKey, type CalcMode, type CalcState, type SciKey,
} from "./logic";

const angleOptions: [Angle, string][] = [["deg", "Deg"], ["rad", "Rad"]];

// Deg and Rad beside the mode switch: as narrow as their two short words
// allow, so Scientific, Basic and Graph have their room on a 320-point
// Android phone (116 left Scientific a speck there, walkthrough 2026-11-28).
const ANGLE_WIDTH = 96;

export function CalcSheet({ open, onClose, modes, state, onState, onHeight }: {
  open: boolean;
  onClose: () => void;
  modes: readonly CalcMode[];
  state: CalcState;
  onState: (s: CalcState) => void;
  // The sheet's height while it shows, 0 when it goes: the screen pads its
  // scrolling by it.
  onHeight?: (h: number) => void;
}) {
  const screen = useWindowDimensions();
  const colors = useColors();
  const st = useSt();
  const shown = open && modes.length > 0;
  useEffect(() => {
    if (!shown) {
      onHeight?.(0);
      return;
    }
    const back = BackHandler.addEventListener("hardwareBackPress", () => { onClose(); return true; });
    return () => back.remove();
  }, [shown, onClose, onHeight]);
  // A mode the place does not offer falls back to the first it does.
  const mode: CalcMode = modes.includes(state.mode) ? state.mode : (modes[0] ?? "basic");
  const sci = state.sci;
  const hitBasic = (k: CalcKey) => { tap(); onState({ ...state, mode, basic: press(state.basic, k) }); };
  const hitSci = (k: SciKey) => { tap(); onState({ ...state, mode, sci: pressSci(sci, k) }); };
  const line = mode === "basic" ? pending(state.basic) : expression(sci);
  const value = mode === "basic" ? state.basic.display : sci.result ?? (sci.tokens.length === 0 ? "0" : " ");
  const error = mode === "basic" ? state.basic.error : sci.error;

  // The graph line being typed in, for the maths keys. A field's blur is
  // acted on a moment later: the page's field can let go of the focus for
  // an instant between a key's touch and its press, and the keys must not
  // vanish under the finger. Any field taking the focus cancels it.
  const [typed, setTyped] = useState<TypedLine | null>(null);
  const letGo = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onField = useCallback((f: TypedLine | null) => {
    if (letGo.current) { clearTimeout(letGo.current); letGo.current = null; }
    if (f) setTyped(f);
    else letGo.current = setTimeout(() => { letGo.current = null; setTyped(null); }, 250);
  }, []);
  useEffect(() => () => { if (letGo.current) clearTimeout(letGo.current); }, []);
  const keys = shown && mode === "graphing" ? typed : null;

  if (!shown) return null;
  // The graph takes a little more on a short phone (up to 420 points, 64%
  // of an iPhone SE's 667): at 55% its list kept under a hundred points, and
  // a table showed one row. A tall phone keeps its 55%.
  const maxHeight = Math.round(mode === "graphing" ? Math.max(screen.height * 0.55, Math.min(420, screen.height * 0.64)) : screen.height * 0.55);
  const top = (<>
        <View style={st.head}>
          <Text style={st.title}>Calculator</Text>
          <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close the calculator"><Icon name="x" /></Pressable>
        </View>
        {modes.length > 1 || mode !== "basic" ? (
          <View style={st.bar}>
            {modes.length > 1 ? (
              <View style={{ flex: 1 }}>
                {/* fit: "Scientific" takes the room its word needs, so on a
                    320-point Android phone it is neither broken over two
                    lines nor shrunk to a speck beside Deg and Rad. */}
                <Segmented fit value={mode} options={modes.map((m) => [m, modeLabel[m]] as [CalcMode, string])}
                  onChange={(m) => onState({ ...state, mode: m })} />
              </View>
            ) : null}
            {mode === "scientific" ? (
              // A width of its own: unsized, its flex buttons spread across the
              // whole row and squeezed the mode switch beside it to nothing, so
              // Graph could not be reached (seen on the cloud iPhone, 2026-11-13).
              <View style={modes.length > 1 ? { width: ANGLE_WIDTH } : { flex: 1 }}>
                <Segmented value={sci.angle} options={angleOptions} onChange={() => hitSci("angle")} />
              </View>
            ) : null}
            {mode === "graphing" ? (
              // The graph's own unit, Rad to start as on Desmos: every sine in
              // its lines, their values and the points shown follow it.
              <View style={modes.length > 1 ? { width: ANGLE_WIDTH } : { flex: 1 }}>
                <Segmented value={state.graph.angle} options={angleOptions}
                  onChange={(angle) => { tap(); onState({ ...state, mode, graph: { ...state.graph, angle } }); }} />
              </View>
            ) : null}
          </View>
        ) : null}
  </>);
  return (
    // The sheet stays within the question area; the sums and the graph
    // within 55% of the screen, so the question shows above them. The maths
    // keys, while up, come under that, as the phone's keyboard would have,
    // and the sheet's top part gives way for them on a short screen.
    <View style={st.sheet} testID="calculator" onLayout={(e) => onHeight?.(e.nativeEvent.layout.height)}>
      {mode === "graphing" ? (
        // The graph's list scrolls inside GraphView, above a graph that
        // stays whole in view: scrolled with the rest, its foot could be
        // left under the screen's foot bar (Back, 4 / 20, Next), and a
        // finger on the graph pans it rather than scrolling the sheet.
        <View style={[st.inner, st.graphing, { maxHeight }]}>
          {top}
          <GraphView state={state.graph} onState={(graph) => onState({ ...state, mode, graph })} onField={onField} compact={keys !== null} />
        </View>
      ) : (
      <ScrollView style={{ maxHeight, flexShrink: 1 }} contentContainerStyle={st.inner}
        keyboardShouldPersistTaps="handled" bounces={false}>
        {top}
        <View style={st.screen} accessibilityLiveRegion="polite">
          {/* A long sum shows its end, where the typing is. */}
          <Text style={st.line} numberOfLines={1} ellipsizeMode="head" testID="calc-line">{line || " "}</Text>
          <Text style={[st.display, error && { color: colors.danger, fontSize: 22 }]} numberOfLines={1} adjustsFontSizeToFit testID="calc-display">{value}</Text>
        </View>
        {mode === "basic" ? (
          <Pad keys={basicPad} columns={basicColumns} onKey={hitBasic} armed={state.basic.fresh ? state.basic.op : null} />
        ) : (
          <>
            <Pad keys={sciFunctions} columns={sciFunctionColumns} onKey={hitSci} small />
            <Pad keys={sciNumbers} columns={sciNumberColumns} onKey={hitSci} />
          </>
        )}
      </ScrollView>
      )}
      {keys ? (
        <View style={st.keys}>
          <MathKeys field={keys.field} onEnter={keys.enter} onHide={() => { keys.field.blur(); onField(null); setTyped(null); }} />
        </View>
      ) : null}
    </View>
  );
}

/** The calculator's warm-up web view (MathField.tsx, MathWarm), for a place
 * that offers graphing: lazy.tsx keeps it from the first opening on, so a
 * graph line's maths shows at once. */
export function CalcWarm() {
  return <MathWarm shortcuts={fieldShortcuts} />;
}

const useSt = makeStyles((colors) => ({
  // Over the bottom of the screen's question area, above its foot bar.
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, maxHeight: "100%", backgroundColor: colors.card, borderTopLeftRadius: 20, borderTopRightRadius: 20,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
    shadowColor: colors.shadow.shadowColor, shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: -4 }, elevation: 12 },
  inner: { paddingHorizontal: gutter, paddingTop: 10, paddingBottom: 12, gap: 8 },
  graphing: { flexShrink: 1, minHeight: 0 },
  keys: { paddingHorizontal: gutter, paddingTop: 8, paddingBottom: 12, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.card },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { color: colors.text, fontSize: 15, fontWeight: "800" },
  bar: { flexDirection: "row", alignItems: "center", gap: 8 },
  screen: { backgroundColor: colors.bg, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 5, alignItems: "stretch" },
  line: { color: colors.muted, fontSize: 14, fontVariant: ["tabular-nums"], textAlign: "right" },
  display: { color: colors.text, fontSize: 28, fontWeight: "700", fontVariant: ["tabular-nums"], textAlign: "right" },
}));
