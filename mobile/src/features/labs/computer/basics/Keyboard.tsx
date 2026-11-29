// The keyboard, drawn key for key (web/src/complabs/basics/Keyboard.tsx).
// A whole 104-key board is 23 keys wide: fitted to a phone's width each key
// would be 14 points across, too small to read or to hit. So the board is
// drawn at a size a fingertip can strike and slides sideways under the
// finger, starting at the letters. Each key is a button of its own, so a
// screen reader names it and a tap on it is never taken for its neighbour.
import type { ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { tap } from "@/components/ui";
import { contrast, makeStyles, useColors } from "@/lib/theme";
import { boardSize, keys, type Key } from "./keys";

/** One key width in points: what the drawings laid over the keys (the finger guide's hands) measure by. */
export const U = 34;
const GAP = 3;

/** A key's own colour: its fill, its edge, and the ink its letter is drawn
 * in when the fill does not follow the scheme (the finger colours are the
 * same pastels in light and dark, so their letters stay dark). */
export interface KeyTint { fill: string; edge: string; ink?: string; dim?: boolean }

/** `lit` keys stand out (a group, a held Shift), `right` and `wrong` mark an
 * answer, `only` draws a part of the board, `tint` colours a key (the
 * finger colours), `below` leaves room under the keys in key widths, and
 * `children` is drawn over the keys in the board's own points. */
export function Keyboard({ onKey, lit, caps, right, wrong, label = "The keyboard", only, tint, below = 0, unit = U, children }: {
  onKey?: (key: Key) => void; lit?: (key: Key) => boolean; caps?: boolean; right?: string; wrong?: string; label?: string;
  only?: (key: Key) => boolean; tint?: (key: Key) => KeyTint | undefined; below?: number; unit?: number; children?: ReactNode;
}) {
  const st = useSt();
  const colors = useColors();
  // The letter on a solid ok or danger fill: white where white reads on it
  // (light), else the page's dark (dark mode's lighter ok and danger).
  const onOk = contrast(colors.ok, "#ffffff") >= 4.5 ? "#ffffff" : colors.bg;
  const shown = only ? keys.filter(only) : keys;
  // The box round the keys drawn: the whole board, or just the part asked for.
  const box = only
    ? shown.reduce((b, k) => ({ x0: Math.min(b.x0, k.x), y0: Math.min(b.y0, k.y), x1: Math.max(b.x1, k.x + k.w), y1: Math.max(b.y1, k.y + k.h) }),
      { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity })
    : { x0: 0, y0: 0, x1: boardSize.w, y1: boardSize.h };
  const width = (box.x1 - box.x0) * unit;
  const height = (box.y1 - box.y0 + below) * unit;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator keyboardShouldPersistTaps="always" style={st.scroll} contentContainerStyle={st.scrollIn}
      accessibilityLabel={label} testID="keyboard">
      <View style={{ width, height }}>
        {shown.map((k) => {
          const on = lit?.(k) ?? false;
          const t = tint?.(k);
          const mark = right === k.id ? st.right : wrong === k.id ? st.wrong : null;
          return (
            <Pressable key={k.id} disabled={!onKey} onPress={() => { tap(); onKey?.(k); }} testID={`key-${k.id}`}
              accessibilityRole="button" accessibilityLabel={`${k.name} key`} accessibilityState={{ selected: on }}
              style={({ pressed }) => [st.key, k.group !== "alphanumeric" && st.other,
                { left: (k.x - box.x0) * unit + GAP / 2, top: (k.y - box.y0) * unit + GAP / 2, width: k.w * unit - GAP, height: k.h * unit - GAP },
                t && { backgroundColor: t.fill, borderColor: t.edge, opacity: t.dim ? 0.3 : 1 }, on && st.lit, mark, pressed && st.pressed]}>
              <Text style={[st.label, k.label.length > 2 && st.word, t?.ink && { color: t.ink }, on && { color: colors.primaryFg }, mark && { color: right === k.id ? onOk : colors.onDanger }]} numberOfLines={1}>{k.label}</Text>
              {k.name === "Caps Lock" ? <View style={[st.light, caps && st.lightOn]} /> : null}
              {/* The ridge a finger feels for on F and J. */}
              {k.id === "F" || k.id === "J" ? <View style={st.ridge} /> : null}
            </Pressable>
          );
        })}
        {children}
      </View>
    </ScrollView>
  );
}

const useSt = makeStyles((colors) => ({
  scroll: { marginHorizontal: -4 },
  scrollIn: { paddingHorizontal: 4, paddingBottom: 6 },
  key: { position: "absolute", borderRadius: 6, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  other: { backgroundColor: colors.well },
  lit: { backgroundColor: colors.primary, borderColor: colors.primary },
  right: { backgroundColor: colors.ok, borderColor: colors.ok },
  wrong: { backgroundColor: colors.danger, borderColor: colors.danger },
  pressed: { backgroundColor: colors.primarySoft },
  label: { color: colors.text, fontSize: 13.5, fontWeight: "700" },
  word: { fontSize: 9.5, fontWeight: "600" },
  light: { position: "absolute", top: 4, right: 4, width: 6, height: 6, borderRadius: 3, backgroundColor: colors.borderStrong },
  // The Caps Lock lamp is a green LED in either scheme.
  lightOn: { backgroundColor: "#35c26b" },
  ridge: { position: "absolute", bottom: 4, width: 10, height: 2, borderRadius: 1, backgroundColor: colors.subtle },
}));
