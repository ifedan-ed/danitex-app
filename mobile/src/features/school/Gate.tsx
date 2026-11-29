// The gate and the hostel, on the gateman's and the house master's phones.
//
// Gate (GET/POST /school/gate, /school/gate/roster): choose a class, tick
// the students as they come in (or go out) by the gate or off the bus, and
// record them at once. A latecomer alone at the gate is found by name or
// admission number instead (StudentSearch), without knowing their class. A student out on leave is marked with the day they
// are due back, so the gate sees an exeat without asking.
//
// Roll call (GET/POST /school/roll-calls): choose a house, each student is
// in the house unless tapped to "in class" or "outside", then record. Who
// was outside is what the house master follows up.
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, Platform } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Badge, Button, Chip, Empty, ErrorBox, Group, Loading, Row, SectionTitle, Segmented, Stat, tap, useToast } from "@/components/ui";
import { useBoardingKnown } from "@/lib/boarding";
import { useBrand } from "@/lib/brand";
import { useSchoolRoles } from "@/lib/roles";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { useBottomRoom } from "@/lib/bottomRoom";
import { shortDate, whenShort } from "./calendar";
import { gateWays } from "./dashboard";
import { errText } from "./hooks";
import { StudentSearch, type FoundStudent } from "./StudentSearch";
import { matchesStudent } from "./studentSearch";

export function Gate() {
  const colors = useColors();
  const st = useSt();
  // Over the gesture bar, not under it (lib/bottomRoom).
  const footBottom = useBottomRoom(24);
  const b = useBrand();
  const toast = useToast();
  const qc = useQueryClient();
  const day = useQuery({ queryKey: ["school", "gate", "today"], queryFn: () => api.get("/api/v1/school/gate") });
  // A day school's gate has no leave: no On leave tile, and the leave list
  // is not asked (the API refuses it with boarding off) until the school
  // has said it boards.
  const { boarding, known } = useBoardingKnown();
  // Who is out on leave now. The gate day's on_leave is only filled in the
  // answer to a recording (who was just let through on leave), so the tile
  // read 0 with students out; the leave list at stage "out" is the count.
  const away = useQuery({ queryKey: ["school", "exeats", "out"], queryFn: () => api.get("/api/v1/school/exeats", { query: { status: "out", limit: 500 } }), enabled: boarding && known });
  const arms = useQuery({ queryKey: ["school", "arms"], queryFn: () => api.get("/api/v1/schools/arms") });
  const [arm, setArm] = useState<number | null>(null);
  const [direction, setDirection] = useState<"in" | "out">("in");
  // Only the ways this person may record (the API refuses the others): a
  // driver records the bus alone, so the choice is shown only to the
  // office, which may record both.
  const ways = gateWays(useSchoolRoles().held);
  const [picked, setHow] = useState<"gate" | "bus">("gate");
  const how = ways.includes(picked) || !ways.length ? picked : ways[0]!;
  const [ticked, setTicked] = useState<Set<number>>(new Set());
  // Those ticked from the search, by id, so they show though their class's
  // list is not open.
  const [found, setFound] = useState<Map<number, FoundStudent>>(new Map());
  const roster = useQuery({ queryKey: ["school", "gate", "roster", arm], queryFn: () => api.get("/api/v1/school/gate/roster", { query: { arm_id: arm! } }), enabled: arm !== null });
  const record = useMutation({
    mutationFn: () => api.post("/api/v1/school/gate", { direction, how, student_ids: [...ticked] }),
    onSuccess: (d) => {
      // The record moved leave too (POST /school/gate): who went on their
      // signed leave, who came back from it, and the boarders let out with
      // none, which is said as a warning.
      const said = [`${ticked.size} recorded ${direction}`];
      if (d.left?.length) said.push(`On leave: ${d.left.join(", ")}`);
      if (d.back?.length) said.push(`Back from leave: ${d.back.join(", ")}`);
      if (d.no_leave?.length) said.push(`No leave: ${d.no_leave.join(", ")}`);
      toast(said.join(". "), d.no_leave?.length ? { error: true } : undefined);
      setTicked(new Set()); setFound(new Map());
      qc.invalidateQueries({ queryKey: ["school", "gate"] });
      if (d.left?.length || d.back?.length) qc.invalidateQueries({ queryKey: ["school", "exeats"] });
    },
    onError: (e) => toast(errText(e), { error: true }),
  });
  const armList = [...(arms.data ?? [])].sort((a, c) => `${a.level_name} ${a.name}`.localeCompare(`${c.level_name} ${c.name}`, undefined, { numeric: true }));
  const toggle = (id: number) => { tap(); const n = new Set(ticked); if (n.has(id)) n.delete(id); else n.add(id); setTicked(n); };
  const pickFound = (s: FoundStudent) => { toggle(s.id); setFound(new Map(found).set(s.id, s)); };
  const inRoster = new Set((roster.data ?? []).map((s) => s.id));
  const chosen = [...found.values()].filter((s) => ticked.has(s.id) && !inRoster.has(s.id));

  return (
    <Screen title={ways.length === 1 && ways[0] === "bus" ? "The bus" : "The gate"} refreshing={day.isRefetching} onRefresh={() => { day.refetch(); roster.refetch(); away.refetch(); }}
      footer={ticked.size ? <View style={[st.foot, { paddingBottom: footBottom }]}><Button kind="primary" icon="check" label={`Record ${ticked.size} ${direction}`} busy={record.isPending} onPress={() => record.mutate()} /></View> : undefined}>
      {day.data ? (
        <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: gutter, marginBottom: 14 }}>
          <Stat value={String(day.data.in)} label="In today" tone={colors.ok} />
          <Stat value={String(day.data.out)} label="Out today" tone={colors.warnFg} />
          {boarding ? <Stat value={away.data ? String(away.data.length) : "–"} label="On leave" /> : null}
        </View>
      ) : null}
      {day.error ? <ErrorBox message={errText(day.error)} onRetry={() => day.refetch()} /> : null}
      <View style={{ paddingHorizontal: gutter, gap: 10 }}>
        <Segmented value={direction} options={[["in", "Coming in"], ["out", "Going out"]]} onChange={setDirection} />
        {ways.length > 1 ? <Segmented value={how} options={[["gate", "At the gate"], ["bus", "On the bus"]]} onChange={setHow} /> : null}
      </View>
      <SectionTitle title="Find a student" />
      <View style={{ paddingHorizontal: gutter }}>
        <StudentSearch onPick={pickFound} picked={ticked} testID="gate-search" />
      </View>
      {chosen.length ? (
        <Group style={{ marginTop: 10 }}>
          {chosen.map((s, i) => (
            <Pressable key={s.id} onPress={() => toggle(s.id)} style={[st.row, i < chosen.length - 1 && st.line]} accessibilityRole="checkbox" accessibilityState={{ checked: true }} accessibilityLabel={s.name}>
              <Icon name="tickFill" size={26} color={b.primary} />
              <View style={{ flex: 1 }}>
                <Text style={st.name}>{s.name}</Text>
                <Text style={st.adm}>{[s.admission_no, s.class].filter(Boolean).join(" · ")}</Text>
              </View>
            </Pressable>
          ))}
        </Group>
      ) : null}
      <SectionTitle title="Or a whole class" />
      <View style={st.chips}>
        {armList.map((a) => <Chip key={a.id} label={`${a.level_name} ${a.name}`} on={arm === a.id} onPress={() => { setArm(a.id); setTicked(new Set([...ticked].filter((id) => found.has(id)))); }} />)}
      </View>
      {roster.isPending && arm !== null ? <Loading /> : null}
      {roster.data ? (
        <Group style={{ marginTop: 12 }}>
          {roster.data.map((s, i, all) => {
            const on = ticked.has(s.id);
            return (
              <Pressable key={s.id} onPress={() => toggle(s.id)} style={({ pressed }) => [st.row, i < all.length - 1 && st.line, pressed && { backgroundColor: colors.well }]}
                accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={s.name}>
                <Icon name={on ? "tickFill" : "tick"} size={26} color={on ? b.primary : colors.borderStrong} />
                <View style={{ flex: 1 }}>
                  <Text style={st.name}>{s.name}</Text>
                  <Text style={st.adm}>{s.admission_no}</Text>
                </View>
                {s.out_until ? <Badge label={`On leave to ${shortDate(s.out_until)}`} tone="warn" />
                  : s.leave_today ? <Badge label="Leave today" tone="ok" />
                  : direction === "out" && s.boarder ? <Badge label="No leave" tone="danger" /> : null}
              </Pressable>
            );
          })}
        </Group>
      ) : null}
      {(day.data?.records ?? []).length ? (
        <>
          <SectionTitle title="Today" />
          <Group>
            {(day.data?.records ?? []).slice(0, 30).map((r, i, all) => (
              <Row key={r.id} icon={r.direction === "in" ? "arrowDown" : "exit"} title={r.student} last={i === all.length - 1}
                sub={`${r.direction === "in" ? "In" : "Out"} ${r.how === "bus" ? "on the bus" : "at the gate"} · ${whenShort(r.at)}`} />
            ))}
          </Group>
        </>
      ) : null}
    </Screen>
  );
}

type Where = "in_house" | "in_class" | "outside";
const WHERE: Record<Where, [string, "ok" | "info" | "danger"]> = { in_house: ["In the house", "ok"], in_class: ["In class", "info"], outside: ["Outside", "danger"] };
const nextWhere = (w: Where): Where => (w === "in_house" ? "in_class" : w === "in_class" ? "outside" : "in_house");

/** The house a roll call opens on: the first the person masters, else the
 * only house there is; null when it is not clear which. */
export function defaultHouse(houses: readonly { id: number; masters?: readonly { user_id: number }[] | null }[], me: number | undefined): number | null {
  const own = me === undefined ? undefined : houses.find((h) => (h.masters ?? []).some((m) => m.user_id === me));
  return own?.id ?? (houses.length === 1 ? houses[0].id : null);
}

export function RollCall() {
  // A day school has no roll call (the API refuses it); reached anyway, say so.
  const { boarding, known } = useBoardingKnown();
  if (boarding && known) return <HouseRollCall />;
  return <Screen title="Roll call">{known ? <Empty icon="home" title="Boarding is off" /> : <Loading />}</Screen>;
}

function HouseRollCall() {
  const colors = useColors();
  const st = useSt();
  // Over the gesture bar, not under it (lib/bottomRoom).
  const footBottom = useBottomRoom(24);
  const toast = useToast();
  const qc = useQueryClient();
  const houses = useQuery({ queryKey: ["school", "houses"], queryFn: () => api.get("/api/v1/school/houses") });
  const me = useQuery({ queryKey: ["auth", "me"], queryFn: () => api.get("/api/v1/auth/me"), staleTime: 10 * 60_000 });
  const [picked, setHouse] = useState<number | null>(null);
  // The house in hand: the one tapped, else the person's own (the first
  // they are a master of), else the only one. Nothing was chosen at first,
  // and the screen stood empty under the house chips.
  const house = picked ?? defaultHouse(houses.data ?? [], me.data?.id);
  const students = useQuery({ queryKey: ["school", "house", house], queryFn: () => api.get("/api/v1/school/houses/{id}/students", { params: { id: house! } }), enabled: house !== null });
  const past = useQuery({ queryKey: ["school", "roll-calls", house], queryFn: () => api.get("/api/v1/school/roll-calls", { query: { house_id: house!, limit: 10 } }), enabled: house !== null });
  const [where, setWhere] = useState<Record<number, Where>>({});
  // A house of hundreds: the house master finds one by name or number;
  // everyone not shown is still counted in the house.
  const [filter, setFilter] = useState("");
  const shown = (students.data ?? []).filter((s) => matchesStudent(s, filter));
  const save = useMutation({
    mutationFn: () => api.post("/api/v1/school/roll-calls", { house_id: house!, marks: (students.data ?? []).map((s) => ({ student_id: s.id, whereabouts: where[s.id] ?? "in_house" })) }),
    onSuccess: () => { toast("Roll call recorded"); setWhere({}); qc.invalidateQueries({ queryKey: ["school", "roll-calls", house] }); },
    onError: (e) => toast(errText(e), { error: true }),
  });
  const outside = Object.values(where).filter((w) => w === "outside").length;
  return (
    <Screen title="Roll call" refreshing={houses.isRefetching} onRefresh={() => { houses.refetch(); students.refetch(); past.refetch(); }}
      footer={students.data?.length ? <View style={[st.foot, { paddingBottom: footBottom }]}><Button kind="primary" icon="check" label={`Record roll call${outside ? ` (${outside} outside)` : ""}`} busy={save.isPending} onPress={() => save.mutate()} /></View> : undefined}>
      {houses.isPending ? <Loading /> : null}
      {houses.error ? <ErrorBox message={errText(houses.error)} onRetry={() => houses.refetch()} /> : null}
      {houses.data && !houses.data.length ? <Empty icon="home" title="No houses yet" /> : null}
      <View style={st.chips}>
        {(houses.data ?? []).map((h) => <Chip key={h.id} label={h.name} count={h.students} on={house === h.id} onPress={() => { setHouse(h.id); setWhere({}); setFilter(""); }} />)}
      </View>
      {house !== null && students.data ? (
        <>
          {students.data.length > 12 ? (
            <View style={st.filter}>
              <Icon name="search" size={18} color={colors.subtle} />
              <TextInput value={filter} onChangeText={setFilter} placeholder="Name or admission number" placeholderTextColor={colors.subtle}
                autoCorrect={false} style={st.filterInput} accessibilityLabel="Find in this house" testID="rollcall-filter" />
            </View>
          ) : null}
          {filter && !shown.length ? <Text style={st.hint}>{"Nobody in this house matches that."}</Text> : null}
          <Group>
            {shown.map((s, i, all) => {
              const w = where[s.id] ?? "in_house";
              return (
                <Pressable key={s.id} onPress={() => { tap(); setWhere({ ...where, [s.id]: nextWhere(w) }); }}
                  style={({ pressed }) => [st.row, i < all.length - 1 && st.line, pressed && { backgroundColor: colors.well }]}
                  accessibilityRole="button" accessibilityLabel={`${s.name}: ${WHERE[w][0]}. Tap to change`}>
                  <View style={{ flex: 1 }}>
                    <Text style={st.name}>{s.name}</Text>
                    <Text style={st.adm}>{s.admission_no}</Text>
                  </View>
                  <Badge label={WHERE[w][0]} tone={WHERE[w][1]} />
                </Pressable>
              );
            })}
          </Group>
          {(past.data ?? []).length ? (
            <>
              <SectionTitle title="Earlier roll calls" />
              <Group>
                {(past.data ?? []).map((r, i, all) => (
                  <Row key={r.id} icon="users" title={`${r.marked} marked · ${r.outside} outside`} sub={`${r.taken_by} · ${whenShort(r.taken_at)}`} last={i === all.length - 1} />
                ))}
              </Group>
            </>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

// The box's own border shows where the search is; the browser's focus ring
// on the web build drew a second box inside it.
const noRing = (Platform.OS === "web" ? { outlineStyle: "none" } : {}) as object;

const useSt = makeStyles((colors) => ({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: gutter },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 11, minHeight: 56 },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  name: { color: colors.text, fontSize: 16, fontWeight: "600" },
  adm: { color: colors.subtle, fontSize: 13 },
  hint: { color: colors.subtle, fontSize: 13, paddingHorizontal: gutter, marginVertical: 10 },
  filter: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 12, height: 48, backgroundColor: colors.card, marginHorizontal: gutter, marginBottom: 10 },
  filterInput: { flex: 1, fontSize: 16, color: colors.text, height: 46, ...noRing },
  foot: { padding: gutter, paddingBottom: 24, backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
}));
