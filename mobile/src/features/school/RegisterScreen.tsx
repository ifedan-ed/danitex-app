// A class's register for a day (GET/PUT /schools/arms/{id}/attendance): a
// tap on a student cycles present, absent, late, excused (register.ts
// cycle), and "Everyone else present" fills the rest, so a morning register
// is a few taps. The day steps over weekends; never a future day (the API
// refuses one). Saved with one button, because a register is a single act
// the teacher means to finish, unlike marks typed over an evening.
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, ApiError } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Badge, Button, ErrorBox, Group, Loading, Note, tap, useToast } from "@/components/ui";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { useBottomRoom } from "@/lib/bottomRoom";
import { dayTitle, latestSchoolDay, schoolDay, today } from "./calendar";
import { errText } from "./hooks";
import { attendanceLabels, changed, counts, cycle, markRest, marksFrom, studentName, type Marks } from "./register";

const TONE = { present: "ok", absent: "danger", late: "warn", excused: "info" } as const;

/** Whether a refused save wants a reason: results approved or released
 * for that term (the API's 422, "…; give a reason for the change"). */
export function needsReason(e: unknown): boolean {
  return e instanceof ApiError && e.status === 422 && /give a reason/i.test(e.message);
}

export function RegisterScreen({ armId, sessionId, name, initialDay }: { armId: number; sessionId: number; name: string; initialDay?: string }) {
  const colors = useColors();
  const st = useSt();
  // Over the gesture bar, not under it (lib/bottomRoom).
  const footBottom = useBottomRoom(24);
  // Opened from the office's Today's attendance on another day, it opens on
  // that day; otherwise on today.
  // A weekend opens on the Friday before, the latest day with a register.
  const [day, setDay] = useState(initialDay || latestSchoolDay(today()));
  const qc = useQueryClient();
  const toast = useToast();
  const roster = useQuery({ queryKey: ["school", "roster", armId, sessionId], queryFn: () => api.get("/api/v1/schools/arms/{id}/students", { params: { id: armId }, query: { session_id: sessionId } }) });
  const saved = useQuery({ queryKey: ["school", "attendance", armId, day], queryFn: () => api.get("/api/v1/schools/arms/{id}/attendance", { params: { id: armId }, query: { date: day } }) });
  const [marks, setMarks] = useState<Marks>({});
  // A term whose results are approved or released takes a register change
  // only with a reason (audited). The API says so on the first save (422);
  // the reason box then shows and the save goes again with it. Without it
  // the office could not save such a register from the phone at all.
  const [reason, setReason] = useState<string | null>(null);
  const base = roster.data && saved.data !== undefined ? marksFrom(roster.data ?? [], saved.data ?? []) : null;
  // The marks start from what the server has; when its answer changes (a
  // new day, a save read back, a refresh) they start from it again. Done
  // while rendering, React's way to adjust state to new data, rather than
  // in an effect that would draw the old marks first.
  const [from, setFrom] = useState<{ roster: unknown; saved: unknown } | null>(null);
  if (base && (from?.roster !== roster.data || from?.saved !== saved.data)) {
    setFrom({ roster: roster.data, saved: saved.data });
    setMarks(base);
    // Another day (or the register read back) asks afresh.
    setReason(null);
  }

  const save = useMutation({
    mutationFn: () => api.put("/api/v1/schools/arms/{id}/attendance", { date: day, session_id: sessionId, marks: changed(marks, base ?? {}), reason: reason?.trim() || undefined }, { params: { id: armId } }),
    onSuccess: () => {
      setReason(null);
      toast("Register saved");
      qc.invalidateQueries({ queryKey: ["school", "attendance", armId, day] });
      // The office's whole-school view of that day counts this register too.
      qc.invalidateQueries({ queryKey: ["school", "attendance-day", day] });
    },
    onError: (e) => {
      if (needsReason(e) && reason === null) setReason("");
      else toast(errText(e), { error: true });
    },
  });
  const c = counts(marks);
  const toSend = base ? changed(marks, base).length : 0;
  const students = roster.data ?? [];

  return (
    <Screen title={`Register · ${name}`} refreshing={saved.isRefetching} onRefresh={() => { roster.refetch(); saved.refetch(); }}
      footer={students.length ? (
        <View style={[st.foot, { paddingBottom: footBottom }]}>
          {reason !== null ? (
            <TextInput value={reason} onChangeText={setReason} placeholder="Reason for the change" placeholderTextColor={colors.subtle}
              style={st.reason} maxLength={500} accessibilityLabel="Reason for the change" testID="register-reason" />
          ) : null}
          <Button kind="primary" label={toSend ? `Save ${toSend} mark${toSend === 1 ? "" : "s"}` : c.unmarked === students.length ? "Mark the students" : "All saved"} icon="check"
            disabled={!toSend || (reason !== null && !reason.trim())} busy={save.isPending} onPress={() => save.mutate()} testID="register-save" />
        </View>
      ) : undefined}>
      <View style={st.days}>
        <Pressable onPress={() => setDay(schoolDay(day, -1))} style={st.dayBtn} accessibilityRole="button" accessibilityLabel="Day before"><Icon name="left" /></Pressable>
        <Text style={st.day}>{day === today() ? `Today, ${dayTitle(day)}` : dayTitle(day)}</Text>
        <Pressable onPress={() => setDay(schoolDay(day, 1))} disabled={schoolDay(day, 1) > today()} style={[st.dayBtn, schoolDay(day, 1) > today() && { opacity: 0.3 }]}
          accessibilityRole="button" accessibilityLabel="Next day"><Icon name="right" /></Pressable>
      </View>
      {roster.isPending || saved.isPending ? <Loading /> : null}
      {roster.error || saved.error ? <ErrorBox message={errText(roster.error ?? saved.error)} onRetry={() => { roster.refetch(); saved.refetch(); }} /> : null}
      {base ? (
        <>
          <View style={st.counts}>
            <Badge label={`${c.present} present`} tone="ok" /><Badge label={`${c.absent} absent`} tone="danger" />
            <Badge label={`${c.late} late`} tone="warn" />{c.unmarked ? <Badge label={`${c.unmarked} unmarked`} /> : null}
          </View>
          {c.unmarked ? <Button label="Everyone else present" icon="check" onPress={() => setMarks(markRest(marks, "present"))} style={{ marginHorizontal: gutter, marginBottom: 12 }} testID="rest-present" /> : null}
          {students.length === 0 ? <Note text="No students are in this class this year." style={{ marginHorizontal: gutter }} /> : null}
          <Group>
            {students.map((s, i) => {
              const m = marks[s.id] ?? "";
              return (
                <Pressable key={s.id} onPress={() => { tap(); setMarks({ ...marks, [s.id]: cycle(m) }); }} testID={`mark-${s.id}`}
                  style={({ pressed }) => [st.row, i < students.length - 1 && st.line, pressed && { backgroundColor: colors.well }]}
                  accessibilityRole="button" accessibilityLabel={`${studentName(s)}: ${m ? attendanceLabels[m] : "not marked"}. Tap to change`}>
                  <View style={{ flex: 1 }}>
                    <Text style={st.name}>{studentName(s)}</Text>
                    <Text style={st.adm}>{s.admission_no}</Text>
                  </View>
                  {m ? <Badge label={attendanceLabels[m]} tone={TONE[m]} /> : <Text style={st.adm}>Not marked</Text>}
                </Pressable>
              );
            })}
          </Group>
        </>
      ) : null}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  days: { flexDirection: "row", alignItems: "center", paddingHorizontal: gutter, gap: 8, marginBottom: 12 },
  dayBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  day: { flex: 1, textAlign: "center", color: colors.text, fontSize: 16, fontWeight: "700" },
  reason: { height: 44, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 10, paddingHorizontal: 12, marginBottom: 8, backgroundColor: colors.input, color: colors.text, fontSize: 15 },
  counts: { flexDirection: "row", flexWrap: "wrap", gap: 6, paddingHorizontal: gutter, marginBottom: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 12, minHeight: 56 },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  name: { color: colors.text, fontSize: 16, fontWeight: "600" },
  adm: { color: colors.subtle, fontSize: 13 },
  foot: { padding: gutter, paddingBottom: 24, backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
}));
