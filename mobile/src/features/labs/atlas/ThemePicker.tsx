// The choice of the atlas's theme (web/src/atlas/AtlasChrome.tsx
// ThemePicker): on the website three swatches in the page's header; on a
// phone the header has room for one, so the chosen theme's swatch sits at
// the header's right and opens the three in a sheet. Each swatch is a small
// stage in that theme with the anatomy's three meaning colours on it.
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { atlasThemes, looks, type AtlasTheme } from "./draw";
import { setAtlasTheme, useAtlasLook } from "./look";

export function ThemePicker() {
  const look = useAtlasLook();
  const colors = useColors();
  const st = useSt();
  const [open, setOpen] = useState(false);
  const choose = (t: AtlasTheme) => { setAtlasTheme(t); setOpen(false); };
  return (
    <>
      <Pressable onPress={() => setOpen(true)} style={st.button} hitSlop={6} accessibilityRole="button"
        accessibilityLabel={`Theme: ${atlasThemes.find((t) => t.id === look.theme)?.name}`} testID="atlas-theme">
        <Swatch theme={look.theme} />
      </Pressable>
      <Sheet open={open} title="Theme" onClose={() => setOpen(false)}>
        <View style={st.list} accessibilityRole="radiogroup">
          {atlasThemes.map((t) => {
            const on = t.id === look.theme;
            return (
              <Pressable key={t.id} onPress={() => choose(t.id)} style={st.row} accessibilityRole="radio"
                accessibilityState={{ checked: on }} testID={`atlas-theme-${t.id}`}>
                <Swatch theme={t.id} />
                <Text style={[st.name, on && { color: colors.text }]}>{t.name}</Text>
                {on ? <Icon name="check" size={20} color={colors.primary} /> : null}
              </Pressable>
            );
          })}
        </View>
      </Sheet>
    </>
  );
}

// The website's swatch (atlas.css .atlas-swatch): the theme's stage, with
// oxygenated red, deoxygenated blue and filtrate yellow standing on it.
// Its colours are the atlas theme's own, the same in both of the phone's
// schemes: the swatch shows what the drawing will look like.
function Swatch({ theme }: { theme: AtlasTheme }) {
  const st = useSt();
  const s = looks[theme].stage;
  const ring = theme === "exam" ? { borderWidth: 1, borderColor: "#000000" } : null;
  return (
    <View style={[st.swatch, { backgroundColor: s.bg, borderColor: s.border }]}>
      {["#d4483f", "#4377bd", "#e6c84a"].map((c) => <View key={c} style={[st.bar, { backgroundColor: c }, ring]} />)}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  button: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  list: { paddingHorizontal: gutter, paddingBottom: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  name: { flex: 1, color: colors.muted, fontSize: 16, fontWeight: "700" },
  swatch: { flexDirection: "row", gap: 2, padding: 4, borderRadius: 6, borderWidth: 1 },
  bar: { width: 6, height: 14, borderRadius: 2 },
}));
