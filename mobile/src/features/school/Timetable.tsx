// The weekly timetable, to read, a day at a time (docs/timetable.md): a
// student's class, each of a parent's children, a teacher's own week and
// their classes'. The office fills it in on the website.
import { useState } from "react";
import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Card, Chip, Empty, ErrorBox, Loading, SectionTitle } from "@/components/ui";
import { useSchoolRoles } from "@/lib/roles";
import { gutter, makeStyles } from "@/lib/theme";
import { errText } from "./hooks";
import { dayRows, DAYS, openOn } from "./week";

export function Timetable() {
  const st = useSt();
  const roles = useSchoolRoles();
  const [show, setShow] = useState("");
  const [picked, setPicked] = useState(0);
  const q = useQuery({
    queryKey: ["school", "timetable", roles.view ?? "", show],
    queryFn: () => api.get("/api/v1/school/timetable", { query: { ...(roles.view ? { view: roles.view } : {}), ...(show ? { show } : {}) } }),
    enabled: roles.ready,
  });
  const t = q.data;
  const choices = t?.choices ?? [];
  const own = choices.find((c) => c.key === t?.show)?.kind === "mine";
  const day = t ? picked || openOn(t) : 0;
  return (
    <Screen title="Timetable" refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      {q.error ? <ErrorBox message={errText(q.error)} onRetry={() => q.refetch()} /> : !t ? <Loading /> : (
        <View>
          {choices.length > 1 ? (
            <View style={st.chips}>
              {choices.map((c) => <Chip key={c.key} label={c.name} on={c.key === t.show} onPress={() => setShow(c.key)} />)}
            </View>
          ) : null}
          {!t.lessons?.length ? <Empty icon="calendar" title="No lessons yet" text="Lessons show here once the school has put them on the timetable." /> : (
            <>
              <View style={st.chips}>
                {(t.week.days ?? []).map((d) => <Chip key={d} label={DAYS[d].slice(0, 3)} on={d === day} onPress={() => setPicked(d)} />)}
              </View>
              <SectionTitle title={day === t.today ? `Today, ${DAYS[day]}` : DAYS[day]} />
              <Card style={{ marginHorizontal: gutter, marginBottom: 14, gap: 14 }}>
                {dayRows(t, day).map((r) => (
                  <View key={r.period.id} style={st.row}>
                    <View style={st.when}>
                      <Text style={st.time}>{r.starts}</Text>
                      <Text style={st.sub}>{r.ends}</Text>
                    </View>
                    <View style={{ flex: 1, gap: 6 }}>
                      {r.lessons.length === 0 ? <Text style={st.sub}>{r.period.break ? r.period.name : `${r.period.name}: no lesson`}</Text> : r.lessons.map((l) => (
                        <View key={l.class_subject_id}>
                          <Text style={st.subject}>{l.subject}</Text>
                          {[own ? l.class : l.teacher, l.room].some(Boolean) ? <Text style={st.sub}>{[own ? l.class : l.teacher, l.room].filter(Boolean).join(" · ")}</Text> : null}
                        </View>
                      ))}
                    </View>
                  </View>
                ))}
              </Card>
            </>
          )}
        </View>
      )}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginHorizontal: gutter, marginBottom: 12 },
  row: { flexDirection: "row", gap: 14 },
  when: { minWidth: 52 },
  time: { color: colors.text, fontSize: 15, fontWeight: "700" },
  subject: { color: colors.text, fontSize: 16, fontWeight: "700" },
  sub: { color: colors.muted, fontSize: 14 },
}));
