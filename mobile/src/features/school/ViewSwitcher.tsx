// The view switcher, the app's copy of the website's (web/src/layout/
// ViewSwitcher.tsx; docs/mobile-apps.md, "Several roles: the view
// switcher"): somebody whose roles at the school fall in more than one view
// (a principal with a child there, a teacher who is also a parent) sees
// which view the app is showing and changes it. Same choices, names and
// order as the website, and the same remembered choice, since the API keeps
// it (lib/roles.ts useSwitchView). On Home, a pill under the greeting that
// opens a sheet of the views; in More, the views as rows at the top.
// Somebody with one view sees none of it.
import { useState } from "react";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { Modal } from "@/components/Modal";
import { SafeAreaView } from "react-native-safe-area-context";

import { Icon, type IconName } from "@/components/Icon";
import { Group, SectionTitle, tap, useToast, useUiStyles } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { useSchoolRoles, useSwitchView, type SchoolRoles, type SchoolView } from "@/lib/roles";
import { gutter, makeStyles, radius, useColors } from "@/lib/theme";
import { errText } from "./hooks";

export const VIEW_ICON: Record<SchoolView, IconName> = { office: "landmark", staff: "briefcase", parent: "users", student: "school" };

const ROLE_NAME: Record<string, [SchoolView, string]> = {
  admin: ["office", "School admin"], bursar: ["office", "Bursar"],
  teacher: ["staff", "Teacher"], house_master: ["staff", "House master"], gateman: ["staff", "Gateman"], driver: ["staff", "Bus driver"], librarian: ["staff", "Librarian"],
  parent: ["parent", "Your children"], student: ["student", "Your schoolwork"],
};

/** The line under a view's name: the person's own roles in it, so a
 * principal who keeps the gate knows it is under Staff. Pure. */
export function viewSub(view: SchoolView, roles: readonly string[]): string {
  return roles.filter((r) => ROLE_NAME[r]?.[0] === view).map((r) => ROLE_NAME[r][1]).join(", ");
}

// pick: switch to a view and go Home, where its tiles are, as the website
// goes to its home page: the screen the person was on may not be one of
// the new view's.
function usePick() {
  const toast = useToast();
  const sw = useSwitchView((e) => toast(`The view was not changed. ${errText(e)}`, { error: true }));
  return (view: SchoolView) => {
    tap();
    sw.mutate(view);
    router.navigate("/");
  };
}

/** Home's pill, on the school's colour under the greeting. */
export function ViewPill() {
  const st = useSt();
  const r = useSchoolRoles();
  const [open, setOpen] = useState(false);
  if (r.views.length < 2 || !r.view) return null;
  return (
    <>
      <Pressable onPress={() => { tap(); setOpen(true); }} testID="view-switch" accessibilityRole="button"
        accessibilityLabel={`Viewing as: ${r.viewName}. Change view`}
        style={({ pressed }) => [st.pill, pressed && { opacity: 0.85 }]}>
        <Icon name={VIEW_ICON[r.view]} size={16} color="#fff" />
        <Text style={st.pillText}><Text style={st.pillAs}>Viewing as: </Text>{r.viewName}</Text>
        <Icon name="down" size={16} color="#fff" />
      </Pressable>
      <ViewSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** The sheet the pill opens. */
function ViewSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const colors = useColors();
  const st = useSt();
  const r = useSchoolRoles();
  const pick = usePick();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={st.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" testID="view-sheet-backdrop" />
      <SafeAreaView edges={["bottom", "left", "right"]} style={st.sheet} testID="view-sheet">
        <View style={st.grab} />
        <View style={st.head}>
          <Text style={st.title} accessibilityRole="header">Viewing as</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"><Icon name="x" size={24} color={colors.muted} /></Pressable>
        </View>
        <Choices r={r} onPick={(v) => { onClose(); pick(v); }} />
      </SafeAreaView>
    </Modal>
  );
}

// The views as a radio group: the current one ticked, the others a tap
// away. No chevron: a choice here changes the view, it opens no screen.
function Choices({ r, onPick }: { r: SchoolRoles; onPick: (v: SchoolView) => void }) {
  const ui = useUiStyles();
  const colors = useColors();
  const b = useBrand();
  return (
    <Group style={{ marginHorizontal: 0 }}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Viewing as">
        {r.views.map((v, i) => {
          const on = v === r.view;
          return (
            <Pressable key={v} testID={`view-${v}`} accessibilityRole="radio" accessibilityState={{ checked: on }}
              accessibilityLabel={r.names[v]} onPress={on ? undefined : () => onPick(v)}
              style={({ pressed }) => [ui.row, i < r.views.length - 1 && ui.rowLine, pressed && !on && { backgroundColor: colors.well }]}>
              <View style={[ui.rowIcon, { backgroundColor: b.soft }]}><Icon name={VIEW_ICON[v]} size={20} color={b.primary} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={ui.rowTitle}>{r.names[v]}</Text>
                <Text style={ui.rowSub} numberOfLines={2}>{viewSub(v, r.held.roles)}</Text>
              </View>
              <Icon name={on ? "tickFill" : "tick"} size={24} color={on ? b.primary : colors.borderStrong} />
            </Pressable>
          );
        })}
      </View>
    </Group>
  );
}

/** More's "Viewing as", at its top. */
export function ViewRows() {
  const r = useSchoolRoles();
  const pick = usePick();
  if (r.views.length < 2) return null;
  return (
    <View testID="view-rows">
      <SectionTitle title="Viewing as" />
      <View style={{ marginHorizontal: gutter }}><Choices r={r} onPick={pick} /></View>
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  // The pill sits on the school's deep colour (Home's hero), dark in both
  // schemes, so it stays white on a white wash in both.
  pill: { flexDirection: "row", alignItems: "center", gap: 7, alignSelf: "flex-start", marginTop: 14, paddingHorizontal: 13, height: 38, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.16)", borderWidth: 1, borderColor: "rgba(255,255,255,0.28)" },
  pillText: { color: "#fff", fontSize: 14.5, fontWeight: "800" },
  pillAs: { color: "rgba(255,255,255,0.8)", fontWeight: "600" },
  backdrop: { flex: 1, backgroundColor: colors.scrim },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: radius + 8, borderTopRightRadius: radius + 8, paddingHorizontal: gutter, paddingBottom: 18 },
  grab: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, marginTop: 8 },
  // Room under the heading before the choices (no lead sentence: labels only).
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 12, marginBottom: 14 },
  title: { color: colors.text, fontSize: 20, fontWeight: "800" },
}));
