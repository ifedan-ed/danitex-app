// The office's Today's attendance (GET /schools/attendance): the whole
// school's day at a glance, the reason the office opens it. At the top, how
// many classes have taken their register and how many students are in;
// then the classes still to take theirs first, each with its counts and
// opening its register; then who is absent, late or excused, by class. A
// day stepper and the calendar look back at another school day. Before
// this, the office opened every class's register in turn to learn the same.
// A form teacher reaches their own class's register from Scores.
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/api/client";
import type { SchoolDayArm } from "@/api/school";
import { DatePicker } from "@/components/DatePicker";
import { Screen } from "@/components/Screen";
import { Badge, Bar, Button, Card, Empty, ErrorBox, Group, Loading, Row, SectionTitle, Stat } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { armState, armsInOrder, awayByClass, summarise, type ArmState } from "./attendanceDay";
import { dayTitle, isWeekend, latestSchoolDay, schoolDay, today } from "./calendar";
import { errText } from "./hooks";

const STATE: Record<ArmState, [string, "ok" | "warn" | "danger" | "neutral"]> = {
  taken: ["Taken", "ok"], partial: ["Part taken", "warn"], none: ["Not taken", "danger"], empty: ["No students", "neutral"],
};
const AWAY: Record<string, ["danger" | "warn" | "info", string]> = { absent: ["danger", "Absent"], late: ["warn", "Late"], excused: ["info", "Excused"] };

export function Registers() {
  const colors = useColors();
  const st = useSt();
  const b = useBrand();
  // The latest school day: a weekend opens on the Friday before.
  const [day, setDay] = useState(() => latestSchoolDay(today()));
  const q = useQuery({
    queryKey: ["school", "attendance-day", day],
    queryFn: () => api.get("/api/v1/schools/attendance", { query: { date: day } }),
  });
  const d = q.data;
  const sum = d ? summarise(d) : null;
  const open = (a: SchoolDayArm) => router.push({ pathname: "/school/register/[arm]",
    params: { arm: String(a.arm_id), session: String(d!.session_id), name: a.class, day } });

  return (
    <Screen title="Attendance" refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      <View style={st.days}>
        <Button small icon="left" label="" accessibilityLabel="The school day before" onPress={() => setDay(schoolDay(day, -1))} style={st.step} />
        <View style={{ flex: 1 }}>
          <DatePicker label={day === today() ? "Today" : "Day"} value={day} max={today()} onChange={(v) => v && setDay(v)} testID="attendance-day" />
        </View>
        <Button small icon="right" label="" accessibilityLabel="The next school day" disabled={schoolDay(day, 1) > today()} onPress={() => setDay(schoolDay(day, 1))} style={st.step} />
      </View>
      {q.isPending ? <Loading /> : null}
      {q.error ? <ErrorBox message={errText(q.error)} onRetry={() => q.refetch()} /> : null}
      {d && !d.session_id ? <Empty icon="calendar" title="No school year covers this day" /> : null}
      {/* A weekend picked on the calendar: no register is kept, so no
          class is "Not taken". */}
      {d && d.session_id && isWeekend(day) ? <Empty icon="calendar" title="Not a school day" /> : null}
      {d && d.session_id && sum && !isWeekend(day) ? (
        <>
          <Card style={st.hero}>
            <Text style={st.heroDay}>{dayTitle(d.date)}</Text>
            <Text style={st.heroBig}>{`${sum.taken} of ${sum.classes} registers taken`}</Text>
            <Bar value={sum.classes ? sum.taken / sum.classes : 0} style={{ marginTop: 10 }} />
          </Card>
          <View style={st.stats}>
            <Stat value={String(sum.present + sum.late)} label={`in school${sum.late ? `, ${sum.late} late` : ""}`} tone={colors.ok} />
            <Stat value={String(sum.absent)} label="absent" tone={sum.absent ? colors.danger : undefined} />
            <Stat value={String(sum.excused)} label="excused" />
          </View>

          <SectionTitle title="Classes" />
          <Group>
            {armsInOrder(d).map((a, i, all) => {
              const s = armState(a);
              const sub = s === "empty" ? "No students this session"
                : s === "none" ? `${a.roll} students · ${a.form_teacher || "no form teacher"}`
                : `${a.present + a.late} in · ${a.absent} absent${a.late ? ` · ${a.late} late` : ""}${a.excused ? ` · ${a.excused} excused` : ""}${s === "partial" ? ` · ${a.roll - a.marked} not marked` : ""}`;
              return (
                <Row key={a.arm_id} icon={s === "taken" ? "tickFill" : s === "partial" ? "check" : s === "empty" ? "users" : "clock"} title={a.class} sub={sub} last={i === all.length - 1}
                  right={<Badge label={STATE[s][0]} tone={STATE[s][1]} />}
                  onPress={s === "empty" ? undefined : () => open(a)} testID={`day-arm-${a.arm_id}`} />
              );
            })}
          </Group>

          {awayByClass(d).length ? <SectionTitle title="Not in, or late" /> : null}
          {awayByClass(d).map(({ arm, students }) => (
            <Card key={arm.arm_id} style={st.away}>
              <Text style={[st.awayClass, { color: b.primary }]}>{arm.class}</Text>
              {students.map((s) => (
                <View key={s.student_id} style={st.awayRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={st.awayName}>{s.name}</Text>
                    <Text style={st.awayNo}>{s.admission_no}</Text>
                  </View>
                  <Badge label={AWAY[s.status]?.[1] ?? s.status} tone={AWAY[s.status]?.[0] ?? "info"} />
                </View>
              ))}
            </Card>
          ))}
          {sum.taken > 0 && !awayByClass(d).length ? <Text style={st.allIn}>Everyone marked so far is in, on time.</Text> : null}
        </>
      ) : null}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  days: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: gutter, marginBottom: 14 },
  step: { width: 50, minHeight: 50, paddingHorizontal: 0 },
  hero: { marginHorizontal: gutter },
  heroDay: { color: colors.muted, fontSize: 14, fontWeight: "600" },
  heroBig: { color: colors.text, fontSize: 22, fontWeight: "800", marginTop: 2, letterSpacing: -0.3 },
  stats: { flexDirection: "row", gap: 10, paddingHorizontal: gutter, marginTop: 12 },
  away: { marginHorizontal: gutter, marginBottom: 10, gap: 8 },
  awayClass: { fontSize: 15, fontWeight: "800" },
  awayRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  awayName: { color: colors.text, fontSize: 15.5, fontWeight: "600" },
  awayNo: { color: colors.subtle, fontSize: 13 },
  allIn: { color: colors.muted, textAlign: "center", marginTop: 18, paddingHorizontal: gutter },
}));
