// Finding a student by name or admission number (GET /school/students/find),
// wherever the School app makes staff pick one: asking for leave for a
// student, the gate. A school of three thousand is not scrolled: the person
// types two or three letters and the server answers twenty at most, by
// name, with the class, so two Adas are told apart.
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, Platform } from "react-native";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Badge, Group, Loading, tap } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { shortDate } from "./calendar";
import { errText } from "./hooks";
import { searchTerm } from "./studentSearch";

export type FoundStudent = { id: number; admission_no: string; name: string; class?: string; in_house: boolean; out_until?: string };

/** The search box and its answers. onPick is told the student tapped;
 * picked marks those already chosen (the gate ticks several). The
 * placeholder is short enough to show whole on a 375-point phone ("Find a
 * student: name or admission num…" was cut off). */
export function StudentSearch({ onPick, picked, placeholder = "Name or admission number", testID = "student-search" }: {
  onPick: (s: FoundStudent) => void; picked?: ReadonlySet<number>; placeholder?: string; testID?: string;
}) {
  const colors = useColors();
  const st = useSt();
  const [typed, setTyped] = useState("");
  const [term, setTerm] = useState("");
  // A moment's pause before asking, so a name typed quickly is one
  // request, not one a letter, on a slow connection.
  useEffect(() => {
    const t = setTimeout(() => setTerm(searchTerm(typed)), 250);
    return () => clearTimeout(t);
  }, [typed]);
  const q = useQuery({
    queryKey: ["school", "students", "find", term],
    queryFn: () => api.get("/api/v1/school/students/find", { query: { q: term, limit: 20 } }),
    enabled: term !== "",
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
  const found = term ? (q.data ?? []) as FoundStudent[] : [];
  return (
    <View style={{ gap: 8 }}>
      <View style={st.box}>
        <Icon name="search" size={18} color={colors.subtle} />
        <TextInput value={typed} onChangeText={setTyped} placeholder={placeholder} placeholderTextColor={colors.subtle} autoCorrect={false}
          autoCapitalize="none" returnKeyType="search" style={st.input} accessibilityLabel="Find a student" testID={testID} />
        {typed ? <Pressable onPress={() => setTyped("")} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear"><Icon name="x" size={18} color={colors.subtle} /></Pressable> : null}
      </View>
      {term && q.isPending ? <Loading /> : null}
      {q.error && term ? <Text style={st.none}>{errText(q.error)}</Text> : null}
      {term && q.isSuccess && !found.length ? <Text style={st.none}>{`Nobody matches “${term}”.`}</Text> : null}
      {found.length ? (
        <Group style={{ marginHorizontal: 0 }}>
          {found.map((s, i) => {
            const on = picked?.has(s.id) ?? false;
            return (
              <Pressable key={s.id} onPress={() => { tap(); onPick(s); }} testID={`${testID}-${s.id}`}
                style={({ pressed }) => [st.row, i < found.length - 1 && st.line, pressed && { backgroundColor: colors.well }]}
                accessibilityRole="button" accessibilityLabel={`${s.name}, ${s.admission_no}${s.class ? `, ${s.class}` : ""}`} accessibilityState={{ selected: on }}>
                <View style={{ flex: 1 }}>
                  <Text style={st.name}>{s.name}</Text>
                  <Text style={st.sub}>{[s.admission_no, s.class].filter(Boolean).join(" · ")}</Text>
                </View>
                {s.out_until ? <Badge label={`On leave to ${shortDate(s.out_until)}`} tone="warn" /> : null}
                {on ? <Icon name="tickFill" size={22} color={colors.ok} /> : null}
              </Pressable>
            );
          })}
        </Group>
      ) : null}
    </View>
  );
}

// The box's own border shows where the search is; the browser's focus ring
// on the web build drew a second box inside it.
const noRing = (Platform.OS === "web" ? { outlineStyle: "none" } : {}) as object;

const useSt = makeStyles((colors) => ({
  box: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 12, height: 48, backgroundColor: colors.input },
  input: { flex: 1, fontSize: 16, color: colors.text, height: 46, ...noRing },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 10, minHeight: 54 },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  name: { color: colors.text, fontSize: 16, fontWeight: "600" },
  sub: { color: colors.subtle, fontSize: 13 },
  none: { color: colors.muted, fontSize: 14, paddingHorizontal: 4 },
}));

