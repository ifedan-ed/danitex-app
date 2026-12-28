// The form teacher's remarks and ratings for a class, one student at a time
// (GET/PUT /results/remarks and /results/ratings): the remark typed, each
// trait rated by a tap on the school's scale, Save and next. Only what
// changed is sent (remarks.ts toSave), so the principal's remark is never
// blanked by a teacher's save. The principal's remark is the office's.
// Leaving a student, or the screen, with a change not saved asks first.
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Button, Card, ErrorBox, Loading, Note, tap, useToast } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { useSchoolRoles } from "@/lib/roles";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { useBottomRoom } from "@/lib/bottomRoom";
import { askDiscard, useConfirmLeave } from "@/lib/confirmLeave";
import { errText } from "./hooks";
import { CommentPicker } from "./CommentPicker";
import { draftOf, isChanged, isDone, toSave, type Draft } from "./remarks";

export function RemarksScreen({ armId, termId, name }: { armId: number; termId: number; name: string }) {
  const colors = useColors();
  const st = useSt();
  // Over the gesture bar, not under it (lib/bottomRoom).
  const footBottom = useBottomRoom(24);
  const b = useBrand();
  const roles = useSchoolRoles();
  const toast = useToast();
  const qc = useQueryClient();
  const remarks = useQuery({ queryKey: ["school", "remarks", armId, termId], queryFn: () => api.get("/api/v1/results/remarks", { query: { arm_id: armId, term_id: termId } }) });
  const ratings = useQuery({ queryKey: ["school", "ratings", armId, termId], queryFn: () => api.get("/api/v1/results/ratings", { query: { arm_id: armId, term_id: termId } }) });
  const students = remarks.data?.students ?? [];
  const domains = useMemo(() => ratings.data?.domains ?? [], [ratings.data]);
  const scale = ratings.data?.scale ?? [];
  const [i, setI] = useState(0);
  const s = students[i];
  const before = useMemo(() => (s ? draftOf(s, (ratings.data?.students ?? []).find((r) => r.student_id === s.student_id), domains) : null), [s, ratings.data, domains]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  // The draft starts from the student's saved remarks and ratings, and
  // again whenever those change (the next student, a save read back):
  // adjusted while rendering, React's way, not in an effect.
  const [draftFor, setDraftOf] = useState<typeof before>(null);
  if (before !== draftFor) {
    setDraftOf(before);
    setDraft(before);
  }
  // The office may change signed-off remarks and writes the principal's, in
  // any view (lib/roles.ts held): a view is only what is shown.
  const locked = (remarks.data?.status ?? "draft") !== "draft" && !roles.held.office;
  const dirty = !!before && !!draft && isChanged(before, draft, roles.held.office);
  useConfirmLeave(dirty);
  // Another student, asking first if this one's change is not saved.
  const goTo = (n: number) => (dirty ? askDiscard(() => setI(n)) : setI(n));

  const saveAndNext = async () => {
    if (!s || !before || !draft) return;
    const out = toSave(before, draft, roles.held.office);
    setBusy(true);
    try {
      if (out.remarks) await api.put("/api/v1/results/remarks", { student_id: s.student_id, term_id: termId, ...out.remarks });
      if (out.ratings) await api.put("/api/v1/results/ratings", { student_id: s.student_id, term_id: termId, ratings: out.ratings });
      if (out.remarks || out.ratings) {
        await qc.invalidateQueries({ queryKey: ["school", "remarks", armId, termId] });
        await qc.invalidateQueries({ queryKey: ["school", "ratings", armId, termId] });
        toast("Saved");
      }
      if (i + 1 < students.length) setI(i + 1);
    } catch (e) {
      toast(errText(e), { error: true });
    }
    setBusy(false);
  };

  if (remarks.isPending || ratings.isPending) return <Screen title={`Remarks · ${name}`}><Loading /></Screen>;
  if (remarks.error || ratings.error) return <Screen title={`Remarks · ${name}`}><ErrorBox message={errText(remarks.error ?? ratings.error)} /></Screen>;
  const done = students.filter((x) => isDone(draftOf(x, (ratings.data?.students ?? []).find((r) => r.student_id === x.student_id), domains), domains)).length;

  return (
    <Screen title={`Remarks · ${name}`}
      footer={s && !locked ? <View style={[st.foot, { paddingBottom: footBottom }]}><Button kind="primary" label={i + 1 < students.length ? "Save and next" : "Save"} icon="check" busy={busy} onPress={saveAndNext} /></View> : undefined}>
      <Text style={st.sub}>{`${done} of ${students.length} finished`}</Text>
      {locked ? <Note text="These results are past draft; only the school office may change remarks now." style={{ marginHorizontal: gutter, marginBottom: 10 }} /> : null}
      {!s ? <Note text="No students in this class." style={{ marginHorizontal: gutter }} /> : (
        <>
          <View style={st.nav}>
            <Pressable onPress={() => i > 0 && goTo(i - 1)} style={[st.arrow, i === 0 && { opacity: 0.3 }]} accessibilityRole="button" accessibilityLabel="Previous student"><Icon name="left" /></Pressable>
            <View style={{ flex: 1, alignItems: "center" }}>
              <Text style={st.pos}>{`${i + 1} of ${students.length}`}</Text>
              <Text style={st.name}>{s.name}</Text>
            </View>
            <Pressable onPress={() => i + 1 < students.length && goTo(i + 1)} style={[st.arrow, i + 1 >= students.length && { opacity: 0.3 }]} accessibilityRole="button" accessibilityLabel="Next student"><Icon name="right" /></Pressable>
          </View>
          {draft ? (
            <Card style={{ marginHorizontal: gutter, gap: 8 }}>
              <Text style={st.label}>Form teacher’s remark</Text>
              <TextInput value={draft.teacher} onChangeText={(t) => setDraft({ ...draft, teacher: t })} multiline editable={!locked}
                placeholder="A sentence about the term" placeholderTextColor={colors.subtle} style={st.input} accessibilityLabel="Form teacher's remark" />
              {locked ? null : <CommentPicker kind="teacher" office={roles.held.office} firstName={s.first_name} value={draft.teacher} onChange={(teacher) => setDraft({ ...draft, teacher })} />}
              {roles.held.office ? (
                <>
                  <Text style={st.label}>Principal’s remark</Text>
                  <TextInput value={draft.principal} onChangeText={(t) => setDraft({ ...draft, principal: t })} multiline style={st.input} accessibilityLabel="Principal's remark" />
                  <CommentPicker kind="principal" office firstName={s.first_name} value={draft.principal} onChange={(principal) => setDraft({ ...draft, principal })} />
                </>
              ) : draft.principal ? <Text style={st.muted}>{`Principal: ${draft.principal}`}</Text> : null}
            </Card>
          ) : null}
          {draft && domains.map((d) => (
            <View key={d.name} style={{ marginTop: 16 }}>
              <Text style={[st.label, { marginHorizontal: gutter }]}>{d.name}</Text>
              <Card style={{ marginHorizontal: gutter, marginTop: 6, gap: 12 }}>
                {(d.traits ?? []).map((t) => (
                  <View key={t} style={{ gap: 6 }}>
                    <Text style={st.trait}>{t}</Text>
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      {scale.map((lv) => {
                        const on = draft.ratings[d.name]?.[t] === lv.value;
                        return (
                          <Pressable key={lv.value} disabled={locked} onPress={() => { tap(); setDraft({ ...draft, ratings: { ...draft.ratings, [d.name]: { ...draft.ratings[d.name], [t]: on ? null : lv.value } } }); }}
                            style={[st.level, on && { backgroundColor: b.primary, borderColor: b.primary }]} accessibilityRole="button"
                            accessibilityState={{ selected: on }} accessibilityLabel={`${t}: ${lv.label}`}>
                            <Text style={[st.levelText, on && { color: b.onPrimary }]}>{lv.value}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ))}
              </Card>
            </View>
          ))}
          {scale.length ? <Text style={[st.muted, { marginHorizontal: gutter, marginTop: 10 }]}>{scale.map((l) => `${l.value} ${l.label}`).join(" · ")}</Text> : null}
        </>
      )}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  sub: { color: colors.muted, fontSize: 14, paddingHorizontal: gutter, marginBottom: 10 },
  nav: { flexDirection: "row", alignItems: "center", paddingHorizontal: gutter, marginBottom: 12 },
  arrow: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  pos: { color: colors.subtle, fontSize: 12.5, fontWeight: "700" },
  name: { color: colors.text, fontSize: 19, fontWeight: "800" },
  label: { color: colors.muted, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
  input: { minHeight: 80, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 10, padding: 10, fontSize: 16, color: colors.text, textAlignVertical: "top" },
  muted: { color: colors.muted, fontSize: 14 },
  trait: { color: colors.text, fontSize: 15, fontWeight: "600" },
  level: { flex: 1, height: 40, borderRadius: 10, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center", backgroundColor: colors.card },
  levelText: { color: colors.text, fontSize: 16, fontWeight: "700" },
  foot: { padding: gutter, paddingBottom: 24, backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
}));
