// The benches' shared look on the phone: the colours of the apparatus (the
// website's labs.css, light theme), a small caps label over a control, a
// note under it, and the frame a drawing sits in. Every bench uses these so
// the fifteen benches look like one lab.
import type { ReactNode } from "react";
import { Platform, Pressable, Text, TextInput, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { G, type SvgProps } from "react-native-svg";

import { MathText } from "@/components/MathText";
import { Button, tap } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { makeStyles, palettes, useColors, useScheme } from "@/lib/theme";
import { doneBar } from "@/components/KeyboardDone";

// The drawings are the website's light-theme apparatus in both schemes: each
// sits on a paper-white stage (Stage, and Drawing's own ground in dark), so
// the lines and labels drawn with `ink` read the same in dark mode. Only the
// controls and words around a drawing follow the scheme (useKit).
const colors = palettes.light;

/** The apparatus's colours (web/src/labs/labs.css), the same in both
 * schemes because a drawing is always on paper. */
export const ink = {
  surface: colors.card,
  border: colors.border,
  strong: colors.borderStrong,
  text: colors.text,
  muted: colors.muted,
  subtle: colors.subtle,
  primary: colors.primary,
  needle: colors.danger,
  gold: colors.gold,
  goldInk: colors.goldInk,
  goldTint: colors.goldSoft,
  mirror: "#c5d2dd",
  thread: "#d2232f",
  glass: "#e6f0f5",
  glassEdge: "#9fb6c3",
  liquid: "#cfe3f1",
  wood: "#c79a63",
  woodDeep: "#8d6436",
  metal: "#c3cec8",
  metalDark: colors.subtle,
  top: "#e4eae6",
  cork: colors.gold,
  ok: colors.ok,
  warn: colors.warnFg,
};

/** What is in the glassware (labs.css .lab-liquid.is-*): a chemical's colour
 * is its own, never the theme's. Unknown names are drawn as water. */
export const liquids: Record<string, { fill: string; opacity?: number }> = {
  acid: { fill: "#9cc9e8", opacity: 0.35 }, water: { fill: "#9cc9e8", opacity: 0.35 }, clear: { fill: "#9cc9e8", opacity: 0.35 },
  colourless: { fill: "#9cc9e8", opacity: 0.35 }, cloudy: { fill: "#e9e6da" }, oil: { fill: "#ecd66a" }, iodine: { fill: "#c9902a" },
  "blue-black": { fill: "#161a3a" }, blue: { fill: "#2f7fd6" }, "pale-blue": { fill: "#a9d3f2" }, green: { fill: "#4e9e55" },
  yellow: { fill: "#f1cf2f" }, orange: { fill: "#f08a24" }, "brick-red": { fill: "#b5482a" }, precipitate: { fill: "#8f3019" },
  violet: { fill: "#7b3fb5" }, pink: { fill: "#f29ab4" }, red: { fill: "#d2232f" }, sudan: { fill: "#d2232f" },
};
export const liquid = (name: string) => liquids[name] ?? liquids.water;

/** A line the bench says back after an action ("Recorded 39.80 s …"), or why a reading is not taken. */
export function Said({ text, why }: { text: string; why?: boolean }) {
  const kit = useKit();
  const colors = useColors();
  if (!text) return null;
  return <Text style={[kit.said, why ? { color: colors.warnFg } : { color: colors.okFg, fontWeight: "600" }]} accessibilityLiveRegion="polite">{text}</Text>;
}

/** A small caps label over a control or reading. */
export function Label({ children }: { children: string }) {
  const kit = useKit();
  return <Text style={kit.label}>{children}</Text>;
}

/** A line of explanation under a control, in the practical's own words. */
export function BenchNote({ text, style }: { text: string; style?: StyleProp<ViewStyle> }) {
  const kit = useKit();
  return <View style={style}><MathText text={text} style={kit.note} /></View>;
}

/** The white frame a bench's drawing is drawn in (white in both schemes). */
export function Stage({ children, style, testID }: { children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  const kit = useKit();
  return <View style={[kit.stage, style]} testID={testID}>{children}</View>;
}

const drawingFont = Platform.OS === "web" ? "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" : undefined;

/** A drawing in its own units (`w` × `h`) at the full width it is given,
 * its height kept to its shape: every bench's SVG is drawn in this, so it
 * fits a small phone and a tablet alike. `maxWidth` stops a tall drawing
 * filling a tablet's screen. */
export function Drawing({ w, h, children, label, maxWidth, testID, ...touch }: {
  w: number; h: number; children: ReactNode; label?: string; maxWidth?: number; testID?: string;
} & Omit<SvgProps, "width" | "height" | "viewBox" | "children">) {
  const c = useColors();
  // In dark a drawing gets its own paper ground, wherever it sits (most sit
  // straight on the bench's card): its light-theme lines need it. In light
  // it stays clear, exactly as before.
  const ground = useScheme() === "dark" ? { backgroundColor: c.paper, borderRadius: 10 } : null;
  return (
    <View style={[{ width: "100%", maxWidth, aspectRatio: w / h, alignSelf: "center" }, ground]} testID={testID}
      accessible={!!label} accessibilityRole={label ? "image" : undefined} accessibilityLabel={label}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} {...touch}>
        {/* The labels on a drawing in the app's own type, not the browser's
            serif default on the web build; a phone's SVG text is already
            in the system face. */}
        <G fontFamily={drawingFont}>{children}</G>
      </Svg>
    </View>
  );
}

/** A bench action whose words are long (a reagent's full name, "Record for
 * A, the Benedict's test"): the app's Button keeps to one line, which would
 * cut the reagent's name, so this one wraps onto a second line instead. */
export function Act({ label, kind = "quiet", onPress, disabled, testID, accessibilityLabel }: {
  label: string; kind?: "primary" | "outline" | "quiet"; onPress: () => void; disabled?: boolean; testID?: string; accessibilityLabel?: string;
}) {
  const b = useBrand();
  const kit = useKit();
  const colors = useColors();
  const box = kind === "primary" ? { backgroundColor: b.primary, borderColor: b.primary } : kind === "outline" ? { borderColor: b.primary } : { borderColor: colors.border, backgroundColor: colors.card };
  const fg = kind === "primary" ? b.onPrimary : kind === "outline" ? b.primary : colors.text;
  return (
    <Pressable onPress={() => { tap(); onPress(); }} disabled={disabled} testID={testID} accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [kit.act, box, disabled && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}>
      <Text style={[kit.actText, { color: fg }]} numberOfLines={2}>{label}</Text>
    </Pressable>
  );
}

/** A reading the learner types from the bench (a meter, a balance, a
 * scale) with its unit and Record beside it. The value is the learner's own
 * reading of the drawing: the bench never fills it in. */
export function ReadingField({ label, value, onChange, unit, onRecord, problem, testID, keyboard = "decimal-pad" }: {
  label: string; value: string; onChange: (v: string) => void; unit?: string; onRecord: () => void; problem?: string; testID?: string;
  keyboard?: "decimal-pad" | "default";
}) {
  const kit = useKit();
  const colors = useColors();
  const scheme = useScheme();
  return (
    <View style={{ gap: 8 }}>
      <Label>{label}</Label>
      <View style={kit.row}>
        <TextInput value={value} onChangeText={onChange} keyboardType={keyboard} inputAccessoryViewID={doneBar} returnKeyType="done" onSubmitEditing={() => value.trim() && onRecord()}
          style={[kit.input, problem ? { borderColor: colors.dangerBd, backgroundColor: colors.dangerBg } : null]}
          accessibilityLabel={label} testID={testID} autoCorrect={false}
          placeholderTextColor={colors.subtle} selectionColor={colors.primary} keyboardAppearance={scheme} />
        {unit ? <Text style={kit.unit}>{unit}</Text> : null}
        <Button kind="primary" label="Record" disabled={value.trim() === ""} onPress={onRecord} small testID={testID ? `${testID}-record` : undefined} />
      </View>
      {problem ? <Text style={{ color: colors.dangerFg, fontSize: 14 }} accessibilityRole="alert">{problem}</Text> : null}
    </View>
  );
}

/** The benches' shared styles: `const kit = useKit()` in a component. */
export const useKit = makeStyles((colors) => ({
  // The field's ground was a near-white #fafcfb; in light it stays so, in
  // dark it is the scheme's field ground.
  input: { borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 10, height: 46, minWidth: 96, flexGrow: 1, flexShrink: 1, maxWidth: 160,
    paddingHorizontal: 12, fontSize: 17, color: colors.text, backgroundColor: colors === palettes.light ? "#fafcfb" : colors.input },
  unit: { color: colors.text, fontSize: 16, fontWeight: "600" },
  act: { minHeight: 50, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, paddingVertical: 8 },
  actText: { fontSize: 15.5, fontWeight: "700", textAlign: "center", lineHeight: 20 },
  bench: { gap: 14 },
  label: { color: colors.subtle, fontSize: 12, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase" },
  note: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  // A drawing's frame: paper in both schemes (the card is the same white in
  // light), so the light-theme apparatus inside reads in dark.
  stage: { backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.border, borderRadius: 14, overflow: "hidden" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  said: { color: colors.text, fontSize: 15, lineHeight: 21 },
}));
